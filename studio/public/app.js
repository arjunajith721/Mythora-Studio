(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  const VOICES = ['Arjun', 'Nila'];
  const LANG = { hi: 'हिन्दी', en: 'English', ml: 'മലയാളം' };
  const LANG_SHORT = { hi: 'HI', en: 'EN', ml: 'ML' };
  const langTag = l => LANG_SHORT[l] || String(l || '').toUpperCase();
  const DEFAULT_VOICE = { narrator: 'Arjun', krishna: 'Arjun', gopi: 'Nila', hanuman: 'Arjun', shiva: 'Arjun', rama: 'Arjun', ganesha: 'Arjun', durga: 'Nila', kali: 'Nila', sita: 'Nila' };
  const VIEW_META = {
    dashboard: ['Dashboard', 'Your channel, your next move, ready to build.'],
    create: ['Create', 'Write, cast, compose and render a finished film.'],
    queue: ['Upload queue', 'Every video moves from idea to ready to uploaded.'],
    characters: ['Characters', 'Build new puppets with GLM and a reference image.'],
    intelligence: ['Intelligence', 'Web search, channel analysis, competitors and AI reports.'],
    analytics: ['Analytics', 'Real YouTube metrics only. Missing data stays missing.'],
    automation: ['Automation', 'Research, render, SEO and upload without asking.'],
    settings: ['Settings', 'Models, YouTube connection and local file paths.'],
  };

  const state = {
    view: 'dashboard', mode: 'shorts', lang: 'ml', source: 'ai',
    storyId: null, idea: null, voices: {}, voiceStyles: {}, config: null,
    storyMode: 'narration', filmStyle: 'paper-lantern', defaultVideoModel: 'lemo-opuscar', lemo: null, lemoStyles: [],
    dialogueLines: null, dialogueTitle: '',
    narrationLines: null, narrationTitle: '', narrationScript: '', castOverride: [],
    dashboard: null, ideas: [], queue: [], characters: [], references: [],
    settings: null, lastResult: null, generating: false, analyticsDays: 28,
    chat: [], charRefFile: null, charRefId: null, queueTimer: null, autoState: null,
  };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => n == null || !Number.isFinite(Number(n)) ? 'â€”' : Intl.NumberFormat('en', { notation: Math.abs(n) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(Number(n));
  const full = n => n == null || !Number.isFinite(Number(n)) ? 'â€”' : Intl.NumberFormat('en').format(Number(n));
  const dt = s => { if (!s) return 'â€”'; const d = new Date(s); return Number.isNaN(d.getTime()) ? String(s) : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  const ago = s => { if (!s) return ''; const ms = Date.now() - new Date(s).getTime(); if (!Number.isFinite(ms)) return ''; const m = Math.floor(ms / 60000); if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; const h = Math.floor(m / 60); if (h < 24) return h + 'h ago'; return Math.floor(h / 24) + 'd ago'; };

  async function api(path, opts = {}) {
    const init = { ...opts };
    if (init.body && typeof init.body !== 'string') { init.headers = { 'Content-Type': 'application/json', ...(init.headers || {}) }; init.body = JSON.stringify(init.body); }
    const res = await fetch(path, init);
    const text = await res.text();
    let json = null; try { json = text ? JSON.parse(text) : null; } catch (e) { json = { raw: text }; }
    if (!res.ok) throw new Error((json && (json.error || json.message)) || ('HTTP ' + res.status));
    return json;
  }
  function toast(msg, type = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + type; el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; el.style.transition = '.25s'; }, 3600);
    setTimeout(() => el.remove(), 3900);
  }
  function empty(text) { return `<div class="idea-empty">${esc(text)}</div>`; }
  const dur = s => {
    const n = Math.round(Number(s) || 0);
    if (!n) return '';
    const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), sec = n % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
  };
  const bytes = n => {
    const v = Number(n) || 0;
    if (!v) return '';
    return v >= 1024 * 1024 * 1024 ? (v / 1073741824).toFixed(2) + ' GB' : v >= 1024 * 1024 ? (v / 1048576).toFixed(1) + ' MB' : Math.round(v / 1024) + ' KB';
  };
  const day = iso => {
    if (!iso) return '';
    const d = new Date(iso); if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' · ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };

  // ---------------- navigation ----------------
  function navigate(view) {
    if (!VIEW_META[view]) return;
    state.view = view;
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    $$('.view').forEach(v => v.classList.add('hidden'));
    const el = document.getElementById('view-' + view); if (el) el.classList.remove('hidden');
    $('#view-title').textContent = VIEW_META[view][0];
    $('#view-sub').textContent = VIEW_META[view][1];
    $('#sidebar').classList.remove('open');
    if (view === 'dashboard') loadDashboard();
    if (view === 'create') { ensureCreate(); }
    if (view === 'queue') loadQueue();
    if (view === 'characters') { loadCharacters(); loadReferences(); }
    if (view === 'intelligence') loadIntel();
    if (view === 'analytics') loadAnalytics(state.analyticsDays);
    if (view === 'automation') loadAutomation();
    if (view === 'settings') loadSettings();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------------- dashboard ----------------
  async function loadDashboard() {
    try {
      const d = await api('/api/dashboard');
      state.dashboard = d;
      if (d.language) state.lang = d.language;
      renderDashboard();
    } catch (e) {
      $('#dash-greeting').textContent = 'Dashboard unavailable';
      toast('Could not load dashboard: ' + e.message, 'err');
    }
  }

  function renderDashboard() {
    const d = state.dashboard; if (!d) return;
    const h = new Date().getHours();
    $('#dash-greeting').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ' · live studio';
    const ch = d.channel || {};
    $('#dash-channel').innerHTML = ch.connected
      ? `<span class="channel-chip"><img src="${esc(ch.thumbnail || '')}" alt=""> <span><b>${esc(ch.name)}</b> · ${num(ch.subscriberCount)} subs</span></span><span class="channel-chip" title="${esc(LANG[d.language] || d.language || 'auto')}">${esc(langTag(d.language || 'auto'))} · home language</span>`
      : `<span class="channel-chip"><b>YouTube not connected</b></span>`;
    $('#kpi-subs').textContent = full(ch.subscriberCount);
    $('#kpi-subs-sub').textContent = ch.hiddenSubscriberCount ? 'hidden by channel' : 'live from YouTube';
    const totals = (d.analytics && d.analytics.summary && d.analytics.summary.totals) || {};
    $('#kpi-views').textContent = full(totals.views);
    $('#kpi-views-sub').textContent = d.analytics && d.analytics.ok ? 'YouTube Analytics API' : 'unavailable';
    $('#kpi-watch').textContent = full(totals.estimatedMinutesWatched);
    $('#kpi-videos').textContent = full(ch.videoCount);
    $('#kpi-videos-sub').textContent = ch.sampledVideos ? `${ch.sampledVideos} sampled uploads` : 'published';

    const daily = (d.analytics && d.analytics.daily) || [];
    $('#views-chart').innerHTML = svgChart(daily, 600, 220);
    $('#chart-pill').className = 'pill ' + (daily.length ? 'live' : '');
    $('#chart-pill').textContent = daily.length ? 'live' : 'no data';
    if (daily.length) {
      const sum = daily.reduce((a, b) => a + (b.views || 0), 0);
      const best = [...daily].sort((a, b) => (b.views || 0) - (a.views || 0))[0];
      $('#views-chart-foot').innerHTML = `<span><b>${full(sum)}</b> views in range</span><span>Best day <b>${esc(best.date)}</b> · ${full(best.views)}</span><span><b>${full(totals.subscribersGained)}</b> subscribers gained</span>`;
    } else {
      $('#views-chart-foot').innerHTML = '<span>Connect YouTube and run Analytics to see real trends.</span>';
    }

    const ideas = (d.ideas && d.ideas.items) || [];
    $('#dash-ideas').innerHTML = ideas.length ? ideas.slice(0, 4).map((idea, i) => ideaRow(idea, i + 1)).join('') : empty('No suggestions yet. Press Regenerate to let GLM study the channel.');
    $$('#dash-ideas [data-queue-idea]').forEach(b => b.addEventListener('click', () => queueIdea(ideas[+b.dataset.queueIdea])));
    $$('#dash-ideas [data-make-idea]').forEach(b => b.addEventListener('click', () => makeIdea(ideas[+b.dataset.makeIdea])));

    const q = d.queue || { items: [], counts: {} };
    $('#queue-pill').textContent = (q.counts && q.counts.total) || 0;
    $('#nav-queue').textContent = (q.counts && q.counts.total) || 0;
    $('#dash-queue').innerHTML = q.items && q.items.length ? q.items.slice(0, 5).map(miniQueueItem).join('') : empty('Queue empty. Generate ideas, then queue the best ones.');

    $('#dash-diagnosis').innerHTML = diagnosisHtml(d);

    const tops = (d.intelligence && d.intelligence.topVideos) || [];
    const recent = tops.slice(0, 4);
    $('#dash-recent').innerHTML = recent.length ? recent.map(v => `
      <div class="recent-item">
        <img src="${esc(v.thumbnailUrl || '')}" alt="">
        <div class="txt"><b>${esc(v.title)}</b><small>${full(v.viewCount)} views · ${dt(v.publishedAt)}</small></div>
        <a href="https://youtu.be/${esc(v.id)}" target="_blank" rel="noopener">open</a>
      </div>`).join('') : empty('No channel videos available yet.');

    const team = (d.llm && d.llm.team) || [];
    $('#dash-team').innerHTML = team.map(t => `
      <div class="team-card-line">
        <span class="role">${esc(t.role)}</span>
        <div><b>${esc(t.provider)} · ${esc(t.model || '')}</b><small>${t.ready ? 'ready' : 'offline'}</small></div>
        <span class="state ${t.ready ? 'on' : ''}">${t.ready ? 'â— online' : 'â—‹ offline'}</span>
      </div>`).join('');

    const dots = team.map(t => `<span class="team-dot ${t.ready ? 'on' : ''}"><i></i>${esc(t.provider)}</span>`).join('');
    $('#team-status').innerHTML = dots;

    const chMini = $('#sidebar-channel');
    chMini.innerHTML = `<span class="avatar">${ch.thumbnail ? `<img src="${esc(ch.thumbnail)}" alt="">` : 'M'}</span><span class="channel-meta"><b>${esc(ch.name || 'Not connected')}</b><small>${ch.connected ? num(ch.subscriberCount) + ' subscribers' : 'Connect YouTube'}</small></span>`;
    chMini.onclick = () => navigate('settings');
  }

  function ideaRow(idea, i) {
    return `<div class="idea-row">
      <span class="idea-num">${i}</span>
      <div class="idea-body">
        <b>${esc(idea.topic || idea.title)}</b>
        <p>${esc(idea.why || idea.hook || '')}</p>
        <div class="idea-actions">
          <span class="q-badge">${esc(String(idea.format || 'shorts').toUpperCase())}</span>
          <span class="q-badge" title="${esc(LANG[idea.language] || '')}">${esc(langTag(idea.language))}</span>
          <button class="chip-btn" data-queue-idea="${i - 1}">Queue</button>
          <button class="chip-btn" data-make-idea="${i - 1}">Build now</button>
        </div>
      </div>
    </div>`;
  }
  function miniQueueItem(it) {
    return `<div class="mini-item"><span class="dot ${esc(it.status)}"></span><b>${esc(it.title || it.topic)}</b><small>${esc(it.status)}</small></div>`;
  }
  function diagnosisHtml(d) {
    const rows = [];
    const m = (d.intelligence && d.intelligence.formatBreakdown) || null;
    if (m) rows.push(`<div class="diag-row"><i></i><div><b>${m.shorts >= m.longForm ? 'Shorts are your reach engine' : 'Long-form is your depth'}</b><div class="why">${m.shorts} Shorts vs ${m.longForm} long-form in the sampled uploads.</div></div></div>`);
    const recs = (d.strategy && d.strategy.recommendations) || [];
    recs.slice(0, 4).forEach(r => rows.push(`<div class="diag-row"><i></i><div><b>${esc(r.action)}</b><div class="why">${esc(r.reason || '')}</div></div></div>`));
    if (d.intelligence && d.intelligence.publishingFrequencyPerWeek != null) rows.push(`<div class="diag-row"><i></i><div><b>${d.intelligence.publishingFrequencyPerWeek} uploads / week</b><div class="why">Based on the sampled upload history.</div></div></div>`);
    if (!rows.length) rows.push(`<div class="diag-row"><i></i><div><b>Connect YouTube to unlock diagnosis</b><div class="why">Real channel metrics drive every recommendation.</div></div></div>`);
    return rows.join('');
  }

  function svgChart(daily, w, h) {
    const rows = (daily || []).filter(r => r && r.date);
    if (!rows.length) return `<div class="idea-empty">No analytics rows returned for this range.</div>`;
    const vals = rows.map(r => Number(r.views) || 0);
    const max = Math.max(1, ...vals);
    const padX = 10, padY = 16, base = h - padY;
    const step = (w - padX * 2) / Math.max(1, rows.length);
    const bw = Math.max(2, Math.min(26, step * 0.62));
    const grid = [0.25, 0.5, 0.75].map(p => `<line x1="${padX}" x2="${w - padX}" y1="${base - p * (h - padY * 2)}" y2="${base - p * (h - padY * 2)}" stroke="#1b1b20" stroke-width="1"/>`).join('');
    const bars = rows.map((r, i) => {
      const bh = Math.max(vals[i] ? 2 : 0, (vals[i] / max) * (h - padY * 2));
      const x = padX + i * step + (step - bw) / 2;
      return `<rect x="${x.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1.8" fill="url(#bar-${w})"><title>${esc(r.date)} · ${full(vals[i])} views</title></rect>`;
    }).join('');
    const label = (i, anchor) => rows[i] ? `<text x="${(padX + i * step + step / 2).toFixed(1)}" y="${h - 2}" fill="#6c6c76" font-size="9" text-anchor="${anchor}">${esc(String(rows[i].date).slice(5))}</text>` : '';
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Daily views chart">
      <defs><linearGradient id="bar-${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#ffffff" stop-opacity=".28"/></linearGradient></defs>
      ${grid}${bars}${label(0, 'start')}${label(Math.floor(rows.length / 2), 'middle')}${label(rows.length - 1, 'end')}
    </svg>`;
  }

  // ---------------- ideas / queue helpers ----------------
  async function queueIdea(idea) {
    if (!idea) return;
    try {
      await api('/api/queue', { method: 'POST', body: { status: 'idea', format: idea.format || 'shorts', language: idea.language || state.lang, title: idea.topic || idea.title, topic: idea.topic || idea.title, hook: idea.hook, why: idea.why, script: idea.script, storyId: idea.storyId || null, keywords: idea.keywords || [], source: idea.source || 'idea' } });
      toast('Queued: ' + (idea.topic || idea.title), 'ok');
      await loadDashboard();
      if (state.view === 'queue') loadQueue();
    } catch (e) { toast('Queue failed: ' + e.message, 'err'); }
  }
  function makeIdea(idea) {
    if (!idea) return;
    state.idea = idea; state.storyId = null; state.source = 'ai';
    state.mode = idea.format || state.mode;
    if (idea.language) state.lang = idea.language;
    syncCreateSegments();
    navigate('create');
    renderCreate();
  }

  async function regenerateIdeas() {
    const btn = $('#ideas-refresh'); if (btn) { btn.disabled = true; btn.textContent = 'Thinkingâ€¦'; }
    try {
      const r = await api('/api/ideas', { method: 'POST', body: { language: state.lang, format: 'auto', count: 6, refresh: true } });
      if (state.dashboard && state.dashboard.ideas) state.dashboard.ideas.items = r.ideas || [];
      state.ideas = r.ideas || state.ideas;
      renderDashboard();
      if (state.view === 'create') renderCreate();
      toast(`GLM generated ${r.ideas ? r.ideas.length : 0} ideas`, 'ok');
    } catch (e) { toast('Idea generation failed: ' + e.message, 'err'); }
    if (btn) { btn.disabled = false; btn.textContent = 'Regenerate'; }
  }

  // ---------------- create ----------------
  async function ensureCreate() {
    if (!state.config) { try { state.config = await api('/api/config'); } catch (e) { /* */ } }
    if (!state.lemoStyles.length) {
      try { const r = await api('/api/lemo/styles'); state.lemo = r; state.lemoStyles = r.styles || []; } catch (e) { /* */ }
    }
    if (!state.ideas.length && state.dashboard && state.dashboard.ideas) state.ideas = state.dashboard.ideas.items || [];
    if (!state.ideas.length) {
      try { const r = await api('/api/ideas', { method: 'POST', body: { language: state.lang, format: state.mode, count: 5, refresh: false } }); state.ideas = r.ideas || []; } catch (e) { /* */ }
    }
    populateStyleSelect();
    renderCreate();
    loadNextIdeas();
  }
  function syncCreateSegments() {
    $$('#create-mode .seg').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
    $$('#create-lang .seg').forEach(b => b.classList.toggle('active', b.dataset.lang === state.lang));
  }
  function renderCreate() {
    const $ = window.$;
    const pick = sel => [...document.querySelectorAll(sel)];
    pick('#create-mode .seg').forEach(b => b.classList.toggle('active', b.dataset.mode === state.mode));
    pick('#create-lang .seg').forEach(b => b.classList.toggle('active', b.dataset.lang === state.lang));
  }
  function renderCreateIdeas() {}
  function renderCreateStories() {
    const stories = (state.config && state.config.stories || []).filter(s => !s.format || s.format === state.mode);
    const el = $('#create-stories');
    el.innerHTML = stories.length ? stories.map(s => {
      const active = state.storyId === s.id ? ' active' : '';
      return `<button class="story${active}" data-story="${esc(s.id)}"><span class="badge">${esc(String(s.format || 'shorts').toUpperCase())}</span><div class="t">${esc(s.title[state.lang] || s.title.en || s.id)}</div><div class="h">${esc(s.hook[state.lang] || s.hook.en || '')}</div></button>`;
    }).join('') : empty('No stories in this format.');
    $$('#create-stories [data-story]').forEach(b => b.addEventListener('click', () => {
      const s = stories.find(x => x.id === b.dataset.story);
      state.storyId = s.id; state.idea = null; state.source = 'library';
      state.voices = { ...(s.voices || {}) }; state.voiceStyles = {};
      state.narrationLines = null; state.narrationScript = ''; state.castOverride = []; state.dialogueLines = null;
      renderCreate();
    }));
  }
  function currentCharacters() {
    if (state.storyId) { const s = (state.config && state.config.stories || []).find(x => x.id === state.storyId); return s ? s.skins : []; }
    if (state.idea) {
      if (state.idea.storyId) { const s = (state.config && state.config.stories || []).find(x => x.id === state.idea.storyId); if (s) return s.skins; }
      const set = new Set();
      String(state.idea.script || '').split(/\r?\n/).forEach(l => { const m = l.match(/^([^:]{1,30}):/); if (m) { const name = m[1].trim().toLowerCase(); if (name !== 'narrator') set.add(name); } });
      return [...set];
    }
    if (state.source === 'custom') {
      const set = new Set();
      String($('#create-script')?.value || '').split(/\r?\n/).forEach(l => { const m = l.match(/^([^:]{1,30}):/); if (m) { const name = m[1].trim().toLowerCase(); if (name !== 'narrator') set.add(name); } });
      return [...set];
    }
    return [];
  }
  
  // Only two voices: Arjun (main male, hi/en/ml) + Nila (female). Mozhi-TTS only.
  const LOCAL_POOL = { hi: ['Arjun', 'Nila'], ml: ['Arjun', 'Nila'], en: ['Arjun', 'Nila'] };
  const FEMALE = new Set(['gopi', 'durga', 'kali', 'nila', 'sita', 'ganga', 'lakshmi', 'house', 'nila']);
  function localVoiceForLang(lang, i = 0) { const pool = LOCAL_POOL[lang] || LOCAL_POOL.en; return pool[i % pool.length]; }
  function applyTtsEngine() {}
  function sarvamPoolForLang(lang) { return []; }
  function currentTtsEngine() { const sel = $('#tts-engine'); return sel ? sel.value : 'mozhi'; }

  function renderVoices() {}

  function voiceOptions() {
    return [
      { id: 'Arjun', label: 'Arjun · main male · HI/EN/ML' },
      { id: 'Nila', label: 'Nila · female · HI/EN/ML' },
    ];
  }
  function renderCreateSelected() {}
  function currentProfile() { const sel=document.querySelector('#create-profile'); const profile=sel?sel.value:'youtube-shorts'; const landscape=profile==='youtube-long'||state.mode==='video'; return landscape?'youtube-long':profile; }

  function sceneryComp() {
    const kinds = [...document.querySelectorAll('#scen-kinds option:checked')].map(o => o.value);
    const bg = [...document.querySelectorAll('#scen-bg option:checked')].map(o => o.value);
    const scene = $('#scen-scene') ? $('#scen-scene').value : 'auto';
    return {
      scene: scene === 'auto' ? undefined : scene,
      sceneryKinds: kinds.length ? kinds : undefined,
      backgroundCharacters: bg.length ? bg : undefined,
      backgroundScenery: $('#scen-scenery') ? $('#scen-scenery').checked : true,
      cameraMotion: $('#scen-cam') ? $('#scen-cam').checked : true,
      multipleAngles: $('#scen-cam') ? $('#scen-cam').checked : true,
      autoFraming: $('#scen-framing') ? $('#scen-framing').checked : true,
    };
  }

  function populateScenBg() {
    const sel = $('#scen-bg'); if (!sel) return;
    sel.innerHTML = (state.characters || []).map(c => '<option value="' + esc(c.key) + '">' + esc(c.name || c.key) + '</option>').join('');
  }
  function populateDlgChars() {
    const sel = $('#dlg-chars'); if (!sel) return;
    const chars = state.characters || [];
    const before = [...sel.selectedOptions].map(o => o.value);
    sel.innerHTML = chars.map(c => '<option value="' + esc(c.key) + '">' + esc(c.name || c.key) + '</option>').join('');
    const pick = before.length ? before : chars.slice(0, Math.min(2, chars.length)).map(c => c.key);
    [...sel.options].forEach(o => { o.selected = pick.includes(o.value); });
  }
  function narrationCast() {
    const sel = $('#narr-chars');
    return [...(sel ? sel.selectedOptions : [])].map(o => o.value);
  }
  function populateNarrChars() {
    const sel = $('#narr-chars'); if (!sel) return;
    const chars = state.characters || [];
    const before = [...sel.selectedOptions].map(o => o.value);
    const pick = before.length ? before : (state.castOverride && state.castOverride.length ? state.castOverride : chars.slice(0, Math.min(2, chars.length)).map(c => c.key));
    sel.innerHTML = chars.map(c => '<option value="' + esc(c.key) + '">' + esc(c.name || c.key) + '</option>').join('');
    [...sel.options].forEach(o => { o.selected = pick.includes(o.value); });
  }
  function renderLemo() {
    const s = state.lemo;
    const pill = $('#lemo-pill'), note = $('#lemo-note');
    if (!pill || !note) return;
    if (!s) { pill.textContent = 'checking'; note.textContent = 'Looking for the Lemo-Opuscar library…'; return; }
    pill.textContent = s.installed ? s.styleCount + ' styles' : 'not installed';
    pill.classList.toggle('live', !!s.installed);
    const bits = [];
    if (s.installed) bits.push('Library: ' + s.lib);
    bits.push(s.note || '');
    if (s.browser) bits.push('Renderer browser: ' + s.browser);
    else if (s.installed) bits.push('Renderer browser not found; set PLAYWRIGHT_CHROME to Chrome.');
    note.textContent = bits.filter(Boolean).join(' ');
  }
  function populateStyleSelect() {
    const sel = $('#film-style'); if (!sel) return;
    const filter = ($('#film-style-filter')?.value || '').toLowerCase().trim();
    const keep = state.filmStyle || sel.value || 'paper-lantern';
    const styles = (state.lemoStyles || []).filter(s => !filter || [s.en, s.slug, s.category, s.cn].join(' ').toLowerCase().includes(filter));
    const groups = new Map();
    for (const s of styles) { const cat = s.category || 'Other'; if (!groups.has(cat)) groups.set(cat, []); groups.get(cat).push(s); }
    let html = '';
    for (const cat of [...groups.keys()].sort()) {
      html += '<optgroup label="' + esc(cat) + '">' + groups.get(cat).map(s => '<option value="' + esc(s.slug) + '">' + esc(s.en) + '</option>').join('') + '</optgroup>';
    }
    sel.innerHTML = html;
    if (keep && [...sel.options].some(o => o.value === keep)) sel.value = keep;
    else if (keep) {
      const old = (state.lemoStyles || []).find(s => s.slug === keep);
      if (old) { sel.insertAdjacentHTML('afterbegin', '<option value="' + esc(old.slug) + '">' + esc(old.en) + ' (selected)</option>'); sel.value = keep; }
      else state.filmStyle = '';
    }
  }
  async function copyLemoPrompt() {
    const topic = ($('#narr-topic')?.value || $('#dlg-topic')?.value || '').trim();
    try {
      const r = await api('/api/lemo/prompt', { method: 'POST', body: { style: state.filmStyle || undefined, topic, language: state.lang, seconds: state.mode === 'shorts' ? 30 : 90, format: state.mode } });
      const prev = $('#narr-preview');
      if (prev) { prev.style.display = 'block'; prev.textContent = r.prompt; }
      try { await navigator.clipboard.writeText(r.prompt); toast('Lemo director prompt copied — paste it into OpenCode', 'ok'); }
      catch (e) { toast('Director prompt is shown in the AI narration box', 'ok'); }
    } catch (e) { toast('Could not build the Lemo prompt: ' + e.message, 'err'); }
  }
  async function generateNarration(thenFilm) {
    let characters = narrationCast();
    if (!characters.length) characters = (state.characters || []).slice(0, 2).map(c => c.key);
    const topic = ($('#narr-topic')?.value || '').trim();
    const lineCount = +($('#narr-lines')?.value || 10);
    const pace = $('#narr-pace')?.value || 'short';
    const lang = state.lang;
    const status = $('#narr-status'), btn = $('#narr-generate'), prev = $('#narr-preview'), use = $('#narr-use-script'), make = $('#narr-make');
    if (!topic) { toast('Write what the video is about', 'err'); return; }
    btn.disabled = true; if (status) status.textContent = 'Writing the narration…';
    try {
      const r = await api('/api/narration', { method: 'POST', body: { characters, topic, language: lang, format: state.mode, lineCount, pace, style: state.filmStyle || undefined } });
      if (!r.ok) throw new Error(r.error || 'could not write narration');
      state.narrationLines = r.lines || [];
      state.narrationTitle = r.title || '';
      state.narrationScript = r.script || (r.lines || []).map(l => l.text).join('\n');
      state.castOverride = characters.slice();
      state.dialogueLines = null;
      if (prev) { prev.style.display = 'block'; prev.textContent = state.narrationScript; }
      if (use) use.disabled = false;
      if (make) make.disabled = false;
      const styleLabel = r.style ? ' · style ' + r.style.en : '';
      if (status) status.textContent = 'Narration ready · ' + (r.lines || []).length + ' lines by ' + (r.provider || 'the team') + styleLabel + (r.error ? ' (' + r.error + ')' : '') + '.';
      toast('Narration written', 'ok');
      useNarrationAsScript();
      if (thenFilm) generateFilm();
    } catch (e) {
      if (status) status.textContent = 'Could not write: ' + e.message;
      toast(e.message, 'err');
    } finally { btn.disabled = false; }
  }
  function useNarrationAsScript() {
    const lines = state.narrationLines || [];
    if (!lines.length && !state.narrationScript) return;
    const text = state.narrationScript || lines.map(l => l.text).join('\n');
    const title = state.narrationTitle || 'A Mythora Story';
    state.idea = null; state.storyId = null; state.source = 'custom'; state.dialogueLines = null;
    renderCreate();
    const script = $('#create-script'); if (script) script.value = text;
    const titleEl = $('#create-title'); if (titleEl) titleEl.value = title;
    state.voices = {}; renderVoices(); renderCreateSelected();
    toast('Narration sent to My script — press Generate film', 'ok');
  }
  async function generateDialogue() {
    const sel = $('#dlg-chars');
    const characters = [...(sel ? sel.selectedOptions : [])].map(o => o.value);
    const topic = ($('#dlg-topic')?.value || '').trim();
    const pace = $('#dlg-pace')?.value || 'short';
    const lang = ($('#dlg-lang')?.value || state.lang);
    const lineCount = +($('#dlg-lines')?.value || 8);
    const status = $('#dlg-status'), btn = $('#dlg-generate'), prev = $('#dlg-preview');
    if (!characters.length) { toast('Pick at least one character', 'err'); return; }
    if (!topic) { toast('Write what they are talking about', 'err'); return; }
    btn.disabled = true; if (status) status.textContent = 'Writing the conversation…';
    try {
      const r = await api('/api/dialogue', { method: 'POST', body: { characters, topic, language: lang, format: state.mode, lineCount, pace, style: state.filmStyle || undefined } });
      if (!r.ok) throw new Error(r.error || 'could not write a conversation');
      state.dialogueLines = r.lines || null;
      state.dialogueTitle = r.title || '';
      state.castOverride = characters.slice();
      state.narrationLines = null; state.narrationScript = '';
      if (prev) { prev.style.display = 'block'; prev.textContent = r.script || (r.lines || []).map(l => l.who + ': ' + l.text).join('\n'); }
      const use = $('#dlg-use-script'); if (use) use.disabled = false;
      if (status) status.textContent = 'Conversation ready · ' + (r.lines || []).length + ' lines by ' + (r.provider || 'the team') + (r.error ? ' (' + r.error + ')' : '') + '.';
      toast('Conversation written', 'ok');
      useDialogueAsScript();
    } catch (e) {
      if (status) status.textContent = 'Could not write: ' + e.message;
      toast(e.message, 'err');
    } finally { btn.disabled = false; }
  }
  function useDialogueAsScript() {
    if (!state.dialogueLines || !state.dialogueLines.length) return;
    const text = state.dialogueLines.map(l => l.text).join('\n');
    const title = state.dialogueTitle || 'A Conversation';
    state.idea = null; state.storyId = null; state.source = 'custom';
    renderCreate();
    const script = $('#create-script'); if (script) script.value = text;
    const titleEl = $('#create-title'); if (titleEl) titleEl.value = title;
    state.voices = {}; renderVoices(); renderCreateSelected();
    toast('Conversation sent to My script — press Generate film', 'ok');
  }
  function readComposition() {
    return { ...sceneryComp(), cast: [], filmStyle: '', videoModel: 'lemo-opuscar',
      characterScale: 1.15, characterX: 640, characterSpacing: 90, cameraZoom: 1.08, cameraX: 640,
      subtitleFontSize: 56, subtitlePosition: 'bottom', safeArea: 11, fps: 30, autoFraming: true,
      cameraMotion: true, multipleAngles: true, backgroundScenery: true };
  }
  function wireComposition() {} {
    const pairs = [['#c-scale', '#c-scale-v', 2], ['#c-x', '#c-x-v', 0], ['#c-spacing', '#c-spacing-v', 0], ['#c-camzoom', '#c-camzoom-v', 2], ['#c-sub', '#c-sub-v', 0], ['#c-safe', '#c-safe-v', 0]];
    pairs.forEach(([inp, out, dp]) => { const el = $(inp), o = $(out); if (!el || !o) return; const sync = () => { o.textContent = (+el.value).toFixed(dp); }; el.addEventListener('input', sync); sync(); });
    $('#c-subpos')?.addEventListener('change', applyCompPreview);
    const zoom = $('#zoom'); const phone = $('#phone-preview');
    zoom?.addEventListener('input', () => { phone.style.transform = 'scale(' + (+zoom.value / 100) + ')'; });
    $('#preview-mode')?.addEventListener('change', e => { phone.classList.toggle('fit', e.target.value === 'fit'); phone.classList.toggle('phone', e.target.value === 'phone'); });
  }
  function applyCompPreview() {
    const sub = $('#comp-sub'); if (!sub) return;
    // Caption (subtitles are a separate overlay in the real film; not scaled by camera).
    sub.style.fontSize = (+($('#c-sub')?.value || 56)) * 0.24 + 'px';
    const safe = +($('#c-safe')?.value || 11);
    const pos = $('#c-subpos')?.value || 'bottom';
    sub.style.top = pos === 'top' ? safe + '%' : pos === 'center' ? '50%' : 'auto';
    sub.style.transform = pos === 'center' ? 'translateY(-50%)' : 'none';
    sub.style.bottom = pos === 'bottom' ? safe + '%' : 'auto';

    // Live puppet stage mirroring the real renderer: characters stand on the
    // ground line, spread by spacing around characterX on a 1280-wide stage,
    // scaled by characterScale, and the camera zooms around centre.
    const phone = $('#phone-preview'); if (!phone) return;
    phone.classList.toggle('aspect-landscape', currentProfile() === 'youtube-long');
    let stage = document.getElementById('comp-chars');
    if (!stage) { stage = document.createElement('div'); stage.id = 'comp-chars'; phone.insertBefore(stage, sub); }
    const scale = +($('#c-scale')?.value || 1.15);
    const cx = +($('#c-x')?.value || 640);
    const spacing = +($('#c-spacing')?.value || 90);
    const zoom = +($('#c-camzoom')?.value || 1.08);
    const keys = (currentCharacters().length ? currentCharacters() : (state.castOverride && state.castOverride.length ? state.castOverride : ['krishna', 'gopi'])).slice(0, 4);
    const n = keys.length;
    stage.style.transform = `scale(${zoom})`;
    stage.innerHTML = keys.map((k, i) => {
      const stageX = cx + (i - (n - 1) / 2) * spacing; // 1280-wide stage coordinate
      const leftPct = (stageX / 1280) * 100;
      const key = String(k).toLowerCase().replace(/[^a-z0-9_-]/g, '');
      return `<img src="/characters/${encodeURIComponent(key)}/image" alt="${esc(key)}" loading="lazy" style="left:${leftPct.toFixed(2)}%;height:${(42 * scale).toFixed(1)}%">`;
    }).join('');
  }

  async function autoCast() {
    try {
      const r = await api('/api/cast', { method: 'POST', body: { characters: currentCharacters(), language: state.lang, topic: state.idea ? state.idea.topic : (state.storyId || 'puppet story') } });
      state.voices = r.voices || {}; state.voiceStyles = r.styles || {};
      renderVoices();
      toast('Cast by ' + (r.assignedBy || 'team'), 'ok');
    } catch (e) { toast('Casting failed: ' + e.message, 'err'); }
  }

  function validateScriptSpeakers(text) {
    const known = new Set(['narrator']);
    for (const c of state.characters || []) {
      known.add(String(c.key || '').toLowerCase());
      known.add(String(c.name || '').toLowerCase());
    }
    const unknown = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      const i = line.indexOf(':');
      if (i <= 0) continue;
      const who = line.slice(0, i).trim();
      if (!who || known.has(who.toLowerCase())) continue;
      if (!unknown.some(u => u.toLowerCase() === who.toLowerCase())) unknown.push(who);
    }
    return { ok: unknown.length === 0, unknown, known: [...known].filter(x => x && x !== 'narrator') };
  }
  async function generateFilm() {
    if (state.generating) return;
    const input = document.getElementById('single-prompt') || document.getElementById('create-script');
    const prompt = (input && input.value ? input.value : (state.prompt || '')).trim();
    if (!prompt) { toast('Describe your video in one line', 'err'); return; }
    state.prompt = prompt;
    state.generating = true;
    const btn = document.getElementById('single-create') || document.getElementById('create-generate'); if (btn) btn.disabled = true;
    const progress = document.getElementById('progress-card'); if (progress) { progress.hidden = false; progress.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    const __rt2 = document.getElementById('retry-stage'); if (__rt2) __rt2.classList.add('hidden');
    renderStageTimeline({ state: 'running', log: ['stage: understanding prompt with Gemini'], progress: 2 });
    const createProg = document.getElementById('create-progress'); if (createProg) createProg.classList.remove('hidden');
    const result = document.getElementById('create-result'); if (result) result.classList.add('hidden');
    const log = document.getElementById('create-log'); if (log) log.textContent = '';
    const bar = document.getElementById('create-bar'); if (bar) bar.style.width = '2%';
    const pt = document.getElementById('create-progress-text'); if (pt) pt.textContent = 'Starting…';
    const payload = { prompt, customScript: prompt, title: prompt.slice(0, 60), mode: state.mode, profile: currentProfile(), lang: state.lang, ttsEngine: currentTtsEngine(), voices: {}, voiceStyles: {}, seriesMode: !!document.getElementById('series-mode')?.checked, composition: readComposition() };
    try { const r = await api('/api/generate', { method: 'POST', body: payload }); pollJob(r.id); }
    catch (e) { finishError(e.message); }
  }
  const CREATE_STAGES = [['prompt', 'Understanding your prompt'], ['script', 'Gemini writes script + scenes'], ['voice', 'Voices (Mozhi / Indic / Kokoro)'], ['render', 'Lemo-Opuscar scenes + render'], ['done', 'Ready']];
  function stageForJob(j) {
    if (j.state === 'done') return 'done';
    const txt = (j.log || []).join('\n').toLowerCase();
    if (/rendering|aspect verified|lemo-opuscar|film checked/.test(txt)) return 'render';
    if (/voice|audio ready/.test(txt)) return 'voice';
    if (/script ready|stage: script/.test(txt)) return 'voice';
    if (/understanding prompt|gemini/.test(txt)) return 'script';
    return 'prompt';
  }
  function renderStageTimeline(j) {
    const el = document.getElementById('progress-timeline'); if (!el) return;
    const cur = stageForJob(j || {});
    const order = CREATE_STAGES.map(s => s[0]);
    const curIdx = order.indexOf(cur);
    el.innerHTML = CREATE_STAGES.map((s, i) => {
      const mark = j && j.state === 'error' && i === curIdx ? '✗' : (i < curIdx || (j && j.state === 'done') ? '✓' : (i === curIdx ? '▶' : '○'));
      const cls = i === curIdx ? 'active' : (i < curIdx ? 'done' : '');
      return `<li class="${cls}">${mark} ${esc(s[1])}</li>`;
    }).join('');
    const sum = document.getElementById('progress-summary');
    if (sum) sum.textContent = j ? `${CREATE_STAGES[curIdx][1]} · ${j.progress || 0}%` : 'Ready.';
  }
  function pollJob(id) {
    state.currentJob = id;
    const timer = setInterval(async () => {
      try {
        const j = await api('/api/job/' + id);
        const bar = document.getElementById('create-bar'); if (bar) bar.style.width = (j.progress || 0) + '%';
        const pt = document.getElementById('create-progress-text'); if (pt) pt.textContent = (j.state === 'done' ? 'Done' : j.state === 'error' ? 'Failed' : 'Working…') + ' ' + (j.progress || 0) + '%';
        const lg = document.getElementById('create-log'); if (lg) lg.textContent = (j.log || []).slice(-16).join('\n') + (j.error ? '\nERROR: ' + j.error : '');
        renderStageTimeline(j);
        if (j.state === 'done') { clearInterval(timer); showResult(j.result); }
        else if (j.state === 'error' || j.state === 'cancelled') { clearInterval(timer); finishError(j.error || j.state); }
      } catch (e) { /* keep polling */ }
    }, 1100);
  }
  function showResult(res) {
    state.generating = false; const __b=document.getElementById('single-create'); if(__b) __b.disabled=false;
    const __r=document.getElementById('retry-stage'); if(__r) __r.classList.add('hidden');
    if (!res) return;
    state.lastResult = res;
    const box = document.getElementById('create-result'); if (box) box.classList.remove('hidden');
    const vid = document.getElementById('create-video'); if (vid && res.url) vid.src = res.url;
    const dl = document.getElementById('create-download'); if (dl && res.url) { dl.href = res.url; dl.setAttribute('download', res.name || ''); }
    const sl = document.getElementById('create-script-link'); if (sl && res.scriptUrl) sl.href = res.scriptUrl;
    const sum = document.getElementById('progress-summary'); if (sum) sum.textContent = 'Ready · ' + (res.name || '');
    toast('Film ready: ' + (res.name || ''), 'ok');
    loadNextIdeas();
  }
  function finishError(msg) {
    state.generating = false; const __b=document.getElementById('single-create'); if(__b) __b.disabled=false;
    state.failedStage = 'render';
    const pt = document.getElementById('create-progress-text'); if (pt) pt.textContent = 'Failed';
    const lg = document.getElementById('create-log'); if (lg) lg.textContent += '\nERROR: ' + msg;
    const rt = document.getElementById('retry-stage'); if (rt) rt.classList.remove('hidden');
    renderStageTimeline({ state: 'error', log: [msg], progress: 0 });
    toast('Render failed: ' + msg, 'err');
  }
  async function addResultToQueue() {
    const r = state.lastResult; if (!r) return;
    const title = (state.idea && (state.idea.topic || state.idea.title)) || (state.storyId ? ((state.config.stories.find(s => s.id === state.storyId) || {}).title || {}).en : '') || $('#create-title')?.value || r.name;
    try {
      await api('/api/queue', { method: 'POST', body: { status: 'ready', format: state.mode, language: state.lang, title, topic: title, file: 'D:\\engine\\studio\\output\\' + r.name, videoUrl: r.url, fileName: r.name, source: 'create' } });
      toast('Added to upload queue', 'ok');
    } catch (e) { toast('Could not add: ' + e.message, 'err'); }
  }

  
  async function loadNextIdeas() {
    const el = document.getElementById('next-ideas'); if (!el) return;
    try {
      const r = await api('/api/ideas', { method: 'POST', body: { language: state.lang, format: 'auto', count: 5, refresh: true } });
      const ideas = (r.ideas || []).slice(0, 5);
      state.nextIdeas = ideas;
      el.innerHTML = ideas.length ? ideas.map((i, n) => `<div class="story" data-idea-idx="${n}" role="button" tabindex="0"><div class="t">${esc(i.topic || i.title)}</div><button type="button" class="tiny-btn make-next">Make this next</button></div>`).join('') : '<div class="muted">No ideas.</div>';
      el.querySelectorAll('[data-idea-idx]').forEach(b => b.addEventListener('click', () => { const inp=document.getElementById('single-prompt'); if(inp){ inp.value = ideas[+b.dataset.ideaIdx].topic || ideas[+b.dataset.ideaIdx].title; } }));
      el.querySelectorAll('.make-next').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const idx=+b.closest('[data-idea-idx]').dataset.ideaIdx; const inp=document.getElementById('single-prompt'); if(inp) inp.value = ideas[idx].topic || ideas[idx].title; generateFilm(); }));
    } catch (e) { el.innerHTML = '<div class="muted">No ideas.</div>'; }
  }
  function renderNextIdeas() { loadNextIdeas(); }

  // ---------------- queue ----------------
  async function loadQueue() {
    try {
      const r = await api('/api/queue');
      state.queue = r.items || [];
      renderQueue(r.counts || {});
      const rendering = state.queue.some(x => x.status === 'rendering');
      if (rendering && !state.queueTimer) state.queueTimer = setInterval(loadQueue, 3500);
      if (!rendering && state.queueTimer) { clearInterval(state.queueTimer); state.queueTimer = null; }
    } catch (e) { toast('Queue unavailable: ' + e.message, 'err'); }
  }
  function renderQueue(counts) {
    $('#nav-queue').textContent = counts.total || 0;
    $('#queue-counts').innerHTML = ['idea', 'rendering', 'ready', 'uploaded', 'failed'].map(k => `<span class="qstat">${k}<b>${counts[k] || 0}</b></span>`).join('');
    const list = state.queue;
    $('#queue-list').innerHTML = list.length ? list.map((it, i) => {
      const actions = [];
      if (it.status === 'idea' || it.status === 'scripted' || it.status === 'failed') actions.push(`<button class="ghost-btn" data-qproduce="${esc(it.id)}">Produce</button>`);
      if (it.status === 'ready') {
        actions.push(`<button class="primary-btn" style="width:auto;padding:6px 9px" data-qupload="${esc(it.id)}">Upload</button>`);
        if (it.videoUrl) actions.push(`<a class="ghost-btn" href="${esc(it.videoUrl)}" target="_blank" rel="noopener">Play</a>`);
      }
      if (it.status === 'uploaded' && it.videoUrl) actions.push(`<a class="ghost-btn" href="${esc(it.videoUrl)}" target="_blank" rel="noopener">YouTube</a>`);
      actions.push(`<button class="ghost-btn danger" data-qdel="${esc(it.id)}">Remove</button>`);
      const base = String(it.fileName || it.file || '').split(/[\\/]/).pop().replace(/\.mp4$/i, '');
      const wide = it.format === 'video';
      const poster = it.hasFile && base ? `/poster/${encodeURIComponent(base)}.jpg` : '';
      const meta = [
        wide ? '16:9' : '9:16',
        dur(it.durationSec),
        bytes(it.sizeBytes),
        it.visibility,
        it.status === 'uploaded' ? 'uploaded ' + day(it.uploadedAt) : it.producedAt ? 'produced ' + day(it.producedAt) : day(it.createdAt),
      ].filter(Boolean).join(' · ');
      return `<article class="q-item">
        <div class="q-index">${i + 1}</div>
        ${it.hasFile && base
          ? `<button class="q-poster${wide ? ' wide' : ''}" data-qplay="${esc(it.id)}" title="Play video"><img src="${poster}" alt="" loading="lazy"><span class="q-play">â–¶</span></button>`
          : `<div class="q-poster${wide ? ' wide' : ''} empty"><span>${wide ? '16:9' : '9:16'}</span></div>`}
        <div class="q-main">
          <b>${esc(it.title || it.topic || 'Untitled')}</b>
          <p class="q-meta">${esc(meta)}</p>
          <div class="q-badges"><span class="q-badge ${esc(it.status)}">${esc(it.status)}</span><span class="q-badge">${esc(String(it.format || '').toUpperCase())}</span><span class="q-badge" title="${esc(LANG[it.language] || '')}">${esc(langTag(it.language))}</span>${it.quality && it.quality.score ? `<span class="q-badge">quality ${it.quality.score}</span>` : ''}${it.videoId ? `<span class="q-badge id">${esc(it.videoId)}</span>` : ''}</div>
          ${it.status === 'rendering' ? `<div class="q-progress"><span style="width:${it.progress || 12}%"></span></div>` : ''}
          ${it.error ? `<p style="color:#ffb3b3">${esc(it.error)}</p>` : ''}
        </div>
        <div class="q-actions">${actions.join('')}</div>
      </article>`;
    }).join('') : empty('Queue is empty. Use Auto-fill to let the team generate a batch.');
    $$('#queue-list [data-qproduce]').forEach(b => b.addEventListener('click', () => produceQueue(b.dataset.qproduce)));
    $$('#queue-list [data-qupload]').forEach(b => b.addEventListener('click', () => uploadQueue(b.dataset.qupload)));
    $$('#queue-list [data-qdel]').forEach(b => b.addEventListener('click', () => removeQueue(b.dataset.qdel)));
    $$('#queue-list [data-qplay]').forEach(b => b.addEventListener('click', () => {
      const it = state.queue.find(x => x.id === b.dataset.qplay);
      if (it && it.videoUrl) window.open(it.videoUrl, '_blank', 'noopener');
    }));
  }
  async function produceQueue(id) {
    try { await api('/api/queue/' + id + '/produce', { method: 'POST', body: {} }); toast('Rendering started', 'ok'); loadQueue(); }
    catch (e) { toast('Produce failed: ' + e.message, 'err'); }
  }
  async function uploadQueue(id) {
    const it = state.queue.find(x => x.id === id);
    const name = it ? (it.title || it.topic || 'this video') : 'this video';
    const vis = 'Private';
    if (!window.confirm(`Upload "${name}" to YouTube?\n\nVisibility: ${vis}.\nNothing else is published. Continue?`)) return;
    try { toast('Uploading privatelyâ€¦'); const r = await api('/api/queue/' + id + '/upload', { method: 'POST', body: { confirmed: true } });
      toast(r.ok ? 'Uploaded: ' + (r.videoUrl || r.videoId || 'ok') : 'Upload failed: ' + (r.error || ''), r.ok ? 'ok' : 'err'); loadQueue();
    } catch (e) { toast('Upload failed: ' + e.message, 'err'); }
  }
  async function removeQueue(id) {
    try { await api('/api/queue/' + id, { method: 'DELETE' }); loadQueue(); toast('Removed'); } catch (e) { toast('Remove failed: ' + e.message, 'err'); }
  }
  async function autoFill(count) {
    try {
      toast('GLM is writing ' + count + ' ideasâ€¦');
      const r = await api('/api/queue/auto', { method: 'POST', body: { count, language: state.lang, format: state.mode, refresh: true } });
      toast(`Added ${r.added ? r.added.length : 0} videos to the queue`, 'ok');
      loadQueue();
    } catch (e) { toast('Auto-fill failed: ' + e.message, 'err'); }
  }

  // ---------------- characters ----------------
  async function loadCharacters() {
    try {
      state.characters = await api('/api/characters');
      const g = $('#char-gallery'), sel = $('#char-select');
      g.innerHTML = state.characters.map(c => `<button class="g-card" data-char="${esc(c.key)}"><img src="${esc(c.thumbUrl || c.imageUrl)}?t=${Date.now()}" alt=""><b>${esc(c.name || c.key)}</b><small>${esc(c.key)}</small></button>`).join('');
      sel.innerHTML = state.characters.map(c => `<option value="${esc(c.key)}">${esc(c.name || c.key)}</option>`).join('');
      $$('#char-gallery [data-char]').forEach(b => b.addEventListener('click', () => openChar(b.dataset.char)));
    populateScenBg();
    populateDlgChars();
      if (state.characters.length && !$('#char-key').value) openChar(state.characters[0].key);
    } catch (e) { toast('Characters unavailable: ' + e.message, 'err'); }
  }
  async function openChar(key) {
    const c = state.characters.find(x => x.key === key);
    try {
      const r = await api('/api/characters/' + key + '/source');
      $('#char-key').value = key; $('#char-display').value = (c && c.name) || key;
      $('#char-source').value = r.source || '';
      $('#char-img').src = '/characters/' + key + '/thumb?t=' + Date.now();
      $('#char-select').value = key;
      if (c && c.palette) {
        const map = { skin: '#char-skin', hair: '#char-hair', suit: '#char-suit', dhoti: '#char-dhoti', gold: '#char-gold', feather: '#char-feather', featherEye: '#char-feather-eye', shoe: '#char-shoe' };
        Object.entries(map).forEach(([k, id]) => { if (c.palette[k] && /^#[0-9a-f]{6}$/i.test(c.palette[k])) $(id).value = c.palette[k]; });
      }
      $$('#char-gallery .g-card').forEach(g => g.classList.toggle('active', g.dataset.char === key));
    } catch (e) { /* */ }
  }
  function paletteFromForm() {
    return { skin: $('#char-skin').value, hair: $('#char-hair').value, suit: $('#char-suit').value, dhoti: $('#char-dhoti').value, gold: $('#char-gold').value, feather: $('#char-feather').value, featherEye: $('#char-feather-eye').value, shoe: $('#char-shoe').value };
  }
  async function uploadReferenceFile(file, extra = {}) {
    const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file); });
    const r = await api('/api/references', { method: 'POST', body: { dataUrl, name: file.name, ...extra } });
    return r.reference;
  }
  async function createCharacter() {
    const key = $('#char-key').value.trim().toLowerCase(); if (!key) return toast('Add a key first', 'err');
    try {
      const r = await api('/api/characters', { method: 'POST', body: { key, displayName: $('#char-display').value, palette: paletteFromForm(), overwrite: true } });
      $('#char-check').textContent = r.check || 'created';
      await loadCharacters(); openChar(key);
      toast(r.ok ? 'Character saved' : 'Saved with warnings', r.ok ? 'ok' : 'err');
    } catch (e) { $('#char-check').textContent = e.message; toast('Character failed: ' + e.message, 'err'); }
  }
  async function aiCharacter() {
    const key = $('#char-key').value.trim().toLowerCase(); if (!key) return toast('Add a key first', 'err');
    const btn = $('#char-ai'); btn.disabled = true; btn.textContent = 'Buildingâ€¦';
    try {
      let referenceId = state.charRefId;
      if (state.charRefFile) { const ref = await uploadReferenceFile(state.charRefFile, { tags: [key], note: 'character reference' }); referenceId = ref.id; state.charRefId = referenceId; state.charRefFile = null; }
      const r = await api('/api/characters/ai', { method: 'POST', body: { key, displayName: $('#char-display').value, description: $('#char-desc').value, referenceId, language: state.lang, palette: paletteFromForm() } });
      $('#char-check').textContent = r.check || (r.ok ? 'created' : r.error || '');
      if (r.ok) { await loadCharacters(); openChar(key); toast('Character built by ' + (r.generatedBy || 'the team'), 'ok'); }
      else toast('Build failed: ' + (r.error || 'check log'), 'err');
    } catch (e) { $('#char-check').textContent = e.message; toast('Build failed: ' + e.message, 'err'); }
    btn.disabled = false; btn.textContent = 'Build with AI';
  }
  async function saveCharacter() {
    const key = $('#char-select').value; if (!key) return;
    try { const r = await api('/api/characters/' + key + '/source', { method: 'PUT', body: { source: $('#char-source').value } }); $('#char-check').textContent = r.check || ''; toast(r.ok ? 'Validated' : 'Validation failed', r.ok ? 'ok' : 'err'); }
    catch (e) { $('#char-check').textContent = e.message; }
  }
  async function renderCharacter() {
    const key = $('#char-select').value; if (!key) return;
    try { const r = await api('/api/characters/' + key + '/image', { method: 'POST', body: {} }); $('#char-img').src = '/characters/' + key + '/thumb?t=' + Date.now(); $('#char-check').textContent = r.check || 'rendered'; loadCharacters(); }
    catch (e) { toast('Image failed: ' + e.message, 'err'); }
  }
  async function loadReferences() {
    try {
      state.references = await api('/api/references');
      $('#char-refs').innerHTML = state.references.length ? state.references.map(r => `<div class="g-card"><img src="${esc(r.url)}" alt=""><b>${esc(r.name)}</b><small>${dt(r.createdAt)}</small></div>`).join('') : empty('No reference images yet. Drop one above.');
    } catch (e) { /* */ }
  }

  // ---------------- intelligence ----------------
  async function loadIntel() {
    try {
      const d = state.dashboard || await api('/api/dashboard');
      state.dashboard = d;
      renderIntel(d);
      renderReportPicker(d);
    } catch (e) { toast('Intelligence unavailable: ' + e.message, 'err'); }
  }
  function renderIntel(d) {
    const ch = d.channel || {}; const m = d.intelligence || {};
    const rows = [
      ['Channel', ch.name || 'not connected'], ['Subscribers', full(ch.subscriberCount)], ['Total views', full(ch.viewCount)],
      ['Videos', full(ch.videoCount)], ['Sampled uploads', full(ch.sampledVideos)], ['Average views', full(ch.avgViews)],
      ['Uploads / week', m.publishingFrequencyPerWeek ?? 'â€”'], ['Home language', LANG[d.language] || d.language || 'â€”'],
    ];
    $('#intel-channel').innerHTML = rows.map(([a, b]) => `<div class="stat-row"><span>${esc(a)}</span><b>${esc(String(b))}</b></div>`).join('') + (d.strategy && d.strategy.recommendations ? `<div class="divider"></div><div class="diagnosis">${diagnosisHtml(d)}</div>` : '');
  }
  function renderReportPicker(d) {
    const tops = (d.intelligence && d.intelligence.topVideos) || [];
    if (tops.length && !$('#report-video').value) $('#report-video').value = tops[0].id || '';
  }
  async function runTrend() {
    const out = $('#trend-out'); out.innerHTML = '<div class="idea-empty">Gemini is searching the web and GLM is shaping ideasâ€¦</div>';
    try {
      const r = await api('/api/trends', { method: 'POST', body: { query: $('#trend-query').value, language: $('#trend-lang').value, channel: state.dashboard && state.dashboard.channel } });
      const cards = (r.trends || []).map(t => `<div class="result-card"><b>${esc(t.topic)}</b><p>${esc(t.hook || '')}</p><div class="meta"><span>${esc(t.format)}</span>${(t.keywords || []).slice(0, 4).map(k => `<span>${esc(k)}</span>`).join('')}</div><p>${esc(t.why || '')}</p><div class="idea-actions"><button class="chip-btn" data-trend-queue="${esc(t.id)}">Queue</button></div></div>`);
      const sources = (r.sources || []).length ? `<div class="source-list">${r.sources.map(s => `<a href="${esc(s.uri)}" target="_blank" rel="noopener">${esc(s.title || s.uri)}</a>`).join('')}</div>` : '<p class="tiny">No live sources returned for this query; ideas are editorial.</p>';
      out.innerHTML = cards.join('') + sources;
      $$('#trend-out [data-trend-queue]').forEach(b => b.addEventListener('click', () => { const t = (r.trends || []).find(x => x.id === b.dataset.trendQueue); queueIdea({ ...t, topic: t.topic, why: t.why, script: '', source: 'trend' }); }));
    } catch (e) { out.innerHTML = empty('Trend search failed: ' + e.message); }
  }
  async function runReport() {
    const out = $('#report-out'); out.innerHTML = '<div class="idea-empty">GLM is analysing the video and real metricsâ€¦</div>';
    try {
      const r = await api('/api/youtube/report', { method: 'POST', body: { videoId: $('#report-video').value.trim(), language: $('#report-lang').value, format: state.mode } });
      const m = r.metrics || {}; const rep = r.report || {};
      const list = (arr) => (arr || []).length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="tiny">Not returned.</p>';
      out.innerHTML = `
        ${r.video ? `<div class="recent-item"><img src="${esc(r.video.thumbnailUrl || '')}" alt=""><div class="txt"><b>${esc(r.video.title)}</b><small>${full(r.video.viewCount)} views · ${dt(r.video.publishedAt)}</small></div></div>` : ''}
        <div class="report-block"><div class="row" style="justify-content:space-between"><h4>Summary</h4><span class="score-ring">${rep.seoScore != null ? esc(rep.seoScore) : 'â€”'}</span></div><p>${esc(rep.summary || '')}</p><div class="meta">views ${full(m.views)} · channel avg ${full(m.avgChannelViews)} · vs avg ${m.vsChannelAveragePercent == null ? 'â€”' : esc(m.vsChannelAveragePercent) + '%'}</div></div>
        <div class="report-block"><h4>Strengths</h4>${list(rep.strengths)}</div>
        <div class="report-block"><h4>Weaknesses</h4>${list(rep.weaknesses)}</div>
        <div class="report-block"><h4>Titles to test</h4>${list(rep.titleIdeas)}</div>
        <div class="report-block"><h4>Thumbnail ideas</h4>${list(rep.thumbnailIdeas)}</div>
        <div class="report-block"><h4>Next video</h4><p>${esc(rep.nextVideo || '')}</p><p class="tiny">${esc(rep.descriptionFix || '')}</p></div>
        <p class="tiny">Generated by ${esc(r.generatedBy || 'â€”')} · ${esc(r.note || '')}</p>`;
    } catch (e) { out.innerHTML = empty('Report failed: ' + e.message); }
  }
  async function runCompetitor() {
    const out = $('#comp-out'); out.innerHTML = '<div class="idea-empty">Researching public channel dataâ€¦</div>';
    try {
      const r = await api('/api/youtube/competitor', { method: 'POST', body: { handle: $('#comp-handle').value.trim(), channelId: $('#comp-id').value.trim() } });
      if (!r.ok) { out.innerHTML = empty(r.error || 'not found'); return; }
      const c = r.competitor || {};
      out.innerHTML = `<div class="stat-row"><span>Channel</span><b>${esc(c.title)}</b></div><div class="stat-row"><span>Subscribers</span><b>${full(c.subscriberCount)}</b></div><div class="stat-row"><span>Videos</span><b>${full(c.videoCount)}</b></div><div class="stat-row"><span>Views</span><b>${full(c.viewCount)}</b></div>` +
        `<div class="divider"></div>${(r.popularVideos || []).slice(0, 5).map(v => `<div class="recent-item"><img src="${esc(v.thumbnailUrl || '')}" alt=""><div class="txt"><b>${esc(v.title)}</b><small>${full(v.viewCount)} views</small></div></div>`).join('')}<p class="tiny">${esc(r.note || '')}</p>`;
    } catch (e) { out.innerHTML = empty('Competitor research failed: ' + e.message); }
  }

  // ---------------- analytics ----------------
  async function loadAnalytics(days) {
    state.analyticsDays = days || 28;
    $$('#analytics-range .seg').forEach(b => b.classList.toggle('active', +b.dataset.days === state.analyticsDays));
    const end = new Date(); const start = new Date(Date.now() - (state.analyticsDays - 1) * 864e5);
    $('#analytics-range-label').textContent = 'Last ' + state.analyticsDays + ' days';
    try {
      const r = await api('/api/youtube/analytics?startDate=' + start.toISOString().slice(0, 10) + '&endDate=' + end.toISOString().slice(0, 10));
      const t = (r.summary && r.summary.totals) || {};
      $('#analytics-totals').innerHTML = [
        ['Views', full(t.views)], ['Likes', full(t.likes)], ['Comments', full(t.comments)], ['Watch minutes', full(t.estimatedMinutesWatched)],
      ].map(([a, b]) => `<article class="kpi"><span>${a}</span><strong>${b}</strong><small>real API value</small></article>`).join('');
      $('#analytics-chart').innerHTML = svgChart(r.daily || [], 700, 300);
      $('#analytics-pill').textContent = r.ok ? 'live' : 'no data'; $('#analytics-pill').className = 'pill ' + (r.ok ? 'live' : '');
      const d = state.dashboard || await api('/api/dashboard');
      const tops = (d.intelligence && d.intelligence.topVideos) || [];
      $('#analytics-top').innerHTML = tops.length ? tops.map(v => `<div class="recent-item"><img src="${esc(v.thumbnailUrl || '')}" alt=""><div class="txt"><b>${esc(v.title)}</b><small>${full(v.viewCount)} views · ${dt(v.publishedAt)}</small></div><a href="https://youtu.be/${esc(v.id)}" target="_blank" rel="noopener">open</a></div>`).join('') : empty('No videos available.');
      const f = (d.intelligence && d.intelligence.formatBreakdown) || { shorts: 0, longForm: 0 };
      const total = Math.max(1, (f.shorts || 0) + (f.longForm || 0));
      $('#analytics-format').innerHTML = `<div class="bar-row"><span>Shorts</span><div class="bar"><span style="width:${(f.shorts || 0) / total * 100}%"></span></div><b>${f.shorts || 0}</b></div><div class="bar-row"><span>Long-form</span><div class="bar"><span style="width:${(f.longForm || 0) / total * 100}%"></span></div><b>${f.longForm || 0}</b></div>`;
      $('#analytics-insights').innerHTML = diagnosisHtml(d);
    } catch (e) {
      $('#analytics-chart').innerHTML = empty('Analytics unavailable: ' + e.message);
      toast('Analytics failed: ' + e.message, 'err');
    }
  }

  // ---------------- automation ----------------
  async function loadAutomation() {
    try {
      const [cfg, st] = await Promise.all([api('/api/automation/config'), api('/api/automation/state')]);
      state.autoState = st;
      $('#auto-enabled').checked = !!cfg.enabled;
      $('#auto-seo').checked = cfg.autoSeo !== false;
      $('#auto-casting').checked = cfg.autoCasting !== false;
      $('#auto-interval').value = cfg.intervalHours || 2;
      $('#auto-format').value = cfg.format === 'video' ? 'video' : 'shorts';
      $('#auto-language').value = cfg.language || 'auto';
      $('#auto-visibility').value = cfg.visibility || 'private';
      $('#auto-ask-upload').checked = cfg.askBeforeUpload !== false && cfg.autoUpload !== true;
      $('#auto-pill').textContent = cfg.enabled ? 'active' : 'paused';
      $('#auto-pill').className = 'pill ' + (cfg.enabled ? 'live' : '');
      $('#auto-history').innerHTML = (st.uploads || []).slice().reverse().slice(0, 8).map(u => `<div class="recent-item"><div class="txt"><b>${esc(u.title || u.topic || '')}</b><small>${esc(u.lang || '')} · ${dt(u.at)} · ${u.ok ? 'uploaded' : 'not uploaded'}</small></div>${u.videoUrl ? `<a href="${esc(u.videoUrl)}" target="_blank" rel="noopener">open</a>` : ''}</div>`).join('') || empty('No automation runs yet.');
      $('#auto-state').innerHTML = `<div class="stat-row"><span>Runs</span><b>${full(st.runCount || 0)}</b></div><div class="stat-row"><span>Topics used</span><b>${(st.topicsUsed || []).length}</b></div><div class="stat-row"><span>Queue</span><b>${(state.dashboard && state.dashboard.queue && state.dashboard.queue.counts && state.dashboard.queue.counts.total) || 0}</b></div><div class="stat-row"><span>Upload approval</span><b>${(cfg.askBeforeUpload !== false && cfg.autoUpload !== true) ? 'asks first' : (cfg.authorizedAutomaticUpload ? 'standing auto-private' : 'asks first')}</b></div>`;
    } catch (e) { toast('Automation unavailable: ' + e.message, 'err'); }
  }
  async function saveAutomation() {
    try {
      await api('/api/automation/config', { method: 'PUT', body: { enabled: $('#auto-enabled').checked, autoSeo: $('#auto-seo').checked, autoCasting: $('#auto-casting').checked, intervalHours: +$('#auto-interval').value || 2, format: $('#auto-format').value, mode: $('#auto-format').value, language: $('#auto-language').value, visibility: $('#auto-visibility').value, askBeforeUpload: $('#auto-ask-upload').checked } });
      toast('Automation saved', 'ok'); loadAutomation();
    } catch (e) { toast('Save failed: ' + e.message, 'err'); }
  }
  async function runAutomationNow() {
    const out = $('#auto-out'); out.textContent = 'Running the full pipelineâ€¦ this can take a few minutes.';
    try {
      const r = await api('/api/automation/run', { method: 'POST', body: { confirmed: true } });
      out.textContent = JSON.stringify({ ok: r.ok, title: r.title, language: r.language, quality: r.quality && r.quality.score, upload: r.upload, queueId: r.queueId, error: r.error }, null, 2);
      toast(r.ok ? 'Automation run finished' : 'Run failed: ' + (r.error || ''), r.ok ? 'ok' : 'err');
      loadAutomation(); loadDashboard();
    } catch (e) { out.textContent = 'Failed: ' + e.message; }
  }

  // ---------------- settings ----------------
  async function loadSettings() {
    try {
      const s = await api('/api/settings'); state.settings = s;
      const cfg = s.llmConfig || {};
      $('#set-glm-model').value = (s.llm && s.llm.glm && s.llm.glm.model) || cfg.glmModel || '';
      $('#set-glm-base').value = (s.llm && s.llm.glm && s.llm.glm.baseUrl) || cfg.glmBaseUrl || '';
      $('#set-local-model').value = cfg.model || '';
      $('#set-fast-model').value = cfg.fastModel || '';
      $('#set-temperature').value = cfg.temperature ?? 0.65;
      populateLLMFields(s.llmConfig || {}, s.llm || {});
      $('#set-status').innerHTML = ((s.llm && s.llm.team) || []).map(t => `<div class="team-card-line"><span class="role">${esc(t.role)}</span><div><b>${esc(t.provider)} · ${esc(t.model || '')}</b><small>${t.ready ? 'ready' : 'offline'}</small></div><span class="state ${t.ready ? 'on' : ''}">${t.ready ? 'â— online' : 'â—‹ offline'}</span></div>`).join('');
      const y = s.youtube || {};
      $('#set-yt-status').innerHTML = `<div class="stat-row"><span>Connected</span><b>${s.youtubeConnected ? 'yes' : 'no'}</b></div><div class="stat-row"><span>Client ID</span><b>${y.client_id_present ? 'saved' : 'missing'}</b></div><div class="stat-row"><span>Client secret</span><b>${y.client_secret_present ? 'saved' : 'missing'}</b></div><div class="stat-row"><span>Redirect</span><b>${esc((y.redirect_uris || [])[0] || 'http://localhost:8766/oauth2/callback')}</b></div>`;
    } catch (e) { toast('Settings unavailable: ' + e.message, 'err'); }
  }
  async function saveLLM() {
    try {
      const provider = ($('#set-provider') || {}).value || 'team';
      const body = {
        provider,
        preferProvider: provider,
        model: ($('#set-local-model') || {}).value || '',
        fastModel: ($('#set-fast-model') || {}).value || '',
        temperature: +(($('#set-temperature') || {}).value || 0.65),
        maxTokens: +(($('#set-max-tokens') || {}).value || 1600),
        baseUrl: ($('#set-local-base') || {}).value || '',
        glmModel: ($('#set-glm-model') || {}).value || '',
        glmFastModel: ($('#set-glm-fast-model') || {}).value || '',
        glmBaseUrl: ($('#set-glm-base') || {}).value || '',
        anthropicModel: ($('#set-anthropic-model') || {}).value || '',
        anthropicBaseUrl: ($('#set-anthropic-base') || {}).value || '',
        anthropicVersion: ($('#set-anthropic-version') || {}).value || '2023-06-01',
        deepseekModel: ($('#set-deepseek-model') || {}).value || '',
        deepseekFastModel: ($('#set-deepseek-fast-model') || {}).value || '',
        deepseekBaseUrl: ($('#set-deepseek-base') || {}).value || '',
        openaiModel: ($('#set-openai-model') || {}).value || '',
        openaiFastModel: ($('#set-openai-fast-model') || {}).value || '',
        openaiBaseUrl: ($('#set-openai-base') || {}).value || '',
        geminiModel: ($('#set-gemini-model') || {}).value || '',
        openrouterModel: ($('#set-openrouter-model') || {}).value || '',
        openrouterBaseUrl: ($('#set-openrouter-base') || {}).value || '',
        glmApiKey: ($('#set-glm-key') || {}).value || '',
        anthropicApiKey: ($('#set-anthropic-key') || {}).value || '',
        deepseekApiKey: ($('#set-deepseek-key') || {}).value || '',
        openaiApiKey: ($('#set-openai-key') || {}).value || '',
        geminiApiKey: ($('#set-gemini-key') || {}).value || '',
        openrouterApiKey: ($('#set-openrouter-key') || {}).value || '',
        extraProviders: readExtraProviders(),
      };
      await api('/api/settings/llm', { method: 'PUT', body });
      const keyEl = $('#set-glm-key');
      const key = keyEl ? keyEl.value.trim() : '';
      if (key) {
        await api('/api/settings/glm-key', { method: 'PUT', body: { key } });
        keyEl.value = '';
      }
      clearSecretFields();
      await loadSettings(); loadDashboard();
      toast('AI team saved', 'ok');
    } catch (e) { toast('Save failed: ' + e.message, 'err'); }
  }

  function readExtraProviders() {
    const out = [];
    $$('[data-xp-name]').forEach(row => {
      const name = (row.querySelector('[data-xp-name]') || {}).value;
      if (!name || !name.trim()) return;
      out.push({
        name: name.trim(),
        baseUrl: (row.querySelector('[data-xp-base]') || {}).value || '',
        model: (row.querySelector('[data-xp-model]') || {}).value || '',
        apiKey: (row.querySelector('[data-xp-key]') || {}).value || '',
      });
    });
    return out;
  }

  function clearSecretFields() {
    ['set-glm-key', 'set-anthropic-key', 'set-deepseek-key', 'set-openai-key', 'set-gemini-key', 'set-openrouter-key']
      .forEach(id => { const el = $('#' + id); if (el) el.value = ''; });
    $$('[data-xp-key]').forEach(el => { el.value = ''; });
  }
  async function saveYouTube() {
    try {
      await api('/api/youtube/config', { method: 'PUT', body: { client_id: $('#set-yt-id').value, client_secret: $('#set-yt-secret').value } });
      $('#set-yt-secret').value = ''; toast('YouTube credentials saved', 'ok'); loadSettings();
    } catch (e) { toast('Save failed: ' + e.message, 'err'); }
  }
  async function connectYouTube() {
    try { const r = await api('/api/youtube/connect', { method: 'POST' }); if (r.ok && r.url) window.open(r.url, '_blank', 'noopener'); else toast(r.error || 'Connect failed', 'err'); }
    catch (e) { toast('Connect failed: ' + e.message, 'err'); }
  }

  // ---------------- assistant ----------------
  function openAsk() { $('#ask-drawer').classList.remove('hidden'); $('#ask-backdrop').classList.remove('hidden'); setTimeout(() => $('#ask-input').focus(), 30); }
  function closeAsk() { $('#ask-drawer').classList.add('hidden'); $('#ask-backdrop').classList.add('hidden'); }
  function renderChat() {
    const el = $('#ask-chat');
    if (!state.chat.length) { el.innerHTML = '<div class="chat-empty">Ask about your channel, what to upload next, a video report, or how to improve a title.<br><br>It answers from real data.</div>'; return; }
    el.innerHTML = state.chat.map(m => `<div class="msg ${m.role === 'user' ? 'user' : 'bot'}">${esc(m.content)}${m.meta ? `<small>${esc(m.meta)}</small>` : ''}</div>`).join('');
    el.scrollTop = el.scrollHeight;
  }
  async function ask(question) {
    const q = String(question || '').trim(); if (!q) return;
    state.chat.push({ role: 'user', content: q }); renderChat();
    $('#ask-send').disabled = true;
    state.chat.push({ role: 'assistant', content: 'Thinkingâ€¦', meta: 'team is working' }); renderChat();
    try {
      const r = await api('/api/assistant', { method: 'POST', body: { question: q, history: state.chat.filter(m => m.content !== 'Thinkingâ€¦').slice(-8), language: state.lang } });
      state.chat.pop();
      state.chat.push({ role: 'assistant', content: r.answer || r.error || 'No answer.', meta: `${r.provider || ''} ${r.model || ''}${r.usedWeb ? ' · web' : ''}` });
    } catch (e) { state.chat.pop(); state.chat.push({ role: 'assistant', content: 'Error: ' + e.message }); }
    $('#ask-send').disabled = false; renderChat();
  }

  // ---------------- boot / events ----------------
  function bind() {
    $$('.nav-item').forEach(b => b.addEventListener('click', () => navigate(b.dataset.view)));
    if(document.getElementById('menu-btn')) document.getElementById('menu-btn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
    if(document.getElementById('refresh-btn')) document.getElementById('refresh-btn').addEventListener('click', () => { if (state.view === 'dashboard') loadDashboard(); else navigate(state.view); toast('Refreshed'); });
    document.addEventListener('click', e => { const go = e.target.closest('[data-go]'); if (go) navigate(go.dataset.go); });

    const __ir=document.getElementById('ideas-refresh'); if(__ir) __ir.addEventListener('click', loadNextIdeas);

    $$('#create-mode .seg').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; state.idea = null; state.storyId = null; renderCreate(); }));
    $('#create-profile')?.addEventListener('change', () => { const v=$('#create-profile').value; state.mode = v==='youtube-long' ? 'video' : 'shorts'; renderCreate(); });
    $$('#create-lang .seg').forEach(b => b.addEventListener('click', () => { state.lang = b.dataset.lang; state.voices = {}; renderCreate(); }));
    const __ac=document.getElementById('auto-cast'); if(__ac) __ac.addEventListener('click', autoCast);
    const __sc=document.getElementById('single-create'); if(__sc) __sc.addEventListener('click', generateFilm);
    const __sp=document.getElementById('single-prompt'); if(__sp) __sp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); generateFilm(); } });
    const __cc=document.getElementById('create-cancel'); if(__cc) __cc.addEventListener('click', async () => { try { if (state.currentJob) await api('/api/cancel/' + state.currentJob, { method: 'POST', body: {} }); toast('Cancelled'); } catch (e) { toast(e.message, 'err'); } });
    const __rt=document.getElementById('retry-stage'); if(__rt) __rt.addEventListener('click', async () => { try { if (state.currentJob) await api('/api/retry-stage', { method: 'POST', body: { job_id: state.currentJob, stage: state.failedStage || 'render' } }); state.generating = false; generateFilm(); } catch (e) { toast(e.message, 'err'); } });
    const __cir=document.getElementById('create-ideas-refresh'); if(__cir) __cir.addEventListener('click', regenerateIdeas);
    $('#dlg-generate')?.addEventListener('click', generateDialogue);
    $('#dlg-use-script')?.addEventListener('click', useDialogueAsScript);
    $('#narr-generate')?.addEventListener('click', () => generateNarration(false));
    $('#narr-use-script')?.addEventListener('click', useNarrationAsScript);
    $('#narr-make')?.addEventListener('click', () => generateNarration(true));
    $('#film-style')?.addEventListener('change', e => { state.filmStyle = e.target.value; });
    $('#film-style-filter')?.addEventListener('input', populateStyleSelect);
    $('#lemo-copy-prompt')?.addEventListener('click', copyLemoPrompt);
    $('#lemo-refresh')?.addEventListener('click', async () => {
      try { const r = await api('/api/lemo/styles'); state.lemo = r; state.lemoStyles = r.styles || []; populateStyleSelect(); renderLemo(); toast((r.styleCount || 0) + ' Lemo styles ready', 'ok'); }
      catch (e) { toast('Could not load Lemo styles: ' + e.message, 'err'); }
    });
    const __cq=document.getElementById('create-queue'); if(__cq) __cq.addEventListener('click', addResultToQueue);
    $('#create-script')?.addEventListener('input', () => { state.dialogueLines = null; state.narrationLines = null; if (state.source === 'custom') { state.voices = {}; renderVoices(); renderCreateSelected(); } });
    wireComposition();

    if(document.getElementById('queue-auto-4')) document.getElementById('queue-auto-4').addEventListener('click', () => autoFill(4));
    if(document.getElementById('queue-auto-8')) document.getElementById('queue-auto-8').addEventListener('click', () => autoFill(8));
    if(document.getElementById('queue-clear')) document.getElementById('queue-clear').addEventListener('click', async () => { try { await api('/api/queue', { method: 'DELETE', body: { status: 'uploaded' } }); loadQueue(); toast('Cleared uploaded'); } catch (e) { toast(e.message, 'err'); } });

    $('#char-new').addEventListener('click', () => { $('#char-key').value = ''; $('#char-display').value = ''; $('#char-desc').value = ''; $('#char-source').value = ''; $('#char-check').textContent = ''; state.charRefFile = null; state.charRefId = null; $('#char-ref-preview').classList.add('hidden'); });
    $('#char-ref-file').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      state.charRefFile = f; state.charRefId = null;
      const url = URL.createObjectURL(f); const img = $('#char-ref-preview'); img.src = url; img.classList.remove('hidden');
    });
    $('#char-create').addEventListener('click', createCharacter);
    $('#char-ai').addEventListener('click', aiCharacter);
    $('#char-save').addEventListener('click', saveCharacter);
    $('#char-render').addEventListener('click', renderCharacter);
    $('#char-select').addEventListener('change', e => openChar(e.target.value));

    $('#intel-refresh').addEventListener('click', async () => { try { const r = await api('/api/youtube/intelligence'); if (state.dashboard) state.dashboard.intelligence = r; renderIntel(state.dashboard); toast('Channel analysed'); } catch (e) { toast(e.message, 'err'); } });
    $('#trend-run').addEventListener('click', runTrend);
    $('#report-run').addEventListener('click', runReport);
    $('#comp-run').addEventListener('click', runCompetitor);

    $$('#analytics-range .seg').forEach(b => b.addEventListener('click', () => loadAnalytics(+b.dataset.days)));

    $('#auto-save').addEventListener('click', saveAutomation);
    $('#auto-run').addEventListener('click', runAutomationNow);

    $('#set-save').addEventListener('click', saveLLM);
    $('#set-yt-save').addEventListener('click', saveYouTube);
    $('#set-yt-connect').addEventListener('click', connectYouTube);
    $('#set-yt-disconnect').addEventListener('click', async () => { try { await api('/api/youtube/disconnect', { method: 'POST' }); toast('Disconnected'); loadSettings(); loadDashboard(); } catch (e) { toast(e.message, 'err'); } });

    $('#ask-open').addEventListener('click', openAsk);
    $('#ask-close').addEventListener('click', closeAsk);
    $('#ask-backdrop').addEventListener('click', closeAsk);
    if(document.getElementById('ask-send')) document.getElementById('ask-send').addEventListener('click', () => { const q = $('#ask-input').value; $('#ask-input').value = ''; ask(q); });
    $('#ask-input').addEventListener('keydown', e => { if (e.key === 'Enter') { const q = e.target.value; e.target.value = ''; ask(q); } });
  }

  async function boot() {
    bind();
    try { state.config = await api('/api/config'); } catch (e) { /* */ }
    try { await loadCharacters(); } catch (e) { /* characters load lazily */ }
    await loadDashboard();
    renderChat();
    if (state.dashboard && state.dashboard.ideas) state.ideas = state.dashboard.ideas.items || [];
    // Preload the create view quietly so the first render is instant.
    renderCreate();
  }
  boot();
function setVal(id, v) { const el = $('#' + id); if (el) el.value = (v == null ? '' : v); }
  function populateLLMFields(cfg, llm) {
    setVal('set-provider', cfg.provider || 'team');
    setVal('set-max-tokens', cfg.maxTokens ?? 1600);
    setVal('set-local-base', cfg.baseUrl || '');
    setVal('set-glm-fast-model', cfg.glmFastModel || '');
    setVal('set-anthropic-model', cfg.anthropicModel || 'claude-3-5-haiku-latest');
    setVal('set-anthropic-base', cfg.anthropicBaseUrl || 'https://api.anthropic.com/v1');
    setVal('set-anthropic-version', cfg.anthropicVersion || '2023-06-01');
    setVal('set-deepseek-model', cfg.deepseekModel || 'deepseek-chat');
    setVal('set-deepseek-fast-model', cfg.deepseekFastModel || 'deepseek-chat');
    setVal('set-deepseek-base', cfg.deepseekBaseUrl || 'https://api.deepseek.com/v1');
    setVal('set-openai-model', cfg.openaiModel || 'gpt-4o-mini');
    setVal('set-openai-fast-model', cfg.openaiFastModel || 'gpt-4o-mini');
    setVal('set-openai-base', cfg.openaiBaseUrl || 'https://api.openai.com/v1');
    setVal('set-gemini-model', cfg.geminiModel || '');
    setVal('set-openrouter-model', cfg.openrouterModel || '');
    setVal('set-openrouter-base', cfg.openrouterBaseUrl || 'https://openrouter.ai/api/v1');
    const ks = (llm && llm.keyStatus) || {};
    const hint = (k) => ks[k] ? '• key stored (leave blank to keep)' : 'enter API key (stored backend-only)';
    const ph = (id, k) => { const el = $('#' + id); if (el) el.placeholder = hint(k); };
    ph('set-glm-key', 'glm'); ph('set-anthropic-key', 'anthropic'); ph('set-deepseek-key', 'deepseek');
    ph('set-openai-key', 'openai'); ph('set-gemini-key', 'gemini'); ph('set-openrouter-key', 'openrouter');
    renderExtraProviders(cfg.extraProviders || [], ks);
  }

  function renderExtraProviders(list, ks) {
    const host = $('#xp-list'); if (!host) return;
    host.innerHTML = list.map((p, i) => `<div class="xp-row" data-xp-row="${i}">
      <input data-xp-name placeholder="provider name" value="${esc(p.name || '')}">
      <input data-xp-base placeholder="https://.../v1" value="${esc(p.baseUrl || '')}">
      <input data-xp-model placeholder="model" value="${esc(p.model || '')}">
      <input data-xp-key type="password" placeholder="API key" value="">
      <button class="tiny-btn" data-xp-remove="${i}">Remove</button>
    </div>`).join('');
    $$('[data-xp-remove]').forEach(b => b.addEventListener('click', () => { b.closest('[data-xp-row]').remove(); }));
  }

  async function loadModelsForProvider() {
    const provider = ($('#set-provider') || {}).value || 'team';
    const baseUrl = ($('#set-local-base') || {}).value;
    const statusEl = $('#model-fetch-status');
    if (statusEl) statusEl.textContent = 'Loading models…';
    try {
      const q = new URLSearchParams(); q.set('provider', provider); if (baseUrl) q.set('baseUrl', baseUrl);
      const r = await api('/api/llm/models?' + q.toString());
      const models = r.models || [];
      const opts = models.map(m => `<option value="${esc(m.id || m.name || '')}">${esc(m.id || m.name || '')}</option>`).join('');
      ['set-local-model', 'set-fast-model', 'set-glm-model', 'set-anthropic-model', 'set-deepseek-model', 'set-openai-model', 'set-openrouter-model'].forEach(id => {
        const el = $('#' + id); if (!el) return; const cur = el.value; const isLocal = id.indexOf('local') >= 0 || id.indexOf('fast') >= 0;
        if (provider === 'local' || id.indexOf('local') >= 0 || id.indexOf('fast-model') >= 0) { el.setAttribute('list', id + '-models'); ensureList(id + '-models', opts); }
        if (!cur && models.length) el.value = (models[0].id || models[0].name || '');
      });
      if (statusEl) statusEl.textContent = models.length ? models.length + ' models loaded' : (r.error ? 'Could not load: ' + r.error : 'No models returned');
    } catch (e) { if (statusEl) statusEl.textContent = 'Failed: ' + e.message; }
  }

  function ensureList(id, opts) { let dl = $('#' + id); if (!dl) { dl = document.createElement('datalist'); dl.id = id; document.body.appendChild(dl); } dl.innerHTML = opts; }


function setVal(id, v) { const el = $('#' + id); if (el) el.value = (v == null ? '' : v); }

  function populateLLMFields(cfg, llm) {
    setVal('set-provider', cfg.provider || 'team');
    setVal('set-max-tokens', cfg.maxTokens ?? 1600);
    setVal('set-local-base', cfg.baseUrl || '');
    setVal('set-glm-fast-model', cfg.glmFastModel || '');
    setVal('set-anthropic-model', cfg.anthropicModel || 'claude-3-5-haiku-latest');
    setVal('set-anthropic-base', cfg.anthropicBaseUrl || 'https://api.anthropic.com/v1');
    setVal('set-anthropic-version', cfg.anthropicVersion || '2023-06-01');
    setVal('set-deepseek-model', cfg.deepseekModel || 'deepseek-chat');
    setVal('set-deepseek-fast-model', cfg.deepseekFastModel || 'deepseek-chat');
    setVal('set-deepseek-base', cfg.deepseekBaseUrl || 'https://api.deepseek.com/v1');
    setVal('set-openai-model', cfg.openaiModel || 'gpt-4o-mini');
    setVal('set-openai-fast-model', cfg.openaiFastModel || 'gpt-4o-mini');
    setVal('set-openai-base', cfg.openaiBaseUrl || 'https://api.openai.com/v1');
    setVal('set-gemini-model', cfg.geminiModel || '');
    setVal('set-openrouter-model', cfg.openrouterModel || '');
    setVal('set-openrouter-base', cfg.openrouterBaseUrl || 'https://openrouter.ai/api/v1');
    const ks = (llm && llm.keyStatus) || {};
    const hint = (k) => ks[k] ? '• key stored (leave blank to keep)' : 'enter API key (stored backend-only)';
    const ph = (id, k) => { const el = $('#' + id); if (el) el.placeholder = hint(k); };
    ph('set-glm-key', 'glm'); ph('set-anthropic-key', 'anthropic'); ph('set-deepseek-key', 'deepseek');
    ph('set-openai-key', 'openai'); ph('set-gemini-key', 'gemini'); ph('set-openrouter-key', 'openrouter');
    renderExtraProviders(cfg.extraProviders || [], ks);
  }



  function renderExtraProviders(list, ks) {
    const host = $('#xp-list'); if (!host) return;
    host.innerHTML = list.map((p, i) => `<div class="xp-row" data-xp-row="${i}">
      <input data-xp-name placeholder="provider name" value="${esc(p.name || '')}">
      <input data-xp-base placeholder="https://.../v1" value="${esc(p.baseUrl || '')}">
      <input data-xp-model placeholder="model" value="${esc(p.model || '')}">
      <input data-xp-key type="password" placeholder="API key" value="">
      <button class="tiny-btn" data-xp-remove="${i}">Remove</button>
    </div>`).join('');
    $$('[data-xp-remove]').forEach(b => b.addEventListener('click', () => { b.closest('[data-xp-row]').remove(); }));
  }



  async function loadModelsForProvider() {
    const provider = ($('#set-provider') || {}).value || 'team';
    const baseUrl = ($('#set-local-base') || {}).value;
    const statusEl = $('#model-fetch-status');
    if (statusEl) statusEl.textContent = 'Loading models…';
    try {
      const q = new URLSearchParams(); q.set('provider', provider); if (baseUrl) q.set('baseUrl', baseUrl);
      const r = await api('/api/llm/models?' + q.toString());
      const models = r.models || [];
      const opts = models.map(m => `<option value="${esc(m.id || m.name || '')}">${esc(m.id || m.name || '')}</option>`).join('');
      ['set-local-model', 'set-fast-model', 'set-glm-model', 'set-anthropic-model', 'set-deepseek-model', 'set-openai-model', 'set-openrouter-model'].forEach(id => {
        const el = $('#' + id); if (!el) return; const cur = el.value; const isLocal = id.indexOf('local') >= 0 || id.indexOf('fast') >= 0;
        if (provider === 'local' || id.indexOf('local') >= 0 || id.indexOf('fast-model') >= 0) { el.setAttribute('list', id + '-models'); ensureList(id + '-models', opts); }
        if (!cur && models.length) el.value = (models[0].id || models[0].name || '');
      });
      if (statusEl) statusEl.textContent = models.length ? models.length + ' models loaded' : (r.error ? 'Could not load: ' + r.error : 'No models returned');
    } catch (e) { if (statusEl) statusEl.textContent = 'Failed: ' + e.message; }
  }



  function ensureList(id, opts) { let dl = $('#' + id); if (!dl) { dl = document.createElement('datalist'); dl.id = id; document.body.appendChild(dl); } dl.innerHTML = opts; }

  // wire custom-model provider controls
  document.addEventListener('DOMContentLoaded', () => {
    const a = $('#set-fetch-models'); if (a) a.addEventListener('click', loadModelsForProvider);
    const x = $('#xp-add'); if (x) x.addEventListener('click', () => {
      const host = $('#xp-list'); if (!host) return;
      const d = document.createElement('div'); d.className = 'xp-row';
      d.innerHTML = '<input data-xp-name placeholder="provider name"><input data-xp-base placeholder="https://.../v1"><input data-xp-model placeholder="model"><input data-xp-key type="password" placeholder="API key"><button class="tiny-btn" data-xp-remove>Remove</button>';
      host.appendChild(d); d.querySelector('[data-xp-remove]').addEventListener('click', () => d.remove());
    });
  });

  // local TTS toggle in Create
  (function () {
    const eng = document.querySelector('#tts-engine'); if (eng) eng.addEventListener('change', () => applyTtsEngine(eng.value));
    const en = document.querySelector('#enable-local-tts'); if (en) en.addEventListener('click', () => applyTtsEngine('local'));
    const ug = document.querySelector('#use-gemini-tts'); if (ug) ug.addEventListener('click', () => applyTtsEngine('gemini'));
  })();

  // scenarios & scenery controls
  (function () {
    const all = $('#scen-all'); if (all) all.addEventListener('click', () => { $$('#scen-kinds option').forEach(o => { o.selected = true; }); });
    const clr = $('#scen-clear'); if (clr) clr.addEventListener('click', () => { $$('#scen-kinds option').forEach(o => { o.selected = false; }); });
    const scn = $('#scen-scene'); if (scn) scn.addEventListener('change', () => { if (scn.value === 'everything') $$('#scen-kinds option').forEach(o => { o.selected = true; }); });
    populateScenBg();
    populateDlgChars();
  })();
})();


