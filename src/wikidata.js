// Wikidata: fri filmdata (CC0, får användas kommersiellt). Anropas direkt från telefonen.
// Alla anrop går i en kö med paus emellan, så vi inte överbelastar Wikidata.
const API = 'https://www.wikidata.org/w/api.php?origin=*&format=json&';
let chain = Promise.resolve(), pauseUntil = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function call(params) {
  const run = async () => {
    const wait = pauseUntil - Date.now(); if (wait > 0) await sleep(wait);
    const r = await fetch(API + new URLSearchParams(params));
    if (r.status === 429) { pauseUntil = Date.now() + 30000; throw new Error('rate'); }
    if (!r.ok) throw new Error('http ' + r.status);
    await sleep(200);
    return r.json();
  };
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}

const ids = (e, p) => (e?.claims?.[p] || []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
const str = (e, p) => (e?.claims?.[p] || []).map((c) => c.mainsnak?.datavalue?.value).find((v) => typeof v === 'string');
const years = (e) => (e?.claims?.P577 || []).map((c) => +String(c.mainsnak?.datavalue?.value?.time || '').slice(1, 5)).filter((y) => y > 1880);
const label = (e, fb = '') => e?.labels?.sv?.value || e?.labels?.mul?.value || e?.labels?.en?.value || fb;

async function entities(list, props = 'labels|descriptions|claims') {
  const out = {};
  for (let i = 0; i < list.length; i += 50) {
    const d = await call({ action: 'wbgetentities', ids: list.slice(i, i + 50).join('|'), props, languages: 'sv|en|mul' });
    Object.assign(out, d.entities || {});
  }
  return out;
}

// Förslag medan man skriver en titel. Bara poster med IMDb-id räknas som filmer.
export async function searchTitle(q, year) {
  const d = await call({ action: 'wbsearchentities', search: q, language: 'sv', uselang: 'sv', type: 'item', limit: '15' });
  const list = (d.search || []).map((x) => x.id);
  if (!list.length) return [];
  const E = await entities(list);
  const out = [];
  for (const id of list) {
    const e = E[id], imdb = str(e, 'P345');
    if (!imdb || !/^tt\d+$/.test(imdb)) continue;
    const y = years(e);
    out.push({ wd: id, title: label(e, q), otitle: e.labels?.en?.value || null, year: y.length ? Math.min(...y) : null, imdb_id: imdb, desc: e.descriptions?.sv?.value || e.descriptions?.en?.value || '' });
  }
  if (year) out.sort((a, b) => Number(b.year === year) - Number(a.year === year));
  return out.slice(0, 6);
}

async function findByImdb(imdb) {
  const d = await call({ action: 'query', list: 'search', srsearch: `haswbstatement:P345=${imdb}`, srlimit: '1' });
  return d.query?.search?.[0]?.title || null;
}

// Hämtar fakta som används till de automatiska samlingarna: serie, studio, genre, regissör, typ.
export async function enrich(f) {
  let wd = f.wd || (f.imdb_id ? await findByImdb(f.imdb_id) : null);
  if (!wd) {
    // Ingen IMDb-koppling: ta bara en träff som stämmer exakt på titel (och år om det finns)
    const c = (await searchTitle(f.title, f.year)).find((x) => norm(x.title) === norm(f.title) && (!f.year || !x.year || x.year === f.year));
    if (!c) return { wdAt: Date.now() };
    wd = c.wd;
  }
  const e = (await entities([wd]))[wd];
  if (!e) return { wdAt: Date.now() };
  const want = { series: ids(e, 'P179'), studios: ids(e, 'P272'), genres: ids(e, 'P136').slice(0, 6), directors: ids(e, 'P57').slice(0, 4), kinds: ids(e, 'P31').slice(0, 4) };
  const L = await entities([...new Set(Object.values(want).flat())], 'labels');
  const map = (a) => a.map((id) => ({ id, l: label(L[id], '') })).filter((x) => x.l);
  const y = years(e), imdb = str(e, 'P345');
  return {
    wd, wdAt: Date.now(),
    otitle: e.labels?.en?.value && e.labels.en.value !== f.title ? e.labels.en.value : null,
    imdb_id: f.imdb_id || (/^tt\d+$/.test(imdb || '') ? imdb : null),
    year: f.year || (y.length ? Math.min(...y) : null),
    series: map(want.series), studios: map(want.studios), genres: map(want.genres), directors: map(want.directors), kinds: map(want.kinds),
  };
}

// Alla filmer som har ett visst påstående, t.ex. alla filmer i en serie. Används för "Saknas i samlingen".
export async function members(statements) {
  const d = await call({ action: 'query', list: 'search', srsearch: statements.map((s) => 'haswbstatement:' + s).join(' '), srlimit: '100' });
  const list = (d.query?.search || []).map((x) => x.title);
  if (!list.length) return [];
  const E = await entities(list);
  return list.map((id) => {
    const e = E[id], y = years(e), imdb = str(e, 'P345');
    return imdb ? { wd: id, title: label(e, ''), year: y.length ? Math.min(...y) : null, imdb_id: imdb } : null;
  }).filter((x) => x && x.title).sort((a, b) => (a.year || 9999) - (b.year || 9999));
}

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^(the|a|an|en|ett)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
