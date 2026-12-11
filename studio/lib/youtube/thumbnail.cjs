// Thumbnail management + quality checklist. No AI thumbnail claim. No auto-publish.
'use strict';
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const CHECKLIST = ['Readable on mobile', 'Strong visual focal point', 'Character visible', 'Clear storytelling', 'Consistent channel identity', 'Accurate representation', 'Appropriate contrast', 'No clutter'];

function validateImage(file) {
  if (!file || !fs.existsSync(file)) return { ok: false, error: 'file not found' };
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height,codec_name', '-of', 'json', file], { encoding: 'utf8' });
  if (r.status !== 0) return { ok: false, error: 'ffprobe failed' };
  const j = JSON.parse(r.stdout || '{}'); const s = (j.streams || [])[0] || {}; const size = fs.statSync(file).size;
  return { ok: size <= 50 * 1024 * 1024, sizeBytes: size, width: s.width, height: s.height, codec: s.codec_name, type: /\.png$/i.test(file) ? 'image/png' : 'image/jpeg', checks: CHECKLIST, note: 'Max 50MB; jpeg/png; no auto-publish.' };
}
module.exports = { CHECKLIST, validateImage };
