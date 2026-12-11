// Gemini + local Qwen video report. Uses real YouTube/Analytics metrics when a
// video id is connected; otherwise analyses the provided script/metadata only.
'use strict';
const llm = require('../llm.cjs');
const client = require('./youtube-client.cjs');
const auth = require('./youtube-auth.cjs');
const analytics = require('./analytics.cjs');
const channelResearch = require('./channel-research.cjs');

async function fetchVideo(videoId) {
  const r = await client.request({ url: client.API + '/videos', query: { part: 'snippet,statistics,contentDetails', id: videoId } });
  if (!r.ok) return { ok: false, error: r.error };
  const v = (r.data.items || [])[0];
  if (!v) return { ok: false, error: 'video not found' };
  const s = v.snippet || {}, st = v.statistics || {}, cd = v.contentDetails || {};
  return {
    ok: true,
    video: {
      id: v.id, title: s.title || null, description: s.description || null,
      publishedAt: s.publishedAt || null, tags: s.tags || [], categoryId: s.categoryId || null,
      durationSec: iso(cd.duration), viewCount: num(st.viewCount), likeCount: num(st.likeCount), commentCount: num(st.commentCount),
      thumbnailUrl: (s.thumbnails && (s.thumbnails.maxres || s.thumbnails.high || s.thumbnails.medium || {}).url) || null,
    },
  };
}

async function videoAnalytics(videoId) {
  const today = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  if (!auth.getConnectionStatus().connected) return { ok: false, error: 'not connected' };
  const token = await auth.getValidAccessToken();
  if (!token) return { ok: false, error: 'no token' };
  const params = new URLSearchParams({
    ids: 'channel==MINE', startDate: start, endDate: today,
    metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,subscribersGained',
    filters: 'video==' + videoId,
  });
  try {
    const res = await fetch('https://youtubeanalytics.googleapis.com/v2/reports?' + params, { headers: { Authorization: 'Bearer ' + token } });
    const j = await res.json();
    if (!res.ok) return { ok: false, error: (j.error && j.error.message) || 'analytics error' };
    const headers = (j.columnHeaders || []).map(h => h.name);
    const row = (j.rows || [])[0] || null;
    const out = {};
    if (row) headers.forEach((h, i) => { out[h] = row[i]; });
    return { ok: true, metrics: out, hasData: !!row };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}

async function report({ videoId, title, description, language = 'en', format = 'shorts', script = '', channel = null } = {}) {
  let video = null;
  let perf = { ok: false, error: 'no video id' };
  if (videoId && auth.getConnectionStatus().connected) {
    const v = await fetchVideo(videoId).catch(e => ({ ok: false, error: String(e.message || e) }));
    if (v.ok) video = v.video;
    perf = await videoAnalytics(videoId).catch(e => ({ ok: false, error: String(e.message || e) }));
  }
  let ch = channel;
  if (!ch) ch = await channelResearch.researchMyChannel().catch(() => null);
  const metrics = (ch && ch.metrics) || {};
  const avgViews = metrics.avgViewsPerSampledVideo || null;
  const views = video ? video.viewCount : (perf.metrics && perf.metrics.views) || null;
  const vsAvg = (views != null && avgViews) ? Math.round(((views - avgViews) / avgViews) * 100) : null;

  const context = [
    `Video: ${video ? video.title : (title || '(untitled)')}`,
    `Format: ${format}`,
    `Language: ${language}`,
    video ? `Published: ${video.publishedAt}` : '',
    video ? `Duration: ${video.durationSec}s` : '',
    `Views: ${views == null ? 'unavailable' : views}`,
    `Channel average views per sampled video: ${avgViews == null ? 'unavailable' : avgViews}`,
    vsAvg == null ? '' : `Performance vs channel average: ${vsAvg}%`,
    perf.ok && perf.metrics ? `Watch time (min): ${perf.metrics.estimatedMinutesWatched ?? 'unavailable'}, avg view duration: ${perf.metrics.averageViewDuration ?? 'unavailable'}s, avg view %: ${perf.metrics.averageViewPercentage ?? 'unavailable'}` : 'Per-video retention: unavailable',
    video && video.tags && video.tags.length ? `Tags: ${video.tags.join(', ')}` : '',
    (video && video.description || description) ? `Description: ${String(video && video.description || description).slice(0, 900)}` : '',
    script ? `Script:\n${String(script).slice(0, 1800)}` : '',
    `Channel top videos:\n${(metrics.topVideos || []).slice(0, 5).map(v => '- ' + v.title + ' (' + (v.viewCount || 0) + ' views)').join('\n')}`,
  ].filter(Boolean).join('\n');

  const r = await llm.json({
    task: 'analysis',
    system: 'You are a YouTube growth analyst. Be specific, honest and practical. Never invent numbers not present in the input. Reply with JSON only.',
    prompt: `${context}\n\nAnalyse this video and return JSON: {"summary":"2-3 sentences","strengths":["",""],"weaknesses":["",""],"titleIdeas":["",""],"thumbnailIdeas":["",""],"descriptionFix":"","nextVideo":"one concrete next idea","seoScore":0,"retentionRisk":"low|medium|high"}\nUse ${language}. If metrics are unavailable, say so instead of guessing.`,
    maxTokens: 2600,
    temperature: 0.5,
  }).catch(e => ({ ok: false, data: null, error: String(e.message || e) }));

  const data = (r.ok && r.data) ? r.data : null;
  return {
    ok: !!(data || video || title),
    asOf: new Date().toISOString(),
    video,
    metrics: {
      views, avgChannelViews: avgViews, vsChannelAveragePercent: vsAvg,
      perVideo: perf.ok ? perf.metrics : null,
      analyticsError: perf.ok ? null : perf.error,
    },
    report: data || {
      summary: 'AI report unavailable. Real metrics are still shown above.',
      strengths: [], weaknesses: [], titleIdeas: [], thumbnailIdeas: [],
      descriptionFix: '', nextVideo: '', seoScore: null, retentionRisk: null,
    },
    generatedBy: r.ok ? (r.provider || 'local') : 'unavailable',
    model: r.model || null,
    note: 'Only real API values are shown. Missing values are labelled, never estimated.',
  };
}

function num(x) { const n = Number(x); return Number.isFinite(n) ? n : null; }
function iso(d) { const m = String(d || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); if (!m) return null; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); }

module.exports = { report, fetchVideo, videoAnalytics };
