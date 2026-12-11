// Indic Parler-TTS (ai4bharat/indic-parler-tts) for HINDI. Local CPU. No secrets.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PY = 'E:\\IndicParlerTTS\\venv\\Scripts\\python.exe';
const MODEL = 'E:\\IndicParlerTTS\\models\\indic-parler-tts';
const SCRIPT = path.join(__dirname, 'indic_synth.py');

function run(py, args, env) { return new Promise((resolve, reject) => { const c = spawn(py, args, { env: { ...process.env, ...env }, windowsHide: true }); let o = '', e = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => e += d); c.on('error', reject); c.on('exit', code => code === 0 ? resolve(o + e) : reject(new Error('indic ' + code + ': ' + e.slice(-500)))); }); }

async function synthesizeIndic({ text, outFile, lang = 'hi', speaker }) {
  if (!fs.existsSync(PY)) throw new Error('Indic venv missing: ' + PY);
  if (!fs.existsSync(MODEL)) throw new Error('Indic model missing: ' + MODEL);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const job = JSON.stringify({ text, out: outFile, speaker: speaker || 'Rohit', model: MODEL });
  await run(PY, [SCRIPT, job], { HF_TOKEN: process.env.HF_TOKEN || '', HF_HOME: 'E:\\IndicParlerTTS\\models\\hf', PYTHONIOENCODING: 'utf-8' });
  return { file: outFile, bytes: fs.existsSync(outFile) ? fs.statSync(outFile).size : 0, provider: 'indic-parler-tts', model: 'ai4bharat/indic-parler-tts', voice: speaker || 'Rohit', lang };
}
module.exports = { synthesizeIndic, PY, MODEL };
