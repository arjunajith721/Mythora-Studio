// Studio renderer: renders a CharAI film folder to MP4 at any size with
// HTML text overlays (works for Hindi/English/Malayalam) and an optional WAV.
// Usage: node studio/tools/render-studio.cjs <film dir> <out.mp4>
//   [--fps=24] [--audio=voice.wav] [--width=1920] [--height=1080]
//   [--fill] [--cues=studio/jobs/x/cues.json] [--title="..."] [--sub="..."]
// --fill uses xMidYMid slice (a tight vertical crop for Shorts); otherwise meet.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '../..');
const { build } = require(path.join(ROOT, 'tools/check.cjs'));
const { launch } = require(path.join(ROOT, 'tools/render.cjs'));

(async () => {
  const args = process.argv.slice(2);
  const pos = args.filter(a => !a.startsWith('--'));
  const opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/); return [m[1], m[2] ?? true];
  }));
  const [dir, out] = pos;
  if (!dir || !out) { console.error('usage: render-studio.cjs <film dir> <out.mp4> [options]'); process.exit(2); }
  const fps = +(opt.fps || 24), width = +(opt.width || 1920), height = +(opt.height || 1080);
  const b = build(dir);
  const cues = opt.cues && fs.existsSync(opt.cues) ? JSON.parse(fs.readFileSync(opt.cues, 'utf8')) : [];
  const started = Date.now();
  const browser = await launch();
  let ff;
  try {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(String(e)));
    await p.setViewport({ width, height, deviceScaleFactor: 1 });
    await p.goto(url.pathToFileURL(b.out).href + '?static=1', { waitUntil: 'load' });
    const dur = await p.evaluate(() => window.duration || 0);
    if (!dur) throw Error('the page has no film; run tools/check.cjs on the film first');
    await p.evaluate(({ cues, fill, width, height, title, sub, subtitleFontSize, subtitlePosition, safeArea }) => {
      const svg = document.querySelector('#stage svg');
      if (svg) svg.setAttribute('preserveAspectRatio', fill ? 'xMidYMid slice' : 'xMidYMid meet');
      const bar = document.getElementById('bar');
      if (bar) bar.style.display = 'none';
      const msg = document.getElementById('msg');
      if (msg) msg.style.display = 'none';
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:fixed;inset:0;z-index:50;pointer-events:none;overflow:hidden';
      const subPx = Math.round(subtitleFontSize || width * 0.05);
      const botPos = subtitlePosition === 'top' ? 'top:11%;bottom:auto' : subtitlePosition === 'center' ? 'top:50%;bottom:auto;transform:translateY(-50%)' : 'bottom:' + safeArea + '%;top:auto';
      const safe = Math.max(3, Number(safeArea) || 11);
      // readable subtitles: white, bold, dark halo, soft scrim, safe margins, proper wrapping
      const scrim = 'background:linear-gradient(transparent,rgba(0,0,0,.55));';
      // Re-apply preserveAspectRatio on EVERY seek: CharStage rewrites the whole
      // <svg> innerHTML each frame and would otherwise reset it to 'xMidYMid meet'
      // (which pillarboxes a landscape scene inside a portrait canvas).
      const preserve = fill ? 'xMidYMid slice' : 'xMidYMid meet';
      const applyPreserve = () => { const s = document.querySelector('#stage svg'); if (s) s.setAttribute('preserveAspectRatio', preserve); };
      wrap.innerHTML =
        '<div id="ov-top" style="position:absolute;left:5%;right:5%;top:' + safe + '%;font:800 ' + Math.round(width * 0.042) + 'px system-ui,"Nirmala UI","Mangal",sans-serif;color:#fff;text-align:center;text-shadow:0 3px 14px #000,0 1px 3px #000;line-height:1.2"></div>' +
        '<div id="ov-bot" style="position:absolute;left:8%;right:8%;' + botPos + ';font:800 ' + subPx + 'px system-ui,"Nirmala UI","Mangal",sans-serif;color:#fff;text-align:center;text-shadow:0 3px 12px #000,0 1px 3px #000;line-height:1.28;padding:2% 3%;border-radius:14px;' + scrim + ';word-wrap:break-word;overflow-wrap:break-word;hyphens:auto"></div>' +
        '<div id="ov-card" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;background:rgba(8,6,16,.9);font-family:system-ui,sans-serif;color:#fff;text-align:center;padding:10%">' +
        '<div id="ov-card-t" style="font-size:' + Math.round(width * 0.072) + 'px;font-weight:800;line-height:1.15"></div>' +
        '<div id="ov-card-s" style="font-size:' + Math.round(width * 0.038) + 'px;opacity:.85;margin-top:5%"></div></div>';
      document.body.appendChild(wrap);
      const top = document.getElementById('ov-top'), bot = document.getElementById('ov-bot');
      const card = document.getElementById('ov-card');
      top.textContent = title || '';
      card.querySelector('#ov-card-t').textContent = title || '';
      card.querySelector('#ov-card-s').textContent = sub || '';
      const base = window.seek;
      window.seek = function (t) {
        base(t);
        applyPreserve();   // re-assert after CharStage rebuilds the <svg>
        let cue = null;
        for (const c of cues) if (t >= c.start && t < c.end && c.type === 'caption') { cue = c; break; }
        bot.textContent = cue ? cue.text : '';
        let showCard = false;
        for (const c of cues) if (t >= c.start && t < c.end && c.type === 'card') { showCard = true; break; }
        card.style.display = showCard ? 'flex' : 'none';
      };
      window.seek(0);
    }, { cues, fill: !!opt.fill, width, height, title: opt.title || '', sub: opt.sub || '', subtitleFontSize: +opt.subtitleFontSize || 0, subtitlePosition: opt.subtitlePosition || 'bottom', safeArea: +opt.safeArea || 11 });

    const N = Math.max(1, Math.round(dur * fps));
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    const audioArgs = opt.audio ? ['-i', path.resolve(String(opt.audio)), '-c:a', 'aac', '-b:a', '192k'] : [];
    // Exact output size, square pixels, full-range → limited-range yuv420p. Frames
    // are captured at exactly width×height; no stretching, no added black bars.
    const vf = `scale=${width}:${height}:flags=lanczos:force_original_aspect_ratio=disable,setsar=1,format=yuv420p`;
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-'].concat(audioArgs, [
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-vf', vf, '-s', `${width}x${height}`, '-aspect', `${width}:${height}`, '-color_range', 'tv', '-crf', String(opt.crf || 19), '-preset', 'medium', '-movflags', '+faststart', '-r', String(fps), out,
    ]), { stdio: ['pipe', 'inherit', 'pipe'] });
    ff.stdin.on('error', () => {});
    let ffErr = '';
    ff.stderr.on('data', d => { ffErr += d; });
    const done = new Promise((res, rej) => { ff.on('exit', c => c === 0 ? res() : rej(Error('ffmpeg exited with ' + c + '\n' + ffErr.slice(-1500)))); ff.on('error', rej); });
    done.catch(() => {});
    const write = buf => new Promise(r => { if (!ff.stdin.write(buf)) ff.stdin.once('drain', r); else r(); });
    for (let i = 0; i < N; i++) {
      await p.evaluate(t => window.seek(t), i / fps);
      await write(Buffer.from(await p.screenshot({ type: 'jpeg', quality: 90 })));
      if (i % 24 === 0) process.stdout.write(`\rframe ${i}/${N}`);
    }
    ff.stdin.end();
    await done;
    console.log(`\rwrote ${out}: ${N} frames, ${dur.toFixed(2)}s, ${width}x${height}, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
    if (errors.length) console.log('PAGE ERRORS:\n' + errors.join('\n'));
  } catch (e) {
    if (ff) ff.kill();
    console.error('render failed: ' + e.message);
    process.exitCode = 1;
  } finally { await browser.close(); }
})();
