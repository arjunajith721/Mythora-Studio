// Kokoro English (lemo-opuscar core/tts/tts.py). Offline. Voice bm_george default.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ENGINE = path.resolve(__dirname, '../..');
const LIB = process.env.LEMO_OPUSCAR_HOME || path.join(ENGINE, 'vendor', 'lemo-opuscar');
function py() {
  const win = path.join(LIB, '.venv', 'Scripts', 'python.exe');
  const nix = path.join(LIB, '.venv', 'bin', 'python');
  if (fs.existsSync(win)) return win; if (fs.existsSync(nix)) return nix; return 'python';
}
function run(py, args, env, cwd) { return new Promise((resolve, reject) => { const c = spawn(py, args, { cwd, env: { ...process.env, ...env }, windowsHide: true }); let o = '', e = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => e += d); c.on('error', reject); c.on('exit', code => code === 0 ? resolve(o + e) : reject(new Error('kokoro ' + code + ': ' + e.slice(-500)))); }); }

async function synthesizeKokoro({ text, outFile, lang = 'en', voice = 'bm_george', speed = 0.92 }) {
  const script = path.join(LIB, 'core', 'tts', 'tts.py');
  if (!fs.existsSync(script)) throw new Error('Kokoro tts.py missing in ' + LIB);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kokoro-'));
  const lines = path.join(tmp, 'lines.json'); const outDir = path.join(tmp, 'out');
  fs.writeFileSync(lines, JSON.stringify([{ id: 'line', text, voice, speed, lang: lang === 'en' ? 'en-us' : lang }]), 'utf8');
  await run(py(), [script, lines, outDir], { PYTHONIOENCODING: 'utf-8' }, LIB);
  // find generated wav
  let produced = null;
  try { for (const f of fs.readdirSync(outDir)) { if (f.endsWith('.wav')) { produced = path.join(outDir, f); break; } } } catch (e) { /* */ }
  if (!produced) throw new Error('Kokoro produced no wav (install voice tier: sh setup.sh deps voice; fetch voice)');
  fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.copyFileSync(produced, outFile);
  return { file: outFile, bytes: fs.statSync(outFile).size, provider: 'kokoro', model: 'kokoro-v1.0', voice, lang };
}
module.exports = { synthesizeKokoro, LIB };
