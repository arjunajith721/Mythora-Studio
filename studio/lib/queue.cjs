// Production queue. Every item is a video moving from idea -> script -> render -> ready -> uploaded.
// Local file only. Nothing uploads unless the item or automation explicitly does so.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const FILE = path.resolve(__dirname, '../data/queue.json');
const ARCHIVE = path.resolve(__dirname, '../data/queue-archive.json');
const STATUSES = ['idea', 'scripted', 'rendering', 'ready', 'uploading', 'uploaded', 'failed'];

function load() { try { const a = JSON.parse(fs.readFileSync(FILE, 'utf8')); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function save(a) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(a, null, 2)); return a; }
function list() { return load(); }
function get(id) { return load().find(x => x.id === id) || null; }

function add(item) {
  const a = load();
  const now = new Date().toISOString();
  const entry = {
    id: 'q-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex'),
    createdAt: now,
    updatedAt: now,
    status: 'idea',
    priority: 50,
    format: 'shorts',
    language: 'en',
    title: '',
    topic: '',
    hook: '',
    why: '',
    script: '',
    storyId: null,
    voices: {},
    composition: {},
    seo: null,
    file: null,
    videoId: null,
    videoUrl: null,
    error: null,
    source: 'manual',
    ...item,
  };
  entry.status = STATUSES.includes(entry.status) ? entry.status : 'idea';
  a.push(entry);
  save(a);
  return entry;
}

function update(id, patch) {
  const a = load();
  const i = a.findIndex(x => x.id === id);
  if (i < 0) return null;
  a[i] = { ...a[i], ...patch, id, updatedAt: new Date().toISOString() };
  if (!STATUSES.includes(a[i].status)) a[i].status = 'idea';
  save(a);
  return a[i];
}
function remove(id) { const a = load(); const gone = a.filter(x => x.id === id); archive(gone); save(a.filter(x => x.id !== id)); return true; }
function archive(items) {
  if (!items || !items.length) return;
  let a = [];
  try { a = JSON.parse(fs.readFileSync(ARCHIVE, 'utf8')); if (!Array.isArray(a)) a = []; } catch (e) { a = []; }
  const at = new Date().toISOString();
  a.push(...items.map(x => ({ ...x, archivedAt: at })));
  fs.mkdirSync(path.dirname(ARCHIVE), { recursive: true });
  fs.writeFileSync(ARCHIVE, JSON.stringify(a, null, 2));
}
// History is append-only: anything leaving the live queue is archived first,
// so a bad client or a mis-click can never silently erase production history.
function clear(status) {
  const a = load();
  const removed = status ? a.filter(x => x.status === status) : a;
  archive(removed);
  save(status ? a.filter(x => x.status !== status) : []);
  return { removed: removed.length };
}
function listArchive() { try { const a = JSON.parse(fs.readFileSync(ARCHIVE, 'utf8')); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function counts() {
  const a = load(); const c = {}; STATUSES.forEach(s => c[s] = 0); a.forEach(x => { c[x.status] = (c[x.status] || 0) + 1; });
  c.total = a.length;
  return c;
}
function next(meta = {}) {
  const a = load().filter(x => x.status === 'idea' || x.status === 'scripted');
  a.sort((x, y) => (y.priority || 0) - (x.priority || 0) || String(x.createdAt).localeCompare(String(y.createdAt)));
  return a[0] || null;
}
function addFromIdea(idea, extra = {}) {
  return add({
    status: 'idea',
    format: idea.format || 'shorts',
    language: idea.language || 'en',
    title: idea.topic || idea.title || '',
    topic: idea.topic || idea.title || '',
    hook: idea.hook || '',
    why: idea.why || '',
    script: idea.script || '',
    storyId: idea.storyId || null,
    keywords: idea.keywords || [],
    source: idea.source || 'idea-engine',
    ideaId: idea.id || null,
    ...extra,
  });
}
module.exports = { FILE, ARCHIVE, STATUSES, load, save, list, get, add, addFromIdea, update, remove, clear, counts, next, listArchive };
