// Model team router.
// Gemini ONLY for everything except voice generation (Mozhi-TTS). No local AI.
// Keys stay backend-only. Nothing secret is returned to the browser.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const STUDIO = path.resolve(__dirname, '..');
const CONFIG_FILE = path.join(STUDIO, 'data', 'llm-config.json');

function loadEnv() {
  const e = {};
  try {
    for (const l of fs.readFileSync(path.join(STUDIO, '.env'), 'utf8').split(/\r?\n/)) {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) e[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch (x) { /* no .env */ }
  return e;
}

const DEFAULTS = {
  provider: 'gemini',        // Gemini only
  preferProvider: 'gemini',  // Gemini only
  // Anthropic (Haiku / Claude)
  anthropicBaseUrl: 'https://api.anthropic.com/v1',
  anthropicModel: 'claude-3-5-haiku-latest',
  anthropicVersion: '2023-06-01',
  // DeepSeek
  deepseekBaseUrl: 'https://api.deepseek.com/v1',
  deepseekModel: 'deepseek-chat',
  deepseekFastModel: 'deepseek-chat',
  // OpenAI
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  openaiFastModel: 'gpt-4o-mini',
  // Gemini (OpenAI-compatible endpoint)
  geminiBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  geminiModel: 'gemini-2.5-flash',
  // OpenRouter (one key, any model)
  openrouterBaseUrl: 'https://openrouter.ai/api/v1',
  openrouterModel: '',
  // extra OpenAI-compatible providers: [{ name, baseUrl, model, apiKey, apiKeyEnv }]
  extraProviders: [],
  // local small brain
  baseUrl: 'http://127.0.0.1:11434',
  model: 'qwen3:4b',
  fastModel: 'qwen2.5:0.5b',
  // GLM execution brain (OpenAI-compatible)
  glmBaseUrl: 'https://aicredits.in/v1',
  glmModel: 'z-ai/glm-5.3-flash',
  glmFastModel: 'z-ai/glm-4.7-flash',
  glmTemperature: 0.6,
  glmMaxTokens: 2200,
  // shared
  temperature: 0.65,
  maxTokens: 1600,
  think: false,
  fallbackToGemini: true,
  geminiForSearch: true,
  requestTimeoutMs: 180000,
};

function loadConfig() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch (e) { /* defaults */ }
  const envV = loadEnv();
  return {
    ...DEFAULTS,
    ...saved,
    // saved user choice > backend .env > built-in default. Keys never leave the server.
    glmBaseUrl: saved.glmBaseUrl || process.env.GLM_BASE_URL || envV.GLM_BASE_URL || DEFAULTS.glmBaseUrl,
    glmModel: saved.glmModel || process.env.GLM_MODEL || envV.GLM_MODEL || DEFAULTS.glmModel,
    // keys are backend-only: env wins over saved so a rotated key is never shadowed; never sent to the browser
    _env: envV,
  };
}
function saveConfig(patch) {
  const next = { ...loadConfig(), ...(patch || {}) };
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2));
  return next;
}

function withTimeout(ms) { return AbortSignal.timeout(Math.max(5000, ms || 180000)); }
function env() { return loadEnv(); }
function glmKey() { return process.env.GLM_API_KEY || env().GLM_API_KEY || ''; }

const BIG_TASKS = new Set(['analysis', 'strategy', 'character', 'script', 'video', 'seo', 'ideas', 'report', 'casting', 'quality', 'rewrite']);
const SMALL_TASKS = new Set(['classify', 'shorten', 'translate', 'quick', 'title', 'detect', 'summary', 'tag']);

// Gemini only. No local AI, no GLM/Anthropic/DeepSeek/OpenAI/OpenRouter fallback.
const PROVIDERS = ['gemini'];
function plan(task, prefer) {
  return ['gemini'];
}

async function listModels(baseUrl) {
  const url = (baseUrl || DEFAULTS.baseUrl).replace(/\/+$/, '');
  try {
    const res = await fetch(url + '/api/tags', { signal: withTimeout(6000) });
    if (!res.ok) return { ok: false, online: false, models: [], error: 'HTTP ' + res.status };
    const j = await res.json();
    const models = (j.models || []).map(m => ({ name: m.name, size: m.size || null, modifiedAt: m.modified_at || null })).sort((a, b) => (b.size || 0) - (a.size || 0));
    return { ok: true, online: true, models };
  } catch (e) {
    return { ok: false, online: false, models: [], error: String(e.message || e) };
  }
}

async function glmChat({ prompt, system, model, json, temperature, maxTokens }) {
  const cfg = loadConfig();
  const key = glmKey();
  if (!key) return { ok: false, provider: 'glm', error: 'GLM_API_KEY missing' };
  const base = (cfg.glmBaseUrl || DEFAULTS.glmBaseUrl).replace(/\/+$/, '');
  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: String(prompt || '') });
  const payload = {
    model: model || cfg.glmModel || DEFAULTS.glmModel,
    messages,
    temperature: temperature === undefined ? (cfg.glmTemperature ?? 0.6) : temperature,
    max_tokens: maxTokens || cfg.glmMaxTokens || 2200,
    ...(json ? { response_format: { type: 'json_object' } } : {}),
  };
  const started = Date.now();
  try {
    const res = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: withTimeout(cfg.requestTimeoutMs),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, provider: 'glm', model: payload.model, error: 'GLM ' + res.status + ': ' + text.slice(0, 400), ms: Date.now() - started };
    const j = JSON.parse(text);
    const out = ((j.choices || [])[0]?.message?.content || '').trim();
    return { ok: true, provider: 'glm', model: payload.model, text: out, ms: Date.now() - started, usage: j.usage || null };
  } catch (e) { return { ok: false, provider: 'glm', model: payload.model, error: String(e && e.message || e), ms: Date.now() - started }; }
}

async function geminiGenerate(opts) {
  try {
    const gemini = require('./gemini-text.cjs');
    const r = await gemini.generate(opts);
    return { ok: !!r.ok, provider: 'gemini', model: r.model || 'gemini', text: r.text || '', grounding: r.grounding || null, error: r.error || null };
  } catch (e) { return { ok: false, provider: 'gemini', error: String(e && e.message || e) }; }
}

async function generate({ prompt, system, task = 'write', json = false, model, temperature, maxTokens, prefer, search = false } = {}) {
  const cfg = loadConfig();
  const order = plan(task, prefer);
  let firstError = null;
  const pinned = prefer || cfg.preferProvider || 'gemini';
  for (const provider of order) {
    // Gemini is only used for web search when not explicitly preferred.
    if (provider === 'gemini' && search && !pinned) {
      const g = await geminiGenerate({ prompt, system, search });
      if (g.ok) return g; firstError = firstError || g.error; continue;
    }
    if (provider === 'gemini' && !pinned && cfg.fallbackToGemini === false) continue;
    // skip providers with no key unless they are keyless local or explicitly pinned
    if (provider === 'glm' && !glmKey() && !pinned) continue;
    const g = await dispatch(provider, { cfg, prompt, system, json, temperature, maxTokens, model, task });
    if (g.ok) return g; firstError = firstError || g.error;
  }
  return { ok: false, provider: order[0], error: firstError || 'all models unavailable' };
}


function apiKeyFor(name, cfg) {
  const env = cfg._env || env();
  const n = String(name || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  const pairs = {
    GLM: ['GLM_API_KEY'],
    ANTHROPIC: ['ANTHROPIC_API_KEY', 'CLAUDE_API_KEY'],
    DEEPSEEK: ['DEEPSEEK_API_KEY'],
    OPENAI: ['OPENAI_API_KEY'],
    GEMINI: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    OPENROUTER: ['OPENROUTER_API_KEY'],
  };
  const names = pairs[n] || [n + '_API_KEY', n + '_KEY'];
  for (const k of names) {
    if (process.env[k]) return process.env[k];
    if (env[k]) return env[k];
    if (cfg[k]) return cfg[k];
  }
  // custom providers keep their key inside the extraProviders entry
  const extra = (cfg.extraProviders || []).find(p => String(p.name || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_') === n);
  if (extra) { if (extra.apiKey) return extra.apiKey; if (extra.apiKeyEnv && (process.env[extra.apiKeyEnv] || env[extra.apiKeyEnv])) return process.env[extra.apiKeyEnv] || env[extra.apiKeyEnv]; }
  return '';
}

async function openaiChat({ baseUrl, key, model, prompt, system, json, temperature, maxTokens, extraHeaders = {}, tag = 'openai-compatible', timeoutMs }) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: String(prompt || '') });
  const payload = { model, messages, temperature: temperature === undefined ? 0.6 : temperature, max_tokens: maxTokens || 1600, ...(json ? { response_format: { type: 'json_object' } } : {}) };
  const started = Date.now();
  try {
    const res = await fetch(base + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}), ...extraHeaders }, body: JSON.stringify(payload), signal: withTimeout(timeoutMs) });
    const text = await res.text();
    if (!res.ok) return { ok: false, provider: tag, model, error: tag + ' ' + res.status + ': ' + text.slice(0, 400), ms: Date.now() - started };
    const j = JSON.parse(text);
    const out = ((j.choices || [])[0]?.message?.content || '').trim();
    return { ok: true, provider: tag, model, text: out, ms: Date.now() - started, usage: j.usage || null };
  } catch (e) { return { ok: false, provider: tag, model, error: String(e && e.message || e), ms: Date.now() - started }; }
}

async function anthropicChat({ prompt, system, model, json, temperature, maxTokens, baseUrl, key, version }) {
  const base = String(baseUrl || DEFAULTS.anthropicBaseUrl).replace(/\/+$/, '');
  const payload = { model, max_tokens: maxTokens || 1600, temperature: temperature === undefined ? 0.6 : temperature, messages: [{ role: 'user', content: String(prompt || '') + (json ? '\nReply with strict JSON only.' : '') }], ...(system ? { system } : {}) };
  const started = Date.now();
  try {
    const res = await fetch(base + '/messages', { method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': version || DEFAULTS.anthropicVersion, 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: withTimeout(180000) });
    const text = await res.text();
    if (!res.ok) return { ok: false, provider: 'anthropic', model, error: 'Anthropic ' + res.status + ': ' + text.slice(0, 400), ms: Date.now() - started };
    const j = JSON.parse(text);
    const out = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
    return { ok: true, provider: 'anthropic', model, text: out, ms: Date.now() - started, usage: j.usage || null };
  } catch (e) { return { ok: false, provider: 'anthropic', model, error: String(e && e.message || e), ms: Date.now() - started }; }
}

async function dispatch(provider, ctx) {
  const { cfg, prompt, system, json, temperature, maxTokens } = ctx;
  const model = ctx.model;
  const timeoutMs = cfg.requestTimeoutMs;
  switch (provider) {
    case 'glm':
      return glmChat({ prompt, system, json, model: model || cfg.glmModel, temperature, maxTokens });
    case 'anthropic': {
      const key = apiKeyFor('anthropic', cfg); if (!key) return { ok: false, provider: 'anthropic', error: 'ANTHROPIC_API_KEY missing' };
      return anthropicChat({ prompt, system, json, model: model || cfg.anthropicModel, temperature, maxTokens, baseUrl: cfg.anthropicBaseUrl, key, version: cfg.anthropicVersion });
    }
    case 'deepseek': {
      const key = apiKeyFor('deepseek', cfg); if (!key) return { ok: false, provider: 'deepseek', error: 'DEEPSEEK_API_KEY missing' };
      return openaiChat({ baseUrl: cfg.deepseekBaseUrl, key, model: model || cfg.deepseekModel, prompt, system, json, temperature, maxTokens, tag: 'deepseek', timeoutMs });
    }
    case 'openai': {
      const key = apiKeyFor('openai', cfg); if (!key) return { ok: false, provider: 'openai', error: 'OPENAI_API_KEY missing' };
      return openaiChat({ baseUrl: cfg.openaiBaseUrl, key, model: model || cfg.openaiModel, prompt, system, json, temperature, maxTokens, tag: 'openai', timeoutMs });
    }
    case 'gemini': {
      const key = apiKeyFor('gemini', cfg);
      // native path first, OpenAI-compatible endpoint as backup
      const native = await geminiGenerate({ prompt, system });
      if (native.ok) return native;
      if (key) { const g = await openaiChat({ baseUrl: cfg.geminiBaseUrl || DEFAULTS.geminiBaseUrl, key, model: model || cfg.geminiModel || 'gemini-2.5-flash', prompt, system, json, temperature, maxTokens, tag: 'gemini', timeoutMs }); if (g.ok) return g; }
      return native;
    }
    case 'openrouter': {
      const key = apiKeyFor('openrouter', cfg); if (!key) return { ok: false, provider: 'openrouter', error: 'OPENROUTER_API_KEY missing' };
      return openaiChat({ baseUrl: cfg.openrouterBaseUrl, key, model: model || cfg.openrouterModel, prompt, system, json, temperature, maxTokens, tag: 'openrouter', timeoutMs, extraHeaders: { 'HTTP-Referer': 'http://localhost:8766', 'X-Title': 'Mythora Studio' } });
    }
    default: {
      const extra = (cfg.extraProviders || []).find(p => p.name === provider);
      if (!extra) return { ok: false, provider, error: 'unknown provider: ' + provider };
      const key = extra.apiKey || apiKeyFor(provider, cfg);
      return openaiChat({ baseUrl: extra.baseUrl, key, model: model || extra.model, prompt, system, json, temperature, maxTokens, tag: provider, timeoutMs });
    }
  }
}

async function listModelsFor({ provider, baseUrl, key } = {}) {
  const cfg = loadConfig();
  const p = provider || cfg.provider || 'gemini';
  const k = key || apiKeyFor(p, cfg);
  try {
    if (p === 'anthropic') {
      const base = String(baseUrl || cfg.anthropicBaseUrl || DEFAULTS.anthropicBaseUrl).replace(/\/+$/, '');
      const res = await fetch(base + '/models', { headers: { 'x-api-key': k, 'anthropic-version': cfg.anthropicVersion || DEFAULTS.anthropicVersion }, signal: withTimeout(8000) });
      if (!res.ok) return { ok: false, online: false, models: [], error: 'HTTP ' + res.status };
      const j = await res.json();
      return { ok: true, online: true, models: (j.data || []).map(m => ({ id: m.id, name: m.display_name || m.id })) };
    }
    // OpenAI-compatible /models
    const bases = { glm: cfg.glmBaseUrl || DEFAULTS.glmBaseUrl, deepseek: cfg.deepseekBaseUrl || DEFAULTS.deepseekBaseUrl, openai: cfg.openaiBaseUrl || DEFAULTS.openaiBaseUrl, openrouter: cfg.openrouterBaseUrl || DEFAULTS.openrouterBaseUrl, gemini: cfg.geminiBaseUrl || DEFAULTS.geminiBaseUrl };
    let base = baseUrl || bases[p];
    if (!base) { const extra = (cfg.extraProviders || []).find(x => x.name === p); base = extra && extra.baseUrl; }
    base = String(base || '').replace(/\/+$/, '');
    if (!base) return { ok: false, online: false, models: [], error: 'no base URL for provider ' + p };
    const res = await fetch(base + '/models', { headers: k ? { Authorization: 'Bearer ' + k } : {}, signal: withTimeout(8000) });
    if (!res.ok) return { ok: false, online: false, models: [], error: 'HTTP ' + res.status };
    const j = await res.json();
    const list = j.data || j.models || [];
    return { ok: true, online: true, models: list.map(m => ({ id: m.id || m.name, name: m.id || m.name })) };
  } catch (e) { return { ok: false, online: false, models: [], error: String(e.message || e) }; }
}

function keyStatus() {
  const cfg = loadConfig();
  return { gemini: !!apiKeyFor('gemini', cfg) };
}

function parseJSON(text) {
  if (!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(s); } catch (e) { /* try to find object/array */ }
  const m = s.match(/[\[{][\s\S]*[\]}]/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) { /* repair */ } }
  // Repair truncated JSON: close an unfinished string and any open brackets.
  const start = s.search(/[\[{]/);
  if (start >= 0) {
    const candidate = s.slice(start);
    const repaired = closeJSON(candidate);
    try { return JSON.parse(repaired); } catch (e) { /* */ }
  }
  return null;
}

function closeJSON(s) {
  let inStr = false, esc = false; const stack = [];
  for (const ch of s) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{' || ch === '[') stack.push(ch);
    else if (ch === '}' || ch === ']') stack.pop();
  }
  let out = s.replace(/,\s*$/, '');
  if (inStr) out += '"';
  for (let i = stack.length - 1; i >= 0; i--) out += stack[i] === '{' ? '}' : ']';
  return out;
}

async function json(opts) {
  const r = await generate({ ...opts, json: true, task: opts.task || 'write' });
  if (!r.ok) return { ...r, data: null };
  const data = parseJSON(r.text);
  if (data) return { ...r, data };
  // A truncated / malformed answer: retry once (local brain, or same provider when pinned), then give up honestly.
  const cfg0 = loadConfig(); const pinned0 = opts.prefer || cfg0.preferProvider || null;
  const r2 = await generate({ ...opts, json: true, task: opts.task || 'write', prefer: pinned0 || 'gemini', maxTokens: Math.max(1400, opts.maxTokens || 0) });
  const data2 = r2.ok ? parseJSON(r2.text) : null;
  if (data2) return { ...r2, data: data2, retriedAfter: r.provider, firstError: 'invalid JSON' };
  return { ...r, ok: false, data: null, error: 'Model returned invalid JSON' };
}

async function glmOnline() {
  if (!glmKey()) return { configured: false, online: false, error: 'GLM_API_KEY missing' };
  try {
    const cfg = loadConfig();
    const res = await fetch((cfg.glmBaseUrl || DEFAULTS.glmBaseUrl).replace(/\/+$/, '') + '/models', { headers: { Authorization: 'Bearer ' + glmKey() }, signal: withTimeout(8000) });
    return { configured: true, online: res.ok, status: res.status, error: res.ok ? null : 'HTTP ' + res.status };
  } catch (e) { return { configured: true, online: false, error: String(e.message || e) }; }
}

async function status() {
  const cfg = loadConfig();
  let gemini = { ready: false, model: null, error: null };
  try {
    const gt = require('./gemini-text.cjs');
    const c = gt.config();
    gemini = { ready: !!c.key, model: c.model, error: null };
  } catch (e) { gemini = { ready: false, model: null, error: String(e.message || e) }; }
  return {
    provider: 'gemini', preferProvider: 'gemini', mode: 'gemini-only',
    keyStatus: keyStatus(),
    providers: [{ name: 'gemini', model: cfg.geminiModel, keyConfigured: keyStatus().gemini }],
    temperature: cfg.temperature, think: cfg.think,
    online: gemini.ready, models: [], modelsError: gemini.error || null,
    gemini,
    team: [{ role: 'Everything except voice', provider: 'Gemini', model: gemini.model, ready: gemini.ready }],
    voiceGeneration: 'Mozhi-TTS (Arjun/Nila); not Gemini voice; not local AI',
    note: 'Gemini only for everything except voice generation. No local AI, no Ollama/Qwen, no GLM/Anthropic/DeepSeek/OpenAI/OpenRouter. Keys stay backend-only.',
  };
}

module.exports = { CONFIG_FILE, DEFAULTS, loadConfig, saveConfig, listModels, listModelsFor, generate, json, parseJSON, status, keyStatus, apiKeyFor, plan, PROVIDERS };
