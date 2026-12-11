// Firebase: konto och lagring. Samlingen sparas i telefonen och synkas i bakgrunden.
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut, linkWithCredential, EmailAuthProvider } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, persistentLocalCache, collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, getDoc, getDocs, writeBatch } from 'firebase/firestore';

// Saknas inställningarna visar appen ett meddelande i stället för att krascha
export const configured = !!import.meta.env.VITE_FIREBASE_API_KEY;
const app = configured && initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});
export const auth = configured ? getAuth(app) : null;
const fs = configured ? initializeFirestore(app, { localCache: persistentLocalCache() }) : null;
if (configured && import.meta.env.VITE_EMULATOR === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(fs, '127.0.0.1', 8080);
}

const ref = (v, n = 8) => (Array.isArray(v) ? v.filter((x) => x && typeof x.id === 'string' && typeof x.l === 'string').slice(0, n).map((x) => ({ id: x.id.slice(0, 20), l: x.l.slice(0, 120) })) : []);
// Exakt de fält som firestore.rules tillåter
export const clean = (f) => ({
  title: String(f.title).slice(0, 300), year: f.year || null, format: ['DVD', 'Blu-ray', 'UHD'].includes(f.format) ? f.format : 'DVD',
  eans: (f.eans || []).slice(0, 20), imdb_id: f.imdb_id || null, ripped: !!f.ripped, wish: !!f.wish,
  shelf: String(f.shelf || '').trim().slice(0, 40),
  note: String(f.note || '').slice(0, 500), added: f.added || Date.now(),
  cover: typeof f.cover === 'string' && f.cover.startsWith('data:image/jpeg;base64,') && f.cover.length < 150000 ? f.cover : null,
  poster: typeof f.poster === 'string' && f.poster.startsWith('https://commons.wikimedia.org/wiki/Special:FilePath/') ? f.poster.slice(0, 400) : null,
  wd: f.wd || null, wdAt: f.wdAt || null, otitle: f.otitle ? String(f.otitle).slice(0, 300) : null,
  series: ref(f.series), studios: ref(f.studios), genres: ref(f.genres), directors: ref(f.directors), kinds: ref(f.kinds),
  cast: ref(f.cast, 10), writers: ref(f.writers), composers: ref(f.composers), langs: ref(f.langs), countries: ref(f.countries),
  runtime: Number.isInteger(f.runtime) && f.runtime > 0 && f.runtime < 1000 ? f.runtime : null,
  wiki: { sv: f.wiki?.sv ? String(f.wiki.sv).slice(0, 200) : null, en: f.wiki?.en ? String(f.wiki.en).slice(0, 200) : null },
});

// I databasen ligger användarens egna fält överst och all automatisk filminfo i fältet "info".
// Då kan filminfon byggas ut utan att säkerhetsreglerna behöver ändras.
const CORE = ['title', 'year', 'format', 'eans', 'imdb_id', 'ripped', 'shelf', 'wish', 'note', 'added', 'wd', 'wdAt', 'cover'];
function toDoc(f) {
  const c = clean(f), out = { info: {} };
  for (const [k, v] of Object.entries(c)) (CORE.includes(k) ? out : out.info)[k] = v;
  return out;
}
const fromDoc = (d) => { const { info, ...rest } = d; return { ...(info || {}), ...rest }; };
function toPatch(part) {
  const out = {};
  for (const [k, v] of Object.entries(part)) out[CORE.includes(k) ? k : 'info.' + k] = v;
  return out;
}

let uid = null;
const col = () => collection(fs, 'users', uid, 'films');

export function watchUser(cb) {
  if (!configured) return cb(null, 'config');
  onAuthStateChanged(auth, (u) => {
    if (!u) { uid = null; cb(null); signInAnonymously(auth).catch(() => cb(null, 'offline')); return; }
    if (uid === u.uid) return cb(u, 'same');
    uid = u.uid; cb(u);
  });
}
export function watchFilms(cb, onErr) {
  return onSnapshot(col(), (s) => cb(s.docs.map((d) => ({ ...fromDoc(d.data()), id: d.id }))), onErr);
}
export async function isPro() {
  try { return !!(await getDoc(doc(fs, 'pro', uid))).data()?.active; } catch { return false; }
}
// Skrivningar väntar inte på nätet: de sparas i telefonen direkt och skickas när nätet finns.
export function newId() { return doc(col()).id; }
export function put(id, f) { return setDoc(doc(col(), id), toDoc(f)); }
export function patch(id, part) { return updateDoc(doc(col(), id), toPatch(part)); }
export function remove(id) { return deleteDoc(doc(col(), id)); }

// Gemensam katalog streckkod -> film. Första kopplingen vinner.
export async function catalogGet(ean) {
  const d = await getDoc(doc(fs, 'catalog', ean));
  return d.exists() ? d.data() : null;
}
export async function catalogAdd(ean, f) {
  try {
    const r = doc(fs, 'catalog', ean);
    if ((await getDoc(r)).exists()) return;
    await setDoc(r, { title: f.title, year: f.year || null, format: f.format, imdb_id: f.imdb_id || null, wd: f.wd || null, by: uid, added: Date.now() });
  } catch { /* finns redan eller offline */ }
}

export async function linkEmail(email, pw) {
  await linkWithCredential(auth.currentUser, EmailAuthProvider.credential(email, pw));
}
// Logga in på ett befintligt konto och ta med filmerna från den här telefonen
export async function login(email, pw, localFilms, norm) {
  const cred = await signInWithEmailAndPassword(auth, email, pw);
  if (!localFilms.length) return;
  const c = collection(fs, 'users', cred.user.uid, 'films');
  const have = new Set((await getDocs(c)).docs.map((d) => norm(d.data().title) + '|' + (d.data().year || '')));
  const batch = writeBatch(fs);
  for (const f of localFilms) if (!have.has(norm(f.title) + '|' + (f.year || ''))) batch.set(doc(c), toDoc(f));
  await batch.commit();
}
export const logout = () => signOut(auth);

// Gemensam handling per film (Wikidata-id) och språk. Den som först öppnar en film
// hämtar (och vid behov översätter) handlingen och sparar den här, så att alla
// andra användare får den direkt. Befintliga språk kan inte skrivas över.
export async function sharedPlotGet(wd, lang) {
  if (!/^Q\d+$/.test(wd || '')) return null;
  try { const d = await getDoc(doc(fs, 'movies', wd)); return d.exists() ? d.data().plot?.[lang] || null : null; } catch { return null; }
}
export async function sharedPlotPut(wd, lang, p) {
  if (!/^Q\d+$/.test(wd || '') || !p?.text) return;
  const v = { text: String(p.text).slice(0, 3000), isPlot: !!p.isPlot, src: p.lang, url: String(p.url || '').slice(0, 300), mt: !!p.mt, at: Date.now() };
  try { await setDoc(doc(fs, 'movies', wd), { plot: { [lang]: v } }, { merge: true }); } catch { /* redan sparad av någon annan */ }
}
