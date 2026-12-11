// Automation runner: research -> strategy -> story -> render -> SEO -> upload. No questions. No public by default. No fake stats.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const STUDIO = path.resolve(__dirname, '../..');
const AUTOMATION = path.join(STUDIO, 'automation.json');
const STATE = path.join(STUDIO, 'data', 'automation-state.json');
const OUTPUT = path.join(STUDIO, 'output');

function loadConfig() { try { return JSON.parse(fs.readFileSync(AUTOMATION, 'utf8')); } catch (e) { return { enabled: false }; } }
function saveConfig(c) { fs.writeFileSync(AUTOMATION, JSON.stringify(c, null, 2)); return c; }
function loadState() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { return { runCount: 0, topicsUsed: [], uploads: [] }; } }
function saveState(s) { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(s, null, 2)); return s; }

function detectLanguage(text, fallback = 'en') {
  const s = String(text || ''); if (!s.trim()) return fallback;
  let hi = 0, ml = 0, en = 0; for (const ch of s) { const c = ch.codePointAt(0); if (c >= 0x0900 && c <= 0x097F) hi++; else if (c >= 0x0D00 && c <= 0x0D7F) ml++; else if (/[A-Za-z]/.test(ch)) en++; }
  if (hi && hi >= ml && hi >= en * 0.5) return 'hi'; if (ml && ml >= hi && ml >= en * 0.5) return 'ml'; return 'en';
}

function pickLanguage(cfg, research, state) {
  const wanted = cfg.language || 'auto';
  if (wanted !== 'auto') return wanted;
  const m = research && research.metrics || {};
  const langs = (cfg.languages || ['hi', 'en', 'ml']).filter(l => ['hi', 'en', 'ml'].includes(l));
  const hay = [m.description, m.title, ...(m.topVideos || []).map(v => v.title)].join(' ');
  const detected = detectLanguage(hay, cfg.fallbackLanguage || 'en');
  const order = [detected, ...langs.filter(l => l !== detected)];
  const run = (state && state.runCount) || 0;
  return order[run % Math.max(1, order.length)] || (cfg.fallbackLanguage || 'en');
}

function pickTopic(cfg, research, stories, state) {
  if (cfg.topic) return cfg.topic;
  // Keep the automated channel on its own niche. Do not copy a random top-video
  // title from the channel (a lyrics upload is not a puppet-god episode).
  const pool = [];
  if (cfg.topicPool && cfg.topicPool.length) pool.push(...cfg.topicPool);
  pool.push(...(stories || []).map(s => (s.title && (s.title.en || s.title.hi || s.title.ml)) || s.id));
  const fresh = pool.filter(t => t && !(state.topicsUsed || []).includes(t));
  const chosen = (fresh.length ? fresh : pool)[(state.runCount || 0) % (fresh.length ? fresh.length : (pool.length || 1))] || 'Krishna and the Butter';
  return chosen;
}
function pickStory(cfg, topic, lang, stories, state) {
  if (cfg.storyId) return stories.find(s => s.id === cfg.storyId) || null;
  if (cfg.customScript) return null;
  const format = cfg.mode === 'shorts' || cfg.format === 'shorts' ? 'shorts' : 'video';
  const list = (stories || []).filter(s => !format || s.format === format || s.format === undefined);
  if (!list.length) return null;
  const topicMatch = list.find(s => [s.id, s.title && s.title[lang], s.title && s.title.en, ...(s.scenes || []).map(x => x.text && x.text[lang])].join(' ').toLowerCase().includes(String(topic).toLowerCase().slice(0, 12)));
  return topicMatch || list[state.runCount % list.length];
}

module.exports = { AUTOMATION, STATE, loadConfig, saveConfig, loadState, saveState, detectLanguage, pickLanguage, pickTopic, pickStory, OUTPUT };
