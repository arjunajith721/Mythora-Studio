// Trend research. Uses Gemini Google Search grounding for live web evidence,
// then the local model turns evidence into original video ideas. No invented metrics.
'use strict';
const llm = require('../llm.cjs');
const { generate: geminiGenerate } = require('../gemini-text.cjs');

function nicheOf({ niche, channel } = {}) {
  if (niche) return niche;
  const title = (channel && channel.title) || 'the channel';
  const desc = (channel && channel.description) || '';
  return `${title} — ${desc}`.slice(0, 400);
}

async function searchTrends({ query, language = 'en', niche, channel = null, topVideos = [] } = {}) {
  const langName = { hi: 'Hindi', en: 'English', ml: 'Malayalam' }[language] || language;
  const top = (topVideos || []).slice(0, 6).map(v => `- ${v.title} (${v.viewCount || 0} views)`).join('\n');
  const q = query || `trending ${langName} YouTube topics in ${nicheOf({ niche, channel })}`;
  const prompt = [
    `You are a YouTube trend researcher with live web access.`,
    `Channel niche: ${nicheOf({ niche, channel })}`,
    `Language: ${langName}`,
    top ? `Proven videos on the channel:\n${top}` : '',
    `Search the web for what audiences are actually watching and searching for right now around this niche.`,
    `Return ONLY valid JSON: {"queries":["..."],"trends":[{"topic":"...","hook":"...","why":"...","format":"shorts|video","keywords":["..."],"evidence":"what the search result said"}]}`,
    `Rules: 8 trends, original angles, no invented view counts or search volumes, no copying of other creators' scripts or branding.`,
    query ? `Extra instruction: ${query}` : '',
  ].filter(Boolean).join('\n');

  const g = await geminiGenerate({ prompt, search: true, json: true }).catch(e => ({ ok: false, error: String(e.message || e) }));
  let trends = [];
  if (g.ok) {
    const parsed = llm.parseJSON(g.text);
    if (parsed) trends = normalize(parsed.trends || parsed, language);
  }
  // Local brain improves / fills the list when Gemini JSON is thin or unavailable.
  if (trends.length < 4) {
    const local = await llm.json({
      task: 'ideas',
      system: 'You are a sharp YouTube strategist. Reply with JSON only. Never invent analytics numbers.',
      prompt: `Niche: ${nicheOf({ niche, channel })}\nLanguage: ${langName}\nProven videos:\n${top || '(none provided)'}\nCreate 8 original, specific video ideas that fit this channel. Return {"trends":[{"topic":"","hook":"","why":"","format":"shorts|video","keywords":[]}]}`,
      maxTokens: 1400,
    }).catch(e => ({ ok: false, data: null, error: String(e.message || e) }));
    const list = local.ok && local.data ? (local.data.trends || local.data.ideas || local.data) : null;
    if (Array.isArray(list)) trends = merge(trends, normalize(list, language)).slice(0, 10);
  }
  const sources = (g && g.grounding && g.grounding.sources) || [];
  return {
    ok: trends.length > 0,
    query: q,
    language,
    trends,
    sources,
    webQueries: (g && g.grounding && g.grounding.queries) || [],
    generatedBy: g.ok ? (trends.length ? 'gemini-search+local' : 'gemini-search') : 'local',
    note: sources.length ? 'Live web sources are listed; metrics are never invented.' : 'No live sources returned; ideas are editorial, not claim of live trends.',
    error: trends.length ? null : (g.error || 'no ideas returned'),
  };
}

function normalize(list, language) {
  if (!Array.isArray(list)) return [];
  return list.map((t, i) => ({
    id: 'trend-' + i + '-' + String(t.topic || t.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40),
    topic: String(t.topic || t.title || '').trim(),
    hook: String(t.hook || t.angle || '').trim(),
    why: String(t.why || t.reason || t.evidence || '').trim(),
    format: t.format === 'video' ? 'video' : 'shorts',
    keywords: Array.isArray(t.keywords) ? t.keywords.map(String).slice(0, 10) : [],
    language,
    evidence: t.evidence ? String(t.evidence).slice(0, 300) : null,
  })).filter(t => t.topic);
}
function merge(a, b) { const seen = new Set(a.map(x => x.topic.toLowerCase())); return [...a, ...b.filter(x => !seen.has(x.topic.toLowerCase()))]; }

module.exports = { searchTrends };
