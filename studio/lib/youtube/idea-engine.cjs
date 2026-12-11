// Best-next-video engine. Channel evidence + live trends + local Qwen = original ideas.
// Results are cached so the dashboard opens instantly. No fabricated analytics.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const llm = require('../llm.cjs');
const { searchTrends } = require('./trend-research.cjs');
const channelResearch = require('./channel-research.cjs');
const { recommend } = require('./content-strategy.cjs');

const STUDIO = path.resolve(__dirname, '../..');
const CACHE = path.join(STUDIO, 'data', 'ideas-cache.json');
const TTL_MS = 45 * 60 * 1000;

// The channel is a mythology puppet studio. Trends and channel evidence may
// shape the angle, but the subject must stay inside this niche.
const DEFAULT_NICHE = 'Hindu mythology and folk tales told with hand-built puppets: Krishna, Gopi, Hanuman, Shiva, Rama and new gods the team builds. Family-safe, warm, with a clear moral.';
const NICHE_RE = /krishna|gopi|hanuman|shiva|rama|ganesh|durga|lakshmi|saraswati|vishnu|parvati|radha|myth|puran|puppet|bhakti|devot|temple|god|moral|folk|story/i;
function brandConfig() {
  try { const c = JSON.parse(fs.readFileSync(path.join(STUDIO, 'automation.json'), 'utf8')); return { series: c.series || 'Mythora Puppet Gods', niche: c.niche || DEFAULT_NICHE }; }
  catch (e) { return { series: 'Mythora Puppet Gods', niche: DEFAULT_NICHE }; }
}

function readCache() { try { return JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch (e) { return null; } }
function writeCache(obj) { fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(obj, null, 2)); return obj; }

function storySeeds(stories, language, format) {
  return (stories || []).filter(s => !format || s.format === format).map(s => ({
    id: s.id,
    title: (s.title && (s.title[language] || s.title.en)) || s.id,
    hook: (s.hook && (s.hook[language] || s.hook.en)) || '',
    format: s.format || 'shorts',
    script: (s.scenes || []).map(sc => `${sc.who}: ${(sc.text && (sc.text[language] || sc.text.en)) || ''}`).join('\n'),
  }));
}

function deterministicSuggestions({ channel, language, stories, limit = 6 } = {}) {
  const out = [];
  const top = (channel && channel.metrics && channel.metrics.topVideos) || [];
  const formats = (channel && channel.metrics && channel.metrics.formatBreakdown) || {};
  const prefer = formats.shorts >= formats.longForm ? 'shorts' : 'video';
  const seeds = storySeeds(stories, language, prefer);
  seeds.slice(0, limit).forEach((s, i) => out.push({
    id: 'seed-' + s.id,
    topic: s.title,
    hook: s.hook,
    why: i === 0 ? 'Evergreen puppet story aligned with your language and format.' : 'Adds another episode to a recognizable series.',
    format: s.format,
    language,
    keywords: [s.title, 'puppet story', 'moral story'],
    script: s.script,
    storyId: s.id,
    source: 'story-library',
    score: 80 - i * 2,
  }));
  top.slice(0, 3).forEach((v, i) => {
    const t = String(v.title || '').replace(/[#@].*$/, '').trim();
    if (!t || !NICHE_RE.test(t)) return;
    out.push({
      id: 'top-' + (v.id || i),
      topic: 'Puppet retelling: ' + t,
      hook: 'Build a sequel around the format that already worked.',
      why: `This video returned ${v.viewCount || 0} views on the channel.`,
      format: (v.durationSec || 999) <= 65 ? 'shorts' : 'video',
      language,
      keywords: [t],
      script: '',
      source: 'channel-evidence',
      score: 90 - i * 3,
    });
  });
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

async function generateIdeas({ language = 'en', format = 'auto', count = 5, stories = [], refresh = false, channel = null } = {}) {
  const cached = readCache();
  if (!refresh && cached && Date.now() - Date.parse(cached.asOf || 0) < TTL_MS && cached.language === language) {
    return { ...cached, cached: true };
  }
  let channelData = channel;
  if (!channelData) channelData = await channelResearch.researchMyChannel().catch(() => null);
  const metrics = (channelData && channelData.metrics) || {};
  const strategy = recommend(metrics);
  const trends = await searchTrends({
    language,
    channel: metrics,
    topVideos: metrics.topVideos || [],
    query: format === 'auto' ? null : `Focus on ${format === 'shorts' ? 'vertical Shorts and Reels' : 'long-form videos'}.`,
  }).catch(() => ({ trends: [], sources: [] }));

  const trendBlock = (trends.trends || []).slice(0, 8).map(t => `- ${t.topic} | hook: ${t.hook} | why: ${t.why} | ${t.format}`).join('\n');
  const topBlock = (metrics.topVideos || []).slice(0, 6).map(v => `- ${v.title} — ${v.viewCount || 0} views, ${v.durationSec || '?'}s`).join('\n');
  const langName = { hi: 'Hindi', en: 'English', ml: 'Malayalam' }[language] || language;
  const fmt = format === 'auto' ? 'mix of Shorts and long-form, mostly Shorts' : format;
  const brand = brandConfig();
  const puppets = [...new Set((stories || []).flatMap(s => s.skins || []))].slice(0, 14);
  const prompt = [
    `Series: ${brand.series}`,
    `Niche (non-negotiable): ${brand.niche}`,
    `Available puppets: ${puppets.join(', ') || 'krishna, gopi, hanuman, shiva, rama'}`,
    `Channel: ${metrics.title || 'unknown'} (${metrics.subscriberCount || 0} subscribers, ${metrics.viewCount || 0} total views)`,
    `Description: ${(metrics.description || '').slice(0, 300)}`,
    `Language: ${langName}`,
    `Format target: ${fmt}`,
    topBlock ? `Top videos:\n${topBlock}` : '',
    trendBlock ? `Live trend evidence (use only as an angle, never as the subject):\n${trendBlock}` : '',
    `Create ${count} original, specific, high-retention video ideas inside the niche above.`,
    `Every idea must be a mythology puppet episode. If the channel's top videos are outside the niche, ignore them as subjects and only borrow pacing or format.`,
    `Each idea must include a full short script of 6-9 spoken lines using narrator plus 1-3 characters.`,
    `Return JSON: {"ideas":[{"title":"","hook":"","why":"","format":"shorts|video","keywords":[""],"script":"narrator: ...\\nkrishna: ..."}]}`,
    `Use simple, natural ${langName}. Do not invent metrics. Do not copy other creators.`,
  ].filter(Boolean).join('\n');

  const local = await llm.json({
    task: 'ideas',
    system: `You are the brain of a ${brand.series} YouTube studio. You only write mythology puppet episodes for this series. You write tight, original, culturally respectful stories. Reply with JSON only. Never fabricate analytics.`,
    prompt,
    maxTokens: 2600,
    temperature: 0.75,
  }).catch(e => ({ ok: false, data: null, error: String(e.message || e) }));

  const rawIdeas = (local.ok && local.data && (local.data.ideas || local.data.trends || local.data)) || null;
  let ideas = Array.isArray(rawIdeas) ? rawIdeas.map((x, i) => ({
    id: 'ai-' + Date.now() + '-' + i,
    topic: String(x.title || x.topic || '').trim(),
    hook: String(x.hook || '').trim(),
    why: String(x.why || x.reason || '').trim(),
    format: x.format === 'video' ? 'video' : (format === 'video' ? 'video' : 'shorts'),
    language,
    keywords: Array.isArray(x.keywords) ? x.keywords.map(String).slice(0, 10) : [],
    script: String(x.script || '').trim(),
    source: 'local-qwen',
    score: 95 - i * 2,
  })).filter(x => x.topic && NICHE_RE.test(x.topic + ' ' + x.hook + ' ' + x.script)) : [];

  if (!ideas.length) ideas = deterministicSuggestions({ channel: channelData, language, stories, limit: count });
  // Make sure the queue always has a usable script.
  ideas = ideas.map((idea, i) => {
    if (idea.script) return idea;
    const seed = (stories || []).find(s => s.id === idea.storyId) || (stories || [])[i % Math.max(1, (stories || []).length)];
    if (!seed) return idea;
    const script = (seed.scenes || []).map(sc => `${sc.who}: ${(sc.text && (sc.text[language] || sc.text.en)) || ''}`).join('\n');
    return { ...idea, script, storyId: seed.id };
  });

  const result = {
    ok: ideas.length > 0,
    asOf: new Date().toISOString(),
    language,
    format,
    ideas,
    trends: (trends.trends || []).slice(0, 8),
    sources: trends.sources || [],
    strategy: strategy.recommendations || [],
    generatedBy: local.ok ? `${local.provider || 'local'}${(trends.sources || []).length ? '+gemini-search' : ''}` : 'story-library',
    model: local.model || null,
    error: ideas.length ? null : (local.error || 'no ideas'),
  };
  if (ideas.length) writeCache(result);
  return result;
}

function cachedIdeas(language) {
  const c = readCache();
  if (!c) return { ok: false, cached: false, ideas: [], asOf: null };
  return { ...c, cached: true, stale: Date.now() - Date.parse(c.asOf || 0) >= TTL_MS, language: c.language || language };
}

module.exports = { generateIdeas, cachedIdeas, deterministicSuggestions, CACHE };
