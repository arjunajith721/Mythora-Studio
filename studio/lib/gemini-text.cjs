// Gemini language + web research (text). Voice stays separate (Gemini TTS).
// Official Gemini API generateContent. Key backend-only.
// Supports Google Search grounding and inline image references.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function loadEnv() {
  const e = {};
  try {
    for (const l of fs.readFileSync(path.resolve(__dirname, '..', '.env'), 'utf8').split(/\r?\n/)) {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) e[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch (x) { /* no .env */ }
  return e;
}

function config() {
  const env = loadEnv();
  const key = process.env.GEMINI_API_KEY || env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY missing');
  return {
    key,
    model: process.env.GEMINI_TEXT_MODEL || env.GEMINI_TEXT_MODEL || 'gemini-2.5-flash',
    fallbackModels: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite'],
  };
}

function groundingFrom(j) {
  const meta = (((j.candidates || [])[0] || {}).groundingMetadata) || null;
  if (!meta) return null;
  const chunks = meta.groundingChunks || [];
  const sources = chunks.map(c => {
    const w = c.web || c.retrievedContext || {};
    return { title: w.title || null, uri: w.uri || w.url || null };
  }).filter(s => s.uri || s.title);
  return {
    queries: meta.webSearchQueries || [],
    sources: dedupe(sources),
  };
}
function dedupe(arr) { const seen = new Set(); return arr.filter(x => { const k = x.uri || x.title; if (!k || seen.has(k)) return false; seen.add(k); return true; }); }

async function generate({ prompt, system, retries = 1, search = false, image = null, model, json = false } = {}) {
  const c = config();
  const parts = [{ text: String(prompt || '') }];
  if (image && image.data) parts.push({ inlineData: { mimeType: image.mimeType || 'image/png', data: image.data } });
  const body = {
    contents: [{ role: 'user', parts }],
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
    ...(search ? { tools: [{ google_search: {} }] } : {}),
  };
  const models = uniq([model, c.model, ...(c.fallbackModels || [])].filter(Boolean));
  let last;
  for (const m of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
    for (let i = 0; i <= retries; i++) {
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'x-goog-api-key': c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
        const raw = await res.text();
        if (!res.ok) {
          last = new Error('Gemini ' + res.status + ': ' + raw.slice(0, 300));
          const retryable = res.status === 429 || res.status === 500 || res.status === 503;
          if (!retryable) break; // try next model immediately on 400/404
          continue;
        }
        const j = JSON.parse(raw);
        const text = ((j.candidates || [])[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
        return { ok: true, text, model: m, grounding: groundingFrom(j) };
      } catch (e) { last = e; }
    }
  }
  return { ok: false, error: String(last && last.message || last) };
}

function fileToInline(file) {
  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return { mimeType: mime, data: buf.toString('base64') };
}

module.exports = { generate, config, fileToInline };
