// Publishing boundary. Operator approval + PRIVATE default. Wraps official upload.
'use strict';
const upload = require('./youtube-upload.cjs');
const seo = require('./seo-engine.cjs');

async function preparePublishing(job) { return upload.prepareUpload(job); }
async function confirmAndUpload(job, { confirmed } = {}, onProgress) {
  if (confirmed !== true) return { ok: false, error: 'explicit approval required', note: 'Private default; nothing published.' };
  const safe = { ...job, metadata: { ...(job.metadata || {}), visibility: (job.metadata && job.metadata.visibility) || 'private' } };
  return upload.upload(safe, onProgress);
}
async function packageAndPrepare(ep, file, format) { const pkg = await seo.buildPackageAI(ep); const job = upload.prepareUpload({ projectId: ep.projectId || 'local', episodeId: ep.episodeId || ep.id || 'episode', version: ep.version || Date.now(), file, format: format || ep.format, meta: pkg }); return { pkg, job, confirmationRequired: true, visibilityDefault: 'private' }; }
module.exports = { preparePublishing, confirmAndUpload, packageAndPrepare };
