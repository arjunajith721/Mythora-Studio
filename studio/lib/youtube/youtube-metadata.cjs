// YouTube metadata model. No API calls. Private is the safe default; everything is editable.
'use strict';
const VISIBILITY = ['private', 'unlisted', 'public'];
function defaults() { return { title: '', description: '', tags: [], category: '', language: 'hi', thumbnailPath: null, visibility: 'private', playlist: null, madeForKids: false, scheduledPublishAt: null }; }
function normalize(m) {
  const o = { ...defaults(), ...(m || {}) };
  if (!VISIBILITY.includes(o.visibility)) o.visibility = 'private';
  o.tags = Array.isArray(o.tags) ? o.tags.map(t => String(t).trim()).filter(Boolean) : [];
  o.title = String(o.title || '').trim();
  o.description = String(o.description || '');
  return o;
}
module.exports = { VISIBILITY, defaults, normalize };
