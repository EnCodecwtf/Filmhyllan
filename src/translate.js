// Översättning direkt i telefonen med Googles ML Kit – gratis och privat.
// Första gången hämtas en språkmodell (ca 30 MB per språk, bara över wifi).
import { Capacitor } from '@capacitor/core';
import { Translation } from '@capacitor-mlkit/translation';

export const canTranslate = () => Capacitor.isNativePlatform();

export async function translateText(text, from, to, key) {
  const ck = 'fh.tr.' + key + '.' + to;
  try { const c = localStorage.getItem(ck); if (c) return c; } catch { /* ok */ }
  const parts = text.split(/\n+/).filter((x) => x.trim());
  const out = [];
  for (const p of parts) {
    const r = await Promise.race([
      Translation.translate({ text: p, sourceLanguage: from, targetLanguage: to }),
      new Promise((_, no) => setTimeout(() => no(new Error('wifi')), 90000)),
    ]);
    out.push(r.text);
  }
  const res = out.join('\n\n');
  try { localStorage.setItem(ck, res); } catch { /* fullt */ }
  return res;
}
