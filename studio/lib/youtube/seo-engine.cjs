// Automatic video SEO package. Official-metadata-ready. No invented stats. No auto-publish.
'use strict';
const { researchKeywords } = require('./keyword-research.cjs');
const { generateTitles, generateTitlesAI } = require('./title-generator.cjs');
const { generateDescription, generateDescriptionAI } = require('./description-generator.cjs');

const HASHTAGS = {
  shorts: ['#Shorts', '#Puppet', '#Story', '#MythoraStudio'],
  video: ['#Puppet', '#Story', '#Mythology', '#MythoraStudio'],
};

function buildPackage(ep) {
  ep = ep || {};
  const format = ep.format === 'shorts' ? 'shorts' : 'video';
  const language = ep.language || 'en';
  const topic = ep.topic || ep.title || '';
  const characters = ep.characters || ep.skins || [];
  const keyword = researchKeywords({ topic, language });
  const title = generateTitles({ title: ep.title, topic, character: characters[0], format, series: ep.series, language });
  const tags = uniq([...(ep.tags || []), ...keyword.searchPhrases, ...(characters || []), topic, 'puppet', 'story'].map(t => String(t).trim()).filter(Boolean)).slice(0, 15);
  const hashtags = uniq([...(ep.hashtags || []), ...(HASHTAGS[format] || HASHTAGS.video)]).slice(0, 8);
  const chapters = chaptersFromScenes(ep.scenes || ep.lines || [], ep.durationSec);
  const description = generateDescription({ title: title.recommended, summary: ep.summary || ep.description || '', series: ep.series, channelName: ep.channelName, language, tags, hashtags, chapters, related: ep.related || [], cta: ep.cta });
  return {
    titleOptions: title.options, recommendedTitle: title.recommended,
    description: description.description, tags, hashtags,
    category: ep.category || '22', categoryNote: 'YouTube category 22 (People & Blogs) unless verified otherwise; confirm with videoCategories.list.',
    language, metadataLanguage: language, playlist: ep.playlist || suggestPlaylist(ep), chapters,
    keywordResearch: keyword, shortsChecklist: shortsChecklist(ep), longFormChecklist: longFormChecklist(ep),
    visibilityDefault: 'private', requiresApproval: true, note: 'Nothing published; no guaranteed ranking; no invented search-volume.',
  };
}

function chaptersFromScenes(scenes, total) {
  const arr = scenes.map((s, i) => ({ start: s.start ?? s.time ?? s.t ?? i * 5, title: (s.title || s.name || (s.text && (s.text.en || s.text)) || 'Scene ' + (i + 1)).toString().slice(0, 60) })).sort((a, b) => a.start - b.start);
  if (!arr.length) return [];
  if (arr[0].start > 0.5) arr[0].start = 0;
  return arr;
}
function suggestPlaylist(ep) { return ep.series ? `Series: ${ep.series}` : (ep.format === 'shorts' ? 'Shorts' : null); }
function shortsChecklist(ep) { return { strongTitle: true, strongHookFirstSeconds: true, readableSubtitles: true, completeEnding: true, relevantHashtags: true, resolution9x16: true, noIrrelevantTrends: true }; }
function longFormChecklist(ep) { return { chaptersFromActualTiming: true, readableDescription: true, playlist: true, relatedEpisodes: true, thumbnail: true, pacing: true }; }
function uniq(a) { return [...new Set(a)]; }

async function buildPackageAI(ep) {
  const base = buildPackage(ep); ep = ep || {};
  const topic = ep.topic || ep.title || ''; const characters = ep.characters || ep.skins || [];
  const [title, description] = await Promise.all([
    generateTitlesAI({ title: ep.title, topic, character: characters[0], format: ep.format === 'shorts' ? 'shorts' : 'video', series: ep.series, language: base.language, summary: ep.summary || ep.description || '', characters }),
    generateDescriptionAI({ title: base.recommendedTitle, summary: ep.summary || ep.description || '', series: ep.series, channelName: ep.channelName, language: base.language, tags: base.tags, hashtags: base.hashtags, chapters: base.chapters, related: ep.related || [], cta: ep.cta }),
  ]);
  return { ...base, titleOptions: title.options, recommendedTitle: title.recommended, titleGeneratedBy: title.generatedBy || 'local', description: description.description, descriptionGeneratedBy: description.generatedBy || 'local', hashtags: base.hashtags };
}

module.exports = { buildPackage, buildPackageAI, chaptersFromScenes };

