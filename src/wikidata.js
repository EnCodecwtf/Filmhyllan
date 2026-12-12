// Filminfo från fria källor som får användas kommersiellt:
//  - Wikidata (CC0): titel, år, IMDb-id, skådespelare, regi, manus, musik, språk, land, längd, serie, studio, genre
//  - Wikipedia (CC BY-SA 4.0, kräver källhänvisning): handling
// I appen går anropen via Androids egen nätverksfunktion (inga webbläsarspärrar).
import { Capacitor, CapacitorHttp } from '@capacitor/core';

const WD = 'https://www.wikidata.org/w/api.php';
const UA = 'Filmhyllan/0.3 (Android film collection app)';
let chain = Promise.resolve(), pauseUntil = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Två vägar: först webbläsarens vanliga anrop (samma som testats), annars Androids egen.
// Om båda misslyckas sparas orsaken så att appen kan visa den.
export let lastError = '';
async function viaFetch(url) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ac.signal });
    return { status: r.status, data: r.ok ? await r.json() : null };
  } finally { clearTimeout(t); }
}
async function viaNative(url) {
  const r = await CapacitorHttp.get({ url, headers: { 'User-Agent': UA, Accept: 'application/json' }, responseType: 'json', connectTimeout: 12000, readTimeout: 12000 });
  return { status: r.status, data: typeof r.data === 'string' ? JSON.parse(r.data) : r.data };
}
async function http(url) {
  const tries = Capacitor.isNativePlatform() ? [['webb', viaFetch], ['android', viaNative]] : [['webb', viaFetch]];
  const why = [];
  for (const [name, fn] of tries) {
    try {
      const r = await fn(url);
      if (r.status === 200 && r.data) { lastError = ''; return r; }
      why.push(name + ': svar ' + r.status);
      if (r.status === 429) return r;
    } catch (e) { why.push(name + ': ' + (e?.name === 'AbortError' ? 'tog för lång tid' : e?.message || e)); }
  }
  lastError = why.join(' · ');
  return { status: 0, data: null };
}
// Alla anrop i kö med kort paus, så vi är snälla mot Wikimedias servrar
function get(base, params) {
  const run = async () => {
    const wait = pauseUntil - Date.now(); if (wait > 0) await sleep(wait);
    const { status, data } = await http(base + '?' + new URLSearchParams({ origin: '*', format: 'json', ...params }));
    if (status === 429) { pauseUntil = Date.now() + 20000; throw Object.assign(new Error('Wikidata ber oss vänta en stund'), { retry: true }); }
    if (status !== 200 || !data) throw Object.assign(new Error('Fick inget svar (' + (lastError || status) + ')'), { retry: true });
    await sleep(120);
    return data;
  };
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}
const wd = (params) => get(WD, params);

const claims = (e, p) => (e?.claims?.[p] || []).map((c) => c.mainsnak?.datavalue?.value).filter((v) => v != null);
const ids = (e, p) => claims(e, p).map((v) => v.id).filter(Boolean);
const str = (e, p) => claims(e, p).find((v) => typeof v === 'string');
const years = (e) => claims(e, 'P577').map((v) => +String(v.time || '').slice(1, 5)).filter((y) => y > 1880);
// Språk för filminfo (handling, namn på språk, länder m.m.). Ställs in under Mer.
export const LANGS = { sv: 'svenska', en: 'engelska', no: 'norska', da: 'danska', fi: 'finska', de: 'tyska', fr: 'franska', es: 'spanska', it: 'italienska', nl: 'nederländska', pl: 'polska' };
export const LANG_NAMES = { sv: 'Svenska', en: 'English', no: 'Norsk', da: 'Dansk', fi: 'Suomi', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano', nl: 'Nederlands', pl: 'Polski' };
export function phoneLang() {
  const l = String(navigator.language || 'sv').slice(0, 2).toLowerCase();
  const m = l === 'nb' || l === 'nn' ? 'no' : l;
  return LANGS[m] ? m : 'en';
}
let LANG = 'sv';
export const setLang = (l) => { LANG = !l || l === 'auto' ? phoneLang() : LANGS[l] ? l : 'sv'; };
export const getLang = () => LANG;
const label = (e, fb = '') => e?.labels?.[LANG]?.value || (LANG === 'no' ? e?.labels?.nb?.value : '') || e?.labels?.mul?.value || e?.labels?.en?.value || e?.labels?.sv?.value || fb;

async function entities(list, props = 'labels|descriptions|claims') {
  const out = {};
  for (let i = 0; i < list.length; i += 50) {
    const d = await wd({ action: 'wbgetentities', ids: list.slice(i, i + 50).join('|'), props, languages: [...new Set([LANG, ...(LANG === 'no' ? ['nb'] : []), 'en', 'mul', 'sv'])].join('|'), sitefilter: 'svwiki|enwiki' });
    Object.assign(out, d.entities || {});
  }
  return out;
}

// "https://www.imdb.com/title/tt1074638/?ref_=..." -> "tt1074638"
export const imdbFrom = (s) => (String(s || '').match(/tt\d{5,10}/) || [null])[0];

// Förslag medan man skriver en titel (eller klistrar in en IMDb-länk)
export async function searchTitle(q, year) {
  const tt = imdbFrom(q);
  let list;
  if (tt) {
    const id = await findByImdb(tt);
    list = id ? [id] : [];
  } else {
    const d = await wd({ action: 'wbsearchentities', search: q, language: LANG, uselang: LANG, type: 'item', limit: '15' });
    list = (d.search || []).map((x) => x.id);
  }
  if (!list.length) return [];
  const E = await entities(list);
  const out = [];
  for (const id of list) {
    const e = E[id], imdb = str(e, 'P345');
    if (!imdb || !/^tt\d+$/.test(imdb)) continue;
    const y = years(e);
    const names = [...new Set(Object.values(e.labels || {}).map((x) => x.value))];
    const people = [...ids(e, 'P161').slice(0, 15), ...ids(e, 'P57').slice(0, 3)];
    out.push({ wd: id, names, people, title: label(e, q), otitle: e.labels?.en?.value || null, year: y.length ? Math.min(...y) : null, imdb_id: imdb, desc: e.descriptions?.[LANG]?.value || e.descriptions?.en?.value || e.descriptions?.sv?.value || '' });
  }
  if (year) out.sort((a, b) => Number(b.year === year) - Number(a.year === year));
  return out.slice(0, 6);
}

// Känn igen filmen från ett foto: sök på de troliga titlarna och jämför varje
// kandidat med ALL text som telefonen läste på omslaget (år, skådespelare, regissör).
// Returnerar kandidaterna sorterade, och om appen är säker nog att välja själv.
export async function identify(guesses, fullText = '') {
  const found = [];
  for (const g of guesses.slice(0, 4)) {
    for (const c of await searchTitle(g)) if (!found.some((x) => x.wd === c.wd)) found.push({ ...c, from: g });
    if (found.length >= 10) break;
  }
  if (!found.length) return { list: [], best: null, sure: false };
  const T = ' ' + norm(fullText) + ' ';
  const L = await entities([...new Set(found.flatMap((c) => c.people || []))].slice(0, 100), 'labels');
  for (const c of found) {
    const titles = [c.title, c.otitle, ...(c.names || [])];
    const sim = Math.max(...[...guesses, guesses.slice(0, 2).join(' ')].flatMap((g) => titles.map((t) => like(t, norm(g)))));
    const hits = (c.people || []).map((id) => label(L[id], '')).filter((n) => n.length >= 5 && T.includes(' ' + norm(n) + ' '));
    const yr = c.year && fullText.includes(String(c.year)) ? 1 : 0;
    c.score = sim * 3 + yr + Math.min(3, hits.length);
    c.why = [...hits.slice(0, 2), yr ? String(c.year) : ''].filter(Boolean);
  }
  found.sort((a, b) => b.score - a.score);
  const [a, b] = found;
  const sure = a.score >= 3.4 && (!b || a.score - b.score >= 0.8);
  return { list: found.slice(0, 6), best: a, sure };
}

async function findByImdb(imdb) {
  const d = await wd({ action: 'query', list: 'search', srsearch: `haswbstatement:P345=${imdb}`, srlimit: '1' });
  return d.query?.search?.[0]?.title || null;
}

// All filminfo. Returnerar { found:false } om filmen inte gick att hitta.
// Likhet 0–1 mellan två titlar (redigeringsavstånd)
function like(a, n) {
  a = norm(a || ''); if (!a || !n) return 0;
  const m = a.length, k = n.length; let prev = Array.from({ length: k + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= k; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === n[j - 1] ? 0 : 1)); prev = cur; }
  return 1 - prev[k] / Math.max(m, k);
}
export async function enrich(f) {
  let id = f.wd || (f.imdb_id ? await findByImdb(f.imdb_id) : null), fixTitle = false;
  if (!id) {
    const list = await searchTitle(f.title, f.year), n = norm(f.title);
    // Exakt titel först, annars nästan samma titel (stavfel, "The", kolon m.m.)
    const all = (x) => [x.title, x.otitle, ...(x.names || [])];
    const c = list.find((x) => all(x).some((t) => norm(t) === n))
      || list.find((x) => Math.max(...all(x).map((t) => like(t, n))) >= 0.85 && (!f.year || !x.year || x.year === f.year));
    if (!c) return { found: false };
    fixTitle = !all(c).some((t) => norm(t) === n); // stavfel rättas till
    id = c.wd;
  }
  const e = (await entities([id], 'labels|claims|sitelinks'))[id];
  if (!e) return { found: false };
  const want = {
    series: ids(e, 'P179'), studios: ids(e, 'P272').slice(0, 4), genres: ids(e, 'P136').slice(0, 6), directors: ids(e, 'P57').slice(0, 4),
    kinds: ids(e, 'P31').slice(0, 4), cast: ids(e, 'P161').slice(0, 10), writers: ids(e, 'P58').slice(0, 4), composers: ids(e, 'P86').slice(0, 3),
    langs: ids(e, 'P364').slice(0, 3), countries: ids(e, 'P495').slice(0, 3),
  };
  const L = await entities([...new Set(Object.values(want).flat())], 'labels');
  const map = (a) => a.map((x) => ({ id: x, l: label(L[x], '') })).filter((x) => x.l);
  const y = years(e), imdb = str(e, 'P345');
  const posterFile = str(e, 'P3383');
  const mins = claims(e, 'P2047').map((v) => Math.round(+v.amount)).find((n) => n > 0 && n < 1000) || null;
  const sv = e.labels?.[LANG]?.value || e.labels?.mul?.value, en = e.labels?.en?.value;
  return {
    found: true, wd: id, fixTitle,
    poster: posterFile ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(posterFile.replace(/ /g, '_')) + '?width=400' : null,
    title: sv || f.title, otitle: en && en !== (sv || f.title) ? en : null,
    imdb_id: /^tt\d+$/.test(imdb || '') ? imdb : f.imdb_id || null,
    year: f.year || (y.length ? Math.min(...y) : null), runtime: mins,
    wiki: { sv: e.sitelinks?.svwiki?.title || null, en: e.sitelinks?.enwiki?.title || null },
    ...Object.fromEntries(Object.entries(want).map(([k, v]) => [k, map(v)])),
  };
}

// Handlingen från Wikipedia: svenska "Handling" i första hand, annars engelska "Plot", annars ingressen.
const plotCache = new Map();
// Rubriken för handlingen i Wikipedia på olika språk
const PLOT_HEAD = { sv: 'Handling|Synopsis|Intrig', en: 'Plot|Synopsis|Story|Plot summary', no: 'Handling|Handlingen|Plot', da: 'Handling|Handlingen|Plot', fi: 'Juoni|Tarina|Juonitiivistelmä', de: 'Handlung|Inhalt', fr: 'Synopsis|Résumé|Intrigue', es: 'Argumento|Sinopsis|Trama', it: 'Trama', nl: 'Verhaal|Plot|Inhoud', pl: 'Fabuła' };

// Handlingen på valt språk. Finns ingen artikel på det språket tas engelska.
export async function plot(f) {
  if (!f.wd) return { text: '', lang: null };
  const key = f.wd + '.' + LANG;
  if (plotCache.has(key)) return plotCache.get(key);
  try { const c = JSON.parse(localStorage.getItem('fh.plot.' + key) || 'null'); if (c) { plotCache.set(key, c); return c; } } catch { /* ok */ }
  const langs = [...new Set([LANG, 'en'])];
  const d0 = await wd({ action: 'wbgetentities', ids: f.wd, props: 'sitelinks', sitefilter: langs.map((l) => l + 'wiki').join('|') });
  const links = d0.entities?.[f.wd]?.sitelinks || {};
  let res = null;
  for (const lang of langs) {
    const title = links[lang + 'wiki']?.title; if (!title) continue;
    const d = await get(`https://${lang}.wikipedia.org/w/api.php`, { action: 'query', prop: 'extracts', explaintext: '1', redirects: '1', titles: title });
    const txt = Object.values(d.query?.pages || {})[0]?.extract || '';
    const m = txt.match(new RegExp('==\\s*(?:' + PLOT_HEAD[lang] + ')\\s*==\\s*\\n+([\\s\\S]*?)(?=\\n==[^=]|$)', 'i'));
    const intro = txt.split(/\n==/)[0].trim();
    const body = (m ? m[1] : '').trim();
    if (body || intro) {
      res = { text: (body || intro).slice(0, 2500), isPlot: !!body, lang, want: LANG, title, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` };
      if (body) break; // hittade själva handlingen, annars prova nästa språk
    }
  }
  res = res || { text: '', lang: null };
  plotCache.set(key, res);
  try { localStorage.setItem('fh.plot.' + key, JSON.stringify(res)); } catch { /* fullt */ }
  return res;
}

// Alla filmer med ett visst påstående, t.ex. alla filmer i en serie ("Saknas i samlingen")
export async function members(statements) {
  const d = await wd({ action: 'query', list: 'search', srsearch: statements.map((s) => 'haswbstatement:' + s).join(' '), srlimit: '100' });
  const list = (d.query?.search || []).map((x) => x.title);
  if (!list.length) return [];
  const E = await entities(list);
  return list.map((id) => {
    const e = E[id], y = years(e), imdb = str(e, 'P345');
    return imdb ? { wd: id, title: label(e, ''), year: y.length ? Math.min(...y) : null, imdb_id: imdb } : null;
  }).filter((x) => x && x.title).sort((a, b) => (a.year || 9999) - (b.year || 9999));
}

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(the|a|an|en|ett)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Testknapp i Mer: når telefonen Wikidata och Wikipedia?
export async function diagnose() {
  const out = [];
  for (const [name, url] of [['Wikidata', WD + '?action=wbsearchentities&search=Skyfall&language=sv&type=item&limit=1&format=json&origin=*'], ['Wikipedia', 'https://sv.wikipedia.org/w/api.php?action=query&titles=Skyfall&format=json&origin=*']]) {
    const t0 = Date.now(), r = await http(url);
    out.push({ name, ok: r.status === 200, text: r.status === 200 ? 'OK (' + (Date.now() - t0) + ' ms)' : lastError || 'svar ' + r.status });
  }
  return out;
}
