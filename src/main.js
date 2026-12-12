import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';
import * as db from './store.js';
import { takeCover } from './photo.js';
import { tryCode, codeUnlocked, codesEnabled } from './codes.js';
import { canTranslate, translateText } from './translate.js';
import { searchTitle, identify, enrich, members, norm, plot, imdbFrom, diagnose, setLang, getLang, phoneLang, LANGS, LANG_NAMES } from './wikidata.js';
import { buildCollections } from './collections.js';
import * as billing from './billing.js';

const FREE_LIMIT = 50;
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ICON = {
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12.6 12 20l-7.5-7.4A5 5 0 1 1 12 6.1a5 5 0 1 1 7.5 6.5z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="9" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m7.5 12 3 3 6-6"/></svg>',
  no: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 7v6M12 17h.01"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
};

/* ---------- tillstånd ---------- */
let films = [], byId = new Map(), user = null, pro = billing.cachedPro() || codeUnlocked(), grantPro = false, loaded = false, unsub = null;
const ui = { tab: 'hylla', q: '', filter: 'all', shelf: '', sort: 'title', view: 'grid', col: null, lastShelf: '', lang: 'auto' };
try { Object.assign(ui, JSON.parse(localStorage.getItem('fh.ui') || '{}'), { col: null, q: '' }); } catch { /* inget sparat */ }
setLang(ui.lang);
const saveUi = () => { try { localStorage.setItem('fh.ui', JSON.stringify({ filter: ui.filter, shelf: ui.shelf, sort: ui.sort, view: ui.view, lastShelf: ui.lastShelf, lang: ui.lang })); } catch { /* ok */ } };
const own = () => films.filter((f) => !f.wish);
const wishes = () => films.filter((f) => f.wish);
const shelves = () => [...new Set(own().map((f) => f.shelf).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'sv', { numeric: true }));

/* ---------- hjälp ---------- */
function eanOk(c) {
  c = String(c || '').replace(/\D/g, '');
  if (c.length === 12) c = '0' + c;
  if (c.length !== 13 && c.length !== 8) return null;
  const d = [...c].map(Number), last = d.pop();
  const s = d.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0);
  return (10 - (s % 10)) % 10 === last ? c : null;
}
// Färg från titeln (gyllene vinkeln sprider färgerna jämnt)
const hue = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return Math.round((h % 1000) * 137.508) % 360; };
const imdbUrl = (f) => (f.imdb_id ? `https://www.imdb.com/title/${f.imdb_id}/` : 'https://www.imdb.com/find/?s=tt&q=' + encodeURIComponent(f.title + (f.year ? ' ' + f.year : '')));
const fmt = (f) => (f === 'UHD' ? '4K UHD' : f || 'DVD');
const byTitle = (a, b) => norm(a.title).localeCompare(norm(b.title), 'sv');

// Ett genererat fodral: färg från titeln, band efter format
function cover(f, cls = '') {
  const t = String(f.title || ''), lw = Math.max(0, ...t.split(/\s+/).map((w) => w.length));
  const len = (t.length > 26 ? ' t-xl' : t.length > 14 ? ' t-long' : '') + (lw > 11 ? ' w-xl' : lw > 8 ? ' w-long' : '');
  const band = f.format === 'Blu-ray' ? '<span class="band Blu-ray">Blu-ray</span>' : f.format === 'UHD' ? '<span class="band UHD">4K Ultra HD</span>' : '<span class="dvd">DVD</span>';
  const dg = f.ripped && !f.wish ? `<span class="dg" title="Rippad">${ICON.check}<span class="sr">Rippad</span></span>` : '';
  const pic = f.cover || f.poster;
  if (pic) return `<div class="cv photo ${cls}${f.wish ? ' wish' : ''}" aria-hidden="true"><img src="${esc(pic)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.remove('photo');this.remove()">${dg}</div>`;
  return `<div class="cv ${cls}${len}${f.wish ? ' wish' : ''}" style="--h:${hue(t)}" aria-hidden="true">${band}<span class="ct">${esc(t)}</span>${f.year ? `<span class="cy">${esc(f.year)}</span>` : ''}${dg}</div>`;
}
const tile = (f) => `<button class="it" data-film="${esc(f.id)}">${cover(f)}<span class="nm">${esc(f.title)}</span>${f.year ? `<span class="yr">${esc(f.year)}</span>` : ''}</button>`;
const row = (f) => `<li><div class="li"><button class="lib" data-film="${esc(f.id)}">${cover(f, 'xs')}<span class="tx"><span class="nm">${esc(f.title)}</span><br><span class="mt">${[f.year, fmt(f.format), f.shelf].filter(Boolean).map(esc).join(' · ')}</span></span></button>${f.wish ? '' : `<button class="badge${f.ripped ? ' on' : ''}" data-rip="${esc(f.id)}" aria-pressed="${!!f.ripped}" aria-label="${esc(f.title)}: ${f.ripped ? 'rippad' : 'inte rippad'}">${f.ripped ? 'Rippad ✓' : 'Att rippa'}</button>`}</div></li>`;

/* ---------- vyer ---------- */
let lastView = '', rq = 0;
// Bakgrundsuppdateringar ritas om högst en gång per bildruta (ingen flimmer)
const scheduleRender = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; render(); }); };
function render() {
  const v = $('#view');
  document.querySelectorAll('.tab[data-tab]').forEach((t) => t.setAttribute('aria-current', t.dataset.tab === ui.tab ? 'page' : 'false'));
  const html = ui.tab === 'samlingar' ? (ui.col ? viewCollection() : viewCollections()) : ui.tab === 'onskelista' ? viewWish() : ui.tab === 'mer' ? viewMore() : viewShelf();
  const keepFocus = document.activeElement?.id === 'q';
  const key = ui.tab + '|' + (ui.col || '');
  v.innerHTML = `<div class="view${key !== lastView ? ' enter' : ''}">${html}</div>`; lastView = key;
  if (ui.tab === 'mer' && !pro) showPrice();
  if (keepFocus) { const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const remindLater = () => { try { return +localStorage.getItem('fh.remind') > Date.now(); } catch { return false; } };
function viewShelf() {
  const all = own();
  const head = `<div class="hd"><div><h1>Hyllan</h1>${loaded && all.length ? '' : ''}</div><button class="addbtn" data-act="add" aria-label="Lägg till film">+</button></div>`;
  if (!loaded) return head + `<p class="lead">Hämtar din samling …</p><div class="grid" style="margin-top:16px">${Array(6).fill('<div class="it"><div class="cv skel"></div></div>').join('')}</div>`;
  if (!all.length) return head + emptyShelf();
  const rip = all.filter((f) => f.ripped).length, left = all.length - rip, sh = shelves();
  if (ui.shelf && !sh.includes(ui.shelf)) ui.shelf = '';
  const nq = norm(ui.q), dq = ui.q.replace(/\D/g, '');
  let a = all.filter((f) => (ui.filter === 'all' || (ui.filter === 'rip' ? f.ripped : ui.filter === 'torip' ? !f.ripped : f.format === ui.filter)) && (!ui.shelf || f.shelf === ui.shelf));
  if (ui.q) a = a.filter((f) => norm(`${f.title} ${f.otitle || ''} ${f.year || ''} ${f.shelf || ''} ${f.note || ''} ${(f.directors || []).map((d) => d.l).join(' ')}`).includes(nq) || (dq.length >= 4 && (f.eans || []).some((e) => e.includes(dq))));
  a.sort(ui.sort === 'shelf' ? (x, y) => String(x.shelf || '~').localeCompare(String(y.shelf || '~'), 'sv', { numeric: true }) || byTitle(x, y) : ui.sort === 'new' ? (x, y) => (y.added || 0) - (x.added || 0) : ui.sort === 'year' ? (x, y) => (y.year || 0) - (x.year || 0) || byTitle(x, y) : byTitle);
  const chip = (k, l) => `<button class="chip" data-filter="${k}" aria-pressed="${ui.filter === k}">${l}</button>`;
  const remind = all.length >= 10 && user?.isAnonymous && !remindLater();
  return `${head}<p class="lead"><b>${plural(all.length, 'film', 'filmer')}</b>${left ? ` · ${left} kvar att rippa` : ' · allt rippat'}${!pro && all.length >= 40 ? ` · gratis ${Math.min(all.length, FREE_LIMIT)}/${FREE_LIMIT}` : ''}</p>
    <div class="prog thin" title="Rippat ${rip} av ${all.length}"><i style="width:${Math.round((rip / all.length) * 100)}%"></i></div>
    ${remind ? `<div class="work warnbox"><span><b>Spara samlingen med din e-post</b><small>Just nu finns den bara i den här telefonen. Med e-post får du tillbaka den om du byter telefon.</small></span><span class="row" style="margin:8px 0 0;gap:8px"><button class="btn sm pri" data-tab="mer">Spara med e-post</button><button class="btn sm ghost" data-act="remindlater">Inte nu</button></span></div>` : ''}
    <div class="search">${ICON.search}<input class="inp" id="q" type="search" placeholder="Sök titel, regissör, plats eller EAN" value="${esc(ui.q)}" autocomplete="off" aria-label="Sök i hyllan"></div>
    <div class="chips" role="group" aria-label="Filter">${chip('all', 'Alla')}${chip('torip', `Att rippa (${left})`)}${chip('rip', `Rippade (${rip})`)}${chip('DVD', 'DVD')}${chip('Blu-ray', 'Blu-ray')}${chip('UHD', '4K')}</div>
    <div class="tools"><select id="sort" aria-label="Sortera"><option value="title"${ui.sort === 'title' ? ' selected' : ''}>A–Ö</option><option value="new"${ui.sort === 'new' ? ' selected' : ''}>Senast tillagda</option><option value="year"${ui.sort === 'year' ? ' selected' : ''}>Utgivningsår</option><option value="shelf"${ui.sort === 'shelf' ? ' selected' : ''}>Plats</option></select>
      ${sh.length ? `<select id="shelfSel" aria-label="Plats"><option value="">Alla platser</option>${sh.map((s) => `<option${s === ui.shelf ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}
      <span class="seg" role="group" aria-label="Visning"><button data-view="grid" aria-pressed="${ui.view === 'grid'}" aria-label="Fodral">${ICON.grid}</button><button data-view="list" aria-pressed="${ui.view === 'list'}" aria-label="Lista">${ICON.list}</button></span></div>
    ${a.length ? (ui.view === 'grid' ? `<div class="grid">${a.map(tile).join('')}</div>` : `<ul class="list">${a.map(row).join('')}</ul>`)
      : ui.q ? `<div class="note">Ingen film på hyllan matchar "${esc(ui.q)}".</div><div class="row"><button class="btn pri" data-addtitle="${esc(ui.q)}">Lägg till "${esc(ui.q)}"</button></div>` : '<div class="note">Inga filmer i det här filtret.</div>'}
    <div class="row" style="margin-top:22px"><button class="btn ghost" data-act="add">Lägg till film</button></div>`;
}
function emptyShelf() {
  const demo = ['Hyllan', 'är', 'tom', 'än'].map((t, i) => cover({ title: t, format: ['DVD', 'Blu-ray', 'DVD', 'UHD'][i] })).join('');
  return `<div class="empty"><div class="shelf">${demo}</div><h3>Börja med en film</h3><p>Välj hur du vill lägga till den. ${pro ? '' : `Prova gratis med upp till ${FREE_LIMIT} filmer.`}</p>${addChoices()}</div>`;
}
const addChoices = () => `<div class="choices">
  <button class="choice" data-act="scan">${ICON.scan}<span><b>Skanna streckkoden</b><small>Snabbast. Rikta kameran mot baksidan.</small></span></button>
  <button class="choice" data-act="addphoto">${ICON.camera}<span><b>Fotografera framsidan</b><small>Appen läser titeln och hittar filmen.</small></span></button>
  <button class="choice" data-act="addtype">${ICON.pen}<span><b>Skriv titeln</b><small>Förslag visas medan du skriver.</small></span></button></div>`;
function viewCollections() {
  const C = buildCollections(films), all = own();
  const pending = all.filter((f) => !f.wdAt).length;
  const card = (c, feat) => `<button class="col${feat ? ' feat' : ''}" data-col="${esc(c.key)}"><div class="fan">${c.films.slice(0, 3).map((f) => cover(f)).join('')}</div><div><div class="nm">${esc(c.title)}</div><div class="mt">${c.films.length} ${c.films.length === 1 ? 'film' : 'filmer'} · ${esc(c.sub)}</div></div></button>`;
  const sec = (h, list, feat) => (list.length ? `<h2>${h}</h2><div class="cols">${list.map((c) => card(c, feat)).join('')}</div>` : '');
  const body = sec('Utvalda', C.featured, true) + sec('Filmserier', C.series) + sec('Smarta samlingar', C.smart) + sec('Platser', C.shelves) + sec('Regissörer', C.directors) + sec('Genrer', C.genres) + sec('Årtionden', C.decades);
  return `<h1>Samlingar</h1><p class="lead">Sorteras automatiskt – serier, studior, regissörer och genrer.</p>
    ${pending ? `<div class="note">Hämtar filmfakta för ${pending} ${pending === 1 ? 'film' : 'filmer'}. Samlingarna fylls på av sig själva.</div>` : ''}
    ${body || `<div class="empty"><h3>Inga samlingar än</h3><p>Lägg till några filmer så sorteras de automatiskt, till exempel i Disney Klassiker eller James Bond.</p></div>`}`;
}

const colCache = new Map();
function findCol(key) { const C = buildCollections(films); return Object.values(C).flat().find((c) => c.key === key); }
function viewCollection() {
  const c = findCol(ui.col);
  if (!c) { ui.col = null; return viewCollections(); }
  const m = c.query ? colCache.get(c.key) : null;
  const ownWd = new Set(films.map((f) => f.wd).filter(Boolean)), ownImdb = new Set(films.map((f) => f.imdb_id).filter(Boolean));
  const missing = Array.isArray(m) ? m.filter((x) => !ownWd.has(x.wd) && !ownImdb.has(x.imdb_id)) : [];
  const total = Array.isArray(m) && m.length ? Math.max(m.length, c.films.length) : null;
  if (c.query && !colCache.has(c.key)) loadMembers(c);
  return `<button class="back" data-act="back">${ICON.back}Samlingar</button><h1>${esc(c.title)}</h1>
    <p class="lead">${total ? `Du har <b>${c.films.length}</b> av <b>${total}</b>` : `<b>${c.films.length}</b> ${c.films.length === 1 ? 'film' : 'filmer'}`} · ${esc(c.sub)}</p>
    ${total ? `<div class="prog" style="margin:12px 0 4px"><i style="width:${Math.round((c.films.length / total) * 100)}%"></i></div>` : ''}
    <div class="grid" style="margin-top:18px">${[...c.films].sort((a, b) => (a.year || 0) - (b.year || 0)).map(tile).join('')}</div>
    ${c.query ? `<h2>Saknas i samlingen</h2>${m === 'loading' || m === undefined ? '<div class="note">Letar efter fler filmer…</div>' : m === 'error' ? '<div class="note">Kunde inte hämta listan just nu. Försök igen senare.</div>'
      : missing.length ? `<div>${missing.map((x) => `<div class="miss">${cover({ ...x, format: 'DVD' }, 'xs')}<div class="tx"><b>${esc(x.title)}</b><br><span class="small">${esc(x.year || '')}</span></div><button class="btn sm" data-wishadd="${esc(x.wd)}">+ Önskelista</button></div>`).join('')}</div>`
      : Array.isArray(m) && !m.length ? '<div class="note">Wikidata har ingen lista för den här samlingen än.</div>' : '<div class="note">Du har alla filmer vi känner till i den här samlingen.</div>'}<p class="small" style="margin-top:10px">Listan kommer från Wikidata och kan innehålla kortfilmer eller sakna en del titlar.</p>` : ''}`;
}
async function loadMembers(c) {
  colCache.set(c.key, 'loading');
  try { colCache.set(c.key, await members(c.query)); } catch { colCache.set(c.key, 'error'); setTimeout(() => colCache.delete(c.key), 60000); }
  if (ui.col === c.key) render();
}

function viewWish() {
  const w = wishes().sort(byTitle);
  return `<h1>Önskelista</h1><p class="lead">Filmer du vill ha. Skanna i butiken så ser du direkt om den står här.</p>
    ${w.length ? `<ul class="list" style="margin-top:16px">${w.map((f) => `<li><div class="li" style="cursor:default">${cover(f, 'xs')}<button class="tx" data-film="${esc(f.id)}" style="border:0;background:none;text-align:left;padding:0;cursor:pointer"><span class="nm">${esc(f.title)}</span><br><span class="mt">${[f.year, fmt(f.format)].filter(Boolean).map(esc).join(' · ')}</span></button><button class="btn sm ok" data-bought="${esc(f.id)}">Köpt</button></div></li>`).join('')}</ul>`
      : `<div class="empty"><h3>Inget på önskelistan</h3><p>Lägg till filmer härifrån, från en samling under "Saknas", eller när du skannar en film du inte har.</p></div>`}
    <div class="row" style="margin-top:18px"><button class="btn" data-act="addwish">Lägg till önskan</button></div>`;
}

function viewMore() {
  const all = own(), n = all.length || 1, dig = all.filter((f) => f.ripped).length;
  const by = (k) => all.filter((f) => f.format === k).length;
  const bar = (l, v, max) => `<div class="bar"><span>${l}</span><span class="tr"><i style="width:${max ? Math.round((v / max) * 100) : 0}%"></i></span><span class="n">${v}</span></div>`;
  const dec = new Map(); for (const f of all) if (f.year) { const d = Math.floor(f.year / 10) * 10; dec.set(d, (dec.get(d) || 0) + 1); }
  const decs = [...dec.entries()].sort((a, b) => a[0] - b[0]), dmax = Math.max(0, ...decs.map((d) => d[1]));
  const fmax = Math.max(by('DVD'), by('Blu-ray'), by('UHD'));
  const anon = user?.isAnonymous;
  return `<h1>Mer</h1>
    <div class="card" style="margin-top:16px"><h2>Statistik</h2>
      <div class="kpis"><div><b>${all.length}</b><small>filmer</small></div><div><b>${dig}</b><small>rippade</small></div><div><b>${wishes().length}</b><small>önskningar</small></div></div>
      <div class="bars">${bar('DVD', by('DVD'), fmax)}${bar('Blu-ray', by('Blu-ray'), fmax)}${bar('4K UHD', by('UHD'), fmax)}</div>
      ${decs.length ? `<h2 style="font-size:19px;margin:18px 0 8px">Per årtionde</h2><div class="bars">${decs.map(([d, v]) => bar(d + '-tal', v, dmax)).join('')}</div>` : ''}
      ${all.length ? `<p class="small" style="margin:12px 0 0">${Math.round((dig / n) * 100)} % av samlingen är rippad till datorn.</p>` : ''}
    </div>
    <div class="card"><h2>${pro ? 'Fullversion' : 'Gratisversion'}</h2>
      <p class="lead">${pro ? 'Tack för ditt stöd! Du kan ha obegränsat antal filmer.' : `Upp till ${FREE_LIMIT} filmer på hyllan. Fullversionen är ett engångsköp – inga prenumerationer.`}</p>
      ${pro ? '' : '<div class="row" style="margin-top:12px"><button class="btn pri" data-act="buy" id="buyMer">Köp fullversion</button><button class="btn" data-act="restore">Återställ köp</button></div>' + (codesEnabled ? '<form id="codeForm" class="fm" style="margin-top:12px"><input class="inp" name="code" placeholder="Testversion: har du en kod?" autocomplete="off" autocapitalize="characters"><button class="btn">Lås upp med kod</button></form>' : '')}</div>
    <div class="card"><h2>Ditt konto</h2>
      <p class="lead" id="acctText">${!user ? 'Ansluter …' : anon ? 'Just nu finns samlingen bara i den här telefonen. Spara den med e-post så får du tillbaka den om du byter telefon eller installerar om appen.' : 'Inloggad som ' + esc(user.email) + '. Samlingen finns på alla telefoner där du loggar in.'}</p>
      ${anon ? `<form id="acctForm" class="fm" style="margin-top:12px"><input class="inp" name="email" type="email" placeholder="E-post" autocomplete="email" required><input class="inp" name="password" type="password" placeholder="Lösenord (minst 6 tecken)" autocomplete="new-password" minlength="6" required><div class="err" id="authErr"></div><div class="row"><button class="btn pri" value="link">Spara med e-post</button><button class="btn" value="in">Jag har redan ett konto</button></div><button type="button" class="more" data-act="forgot">Glömt lösenordet?</button></form>` : user ? '<div class="row" style="margin-top:12px"><button class="btn" data-act="logout">Logga ut</button></div>' : ''}
      ${user ? '<button class="more" style="color:var(--warn);margin-top:6px" data-act="delacct">Radera mitt konto och alla mina filmer</button>' : ''}
    </div>
    <div class="card"><h2>Språk för filminfo</h2><p class="lead">Handlingen och namn på språk, länder och genrer visas på det här språket när det finns.</p>
      <select class="inp" id="langSel" style="margin-top:12px"><option value="auto"${ui.lang === 'auto' ? ' selected' : ''}>Telefonens språk (${esc(LANG_NAMES[phoneLang()])})</option>${Object.entries(LANG_NAMES).map(([k, v]) => `<option value="${k}"${ui.lang === k ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></div>
    <div class="card"><h2>Säkerhetskopia</h2><p class="lead">Kopiera hela samlingen som text, eller klistra in en lista med titlar.</p>
      <div class="row" style="margin-top:12px"><button class="btn" data-act="export">Kopiera samlingen</button><button class="btn" data-act="import">Importera lista</button></div>
      <details style="margin-top:12px"><summary class="small">Felsökning</summary><div class="row" style="margin-top:8px"><button class="btn ghost" data-act="reenrich">Hämta filmfakta igen</button><button class="btn ghost" data-act="diag">Testa anslutningen</button></div><div id="diagOut" class="small" style="margin-top:8px"></div></details></div>
    <p class="small">Filmfakta från Wikidata (fri data, CC0). IMDb-länkar går till imdb.com. Filmhyllan är inte kopplad till IMDb eller något filmbolag.</p>`;
}

const safeUrl = (u) => (/^https:\/\//.test(String(u || '')) ? u : '#');
/* ---------- ark ---------- */
const sheet = $('#sheet');
let sheetFilm = null;
function openSheet(html, filmId = null) { sheetFilm = filmId; $('#sheetBody').innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const closeSheet = () => { sheetFilm = null; if (sheet.open) sheet.close(); };
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

function filmSheet(f, refresh) {
  sheetFilm = f.id;
  const C = buildCollections(films), keys = new Set(Object.values(C).flat().map((c) => c.key));
  const tags = (list, kind) => (list || []).map((x) => (kind && keys.has(kind + '-' + x.id) ? `<button class="tag" data-goto="${kind}-${esc(x.id)}">${esc(x.l)}</button>` : `<span class="tag">${esc(x.l)}</span>`)).join('');
  const fact = (k, v) => (v ? `<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>` : '');
  const list = (a) => (a || []).map((x) => esc(x.l)).join(', ');
  const st = enrichState.get(f.id);
  const info = st === 'loading' || (!f.wdAt && !st) ? '<div class="note">Hämtar filminfo – handling, skådespelare, språk …</div>'
    : st === 'notfound' || (f.wdAt && !f.wd) ? `<div class="note">Hittade ingen filminfo för "${esc(f.title)}". Tryck <b>Redigera</b> och klistra in filmens IMDb-länk, så hämtas allt automatiskt.</div>`
    : st?.startsWith('error') ? `<div class="note" title="${esc(st.slice(7))}">Filminfon kunde inte hämtas just nu – kontrollera internet. <button class="btn sm" data-retry="${esc(f.id)}">Försök igen</button></div>` : '';
  const meta = [f.otitle && f.otitle !== f.title ? f.otitle : '', f.year, f.runtime ? `${Math.floor(f.runtime / 60)}\u00a0h ${f.runtime % 60}\u00a0min`.replace(' ', '\u00a0') : '', fmt(f.format)].filter(Boolean).map(esc).join(' · ');
  const html = `<button class="x" data-act="close" aria-label="Stäng">×</button><div class="hero">${cover(f, 'lg')}<div><h3 id="sheetTitle">${esc(f.title)}</h3><p class="sub">${meta}${f.imdb_id ? ` · <a href="${esc(imdbUrl(f))}" target="_blank" rel="noopener">IMDb</a>` : ''}</p>
      ${f.wish ? '<p class="sub" style="color:var(--acc2);font-weight:600">På önskelistan</p>' : f.shelf ? `<p class="sub"><button class="tag" data-shelf="${esc(f.shelf)}">Står på: ${esc(f.shelf)}</button></p>` : ''}
      ${(f.genres || []).length ? `<div class="tags" style="margin-top:8px">${tags(f.genres.slice(0, 3))}</div>` : ''}</div></div>
    ${info}
    <div id="plot">${f.wd ? '<p class="plot mut">Hämtar handlingen …</p>' : ''}</div>
    ${f.wish ? '' : `<label class="sw"><span><b>Rippad till datorn</b><small>${f.ripped ? 'Klar – finns som fil' : 'Kvar att jobba med'}</small></span><input type="checkbox" id="swDig"${f.ripped ? ' checked' : ''}></label>`}
    <dl class="facts">${fact('Regi', (f.directors || []).length && `<span class="tags">${tags(f.directors, 'd')}</span>`)}${fact('Skådespelare', list(f.cast))}${fact('Manus', list(f.writers))}${fact('Musik', list(f.composers))}${fact('Språk', list(f.langs))}${fact('Land', list(f.countries))}${fact('Serie', (f.series || []).length && `<span class="tags">${tags(f.series, 's')}</span>`)}${fact('Studio', list((f.studios || []).slice(0, 3)))}${!f.cover && f.poster ? fact('Omslag', '<a href="' + esc(f.poster.replace('Special:FilePath/', 'File:').replace(/\?width=\d+$/, '')) + '" target="_blank" rel="noopener">Wikimedia Commons</a> (fri licens)') : ''}${fact('EAN', (f.eans || []).map(esc).join(', '))}${fact('Anteckning', esc(f.note))}</dl>
    <div class="row">${f.wish ? `<button class="btn ok" data-bought="${esc(f.id)}">Köpt – flytta till hyllan</button>` : ''}<button class="btn pri" data-edit="${esc(f.id)}">Redigera</button><button class="btn" data-photo="${esc(f.id)}">${f.cover ? 'Byt omslag' : 'Fotografera omslag'}</button></div>
    <div class="row" style="margin-top:10px;justify-content:space-between">${f.imdb_id ? '' : `<a class="more" href="${esc(imdbUrl(f))}" target="_blank" rel="noopener">Sök på IMDb</a>`}<button class="more" data-photo="${esc(f.id)}" data-gallery="1">Omslag från galleriet</button>${f.cover ? `<button class="more" data-nophoto="${esc(f.id)}">Ta bort bilden</button>` : ''}<button class="more" data-del="${esc(f.id)}" style="color:var(--warn)">Ta bort filmen</button></div>`;
  if (refresh) { const y = sheet.scrollTop; $('#sheetBody').innerHTML = html; sheet.scrollTop = y; } else openSheet(html, f.id);
  $('#swDig')?.addEventListener('change', (e) => { update(f.id, { ripped: e.target.checked }); e.target.closest('.sw').querySelector('small').textContent = e.target.checked ? 'Klar – finns som fil' : 'Kvar att jobba med'; });
  if (f.wd) showPlot(f).catch(() => { const el = $('#plot'); if (el) el.innerHTML = '<p class="small">Kunde inte hämta handlingen just nu.</p>'; });
}

// Handlingen: 1) gemensamt sparad i molnet, 2) annars från Wikipedia (+ översättning i telefonen),
// som då sparas i molnet så att nästa användare får den direkt.
async function showPlot(f) {
  const want = getLang();
  const draw = (p) => {
    const el = $('#plot'); if (!el || sheetFilm !== f.id) return false;
    if (!p.text) { el.innerHTML = ''; return false; }
    const long = p.text.length > 420, link = `<a href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">${esc(LANGS[p.src] || p.src)} Wikipedia</a>`;
    el.innerHTML = `<h4 class="ph">${p.isPlot ? 'Handling' : 'Om filmen'}</h4><p class="plot${long ? ' clamp' : ''}" id="plotText"></p>${long ? '<button class="more" data-act="more">Läs mer</button>' : ''}
      <p class="small" id="plotSrc">${p.mt ? `Maskinöversatt från ${link}` : p.src !== want ? `Finns inte på ${esc(LANGS[want])} – visas på ${esc(LANGS[p.src])}. Från ${link}` : `Från ${link}`} (CC BY-SA 4.0)</p>`;
    $('#plotText').textContent = p.text;
    return true;
  };
  const shared = await db.sharedPlotGet(f.wd, want);
  if (shared) return draw(shared);
  const w = await plot(f);
  const p = { text: w.text, isPlot: w.isPlot, src: w.lang, url: w.url, mt: false };
  if (!draw(p)) return;
  if (w.lang === want) return db.sharedPlotPut(f.wd, want, { ...w });
  // Saknas på valt språk: översätt i telefonen och spara översättningen i molnet
  if (!canTranslate()) return;
  const src = $('#plotSrc');
  src.innerHTML = `Översätter till ${esc(LANGS[want])} … (första gången hämtas en språkfil, kräver wifi)`;
  try {
    const tr = await translateText(w.text, w.lang, want, f.wd);
    db.sharedPlotPut(f.wd, want, { ...w, text: tr, mt: true });
    if (sheetFilm !== f.id || !$('#plotText')) return;
    draw({ ...p, text: tr, mt: true });
    $('#plotSrc').insertAdjacentHTML('beforeend', ' <button class="more" data-act="orig">Visa originalet</button>');
    $('#plotText').dataset.orig = w.text;
  } catch (e) {
    if (sheetFilm !== f.id || !$('#plotSrc')) return;
    $('#plotSrc').innerHTML = `Finns inte på ${esc(LANGS[want])} – visas på ${esc(LANGS[w.lang])}${/wifi/i.test(e?.message || '') ? ' (översättningen behöver wifi första gången)' : ''}. Från <a href="${esc(safeUrl(w.url))}" target="_blank" rel="noopener">${esc(LANGS[w.lang])} Wikipedia</a> (CC BY-SA 4.0)`;
  }
}

function buzz(ok) { Haptics.notification({ type: ok ? NotificationType.Success : NotificationType.Warning }).catch(() => {}); }
function scanSheet(state) {
  const { ean, f, hit } = state;
  buzz(!!f && !f.wish);
  if (f) {
    return openSheet(`<div class="status ${f.wish ? 'wish' : 'ok'}">${f.wish ? ICON.heart : ICON.ok}${f.wish ? 'Den står på din önskelista!' : 'Du har den redan'}</div>
      <div class="hero">${cover(f, 'lg')}<div><h3>${esc(f.title)}</h3><p class="sub">${[f.year, fmt(f.format)].filter(Boolean).map(esc).join(' · ')}</p>${f.wish ? '' : `${f.shelf ? `<p class="sub" style="color:var(--ink);font-weight:600">Står på: ${esc(f.shelf)}</p>` : ''}<p class="sub">${f.ripped ? 'Rippad till datorn' : 'Inte rippad än'}</p>`}</div></div>
      <div class="row" style="margin-top:14px">${f.wish ? `<button class="btn ok" data-bought="${esc(f.id)}">Köpt – flytta till hyllan</button>` : ''}<button class="btn" data-film="${esc(f.id)}">Visa filmen</button><button class="btn pri" data-act="scan">Skanna nästa</button></div>`);
  }
  if (hit) {
    pendingScan = { ...hit, eans: [ean] };
    const sh = [...new Set([ui.lastShelf, ...shelves()].filter(Boolean))];
    return openSheet(`<div class="status new">${ICON.plus}Den här har du inte</div>
      <div class="hero">${cover({ ...hit })}<div><h3>${esc(hit.title)}</h3><p class="sub">${[hit.year, fmt(hit.format)].filter(Boolean).map(esc).join(' · ')}</p><p class="small">EAN ${esc(ean)}</p></div></div>
      <label class="lbl" style="margin-top:12px">Plats<input class="inp" id="qShelf" list="qShelfList" value="${esc(ui.lastShelf)}" maxlength="40" autocomplete="off" placeholder="T.ex. Hylla 3"><datalist id="qShelfList">${sh.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label>
      <div class="row" style="margin-top:14px"><button class="btn pri" data-act="quickaddnext">Lägg på hyllan och skanna nästa</button></div>
      <div class="row" style="margin-top:8px"><button class="btn" data-act="quickadd">Bara lägg till</button><button class="btn" data-act="quickwish">Önskelista</button></div>
      <div class="row" style="margin-top:8px"><button class="btn ghost" data-act="quickedit">Fel film? Ändra</button></div>`);
  }
  pendingScan = { eans: [ean] };
  formSheet({ eans: [ean] }, `Okänd streckkod (${ean}). Skriv titeln en gång – sedan känner appen igen den, för dig och alla andra.`);
}
let pendingScan = null;

let draft = {}, picked = null, sugT = 0, sugs = [];
function formSheet(f = {}, intro = '') {
  draft = f; picked = null;
  const seg = (v, l) => `<label><input type="radio" name="format" value="${v}"${(f.format || 'DVD') === v ? ' checked' : ''}>${l}</label>`;
  openSheet(`<button class="x" data-act="close" aria-label="Stäng">×</button><h3 id="sheetTitle">${f.id ? 'Redigera ' + esc(f.title) : f.wish ? 'Lägg till önskan' : 'Lägg till film'}</h3>${intro ? `<p class="sub">${esc(intro)}</p>` : ''}
    <form class="fm" id="fForm" style="margin-top:14px">
      <div class="cvpick"><div id="cvPrev">${f.cover ? `<img src="${esc(f.cover)}" alt="Omslag">` : ''}</div><div><span class="row" style="gap:8px;margin:0"><button type="button" class="btn sm" data-act="formphoto">${f.cover ? 'Fotografera igen' : 'Fotografera framsidan'}</button><button type="button" class="btn sm ghost" data-act="formphoto" data-gallery="1">Från galleriet</button></span><small>${f.id ? 'Blir omslaget i din samling.' : 'Dra i hörnen så att bara omslaget kommer med. Appen läser titeln och hittar filmen.'}</small></div></div>
      <label class="lbl">Titel<input class="inp" name="title" value="${esc(/^tt\d+$/.test(f.title || '') ? '' : f.title || '')}" autocomplete="off" placeholder="Skriv titeln och välj rätt film i listan"></label>
      <div class="sugs" id="sug"></div><p class="hint" id="dupe" hidden></p>
      <div class="two"><label class="lbl">År<input class="inp" name="year" value="${esc(f.year || '')}" inputmode="numeric" maxlength="4" autocomplete="off"></label>
        <div class="lbl">Format<div class="segf">${seg('DVD', 'DVD')}${seg('Blu-ray', 'Blu-ray')}${seg('UHD', '4K')}</div></div></div>
      ${f.wish ? '' : `<label class="lbl">Plats<input class="inp" name="shelf" list="shelfList" value="${esc(f.id ? f.shelf || '' : ui.lastShelf)}" maxlength="40" autocomplete="off" placeholder="T.ex. Hylla 3 eller Vardagsrummet"><datalist id="shelfList">${shelves().map((s) => `<option value="${esc(s)}">`).join('')}</datalist></label>`}
      <details class="more-f"${f.id ? ' open' : ''}><summary>Fler uppgifter (IMDb-länk, streckkod, anteckning)</summary><div class="fm" style="margin-top:12px">
      <label class="lbl">IMDb-länk <span class="hint" style="font-weight:400">– valfritt, klistra in så hämtas allt automatiskt</span><input class="inp" name="imdb" value="${esc(f.imdb_id ? 'https://www.imdb.com/title/' + f.imdb_id + '/' : '')}" inputmode="url" autocomplete="off" placeholder="https://www.imdb.com/title/tt…"></label>
      <label class="lbl">EAN-kod<input class="inp" name="eans" value="${esc((f.eans || []).join(', '))}" inputmode="numeric" autocomplete="off" placeholder="Flera utgåvor? Skilj med komma"></label>
      <label class="lbl">Anteckning<input class="inp" name="note" value="${esc(f.note || '')}" autocomplete="off" placeholder="${f.wish ? 'T.ex. vilken utgåva du vill ha' : 'T.ex. utlånad till …'}"></label></div></details>
      ${f.wish ? '' : `<label class="sw" style="margin:0"><span><b>Rippad till datorn</b><small>Slå på när filmen finns som fil på datorn</small></span><input type="checkbox" name="ripped"${f.ripped ? ' checked' : ''}></label>`}
      <div class="row savebar"><button class="btn pri">${f.id ? 'Spara' : f.wish ? 'Lägg på önskelistan' : 'Lägg på hyllan'}</button></div>
    </form>`);
  const F = $('#fForm');
  if (!f.title) setTimeout(() => F.title.focus(), 50);
  dupeHint();
  F.title.addEventListener('input', onTitle);
  F.addEventListener('submit', submitForm);
}
function dupeHint() {
  const F = $('#fForm'); if (!F) return;
  const t = norm(F.title.value), d = t && films.find((x) => norm(x.title) === t && x.id !== draft.id);
  const h = $('#dupe'); h.hidden = !d;
  if (d) h.textContent = `Du har redan "${d.title}"${d.year ? ' (' + d.year + ')' : ''}${d.wish ? ' på önskelistan' : ''}. Är det en annan utgåva kan du lägga streckkoden på den i stället.`;
}
function onTitle() {
  const F0 = $('#fForm'); if (picked && F0.imdb.value.includes(picked.imdb_id)) F0.imdb.value = '';
  dupeHint(); picked = null; clearTimeout(sugT);
  const F = $('#fForm'), q = F.title.value.trim();
  if (q.length < 2) { $('#sug').innerHTML = ''; return; }
  $('#sug').innerHTML = '<p class="hint">Söker på Wikidata…</p>';
  sugT = setTimeout(async () => {
    let list = [], err = '';
    try { list = await searchTitle(q, +F.year.value || null); } catch (e) { err = e?.message || String(e); }
    if (!$('#fForm') || $('#fForm').title.value.trim() !== q) return;
    sugs = list;
    showSugs(list, q, err);
    const hit = !err && sure(list, q);
    if (hit) { const typed = F.title.value; pickSug(hit, list.filter((x) => x !== hit).slice(0, 4)); F.title.value = typed; }
  }, 400);
}
// Välj film: fyller titel, år och IMDb-länk direkt så man ser att den är kopplad.
// others = övriga förslag som visas under, om det skulle vara fel film.
function pickSug(c, others = []) {
  const F = $('#fForm'); if (!F || !c) return;
  picked = c;
  F.title.value = c.title; if (c.year) F.year.value = c.year;
  F.imdb.value = `https://www.imdb.com/title/${c.imdb_id}/`;
  sugs = others;
  $('#sug').innerHTML = `<p class="hint ok">✓ Hittade ${esc(c.title)}${c.year ? ' (' + esc(c.year) + ')' : ''}. Handling, skådespelare och språk hämtas när du sparar.</p>`
    + (others.length ? '<p class="hint">Fel film? Tryck på rätt:</p>' + others.map((x, i) => `<button type="button" class="sg" data-sug="${i}"><b>${esc(x.title)}${x.year ? ' (' + esc(x.year) + ')' : ''}</b><small>${esc(x.desc)}</small></button>`).join('') : '');
  dupeHint();
}
// Säker träff: titeln stämmer exakt (svensk eller originaltitel)
const sure = (list, q) => { const n = norm(q); return list.find((c) => [c.title, c.otitle, ...(c.names || [])].some((t) => norm(t) === n)) || null; };
function showSugs(list, q, err, lead = '') {
  $('#sug').innerHTML = err ? `<p class="hint err" title="${esc(err)}">Kunde inte söka just nu – kontrollera internet och försök igen.</p>`
    : !list.length ? `<p class="hint">Hittade ingen film som heter "${esc(q)}". Prova originaltiteln (ofta engelsk) eller klistra in IMDb-länken.</p>`
    : lead + list.map((c, i) => `<button type="button" class="sg" data-sug="${i}"><b>${esc(c.title)}${c.year ? ' (' + esc(c.year) + ')' : ''}</b><small>${esc(c.desc)}</small></button>`).join('') + '<p class="hint">Tryck på rätt film så fylls resten i automatiskt.</p>';
}
// Efter foto av framsidan: sök på texterna som telefonen läste av omslaget
async function guessSearch(guesses, text = '') {
  if (!guesses.length) { $('#sug').innerHTML = '<p class="hint">Kunde inte läsa någon titel på bilden. Skriv titeln, så söker appen.</p>'; return; }
  $('#sug').innerHTML = `<p class="hint">Läste "${esc(guesses[0])}" på omslaget – letar upp filmen …</p>`;
  let r = { list: [] }, err = '';
  try { r = await identify(guesses, text); } catch (e) { err = e?.message || String(e); }
  const F = $('#fForm'); if (!F || F.title.value.trim()) return;
  if (r.sure) {
    pickSug(r.best, r.list.filter((x) => x !== r.best).slice(0, 4));
    if (r.best.why?.length) $('#sug').querySelector('.hint.ok')?.insertAdjacentHTML('beforeend', ` <span style="font-weight:400">(stämmer med ${esc(r.best.why.join(', '))} på omslaget)</span>`);
    return;
  }
  sugs = r.list;
  showSugs(sugs, guesses[0], r.list.length ? '' : err, `<p class="hint">Läste "${esc(guesses[0])}" på omslaget – vilken av de här är det?</p>`);
}
async function submitForm(e) {
  e.preventDefault();
  const F = e.target, tt = imdbFrom(F.imdb.value);
  if (F.imdb.value.trim() && !tt) return toast('Det ser inte ut som en IMDb-länk (den ska innehålla tt och siffror)');
  const title = F.title.value.trim() || tt; // bara IMDb-länk: titeln hämtas automatiskt
  if (!title) return toast('Skriv en titel eller klistra in en IMDb-länk');
  const year = +F.year.value.replace(/\D/g, '').slice(0, 4) || null;
  // Utgå från senaste versionen av filmen (filminfo kan ha kommit medan formuläret var öppet)
  const base = draft.id ? byId.get(draft.id) || draft : draft;
  const same = norm(title) === norm(base.title) && (!tt || tt === base.imdb_id);
  const reset = { wd: null, wdAt: null, series: [], studios: [], genres: [], directors: [], kinds: [], cast: [], writers: [], composers: [], langs: [], countries: [], runtime: null, wiki: {} };
  // Filminfon nollställs bara om filmen faktiskt byts (annan IMDb-länk eller annan titel)
  const newId = tt || picked?.imdb_id || null;
  const changed = newId ? newId !== (base.imdb_id || null) : !same;
  const meta = !changed ? {} : { ...reset, imdb_id: newId, wd: picked?.imdb_id === newId ? picked.wd : null, otitle: picked?.imdb_id === newId ? picked.otitle : null };
  const eans = [...new Set(F.eans.value.split(/[,\s]+/).map(eanOk).filter(Boolean))];
  const f = { ...base, ...(draft.cover && draft.cover !== base.cover ? { cover: draft.cover } : {}), ...meta, title, year: year || picked?.year || null, format: F.format.value, eans, note: F.note.value.trim(), ripped: !!F.ripped?.checked, shelf: F.shelf ? F.shelf.value.trim() : base.shelf || '' };
  if (F.shelf) { ui.lastShelf = f.shelf; saveUi(); }
  const saved = await saveFilm(f);
  // Visa filmkortet direkt så man ser infon fyllas på
  if (saved) { filmSheet(saved); toast(draft.id ? 'Sparad' : f.wish ? 'Tillagd på önskelistan' : 'Tillagd på hyllan'); }
}

/* ---------- spara ---------- */
async function saveFilm(f) {
  if (!user) { toast('Ansluter till databasen – försök igen om en stund'); return null; }
  if (!f.id && !f.wish && !pro && own().length >= FREE_LIMIT) {
    proSheet(`Du har ${FREE_LIMIT} filmer på hyllan – gratisversionens gräns.`);
    return null;
  }
  const id = f.id || db.newId();
  const data = { ...db.clean(f), id };
  local(data);
  db.put(id, data).catch(saveError);
  if (data.wd) for (const ean of data.eans) db.catalogAdd(ean, data); // annars när filminfon är hämtad
  if (!data.wdAt) { enrichSeen.delete(id); enrichState.delete(id); }
  queueEnrich(data);
  return data;
}
function update(id, part) {
  const f = byId.get(id); if (!f || !user) return;
  local({ ...f, ...part });
  // Hela filmen skrivs om, så gamla fält från tidigare versioner försvinner
  db.put(id, { ...f, ...part }).catch(saveError);
}
// Säg tydligt till om databasen nekar, i stället för att filmen bara försvinner
function saveError(e) {
  if (e?.code === 'permission-denied') openSheet(`<div class="status no">${ICON.no}Databasen nekade att spara</div><p class="sub">Säkerhetsreglerna i Firebase är inte uppdaterade. Klistra in den senaste versionen av firestore.rules under Firestore → Rules och tryck Publish.</p><div class="row" style="margin-top:14px"><button class="btn" data-act="close">Okej</button></div>`);
  else toast('Kunde inte spara just nu. Filmen sparas när du har internet igen.');
}
function local(f) { byId.set(f.id, f); films = [...byId.values()]; scheduleRender(); }
function del(id) {
  const f = byId.get(id); if (!f) return;
  byId.delete(id); films = [...byId.values()]; render(); closeSheet();
  db.remove(id).catch(() => toast('Kunde inte ta bort'));
  toast(`"${f.title}" borttagen`, 'Ångra', () => { local(f); db.put(f.id, f); });
}

// Filmfakta hämtas en i taget i bakgrunden
const enrichQ = [], enrichSeen = new Set(); let enriching = false;
function queueEnrich(f) {
  if (f.wdAt || enrichSeen.has(f.id)) return;
  enrichSeen.add(f.id); enrichQ.push(f.id); runEnrich();
}
// Hämta om filminfo utan att först skriva om varje film (och dess omslag) i databasen
function reEnrichAll(list) {
  for (const f of list) { const g = { ...f, wdAt: null }; byId.set(f.id, g); enrichSeen.delete(f.id); enrichState.delete(f.id); queueEnrich(g); }
  films = [...byId.values()];
}
const enrichState = new Map(); // id -> 'loading' | 'error: …' | 'notfound'
async function runEnrich() {
  if (enriching) return; enriching = true;
  while (enrichQ.length) {
    const f = byId.get(enrichQ.shift()); if (!f || f.wdAt) continue;
    enrichState.set(f.id, 'loading'); refreshSheet(f.id);
    try {
      const facts = await enrich(f);
      const cur = byId.get(f.id); if (!cur) continue;
      // Ändrades filmen medan info hämtades? Hämta om för den nya versionen.
      if (cur.title !== f.title || (cur.imdb_id || null) !== (f.imdb_id || null) || (cur.wd || null) !== (f.wd || null)) { if (!cur.wdAt) enrichQ.push(f.id); continue; }
      if (!facts.found) { enrichState.set(f.id, 'notfound'); update(f.id, { wdAt: Date.now() }); refreshSheet(f.id); continue; }
      // Titeln byts bara om användaren inte skrev någon (bara IMDb-länk)
      const title = /^tt\d+$/.test(cur.title) || facts.fixTitle ? facts.title : cur.title;
      const part = db.clean({ ...cur, ...facts, title, wdAt: Date.now() }); delete part.added;
      enrichState.delete(f.id);
      update(f.id, part);
      for (const ean of cur.eans || []) db.catalogAdd(ean, { ...cur, ...part });
    } catch (e) {
      // Nätverksfel: markera inte som klar, försök igen senare
      // (nytt försök via knappen "Försök igen" eller nästa gång appen startas)
      enrichState.set(f.id, 'error: ' + (e.message || 'okänt fel'));
    }
    refreshSheet(f.id);
  }
  enriching = false;
}
function refreshSheet(id) { if (sheet.open && sheetFilm === id) { const f = byId.get(id); if (f) filmSheet(f, true); } }
function retryEnrich(id) { const f = byId.get(id); if (!f) return; enrichSeen.delete(id); enrichState.delete(id); update(id, { wdAt: null }); queueEnrich({ ...f, wdAt: null }); }

/* ---------- skanna ---------- */
async function scan() {
  closeSheet();
  if (!Capacitor.isNativePlatform()) {
    return openSheet(`<h3>Skriv streckkoden</h3><p class="sub">Kameran fungerar i appen. Här kan du skriva siffrorna under streckkoden.</p><form class="fm" id="eanForm" style="margin-top:14px"><input class="inp" name="ean" inputmode="numeric" autocomplete="off" placeholder="13 siffror" required><div class="err" id="eanErr"></div><button class="btn pri">Sök</button></form>`);
  }
  try {
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) { await BarcodeScanner.installGoogleBarcodeScannerModule(); return toast('Skannern installeras – försök igen om en liten stund'); }
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA] });
    const ean = barcodes.map((b) => eanOk(b.rawValue)).find(Boolean);
    if (ean) handleEan(ean); else if (barcodes.length) toast('Kunde inte läsa koden – försök igen med bättre ljus');
  } catch (e) { if (!/cancel/i.test(String(e?.message))) toast('Skanningen misslyckades'); }
}
async function handleEan(ean) {
  const f = films.find((x) => (x.eans || []).includes(ean));
  if (f) return scanSheet({ ean, f });
  openSheet(`<h3>Söker…</h3><p class="sub">EAN ${esc(ean)}</p>`);
  let hit = null; try { hit = await db.catalogGet(ean); } catch { /* offline */ }
  scanSheet({ ean, hit });
}

/* ---------- händelser ---------- */
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button,a'); if (!t) return;
  const d = t.dataset;
  if (d.tab) return go(d.tab);
  if (t.id === 'tScan' || d.act === 'scan') return scan();
  if (d.filter) { ui.filter = d.filter; saveUi(); return render(); }
  if (d.shelf) { closeSheet(); ui.tab = 'hylla'; ui.col = null; ui.shelf = d.shelf; ui.filter = 'all'; saveUi(); render(); return scrollTo(0, 0); }
  if (d.view) { ui.view = d.view; saveUi(); return render(); }
  if (d.film) { const f = byId.get(d.film); if (f) filmSheet(f); return; }
  if (d.retry) return retryEnrich(d.retry);
  if (d.act === 'orig') { const pt = $('#plotText'); if (pt?.dataset.orig) { pt.textContent = pt.dataset.orig; pt.classList.remove('clamp'); t.remove(); } return; }
  if (d.act === 'more') { $('#plotText')?.classList.remove('clamp'); t.remove(); return; }
  if (d.col) { ui.col = d.col; render(); return scrollTo(0, 0); }
  if (d.goto) { closeSheet(); const key = d.goto, c = findCol(key) || findCol(key.replace(/^s-/, 's-')); if (!c) return toast('Samlingen behöver minst två filmer'); ui.tab = 'samlingar'; ui.col = c.key; render(); return scrollTo(0, 0); }
  if (d.edit) { const f = byId.get(d.edit); if (f) formSheet(f); return; }
  if (d.photo) {
    let r; try { r = await takeCover(!!d.gallery); } catch (err) { return toast('Kunde inte ta bilden: ' + (err?.message || err)); }
    if (!r) return;
    if (!r.img) return toast('Det där ser ut som baksidan (streckkod) – fotografera framsidan');
    update(d.photo, { cover: r.img }); const f = byId.get(d.photo); if (f && sheetFilm === f.id) filmSheet(f, true);
    return toast('Omslagsbilden är sparad');
  }
  if (d.nophoto) { update(d.nophoto, { cover: null }); const f = byId.get(d.nophoto); if (f && sheetFilm === f.id) filmSheet(f, true); return; }
  if (d.act === 'formphoto') {
    let r; try { r = await takeCover(!!d.gallery); } catch (err) { return toast('Kunde inte ta bilden: ' + (err?.message || err)); }
    const F = $('#fForm'); if (!r || !F) return;
    if (r.img) { draft = { ...draft, cover: r.img }; $('#cvPrev').innerHTML = `<img src="${esc(r.img)}" alt="Omslag">`; $('[data-act=formphoto]:not([data-gallery])').textContent = 'Fotografera igen'; }
    const codes = (r.eans || []).map(eanOk).filter(Boolean);
    if (codes.length) {
      F.eans.value = [...new Set([...F.eans.value.split(/[,\s]+/).filter(Boolean), ...codes])].join(', ');
      const own = films.find((x) => codes.some((c) => (x.eans || []).includes(c)) && x.id !== draft.id);
      if (own) { closeSheet(); return scanSheet({ ean: codes[0], f: own }); }
    }
    if (r.note && !F.title.value.trim()) { $('#sug').innerHTML = `<p class="hint">${esc(r.note)} Du kan också skriva titeln.</p>`; return; }
    if (r.guesses && !F.title.value.trim() && !picked) return guessSearch(r.guesses, r.text);
    return;
  }
  if (d.del) return del(d.del);
  if (d.rip) { const f = byId.get(d.rip); if (f) update(f.id, { ripped: !f.ripped }); return; }
  if (d.addtitle) { formSheet({ title: d.addtitle }); setTimeout(onTitle, 0); return; }
  if (d.bought) { if (!pro && own().length >= FREE_LIMIT) return proSheet(`Du har ${FREE_LIMIT} filmer på hyllan – gratisversionens gräns.`); update(d.bought, { wish: false, added: Date.now() }); closeSheet(); return toast('Flyttad till hyllan'); }
  if (d.sug) { pickSug(sugs[+d.sug]); return; }
  if (d.wishadd) {
    const m = colCache.get(ui.col), x = Array.isArray(m) && m.find((y) => y.wd === d.wishadd);
    if (x) { await saveFilm({ title: x.title, year: x.year, imdb_id: x.imdb_id, wd: x.wd, format: 'DVD', wish: true }); toast(`"${x.title}" står på önskelistan`); }
    return;
  }
  switch (d.act) {
    case 'buy': return buyPro(t);
    case 'restore': { t.disabled = true; const v = await billing.restore(); t.disabled = false; setPro(v || grantPro || codeUnlocked()); toast(v ? 'Fullversionen är återställd' : 'Hittade inget köp på det här Google-kontot'); return; }
    case 'add': return openSheet(`<button class="x" data-act="close" aria-label="Stäng">×</button><h3>Lägg till film</h3>${addChoices()}`);
    case 'addtype': return formSheet({});
    case 'addphoto': formSheet({}); return $('[data-act=formphoto]:not([data-gallery])')?.click();
    case 'remindlater': try { localStorage.setItem('fh.remind', String(Date.now() + 30 * 864e5)); } catch { /* ok */ } return render();
    case 'forgot': {
      const em = $('#acctForm')?.email.value.trim();
      if (!em) return toast('Skriv din e-post först');
      try { await db.resetPassword(em); toast('Vi har skickat ett mejl för att byta lösenord'); } catch { toast('Kunde inte skicka mejlet – kontrollera e-posten'); }
      return;
    }
    case 'delacct': return openSheet(`<h3>Radera kontot?</h3><p class="sub">Alla dina filmer, omslag och önskningar raderas för alltid. Det går inte att ångra.</p><div class="row" style="margin-top:14px"><button class="btn" data-act="close">Avbryt</button><button class="btn pri" data-act="delacct2" style="background:var(--warn);border-color:var(--warn)">Radera allt</button></div>`);
    case 'delacct2': {
      t.disabled = true;
      try { await db.deleteAccount(); closeSheet(); toast('Kontot och alla filmer är raderade'); }
      catch (x) { closeSheet(); toast(x?.code === 'auth/requires-recent-login' ? 'Logga ut och in igen, och radera sedan kontot' : 'Kunde inte radera just nu – försök igen'); }
      return;
    }
    case 'addwish': return formSheet({ wish: true });
    case 'close': return closeSheet();
    case 'back': ui.col = null; return render();
    case 'quickadd': case 'quickwish': case 'quickaddnext': {
      const p = pendingScan; if (!p) return;
      const wish = d.act === 'quickwish', shelf = wish ? '' : ($('#qShelf')?.value.trim() ?? ui.lastShelf);
      if (!wish) { ui.lastShelf = shelf; saveUi(); }
      const f = await saveFilm({ title: p.title, year: p.year, format: p.format, imdb_id: p.imdb_id, wd: p.wd, eans: p.eans, wish, shelf });
      if (!f) return;
      if (d.act === 'quickaddnext') { closeSheet(); toast(`"${f.title}" står på hyllan`); return scan(); }
      closeSheet(); toast(f.wish ? `"${f.title}" står på önskelistan` : `"${f.title}" står på hyllan`, 'Skanna nästa', scan);
      return;
    }
    case 'quickedit': { const p = pendingScan || {}; return formSheet({ title: p.title, year: p.year, format: p.format, imdb_id: p.imdb_id, eans: p.eans || [] }); }
    case 'logout': return openSheet(`<h3>Logga ut?</h3><p class="sub">Samlingen finns kvar på ditt konto och kommer tillbaka när du loggar in igen.</p><div class="row" style="margin-top:14px"><button class="btn" data-act="close">Avbryt</button><button class="btn pri" data-act="logout2">Logga ut</button></div>`);
    case 'logout2': closeSheet(); await db.logout(); return;
    case 'export':
      try { await navigator.clipboard.writeText(JSON.stringify(films.map((f) => ({ ...db.clean(f), cover: undefined })), null, 1)); toast('Samlingen är kopierad – klistra in den i ett mejl eller dokument'); } catch { toast('Kunde inte kopiera'); }
      return;
    case 'import':
      return openSheet(`<h3>Importera</h3><p class="sub">Klistra in en säkerhetskopia eller en lista med en titel per rad, gärna med år (t.ex. "Skyfall 2012").</p><form class="fm" id="impForm" style="margin-top:14px"><textarea class="inp" name="t" aria-label="Lista"></textarea><button class="btn pri">Importera</button></form>`);
    case 'diag': {
      const o = $('#diagOut'); o.textContent = 'Testar…';
      const r = await diagnose();
      o.innerHTML = r.map((x) => `${x.ok ? '✅' : '❌'} <b>${esc(x.name)}</b>: ${esc(x.text)}`).join('<br>');
      return;
    }
    case 'reenrich':
      reEnrichAll(own());
      return toast('Hämtar filmfakta i bakgrunden');
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'langSel') return;
  ui.lang = e.target.value; saveUi(); setLang(ui.lang);
  // Hämta om filmfakta så att språk, länder och genrer får nya namn
  reEnrichAll(films);
  toast(`Filminfo visas nu på ${LANGS[getLang()]} – uppdateras i bakgrunden`);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q' && !e.isComposing) { ui.q = e.target.value; const ean = eanOk(ui.q); if (ean) { handleEan(ean); } render(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'sort') { ui.sort = e.target.value; saveUi(); render(); }
  if (e.target.id === 'shelfSel') { ui.shelf = e.target.value; saveUi(); render(); }
});
document.addEventListener('submit', async (e) => {
  const F = e.target;
  if (F.id === 'eanForm') { e.preventDefault(); const ean = eanOk(F.ean.value); if (!ean) { $('#eanErr').textContent = 'Det ser inte ut som en giltig streckkod.'; return; } return handleEan(ean); }
  if (F.id === 'acctForm') {
    e.preventDefault();
    const mode = e.submitter?.value, err = $('#authErr'); err.textContent = '';
    const email = F.email.value.trim(), pw = F.password.value;
    try {
      if (mode === 'link') { await db.linkEmail(email, pw); user = db.auth.currentUser; render(); toast('Klart! Samlingen är kopplad till ' + email); }
      else await db.login(email, pw, films, norm);
    } catch (x) { err.textContent = authMsg(x); }
  }
  if (F.id === 'codeForm') {
    e.preventDefault();
    if (await tryCode(F.code.value)) { grantPro = true; setPro(true); toast('Fullversionen är upplåst – obegränsat antal filmer'); }
    else toast('Koden stämmer inte');
    return;
  }
  if (F.id === 'impForm') {
    e.preventDefault();
    const t = F.t.value.trim(); if (!t) return;
    let arr = null; try { const v = JSON.parse(t); if (Array.isArray(v)) arr = v; } catch { /* inte JSON */ }
    const list = arr ? arr.filter((x) => x && x.title) : t.split('\n').map((s) => s.trim()).filter(Boolean).map((s) => { const m = s.match(/^(.*?)[\s,(]+((?:19|20)\d\d)\)?$/); return m && m[1] ? { title: m[1], year: +m[2] } : { title: s }; });
    let n = 0, stamp = Date.now(), limited = false;
    for (const x of list) {
      if (films.some((f) => norm(f.title) === norm(x.title) && (!x.year || !f.year || f.year === +x.year))) continue;
      if (!x.wish && !pro && own().length >= FREE_LIMIT) { limited = true; break; }
      if (await saveFilm({ ...x, id: undefined, cover: undefined, year: +x.year || null, added: stamp++ })) n++; else break;
    }
    if (limited) proSheet(`${n} filmer importerades. Gratisversionen rymmer ${FREE_LIMIT} filmer – köp fullversionen för att importera resten.`);
    else { closeSheet(); toast(`${n} filmer importerade – filmfakta hämtas i bakgrunden`); }
  }
});
const authMsg = (e) => ({
  'auth/email-already-in-use': 'E-posten används redan. Välj "Logga in" i stället.',
  'auth/invalid-credential': 'Fel e-post eller lösenord.', 'auth/wrong-password': 'Fel e-post eller lösenord.',
  'auth/weak-password': 'Lösenordet måste vara minst 6 tecken.', 'auth/invalid-email': 'Ogiltig e-postadress.',
  'auth/network-request-failed': 'Ingen internetanslutning.',
})[e.code] || 'Något gick fel (' + (e.code || e.message) + ')';

async function proSheet(why) {
  openSheet(`<h3>Filmhyllan Fullversion</h3><p class="sub">${esc(why)}</p>
    <ul class="small" style="font-size:15px;color:var(--ink);padding-left:20px;margin:14px 0"><li>Obegränsat antal filmer</li><li>Ett engångsköp – ingen prenumeration</li><li>Gäller på alla dina Android-enheter med samma Google-konto</li></ul>
    <div class="row"><button class="btn pri" data-act="buy" id="buyBtn">Köp fullversion</button><button class="btn" data-act="restore">Återställ köp</button></div>
    <div class="row" style="margin-top:8px"><button class="btn ghost" data-act="close">Inte nu</button></div>`);
  const p = await billing.price();
  if (p && $('#buyBtn')) $('#buyBtn').textContent = 'Köp fullversion – ' + p;
}
async function buyPro(btn) {
  btn.disabled = true;
  const r = await billing.buy();
  btn.disabled = false;
  if (r === 'ok') { setPro(true); closeSheet(); toast('Tack! Fullversionen är upplåst'); }
  else if (r === 'pending') toast('Köpet väntar på betalning – det låses upp när det är klart');
  else if (r !== 'cancel') toast(r);
}
function setPro(v) { pro = !!v; render(); }
// Visa priset på köpknappen i Mer när butiken svarar
let priceStr = null;
async function showPrice() { if (priceStr === null) priceStr = (await billing.price()) || ''; const b = $('#buyMer'); if (b && priceStr) b.textContent = 'Köp fullversion – ' + priceStr; }
// Statusfältet följer ljust/mörkt tema
function themeBar() {
  const light = matchMedia('(prefers-color-scheme: light)').matches;
  StatusBar.setBackgroundColor({ color: light ? '#f6f5f1' : '#0d0e12' }).catch(() => {});
  StatusBar.setStyle({ style: light ? Style.Light : Style.Dark }).catch(() => {});
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#f6f5f1' : '#0d0e12');
}
themeBar(); matchMedia('(prefers-color-scheme: light)').addEventListener('change', themeBar);

function go(tab) { ui.tab = tab; ui.col = null; closeSheet(); render(); scrollTo(0, 0); }
function toast(msg, act, fn) {
  document.querySelector('.toast')?.remove();
  const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status');
  const s = document.createElement('span'); s.textContent = msg; d.append(s);
  if (act) { const b = document.createElement('button'); b.textContent = act; b.onclick = () => { d.remove(); fn(); }; d.append(b); }
  document.body.append(d); setTimeout(() => d.remove(), act ? 6000 : 3200);
}

// Androids bakåtknapp: stäng ark, gå ur samling, gå till Hyllan, avsluta
if (Capacitor.isNativePlatform()) {
  App.addListener('backButton', () => {
    if (sheet.open) return closeSheet();
    if (ui.col) { ui.col = null; return render(); }
    if (ui.tab !== 'hylla') return go('hylla');
    App.exitApp();
  });
}

/* ---------- start ---------- */
App.addListener('resume', () => db.retrySignIn()).catch?.(() => {});
render();
db.watchUser(async (u, how) => {
  if (how === 'config') { $('#view').innerHTML = '<div class="empty"><h3>Appen är inte färdigkonfigurerad</h3><p>Firebase-inställningarna saknas i den här versionen. Lägg in dem i .env.production och bygg om appen.</p></div>'; return; }
  if (how === 'offline') { loaded = true; render(); toast('Ingen anslutning – försöker igen när nätet är tillbaka'); return; }
  user = u;
  if (!u) { unsub?.(); unsub = null; films = []; byId = new Map(); loaded = false; return render(); }
  if (how === 'same') return render();
  unsub?.(); films = []; byId = new Map(); loaded = false; render();
  unsub = db.watchFilms((list) => {
    byId = new Map(list.map((f) => [f.id, f])); films = list; loaded = true; render();
    for (const f of list) queueEnrich(f);
  }, () => { loaded = true; render(); toast('Kunde inte läsa samlingen'); });
  grantPro = (await db.isPro()) || codeUnlocked(); setPro((await billing.checkPro()) || grantPro);
});
