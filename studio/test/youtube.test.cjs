'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../lib/youtube/youtube-auth.cjs');
const client = require('../lib/youtube/youtube-client.cjs');
const upload = require('../lib/youtube/youtube-upload.cjs');
const meta = require('../lib/youtube/youtube-metadata.cjs');
const status = require('../lib/youtube/youtube-status.cjs');

test('metadata defaults to private + safe', () => {
  const m = meta.normalize({ visibility: 'bogus', tags: ['a', ' b ', ''], title: '  Hi ' });
  assert.equal(m.visibility, 'private');
  assert.deepEqual(m.tags, ['a', 'b']);
  assert.equal(m.title, 'Hi');
  assert.equal(m.madeForKids, false);
});
test('status is sanitized (no tokens)', () => {
  const s = auth.getConnectionStatus();
  assert.ok(!('accessToken' in s) && !('refreshToken' in s) && !('clientSecret' in s));
  assert.ok(!('access_token' in s) && !('refresh_token' in s));
});
test('auth uses PKCE + state and never exposes secret in URL', () => {
  const r = auth.startAuth();
  assert.equal(r.ok, true);
  assert.ok(r.url.includes('code_challenge='));
  assert.ok(r.url.includes('code_challenge_method=S256'));
  assert.ok(r.url.includes('state='));
  assert.ok(!r.url.includes('client_secret'));
});
test('client does not invent endpoints when disconnected', async () => {
  const r = await client.request({ method: 'GET', url: 'anything' });
  assert.equal(r.ok, false);
});
test('upload is not published without connection + docs', async () => {
  const r = await upload.upload({ dedupeKey: 'x' });
  assert.equal(r.ok, false);
});
test('validate rejects missing file', () => {
  const v = upload.validate('nope.mp4', 'shorts');
  assert.equal(v.ok, false);
});
test('prepareUpload keeps private default + dedupe key + no upload', () => {
  const p = upload.prepareUpload({ projectId: 'p', episodeId: 'e', version: 1, file: 'x.mp4', format: 'shorts', meta: { visibility: 'public' } });
  assert.equal(p.metadata.visibility, 'public'); // editable
  assert.equal(p.uploaded, false);
  assert.equal(p.dedupeKey, 'p:e:1');
});
test('status model', () => { assert.ok(status.isState('uploading')); assert.ok(!status.isState('fake')); });
