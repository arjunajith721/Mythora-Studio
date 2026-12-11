// Dashboard aggregate: real channel + analytics + queue + ideas + system health.
// Cached briefly so opening the studio is fast; nothing is fabricated.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ytAuth = require('./youtube/youtube-auth.cjs');
const channelResearch = require('./youtube/channel-research.cjs');
const analytics = require('./youtube/analytics.cjs');
const contentStrategy = require('./youtube/content-strategy.cjs');
const queue = require('./queue.cjs');
const ytAutomation = require('./youtube/automation.cjs');
const llm = require('./llm.cjs');
const ideaEngine = require('./youtube/idea-engine.cjs');
const { spawnSync } = require('node:child_process');

const STUDIO = path.resolve(__dirname, '..');
const OUTPUT = path.join(STUDIO, 'output');
const CACHE_MS = 60 * 1000;
let cache = { at: 0, data: null };

function homeLanguage(metrics) {
  const hay = [metrics.title, metrics.description, ...(metrics.topVideos || []).map(v => v.title)].join(' ');
  let hi = 0, ml = 0;
  for (const ch of hay) { const c = ch.codePointAt(0); if (c >= 0x0900 && c <= 0x097f) hi++; else if (c >= 0x0d00 && c <= 0x0d7f) ml++; }
  if (ml > hi) return 'ml';
  if (hi > 0) return 'hi';
  return 'en';
}

function dailyFrom(rows, headers) {
  const di = headers.indexOf('day'), vi = headers.indexOf('views'), li = headers.indexOf('likes'), ci = headers.indexOf('comments'), wi = headers.indexOf('estimatedMinutesWatched');
  return (rows || []).map(r => ({ date: r[di], views: r[vi] || 0, likes: li >= 0 ? (r[li] || 0) : 0, comments: ci >= 0 ? (r[ci] || 0) : 0, watchMinutes: wi >= 0 ? (r[wi] || 0) : 0 }));
}

async function heavy() {
  const status = ytAuth.getConnectionStatus();
  let intelligence = null, analyticsDash = null, strategy = null;
  if (status.connected) {
    await ytAuth.fetchChannelIntoTokens().catch(() => null);
    intelligence = await channelResearch.researchMyChannel().catch(e => ({ ok: false, error: String(e.message || e) }));
    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 27 * 864e5).toISOString().slice(0, 10);
    const a = await analytics.report({ startDate: start, endDate: end, dimensions: 'day' }).catch(e => ({ ok: false, error: String(e.message || e) }));
    analyticsDash = analytics.dashboard(a);
    const headers = (a && a.ok && a.data && a.data.columnHeaders || []).map(h => h.name);
    const daily = a && a.ok && a.data ? dailyFrom(a.data.rows, headers) : [];
    strategy = contentStrategy.recommend((intelligence && intelligence.metrics) || {});
    analyticsDash = { ...analyticsDash, daily, range: { start, end }, source: 'youtube-analytics-api' };
  }
  const metrics = (intelligence && intelligence.metrics) || {};
  const language = homeLanguage(metrics);
  const cachedIdeas = ideaEngine.cachedIdeas(language);
  const suggestions = (cachedIdeas.ideas && cachedIdeas.ideas.length) ? cachedIdeas.ideas.slice(0, 6) : ideaEngine.deterministicSuggestions({ channel: intelligence, language, stories: require(path.join(STUDIO, 'data/stories.js')), limit: 6 });
  const ideasState = { asOf: cachedIdeas.asOf || null, stale: cachedIdeas.stale !== false, language, items: suggestions, trends: (cachedIdeas.trends || []).slice(0, 6), sources: cachedIdeas.sources || [] };
  const llmStatus = await llm.status().catch(e => ({ online: false, models: [], error: String(e.message || e), gemini: { ready: false } }));
  const outputs = fs.existsSync(OUTPUT) ? fs.readdirSync(OUTPUT).filter(f => f.endsWith('.mp4')).map(f => ({ name: f, url: '/output/' + f, mtime: fs.statSync(path.join(OUTPUT, f)).mtimeMs })).sort((a, b) => b.mtime - a.mtime).slice(0, 8) : [];
  return {
    connected: status.connected,
    channel: status,
    intelligence,
    metrics,
    analytics: analyticsDash,
    strategy,
    language,
    ideas: ideasState,
    llm: llmStatus,
    outputs,
  };
}

async function getDashboard() {
  if (cache.data && Date.now() - cache.at < CACHE_MS) return decorate(cache.data);
  const data = await heavy();
  cache = { at: Date.now(), data };
  return decorate(data);
}

function decorate(d) {
  const cfg = ytAutomation.loadConfig();
  const state = ytAutomation.loadState();
  const q = queue.list();
  const counts = queue.counts();
  return {
    ok: true,
    asOf: new Date().toISOString(),
    channel: {
      connected: d.connected,
      name: (d.channel && d.channel.channelName) || (d.metrics && d.metrics.title) || null,
      id: (d.channel && d.channel.channelId) || (d.metrics && d.metrics.channelId) || null,
      thumbnail: (d.metrics && d.metrics.thumbnailUrl) || (d.channel && d.channel.thumbnailUrl) || null,
      subscriberCount: d.metrics.subscriberCount ?? null,
      viewCount: d.metrics.viewCount ?? null,
      videoCount: d.metrics.videoCount ?? null,
      sampledVideos: d.metrics.sampledVideos ?? null,
      avgViews: d.metrics.avgViewsPerSampledVideo ?? null,
      publishedAt: d.metrics.publishedAt || null,
      description: d.metrics.description || null,
    },
    analytics: d.analytics,
    intelligence: d.intelligence ? {
      topVideos: (d.intelligence.metrics && d.intelligence.metrics.topVideos) || [],
      underperforming: (d.intelligence.metrics && d.intelligence.metrics.underperformingVideos) || [],
      formatBreakdown: (d.intelligence.metrics && d.intelligence.metrics.formatBreakdown) || null,
      titlePatterns: (d.intelligence.metrics && d.intelligence.metrics.titlePatterns) || null,
      publishingFrequencyPerWeek: (d.intelligence.metrics && d.intelligence.metrics.publishingFrequencyPerWeek) ?? null,
      categoryBreakdown: (d.intelligence.metrics && d.intelligence.metrics.categoryBreakdown) || null,
    } : null,
    strategy: d.strategy,
    language: d.language,
    ideas: d.ideas,
    queue: { counts, items: q.filter(x => x.status !== 'uploaded').slice(0, 8), total: q.length },
    automation: { config: cfg, runCount: state.runCount || 0, recentUploads: (state.uploads || []).slice(-5).reverse() },
    llm: d.llm,
    outputs: d.outputs,
    health: {
      youtube: !!d.connected,
      analytics: !!(d.analytics && d.analytics.ok),
      ollama: !!(d.llm && d.llm.online),
      gemini: !!(d.llm && d.llm.gemini && d.llm.gemini.ready),
      ffmpeg: hasFfmpeg(),
    },
    note: 'Every number comes from YouTube APIs or local files. Missing data is shown as unavailable.',
  };
}

let ffmpegCache = null;
function hasFfmpeg() {
  if (ffmpegCache !== null) return ffmpegCache;
  const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  ffmpegCache = r.status === 0;
  return ffmpegCache;
}

function invalidate() { cache = { at: 0, data: null }; }

module.exports = { getDashboard, invalidate, homeLanguage };
