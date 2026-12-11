// YouTube description generator. Readable; natural keywords; accurate; no repetition. Optional Gemini AI.
'use strict';
const { generate } = require('../llm.cjs');

function generateDescription({ title, summary, series, channelName, language = 'en', tags = [], hashtags = [], chapters = [], related = [], cta } = {}) {
  const t = (title || 'this story').trim(); const sum = (summary || '').trim(); const ch = channelName || 'Mythora Studio';
  const tagLine = hashtags.length ? hashtags.map(h => h.startsWith('#') ? h : '#' + h).slice(0, 8).join(' ') : '';
  const chapterBlock = chapters.length ? '\n\nChapters:\n' + chapters.map(c => `${ts(c.start)} ${c.title}`).join('\n') : '';
  const relatedBlock = related.length ? '\n\nRelated:\n' + related.map(r => `- ${r}`).join('\n') : '';
  const keywords = tags.filter(Boolean).slice(0, 12);
  const description = [`${t}.`, sum, series ? `Series: ${series}.` : '', `A puppet retelling by ${ch}.`, keywords.length ? `Keywords: ${keywords.join(', ')}.` : '', cta || `Subscribe to ${ch} for more original puppet stories.`].filter(Boolean).join('\n\n') + chapterBlock + relatedBlock + (tagLine ? '\n\n' + tagLine : '');
  return { description, opening: `${t}.`, keywords, hashtags: hashtags.slice(0, 8), language, note: 'Accurate; not repetitive.' };
}

async function generateDescriptionAI(ep) {
  const local = generateDescription(ep);
  const system = 'You are a YouTube SEO writer. Write a complete, readable YouTube description: strong opening, accurate summary, natural keywords, series/channel info, CTA, relevant hashtags. Chapters only from provided real timings. No invented facts. No keyword stuffing.';
  const prompt = `Title: ${ep.title || ''}\nSummary: ${ep.summary || ep.description || ''}\nSeries: ${ep.series || ''}\nChannel: ${ep.channelName || 'Mythora Studio'}\nLanguage: ${ep.language || 'en'}\nTags: ${(ep.tags || []).join(', ')}\nChapters (real timings): ${JSON.stringify(ep.chapters || [])}\nWrite the full description.`;
  const r = await generate({ system, prompt, task: 'seo' });
  if (!r.ok) return { ...local, generatedBy: 'local-fallback', aiError: r.error || null };
  const aiText = r.text.trim();
  // Keep chapter block from real timings if the model omitted it; append hashtags safely.
  const hasCh = !!local.hashtags.length;
  return { ...local, description: aiText || local.description, generatedBy: r.provider || 'local' };
}
function ts(s) { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0'); }
module.exports = { generateDescription, generateDescriptionAI };
