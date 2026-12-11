// Sarvam Bulbul TTS for Hindi (hi-IN) + Malayalam (ml-IN). Offline-key backend only; never prints the key.
// Prefix voice ids with "sarvam:" e.g. sarvam:hi-deep, sarvam:ml-deep.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const STUDIO = path.resolve(__dirname, '..');
const PREFIX = 'sarvam:';
const isSarvam = v => typeof v === 'string' && v.startsWith(PREFIX);

function loadEnv() {
  const e = {};
  try { for (const l of fs.readFileSync(path.join(STUDIO, '.env'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/); if (m) e[m[1]] = m[2].replace(/^["']|["']$/g, ''); } } catch (x) { /* no .env */ }
  return e;
}
function key() { return process.env.SARVAM_API_KEY || loadEnv().SARVAM_API_KEY || ''; }

const LANG = { hi: 'hi-IN', ml: 'ml-IN' };

// Voice catalog. `model` chosen per language: Bulbul v4-Flash for Hindi; v3 for Malayalam (v4 personas not offered for ml yet).
// `speaker` names are case-sensitive lowercase. `pitch` -0.5..0.5; negative = lower/deeper.
const VOICES = {
  // Hindi (hi-IN), Bulbul v4-Flash personas
  'hi-deep':       { lang: 'hi', model: 'bulbul:v4-flash', speaker: 'shubh_hi_devotional', pitch: -0.45, label: 'Hindi · deep male' },
  'hi-narrator':   { lang: 'hi', model: 'bulbul:v4-flash', speaker: 'roopa_hi_narration', pitch: -0.25, label: 'Hindi · narrator' },
  'hi-documentary':{ lang: 'hi', model: 'bulbul:v4-flash', speaker: 'mahesh_hi_documentary', pitch: -0.3, label: 'Hindi · documentary' },
  'hi-devotional': { lang: 'hi', model: 'bulbul:v4-flash', speaker: 'ishita_hi_devotional', pitch: -0.2, label: 'Hindi · devotional female' },
  'hi-warm':       { lang: 'hi', model: 'bulbul:v4-flash', speaker: 'simran_hi_narration', pitch: -0.15, label: 'Hindi · warm female' },
  'hi-shubh':      { lang: 'hi', model: 'bulbul:v3', speaker: 'shubh', pitch: -0.45, label: 'Hindi · v3 shubh' },
  // Malayalam (ml-IN), Bulbul v3 named speakers
  'ml-deep':       { lang: 'ml', model: 'bulbul:v3', speaker: 'shubh', pitch: -0.45, label: 'Malayalam · deep male' },
  'ml-narrator':   { lang: 'ml', model: 'bulbul:v3', speaker: 'shubh', pitch: -0.3, label: 'Malayalam · narrator' },
  'ml-soft':       { lang: 'ml', model: 'bulbul:v3', speaker: 'ishita', pitch: -0.15, label: 'Malayalam · soft female' },
  'ml-varun':      { lang: 'ml', model: 'bulbul:v3', speaker: 'varun', pitch: -0.4, label: 'Malayalam · dramatic (varun)' },
};

const CATALOG = Object.entries(VOICES).map(([id, v]) => ({ id: PREFIX + id, label: v.label, lang: v.lang, model: v.model, speaker: v.speaker, pitch: v.pitch }));
function status() { return { ready: !!key(), provider: 'sarvam', langs: ['hi', 'ml'], voices: CATALOG }; }

function resolve(voice, lang) {
  const id = isSarvam(voice) ? voice.slice(PREFIX.length) : null;
  if (id && VOICES[id]) return VOICES[id];
  // language default low-pitch
  if (lang === 'ml' || (id && id.startsWith('ml'))) return VOICES['ml-deep'];
  return VOICES['hi-deep'];
}

// Map language to Sarvam language_code
function langCode(lang) { return LANG[lang] || 'hi-IN'; }

async function synthesizeSarvam({ text, voice, lang = 'hi', outFile, pitch }) {
  const k = key();
  if (!k) throw new Error('SARVAM_API_KEY missing. Paste it into studio/.env.');
  const v = resolve(voice, lang);
  const body = {
    text: String(text || ''),
    language_code: langCode(v.lang || lang),
    model: v.model,
    speaker: v.speaker,
    pitch: typeof pitch === 'number' ? pitch : v.pitch,
    pace: 1.0,
    loudness: 1.1,
    output_audio_codec: 'wav',
    speech_sample_rate: 22050,
  };
  const res = await fetch('https://api.sarvam.ai/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': k, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  if (!res.ok) { let d = raw; try { d = JSON.parse(raw).error?.message || raw; } catch (e) {} throw new Error('Sarvam TTS ' + res.status + ': ' + String(d).slice(0, 400)); }
  const json = JSON.parse(raw);
  const parts = json.audios || [];
  if (!parts.length) throw new Error('Sarvam TTS returned no audio');
  const buf = Buffer.from(parts.join(''), 'base64');
  if (outFile) { fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true }); fs.writeFileSync(outFile, buf); }
  return { file: outFile, bytes: buf.length, model: v.model, provider: 'sarvam', voice, speaker: v.speaker, language: body.language_code, pitch: body.pitch };
}

module.exports = { isSarvam, synthesizeSarvam, status, CATALOG, PREFIX, VOICES };
