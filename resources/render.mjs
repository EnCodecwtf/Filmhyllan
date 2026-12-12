// Gör PNG-bilder av SVG-filerna i resources/ (och butiksbilderna i store/) med Chromium.
// Kör från projektmappen:
//   node resources/render.mjs            bara PNG-bilderna
//   node resources/render.mjs --android  PNG-bilderna + alla Android-ikoner och startbilder
// Med --android körs @capacitor/assets (capacitor-assets generate) och därefter rättas den
// adaptiva ikonen: capacitor-assets gör förgrunden bara 48 dp stor och förstorar den med
// "inset", vilket blir suddigt. Här skrivs den om i full storlek (108 dp) utan inset.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // finns inte i package.json: installera med 'npm i -g playwright' om det saknas
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const font = (f) => 'data:font/woff2;base64,' + readFileSync(join(here, 'fonts', f)).toString('base64');
const css = `@font-face{font-family:"Barlow Condensed";font-weight:700;src:url(${font('BarlowCondensed-Bold.woff2')})}
@font-face{font-family:"Barlow Condensed";font-weight:800;src:url(${font('BarlowCondensed-ExtraBold.woff2')})}
html,body{margin:0;background:transparent}svg{display:block}`;

// [svg-fil, png-fil, bredd, höjd]
const jobs = [
  ['resources/icon-foreground.svg', 'resources/icon-foreground.png', 1024, 1024],
  ['resources/icon-background.svg', 'resources/icon-background.png', 1024, 1024],
  ['resources/icon-monochrome.svg', 'resources/icon-monochrome.png', 1024, 1024],
  ['resources/icon-only.svg', 'resources/icon-only.png', 1024, 1024],
  ['resources/splash.svg', 'resources/splash.png', 2732, 2732],
  ['resources/splash.svg', 'resources/splash-dark.png', 2732, 2732],
  ['resources/icon-only.svg', 'store/play-ikon-512.png', 512, 512],
  ['store/feature-graphic.svg', 'store/feature-graphic-1024x500.png', 1024, 500],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [src, out, w, h] of jobs) {
  const svg = readFileSync(join(root, src), 'utf8').replace(/^<\?xml[^>]*>\s*/, '')
    .replace(/<svg([^>]*?)\swidth="[^"]*"\s+height="[^"]*"/, `<svg$1 width="${w}" height="${h}"`);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<!doctype html><style>${css}</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(root, out), omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  console.log('✓', out, w + 'x' + h);
}
await browser.close();

if (process.argv.includes('--android')) {
  // capacitor-assets formaterar om AndroidManifest.xml (bara blanksteg) – lägg tillbaka originalet efteråt
  const manifest = join(root, 'android/app/src/main/AndroidManifest.xml'), manifestText = readFileSync(manifest, 'utf8');
  execSync("npx capacitor-assets generate --android --iconBackgroundColor '#0d0e12' --iconBackgroundColorDark '#0d0e12'"
    + " --splashBackgroundColor '#0d0e12' --splashBackgroundColorDark '#0d0e12'", { cwd: root, stdio: 'inherit' });
  writeFileSync(manifest, manifestText);
  const sharp = createRequire(join(root, 'package.json'))('sharp'); // följer med @capacitor/assets
  const res = join(root, 'android/app/src/main/res');
  // Adaptiv ikon: båda lagren 108 dp (förgrundens motiv ligger redan inom den säkra zonen)
  const dens = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const px = Math.round(108 * k);
    for (const layer of ['foreground', 'background', 'monochrome'])
      await sharp(join(here, `icon-${layer}.png`)).resize(px, px).png().toFile(join(res, `mipmap-${d}/ic_launcher_${layer}.png`));
  }
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`;
  for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) writeFileSync(join(res, 'mipmap-anydpi-v26', f), xml);
  writeFileSync(join(res, 'values/ic_launcher_background.xml'), '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0D0E12</color>\n</resources>\n');
  console.log('✓ adaptiv ikon i 108 dp skriven till', res);
}
