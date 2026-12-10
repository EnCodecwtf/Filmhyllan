// Omslagsbild: fotografera (eller välj) framsidan och gör en liten men skarp bild.
// Bilden sparas direkt i filmens post i databasen (ca 20–40 kB), så det behövs
// ingen betald bildlagring.
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { TextRecognition } from '@capacitor-mlkit/text-recognition';
import { DocumentScanner } from '@capacitor-mlkit/document-scanner';
import { BarcodeScanner, BarcodeFormat } from '@capacitor-mlkit/barcode-scanning';

const W = 300, H = 422; // DVD-fodralets proportioner, räcker för skarpa omslag i appen

async function pickNative() {
  const p = await Camera.getPhoto({
    quality: 90, width: 1600, correctOrientation: true, resultType: CameraResultType.Uri, source: CameraSource.Prompt,
    promptLabelHeader: 'Omslagsbild', promptLabelPhoto: 'Välj från galleriet', promptLabelPicture: 'Ta ett foto', promptLabelCancel: 'Avbryt',
  });
  return { src: p.webPath, path: p.path };
}
function pickWeb() {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*'; i.capture = 'environment';
    i.onchange = () => res(i.files?.[0] || null);
    i.click();
  });
}
async function load(src) {
  if (src instanceof Blob) return createImageBitmap(src, { imageOrientation: 'from-image' });
  const img = new Image(); img.src = src; await img.decode(); return img;
}
// Krymper i halva steg så bilden blir skarp (inte grynig) och sparar som JPEG.
export async function shrink(src) {
  const img = await load(src);
  let w = img.width, h = img.height;
  const s = Math.min(1, W / w, H / h);
  const tw = Math.round(w * s), th = Math.round(h * s);
  let cur = img;
  while (w >= tw * 2 && h >= th * 2) {
    const c = canvas(Math.round(w / 2), Math.round(h / 2));
    c.ctx.imageSmoothingQuality = 'high'; c.ctx.drawImage(cur, 0, 0, c.w, c.h);
    cur = c.el; w = c.w; h = c.h;
  }
  const out = canvas(tw, th);
  out.ctx.imageSmoothingQuality = 'high'; out.ctx.drawImage(cur, 0, 0, out.w, out.h);
  for (const q of [0.82, 0.7, 0.55]) {
    const url = out.el.toDataURL('image/jpeg', q);
    if (url.length < 60000) return url;
  }
  return out.el.toDataURL('image/jpeg', 0.45);
}
function canvas(w, h) {
  const el = document.createElement('canvas'); el.width = w; el.height = h;
  return { el, w, h, ctx: el.getContext('2d') };
}
// Fotografera fodralet med Googles dokumentskanner: den hittar kanterna själv,
// beskär och rätar upp bilden. Man kan ta framsidan och (valfritt) baksidan.
// Returnerar { img, guesses, eans, note } eller null om man avbröt.
// Allt körs i telefonen via Google Play-tjänster – gratis.
export async function takeCover() {
  try {
    if (!Capacitor.isNativePlatform()) {
      const file = await pickWeb();
      return file ? { img: await shrink(file), guesses: null, eans: [] } : null;
    }
    let pages;
    try {
      const r = await DocumentScanner.scanDocument({ pageLimit: 2, galleryImportAllowed: true, resultFormats: 'JPEG', scannerMode: 'FULL' });
      pages = r.scannedImages || [];
    } catch (e) {
      if (/cancel/i.test(e?.message || '')) return null;
      // Skannern saknas på telefonen: vanlig kamera i stället
      const { src, path } = await pickNative();
      pages = [path || src];
    }
    if (!pages.length) return null;
    // Läs streckkod och text på varje sida
    const info = [];
    for (const path of pages) {
      let codes = [], text = null, note = '';
      try { codes = (await BarcodeScanner.readBarcodesFromImage({ path, formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA] })).barcodes.map((b) => b.rawValue).filter(Boolean); } catch { /* ingen kod */ }
      try { text = await TextRecognition.processImage({ path }); }
      catch (e) { note = /download/i.test(e?.message || '') ? 'Telefonen hämtar textläsningen från Google – prova igen om en minut.' : 'Kunde inte läsa texten: ' + (e?.message || e); }
      info.push({ path, codes, text, note });
    }
    // Framsidan = sidan utan streckkod (oftast den första)
    const front = info.find((p) => !p.codes.length) || null;
    const img = front ? await shrink(Capacitor.convertFileSrc(front.path)) : null;
    const guesses = [...new Set([...(front ? titleGuesses(front.text) : []), ...info.filter((p) => p !== front).flatMap((p) => titleGuesses(p.text).slice(0, 2))])].slice(0, 5);
    return { img, guesses, eans: info.flatMap((p) => p.codes), note: guesses.length ? '' : info.map((p) => p.note).find(Boolean) || '' };
  } catch (e) {
    if (/cancel/i.test(e?.message || '')) return null;
    throw e;
  }
}

// Ord som står på omslag men inte är titeln
const JUNK = /\b(dvd|blu-?ray|4k|ultra ?hd|uhd|hdr|dolby|dts|widescreen|special|edition|collector|utgåva|specialutgåva|samlarutgåva|disc|disk|skiva|region|pal|presents|presenterar|a film by|en film av|starring|från skaparna|from the|oscar|award|nominerad|vinnare|winner|www|\.com|\.se|©|rated|tillåten|åldersgräns|svensk text|svenskt tal|bonus|extra|digitally|remastered|restaurerad|anniversary|jubileum|limited|steelbook)\b/i;
const tidy = (t) => String(t).replace(/[|_~*<>«»“”"]+/g, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}!?']+$/gu, '').trim();
const h = (l) => (l.boundingBox ? l.boundingBox.bottom - l.boundingBox.top : 0);

// Titeln är oftast den största texten på framsidan. Vi tar de största raderna
// (och ihopslagna rader när titeln går över två rader) som förslag att söka på.
export function titleGuesses(res) {
  const lines = (res?.blocks || []).flatMap((b) => b.lines || [])
    .map((l) => ({ t: tidy(l.text), h: h(l), b: l.boundingBox }))
    .filter((l) => (l.t.match(/\p{L}/gu) || []).length >= 2 && !JUNK.test(l.t) && l.t.length <= 60);
  if (!lines.length) return [];
  const big = [...lines].sort((a, b) => b.h - a.h);
  const out = [];
  const add = (t) => { t = tidy(t); if (t.length >= 2 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t); };
  const top = big[0];
  // Raden direkt under/ovanför med nästan samma storlek hör troligen till titeln
  const pair = top.b && lines.find((l) => l !== top && l.b && l.h >= top.h * 0.7 && Math.abs(l.b.top - top.b.bottom) < top.h * 0.8);
  const pairUp = top.b && lines.find((l) => l !== top && l.b && l.h >= top.h * 0.7 && Math.abs(top.b.top - l.b.bottom) < top.h * 0.8);
  if (pairUp) add(pairUp.t + ' ' + top.t);
  if (pair) add(top.t + ' ' + pair.t);
  for (const l of big.slice(0, 4)) add(l.t);
  return out.slice(0, 4);
}
