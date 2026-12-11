// Content learning loop. Stores actual retrieved performance. No fake data. Recommendations for approval.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const FILE = path.resolve(__dirname, '../data/youtube-performance.json');

function load() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return []; } }
function save(a) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(a, null, 2)); }

function record(perf) { const list = load(); const entry = { recordedAt: new Date().toISOString(), ...perf }; list.push(entry); save(list); return entry; }
function compare({ projectId, series } = {}) { const list = load().filter(p => !projectId || p.projectId === projectId); return { count: list.length, entries: list.slice(-20), note: 'Only recorded actual metrics.' }; }
function learn() {
  const list = load(); const withViews = list.filter(p => typeof p.views === 'number');
  const top = [...withViews].sort((a, b) => b.views - a.views).slice(0, 5);
  return { topByViews: top, recommendations: top.length ? [{ text: 'Study topics/formats of top recorded videos.', evidence: top.map(t => t.title).filter(Boolean) }] : [], note: 'Recommendations only; no automatic changes to scripts/characters/brand.' };
}
module.exports = { FILE, record, compare, learn };
