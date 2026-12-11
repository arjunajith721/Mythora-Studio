// Reference images (uploaded from the studio or OpenCode) + optional Gemini vision description.
// Files stay local. Nothing is sent anywhere unless the user asks for an AI description.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { generate, fileToInline } = require('./gemini-text.cjs');

const DIR = path.resolve(__dirname, '../data/references');
const META = path.join(DIR, 'index.json');
const MAX = 12 * 1024 * 1024;

function ensure() { fs.mkdirSync(DIR, { recursive: true }); }
function loadMeta() { try { return JSON.parse(fs.readFileSync(META, 'utf8')); } catch (e) { return []; } }
function saveMeta(a) { ensure(); fs.writeFileSync(META, JSON.stringify(a, null, 2)); return a; }

function list() {
  const meta = loadMeta();
  return meta.filter(m => fs.existsSync(path.join(DIR, m.file))).map(m => ({ ...m, url: '/reference/' + m.file }));
}

function saveBase64({ dataUrl, name, tags = [], note = '' }) {
  ensure();
  if (!dataUrl || typeof dataUrl !== 'string') return { ok: false, error: 'missing image data' };
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
  if (!m) return { ok: false, error: 'use a PNG, JPEG or WebP image' };
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) return { ok: false, error: 'empty image' };
  if (buf.length > MAX) return { ok: false, error: 'image larger than 12 MB' };
  const ext = m[1].includes('png') ? '.png' : m[1].includes('webp') ? '.webp' : '.jpg';
  const id = 'ref-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex');
  const file = id + ext;
  fs.writeFileSync(path.join(DIR, file), buf);
  const entry = { id, file, name: String(name || file).slice(0, 120), tags: (tags || []).map(String).slice(0, 12), note: String(note || '').slice(0, 500), size: buf.length, createdAt: new Date().toISOString(), description: null };
  const meta = loadMeta(); meta.push(entry); saveMeta(meta);
  return { ok: true, reference: { ...entry, url: '/reference/' + file } };
}

function remove(id) {
  const meta = loadMeta();
  const e = meta.find(x => x.id === id); if (!e) return { ok: false, error: 'not found' };
  try { fs.unlinkSync(path.join(DIR, e.file)); } catch (err) { /* */ }
  saveMeta(meta.filter(x => x.id !== id));
  return { ok: true };
}

function fileOf(id) {
  const e = loadMeta().find(x => x.id === id);
  if (!e) return null;
  const f = path.join(DIR, e.file);
  return fs.existsSync(f) ? { entry: e, file: f } : null;
}

async function describe(id, language = 'en') {
  const found = fileOf(id);
  if (!found) return { ok: false, error: 'reference not found' };
  const image = fileToInline(found.file);
  const lang = { hi: 'Hindi', en: 'English', ml: 'Malayalam' }[language] || 'English';
  const r = await generate({
    system: 'You describe visual references for character design. Be concrete about colours, clothing, silhouette, props and mood. No invented facts.',
    prompt: `Describe this reference image for building a 2D puppet character. Include: overall look, skin/face tones, hair, clothing and colours (hex if possible), jewelry/props, silhouette, mood. Write in ${lang}. Keep under 180 words.`,
    image,
  }).catch(e => ({ ok: false, error: String(e.message || e) }));
  if (!r.ok) return { ok: false, error: r.error };
  const meta = loadMeta(); const e = meta.find(x => x.id === id);
  if (e) { e.description = r.text; saveMeta(meta); }
  return { ok: true, description: r.text, model: r.model };
}

module.exports = { DIR, list, saveBase64, remove, fileOf, describe };
