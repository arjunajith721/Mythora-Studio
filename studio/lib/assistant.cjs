// "Ask the studio" — local Qwen answers questions about the channel, queue and next moves.
// Uses only real dashboard data. Web search is added only when the question needs it.
'use strict';
const llm = require('./llm.cjs');
const { searchTrends } = require('./youtube/trend-research.cjs');

function contextFrom(d) {
  const ch = d.channel || {};
  const a = d.analytics || {};
  const summary = (a.summary && a.summary.totals) || {};
  const top = (d.intelligence && d.intelligence.topVideos || []).slice(0, 5).map(v => `- ${v.title} (${v.viewCount || 0} views)`).join('\n');
  const ideas = (d.ideas && d.ideas.items || []).slice(0, 4).map((x, i) => `${i + 1}. ${x.topic} — ${x.why || ''}`).join('\n');
  const q = d.queue && d.queue.counts ? d.queue.counts : {};
  return [
    `Channel: ${ch.name || 'not connected'} | subscribers ${ch.subscriberCount ?? 'n/a'} | total views ${ch.viewCount ?? 'n/a'} | videos ${ch.videoCount ?? 'n/a'} | home language ${d.language || 'en'}`,
    `Last 28 days: views ${summary.views ?? 'n/a'}, likes ${summary.likes ?? 'n/a'}, comments ${summary.comments ?? 'n/a'}, watch minutes ${summary.estimatedMinutesWatched ?? 'n/a'}, subscribers gained ${summary.subscribersGained ?? 'n/a'}`,
    top ? `Top videos:\n${top}` : 'Top videos: unavailable',
    ideas ? `Current suggested ideas:\n${ideas}` : '',
    `Queue: ${q.total || 0} items (ready ${q.ready || 0}, idea ${q.idea || 0}, uploaded ${q.uploaded || 0})`,
    d.automation ? `Automation: ${d.automation.config.enabled ? 'on' : 'off'}, every ${d.automation.config.intervalHours}h, visibility ${d.automation.config.visibility}` : '',
  ].filter(Boolean).join('\n');
}

async function ask({ question, history = [], dashboard = null, language = 'en' } = {}) {
  if (!question || !String(question).trim()) return { ok: false, error: 'question required' };
  const q = String(question).trim();
  const needsWeb = /trend|latest|news|search|now|today|competitor|what.?s hot|current/i.test(q);
  let web = null;
  if (needsWeb) {
    web = await searchTrends({ query: q, language, channel: dashboard && dashboard.metrics, topVideos: (dashboard && dashboard.metrics && dashboard.metrics.topVideos) || [] }).catch(() => null);
  }
  const ctx = dashboard ? contextFrom(dashboard) : '';
  const webBlock = web && web.trends && web.trends.length
    ? `\nLive web/trend notes:\n${web.trends.slice(0, 5).map(t => `- ${t.topic}: ${t.why || t.hook || ''}`).join('\n')}\nSources: ${(web.sources || []).slice(0, 5).map(s => s.uri).join(', ')}`
    : '';
  const historyBlock = (history || []).slice(-6).map(m => `${m.role === 'user' ? 'User' : 'Studio'}: ${String(m.content).slice(0, 500)}`).join('\n');
  const r = await llm.generate({
    task: 'analysis',
    system: 'You are Mythora, the brain of a YouTube studio. Answer in the user\'s language, be direct and practical. Use only real data supplied. If something is unavailable, say so. Never invent metrics. Keep answers under 220 words.',
    prompt: `Live studio data:\n${ctx}${webBlock}\n\n${historyBlock ? 'Conversation so far:\n' + historyBlock + '\n' : ''}User: ${q}\nStudio:`,
    maxTokens: 700,
    temperature: 0.6,
  });
  return {
    ok: r.ok,
    answer: r.ok ? r.text : 'The local brain is unavailable right now.',
    provider: r.provider || 'local',
    model: r.model || null,
    usedWeb: !!web,
    sources: (web && web.sources) || [],
    error: r.ok ? null : r.error,
  };
}

module.exports = { ask, contextFrom };
