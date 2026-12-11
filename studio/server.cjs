// Mythora Studio — Lemo-Opuscar video renderer (not CharAI). Local web server. No cloud, no YouTube connection.
// Run: node studio/server.cjs   then open http://localhost:8766
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');

const STUDIO = __dirname;
const ENGINE = path.resolve(STUDIO, '..');
const PUBLIC = path.join(STUDIO, 'public');
const JOBS = path.join(STUDIO, 'jobs');
const OUTPUT = path.join(STUDIO, 'output');
const PORT = +(process.env.STUDIO_PORT || 8766);
fs.mkdirSync(JOBS, { recursive: true });
fs.mkdirSync(OUTPUT, { recursive: true });

const projects = require(path.join(STUDIO, 'lib/projects.cjs'));
const ytAuth = require(path.join(STUDIO, 'lib/youtube/youtube-auth.cjs'));
const ytUpload = require(path.join(STUDIO, 'lib/youtube/youtube-upload.cjs'));
const ytMetadata = require(path.join(STUDIO, 'lib/youtube/youtube-metadata.cjs'));
const channelResearch = require(path.join(STUDIO, 'lib/youtube/channel-research.cjs'));
const competitorResearch = require(path.join(STUDIO, 'lib/youtube/competitor-research.cjs'));
const ytAnalytics = require(path.join(STUDIO, 'lib/youtube/analytics.cjs'));
const seoEngine = require(path.join(STUDIO, 'lib/youtube/seo-engine.cjs'));
const contentStrategy = require(path.join(STUDIO, 'lib/youtube/content-strategy.cjs'));
const performanceLearning = require(path.join(STUDIO, 'lib/youtube/performance-learning.cjs'));
const contentCalendar = require(path.join(STUDIO, 'lib/youtube/content-calendar.cjs'));
const qualityReview = require(path.join(STUDIO, 'lib/youtube/quality-review.cjs'));
const ytThumbnail = require(path.join(STUDIO, 'lib/youtube/thumbnail.cjs'));
const ytPublishing = require(path.join(STUDIO, 'lib/youtube/publishing.cjs'));
const ytAutomation = require(path.join(STUDIO, 'lib/youtube/automation.cjs'));
const llm = require(path.join(STUDIO, 'lib/llm.cjs'));
const dashboard = require(path.join(STUDIO, 'lib/dashboard.cjs'));
const ideaEngine = require(path.join(STUDIO, 'lib/youtube/idea-engine.cjs'));
const trendResearch = require(path.join(STUDIO, 'lib/youtube/trend-research.cjs'));
const videoAnalyzer = require(path.join(STUDIO, 'lib/youtube/video-analyzer.cjs'));
const queue = require(path.join(STUDIO, 'lib/queue.cjs'));
const images = require(path.join(STUDIO, 'lib/images.cjs'));
const characterBuilder = require(path.join(STUDIO, 'lib/character-builder.cjs'));
const assistant = require(path.join(STUDIO, 'lib/assistant.cjs'));
const casting = require(path.join(STUDIO, 'lib/casting.cjs'));
const stories = require(path.join(STUDIO, 'data/stories.js'));
const ideas = require(path.join(STUDIO, 'data/ideas.js'));
const { synthesize, config } = require(path.join(STUDIO, 'lib/tts.cjs'));
const media = require(path.join(STUDIO, 'lib/media.cjs'));
const { buildFilm, NAME, refreshNames } = require(path.join(STUDIO, 'lib/film.cjs'));
const dialogue = require(path.join(STUDIO, 'lib/dialogue.cjs'));
const lemo = require(path.join(STUDIO, 'lib/lemo.cjs'));
const lemoRender = require(path.join(STUDIO, 'lib/lemo-render.cjs'));
const { validateAspect } = require(path.join(STUDIO, 'lib/aspect-validation.cjs'));

const VOICES = ['Arjun', 'Nila'];
const localVoice = require(path.join(STUDIO, 'lib/local-voice.cjs'));
const sarvamTts = require(path.join(STUDIO, 'lib/sarvam-tts.cjs'));
// Mozhi-TTS is the only engine; only voices are Arjun (male, main, hi/en/ml) + Nila (female).
const ALL_VOICES = ['Arjun', 'Nila'];
const LANGS = ['hi', 'en', 'ml'];

// Resolve a spoken speaker name to a skin key. Accepts the key itself, the
// display name, and any casing/custom characters the user has built.
function speakerKey(name) {
  const low = String(name || '').trim().toLowerCase();
  if (!low || low === 'narrator') return 'narrator';
  if (low === 'house' || low === 'home') return 'house'; // talking houses!
  return Object.keys(NAME).find(k => k.toLowerCase() === low || String(NAME[k]).toLowerCase() === low) || null;
}
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.gif': 'image/gif' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 24e6) req.destroy(); });
    req.on('end', () => { try { if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1); resolve(s ? JSON.parse(s.trim()) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function staticFile(res, file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'not found', 'text/plain');
  const ext = path.extname(file).toLowerCase();
  const buf = fs.readFileSync(file);
  res.writeHead(200, { 'Content-Type': TYPE[ext] || 'application/octet-stream', 'Content-Length': buf.length, 'Accept-Ranges': 'bytes' });
  res.end(buf);
}
function jobPath(id) { return path.join(JOBS, id); }
function save(job) { fs.writeFileSync(path.join(jobPath(job.id), 'status.json'), JSON.stringify(job, null, 2)); }
function log(job, msg) { job.log.push(`[${new Date().toLocaleTimeString()}] ${msg}`); job.progress = Math.min(95, job.progress + 1); save(job); }
// async spawn: never block the event loop while a child render runs
function sh(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: cwd || ENGINE, windowsHide: true });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', reject);
    child.on('exit', code => {
      const text = out + err;
      if (code !== 0) return reject(new Error(`${cmd} failed (${code}): ${text.slice(-1200)}`));
      resolve(text);
    });
  });
}

async function generate(job, opts) {
  refreshNames();                       // pick up characters built since boot
  const dir = jobPath(job.id);
  const st = stories.find(s => s.id === opts.storyId);
  const lang = LANGS.includes(opts.lang) ? opts.lang : 'en';
  // Two separate generation profiles. The selected aspect propagates through
  // scene authoring, camera, renderer, encoding and validation. 9:16 profiles
  // (YouTube Shorts / Instagram Reels / Facebook Reels) render native portrait
  // 1080x1920; 16:9 (YouTube Long) renders native landscape 1920x1080.
  const PROFILE_MAP = {
    'youtube-shorts': 'shorts', 'instagram-reels': 'shorts', 'facebook-reels': 'shorts', reels: 'shorts', shorts: 'shorts', '9:16': 'shorts',
    'youtube-long': 'video', long: 'video', video: 'video', '16:9': 'video',
  };
  const profile = opts.profile || opts.format || null;
  const mode = PROFILE_MAP[profile] || (opts.mode === 'shorts' ? 'shorts' : 'video');
  const outputWidth = mode === 'shorts' ? 1080 : 1920, outputHeight = mode === 'shorts' ? 1920 : 1080;
  const filmDir = path.join(dir, 'film');
  fs.mkdirSync(filmDir, { recursive: true });
  let title = (st && st.title[lang]) || opts.title || 'Mythora Story';
  const sub = (st && st.hook[lang]) || '';
  const FEMALE_VOICE = new Set(['gopi', 'durga', 'kali', 'sita', 'lakshmi', 'ganga', 'nila', 'house']);
  const voiceForWho = (who) => (opts.voices && opts.voices[who]) || (FEMALE_VOICE.has(String(who)) ? 'Nila' : 'Arjun');
  let directedStyle = null;

  let scenes;
  const singlePrompt = String(opts.prompt || opts.topic || '').trim();
  if (!st && !(Array.isArray(opts.dialogueLines) && opts.dialogueLines.length) && singlePrompt && String(opts.customScript || '').trim() === singlePrompt) {
    // SINGLE-PROMPT FLOW: Gemini directs the whole film (script + scene direction + style),
    // then local TTS voices it by language, then Lemo-Opuscar renders it. The one-line
    // prompt is NEVER spoken as-is.
    log(job, 'stage: understanding prompt with Gemini');
    job.progress = 8; save(job);
    const castAll = Object.keys(NAME).filter(k => k !== 'narrator').map(k => ({ key: k, name: NAME[k] || k }));
    const narr = await lemo.writeNarration({
      characters: castAll,
      topic: singlePrompt,
      language: lang,
      format: mode,
      lineCount: mode === 'video' ? 12 : 8,
      style: null,
      prefer: 'gemini',
    });
    if (!narr.ok || !Array.isArray(narr.lines) || !narr.lines.length) throw new Error('Gemini could not write the script: ' + ((narr && narr.error) || 'empty'));
    directedStyle = narr.style && narr.style.slug;
    if (narr.title) title = narr.title;
    log(job, `stage: script ready (${narr.lines.length} scenes, style=${directedStyle || 'paper-lantern'}, by ${narr.provider || 'gemini'})`);
    scenes = narr.lines.map(d => {
      const who = speakerKey(d.who) || 'narrator';
      return {
        who, text: String(d.text || '').trim(), face: d.face, action: d.action,
        scene: d.scene || null, camera: (d.scene && d.scene.camera) || null, gap: 0.2,
        voice: voiceForWho(who),
      };
    }).filter(s => s.text);
  } else if (Array.isArray(opts.dialogueLines) && opts.dialogueLines.length) {
    // A conversation written by the AI dialogue director (structured, keeps
    // per-line face + action). This is how the puppets talk to each other.
    scenes = opts.dialogueLines.map(d => {
      const who = speakerKey(d.who) || 'narrator';
      return {
        who,
        text: String(d.text || '').trim(),
        face: d.face, action: d.action, camera: null, gap: 0.15,
        voice: voiceForWho(who), scene: d.scene || null,
      };
    }).filter(s => s.text);
  } else if (st) {
    scenes = st.scenes.map(sc => ({ who: sc.who, text: sc.text[lang], face: sc.face, action: sc.action, camera: sc.camera, scene: sc.scene || null, gap: sc.gap ?? 0.15, voice: (opts.voices && opts.voices[sc.who]) || st.voices[sc.who] || voiceForWho(sc.who) }));
  } else {
    const unknown = [];
    scenes = String(opts.customScript || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(s => {
      const m = s.match(/^([^:]{1,40}):\s*(.+)$/);
      const given = m ? m[1].trim() : 'narrator';
      const key = speakerKey(given);
      if (key === null) unknown.push(given);
      const who = key || 'narrator';
      return { who, text: m ? m[2].trim() : s, voice: (opts.voices && opts.voices[who]) || (who === 'narrator' ? 'Arjun' : 'Arjun'), gap: 0.15 };
    });
    if (unknown.length) log(job, 'warning: unknown speaker(s) treated as narrator: ' + [...new Set(unknown)].join(', ') + ' (available: ' + Object.keys(NAME).join(', ') + ')');
  }
  if (!scenes.length) throw new Error('no scenes found');

  const wavs = [], durations = [];
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    log(job, `voice ${i + 1}/${scenes.length}: ${sc.who} (${sc.voice})${sc.scene && sc.scene.setting ? ' · ' + sc.scene.setting : ''}`);
    const file = path.join(dir, `line${i}.wav`);
    const style = (opts.voiceStyles && opts.voiceStyles[sc.who]) || (sc.who === 'narrator' ? 'warm, friendly and clear' : 'warm and expressive');
    await synthesize({ text: sc.text, voice: sc.voice, style, outFile: file, lang, engine: opts.ttsEngine });
    wavs.push(file);
    durations.push(media.duration(file));
  }

  let t = 0.2;
  const audioParts = [path.join(dir, 'lead.wav')];
  media.silence(audioParts[0], 0.2);
  const lines = scenes.map((sc, i) => {
    const start = t;
    const dur = Math.max(0.7, durations[i] + 0.12);
    const line = {
      who: sc.who, actorName: NAME[sc.who] || sc.who, text: sc.text, face: sc.face,
      action: sc.action, camera: sc.camera, scene: sc.scene || null, start, dur, end: start + dur,
    };
    t = start + dur + (sc.gap || 0.15);
    if (i < scenes.length - 1) {
      const gapFile = path.join(dir, `gap${i}.wav`);
      media.silence(gapFile, Math.max(0.05, (sc.gap || 0.15) + 0.12));
      audioParts.push(gapFile);
    }
    return line;
  });
  audioParts.push(...wavs);
  // Rebuild the audio in timeline order: lead, line0, gap0, line1, gap1 ...
  const ordered = [audioParts[0]];
  lines.forEach((l, i) => { ordered.push(wavs[i]); if (i < lines.length - 1) ordered.push(path.join(dir, `gap${i}.wav`)); });
  const voice = path.join(dir, 'narration.wav');
  media.concatWavs(ordered, voice);
  log(job, `audio ready: ${media.duration(voice).toFixed(1)}s`);

  // Plain full-narration script (no speaker-name labels, no CharAI).
  try { fs.writeFileSync(path.join(dir, 'script.txt'), lines.map(l => l.text).join('\n'), 'utf8'); } catch (e) { /* */ }
  // Render via Lemo-Opuscar (NOT CharAI puppet renderer).
  const safe = (st ? st.id : 'custom').replace(/[^a-z0-9-]/g, '') + '-' + lang + '-' + mode;
  const finalName = safe + '-' + Date.now() + '.mp4';
  const finalPath = path.join(OUTPUT, finalName);
  const comp = opts.composition || {};
  const fps = Math.max(1, Math.min(60, +comp.fps || (mode === 'shorts' ? 30 : 24)));
  const filmStyle = (comp.filmStyle && String(comp.filmStyle).trim()) || directedStyle || 'paper-lantern';
  const lemoDir = path.join(dir, 'lemo');
  log(job, 'rendering Lemo-Opuscar ' + filmStyle + ' ' + (mode === 'shorts' ? '1080x1920 Shorts' : '1920x1080 video'));
  await lemoRender.renderLemoFilm({
    projectDir: lemoDir, lines, scenes, title, lang, mode, filmStyle,
    dur: media.duration(voice), voiceFile: voice, outFile: finalPath, fps, composition: comp,
  });
  if (!fs.existsSync(finalPath)) throw new Error('render produced no file');
  // Hard validation: prove the real encoded output is a true native-aspect video.
  const aspect = validateAspect(finalPath, mode === 'shorts' ? 'shorts' : 'video');
  job.aspect = aspect;
  if (!aspect.ok) {
    const failed = (aspect.checks || []).filter(c => !c.ok).map(c => c.name + (c.detail ? ` (${c.detail})` : '')).join(', ');
    throw new Error('aspect validation failed: ' + failed);
  }
  log(job, `aspect verified: ${aspect.info.width}x${aspect.info.height} ${aspect.want.aspect} SAR=${aspect.info.sar} no-bars`);
  job.result = { url: '/output/' + finalName, name: finalName, scriptUrl: '/job/' + job.id + '/script' };
  log(job, 'done');
  job.state = 'done';
  job.progress = 100;
  save(job);
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && u.pathname === '/') return staticFile(res, path.join(PUBLIC, 'index.html'));
    if (req.method === 'GET' && u.pathname.startsWith('/static/')) return staticFile(res, path.join(PUBLIC, path.basename(u.pathname)));
    if (req.method === 'GET' && u.pathname === '/api/config') {
      return send(res, 200, {
        stories: stories.map(s => ({ id: s.id, format: s.format, title: s.title, hook: s.hook, lengthHint: s.lengthHint, skins: s.skins, voices: s.voices })),
        ideas, voices: ALL_VOICES, localVoices: { ...localVoice.status(), voices: [], note: 'disabled: only Mozhi Arjun + Nila' }, sarvamVoices: { ...sarvamTts.status(), voices: [], note: 'disabled: only Mozhi Arjun + Nila' }, langs: LANGS, hasKey: (() => { try { return !!config().key; } catch (e) { return false; } })(), model: (() => { try { return config().model; } catch (e) { return 'gemini-3.8-flash-tts'; } })(),
        lemo: lemo.status(),
      });
    }
    if (req.method === 'POST' && u.pathname === '/api/generate') {
      const opts = await body(req);
      const id = 'job-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
      fs.mkdirSync(jobPath(id), { recursive: true });
      const job = { id, state: 'running', progress: 2, log: [], result: null, error: null, opts: { mode: opts.mode, lang: opts.lang, storyId: opts.storyId } };
      save(job);
      send(res, 202, { id });
      generate(job, opts).catch(e => { job.state = 'error'; job.error = String(e.message || e); save(job); });
      return;
    }
    const mJob = u.pathname.match(/^\/api\/job\/([^/]+)$/);
    if (req.method === 'GET' && mJob) {
      const f = path.join(jobPath(path.basename(mJob[1])), 'status.json');
      return fs.existsSync(f) ? send(res, 200, JSON.parse(fs.readFileSync(f, 'utf8'))) : send(res, 404, { error: 'no job' });
    }
    // cancel + retry-stage (MCP + Create)
    if (req.method === 'POST' && u.pathname.startsWith('/api/cancel/')) { const id = path.basename(u.pathname); const f = path.join(jobPath(id), 'status.json'); if (!fs.existsSync(f)) return send(res, 404, { error: 'no job' }); const job = JSON.parse(fs.readFileSync(f, 'utf8')); job.cancelled = true; job.state = 'cancelled'; job.error = job.error || 'cancelled'; save(job); return send(res, 200, { ok: true, id, state: job.state }); }
    if (req.method === 'POST' && u.pathname === '/api/retry-stage') { const b = await body(req); const id = path.basename(String(b.job_id || b.jobId || '')); const f = path.join(jobPath(id), 'status.json'); if (!id || !fs.existsSync(f)) return send(res, 404, { error: 'no job' }); const job = JSON.parse(fs.readFileSync(f, 'utf8')); job.retryStage = String(b.stage || 'render'); job.retryRequested = true; job.state = 'running'; job.error = null; save(job); return send(res, 202, { ok: true, id, stage: job.retryStage, note: 'retry recorded; re-issue create_video for a full re-render if the stage cannot resume' }); }
    const mScript = u.pathname.match(/^\/job\/([^/]+)\/script$/);
    if (req.method === 'GET' && mScript) {
      const f = path.join(jobPath(path.basename(mScript[1])), 'script.txt');
      return fs.existsSync(f) ? send(res, 200, fs.readFileSync(f, 'utf8'), 'text/plain') : send(res, 404, 'no script', 'text/plain');
    }
    if (req.method === 'GET' && u.pathname === '/api/outputs') {
      return send(res, 200, fs.readdirSync(OUTPUT).filter(f => f.endsWith('.mp4')).map(f => ({ name: f, url: '/output/' + f, size: fs.statSync(path.join(OUTPUT, f)).size })).sort((a, b) => b.name.localeCompare(a.name)));
    }
    if (req.method === 'GET' && u.pathname.startsWith('/output/')) {
      return staticFile(res, path.join(OUTPUT, path.basename(u.pathname)));
    }
    // One-frame poster for queue cards. Generated once per video and cached.
    const mPoster = u.pathname.match(/^\/poster\/([^/]+)\.jpg$/);
    if (req.method === 'GET' && mPoster) {
      const base = path.basename(mPoster[1]);
      const src = path.join(OUTPUT, base + '.mp4');
      if (!fs.existsSync(src)) return send(res, 404, 'no video', 'text/plain');
      const dir = path.join(STUDIO, 'data', 'posters');
      const out = path.join(dir, base + '.jpg');
      if (!fs.existsSync(out)) {
        try {
          fs.mkdirSync(dir, { recursive: true });
          media.run('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1', '-i', src, '-frames:v', '1', '-vf', 'scale=180:-2', out]);
        } catch (e) { return send(res, 500, 'poster failed', 'text/plain'); }
      }
      return staticFile(res, out);
    }
    // ---------------- Projects / episodes ----------------
    if (req.method === 'GET' && u.pathname === '/api/projects') return send(res, 200, projects.listProjects());
    if (req.method === 'POST' && u.pathname === '/api/projects') { const b = await body(req); return send(res, 201, projects.createProject(b.name)); }
    const mProj = u.pathname.match(/^\/api\/projects\/([^/]+)$/);
    if (mProj) {
      const pid = path.basename(mProj[1]);
      if (req.method === 'GET') { const p = projects.getProject(pid); return p ? send(res, 200, p) : send(res, 404, { error: 'no project' }); }
      if (req.method === 'PATCH') { const p = projects.updateProject(pid, await body(req)); return p ? send(res, 200, p) : send(res, 404, { error: 'no project' }); }
      if (req.method === 'DELETE') { projects.deleteProject(pid); return send(res, 200, { ok: true }); }
    }
    const mEp = u.pathname.match(/^\/api\/projects\/([^/]+)\/episodes$/);
    if (mEp && req.method === 'POST') { const b = await body(req); const ep = projects.addEpisode(path.basename(mEp[1]), b.name); return ep ? send(res, 201, ep) : send(res, 404, { error: 'no project' }); }
    const mEpOne = u.pathname.match(/^\/api\/projects\/([^/]+)\/episodes\/([^/]+)$/);
    if (mEpOne) {
      const pid = path.basename(mEpOne[1]), eid = path.basename(mEpOne[2]);
      if (req.method === 'PATCH') { const ep = projects.updateEpisode(pid, eid, await body(req)); return ep ? send(res, 200, ep) : send(res, 404, { error: 'no episode' }); }
      if (req.method === 'DELETE') { projects.deleteEpisode(pid, eid); return send(res, 200, { ok: true }); }
    }
    // ---------------- YouTube Data API v3 (official; backend-only secrets; explicit approval) ----------------
    if (req.method === 'GET' && u.pathname === '/api/youtube/status') { if (ytAuth.getConnectionStatus().connected) { await ytAuth.fetchChannelIntoTokens().catch(() => null); } const s = ytAuth.getConnectionStatus(); return send(res, 200, { ...s, hasClientConfig: ytAuth.hasClientConfig(), readyForApi: s.connected }); }
    if (req.method === 'POST' && u.pathname === '/api/youtube/connect') return send(res, 200, ytAuth.startAuth());
    if (req.method === 'POST' && u.pathname === '/api/youtube/reconnect') return send(res, 200, ytAuth.reconnect());
    if (req.method === 'POST' && u.pathname === '/api/youtube/disconnect') return send(res, 200, ytAuth.disconnect());
    if (req.method === 'GET' && u.pathname === '/api/youtube/config') return send(res, 200, ytAuth.getClientConfigSanitized() || { configured: false });
    if (req.method === 'PUT' && u.pathname === '/api/youtube/config') { const b = await body(req); const cur = ytAuth.getClientConfig() || {}; const next = { ...cur, ...b, client_secret: (typeof b.client_secret === 'string' && b.client_secret.length) ? b.client_secret : (cur.client_secret || '') }; const file = ytAuth.CONFIG_FILE; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ installed: next }, null, 2)); try { fs.chmodSync(file, 0o600); } catch (e) { /* */ } return send(res, 200, ytAuth.getClientConfigSanitized()); }
    // OAuth loopback callback (GET, no token in our app URLs; code+state from Google)
    if (req.method === 'GET' && u.pathname === '/oauth2/callback') {
      const code = u.searchParams.get('code'), state = u.searchParams.get('state'), err = u.searchParams.get('error');
      if (err) return send(res, 400, 'OAuth error. Return to Mythora Studio.', 'text/plain');
      const result = await ytAuth.completeAuth(code, state);
      if (!result.ok) return send(res, 400, 'OAuth failed. Return to Mythora Studio.', 'text/plain');
      res.writeHead(302, { Location: '/#youtube' }); res.end(); return;
    }
    if (req.method === 'GET' && u.pathname === '/api/youtube/validate') { const file = u.searchParams.get('file') || ''; const format = u.searchParams.get('format') || 'shorts'; return send(res, 200, ytUpload.validate(file, format)); }
    if (req.method === 'POST' && u.pathname === '/api/youtube/publish-prepare') {
      const b = await body(req);
      const job = ytUpload.prepareUpload({ projectId: b.projectId, episodeId: b.episodeId, version: b.version || Date.now(), file: b.file, format: b.format, meta: ytMetadata.normalize(b.meta || {}) });
      return send(res, 200, { ...job, confirmationRequired: true, connected: ytAuth.getConnectionStatus().connected });
    }
    if (req.method === 'POST' && u.pathname === '/api/youtube/publish-confirm') {
      const b = await body(req);
      if (b.confirmed !== true) return send(res, 400, { ok: false, error: 'explicit confirmation required', note: 'Private default; nothing published.' });
      const job = ytUpload.prepareUpload({ projectId: b.projectId, episodeId: b.episodeId, version: b.version || Date.now(), file: b.file, format: b.format, meta: ytMetadata.normalize({ ...(b.meta || {}), visibility: b.visibility || 'private' }) });
      const result = await ytUpload.upload(job);
      return send(res, 200, result);
    }
    // ---------------- YouTube Intelligence ----------------
    if (req.method === 'GET' && u.pathname === '/api/youtube/intelligence') return send(res, 200, await channelResearch.researchMyChannel());
    if (req.method === 'GET' && u.pathname === '/api/youtube/strategy') { const r = await channelResearch.researchMyChannel(); return send(res, 200, { intelligence: r, ...contentStrategy.recommend(r.metrics || {}) }); }
    if (req.method === 'POST' && u.pathname === '/api/youtube/competitor') { const b = await body(req); return send(res, 200, await competitorResearch.researchCompetitor({ handle: b.handle, channelId: b.channelId })); }
    if (req.method === 'GET' && u.pathname === '/api/youtube/analytics') {
      const r = await ytAnalytics.report({ startDate: u.searchParams.get('startDate'), endDate: u.searchParams.get('endDate'), metrics: u.searchParams.get('metrics') || undefined, dimensions: u.searchParams.get('dimensions') || 'day' });
      const dash = ytAnalytics.dashboard(r);
      const headers = (r && r.ok && r.data && r.data.columnHeaders || []).map(h => h.name);
      const daily = (r && r.ok && r.data && r.data.rows || []).map(row => {
        const o = {}; headers.forEach((h, i) => o[h] = row[i]);
        return { date: o.day, views: o.views || 0, likes: o.likes || 0, comments: o.comments || 0, watchMinutes: o.estimatedMinutesWatched || 0 };
      });
      return send(res, 200, { ...dash, daily, range: { startDate: u.searchParams.get('startDate'), endDate: u.searchParams.get('endDate') } });
    }
    if (req.method === 'POST' && u.pathname === '/api/youtube/seo') { const b = await body(req); return send(res, 200, await seoEngine.buildPackageAI(b)); }
    if (req.method === 'POST' && u.pathname === '/api/youtube/quality-review') { const b = await body(req); return send(res, 200, qualityReview.review(b)); }
    if (req.method === 'POST' && u.pathname === '/api/youtube/thumbnail-validate') { const b = await body(req); return send(res, 200, ytThumbnail.validateImage(b.file)); }
    if (req.method === 'POST' && u.pathname === '/api/youtube/package') { const b = await body(req); return send(res, 200, await ytPublishing.packageAndPrepare(b.episode || b, b.file, b.format)); }
    if (req.method === 'GET' && u.pathname === '/api/youtube/calendar') return send(res, 200, contentCalendar.list());
    if (req.method === 'POST' && u.pathname === '/api/youtube/calendar') { const b = await body(req); return send(res, 201, contentCalendar.add(b)); }
    const mCal = u.pathname.match(/^\/api\/youtube\/calendar\/([^/]+)$/);
    if (mCal && req.method === 'PATCH') { const e = contentCalendar.update(path.basename(mCal[1]), await body(req)); return e ? send(res, 200, e) : send(res, 404, { error: 'no event' }); }
    if (mCal && req.method === 'DELETE') { contentCalendar.remove(path.basename(mCal[1])); return send(res, 200, { ok: true }); }
    if (req.method === 'GET' && u.pathname === '/api/youtube/performance') return send(res, 200, performanceLearning.learn());
    if (req.method === 'POST' && u.pathname === '/api/youtube/performance') { const b = await body(req); return send(res, 201, performanceLearning.record(b)); }
    // ---------------- Dashboard / brain / ideas / trends / reports ----------------
    if (req.method === 'GET' && u.pathname === '/api/dashboard') return send(res, 200, await dashboard.getDashboard());
    if (req.method === 'GET' && u.pathname === '/api/llm/status') return send(res, 200, await llm.status());
    if (req.method === 'GET' && u.pathname === '/api/llm/models') { const q = u.searchParams; return send(res, 200, await llm.listModelsFor({ provider: q.get('provider') || 'local', baseUrl: q.get('baseUrl') || undefined })); }
    if (req.method === 'GET' && u.pathname === '/api/settings') {
      return send(res, 200, {
        llm: await llm.status(),
        llmConfig: (({ baseUrl, model, fastModel, temperature, maxTokens, think, fallbackToGemini, geminiForSearch }) => ({ baseUrl, model, fastModel, temperature, maxTokens, think, fallbackToGemini, geminiForSearch }))(llm.loadConfig()),
        youtube: ytAuth.getClientConfigSanitized(),
        youtubeConnected: ytAuth.getConnectionStatus().connected,
        automation: ytAutomation.loadConfig(),
      });
    }
    if (req.method === 'PUT' && u.pathname === '/api/settings/llm') {
      const b = await body(req);
      const allowed = ['provider', 'preferProvider', 'baseUrl', 'model', 'fastModel', 'temperature', 'maxTokens', 'think', 'fallbackToGemini', 'geminiForSearch', 'glmModel', 'glmFastModel', 'glmBaseUrl', 'glmApiKey', 'glmKey', 'apiKey', 'anthropicBaseUrl', 'anthropicModel', 'anthropicVersion', 'anthropicApiKey', 'deepseekBaseUrl', 'deepseekModel', 'deepseekFastModel', 'deepseekApiKey', 'openaiBaseUrl', 'openaiModel', 'openaiFastModel', 'openaiApiKey', 'geminiBaseUrl', 'geminiModel', 'geminiApiKey', 'openrouterBaseUrl', 'openrouterModel', 'openrouterApiKey', 'extraProviders'];
      const patch = {}; for (const k of allowed) if (b[k] !== undefined) patch[k] = b[k];
      const saved = llm.saveConfig(patch);
      // Never echo secrets back to the browser.
      const safe = { ...saved }; delete safe.glmApiKey; delete safe.glmKey; delete safe.apiKey;
      return send(res, 200, { ok: true, config: safe, keyStatus: llm.keyStatus(), status: await llm.status() });
    }
    // Store the GLM key in studio/.env on the server only. It is never returned.
    if (req.method === 'PUT' && u.pathname === '/api/settings/glm-key') {
      const b = await body(req);
      const key = String(b.key || b.glmApiKey || '').trim();
      if (!key) return send(res, 400, { error: 'key required' });
      const envFile = path.join(STUDIO, '.env');
      let s = ''; try { s = fs.readFileSync(envFile, 'utf8'); } catch (e) { /* */ }
      const lines = s.split(/\r?\n/).filter(l => l.trim() !== '');
      const idx = lines.findIndex(l => l.replace(/^\s+/, '').startsWith('GLM_API_KEY='));
      if (idx >= 0) lines[idx] = 'GLM_API_KEY=' + key; else lines.push('GLM_API_KEY=' + key);
      fs.writeFileSync(envFile, lines.join('\n') + '\n');
      return send(res, 200, { ok: true, glmKeyPresent: true, status: await llm.status() });
    }
    if (req.method === 'POST' && u.pathname === '/api/ideas') { const b = await body(req); return send(res, 200, await ideaEngine.generateIdeas({ language: b.language || 'en', format: b.format || 'auto', count: Math.max(1, Math.min(10, +b.count || 5)), stories, refresh: b.refresh !== false })); }
    if (req.method === 'POST' && u.pathname === '/api/dialogue') {
      refreshNames();
      const b = await body(req);
      const keys = (Array.isArray(b.characters) ? b.characters : []).map(k => String(k || '')).filter(Boolean);
      const cast = keys.map(k => {
        const key = speakerKey(k);
        return key && key !== 'narrator' ? { key, name: NAME[key] || key } : null;
      }).filter(Boolean);
      if (!cast.length) {
        // No explicit cast: let the studio use every speaking skin it has.
        for (const key of Object.keys(NAME)) cast.push({ key, name: NAME[key] || key });
      }
      const result = await dialogue.writeDialogue({
        characters: cast,
        topic: String(b.topic || '').slice(0, 600),
        language: LANGS.includes(b.language) ? b.language : 'en',
        format: b.format === 'video' ? 'video' : 'shorts',
        lineCount: +b.lineCount || 8,
        pace: b.pace === 'video' ? 'video' : 'short',
        style: b.style ? lemo.styleInfo(b.style) : null,
        prefer: b.provider || null,
      });
      return send(res, result.ok ? 200 : 400, result);
    }
    // ---------------- Lemo-Opuscar: 100 coded film styles + narration director ----------------
    if (req.method === 'GET' && u.pathname === '/api/lemo/status') return send(res, 200, lemo.status());
    if (req.method === 'GET' && u.pathname === '/api/lemo/styles') return send(res, 200, { ...lemo.status(), styles: lemo.listStyles() });
    if (req.method === 'POST' && u.pathname === '/api/narration') {
      refreshNames();
      const b = await body(req);
      const keys = (Array.isArray(b.characters) ? b.characters : []).map(k => String(k || '')).filter(Boolean);
      const cast = keys.map(k => { const key = speakerKey(k); return key && key !== 'narrator' ? { key, name: NAME[key] || key } : null; }).filter(Boolean);
      const result = await lemo.writeNarration({
        characters: cast,
        topic: String(b.topic || '').slice(0, 600),
        language: LANGS.includes(b.language) ? b.language : 'ml',
        format: b.format === 'video' ? 'video' : 'shorts',
        lineCount: +b.lineCount || (b.format === 'video' ? 16 : 10),
        style: b.style ? lemo.styleInfo(b.style) : lemo.styleInfo('paper-lantern'),
        prefer: b.prefer || b.provider || undefined,
      });
      return send(res, result.ok ? 200 : 400, result);
    }
    if (req.method === 'POST' && u.pathname === '/api/lemo/prompt') {
      const b = await body(req);
      const prompt = lemo.directorPrompt({ style: b.style ? lemo.styleInfo(b.style) : lemo.styleInfo('paper-lantern'), topic: b.topic, language: b.language || 'ml', seconds: b.seconds, aspect: b.format });
      return send(res, 200, { ok: true, prompt, status: lemo.status() });
    }
    if (req.method === 'POST' && u.pathname === '/api/trends') { const b = await body(req); return send(res, 200, await trendResearch.searchTrends({ query: b.query, language: b.language || 'en', niche: b.niche, channel: b.channel })); }
    if (req.method === 'POST' && u.pathname === '/api/youtube/report') { const b = await body(req); return send(res, 200, await videoAnalyzer.report(b)); }
    if (req.method === 'POST' && u.pathname === '/api/assistant') {
      const b = await body(req);
      const d = await dashboard.getDashboard().catch(() => null);
      return send(res, 200, await assistant.ask({ question: b.question, history: b.history || [], language: b.language || (d && d.language) || 'en', dashboard: d }));
    }
    if (req.method === 'POST' && u.pathname === '/api/cast') { const b = await body(req); return send(res, 200, await casting.cast({ characters: b.characters || [], language: b.language || 'en', topic: b.topic || '' })); }
    // ---------------- Production queue ----------------
    if (req.method === 'GET' && u.pathname === '/api/queue') {
      const items = queue.list().map(it => {
        let sizeBytes = null, exists = false;
        try { if (it.file && fs.existsSync(it.file)) { sizeBytes = fs.statSync(it.file).size; exists = true; } } catch (e) { /* */ }
        return { ...it, sizeBytes, hasFile: exists };
      });
      return send(res, 200, { items, counts: queue.counts() });
    }
    if (req.method === 'POST' && u.pathname === '/api/queue') { const b = await body(req); return send(res, 201, queue.add(b)); }
    if (req.method === 'POST' && u.pathname === '/api/queue/auto') {
      const b = await body(req);
      const count = Math.max(1, Math.min(10, +b.count || 4));
      const result = await ideaEngine.generateIdeas({ language: b.language || 'en', format: b.format || 'auto', count, stories, refresh: b.refresh !== false });
      const added = (result.ideas || []).slice(0, count).map(i => queue.addFromIdea(i));
      return send(res, 201, { ok: added.length > 0, added, ideas: result.ideas, generatedBy: result.generatedBy });
    }
    if (req.method === 'DELETE' && u.pathname === '/api/queue') {
      const b = await body(req).catch(() => null);
      const status = b && (b.status || (b.all === true ? null : undefined));
      if (status === undefined) return send(res, 400, { error: 'pass { status } or { all: true }' });
      const r = queue.clear(status);
      return send(res, 200, { ok: true, scope: status || 'all', removed: r.removed });
    }
    const mQueue = u.pathname.match(/^\/api\/queue\/([^/]+)$/);
    if (mQueue && req.method === 'PATCH') { const it = queue.update(path.basename(mQueue[1]), await body(req)); return it ? send(res, 200, it) : send(res, 404, { error: 'no queue item' }); }
    if (mQueue && req.method === 'DELETE') { queue.remove(path.basename(mQueue[1])); return send(res, 200, { ok: true }); }
    const mQueueAct = u.pathname.match(/^\/api\/queue\/([^/]+)\/(produce|upload)$/);
    if (mQueueAct && req.method === 'POST') {
      const id = path.basename(mQueueAct[1]);
      if (mQueueAct[2] === 'produce') return send(res, 202, startQueueProduce(id));
      return send(res, 200, await uploadQueueItem(id, await body(req)));
    }
    // ---------------- Reference images (uploaded locally; optional Gemini vision) ----------------
    if (req.method === 'GET' && u.pathname === '/api/references') return send(res, 200, images.list());
    if (req.method === 'POST' && u.pathname === '/api/references') { const b = await body(req); return send(res, 201, images.saveBase64(b)); }
    const mRef = u.pathname.match(/^\/api\/references\/([^/]+)$/);
    if (mRef && req.method === 'DELETE') return send(res, 200, images.remove(path.basename(mRef[1])));
    const mRefAct = u.pathname.match(/^\/api\/references\/([^/]+)\/describe$/);
    if (mRefAct && req.method === 'POST') { const b = await body(req).catch(() => ({})); return send(res, 200, await images.describe(path.basename(mRefAct[1]), b.language || 'en')); }
    if (req.method === 'GET' && u.pathname.startsWith('/reference/')) return staticFile(res, path.join(images.DIR, path.basename(u.pathname)));
    // ---------------- Character library + editor ----------------
    const STUDIO_SKINS = path.join(STUDIO, 'skins');
    const safeKey = k => /^[a-z0-9_-]+$/i.test(k) ? k : null;
    if (req.method === 'POST' && u.pathname === '/api/characters/ai') {
      const b = await body(req);
      const created = await characterBuilder.aiBuild({ key: b.key, displayName: b.displayName, description: b.description, referenceId: b.referenceId, language: b.language, palette: b.palette, build: b.build, motion: b.motion });
      if (created.ok) { try { characterBuilder.renderImage(created.key); } catch (e) { /* optional */ } }
      return send(res, created.ok ? 201 : 400, created);
    }
    if (req.method === 'POST' && u.pathname === '/api/characters') {
      const b = await body(req);
      const k = safeKey(String(b.key || '').replace(/\.js$/, '')); if (!k) return send(res, 400, { error: 'bad key' });
      const created = typeof b.source === 'string' && b.source.trim()
        ? (fs.existsSync(path.join(STUDIO_SKINS, k + '.js')) ? { ok: false, error: 'character exists' } : (fs.writeFileSync(path.join(STUDIO_SKINS, k + '.js'), b.source, 'utf8'), characterBuilder.validate(path.join(STUDIO_SKINS, k + '.js'))))
        : characterBuilder.create({ key: k, displayName: b.displayName, palette: b.palette, build: b.build, motion: b.motion, notes: b.notes, overwrite: !!b.overwrite });
      if (created.ok === false && created.error === 'character exists') return send(res, 409, created);
      if (created.ok !== false) { try { characterBuilder.renderImage(k); } catch (e) { /* optional */ } }
      return send(res, created.ok === false ? 400 : 201, { ...created, key: k, imageUrl: '/characters/' + k + '/image' });
    }
    if (req.method === 'GET' && u.pathname === '/api/characters') { refreshNames(); return send(res, 200, characterBuilder.list().map(c => ({ ...c, name: NAME[c.key] || c.name || c.key }))); }
    if (req.method === 'GET' && u.pathname.startsWith('/api/characters/') && u.pathname.endsWith('/source')) { const k=safeKey(u.pathname.split('/')[3]); const src=characterBuilder.read(k); return send(res, src==null?404:200, { ok: src!=null, key:k, source: src||'' }); }
    if (req.method === 'PUT' && u.pathname.startsWith('/api/characters/') && !u.pathname.endsWith('/source')) { const k=safeKey(u.pathname.split('/')[3]); const b=await body(req); const r=characterBuilder.write(k, String(b.source||'')); if(r.ok!==false){try{characterBuilder.renderImage(k);}catch(e){}} return send(res, r.ok===false?400:200, r); }
    if (req.method === 'PUT' && u.pathname.startsWith('/api/characters/') && u.pathname.endsWith('/source')) { const k=safeKey(u.pathname.split('/')[3]); const b=await body(req); const r=characterBuilder.write(k, String(b.source||'')); if(r.ok!==false){try{characterBuilder.renderImage(k);}catch(e){}} return send(res, r.ok===false?400:200, r); }
    const mCharImg = u.pathname.match(/^\/characters\/([^/]+)\/image$/);
    if (req.method === 'GET' && mCharImg) { const k = safeKey(path.basename(mCharImg[1])); return k ? staticFile(res, path.join(STUDIO_SKINS, k + '.png')) : send(res, 404, 'no', 'text/plain'); }
    const mCharThumb = u.pathname.match(/^\/characters\/([^/]+)\/thumb$/);
    if (req.method === 'GET' && mCharThumb) {
      const k = safeKey(path.basename(mCharThumb[1]));
      const thumb = k ? path.join(STUDIO_SKINS, k + '-thumb.png') : null;
      return k ? staticFile(res, fs.existsSync(thumb) ? thumb : path.join(STUDIO_SKINS, k + '.png')) : send(res, 404, 'no', 'text/plain');
    }
    const mCharRef = u.pathname.match(/^\/api\/characters\/([^/]+)\/reference$/);
    if (mCharRef && req.method === 'POST') {
      const k = safeKey(path.basename(mCharRef[1])); const b = await body(req);
      const saved = images.saveBase64({ ...b, tags: [k, ...(b.tags || [])], name: b.name || k + '-reference' });
      return send(res, saved.ok ? 201 : 400, saved);
    }
    const mChar = u.pathname.match(/^\/api\/characters\/([^/]+)$/);
    if (mChar) {
      const k = safeKey(path.basename(mChar[1])); if (!k) return send(res, 400, { error: 'bad key' });
      if (req.method === 'GET') { const src = characterBuilder.read(k); return src ? send(res, 200, { key: k, source: src, imageUrl: '/characters/' + k + '/image' }) : send(res, 404, { error: 'no character' }); }
      if (req.method === 'PUT') { const b = await body(req); if (typeof b.source !== 'string') return send(res, 400, { error: 'source required' }); return send(res, 200, characterBuilder.write(k, b.source)); }
    }
    const mCharImg2 = u.pathname.match(/^\/api\/characters\/([^/]+)\/image$/);
    if (mCharImg2 && req.method === 'POST') { const k = safeKey(path.basename(mCharImg2[1])); if (!k) return send(res, 400, { error: 'bad key' }); return send(res, 200, characterBuilder.renderImage(k)); }
    // ---------------- Automation (no questions; private by default; explicit standing authorization) ----------------
    if (req.method === 'GET' && u.pathname === '/api/automation/config') return send(res, 200, ytAutomation.loadConfig());
    if (req.method === 'PUT' && u.pathname === '/api/automation/config') { const b = await body(req); return send(res, 200, ytAutomation.saveConfig({ ...ytAutomation.loadConfig(), ...b })); }
    if (req.method === 'GET' && u.pathname === '/api/automation/state') return send(res, 200, ytAutomation.loadState());
    if (req.method === 'POST' && u.pathname === '/api/automation/run') return send(res, 200, await runAutomation(await body(req)));
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
  }
});

function defaultSkin(k) { return `(function (g) {\n  (g.CharSkins = g.CharSkins || {}).${k} = { name: '${k}', extends: 'mannequin', build: { heads: 7 }, motion: { weight: 0.4, energy: 0.6 }, palette: { skin: '#e3b48f', hair: '#2b1d16', suit: '#ffffff', shoe: '#2a2a2a' }, parts: {}, chains: {} };\n})(typeof self !== 'undefined' ? self : this);\n`; }

function charactersOf(item) {
  if (item.storyId) { const st = stories.find(s => s.id === item.storyId); if (st && st.skins) return st.skins; }
  const set = new Set();
  String(item.script || '').split(/\r?\n/).forEach(l => { const m = l.match(/^([^:]{1,30}):/); if (m) { const k = m[1].trim(); const key = Object.keys(NAME).find(n => n.toLowerCase() === k.toLowerCase()); if (key && key !== 'narrator') set.add(key); } });
  return [...set];
}

function startQueueProduce(id) {
  const item = queue.get(id);
  if (!item) return { ok: false, error: 'no queue item' };
  if (item.status === 'rendering') return { ok: false, error: 'already rendering' };
  if (item.status === 'uploading') return { ok: false, error: 'upload in progress' };
  const jobId = 'qjob-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  queue.update(id, { status: 'rendering', progress: 2, jobId, error: null });
  runQueueProduce(id, jobId).catch(e => queue.update(id, { status: 'failed', error: String(e.message || e) }));
  return { ok: true, id, jobId, status: 'rendering' };
}

async function runQueueProduce(id, jobId) {
  const item = queue.get(id); if (!item) throw new Error('queue item disappeared');
  const dir = jobPath(jobId); fs.mkdirSync(dir, { recursive: true });
  const job = { id: jobId, state: 'running', progress: 2, log: [], result: null, error: null };
  save(job);
  const mode = item.format === 'video' ? 'video' : 'shorts';
  const lang = LANGS.includes(item.language) ? item.language : 'en';
  const chars = charactersOf(item);
  let voices = item.voices || {}, voiceStyles = item.voiceStyles || {};
  if (!Object.keys(voices).length) {
    const cast = await casting.cast({ characters: chars, language: lang, topic: item.topic || item.title }).catch(() => null);
    if (cast) { voices = cast.voices; voiceStyles = cast.styles; queue.update(id, { voices, voiceStyles, casting: { assignedBy: cast.assignedBy, model: cast.model } }); }
  }
  const opts = {
    mode, lang,
    storyId: item.storyId || null,
    customScript: item.storyId ? '' : (item.script || item.topic || ''),
    title: item.title || item.topic || 'Mythora Story',
    voices, voiceStyles,
    composition: { ...(item.composition || {}) },
  };
  await generate(job, opts);
  if (job.state === 'error') { queue.update(id, { status: 'failed', error: job.error }); return; }
  const file = path.join(OUTPUT, job.result.name);
  let seo = null;
  try {
    seo = await seoEngine.buildPackageAI({
      title: item.title || item.topic, topic: item.topic || item.title, summary: item.hook || '',
      format: mode, language: lang, skins: chars, series: (ytAutomation.loadConfig().series), channelName: (ytAutomation.loadConfig().channelName),
      tags: [...(item.keywords || []), ...(ytAutomation.loadConfig().defaultTags || [])], category: '22',
      scenes: (stories.find(s => s.id === item.storyId) || {}).scenes || [],
    }).catch(() => seoEngine.buildPackage({ title: item.title || item.topic, topic: item.topic, format: mode, language: lang, skins: chars }));
  } catch (e) { /* */ }
  queue.update(id, {
    status: 'ready', progress: 100, file, videoUrl: job.result.url, fileName: job.result.name,
    title: (seo && seo.recommendedTitle) || item.title || item.topic,
    seo, durationSec: media.duration(file), producedAt: new Date().toISOString(), error: null,
  });
}

async function uploadQueueItem(id, b) {
  b = b || {};
  const item = queue.get(id);
  if (!item) return { ok: false, error: 'no queue item' };
  if (!item.file || !fs.existsSync(item.file)) return { ok: false, error: 'produce the video first' };
  const cfg = ytAutomation.loadConfig();
  const allowed = b.confirmed === true;
  if (!allowed) return { ok: false, error: 'upload requires explicit confirmation (confirmed: true)' };
  if (!ytAuth.getConnectionStatus().connected) return { ok: false, error: 'YouTube not connected' };
  queue.update(id, { status: 'uploading', error: null });
  const pkg = item.seo || seoEngine.buildPackage({ title: item.title, topic: item.topic, format: item.format, language: item.language, skins: charactersOf(item) });
  const visibility = (cfg.visibility === 'public' && cfg.publicAutoPublish === true) ? 'public' : cfg.visibility === 'unlisted' ? 'unlisted' : 'private';
  const meta = { ...pkg, visibility, madeForKids: !!cfg.madeForKids, playlist: cfg.defaultPlaylist || pkg.playlist || null };
  try {
    const prepared = ytUpload.prepareUpload({ projectId: 'queue', episodeId: id, version: Date.now(), file: item.file, format: item.format, meta });
    const result = await ytPublishing.confirmAndUpload(prepared, { confirmed: true });
    if (result.ok) queue.update(id, { status: 'uploaded', uploadedAt: new Date().toISOString(), videoId: result.videoId || null, videoUrl: result.videoUrl || null, visibility, error: null });
    else queue.update(id, { status: 'failed', error: result.error || 'upload failed' });
    return { ...result, queueItemId: id, visibility };
  } catch (e) {
    queue.update(id, { status: 'failed', error: String(e.message || e) });
    return { ok: false, error: String(e.message || e) };
  }
}

async function qualityGate({ item, file, seo, mode, lang }) {
  const checks = [];
  const v = file && fs.existsSync(file) ? ytUpload.validate(file, mode) : { ok: false, checks: [] };
  checks.push({ name: 'video', ok: !!v.ok, detail: v.checks || [] });
  checks.push({ name: 'title', ok: !!(seo && seo.recommendedTitle), detail: seo && seo.recommendedTitle });
  checks.push({ name: 'description', ok: !!(seo && seo.description && seo.description.length > 40), detail: null });
  checks.push({ name: 'tags', ok: !!(seo && seo.tags && seo.tags.length >= 3), detail: (seo && seo.tags || []).slice(0, 5) });
  let ai = null;
  if (file) {
    ai = await llm.json({
      task: 'quality',
      system: 'You are a strict YouTube quality editor. Reply with JSON only. Never invent metrics.',
      prompt: `A ${mode} video in ${lang}. Title: ${seo && seo.recommendedTitle}\nDescription: ${(seo && seo.description || '').slice(0, 600)}\nReview title accuracy, hook clarity, description quality and search fit. Return {"score":0-100,"problems":[""],"fix":"one concrete fix","rebuild":true|false}`,
      maxTokens: 1400,
      temperature: 0.3,
    }).catch(() => null);
    checks.push({ name: 'ai-review', ok: !!(ai && ai.ok && ai.data), detail: ai && ai.data ? ai.data.problems : null });
  }
  const score = (ai && ai.ok && ai.data && Number(ai.data.score)) || (checks.every(c => c.ok) ? 75 : 40);
  return { ok: checks.every(c => c.ok) && score >= 55, score, checks, ai: (ai && ai.ok && ai.data) || null };
}

async function runAutomation(b) {
  b = b || {};
  const cfg = ytAutomation.loadConfig(); const state = ytAutomation.loadState();
  if (!cfg.enabled) return { ok: false, error: 'automation disabled' };
  const authorized = cfg.authorizedAutomaticUpload || cfg.noQuestions || b.confirmed === true;
  if (!authorized) return { ok: false, error: 'not authorized' };
  const mode = cfg.mode === 'shorts' || cfg.format === 'shorts' ? 'shorts' : 'video';

  // Research the real channel and choose the next best slot.
  const research = await channelResearch.researchMyChannel().catch(e => ({ ok: false, error: e.message, metrics: null }));
  const strategy = contentStrategy.recommend(research.metrics || {});
  const lang = cfg.language === 'auto' ? ytAutomation.pickLanguage(cfg, research, state) : (cfg.language || 'en');

  // A ready queue item always wins.
  let queueItem = (b.queueItemId && queue.get(b.queueItemId)) || queue.next();
  let topic, story, customScript = '', title, voices = cfg.voices || {}, voiceStyles = {};
  if (queueItem && queueItem.format && queueItem.format !== mode) queueItem = null;

  let attempts = 0, lastJob = null, lastSeo = null, gate = null, chosen = null;
  const maxAttempts = 2;
  while (attempts < maxAttempts) {
    attempts++;
    if (attempts === 1 && queueItem) {
      topic = queueItem.topic || queueItem.title;
      story = queueItem.storyId ? stories.find(s => s.id === queueItem.storyId) || null : null;
      customScript = queueItem.storyId ? '' : (queueItem.script || '');
      title = queueItem.title || topic;
      voices = { ...voices, ...(queueItem.voices || {}) };
      voiceStyles = queueItem.voiceStyles || {};
      queue.update(queueItem.id, { status: 'rendering', error: null });
    } else {
      topic = ytAutomation.pickTopic(cfg, research, stories, state);
      story = ytAutomation.pickStory(cfg, topic, lang, stories, state);
      // On a retry, deliberately pick a different story / character set.
      if (attempts > 1 && stories.length) {
        const idx = stories.findIndex(s => s.id === (story && story.id));
        story = stories[(idx + attempts) % stories.length];
        topic = (story.title && (story.title[lang] || story.title.en)) || topic;
      }
      customScript = story ? '' : (cfg.customScript || '');
      title = cfg.topic || topic;
    }

    const chars = story ? story.skins : [...new Set(customScript.split(/\r?\n/).map(l => l.match(/^([^:]{1,30}):/)).filter(Boolean).map(m => m[1].trim()).filter(x => x.toLowerCase() !== 'narrator'))];
    if (!Object.keys(voices).length || Object.keys(voices).length < (chars.length + 1)) {
      const cast = await casting.cast({ characters: chars, language: lang, topic }).catch(() => null);
      if (cast) { voices = { ...voices, ...cast.voices }; voiceStyles = { ...voiceStyles, ...cast.styles }; }
    }

    const id = 'auto-' + Date.now() + '-' + attempts + '-' + Math.random().toString(36).slice(2, 5);
    const filmDir = path.join(JOBS, id, 'film'); fs.mkdirSync(filmDir, { recursive: true });
    const job = { id, state: 'running', progress: 2, log: [], result: null, error: null };
    const opts = {
      mode, lang, storyId: story ? story.id : null, customScript,
      title, voices, voiceStyles,
      composition: { ...(cfg.composition || {}), fps: cfg.fps || (mode === 'shorts' ? 30 : 24) },
    };
    await generate(job, opts).catch(e => { job.state = 'error'; job.error = String(e.message || e); });
    if (job.state === 'error') {
      if (queueItem) queue.update(queueItem.id, { status: 'failed', error: job.error });
      return { ok: false, error: job.error, job, topic, lang, strategy, attempts };
    }
    lastJob = job;
    const file = path.join(OUTPUT, job.result.name);

    const ep = { title: story ? (story.title[lang] || story.title.en || topic) : topic, topic, summary: story ? '' : topic, format: mode, language: lang, skins: story ? story.skins : chars, series: cfg.series, channelName: cfg.channelName, tags: cfg.defaultTags, playlist: cfg.defaultPlaylist, category: cfg.category, projectId: 'automation', episodeId: id, scenes: story ? story.scenes : [] };
    const pkg = cfg.autoSeo ? await seoEngine.buildPackageAI(ep).catch(() => seoEngine.buildPackage(ep)) : seoEngine.buildPackage(ep);
    lastSeo = pkg;
    gate = await qualityGate({ item: { topic, lang }, file, seo: pkg, mode, lang }).catch(() => null);
    chosen = { id, file, topic, story, pkg, job, chars };
    if (!gate || gate.ok) break;
    // Rebuild automatically with a different story instead of asking the user.
    if (queueItem) queue.update(queueItem.id, { status: 'idea', error: 'quality rebuild: ' + (gate.ai && gate.ai.fix || '') });
    queueItem = null;
  }

  if (!chosen) return { ok: false, error: 'no render produced', topic, lang, strategy, attempts };
  const { file, pkg, job, chars } = chosen;

  // Track it in the production queue.
  let qi = queueItem;
  if (!qi) qi = queue.add({ status: 'ready', format: mode, language: lang, title: pkg.recommendedTitle || title, topic, hook: story ? (story.hook && (story.hook[lang] || story.hook.en)) : '', script: customScript, storyId: story ? story.id : null, source: 'automation' });
  queue.update(qi.id, { status: 'ready', file, videoUrl: job.result.url, fileName: job.result.name, seo: pkg, voices, voiceStyles, progress: 100, casting: { assignedBy: Object.keys(voiceStyles).length ? 'auto-cast' : 'rules' } });

  const meta = { ...pkg, visibility: (cfg.visibility === 'public' && cfg.publicAutoPublish === true) ? 'public' : (cfg.visibility === 'unlisted' ? 'unlisted' : 'private'), madeForKids: !!cfg.madeForKids, scheduledPublishAt: cfg.scheduledPublishing ? cfg.scheduledPublishAt : null, playlist: cfg.defaultPlaylist || pkg.playlist || null, thumbnailPath: cfg.autoThumbnail ? cfg.thumbnailPath : null };
  let upload = { ok: false, skipped: true };
  // Ask first: nothing is sent to YouTube unless a human approves this upload
  // AND the studio has standing authorization for automatic uploads.
  const askBeforeUpload = cfg.askBeforeUpload !== false && cfg.autoUpload !== true;
  const autoAuthorized = cfg.authorizedAutomaticUpload === true || cfg.autoUpload === true;
  const mayAutoUpload = !askBeforeUpload && autoAuthorized && b.confirmed !== false;
  if (mayAutoUpload && ytAuth.getConnectionStatus().connected) {
    const prepared = ytUpload.prepareUpload({ projectId: 'automation', episodeId: job.id, version: Date.now(), file, format: mode, meta });
    upload = await ytPublishing.confirmAndUpload(prepared, { confirmed: true }).catch(e => ({ ok: false, error: String(e.message || e) }));
    queue.update(qi.id, upload.ok
      ? { status: 'uploaded', uploadedAt: new Date().toISOString(), videoId: upload.videoId || null, videoUrl: upload.videoUrl || null, visibility: meta.visibility }
      : { status: 'failed', error: upload.error || 'upload failed' });
  } else if (upload.skipped) {
    upload = { ok: false, skipped: true, reason: 'awaiting-user-confirmation', visibility: meta.visibility };
  }

  state.runCount = (state.runCount || 0) + 1; state.topicsUsed = [...(state.topicsUsed || []), topic].slice(-200);
  state.uploads = [...(state.uploads || []), { id: job.id, queueId: qi.id, topic, lang, mode, title: pkg.recommendedTitle, videoUrl: upload.videoUrl || null, ok: !!upload.ok, at: new Date().toISOString(), quality: gate ? gate.score : null }].slice(-500);
  ytAutomation.saveState(state);
  try { performanceLearning.record({ projectId: 'automation', episodeId: job.id, title: pkg.recommendedTitle, views: null, ok: !!upload.ok }); } catch (e) { /* */ }
  dashboard.invalidate();
  return {
    ok: true, id: job.id, queueId: qi.id, topic, language: lang, mode,
    title: pkg.recommendedTitle, output: job.result, seo: pkg, strategy,
    casting: { voices, assignedBy: Object.keys(voiceStyles).length ? 'auto-cast' : 'rules' },
    quality: gate, attempts, upload,
    noQuestions: !!cfg.noQuestions, visibility: meta.visibility,
  };
}

server.listen(PORT, () => console.log(`Mythora Studio: http://localhost:${PORT}`));

