// Background scenery + background characters + camera motion for CharAI films.
// Emits valid CharAI lines: `prop <kind> as Name at X`, small-scale background actors, and cam moves.
'use strict';

// scenery prop kinds available in extras/props
const SCENERY = ['house', 'mountain', 'hill', 'river', 'rock', 'tree', 'sun', 'moon', 'cloud', 'star', 'rain', 'snow', 'lightning', 'fog', 'waterfall'];
// natural phenomena subset (animated-looking background)
const PHENOMENA = ['sun', 'moon', 'cloud', 'rain', 'snow', 'lightning', 'fog', 'star', 'river', 'waterfall'];
const GROUND = ['house', 'mountain', 'hill', 'river', 'rock', 'tree', 'waterfall'];
// default scene scenery picks
const SCENE_PRESETS = {
  village: ['hill', 'house', 'tree', 'sun', 'cloud'],
  mountain: ['mountain', 'hill', 'cloud', 'sun'],
  river: ['hill', 'river', 'tree', 'cloud'],
  forest: ['tree', 'hill', 'fog'],
  night: ['moon', 'star', 'cloud'],
  rocks: ['rock', 'hill', 'mountain', 'cloud'],
  mountains: ['mountain', 'hill', 'cloud', 'sun'],
  houses: ['house', 'tree', 'hill', 'sun'],
  everything: null, // resolved at runtime to all SCENERY
  storm: ['cloud', 'rain', 'lightning', 'fog'],
  snow: ['snow', 'mountain', 'cloud'],
};

function num(n) { return (Math.round(n * 100) / 100).toString(); }
function safe(s) { return String(s || '').replace(/["\\]/g, '').replace(/\r?\n/g, ' ').trim(); }

// Add background scenery props across a width. Returns CharAI lines.
function sceneryLines(kinds, { width = 720, shorts = true, groundBase = null } = {}) {
  let list = (Array.isArray(kinds) ? kinds : [kinds]).filter(Boolean);
  if (list.includes('everything') || list.includes('all')) list = SCENERY.slice();
  list = list.filter(k => SCENERY.includes(k));
  if (!list.length) return [];
  const W = width, safe = Math.round(W * 0.06);
  const lines = [];
  // place scenery in background band; spread across width; nothing in the central speaking zone
  const n = list.length;
  list.forEach((kind, i) => {
    let x;
    if (['sun', 'moon', 'star'].includes(kind)) x = i % 2 === 0 ? safe + 20 : W - safe - 20; // corners
    else if (['cloud', 'fog', 'rain', 'snow', 'lightning', 'star'].includes(kind)) x = Math.round((i + 0.5) * (W / n)); // across sky
    else x = Math.round(safe + (i + 0.5) * ((W - 2 * safe) / n)); // ground scenery
    const name = kind + (i ? i : '');
    lines.push(`prop ${kind} as ${name} at ${x}`);
  });
  return lines;
}

// Background (non-speaking) puppets: small scale at edges, not in the talking zone.
function backgroundActorLines(keys, { width = 720, shorts = true, scale = 0.45 } = {}) {
  const used = (Array.isArray(keys) ? keys : []).filter(Boolean);
  if (!used.length) return [];
  const W = width, safe = Math.round(W * 0.06);
  return used.map((key, i) => {
    const side = i % 2 === 0 ? safe + Math.round(W * 0.03) : W - safe - Math.round(W * 0.03);
    const name = 'bg_' + key;
    return `actor ${name} = skin ${key} at ${side} scale=${num(scale)}${i % 2 === 0 ? '' : ' facing left'}`;
  });
}

// Camera motion: pan, zoom, cut angles, follow, frame close-ups, shake, home. "screen move here and there, render around".
// Emits a rich shot list per scene. `angles` variants produce multiple-angle coverage.
function cameraMotionLines({ duration = 4, baseX = 360, zoomBase = 1.06, actorNames = [], shorts = true, multipleAngles = true, start = 0 } = {}) {
  const names = actorNames.filter(Boolean);
  const cx = baseX;
  const d = shorts ? 28 : 56;
  const wide = num(Math.max(0.85, zoomBase - 0.18));
  const D = Math.max(1.2, duration || 4);
  const a = names[0] || null, b = names[1] || null;
  const evts = [];
  const push = (t, line) => evts.push({ t: start + t, line });
  push(0, `cam: cut(to=${num(cx)}, zoom=${wide})`);
  push(0.3, `cam: zoom(to=${num(zoomBase)}, over=0.5)`);
  // smooth pan left/right, spaced & non-overlapping on the pos channel
  push(D * 0.22, `cam: pan(to=${num(cx + d)}, over=0.45)`);
  push(D * 0.40, `cam: pan(to=${num(cx - d)}, over=0.45)`);
  push(D * 0.55, `cam: pan(to=${num(cx)}, over=0.4)`);
  if (multipleAngles) {
    // multiple angles: tight + two-shot + settled wide
    if (a) push(D * 0.48, `cam: frame(on=${a}, top=head, bottom=waist, x=0.5, over=0.6, pad=0.12)`);
    if (a && b) push(D * 0.66, `cam: frame(on=${a}+${b}, top=head, bottom=thigh, over=0.6, pad=0.1)`);
    push(D * 0.72, `cam: cut(to=${num(cx)}, zoom=${num(zoomBase + 0.18)})`);
    push(D * 0.80, `cam: pan(to=${num(cx + (shorts ? 18 : 36))}, over=0.4)`);
  }
  push(Math.max(0.7, D - 0.45), `cam: home(over=0.4)`);
  push(Math.max(0.8, D - 0.3), `cam: zoom(to=${num(zoomBase)}, over=0.35)`);
  // global time order + stable
  evts.sort((x, y) => x.t - y.t || 0);
  return evts.map(e => `${num(e.t)} ${e.line}`);
}
module.exports = { SCENERY, PHENOMENA, GROUND, SCENE_PRESETS, sceneryLines, backgroundActorLines, cameraMotionLines };
