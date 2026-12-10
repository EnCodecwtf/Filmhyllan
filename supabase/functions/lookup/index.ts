// Filmhyllan: slå upp en streckkod (EAN) eller en titel.
// 1. Egen katalog (ean_catalog)  2. Extern streckkodstjänst (om nyckel finns)  3. TMDB för år, omslag, IMDb-id
// Nycklar sätts som hemligheter i Supabase: EAN_SEARCH_TOKEN, TMDB_TOKEN. Saknas en nyckel hoppas steget över.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

function eanOk(c: string): string | null {
  c = (c || "").replace(/\D/g, "");
  if (c.length === 12) c = "0" + c;
  if (c.length !== 13 && c.length !== 8) return null;
  const d = [...c].map(Number), last = d.pop()!;
  const s = d.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0);
  return (10 - (s % 10)) % 10 === last ? c : null;
}

// "Skyfall (Blu-ray) [Import]" -> "Skyfall"
function cleanTitle(t: string) {
  return t
    .replace(/\[[^\]]*\]|\((?:dvd|blu-?ray|4k|uhd|import|region[^)]*|svensk[^)]*|swedish[^)]*|nordic[^)]*)\)/gi, "")
    .replace(/\b(dvd|blu-?ray|4k ultra hd|4k|uhd|steelbook|special edition|collector'?s edition)\b/gi, "")
    .replace(/\s*[-–:|]\s*$/, "").replace(/\s{2,}/g, " ").trim();
}
function guessFormat(t: string) {
  return /4k|uhd/i.test(t) ? "UHD" : /blu-?ray/i.test(t) ? "Blu-ray" : "DVD";
}

async function eanSearch(ean: string) {
  const token = Deno.env.get("EAN_SEARCH_TOKEN");
  if (!token) return null;
  const r = await fetch(`https://api.ean-search.org/api?token=${encodeURIComponent(token)}&op=barcode-lookup&format=json&ean=${ean}`);
  if (!r.ok) return null;
  const a = await r.json();
  const name = Array.isArray(a) && a[0]?.name;
  return name ? { raw: String(name) } : null;
}

async function tmdb(title: string, year?: number | null) {
  const token = Deno.env.get("TMDB_TOKEN");
  if (!token || !title) return null;
  const h = { Authorization: `Bearer ${token}`, accept: "application/json" };
  const q = new URLSearchParams({ query: title, language: "sv-SE", include_adult: "false" });
  if (year) q.set("year", String(year));
  let r = await fetch(`https://api.themoviedb.org/3/search/movie?${q}`, { headers: h });
  let res = r.ok ? (await r.json()).results : [];
  if (!res?.length && year) { q.delete("year"); r = await fetch(`https://api.themoviedb.org/3/search/movie?${q}`, { headers: h }); res = r.ok ? (await r.json()).results : []; }
  const m = res?.[0];
  if (!m) return null;
  const d = await fetch(`https://api.themoviedb.org/3/movie/${m.id}?language=sv-SE&append_to_response=external_ids`, { headers: h });
  const det = d.ok ? await d.json() : {};
  return {
    tmdb_title: m.title as string,
    original_title: m.original_title as string,
    year: m.release_date ? +m.release_date.slice(0, 4) : null,
    tmdb_id: m.id as number,
    imdb_id: (det.imdb_id || det.external_ids?.imdb_id || null) as string | null,
    poster_path: (m.poster_path || null) as string | null,
    overview: (det.overview || m.overview || "") as string,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Titelsökning (när användaren skriver en titel själv)
    if (body.title) {
      const t = await tmdb(String(body.title).slice(0, 200), body.year ? +body.year : null);
      return json({ found: !!t, ...(t ?? {}), title: t?.tmdb_title ?? body.title, source: t ? "tmdb" : null });
    }

    const ean = eanOk(String(body.ean ?? ""));
    if (!ean) return json({ error: "Ogiltig streckkod" }, 400);

    const { data: hit } = await admin.from("ean_catalog").select("*").eq("ean", ean).maybeSingle();
    if (hit) {
      let extra = null;
      if (!hit.tmdb_id) extra = await tmdb(hit.title, hit.year);
      if (extra) await admin.from("ean_catalog").update({ tmdb_id: extra.tmdb_id, imdb_id: extra.imdb_id, poster_path: extra.poster_path, year: hit.year ?? extra.year }).eq("ean", ean);
      return json({ found: true, ean, ...hit, ...(extra ? { ...extra, year: hit.year ?? extra.year } : {}), title: hit.title, source: "catalog" });
    }

    const ext = await eanSearch(ean);
    if (!ext) return json({ found: false, ean });
    const title = cleanTitle(ext.raw), format = guessFormat(ext.raw);
    const t = await tmdb(title);
    const row = {
      ean, title: t?.tmdb_title ?? title, year: t?.year ?? null, format,
      imdb_id: t?.imdb_id ?? null, tmdb_id: t?.tmdb_id ?? null, poster_path: t?.poster_path ?? null, source: "ean-search",
    };
    await admin.from("ean_catalog").upsert(row, { onConflict: "ean", ignoreDuplicates: true });
    return json({ found: true, ...row, overview: t?.overview ?? "", raw_name: ext.raw });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
