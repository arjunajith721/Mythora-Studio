// Render one character to a PNG image. Usage: node studio/tools/character-image.cjs <skin.js> <out.png>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const url = require('node:url');
const ENGINE = path.resolve(__dirname, '../..');
const { build } = require(path.join(ENGINE, 'tools/check.cjs'));
const { launch } = require(path.join(ENGINE, 'tools/render.cjs'));

(async () => {
  const [skinFile, out] = process.argv.slice(2);
  if (!skinFile || !out) { console.error('usage: character-image.cjs <skin.js> <out.png>'); process.exit(2); }
  const name = path.basename(skinFile, '.js');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'charimg-'));
  try {
    fs.mkdirSync(path.join(tmp, 'skins'), { recursive: true });
    fs.copyFileSync(skinFile, path.join(tmp, 'skins', name + '.js'));
    // also bring mannequin base if local
    const mannequin = path.join(path.dirname(skinFile), 'mannequin.js');
    if (fs.existsSync(mannequin)) fs.copyFileSync(mannequin, path.join(tmp, 'skins', 'mannequin.js'));
    fs.writeFileSync(path.join(tmp, 'film.char'),
      `film "char ${name}" 1s\nstage width=1280 ground=600 scale=72\nactor X = skin ${name} at 640\n0.0 X: idle()\n`, 'utf8');
    const b = build(tmp);
    const browser = await launch();
    try {
      const p = await browser.newPage();
      await p.setViewport({ width: 900, height: 1000, deviceScaleFactor: 1 });
      await p.goto(url.pathToFileURL(b.out).href + '?static=1', { waitUntil: 'load' });
      await p.evaluate(() => window.seek(0));
      fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
      await p.screenshot({ type: 'png', path: out, fullPage: true });
    } finally { await browser.close(); }
    console.log('wrote ' + out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch(e => { console.error('failed ' + e.message); process.exit(1); });
