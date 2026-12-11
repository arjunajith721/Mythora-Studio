// Local file-backed project/episode store. No external service. No secrets here.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const STUDIO = path.resolve(__dirname, '..');
const FILE = path.join(STUDIO, 'data', 'projects.json');
const id = () => crypto.randomBytes(8).toString('hex');
const now = () => new Date().toISOString();

function defaultProject(name) {
  return {
    id: id(), name: String(name || 'Mythora Project'), createdAt: now(), updatedAt: now(),
    youtube: { channelId: null, channelName: null, defaultVisibility: 'private', defaultTags: [], defaultLanguage: 'hi', defaultPlaylist: null, descriptionTemplate: '' },
    format: 'shorts', language: 'hi',
    episodes: [],
  };
}
function defaultEpisode(name) {
  return {
    id: id(), name: String(name || 'Episode 1'), createdAt: now(), updatedAt: now(),
    format: 'shorts', language: 'hi', status: 'draft',
    title: '', description: '', tags: [], category: '', visibility: 'private', madeForKids: false, scheduledPublishAt: null, playlist: null,
    scenes: [], voices: {}, composition: {}, output: null, thumbnail: null, uploads: [],
  };
}

function load() {
  try { const d = JSON.parse(fs.readFileSync(FILE, 'utf8')); return Array.isArray(d) ? d : []; }
  catch (e) { return []; }
}
function save(list) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(list, null, 2), 'utf8'); return list; }

function listProjects() { return load(); }
function getProject(pid) { return load().find(p => p.id === pid) || null; }
function createProject(name) { const list = load(); const p = defaultProject(name); list.unshift(p); save(list); return p; }
function updateProject(pid, patch) { const list = load(); const i = list.findIndex(p => p.id === pid); if (i < 0) return null; list[i] = { ...list[i], ...sanitizePatch(patch), id: list[i].id, updatedAt: now() }; save(list); return list[i]; }
function deleteProject(pid) { const list = load(); const next = list.filter(p => p.id !== pid); save(next); return next.length !== list.length; }

function sanitizePatch(p) { const o = { ...p }; delete o.id; delete o.episodes; delete o.createdAt; return o; }

function addEpisode(pid, name) { const list = load(); const i = list.findIndex(p => p.id === pid); if (i < 0) return null; const ep = defaultEpisode(name || `Episode ${list[i].episodes.length + 1}`); list[i].episodes.push(ep); list[i].updatedAt = now(); save(list); return ep; }
function updateEpisode(pid, eid, patch) { const list = load(); const i = list.findIndex(p => p.id === pid); if (i < 0) return null; const j = list[i].episodes.findIndex(e => e.id === eid); if (j < 0) return null; list[i].episodes[j] = { ...list[i].episodes[j], ...sanitizeEpisode(patch), id: list[i].episodes[j].id, updatedAt: now() }; list[i].updatedAt = now(); save(list); return list[i].episodes[j]; }
function deleteEpisode(pid, eid) { const list = load(); const i = list.findIndex(p => p.id === pid); if (i < 0) return null; list[i].episodes = list[i].episodes.filter(e => e.id !== eid); list[i].updatedAt = now(); save(list); return true; }
function sanitizeEpisode(e) { const o = { ...e }; delete o.id; delete o.uploads; delete o.createdAt; if (o.visibility && !['private', 'unlisted', 'public'].includes(o.visibility)) o.visibility = 'private'; return o; }

module.exports = { FILE, listProjects, getProject, createProject, updateProject, deleteProject, addEpisode, updateEpisode, deleteEpisode };
