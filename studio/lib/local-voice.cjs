// Local, offline voices (Piper for Hindi/English, MMS-TTS for Malayalam).
// Voice ids are prefixed "local:" so they route here and never reach Gemini.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'local-voice');
const PY = path.join(DIR, 'venv', 'Scripts', 'python.exe');
const SCRIPT = path.join(DIR, 'local_tts.py');

const PREFIX = 'local:';
const isLocal = (voice) => typeof voice === 'string' && voice.startsWith(PREFIX);

const CATALOG = [
  { id: 'local:deep-male', label: 'Hindi · deep male', lang: 'hi' },
  { id: 'local:warm-male', label: 'Hindi · warm male', lang: 'hi' },
  { id: 'local:soft-female', label: 'Hindi · soft female', lang: 'hi' },
  { id: 'local:narrator-deep', label: 'English · deep narrator', lang: 'en' },
  { id: 'local:narrator-warm', label: 'English · warm male', lang: 'en' },
  { id: 'local:british-male', label: 'English · British male', lang: 'en' },
  { id: 'local:bright-female', label: 'English · clear female', lang: 'en' },
  { id: 'local:ml-deep', label: 'Malayalam · deep male', lang: 'ml' },
  { id: 'local:ml-warm', label: 'Malayalam · warm', lang: 'ml' },
  { id: 'local:ml-light', label: 'Malayalam · light', lang: 'ml' },
];

function status() {
  const ready = fs.existsSync(PY) && fs.existsSync(SCRIPT);
  return { ready, python: PY, voices: CATALOG, engines: { piper: 'Hindi + English', mms: 'Malayalam (facebook/mms-tts-mal)' } };
}

// Synthesize a batch in one Python process so models load once.
// items: [{ voice: 'local:deep-male', text, outFile }]
function synthesizeLocalBatch(items) {
  if (!fs.existsSync(PY)) throw new Error('local voice env missing. Run: python -m venv studio/local-voice/venv && pip install piper-tts transformers torch');
  const jobsFile = path.join(os.tmpdir(), `local-voice-${process.pid}-${Date.now()}.json`);
  const jobs = items.map(i => ({ voice: String(i.voice).slice(PREFIX.length), text: i.text, out: path.resolve(i.outFile) }));
  fs.writeFileSync(jobsFile, JSON.stringify(jobs), 'utf8');
  return new Promise((resolve, reject) => {
    const child = spawn(PY, [SCRIPT, '--jobs', jobsFile], { cwd: DIR, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', reject);
    child.on('exit', code => {
      fs.rmSync(jobsFile, { force: true });
      if (code !== 0) return reject(new Error(`local voice failed (${code}): ${err.slice(-800)}`));
      try { resolve(JSON.parse(out)); } catch (e) { reject(new Error('local voice bad output: ' + out.slice(0, 300))); }
    });
  });
}

async function synthesizeLocal({ text, voice, outFile }) {
  const [r] = await synthesizeLocalBatch([{ voice, text, outFile }]);
  return { file: outFile, bytes: fs.statSync(outFile).size, model: 'local', voice };
}

module.exports = { isLocal, status, synthesizeLocal, synthesizeLocalBatch, CATALOG };
