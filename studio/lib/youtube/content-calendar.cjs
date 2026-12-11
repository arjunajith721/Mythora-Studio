// Content calendar. Local file. Never publishes automatically.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const FILE = path.resolve(__dirname, '../data/content-calendar.json');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return []; } };
const save = a => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(a, null, 2)); };

function list() { return load(); }
function add(item) { const a = load(); const e = { id: crypto.randomBytes(8).toString('hex'), productionStatus: 'planned', seoStatus: 'not-started', publishingStatus: 'not-published', ...item }; a.push(e); save(a); return e; }
function update(id, patch) { const a = load(); const i = a.findIndex(x => x.id === id); if (i < 0) return null; a[i] = { ...a[i], ...patch, id }; save(a); return a[i]; }
function remove(id) { const a = load(); save(a.filter(x => x.id !== id)); return true; }
module.exports = { FILE, list, add, update, remove };
