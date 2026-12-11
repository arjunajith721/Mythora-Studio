// Small ffmpeg/ffprobe helpers used by the studio pipeline.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} failed (${r.status}): ${(r.stderr || '').slice(0, 800)}`);
  return r.stdout.trim();
}

function duration(file) {
  const out = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', file]);
  const n = Number(out);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`bad duration for ${file}: ${out}`);
  return n;
}

function silence(file, seconds) {
  if (seconds <= 0.01) return;
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(seconds), '-c:a', 'pcm_s16le', file]);
}

function concatWavs(files, out) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const list = path.join(path.dirname(path.resolve(out)), 'concat.txt');
  const lines = files.map(f => `file '${path.resolve(f).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(list, lines.join('\n') + '\n', 'utf8');
  run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'pcm_s16le', out]);
  return out;
}

module.exports = { run, duration, silence, concatWavs };
