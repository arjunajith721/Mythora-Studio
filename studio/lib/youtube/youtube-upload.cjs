// Upload job + validation + official resumable upload. No publishing without explicit approval + connected account.
'use strict';
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const auth = require('./youtube-auth.cjs');
const metadata = require('./youtube-metadata.cjs');

const UPLOAD_URL = 'https://www.googleapis.com/upload/youtube/v3/videos';
const CHUNK = 256 * 1024; // multiple of 256 KB

function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,duration:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffprobe failed: ' + (r.stderr || '').slice(0, 400));
  const j = JSON.parse(r.stdout || '{}');
  const v = (j.streams || []).find(s => s.codec_type === 'video') || {};
  const a = (j.streams || []).find(s => s.codec_type === 'audio') || {};
  const dur = Number((j.format || {}).duration || v.duration || 0);
  return { width: v.width, height: v.height, videoCodec: v.codec_name, audioCodec: a.codec_name, durationSec: dur };
}

function validate(file, format) {
  if (!file || !fs.existsSync(file)) return { ok: false, error: 'file not found', checks: [] };
  let info; try { info = probe(file); } catch (e) { return { ok: false, error: e.message, checks: [] }; }
  const checks = [];
  checks.push({ name: 'mp4', ok: /\.mp4$/i.test(file) });
  checks.push({ name: 'h264', ok: info.videoCodec === 'h264' });
  checks.push({ name: 'aac', ok: info.audioCodec === 'aac' });
  if (format === 'shorts') { checks.push({ name: 'portrait-9:16', ok: info.width === 1080 && info.height === 1920 }); checks.push({ name: '1080x1920', ok: info.width === 1080 && info.height === 1920 }); }
  else { checks.push({ name: 'landscape-16:9', ok: info.width === 1920 && info.height === 1080 }); }
  checks.push({ name: 'has-audio', ok: !!info.audioCodec });
  checks.push({ name: 'nonzero-duration', ok: info.durationSec > 0 });
  const size = fs.statSync(file).size;
  return { ok: checks.every(c => c.ok), info, sizeBytes: size, checks, note: 'Meets technical checks; YouTube Shorts classification is not guaranteed.' };
}

function prepareUpload({ projectId, episodeId, version, file, format, meta }) {
  const v = validate(file, format); const nmeta = metadata.normalize(meta || {});
  return { ok: v.ok, projectId, episodeId, version, dedupeKey: [projectId, episodeId, version].join(':'), file, sizeBytes: v.sizeBytes, validation: v, metadata: nmeta, state: 'prepared', uploaded: false };
}

const lang = l => l === 'hi' ? 'hi' : l === 'ml' ? 'ml' : 'en';

async function upload(job, onProgress) {
  if (!job || !job.ok) return { ok: false, error: 'job not valid', job };
  const token = await auth.getValidAccessToken(); if (!token) return { ok: false, error: 'YouTube account not connected.', job };
  const m = metadata.normalize(job.metadata || {});
  const total = fs.statSync(job.file).size;
  const requestBody = {
    snippet: { title: m.title, description: m.description, tags: m.tags.length ? m.tags : undefined, categoryId: m.category || '22', defaultLanguage: lang(m.language) },
    status: { privacyStatus: m.visibility, selfDeclaredMadeForKids: !!m.madeForKids, ...(m.scheduledPublishAt ? { publishAt: m.scheduledPublishAt, privacyStatus: 'private' } : {}) },
  };
  // 1) start resumable session (official)
  let start;
  try {
    start = await fetch(`${UPLOAD_URL}?uploadType=resumable&part=snippet,status&notifySubscribers=false`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(total), 'X-Upload-Content-Type': 'video/mp4' },
      body: JSON.stringify(requestBody),
    });
  } catch (e) { return { ok: false, error: 'network error starting upload', job }; }
  if (!start.ok) { return { ok: false, error: 'failed to start resumable upload', status: start.status, job }; }
  const sessionUri = start.headers.get('Location'); if (!sessionUri) return { ok: false, error: 'no resumable session URI', job };
  // 2) chunked resumable upload (256KB chunks, Content-Range), progress callbacks
  const fd = fs.openSync(job.file, 'r'); const buf = Buffer.alloc(CHUNK); let offset = 0; let video = null; let retry = 0;
  try {
    while (offset < total) {
      const read = fs.readSync(fd, buf, 0, CHUNK, offset);
      const chunk = Buffer.from(buf.subarray(0, read));
      const startByte = offset, endByte = offset + read - 1;
      let res;
      try {
        res = await fetch(sessionUri, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'video/mp4', 'Content-Length': String(read), 'Content-Range': `bytes ${startByte}-${endByte}/${total}` }, body: chunk });
      } catch (e) { retry++; if (retry > 3) throw e; continue; }
      if (res.status === 308) { offset = endByte + 1; if (onProgress) onProgress({ uploadedBytes: offset, totalBytes: total, pct: Math.round(100 * offset / total) }); continue; }
      if (res.status === 201 || res.status === 200) { const text = await res.text(); try { video = text ? JSON.parse(text) : null; } catch (e) { /* */ } offset = total; break; }
      if (res.status >= 500 && retry < 3) { retry++; continue; }
      throw new Error('upload chunk failed ' + res.status);
    }
  } catch (e) { fs.closeSync(fd); return { ok: false, error: String(e.message || e), job }; }
  fs.closeSync(fd);
  const videoId = video && video.id; const videoUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : null;
  // optional thumbnail (official thumbnails.set) — only if provided
  if (videoId && m.thumbnailPath && fs.existsSync(m.thumbnailPath)) {
    try { const tt = await auth.getValidAccessToken(); const img = fs.readFileSync(m.thumbnailPath); const ext = (m.thumbnailPath.split('.').pop() || '').toLowerCase(); const ctype = ext === 'png' ? 'image/png' : 'image/jpeg';
      await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`, { method: 'POST', headers: { Authorization: 'Bearer ' + tt, 'Content-Type': ctype }, body: img }); } catch (e) { /* thumbnail optional */ }
  }
  if (onProgress) onProgress({ uploadedBytes: total, totalBytes: total, pct: 100 });
  return { ok: true, job: { ...job, state: 'uploaded', uploaded: true }, videoId, videoUrl, note: 'Upload succeeded; YouTube processing may continue. Shorts classification not guaranteed.' };
}

module.exports = { probe, validate, prepareUpload, upload };
