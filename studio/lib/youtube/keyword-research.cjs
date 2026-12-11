// Keyword research. No invented search-volume. Uses provided data + optional approved integrations.
'use strict';

function researchKeywords({ topic, competitors = [], channelTerms = [], language = 'en' } = {}) {
  const t = String(topic || '').trim();
  const lower = t.toLowerCase();
  const words = lower.split(/[^a-z0-9\u00C0-\uFFFF]+/i).filter(w => w.length > 2);
  const base = words.length ? words : [lower || 'puppet'];
  const phrases = uniq([
    t, ...base.map(w => w + ' puppet'), base.join(' ') + ' story', base.join(' ') + ' moral',
    ...base.slice(0, 3).map(w => w + ' ' + base.slice(0, 3).join(' ')),
    ...channelTerms.filter(Boolean), ...competitors.flatMap(c => c.tags || []).slice(0, 10),
  ]).filter(Boolean);
  const longTail = uniq([...phrases.map(p => p + ' explained'), ...phrases.map(p => p + ' for kids'), ...phrases.map(p => p + ' story')]).slice(0, 12);
  return {
    topic: t || null, mainTopic: t || null, searchVolume: null, source: 'local-analysis', asOf: new Date().toISOString(),
    searchPhrases: phrases.slice(0, 12), relatedIntent: ['story', 'moral', 'meaning', 'character', 'original puppet'], longTail,
    contentGaps: ['original interpretation', 'underserved audience question', 'series continuation'], competingTopics: competitors.map(c => c.title).filter(Boolean).slice(0, 10),
    note: 'No search-volume data invented. If no official keyword API is connected, figures are null.', language,
  };
}
function uniq(a) { return [...new Set(a.map(s => String(s).trim()).filter(Boolean))]; }
module.exports = { researchKeywords };
