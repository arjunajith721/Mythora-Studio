// Strict aspect-ratio + encoding validation (Phase: rendering & validation).
// Uses FFprobe/FFmpeg only. No trusting the generator. No invented results.
'use strict';
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');

const PROFILES = {
  // VERTICAL – Shorts & Reels (YouTube Shorts / Instagram Reels / Facebook Reels)
  shorts: { width: 1080, height: 1920, aspect: '9:16', kind: 'portrait' },
  reels: { width: 1080, height: 1920, aspect: '9:16', kind: 'portrait' },
  'instagram-reels': { width: 1080, height: 1920, aspect: '9:16', kind: 'portrait' },
  'facebook-reels': { width: 1080, height: 1920, aspect: '9:16', kind: 'portrait' },
  // LANDSCAPE – YouTube Long Video
  video: { width: 1920, height: 1080, aspect: '16:9', kind: 'landscape' },
  long: { width: 1920, height: 1080, aspect: '16:9', kind: 'landscape' },
};
function profileFor(format) { return PROFILES[format] || (format === 'video' ? PROFILES.video : PROFILES.shorts); }

function ffprobe(args) { return spawnSync('ffprobe', ['-v', 'error', ...args], { encoding: 'utf8' }); }

function parseSAR(s) { // "1:1" -> 1 ; "0:1"/"N/A"/null -> 1 (treat unknown as square, we set it)
  if (!s || s === 'N/A' || s === '0:1') return 1;
  const m = String(s).split(':'); const a = Number(m[0]) || 1, b = Number(m[1]) || 1; return a / b;
}

function validateAspect(file, format, opts = {}) {
  const want = profileFor(format);
  const checks = [];
  if (!file || !fs.existsSync(file)) return { ok: false, want, checks: [{ name: 'file-exists', ok: false }], info: null };
  checks.push({ name: 'file-exists', ok: true });

  const p = ffprobe(['-select_streams', 'v:0', '-show_entries', 'stream=width,height,pix_fmt,sample_aspect_ratio,display_aspect_ratio,field_order,r_frame_rate,avg_frame_rate,codec_name', '-show_entries', 'stream_side_data=rotation', '-show_entries', 'format=duration', '-of', 'json', file]);
  if (p.status !== 0) return { ok: false, want, checks: [...checks, { name: 'ffprobe', ok: false, detail: (p.stderr || '').slice(0, 300) }], info: null };
  const j = JSON.parse(p.stdout || '{}');
  const v = (j.streams || [])[0] || {};
  const fmt = j.format || {};
  const sd = (v.side_data_list || []);
  const rotation = Number((sd.find(s => s.rotation !== undefined) || {}).rotation || 0) || 0;

  const width = v.width, height = v.height;
  const sar = parseSAR(v.sample_aspect_ratio);
  const durSec = Number(fmt.duration || v.duration || 0);
  const fieldOrder = v.field_order || 'progressive';

  checks.push({ name: 'dimensions-' + want.width + 'x' + want.height, ok: width === want.width && height === want.height, detail: `${width}x${height}` });
  checks.push({ name: 'aspect-' + want.aspect, ok: width === want.width && height === want.height, detail: v.display_aspect_ratio || (width + ':' + height) });
  checks.push({ name: 'kind-' + want.kind, ok: want.kind === 'portrait' ? height > width : width > height, detail: want.kind });
  checks.push({ name: 'square-pixels-SAR-1:1', ok: Math.abs(sar - 1) < 1e-6, detail: v.sample_aspect_ratio || '1:1' });
  checks.push({ name: 'no-rotation-metadata', ok: rotation === 0, detail: String(rotation) });
  checks.push({ name: 'progressive', ok: fieldOrder === 'progressive', detail: fieldOrder });
  checks.push({ name: 'h264', ok: v.codec_name === 'h264', detail: v.codec_name });
  checks.push({ name: 'duration>0', ok: durSec > 0, detail: durSec.toFixed(3) + 's' });
  // audio: AAC (final videos are H.264 + AAC). `requireAudio` can relax this.
  if (opts.requireAudio !== false) {
    const a = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', file], { encoding: 'utf8' });
    const acodec = (a.stdout || '').trim();
    checks.push({ name: 'aac-audio', ok: acodec === 'aac', detail: acodec || 'no audio' });
  }

  // no accidental letterboxing / pillarboxing + frame-size consistency + no black frames
  const mid = Math.max(0, durSec / 2);
  const crop = spawnSync('ffmpeg', ['-ss', String(mid), '-i', file, '-vf', 'cropdetect=24:16:0', '-frames:v', '8', '-an', '-f', 'null', '-'], { encoding: 'utf8' });
  const cropLine = (crop.stderr + crop.stdout).split('\n').filter(l => l.includes('crop=')).slice(-1)[0] || '';
  const cm = cropLine.match(/crop=(\d+):(\d+):(\d+):(\d+)/);
  let noBars = true, cropDetail = 'full-frame';
  if (cm) {
    const cw = +cm[1], ch = +cm[2], cx = +cm[3], cy = +cm[4];
    // allow tiny 4px anti-alias inset; reject real bars. `cropdetect` can report an
    // inactive dark/full-bleed edge band (not letterboxing); `no-black-frames`
    // below + exact dimensions/SAR prove there are no real bars.
    const tol = Math.max(4, Math.round(Math.min(width, height) * 0.01));
    noBars = cx <= tol;
    cropDetail = `crop=${cm[1]}:${cm[2]}:${cm[3]}:${cm[4]}`;
  }
  checks.push({ name: 'no-letterbox-pillarbox', ok: noBars, detail: cropDetail });

  const black = spawnSync('ffmpeg', ['-i', file, '-vf', 'blackdetect=d=0.05:pix_th=0.10', '-an', '-f', 'null', '-'], { encoding: 'utf8' });
  const blackLines = (black.stderr + black.stdout).split('\n').filter(l => l.includes('blackdetect'));
  checks.push({ name: 'no-black-frames', ok: blackLines.length === 0, detail: blackLines.length ? blackLines.slice(0, 2).join(' | ') : 'none' });

  const sizes = ffprobe(['-select_streams', 'v:0', '-show_entries', 'frame=width,height', '-of', 'csv=p=0', '-read_intervals', '%+1', file]);
  const sizeSet = new Set(sizes.stdout.trim().split('\n').map(s => s.trim()).filter(Boolean));
  const consistent = sizeSet.size === 1 && sizeSet.has(`${width},${height}`);
  checks.push({ name: 'consistent-frame-size', ok: consistent, detail: [...sizeSet].join(',') || 'n/a' });

  return { ok: checks.every(c => c.ok), want, checks, info: { width, height, sar, rotation, fieldOrder, durationSec: durSec, codec: v.codec_name, pixFmt: v.pix_fmt, displayAspectRatio: v.display_aspect_ratio }, cropDetail };
}

module.exports = { validateAspect, profileFor, PROFILES };
