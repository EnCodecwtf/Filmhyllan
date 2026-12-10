// Automatiska samlingar, räknas fram ur filmfakta från Wikidata. Ingenting behöver sorteras för hand.

// Kända studior och märken som får en egen utvald samling (matchas på namn, inte id)
const BRANDS = [
  { key: 'disney', title: 'Disney Klassiker', sub: 'Disneys tecknade långfilmer', test: (f) => has(f.studios, /walt disney (animation studios|productions|feature animation)/i) && (has(f.kinds, /anim/i) || has(f.genres, /anim/i)) },
  { key: 'pixar', title: 'Pixar', sub: 'Från Pixar Animation Studios', test: (f) => has(f.studios, /pixar/i) },
  { key: 'ghibli', title: 'Studio Ghibli', sub: 'Japansk animation', test: (f) => has(f.studios, /ghibli/i) },
  { key: 'dreamworks', title: 'DreamWorks Animation', sub: 'Animerat från DreamWorks', test: (f) => has(f.studios, /dreamworks animation/i) },
  { key: 'marvel', title: 'Marvel', sub: 'Marvel Studios och MCU', test: (f) => has(f.studios, /marvel studios/i) || has(f.series, /marvel/i) },
  { key: 'dc', title: 'DC', sub: 'DC-filmer', test: (f) => has(f.studios, /^dc (films|studios|entertainment)/i) || has(f.series, /dc extended|dc universe/i) },
  { key: 'nordisk', title: 'Svensk film', sub: 'Från SF, Svensk Filmindustri och Nordisk Film', test: (f) => has(f.studios, /svensk filmindustri|^sf studios|nordisk film/i) },
];
const has = (list, re) => (list || []).some((x) => re.test(x.l));

const DECADE = (y) => (y ? Math.floor(y / 10) * 10 : null);

export function buildCollections(films) {
  const own = films.filter((f) => !f.wish);
  const out = { featured: [], series: [], shelves: [], directors: [], genres: [], decades: [], smart: [] };

  for (const b of BRANDS) {
    const list = own.filter(b.test);
    if (list.length) {
      // Id:n för "Saknas i samlingen": samma studio och typ som filmerna man har
      const studio = mostCommon(list.flatMap((f) => (f.studios || []).filter((s) => b.test({ studios: [s], kinds: f.kinds, genres: f.genres, series: [] }))));
      const kind = b.key === 'disney' ? mostCommon(list.flatMap((f) => (f.kinds || []).filter((k) => /anim/i.test(k.l)))) : null;
      out.featured.push({ key: 'b-' + b.key, type: 'brand', title: b.title, sub: b.sub, films: list, query: studio ? ['P272=' + studio.id, ...(kind ? ['P31=' + kind.id] : [])] : null });
    }
  }

  // Filmserier: grupper med samma uppsättning filmer slås ihop (t.ex. "James Bond" och "EON:s James Bond-filmserie")
  const bySeries = group(own, (f) => f.series || []);
  const seen = new Map();
  for (const g of bySeries.sort((a, b) => b.films.length - a.films.length || a.l.length - b.l.length)) {
    const sig = g.films.map((f) => f.id).sort().join();
    if (seen.has(sig)) continue;
    seen.set(sig, 1);
    out.series.push({ key: 's-' + g.id, type: 'series', title: g.l, sub: 'Filmserie', films: g.films, query: ['P179=' + g.id] });
  }

  out.directors = group(own, (f) => f.directors || []).filter((g) => g.films.length >= 2)
    .sort((a, b) => b.films.length - a.films.length).map((g) => ({ key: 'd-' + g.id, type: 'director', title: g.l, sub: 'Regissör', films: g.films, query: ['P57=' + g.id, 'P31=Q11424'] }));

  out.genres = group(own, (f) => f.genres || []).filter((g) => g.films.length >= 2)
    .sort((a, b) => b.films.length - a.films.length).slice(0, 12).map((g) => ({ key: 'g-' + g.id, type: 'genre', title: cap(g.l), sub: 'Genre', films: g.films }));

  const byShelf = new Map();
  for (const f of own) if (f.shelf) byShelf.set(f.shelf, [...(byShelf.get(f.shelf) || []), f]);
  out.shelves = [...byShelf.entries()].sort((a, b) => a[0].localeCompare(b[0], 'sv', { numeric: true }))
    .map(([s, list]) => ({ key: 'p-' + s, type: 'shelf', title: s, sub: 'Plats', films: list }));

  const dec = new Map();
  for (const f of own) { const d = DECADE(f.year); if (d) dec.set(d, [...(dec.get(d) || []), f]); }
  out.decades = [...dec.entries()].sort((a, b) => b[0] - a[0]).map(([d, list]) => ({ key: 'y-' + d, type: 'decade', title: `${d}-talet`, sub: 'Årtionde', films: list }));

  const uhd = own.filter((f) => f.format === 'UHD'), br = own.filter((f) => f.format === 'Blu-ray');
  const recent = [...own].sort((a, b) => (b.added || 0) - (a.added || 0)).slice(0, 20);
  if (recent.length) out.smart.push({ key: 'x-new', type: 'smart', title: 'Senast tillagda', sub: 'De 20 senaste', films: recent });
  if (uhd.length) out.smart.push({ key: 'x-uhd', type: 'smart', title: '4K Ultra HD', sub: 'Format', films: uhd });
  if (br.length) out.smart.push({ key: 'x-br', type: 'smart', title: 'Blu-ray', sub: 'Format', films: br });
  return out;
}

function group(films, keyFn) {
  const m = new Map();
  for (const f of films) for (const k of keyFn(f)) {
    if (!m.has(k.id)) m.set(k.id, { id: k.id, l: k.l, films: [] });
    m.get(k.id).films.push(f);
  }
  return [...m.values()];
}
function mostCommon(list) {
  const c = new Map(); let best = null, n = 0;
  for (const x of list) { const v = (c.get(x.id) || 0) + 1; c.set(x.id, v); if (v > n) { n = v; best = x; } }
  return best;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
