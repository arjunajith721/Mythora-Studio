// YouTube channel research. Official YouTube Data API v3 only. Never fabricates metrics.
'use strict';
const client = require('./youtube-client.cjs');
const auth = require('./youtube-auth.cjs');

const ASOF = () => new Date().toISOString();

function pickChannel(j) { const ch = (j && j.items || [])[0] || null; return ch; }

async function researchMyChannel() {
  const status = auth.getConnectionStatus();
  if (!status.connected) return { ok: false, connected: false, error: 'YouTube account not connected.', metrics: null, recommendations: [], missingMetrics: ['*'], source: 'youtube-data-api', asOf: ASOF() };
  const ch = await client.request({ url: client.API + '/channels', query: { part: 'snippet,statistics,contentDetails,status', mine: 'true' } });
  if (!ch.ok) return { ok: false, connected: true, error: ch.error, metrics: null, recommendations: [], missingMetrics: ['*'], source: 'youtube-data-api', asOf: ASOF() };
  const channel = pickChannel(ch.data); if (!channel) return { ok: false, connected: true, error: 'No channel returned.', metrics: null, recommendations: [], missingMetrics: ['*'], source: 'youtube-data-api', asOf: ASOF() };
  const uploads = channel.contentDetails && channel.contentDetails.relatedPlaylists && channel.contentDetails.relatedPlaylists.uploads;
  const videos = uploads ? await listChannelVideos(uploads, Infinity) : [];
  const stats = channel.statistics || {};
  const metrics = {
    channelId: channel.id,
    title: (channel.snippet && channel.snippet.title) || null,
    description: (channel.snippet && channel.snippet.description) || null,
    thumbnailUrl: (channel.snippet && channel.snippet.thumbnails && channel.snippet.thumbnails.default && channel.snippet.thumbnails.default.url) || null,
    subscriberCount: num(stats.subscriberCount),
    hiddenSubscriberCount: !!stats.hiddenSubscriberCount,
    videoCount: num(stats.videoCount),
    viewCount: num(stats.viewCount),
    publishedAt: (channel.snippet && channel.snippet.publishedAt) || null,
    defaultLanguage: (channel.snippet && channel.snippet.defaultLanguage) || null,
    sampledVideos: videos.length,
    sampledViews: sum(videos, 'viewCount'),
    sampledLikes: sum(videos, 'likeCount'),
    sampledComments: sum(videos, 'commentCount'),
    avgViewsPerSampledVideo: videos.length ? Math.round(sum(videos, 'viewCount') / videos.length) : null,
    publishingFrequencyPerWeek: publishingFrequency(videos),
    topVideos: topBy(videos, 'viewCount', 5),
    underperformingVideos: underperforming(videos, 5),
    titlePatterns: titlePatterns(videos),
    categoryBreakdown: categoryBreakdown(videos),
    formatBreakdown: formatBreakdown(videos),
  };
  const missingMetrics = [];
  if (stats.subscriberCount === undefined) missingMetrics.push('subscriberCount');
  if (!videos.length) missingMetrics.push('sampledVideos');
  missingMetrics.push('watchTime', 'impressions', 'clickThroughRate', 'audienceRetention', 'subscriberGrowth', 'thumbnailCTR'); // require YouTube Analytics API + authorized scope
  return { ok: true, connected: true, source: 'youtube-data-api', asOf: ASOF(), metrics, missingMetrics, recommendations: recommend(metrics), note: 'Only API-returned values are shown; watch-time/CTR/retention require authorized YouTube Analytics access.' };
}

async function listChannelVideos(uploadsPlaylistId, max) {
  const cap = Number.isFinite(max) ? max : Infinity; // default: page through the WHOLE channel
  let pageToken = null; const ids = []; let guard = 0;
  do {
    const r = await client.request({ url: client.API + '/playlistItems', query: { part: 'snippet,contentDetails', playlistId: uploadsPlaylistId, maxResults: '50', ...(pageToken ? { pageToken } : {}) } });
    if (!r.ok || !r.data) break;
    for (const it of (r.data.items || [])) { const vid = it.contentDetails && it.contentDetails.videoId; if (vid) ids.push(vid); }
    pageToken = r.data.nextPageToken || null;
    if (ids.length >= cap) break;
  } while (pageToken && guard++ < 500);
  if (!ids.length) return [];
  const videos = [];
  for (let i = 0; i < ids.length && videos.length < cap; i += 50) {
    const chunk = ids.slice(i, i + 50).join(',');
    const v = await client.request({ url: client.API + '/videos', query: { part: 'snippet,contentDetails,statistics', id: chunk, maxResults: '50' } });
    if (v.ok && v.data) videos.push(...(v.data.items || []).map(videoFacts));
  }
  return videos;
}

function videoFacts(v) {
  const sn = v.snippet || {}, st = v.statistics || {}, cd = v.contentDetails || {};
  return { id: v.id, title: sn.title || null, description: sn.description || null, publishedAt: sn.publishedAt || null, categoryId: sn.categoryId || null, tags: sn.tags || [], durationSec: isoDuration(cd.duration), viewCount: num(st.viewCount), likeCount: num(st.likeCount), commentCount: num(st.commentCount), thumbnailUrl: (sn.thumbnails && (sn.thumbnails.maxres || sn.thumbnails.high || sn.thumbnails.default || {}).url) || null };
}

const num = x => { const n = Number(x); return Number.isFinite(n) ? n : null; };
function sum(arr, k) { return arr.reduce((a, v) => a + (v[k] || 0), 0); }
function topBy(arr, k, n) { return [...arr].sort((a, b) => (b[k] || 0) - (a[k] || 0)).slice(0, n); }
function underperforming(arr, n) { return [...arr].filter(v => v.viewCount !== null).sort((a, b) => (a.viewCount || 0) - (b.viewCount || 0)).slice(0, n); }
function isoDuration(d) { const m = String(d || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); if (!m) return null; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); }
function publishingFrequency(videos) {
  const dated = videos.map(v => v.publishedAt && new Date(v.publishedAt)).filter(Boolean).sort((a, b) => a - b);
  if (dated.length < 2) return null;
  const weeks = (dated[dated.length - 1] - dated[0]) / (7 * 864e5);
  return weeks > 0 ? +(dated.length / weeks).toFixed(2) : null;
}
function titlePatterns(videos) {
  const t = videos.map(v => (v.title || '').toLowerCase());
  return { avgLength: t.length ? Math.round(t.reduce((a, s) => a + s.length, 0) / t.length) : null, usesQuestion: t.filter(s => s.includes('?')).length, usesNumber: t.filter(s => /\d/.test(s)).length, usesColon: t.filter(s => s.includes(':')).length };
}
function categoryBreakdown(videos) { const m = {}; videos.forEach(v => { m[v.categoryId || 'unknown'] = (m[v.categoryId || 'unknown'] || 0) + 1; }); return m; }
function formatBreakdown(videos) { const shorts = videos.filter(v => (v.durationSec || 999) <= 60).length; return { shorts, longForm: videos.length - shorts }; }
function recommend(m) {
  const r = [];
  if (m.publishingFrequencyPerWeek !== null && m.publishingFrequencyPerWeek < 1) r.push({ text: 'Increase publishing consistency toward at least weekly.', evidence: 'publishingFrequencyPerWeek=' + m.publishingFrequencyPerWeek });
  if (m.formatBreakdown && m.formatBreakdown.shorts === 0) r.push({ text: 'Consider adding Shorts.', evidence: 'no sampled Shorts' });
  if (m.topVideos && m.topVideos.length) r.push({ text: 'Study your top sampled video title/topic for a series.', evidence: m.topVideos[0].title });
  return r;
}

module.exports = { researchMyChannel, listChannelVideos };
