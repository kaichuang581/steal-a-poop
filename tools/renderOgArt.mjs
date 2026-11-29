// Bakes the link preview (public/og.png, named by index.html's og:image and twitter:image): the 'og' scene of
// tools/art/playArt.js, 240 x 126 pixels drawn as pixel art, scaled up 5 times by whole pixels (nearest neighbour) to
// the 1200 x 630 the link previews ask for, as a PNG so no pixel blurs into the next.
// Needs no dev server:  node tools/renderOgArt.mjs   (PW_CHROMIUM: an installed Chromium, as for npm run e2e)
// Re-run after changing the 'og' scene in tools/art/playArt.js, and commit the picture.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: readFileSync('tools/art/playArt.js', 'utf8') });
  const data = await page.evaluate(() => {
    const art = drawPlayArt('og'), k = PLAY_ART.SCALE;
    const out = document.createElement('canvas');
    out.width = art.width * k; out.height = art.height * k;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  });
  const bytes = Buffer.from(data.split(',')[1], 'base64');
  writeFileSync('public/og.png', bytes);
  console.log(`public/og.png: ${Math.round(bytes.length / 1024)} KB`);
} finally {
  await browser.close();
}
