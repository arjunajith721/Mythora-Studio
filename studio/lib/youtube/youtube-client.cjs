// Authenticated YouTube Data API v3 client. Official REST. Backend Bearer token only. No tokens in URLs/logs.
'use strict';
const auth = require('./youtube-auth.cjs');

const API = 'https://www.googleapis.com/youtube/v3';

async function request({ method = 'GET', url, body, headers = {}, query } = {}) {
  const token = await auth.getValidAccessToken();
  if (!token) return { ok: false, error: 'YouTube account not connected.' };
  let full = url;
  if (query) { const qs = new URLSearchParams(query).toString(); full += (full.includes('?') ? '&' : '?') + qs; }
  try {
    const res = await fetch(full, { method, headers: { Authorization: 'Bearer ' + token, ...headers }, body });
    const text = await res.text(); let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) { /* non-json */ }
    if (!res.ok) return { ok: false, status: res.status, error: (json && json.error && json.error.message) || ('YouTube API error ' + res.status) };
    return { ok: true, status: res.status, data: json, headers: { location: res.headers.get('location') } };
  } catch (e) { return { ok: false, error: 'network error' }; }
}

async function getMyChannel() { return request({ url: `${API}/channels`, query: { part: 'snippet,statistics', mine: 'true' } }); }
module.exports = { request, getMyChannel, API };
