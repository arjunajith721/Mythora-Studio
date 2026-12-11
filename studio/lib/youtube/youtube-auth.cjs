// Secure OAuth 2.0 for installed/Desktop app (Google). Backend-only secrets. No frontend exposure. No token/secret in URLs or logs.
// Implemented against official Google OAuth 2.0 for Desktop Apps + YouTube Data API docs.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const STUDIO = path.resolve(__dirname, '../..');
const TOKEN_FILE = path.join(STUDIO, 'data', 'youtube-tokens.json');     // backend-only
const PENDING_FILE = path.join(STUDIO, 'data', 'youtube-oauth-pending.json'); // backend-only
const CONFIG_FILE = path.join(STUDIO, 'data', 'youtube-config.json');   // user-provided client secret (backend only)
const PORT = +(process.env.STUDIO_PORT || 8766);
const REDIRECT_URI = process.env.YOUTUBE_REDIRECT_URI || `http://localhost:${PORT}/oauth2/callback`;
// Official scopes: upload + read channel info. No broader access requested.
const YOUTUBE_SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'];

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; } }
function writeJson(file, obj) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj, null, 2)); safeChmod(file); }
function safeChmod(file) { try { fs.chmodSync(file, 0o600); } catch (e) { /* best-effort on Windows */ } }

function getClientConfig() {
  const raw = readJson(CONFIG_FILE); if (!raw) return null;
  const root = raw.installed || raw.web || raw;
  return { client_id: root.client_id, client_secret: root.client_secret, auth_uri: root.auth_uri || 'https://accounts.google.com/o/oauth2/auth', token_uri: root.token_uri || 'https://oauth2.googleapis.com/token', redirect_uris: root.redirect_uris || [] };
}
function hasClientConfig() { const c = getClientConfig(); return !!(c && c.client_id); }
function getClientConfigSanitized() { const c = getClientConfig(); if (!c) return null; return { client_id_present: !!c.client_id, client_secret_present: !!c.client_secret, auth_uri: c.auth_uri, token_uri: c.token_uri, redirect_uris: c.redirect_uris }; }

// Sanitized status safe for browser. Never returns tokens/secrets.
function getConnectionStatus() {
  const t = readJson(TOKEN_FILE);
  if (!t) return { connected: false, channelName: null, channelId: null, thumbnailUrl: null, error: null };
  return { connected: !!t.connected, channelName: t.channelName || null, channelId: t.channelId || null, thumbnailUrl: t.thumbnailUrl || null, error: t.error || null };
}

function startAuth() {
  const c = getClientConfig();
  if (!c || !c.client_id) return { ok: false, error: 'Missing YouTube client config in studio/data/youtube-config.json (backend only).' };
  // PKCE S256 + CSRF state. verifier stays backend-only. No secret in URL.
  const state = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  writeJson(PENDING_FILE, { state, codeVerifier, createdAt: Date.now() });
  const params = new URLSearchParams({ client_id: c.client_id, redirect_uri: REDIRECT_URI, response_type: 'code', scope: YOUTUBE_SCOPES.join(' '), state, code_challenge: codeChallenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent' });
  // Official OAuth uses client_id in the authorization URL; client_secret is NEVER included.
  return { ok: true, url: `${c.auth_uri}?${params.toString()}`, redirectUri: REDIRECT_URI, scopes: YOUTUBE_SCOPES, note: 'If Google returns redirect_uri_mismatch, add ' + REDIRECT_URI + ' to authorized redirect URIs in Google Cloud.' };
}

async function completeAuth(code, state) {
  const pending = readJson(PENDING_FILE);
  if (!pending || !pending.codeVerifier || pending.state !== state) return { ok: false, error: 'invalid or expired OAuth state' };
  const c = getClientConfig(); if (!c || !c.client_id) return { ok: false, error: 'missing client config' };
  const form = new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret || '', code, code_verifier: pending.codeVerifier, grant_type: 'authorization_code', redirect_uri: REDIRECT_URI });
  let res, json;
  try { res = await fetch(c.token_uri, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form }); json = await res.json(); }
  catch (e) { return { ok: false, error: 'token exchange failed' }; }
  if (!res.ok || !json.access_token) return { ok: false, error: 'token exchange failed', status: res.status }; // don't leak provider body
  const tokens = { connected: true, accessToken: json.access_token, refreshToken: json.refresh_token || null, expiresAt: Date.now() + ((json.expires_in || 3600) * 1000) - 60000, scope: json.scope || YOUTUBE_SCOPES.join(' '), tokenType: json.token_type || 'Bearer', channelName: null, channelId: null, thumbnailUrl: null, error: null };
  writeJson(TOKEN_FILE, tokens);
  try { fs.rmSync(PENDING_FILE, { force: true }); } catch (e) { /* ignore */ }
  await fetchChannelIntoTokens().catch(() => {});
  return { ok: true };
}

async function refreshAccessToken() {
  const t = readJson(TOKEN_FILE); if (!t || !t.refreshToken) return null;
  const c = getClientConfig(); if (!c || !c.client_id) return null;
  const form = new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret || '', refresh_token: t.refreshToken, grant_type: 'refresh_token' });
  try {
    const res = await fetch(c.token_uri, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form });
    const json = await res.json(); if (!res.ok || !json.access_token) return null;
    const updated = { ...t, accessToken: json.access_token, expiresAt: Date.now() + ((json.expires_in || 3600) * 1000) - 60000, scope: json.scope || t.scope };
    writeJson(TOKEN_FILE, updated); return updated.accessToken;
  } catch (e) { return null; }
}

async function getValidAccessToken() {
  const t = readJson(TOKEN_FILE); if (!t || !t.connected) return null;
  if (t.accessToken && t.expiresAt && Date.now() < t.expiresAt) return t.accessToken;
  return await refreshAccessToken();
}

async function fetchChannelIntoTokens() {
  const token = await getValidAccessToken(); if (!token) return null;
  const res = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) return null; const j = await res.json(); const ch = (j.items || [])[0]; if (!ch) return null;
  const t = readJson(TOKEN_FILE) || {};
  const updated = { ...t, channelName: (ch.snippet && ch.snippet.title) || null, channelId: ch.id || null, thumbnailUrl: (ch.snippet && ch.snippet.thumbnails && ch.snippet.thumbnails.default && ch.snippet.thumbnails.default.url) || null };
  writeJson(TOKEN_FILE, updated); return updated;
}

function reconnect() { return startAuth(); }
function disconnect() { try { fs.rmSync(TOKEN_FILE, { force: true }); } catch (e) { /* ignore */ } try { fs.rmSync(PENDING_FILE, { force: true }); } catch (e) { /* ignore */ } return { ok: true, connected: false }; }

module.exports = { TOKEN_FILE, CONFIG_FILE, REDIRECT_URI, YOUTUBE_SCOPES, getClientConfig, hasClientConfig, getClientConfigSanitized, getConnectionStatus, startAuth, completeAuth, reconnect, disconnect, getValidAccessToken, refreshAccessToken, fetchChannelIntoTokens, _storeTokens: (t) => writeJson(TOKEN_FILE, t), _loadTokens: () => readJson(TOKEN_FILE) };
