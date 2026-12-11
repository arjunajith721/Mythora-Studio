// Turn a timed story into a CharAI film folder (film.char + local skins + overlay cues).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ENGINE = path.resolve(__dirname, '../..');
const STUDIO = path.resolve(__dirname, '..');
const NAME = { krishna: 'Krishna', gopi: 'Gopi', hanuman: 'Hanuman', shiva: 'Shiva', rama: 'Rama', house: 'House', narrator: 'Narrator' };
const SET = { krishna: 'hillside', gopi: 'hillside', hanuman: 'forest', shiva: 'ravine', rama: 'forest' };
const BUILTIN = new Set(Object.keys(NAME));
// Custom characters created in the studio are picked up automatically, including
// ones built while the server is running (this is re-run before every film).
// Characters whose skin file was deleted are forgotten again, so a stale name is
// never offered in the dialogue picker.
function refreshNames() {
  try {
    const skinsDir = path.join(STUDIO, 'skins');
    const files = new Set(fs.readdirSync(skinsDir).filter(f => f.endsWith('.js')).map(f => f.replace(/\.js$/, '')));
    for (const k of Object.keys(NAME)) {
      if (BUILTIN.has(k)) continue;
      if (!files.has(k)) { delete NAME[k]; delete SET[k]; }
    }
    for (const k of files) {
      if (!NAME[k]) NAME[k] = k.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      if (!SET[k]) SET[k] = /shiva|kali|durga|ravine|mountain/i.test(k) ? 'ravine' : /hanuman|rama|forest/i.test(k) ? 'forest' : 'hillside';
    }
  } catch (e) { /* first run */ }
  return NAME;
}
refreshNames();
const clean = s => String(s || '').replace(/["\\]/g, '').replace(/\r?\n/g, ' ').trim();
const num = n => (Math.round(n * 100) / 100).toString();
const scenery = require('./scenery.cjs');
const shotplan = require('./shotplan.cjs');
// Lay out N puppets on a line with a guaranteed minimum separation so no two
// characters overlap or crowd each other. Evenly spreads across [lo,hi],
// keeps the cluster centered on baseCenter, shrinks spacing only as needed to
// fit, and never lets two actors share an x. Returns integer x positions.
function placeCharacters(n, { lo, hi, baseCenter, preferredGap, minGap }) {
  if (n <= 0) return [];
  const width = Math.max(0, hi - lo);
  const center = Math.max(lo, Math.min(hi, baseCenter));
  if (n === 1) return [Math.round(center)];
  const minSep = Math.max(1, minGap);
  // choose gap: preferred, but at least minSep; shrink to fit the band if needed
  let gap = Math.max(minSep, preferredGap);
  let clusterW = gap * (n - 1);
  if (clusterW > width) { gap = width / (n - 1); clusterW = width; }
  if (gap < minSep && width >= minSep * (n - 1)) { gap = minSep; clusterW = minSep * (n - 1); }
  // center cluster on baseCenter, clamp whole cluster into [lo, hi]
  let start = center - clusterW / 2;
  if (start < lo) start = lo;
  if (start + clusterW > hi) start = hi - clusterW;
  if (start < lo) start = lo; // cannot fit; gap already shrunk to width/(n-1)
  const xs = [];
  for (let i = 0; i < n; i++) xs.push(Math.round(start + i * gap));
  // strict safety: strictly increasing with at least 1px separation
  for (let i = 1; i < n; i++) if (xs[i] <= xs[i - 1]) xs[i] = xs[i - 1] + 1;
  // re-clamp tail into band without breaking separation
  if (xs[xs.length - 1] > hi) {
    const overflow = xs[xs.length - 1] - hi;
    for (let i = 0; i < xs.length; i++) xs[i] = Math.max(lo, xs[i] - overflow);
    for (let i = 1; i < n; i++) if (xs[i] <= xs[i - 1]) xs[i] = xs[i - 1] + 1;
  }
  return xs;
}
// face inward so paired characters look at each other; center/left face right, right side faces left
function facingFor(i, n) { return n >= 2 && i > (n - 1) / 2 ? ' facing left' : ''; }


function buildFilm({ dir, story, lang, mode, lines, title, sub, composition }) {
  fs.mkdirSync(path.join(dir, 'skins'), { recursive: true });
  const comp0 = composition || {};
  const bgExtra = (Array.isArray(comp0.backgroundCharacters) ? comp0.backgroundCharacters : Array.isArray(comp0.bgCharacters) ? comp0.bgCharacters : []);
  // Narration-only scripts have no character speaker lines, so the cast is
  // passed explicitly to keep the puppets on screen while the narrator talks.
  const explicitCast = (Array.isArray(comp0.cast) ? comp0.cast : []).filter(k => k && k !== 'narrator' && fs.existsSync(path.join(STUDIO, 'skins', k + '.js')));
  const used = [...new Set([...(story.skins || []), ...explicitCast])];
  const skinUsed = [...new Set([...used, ...bgExtra])];
  for (const key of skinUsed) {
    const src = path.join(STUDIO, 'skins', key + '.js');
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, 'skins', key + '.js'));
  }
  const shorts = mode === 'shorts';
  const comp = composition || {};
  const numClamp = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
  const characterScale = numClamp(comp.characterScale, 0.4, 2.5, shorts ? 1.15 : 1);
  const characterX = numClamp(comp.characterX, 300, 980, shorts ? 640 : 560);
  const spacing = numClamp(comp.characterSpacing, 60, 320, shorts ? 90 : 240);
  const cameraZoom = numClamp(comp.cameraZoom, 0.6, 2.2, shorts ? 1.08 : 1);
  const camX = numClamp(comp.cameraX, 200, 1080, 640);
  const nUsed = Math.max(1, used.length);
  // A character is never allowed to grow past the headroom above the ground.
  // Custom skins may be taller (or shorter) than the built-in cast, so the
  // tallest skin in this film sets the maximum safe scale.
  const skinHeads = key => {
    try {
      const src = fs.readFileSync(path.join(STUDIO, 'skins', key + '.js'), 'utf8');
      const m = src.match(/["']?heads["']?\s*:\s*([0-9.]+)/);
      const h = m ? Number(m[1]) : 6.5;
      return Number.isFinite(h) && h >= 2 && h <= 20 ? h : 6.5;
    } catch (e) { return 6.5; }
  };
  const tallest = Math.max(6.5, ...used.map(skinHeads));
  // landscape sets draw a head at 68 px; portrait pframe uses 110 px. The extra
  // 0.7 head covers a crown / feather / bun above the nominal head top.
  const maxLandScale = Math.max(0.4, (520 - 30) / ((tallest + 0.7) * 68));
  const maxPortScale = Math.max(0.5, (1080 - 60) / ((tallest + 0.7) * 110));
  const landScale = Math.min(characterScale, maxLandScale);
  // guaranteed minimum distance between characters (no overlap / no crowding)
  const minGapLandscape = Math.max(110, Math.round(spacing * 0.55));
  const positions = shorts
    ? placeCharacters(nUsed, { lo: 430, hi: 850, baseCenter: characterX, preferredGap: spacing, minGap: Math.max(60, Math.round(spacing * 0.5)) })
    : placeCharacters(nUsed, { lo: 320, hi: 960, baseCenter: characterX, preferredGap: spacing, minGap: minGapLandscape });
  const scaleSuffix = ` scale=${num(landScale)}`;
  const cast = used.map((key, i) =>
    `actor ${NAME[key] || key} = skin ${key} at ${positions[i] != null ? positions[i] : 640}${facingFor(i, nUsed)}${scaleSuffix}`);
  const set = SET[used[0]] || 'hillside';

  const total = lines[lines.length - 1].end + 2;
  // Automatic cinematic framing owns the camera when it is on (default). It
  // guarantees whole-face close-ups for speaking lines and full-body (head to
  // feet) shots in between, so characters are never cropped. Explicit per-line
  // `cam:` lines are only used when auto framing / camera motion is turned off.
  const useAutoFraming = comp.autoFraming !== false && comp.cameraMotion !== false;
  const hasPerLineCamera = !useAutoFraming && lines.some(l => !!l.camera);
  const out = [];
  out.push('film ' + JSON.stringify(clean(title) || story.id) + ' ' + num(lines[lines.length - 1].end + 2) + 's');
  if (shorts) {
    // NATIVE PORTRAIT 9:16 generation. The scene itself is authored on a tall
    // 720x1280 canvas (not a 1280x720 landscape scene sliced later): portrait
    // full-bleed scenery, puppets kept inside safe margins, cluster centered,
    // heads/feet protected, no horizontal crop of key action, no distortion.
    const PW = 720, PH = 1280;
    const safeX = Math.round(PW * 0.09);                 // ~9% safe margin each side
    // map user's landscape-ish characterX (300..980 around 640) to a small offset
    const offset = Math.max(-120, Math.min(120, (characterX - 640) / 4));
    const baseX = PW / 2 + offset;
    const pscale = Math.min(numClamp(comp.characterScale, 0.5, 1.8, 1.15), maxPortScale);
    const n = Math.max(1, used.length);
    // safe horizontal band for puppets
    const lo = safeX + 10, hi = PW - safeX - 10;
    const bandW = Math.max(80, hi - lo);
    // A drawn puppet is about 1.58 rig units wide and one unit is 110 px at
    // scale 1. Keep centres at least a full body-width apart so characters never
    // overlap or crowd each other while they talk. If a big cast cannot fit, the
    // puppets are scaled down a little instead of being piled on top of each other.
    const FOOTPRINT_UNITS = 1.58, UNIT_PX = 110;
    const footprint = FOOTPRINT_UNITS * UNIT_PX * pscale;
    const desiredGap = Math.max(footprint * 1.02, Math.min(320, spacing * 1.6));
    let gap = Math.min(desiredGap, bandW / Math.max(1, n - 1));
    let placeScale = pscale;
    if (gap < footprint * 0.92) placeScale = Math.max(0.55, Math.min(pscale, gap / (FOOTPRINT_UNITS * UNIT_PX * 0.95)));
    const positions = placeCharacters(n, { lo, hi, baseCenter: baseX, preferredGap: gap, minGap: Math.max(40, Math.round(footprint * 0.9)) });
    out.push('set pframe');
    out.push('stage frameW=' + PW + ' frameH=' + PH + ' ground=' + (PH - 200) + ' scale=110');
    used.forEach((key, i) =>
      out.push(`actor ${NAME[key] || key} = skin ${key} at ${positions[i] != null ? positions[i] : PW / 2}${facingFor(i, n)} scale=${num(placeScale)}`));
    // portrait camera: centered, gentle zoom, never cropping the figure
    const camZ = numClamp(comp.cameraZoom, 0.8, 1.35, 1.06);
    out.push('0.0 cam: cut(to=' + num(PW / 2 + offset) + ', zoom=' + num(camZ) + ')');
    addSceneryAndMotion(out, { comp, shorts: true, width: PW, baseX: PW / 2 + offset, zoomBase: camZ, used, total, NAME, hasPerLineCamera, autoFraming: useAutoFraming, lines });
  } else {
    out.push('set ' + set);
    out.push(...cast);
    out.push('0.0 cam: cut(to=' + num(camX) + ', zoom=' + num(cameraZoom) + ')');
    addSceneryAndMotion(out, { comp, shorts: false, width: shorts ? 720 : 1280, baseX: camX, zoomBase: cameraZoom, used, total, NAME, hasPerLineCamera, autoFraming: useAutoFraming, lines });
  }

  const cues = [];
  for (const l of lines) {
    if (l.camera && !useAutoFraming) out.push(num(l.start) + ' ' + clean(l.camera));
    const t = num(l.start), dur = Math.max(0.6, l.dur);
    if (l.who !== 'narrator') {
      const calls = [];
      if (l.face && !/^(face|mood)\s*\(/.test(l.action || '')) calls.push('face(' + clean(l.face) + ')');
      if (l.action) calls.push(clean(l.action));
      calls.push('say(' + JSON.stringify(clean(l.text)) + ', for=' + num(dur) + ')');
      out.push(`${t} ${l.actorName || NAME[l.who] || l.who}: ${calls.join(', ')}`);
    }
    if (l.text) cues.push({ type: 'caption', start: l.start, end: l.start + dur, text: clean(l.text) });
  }
  const cardStart = Math.max(0, total - 1.6);
  cues.push({ type: 'card', start: cardStart, end: total, text: clean(title), sub: clean(sub) });

  const script = out.join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'film.char'), script, 'utf8');
  fs.writeFileSync(path.join(dir, 'cues.json'), JSON.stringify(cues, null, 2), 'utf8');
  return { script, cues, duration: total, dir };
}


function addSceneryAndMotion(out, { comp, shorts, width, baseX, zoomBase, used, total, NAME, hasPerLineCamera, autoFraming, lines }) {
  comp = comp || {};
  // background scenery + natural phenomena (unless disabled)
  const sceneryOn = comp.backgroundScenery !== false && comp.scenery !== false;
  if (sceneryOn) {
    const preset = comp.scene || comp.scenery || null;
    let kinds = comp.sceneryKinds || comp.background || null;
    if (!kinds) {
      if (typeof preset === 'string' && scenery.SCENE_PRESETS[preset]) kinds = scenery.SCENE_PRESETS[preset];
      else if (Array.isArray(preset)) kinds = preset;
      else kinds = scenery.SCENE_PRESETS[shorts ? 'village' : 'mountain'];
    }
    if (preset === 'everything') kinds = scenery.SCENERY;
    const lines = scenery.sceneryLines(kinds, { width, shorts });
    // scenery props are added before timing; place at time 0
    for (const l of lines) out.push(l);
  }
  // background characters (non-speaking, small scale at edges)
  const bgCharsOn = comp.backgroundCharacters !== false && comp.bgCharacters !== false;
  const bgKeys = comp.backgroundCharacters || comp.bgCharacters || (used.length >= 3 ? [] : used.slice(0, 0)); // opt-in list, or none
  const bgList = Array.isArray(bgKeys) ? bgKeys : [];
  if (bgCharsOn && bgList.length) {
    for (const l of scenery.backgroundActorLines(bgList, { width, shorts })) out.push(l);
  }
  // camera motion + multiple angles ("screen move here and there, render around")
  // Auto framing (default): a time-ordered shot plan with whole-face close-ups
  // while a character talks and full-body (head->feet) shots in between.
  if (autoFraming && comp.cameraMotion !== false) {
    const actorNames = used.map(k => (NAME[k] || k));
    const plan = shotplan.buildShotPlan({
      lines: lines || [],
      total: Math.max(1.5, total || 4),
      shorts,
      actorNames,
      baseX,
      zoomBase,
      multipleAngles: comp.multipleAngles !== false,
    });
    for (const l of plan) out.push(l);
    return;
  }
  // default: always add motion unless explicitly disabled; never fight explicit per-line `cam` camera
  const wantMotion = comp.cameraMotion !== false && !hasPerLineCamera;
  if (wantMotion) {
    const actorNames = used.map(k => (NAME[k] || k));
    const lines = scenery.cameraMotionLines({ duration: Math.max(1.5, total || 4), baseX, zoomBase, actorNames, shorts, multipleAngles: comp.multipleAngles !== false, start: 0 });
    // don't fight explicit per-line cameras; only add base motion. Keep it light.
    for (const l of lines) out.push(l);
  }
}

module.exports = { buildFilm, NAME, SET, refreshNames, placeCharacters, addSceneryAndMotion };
