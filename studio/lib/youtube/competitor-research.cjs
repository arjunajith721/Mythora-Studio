// Competitor research. Official YouTube Data API v3 public data. Original ideas only. Never copies material.
'use strict';
const client = require('./youtube-client.cjs');
const channel = require('./channel-research.cjs');

async function addCompetitor() { return { ok: true }; } // competitors are just IDs you pass in; no local copying of their content

async function researchCompetitor({ handle, channelId }) {
  const params = channelId ? { id: channelId } : handle ? { forHandle: handle } : null;
  if (!params) return { ok: false, error: 'provide competitor channelId or handle' };
  const ch = await client.request({ url: client.API + '/channels', query: { part: 'snippet,statistics,contentDetails', ...params } });
  if (!ch.ok) return { ok: false, error: ch.error };
  const c = (ch.data.items || [])[0]; if (!c) return { ok: false, error: 'competitor not found' };
  const uploads = c.contentDetails && c.contentDetails.relatedPlaylists && c.contentDetails.relatedPlaylists.uploads;
  const videos = uploads ? await channel.listChannelVideos(uploads, 25) : [];
  const stats = c.statistics || {};
  return {
    ok: true, source: 'youtube-data-api', asOf: new Date().toISOString(),
    competitor: { channelId: c.id, title: c.snippet && c.snippet.title, description: c.snippet && c.snippet.description, subscriberCount: num(stats.subscriberCount), videoCount: num(stats.videoCount), viewCount: num(stats.viewCount) },
    popularVideos: [...videos].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0)).slice(0, 8),
    uploadFrequencyPerWeek: null, // needs history; not fabricated
    patterns: { formats: format(videos), titleStyle: { avgLength: avgLen(videos) } },
    opportunities: opportunities(videos),
    note: 'Public metrics only; no private analytics. Ideas are original; do not copy scripts, branding, or thumbnails.',
  };
}
function num(x) { const n = Number(x); return Number.isFinite(n) ? n : null; }
function avgLen(v) { const t = v.map(x => (x.title || '').length); return t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : null; }
function format(v) { const s = v.filter(x => (x.durationSec || 999) <= 60).length; return { shorts: s, longForm: v.length - s }; }
function opportunities(v) { const topics = [...new Set(v.flatMap(x => (x.tags || []).slice(0, 5)))]; return { suggestedAngles: ['original take on a popular sampled topic', 'underserved audience question', 'series version'], topicsSeen: topics.slice(0, 10) }; }

module.exports = { researchCompetitor, addCompetitor };
