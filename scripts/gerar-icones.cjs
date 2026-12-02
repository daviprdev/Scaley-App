// Gera os PNGs do PWA a partir do SVG local (usa o Chromium do Playwright). Rodar: node scripts/gerar-icones.cjs
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const svg = readFileSync(path.join(raiz, 'public/favicon.svg'), 'utf8');
const alvos = [
  ['public/pwa-192.png', 192, 0],
  ['public/pwa-512.png', 512, 0],
  ['public/pwa-512-maskable.png', 512, 0.12],
  ['public/apple-touch-icon.png', 180, 0],
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [arquivo, tam, margem] of alvos) {
    await page.setViewportSize({ width: tam, height: tam });
    const pad = Math.round(tam * margem);
    await page.setContent(
      `<html><body style="margin:0;background:#0b0d10"><div style="padding:${pad}px;width:${tam - 2 * pad}px;height:${tam - 2 * pad}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`,
    );
    await page.screenshot({ path: path.join(raiz, arquivo) });
    console.log('gerado', arquivo);
  }
  await browser.close();
})();
