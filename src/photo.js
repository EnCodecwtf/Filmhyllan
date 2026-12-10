// Omslagsbild: fotografera (eller välj) framsidan och gör en liten men skarp bild.
// Bilden sparas direkt i filmens post i databasen (ca 20–40 kB), så det behövs
// ingen betald bildlagring.
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

const W = 300, H = 422; // DVD-fodralets proportioner, räcker för skarpa omslag i appen

async function pickNative() {
  const p = await Camera.getPhoto({
    quality: 90, width: 1200, correctOrientation: true, resultType: CameraResultType.DataUrl, source: CameraSource.Prompt,
    promptLabelHeader: 'Omslagsbild', promptLabelPhoto: 'Välj från galleriet', promptLabelPicture: 'Ta ett foto', promptLabelCancel: 'Avbryt',
  });
  return p.dataUrl;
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
// Returnerar en liten JPEG som data-URL, eller null om man avbröt.
export async function takeCover() {
  try {
    const src = Capacitor.isNativePlatform() ? await pickNative() : await pickWeb();
    return src ? await shrink(src) : null;
  } catch (e) {
    if (/cancel/i.test(e?.message || '')) return null;
    throw e;
  }
}
