// OpenCode scheduler entry. Calls the local Mythora Studio server; server must be running.
'use strict';
const BASE = process.env.MYTHORA_STUDIO_URL || 'http://localhost:8766';
(async () => {
  const res = await fetch(BASE + '/api/automation/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true, source: 'opencode-automation' }) });
  const json = await res.json();
  console.log(JSON.stringify({ ok: res.ok && json.ok, status: res.status, topic: json.topic, language: json.language, title: json.title, output: json.output, upload: json.upload && { ok: json.upload.ok, videoUrl: json.upload.videoUrl, error: json.upload.error }, visibility: json.visibility }, null, 2));
  if (!res.ok || json.ok === false) process.exitCode = 1;
})().catch(e => { console.error(String(e.message || e)); process.exit(1); });
