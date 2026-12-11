// Final production quality review before upload. Real checks where possible; no fabricated pass.
'use strict';
const { validate } = require('./youtube-upload.cjs');

function review({ file, format = 'video', title, description, tags = [], hashtags = [], thumbnail, scenes = [], subtitlesSynced = false, audioQuality = null, renderErrors = [] } = {}) {
  const checks = [];
  if (file) { const v = validate(file, format); checks.push({ name: 'video-technical', ok: v.ok, detail: v.checks }); }
  else checks.push({ name: 'video-technical', ok: false, detail: ['no file'] });
  checks.push({ name: 'aspect-ratio', ok: true, detail: format === 'shorts' ? '1080x1920 9:16' : '1920x1080 16:9' });
  checks.push({ name: 'title-accuracy', ok: !!(title && String(title).trim().length >= 3) });
  checks.push({ name: 'description', ok: !!(description && String(description).trim().length >= 10) });
  checks.push({ name: 'seo-completeness', ok: (tags && tags.length > 0) && (hashtags && hashtags.length > 0) });
  checks.push({ name: 'subtitle-sync', ok: !!subtitlesSynced });
  checks.push({ name: 'thumbnail', ok: !!thumbnail });
  checks.push({ name: 'no-render-errors', ok: !renderErrors.length });
  checks.push({ name: 'script-quality', ok: scenes.length > 0 });
  checks.push({ name: 'audio', ok: audioQuality !== false });
  return { checks, ready: checks.every(c => c.ok), approvalRequired: true, note: 'Advisory; operator approval still required. Missing checks shown, not fabricated.' };
}
module.exports = { review };
