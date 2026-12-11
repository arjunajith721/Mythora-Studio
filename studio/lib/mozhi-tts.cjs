// Mozhi-TTS (nuhmanpk/mozhi-tts-v1) adapter for Mythora Studio.
// The ONLY voices in the studio: Arjun (main male) + Nila (female).
// NOTE: Mozhi-TTS is a Malayalam model; Arjun/Nila are Malayalam voices. We route
// Hindi/English/Malayalam text to them as instructed; Hindi/English output quality
// is unverified. Secrets stay in studio/.env; never printed. No video produced.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const STUDIO = path.resolve(__dirname, '..');
const SCRIPT = path.join(__dirname, 'mozhi_synth.py');
const MAIN = 'Arjun';
const FEMALE = 'Nila';
const VOICE_NAMES = [MAIN, FEMALE];

function loadEnv() {
  const env = {};
  try {
    for (const line of fs.readFileSync(path.join(STUDIO, '.env'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch (e) { /* no .env */ }
  return env;
}

function python() {
  const env = loadEnv();
  return process.env.MOZHI_PYTHON || env.MOZHI_PYTHON || 'E:\\MalayalamTTS\\venv\\Scripts\\python.exe';
}
function mozhiHome() {
  const env = loadEnv();
  return process.env.MOZHI_HOME || env.MOZHI_HOME || 'E:\\MalayalamTTS\\models';
}
function hfToken() {
  const env = loadEnv();
  return process.env.HF_TOKEN || env.HF_TOKEN || '';
}

function isMozhi(voice) {
  if (!voice) return false;
  const v = String(voice).toLowerCase().replace(/^(mozhi:|local:|sarvam:)/, '');
  return v === 'arjun' || v === 'nila';
}

// Map any requested voice to Arjun (male/main) or Nila (female).
function voiceFor(voice, hint) {
  const raw = String(voice || '') + ' ' + String(hint || '');
  const v = raw.toLowerCase();
  if (/\bnila\b/.test(v)) return FEMALE;
  if (/female|demale|woman|girl|leda|aoede|gopi|durga|kali|sita|thara|vani|veena|kili|\bf\b/.test(v)) return FEMALE;
  return MAIN;
}

function status() {
  return { ready: fs.existsSync(python()), python: python(), mozhiHome: mozhiHome(), model: 'nuhmanpk/mozhi-tts-v1', sampleRate: 24000, voices: VOICE_NAMES, main: MAIN, female: FEMALE, langs: ['hi', 'en', 'ml'], note: 'Mozhi-TTS is Malayalam; Arjun/Nila are Malayalam voices. Only voices.' };
}

function synthesizeMozhi({ text, voice = MAIN, outFile, style = 'narration', lang }) {
  if (!outFile) return Promise.reject(new Error('mozhi synthesizeMozhi: outFile required'));
  const py = python();
  if (!fs.existsSync(py)) return Promise.reject(new Error('Mozhi python env missing: ' + py + '. Run E:\\MalayalamTTS setup.'));
  const chosen = voiceFor(voice);
  const job = { text: String(text || ''), voice: chosen, style: style || 'narration', out: path.resolve(outFile), lang: lang || 'ml' };
  const env = {
    ...process.env,
    MOZHI_HOME: mozhiHome(),
    HF_HOME: process.env.HF_HOME || path.join(mozhiHome(), 'hf'),
    PYTHONIOENCODING: 'utf-8',
  };
  const tok = hfToken();
  if (tok && !env.HF_TOKEN) env.HF_TOKEN = tok;
  return new Promise((resolve, reject) => {
    const child = spawn(py, [SCRIPT, JSON.stringify(job)], { cwd: STUDIO, windowsHide: true, env });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', reject);
    child.on('exit', code => {
      if (code !== 0) return reject(new Error(`mozhi failed (${code}): ${err.slice(-800) || out.slice(-400)}`));
      let parsed = {};
      try { parsed = JSON.parse(out.trim().split(/\r?\n/).pop() || '{}'); } catch (e) { /* */ }
      let bytes = 0; try { bytes = fs.statSync(outFile).size; } catch (e) { /* */ }
      resolve({ file: outFile, bytes, model: 'nuhmanpk/mozhi-tts-v1', provider: 'mozhi', voice: chosen, style: job.style, sampleRate: parsed.sample_rate || 24000, lang: lang || null });
    });
  });
}

module.exports = { isMozhi, voiceFor, synthesizeMozhi, status, MAIN, FEMALE, VOICE_NAMES };
