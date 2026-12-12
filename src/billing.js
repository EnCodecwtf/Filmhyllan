// Köp av fullversionen via Google Play (engångsköp). Ingen egen server behövs:
// Google Play kommer ihåg köpet på användarens Google-konto, och appen frågar Play vid start.
import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';

// Samma id måste skapas i Google Play Console: Monetize -> In-app products
export const PRODUCT_ID = 'fullversion';
const KEY = 'fh.pro';

export const cachedPro = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const remember = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* ok */ } };

const owns = (list) => (list || []).some((p) => p.productIdentifier === PRODUCT_ID && (p.purchaseState === undefined || String(p.purchaseState) === '1'));

// Har användaren köpt fullversionen? Utan nät används senast kända svar.
export async function checkPro() {
  if (!Capacitor.isNativePlatform()) return cachedPro();
  try {
    const { isBillingSupported } = await NativePurchases.isBillingSupported();
    if (!isBillingSupported) return cachedPro();
    const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP });
    // Köp som blev klara senare (t.ex. godkända av förälder) måste kvitteras, annars återbetalar Google dem
    for (const p of purchases || []) if (p.productIdentifier === PRODUCT_ID && String(p.purchaseState) === '1' && p.isAcknowledged === false && p.purchaseToken) await NativePurchases.acknowledgePurchase({ purchaseToken: p.purchaseToken }).catch(() => {});
    const v = owns(purchases); remember(v); return v;
  } catch { return cachedPro(); }
}

// Pris i butikens valuta, t.ex. "49,00 kr". null om produkten inte finns än.
export async function price() {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const { product } = await NativePurchases.getProduct({ productIdentifier: PRODUCT_ID, productType: PURCHASE_TYPE.INAPP });
    return product?.priceString || null;
  } catch { return null; }
}

// Returnerar 'ok', 'cancel', 'pending' eller ett felmeddelande
export async function buy() {
  if (!Capacitor.isNativePlatform()) return 'Köp fungerar bara i appen från Google Play.';
  try {
    await NativePurchases.purchaseProduct({ productIdentifier: PRODUCT_ID, productType: PURCHASE_TYPE.INAPP, quantity: 1 });
    remember(true); return 'ok';
  } catch (e) {
    if (e?.code === 'USER_CANCELED') return 'cancel';
    if (e?.code === 'ITEM_ALREADY_OWNED') { remember(true); return 'ok'; }
    if (e?.code === 'PURCHASE_PENDING') return 'pending';
    if (e?.code === 'PRODUCT_NOT_FOUND' || e?.code === 'ITEM_UNAVAILABLE') return 'Fullversionen finns inte i butiken än.';
    return 'Köpet gick inte igenom. Försök igen senare.';
  }
}

export async function restore() {
  if (!Capacitor.isNativePlatform()) return cachedPro();
  try { await NativePurchases.restorePurchases(); } catch { /* ok */ }
  return checkPro();
}
