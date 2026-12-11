// Lemo-Opuscar bridge: the local style library (100 coded film styles), plus a
// style-aware narration director for Mythora Studio.
//
// The Lemo library itself is a separate checkout. We read its style index and
// STYLE.md briefs, and use them to steer the AI's storytelling voice. The
// studio's CharAI puppet renderer still draws the film; the full Lemo page
// renderer is available through the installed OpenCode skill.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const llm = require('./llm.cjs');

const STUDIO = path.resolve(__dirname, '..');
const ENGINE = path.resolve(STUDIO, '..');

// Defaults: Lemo-Opuscar is the default video generation model; mostly paper-cut.
const DEFAULT_VIDEO_MODEL = 'lemo-opuscar';
const DEFAULT_STYLE = 'paper-lantern';
const PAPER_CUT_STYLES = ['paper-lantern', 'papercut-red', 'paper-popup', 'marker-paper', 'shadow-puppet'];
const DEFAULT_LANGUAGE = 'ml'; // Malayalam

const LANG_NAME = { hi: 'Hindi', en: 'English', ml: 'Malayalam' };
const FACE = new Set(['neutral', 'happy', 'scared', 'determined', 'surprised', 'sad', 'proud', 'excited', 'angry']);

function libCandidates() {
  return [
    process.env.LEMO_OPUSCAR_HOME,
    path.join(ENGINE, 'vendor', 'lemo-opuscar'),
    path.join(os.homedir(), 'lemo-opuscar'),
  ].filter(Boolean);
}

function libDir() {
  for (const p of libCandidates()) {
    try {
      if (fs.existsSync(path.join(p, 'styles')) && fs.existsSync(path.join(p, 'core', 'render'))) return p;
    } catch (e) { /* next */ }
  }
  return null;
}

function stylesDir() {
  const lib = libDir();
  return lib ? path.join(lib, 'styles') : null;
}

function listStyles() {
  const dir = stylesDir();
  if (!dir) return [];
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch (e) { return []; }
  const rows = [];
  for (const slug of names) {
    const file = path.join(dir, slug, 'style.json');
    if (!fs.existsSync(file)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      rows.push({
        slug: j.slug || slug,
        num: j.num || '',
        en: j.en || slug,
        cn: j.cn || '',
        category: j.category_en || 'Other',
        categoryCn: j.category_cn || '',
        film: j.film || '',
        line: j.line || '',
        uses: Array.isArray(j.uses) ? j.uses : [],
        frameSec: j.frame_sec || null,
        duration: j.dur || null,
      });
    } catch (e) { /* skip a broken style */ }
  }
  rows.sort((a, b) => String(a.category).localeCompare(String(b.category)) || String(a.en).localeCompare(String(b.en)));
  return rows;
}

function styleInfo(slug) {
  const s = String(slug || '').trim();
  if (!s) return null;
  const row = listStyles().find(x => x.slug === s);
  if (!row) return null;
  return { ...row, brief: styleBrief(row.slug) };
}

function styleBrief(slug, max = 1600) {
  const dir = stylesDir();
  if (!dir) return '';
  const file = path.join(dir, String(slug || ''), 'STYLE.md');
  if (!fs.existsSync(file)) return '';
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return ''; }
  // Section 1 is the essence: the most useful part for a writer. Fall back to
  // the top of the file when a style uses different headings.
  const start = text.search(/^##\s*1[.\s]/m);
  const end = text.search(/^##\s*2[.\s]/m);
  let part = start >= 0 ? text.slice(start, end > start ? end : start + max * 2) : text;
  part = part
    .replace(/^#.*$/gm, '')
    .replace(/^##.*$/gm, '')
    .replace(/^>.*$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return part.slice(0, max);
}

function findChrome() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const p of candidates) { try { if (fs.existsSync(p)) return p; } catch (e) { /* */ } }
  return null;
}

function status() {
  const lib = libDir();
  const styles = listStyles();
  const nodeModules = !!(lib && fs.existsSync(path.join(lib, 'node_modules', 'playwright-core')));
  const venv = !!(lib && fs.existsSync(path.join(lib, '.venv', 'Scripts', 'python.exe')));
  const playwrightBrowser = !!(process.env.LOCALAPPDATA && fs.existsSync(path.join(process.env.LOCALAPPDATA, 'ms-playwright')));
  return {
    installed: !!lib,
    lib,
    styleCount: styles.length,
    nodeModules,
    venv,
    browser: findChrome() || (playwrightBrowser ? 'playwright-cache' : null),
    skillDir: path.join(os.homedir(), '.config', 'opencode', 'skills', 'lemo-opuscar'),
    note: lib
      ? 'Lemo-Opuscar library found. Styles steer the AI story; the full style renderer runs through the OpenCode skill.'
      : 'Lemo-Opuscar library not found. Set LEMO_OPUSCAR_HOME or clone it into vendor/lemo-opuscar.',
    defaultVideoModel: DEFAULT_VIDEO_MODEL,
    defaultStyle: DEFAULT_STYLE,
    mostlyPaperCut: true,
    paperCutStyles: PAPER_CUT_STYLES,
    defaultLanguage: DEFAULT_LANGUAGE,
    narrationProvider: 'gemini', // Gemini only (except voice); no local AI
    scriptProvider: 'gemini',
    scriptFallback: ['gemini'],
  };
}

function cleanText(s) {
  return String(s || '').replace(/[\r\n]+/g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '').replace(/["\\]/g, '').replace(/\s+/g, ' ').trim();
}

function safeName(s) { return String(s || '').replace(/[^A-Za-z0-9 _-]/g, '').trim(); }

const FALLBACK = {
  en: [
    'Every village keeps one story it tells again when the lamps are low.',
    'This is the story of {topic}.',
    'At first it looked like a small, ordinary trouble.',
    'Then one choice changed the whole day.',
    'The people around it had to decide what was right, not what was easy.',
    'It was not strength that saved them. It was honesty.',
    'And when the morning came, the village understood the lesson together.',
    'A good heart is the truest kind of power.',
  ],
  hi: [
    'हर गाँव में एक कहानी होती है, जो दीये बुझने के बाद भी याद रहती है।',
    'यह कहानी है {topic} की।',
    'पहले यह कोई छोटी-सी बात लगी।',
    'फिर एक फैसले ने पूरा दिन बदल दिया।',
    'सबको चुनना था — जो आसान है, या जो सही है।',
    'उन्हें बचाया ताकत ने नहीं, सच्चाई ने।',
    'सुबह होते-होते गाँव ने वह सबक समझ लिया।',
    'सच्चा मन ही सबसे बड़ी शक्ति है।',
  ],
  ml: [
    'ഓരോ ഗ്രാമത്തിലും വിളക്കണയുന്നതിന് ശേഷവും ഓർമ്മിക്കുന്ന ഒരു കഥയുണ്ട്.',
    'ഇത് {topic} എന്ന കഥയാണ്.',
    'ആദ്യം ഇത് ഒരു ചെറിയ കാര്യമായി തോന്നി.',
    'പിന്നീട് ഒരു തീരുമാനം ആ ദിവസത്തെ മാറ്റിമറിച്ചു.',
    'എളുപ്പമുള്ളതാണോ ശരിയായതാണോ എന്ന് അവർ തിരഞ്ഞെടുക്കേണ്ടിയിരുന്നു.',
    'അവരെ രക്ഷിച്ചത് ശക്തിയല്ല, സത്യമാണ്.',
    'പ്രഭാതമായപ്പോൾ ഗ്രാമം ആ പാഠം മനസ്സിലാക്കി.',
    'നല്ല മനസ്സാണ് ഏറ്റവും വലിയ ശക്തി.',
  ],
};

function fallbackNarration({ topic, language, lineCount }) {
  const bank = FALLBACK[language] || FALLBACK.en;
  const n = Math.max(4, Math.min(12, lineCount || bank.length));
  const lines = [];
  for (let i = 0; i < n; i++) {
    const text = bank[i % bank.length].replace(/\{topic\}/g, cleanText(topic) || (language === 'hi' ? 'एक छोटी सी बात' : language === 'ml' ? 'ഒരു ചെറിയ കാര്യം' : 'a small trouble'));
    const settings = ['village at night', 'forest path', 'hilltop', 'temple steps', 'river bank', 'village square', 'palace hall', 'sunrise hills'];
    lines.push({ who: 'narrator', text, scene: { setting: settings[i % settings.length], camera: 'slow push-in', composition: 'wide', action: '' } });
  }
  return { ok: true, title: cleanText(topic) || 'A Mythora Story', lines, script: lines.map(l => l.text).join('\n'), source: 'fallback' };
}

async function writeNarration(opts) {
  const o = opts || {};
  const language = LANG_NAME[o.language] ? o.language : DEFAULT_LANGUAGE;
  const format = o.format === 'video' ? 'long-form YouTube video' : 'YouTube Short';
  const topic = cleanText(o.topic) || 'a small lesson from a village';
  const lineCount = Math.max(4, Math.min(30, +o.lineCount || (o.format === 'video' ? 16 : 10)));
  const chars = (Array.isArray(o.characters) ? o.characters : [])
    .map(c => (typeof c === 'string' ? { key: c, name: safeName(c) } : { key: String(c.key || ''), name: safeName(c.name || c.key) }))
    .filter(c => c.name && c.name.toLowerCase() !== 'narrator');
  const style = o.style || null; // null => auto-pick best Lemo style
  const styleName = style ? `${style.en || style.slug}${style.category ? ' (' + style.category + ')' : ''}` : '';

  const castLine = chars.length
    ? `Characters visible on screen: ${chars.map(c => c.name).join(', ')}. You may give them at most two short spoken lines; the narrator still carries the story.`
    : 'No named character is required. Write pure narrator lines.';
  const styleLine = style
    ? `Storytelling style reference: ${styleName}. Use its rhythm, imagery and emotional temperature. This is a tone reference only: never copy and never name a real film, artist or performance. Describe the story world only — never mention cameras, rods, brushes, screens, code, puppets, the style name, or how the film is made. Style note: ${(style.brief || '').slice(0, 900)}`
    : 'Use a warm, cinematic Hindu-mythology storyteller voice.';

  const prompt = [
    `You are the director. From this one-line prompt, write a complete short film script.`,
    `Format: ${format}. Target ${o.format === 'video' ? 'about 45-75 seconds' : 'about 30-45 seconds'}. Exactly ${lineCount} spoken lines.`,
    `Language: ${LANG_NAME[language]}. Every spoken line AND every scene setting must be in ${LANG_NAME[language]}${language === 'hi' ? ' (Devanagari)' : language === 'ml' ? ' (Malayalam script)' : ''}.`,
    `Prompt / topic: ${topic}`,
    styleLine,
    castLine,
    'Decide the storytelling yourself: narration, dialogue between characters (and even houses/objects when it fits), or a mix. Do not force one-on-one conversation if narration is better.',
    'Structure: (1) hook in the first line, (2) setup, (3) rising trouble, (4) turning point, (5) climax/resolution, (6) moral, (7) short CTA only if it fits naturally.',
    'EVERY line is a DIFFERENT scene. For each line give scene.setting (a specific place: palace, forest, mountain, ocean, battlefield, temple, village...), scene.camera (push-in / pull-out / pan / tracking / wide), scene.composition (what is in frame), scene.action (what moves/happens). Never repeat the same setting twice in a row.',
    'Pick a suggestedStyle slug from the Lemo-Opuscar library that best fits (prefer paper-cut / shadow-box styles). If unsure use paper-lantern.',
    'Warm, respectful and family-safe. Short spoken sentences. No analytics, no scene numbers, no English words when the language is not English.',
    'Return STRICT JSON only: {"title":"...","suggestedStyle":"paper-lantern","audioNotes":"...","lines":[{"who":"narrator","text":"...","scene":{"setting":"...","camera":"...","composition":"...","action":"..."}}]}',
  ].join('\n');

  // Gemini only (everything except voice generation). No local AI, no GLM fallback.
  const prefer = o.prefer || o.provider || 'gemini';
  const r = await llm.json({
    task: 'script',
    system: 'You are the narration director for Mythora Puppet Gods, a family-safe mythology studio. You write clear, cinematic full-narration that a single warm voice can perform. Single narrator; no speaker-name labels. Reply with JSON only.',
    prompt,
    maxTokens: 2800,
    temperature: 0.8,
    prefer,
  }).catch(e => ({ ok: false, data: null, error: String(e.message || e) }));

  const data = r.ok && r.data ? r.data : null;
  const raw = data && Array.isArray(data.lines) ? data.lines : null;
  if (!raw || !raw.length) {
    const fb = fallbackNarration({ topic, language, lineCount });
    return { ...fb, error: r.error || 'model unavailable', provider: r.provider || null, style: style ? { slug: style.slug, en: style.en } : null };
  }

  const byLower = new Map(chars.map(c => [c.name.toLowerCase(), c.name]));
  const lines = [];
  const seen = new Set();
  for (const row of raw) {
    let who = cleanText(row && (row.who || row.speaker || row.character)) || 'narrator';
    if (who.toLowerCase() === 'narrator') who = 'narrator';
    else who = byLower.get(who.toLowerCase()) || 'narrator';
    const text = cleanText(row && (row.text || row.line || row.dialogue));
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const face = FACE.has(String(row.face || '').toLowerCase()) ? String(row.face).toLowerCase() : undefined;
    const action = row.action ? cleanText(row.action) : undefined;
    const sc = row.scene && typeof row.scene === 'object' ? row.scene : {};
    const scene = {
      setting: cleanText(sc.setting || row.setting || ''),
      camera: cleanText(sc.camera || row.camera || ''),
      composition: cleanText(sc.composition || ''),
      action: cleanText(sc.action || action || ''),
    };
    lines.push({ who, text, scene, ...(face ? { face } : {}), ...(action ? { action } : {}) });
  }
  if (lines.length < 3) {
    const fb = fallbackNarration({ topic, language, lineCount });
    return { ...fb, error: 'model returned no usable narration', provider: r.provider || null, style: style ? { slug: style.slug, en: style.en } : null };
  }
  const title = cleanText(data.title) || cleanText(topic) || 'A Mythora Story';
  // Auto style: Gemini suggestedStyle (validated) else explicit style else default paper-cut.
  let chosenStyle = style ? { slug: style.slug, en: style.en, category: style.category } : null;
  const sug = cleanText(data.suggestedStyle || '');
  if (!chosenStyle && sug && /^[a-z0-9-]+$/i.test(sug)) {
    const info = styleInfo(sug);
    if (info) chosenStyle = { slug: info.slug, en: info.en, category: info.category };
  }
  if (!chosenStyle) {
    const def = styleInfo(DEFAULT_STYLE);
    chosenStyle = def ? { slug: def.slug, en: def.en, category: def.category } : { slug: DEFAULT_STYLE, en: 'Paper-cut Lightbox', category: 'Traditional Crafts' };
  }
  return {
    ok: true,
    title,
    language,
    format: o.format === 'video' ? 'video' : 'shorts',
    style: chosenStyle,
    suggestedStyle: sug || chosenStyle.slug,
    audioNotes: cleanText(data.audioNotes || ''),
    lines,
    script: lines.map(l => l.text).join('\n'),
    provider: r.provider || null,
    model: r.model || null,
  };
}

function directorPrompt({ style, topic, language, seconds, aspect }) {
  const s = style || {};
  const lang = LANG_NAME[language] || 'English';
  const dur = Math.max(6, Math.min(180, +seconds || 30));
  const ar = aspect === 'video' ? '16:9 landscape 1920x1080' : '9:16 portrait 1080x1920';
  return [
    `Default video model: lemo-opuscar. Use the lemo-opuscar skill. Make a ${dur}-second film about: ${topic || 'a Hindu myth told for a family audience'}.`,
    `Style: ${s.en || s.slug || 'Paper-cut Lightbox'}${s.slug ? ' (' + s.slug + ')' : ''}. Prefer mostly paper-cut + trending visuals; default paper-lantern.`,
    `Language for any voice or text: ${lang}.`,
    `Full narration by a single narrator; no speaker-name labels (no "narrator:"/"Krishna:"); audio only.`,
    `Format: ${ar}.`,
    `Work in D:/engine/vendor/lemo-opuscar and keep the project folder inside D:/engine/studio/output/lemo.`,
    `Script provider: Gemini only (everything except voice generation); no local AI; Gemini writes Malayalam.`,
    'No questions: pick sensible choices and finish the film. Deliver the MP4 path when done.',
    'Use the FULL lemo-opuscar OpenCode skill. You are given the complete Lemo-Opuscar library (D:/engine/vendor/lemo-opuscar) + skill (lemo-opuscar); read AGENTS.md/STYLE.md/DIRECTOR.md. Pick the single most suitable Lemo-Opuscar style yourself; prefer paper-cut/trending; default style=auto; no user style list.',
  ].join('\n');
}

module.exports = { libDir, listStyles, styleInfo, styleBrief, status, writeNarration, fallbackNarration, directorPrompt, cleanText, findChrome };


