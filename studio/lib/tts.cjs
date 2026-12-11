// Gemini TTS (voice only). Uses the Interactions REST API; no SDK needed.
// Styles and inline vocal tags are supported, see docs/SPEECH.md in this repo
// for how CharAI consumes the resulting WAV.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function loadEnv() {
  const env = {};
  try {
    for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch (e) { /* no .env */ }
  return env;
}

function config() {
  const env = loadEnv();
  const key = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY missing. Put it in studio/.env');
  return {
    key,
    model: process.env.GEMINI_TTS_MODEL || env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/interactions',
  };
}

// Recursively find base64 audio in the Interactions response.
function findAudio(node) {
  if (!node || typeof node !== 'object') return null;
  if (typeof node.data === 'string' && node.data.length > 128 &&
      (node.type === 'audio' || String(node.mime_type || node.mimeType || '').startsWith('audio/'))) {
    return node.data;
  }
  for (const k of Object.keys(node)) {
    const hit = findAudio(node[k]);
    if (hit) return hit;
  }
  return null;
}

// Voice routing per language. Gemini is NOT a voice model.
const mozhi = require('./mozhi-tts.cjs');     // Malayalam (ml): Mozhi-TTS Arjun/Nila
const indic = require('./indic-tts.cjs');     // Hindi (hi): Indic Parler-TTS (Rohit/Divya)
const kokoro = require('./kokoro-tts.cjs');   // English (en): Kokoro (bm_george)


// text: verbatim transcript. style: sustained delivery (e.g. "warm and enthusiastic").
// lang: hi | en | ml. Voice: Mozhi-TTS Arjun/Nila. No local AI.
async function synthesize({ text, voice = 'Arjun', style = '', outFile, retries = 2, lang = 'en', engine }) {
  const language = String(lang || 'en').toLowerCase();
  // Malayalam -> Mozhi-TTS (Arjun male / Nila female). Hindi -> Indic Parler-TTS. English -> Kokoro.
  if (language === 'hi' || language === 'hi-in' || language === 'hindi') {
    return indic.synthesizeIndic({ text, outFile, lang: 'hi', speaker: /nila|female|durga|gopi|sita/i.test(String(voice||'')) ? 'Divya' : 'Rohit' });
  }
  if (language === 'en' || language === 'en-us' || language === 'english') {
    return kokoro.synthesizeKokoro({ text, outFile, lang: 'en', voice: /female|nila/i.test(String(voice||'')) ? 'af_bella' : 'bm_george' });
  }
  // default + ml + malayalam
  return mozhi.synthesizeMozhi({ text, voice, style: style || 'narration', outFile, lang: 'ml' });
}

module.exports = { config, synthesize, loadEnv, mozhi, indic, kokoro };

