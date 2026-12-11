// Upplåsningskoder för fullversionen (t.ex. till ägaren och testare).
// Här ligger bara ett kontrollvärde (SHA-256) per kod – själva koden går inte att läsa ut.
const HASHES = new Set([
  '31448b6bfe3c7f9bb86215319152719e5548e04b4d997e09f6fbed64c83aa452', // ägaren
]);
const KEY = 'fh.code';
// Koder fungerar BARA i testversionerna från GitHub. Google Play-versionen byggs utan
// den här flaggan, så där sker alla köp via Google Play enligt Googles regler.
export const codesEnabled = import.meta.env.VITE_ALLOW_CODES === '1';
const norm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function tryCode(c) {
  if (!codesEnabled) return false;
  const ok = HASHES.has(await sha('filmhyllan:' + norm(c)));
  if (ok) try { localStorage.setItem(KEY, '1'); } catch { /* ok */ }
  return ok;
}
export const codeUnlocked = () => { if (!codesEnabled) return false; try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
