import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut, linkWithCredential, EmailAuthProvider } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, persistentLocalCache, collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, getDoc, getDocs, writeBatch } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';

// Firebase-inställningarna är publika (de skyddas av reglerna i firestore.rules)
const fb = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});
const auth = getAuth(fb);
// Samlingen sparas i telefonen och synkas i bakgrunden – fungerar utan internet
const fs = initializeFirestore(fb, { localCache: persistentLocalCache() });
const FREE_LIMIT = 50;
// Bara vid test på datorn: VITE_EMULATOR=1 kopplar mot Firebases lokala testserver
if (import.meta.env.VITE_EMULATOR === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(fs, '127.0.0.1', 8080);
}

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(the|a|an|en|ett)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

let films = new Map(), filter = 'all', hitId = null, loaded = false, user = null, isPro = false, unsub = null;

/* ---------- EAN ---------- */
function eanOk(c) {
  c = String(c || '').replace(/\D/g, '');
  if (c.length === 12) c = '0' + c;
  if (c.length !== 13 && c.length !== 8) return null;
  const d = [...c].map(Number), last = d.pop();
  const s = d.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0);
  return (10 - (s % 10)) % 10 === last ? c : null;
}
const byEan = (e) => [...films.values()].find((f) => (f.eans || []).includes(e));
const imdbUrl = (f) => f.imdb_id ? `https://www.imdb.com/title/${f.imdb_id}/` : 'https://www.imdb.com/find/?s=tt&q=' + encodeURIComponent(f.title + (f.year ? ' ' + f.year : ''));

/* ---------- data ---------- */
const filmsCol = () => collection(fs, 'users', user.uid, 'films');

function listen() {
  unsub?.(); films = new Map(); loaded = false; render();
  unsub = onSnapshot(filmsCol(), (snap) => {
    films = new Map(snap.docs.map((d) => [d.id, { ...d.data(), id: d.id }]));
    loaded = true; render();
  }, () => { loaded = true; render(); toast('Kunde inte läsa samlingen'); });
  getDoc(doc(fs, 'pro', user.uid)).then((d) => { isPro = !!d.data()?.active; render(); }).catch(() => {});
}

const clean = (f) => ({
  title: String(f.title).slice(0, 300), year: f.year || null, format: f.format || 'DVD', eans: f.eans || [],
  imdb_id: f.imdb_id || null, digital: !!f.digital, note: String(f.note || '').slice(0, 500), added: f.added || Date.now(),
});
async function save(f) {
  if (!f.id && !isPro && films.size >= FREE_LIMIT) {
    showMsg('Gratisversionen är full', `Du har ${FREE_LIMIT} filmer. Fullversionen med obegränsat antal filmer kommer snart att kunna köpas i appen.`);
    return null;
  }
  const ref = f.id ? doc(filmsCol(), f.id) : doc(filmsCol());
  const data = { ...clean(f), id: ref.id };
  films.set(ref.id, data); render();
  // Väntar inte på servern: skrivningen sparas i telefonen direkt och skickas när nätet finns
  setDoc(ref, clean(f)).catch((e) => toast('Kunde inte spara: ' + e.code));
  for (const ean of data.eans) contribute(ean, data);
  return data;
}
async function remove(f) {
  films.delete(f.id); render();
  deleteDoc(doc(filmsCol(), f.id)).catch(() => toast('Kunde inte ta bort'));
  toast(`"${f.title}" borttagen`, 'Ångra', () => setDoc(doc(filmsCol(), f.id), clean(f)));
}
// Gemensam katalog streckkod -> film. Första kopplingen vinner (reglerna tillåter bara att skapa, inte ändra).
async function contribute(ean, f) {
  try {
    const ref = doc(fs, 'catalog', ean);
    if ((await getDoc(ref)).exists()) return;
    await setDoc(ref, { title: f.title, year: f.year || null, format: f.format, imdb_id: f.imdb_id || null, by: user.uid, added: Date.now() });
  } catch {}
}
async function lookupEan(ean) {
  const d = await getDoc(doc(fs, 'catalog', ean));
  return d.exists() ? d.data() : null;
}
// Titel -> filmer på Wikidata (fri data, får användas kommersiellt). Anropas direkt från telefonen.
async function searchTitle(q, year) {
  const api = 'https://www.wikidata.org/w/api.php?origin=*&format=json&';
  const r = await fetch(api + new URLSearchParams({ action: 'wbsearchentities', search: q, language: 'sv', uselang: 'sv', type: 'item', limit: '15' }));
  const ids = ((await r.json()).search || []).map((x) => x.id);
  if (!ids.length) return [];
  const r2 = await fetch(api + new URLSearchParams({ action: 'wbgetentities', ids: ids.join('|'), props: 'labels|descriptions|claims', languages: 'sv|en|mul' }));
  const ents = (await r2.json()).entities || {};
  const out = [];
  for (const id of ids) {
    const e = ents[id]; if (!e) continue;
    const imdb = (e.claims?.P345 || []).map((c) => c.mainsnak?.datavalue?.value).find((v) => /^tt\d+$/.test(v || ''));
    if (!imdb) continue; // bara filmer/serier med IMDb-id
    const ys = (e.claims?.P577 || []).map((c) => +String(c.mainsnak?.datavalue?.value?.time || '').slice(1, 5)).filter((y) => y > 1880);
    const L = (k) => e.labels?.[k]?.value;
    out.push({ title: L('sv') || L('mul') || L('en') || q, year: ys.length ? Math.min(...ys) : null, imdb_id: imdb, desc: e.descriptions?.sv?.value || e.descriptions?.en?.value || '' });
  }
  if (year) out.sort((a, b) => Number(b.year === year) - Number(a.year === year));
  return out.slice(0, 6);
}

/* ---------- lista ---------- */
function render() {
  const all = [...films.values()], q = $('#q').value.trim(), nq = norm(q), dq = q.replace(/\D/g, '');
  let a = all.filter((f) => filter === 'all' || (filter === 'dig') === !!f.digital);
  if (q) a = a.filter((f) => norm(`${f.title} ${f.year || ''} ${f.note || ''}`).includes(nq) || (dq.length >= 4 && (f.eans || []).some((e) => e.includes(dq))));
  const s = $('#sort').value, byT = (x, y) => norm(x.title).localeCompare(norm(y.title), 'sv');
  a.sort(s === 'new' ? (x, y) => (y.added || 0) - (x.added || 0) : s === 'year' ? (x, y) => (y.year || 0) - (x.year || 0) || byT(x, y) : byT);
  const dig = all.filter((f) => f.digital).length;
  $('#stats').innerHTML = `<b>${all.length}</b> filmer · <b>${dig}</b> digitala${isPro ? '' : ` · gratis ${Math.min(all.length, FREE_LIMIT)}/${FREE_LIMIT}`}`;
  $('#list').innerHTML = a.length ? a.map((f) => `<li class="f${f.id === hitId ? ' hit' : ''}" data-id="${esc(f.id)}"><span class="sp ${esc(f.format)}"></span>
    <span class="nopos"></span>
    <div><div class="t">${esc(f.title)}</div><div class="meta">${f.year ? `<span>${esc(f.year)}</span>` : ''}<span>${f.format === 'UHD' ? '4K UHD' : esc(f.format || 'DVD')}</span>${(f.eans || []).length ? `<span>EAN ${esc(f.eans.join(', '))}</span>` : ''}${f.note ? `<span>${esc(f.note)}</span>` : ''}</div></div>
    <div class="acts"><button class="dig" data-a="dig" aria-pressed="${!!f.digital}">${f.digital ? '✓ Digital' : 'Ej digital'}</button><a class="ic imdb" href="${esc(imdbUrl(f))}" target="_blank" rel="noopener">IMDb</a><button class="ic" data-a="edit" aria-label="Redigera ${esc(f.title)}">✎</button></div></li>`).join('')
    : `<li class="empty">${!loaded && !all.length ? 'Laddar…' : all.length ? 'Inget matchar sökningen.' : 'Hyllan är tom. Skanna en streckkod för att börja.'}</li>`;
}

/* ---------- resultatpanel ---------- */
let found = null;
function showHit(f, head) {
  hitId = f.id;
  $('#res').innerHTML = `<div class="res ok"><h2>${esc(head)}: ${esc(f.title)}</h2><p>${f.year ? esc(f.year) + ' · ' : ''}${f.digital ? 'Finns digitalt på datorn' : 'Inte inlagd digitalt än'}</p><div class="row"><a class="btn" href="${esc(imdbUrl(f))}" target="_blank" rel="noopener">Öppna på IMDb</a><button class="btn" data-r="close">Stäng</button></div></div>`;
  render();
  setTimeout(() => document.querySelector('.f.hit')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
}
function showFound(d) {
  found = d; hitId = null; render();
  $('#res').innerHTML = `<div class="res"><h2>Du har inte den här</h2><p>Andra användare har registrerat streckkoden som:</p><div><div class="t" style="font-size:24px;font-weight:700">${esc(d.title)}</div><p>${d.year ? esc(d.year) + ' · ' : ''}${esc(d.format || 'DVD')} · EAN ${esc(d.ean)}</p></div>
    <div class="row" style="margin-top:12px"><button class="btn pri" data-r="quick">Lägg till i samlingen</button><button class="btn" data-r="edit">Ändra först</button><button class="btn" data-r="close">Stäng</button></div></div>`;
}
function showMissing(ean) {
  found = { ean }; hitId = null; render();
  $('#res').innerHTML = `<div class="res"><h2>Okänd streckkod</h2><p>Vi hittade ingen film för EAN ${esc(ean)}. Skriv in titeln en gång – sedan känner appen igen den, för dig och för alla andra.</p><div class="row"><button class="btn pri" data-r="edit">Lägg till</button><button class="btn" data-r="close">Stäng</button></div></div>`;
}
function showMsg(h, p) { $('#res').innerHTML = `<div class="res"><h2>${esc(h)}</h2><p>${esc(p)}</p><div class="row"><button class="btn" data-r="close">Stäng</button></div></div>`; }

$('#res').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-r]'); if (!b) return;
  const r = b.dataset.r;
  if (r === 'close') { $('#res').innerHTML = ''; hitId = null; render(); }
  if (r === 'edit') openForm({ title: found?.title || '', year: found?.year, format: found?.format, eans: found?.ean ? [found.ean] : [], imdb_id: found?.imdb_id });
  if (r === 'quick' && found) {
    b.disabled = true;
    const f = await save({ title: found.title, year: found.year, format: found.format || 'DVD', eans: [found.ean], imdb_id: found.imdb_id, digital: false, note: '' });
    if (f) showHit(f, 'Tillagd');
  }
});

/* ---------- skanna ---------- */
async function handleEan(ean) {
  const own = byEan(ean);
  if (own) return showHit(own, 'Du har den redan');
  showMsg('Söker…', `EAN ${ean}`);
  try {
    const d = await lookupEan(ean);
    d ? showFound({ ...d, ean }) : showMissing(ean);
  } catch { showMissing(ean); }
}
$('#bScan').onclick = async () => {
  if (!Capacitor.isNativePlatform()) { $('#q').focus(); return toast('Skanning fungerar i appen. Här kan du skriva siffrorna i sökfältet.'); }
  try {
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) { await BarcodeScanner.installGoogleBarcodeScannerModule(); return toast('Skannern installeras, försök igen om en liten stund'); }
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA] });
    const ean = barcodes.map((b) => eanOk(b.rawValue)).find(Boolean);
    if (ean) handleEan(ean); else if (barcodes.length) showMsg('Kunde inte läsa koden', 'Försök igen med bättre ljus.');
  } catch (e) { if (!/cancel/i.test(String(e?.message))) toast('Skanningen misslyckades'); }
};
$('#q').addEventListener('input', () => { const e = eanOk($('#q').value); if (e) handleEan(e); render(); });

/* ---------- formulär ---------- */
let editing = null, draft = {}, picked = null, sugT = 0;
function openForm(f = {}) {
  editing = f.id ? f : null; draft = f;
  const F = $('#form'); F.reset();
  $('#dTitle').textContent = f.id ? 'Redigera film' : 'Lägg till film'; $('#dDel').hidden = !f.id;
  F.title.value = f.title || ''; F.year.value = f.year || ''; F.format.value = f.format || 'DVD';
  F.eans.value = (f.eans || []).join(', '); F.note.value = f.note || ''; F.digital.checked = !!f.digital;
  picked = null; $('#sug').innerHTML = '';
  dupeHint(); $('#dlg').showModal(); if (!f.title) F.title.focus();
}
function dupeHint() {
  const t = norm($('#form').title.value), d = t && [...films.values()].find((x) => norm(x.title) === t && x.id !== editing?.id);
  const h = $('#dupe'); h.hidden = !d;
  if (d) h.textContent = `Du har redan "${d.title}"${d.year ? ' (' + d.year + ')' : ''}. Är det en annan utgåva kan du lägga streckkoden på den i stället.`;
}
$('#form').title.addEventListener('input', () => {
  dupeHint(); picked = null; clearTimeout(sugT);
  const q = $('#form').title.value.trim(); if (q.length < 2) { $('#sug').innerHTML = ''; return; }
  sugT = setTimeout(async () => {
    let list = []; try { list = await searchTitle(q, +$('#form').year.value || null); } catch {}
    if ($('#form').title.value.trim() !== q) return;
    sugs = list;
    $('#sug').innerHTML = list.map((c, i) => `<button type="button" class="sg" data-i="${i}"><b>${esc(c.title)}</b> ${c.year ? esc(c.year) : ''}<small>${esc(c.desc)}</small></button>`).join('');
  }, 450);
});
let sugs = [];
$('#sug').addEventListener('click', (e) => {
  const b = e.target.closest('.sg'); if (!b) return;
  picked = sugs[+b.dataset.i]; const F = $('#form');
  F.title.value = picked.title; if (picked.year) F.year.value = picked.year;
  $('#sug').innerHTML = `<p class="hint">✓ Kopplad till IMDb ${esc(picked.imdb_id)}</p>`; dupeHint();
});
$('#dlg').addEventListener('close', async () => {
  const v = $('#dlg').returnValue, F = $('#form');
  if (v === 'del' && editing) return remove(editing);
  if (v !== 'save') return;
  const title = F.title.value.trim(); if (!title) return;
  const year = +F.year.value.replace(/\D/g, '').slice(0, 4) || null;
  // IMDb-id från valt förslag, eller det filmen redan hade om titeln inte ändrats
  const meta = { imdb_id: picked?.imdb_id ?? (norm(title) === norm(draft.title) ? draft.imdb_id ?? null : null), year: picked?.year ?? null };
  const eans = [...new Set(F.eans.value.split(/[,\s]+/).map(eanOk).filter(Boolean))];
  const f = await save({ ...(editing || {}), title, format: F.format.value, eans, note: F.note.value.trim(), digital: F.digital.checked, ...meta, year: year || meta.year || null });
  if (f) showHit(f, editing ? 'Sparad' : 'Tillagd');
});

/* ---------- övrigt ---------- */
function toast(msg, act, fn) {
  document.querySelector('.toast')?.remove();
  const d = document.createElement('div'); d.className = 'toast';
  const s = document.createElement('span'); s.textContent = msg; d.append(s);
  if (act) { const b = document.createElement('button'); b.textContent = act; b.onclick = () => { fn(); d.remove(); }; d.append(b); }
  document.body.append(d); setTimeout(() => d.remove(), act ? 7000 : 3500);
}
$('#bAdd').onclick = () => openForm({});
$('#sort').onchange = render;
document.querySelectorAll('.chip').forEach((c) => (c.onclick = () => { filter = c.dataset.f; document.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', x === c)); render(); }));
$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const f = films.get(b.closest('li').dataset.id); if (!f) return;
  if (b.dataset.a === 'dig') save({ ...f, digital: !f.digital });
  if (b.dataset.a === 'edit') openForm(f);
});

/* ---------- konto ---------- */
// Alla får ett anonymt konto direkt. Vill man kunna byta telefon kopplar man en e-post till kontot.
function renderAcct() {
  const anon = user?.isAnonymous;
  $('#acctText').textContent = !user ? 'Ansluter…' : anon
    ? 'Samlingen sparas i telefonen och säkerhetskopieras. Koppla en e-post för att kunna hämta den på en ny telefon.'
    : 'Inloggad som ' + user.email + '. Samlingen finns på alla telefoner där du loggar in.';
  $('#acctForm').hidden = !anon; $('#bOut').hidden = !user || anon;
}
const authMsg = (e) => ({
  'auth/email-already-in-use': 'E-posten används redan. Välj "Logga in" i stället.',
  'auth/invalid-credential': 'Fel e-post eller lösenord.', 'auth/wrong-password': 'Fel e-post eller lösenord.',
  'auth/weak-password': 'Lösenordet måste vara minst 6 tecken.', 'auth/invalid-email': 'Ogiltig e-postadress.',
  'auth/network-request-failed': 'Ingen internetanslutning.',
})[e.code] || 'Något gick fel (' + e.code + ')';
$('#acctForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const F = e.target, mode = e.submitter?.value, err = $('#authErr'); err.textContent = '';
  const email = F.email.value.trim(), pw = F.password.value;
  try {
    if (mode === 'link') {
      await linkWithCredential(user, EmailAuthProvider.credential(email, pw));
      user = auth.currentUser; renderAcct(); toast('Klart! Samlingen är kopplad till ' + email);
    } else {
      // Logga in på befintligt konto och ta med filmerna från den här telefonen
      const local = [...films.values()];
      const cred = await signInWithEmailAndPassword(auth, email, pw);
      if (local.length) {
        const have = await getDocs(collection(fs, 'users', cred.user.uid, 'films'));
        const known = new Set(have.docs.map((d) => norm(d.data().title) + '|' + (d.data().year || '')));
        const batch = writeBatch(fs);
        for (const f of local) if (!known.has(norm(f.title) + '|' + (f.year || ''))) batch.set(doc(collection(fs, 'users', cred.user.uid, 'films')), clean(f));
        await batch.commit();
      }
    }
    F.reset();
  } catch (x) { err.textContent = authMsg(x); }
});
$('#bOut').onclick = async () => { await signOut(auth); };

onAuthStateChanged(auth, (u) => {
  if (!u) { user = null; renderAcct(); signInAnonymously(auth).catch(() => { $('#acctText').textContent = 'Ingen anslutning – försöker igen när du öppnar appen nästa gång.'; }); return; }
  if (user?.uid === u.uid) return;
  user = u; renderAcct(); listen();
});
render();
