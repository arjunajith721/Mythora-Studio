'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const shotplan = require(path.join(ROOT, 'studio/lib/shotplan.cjs'));
const { buildFilm } = require(path.join(ROOT, 'studio/lib/film.cjs'));
const { fallbackDialogue, toScript } = require(path.join(ROOT, 'studio/lib/dialogue.cjs'));
const { loadEngine } = require(path.join(ROOT, 'tools/check.cjs'));

function tmpDir(name) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mythora-' + name + '-'));
  return d;
}
function clean(d) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* */ } }

function linesTwo() {
  return [
    { who: 'narrator', actorName: 'narrator', text: 'Once upon a time', start: 0.2, dur: 2.2, end: 2.4 },
    { who: 'krishna', actorName: 'Krishna', text: 'Where is the butter?', start: 2.6, dur: 2.0, end: 4.6 },
    { who: 'gopi', actorName: 'Gopi', text: 'You ate it!', start: 4.8, dur: 1.6, end: 6.4 },
    { who: 'krishna', actorName: 'Krishna', text: 'No, I did not.', start: 6.6, dur: 1.2, end: 7.8 },
  ];
}

test('shot plan is forward time-ordered and has face + full-body shots', () => {
  const plan = shotplan.buildShotPlan({ lines: linesTwo(), total: 9.8, shorts: true, actorNames: ['Krishna', 'Gopi'], baseX: 360, zoomBase: 1.06 });
  const times = plan.map(l => parseFloat(l));
  for (let i = 1; i < times.length; i++) assert.ok(times[i] >= times[i - 1], 'cam statements must go forward in time');
  assert.ok(shotplan.hasFaceShot(plan), 'plan must include a whole-face shot');
  assert.ok(shotplan.hasFullBodyShot(plan), 'plan must include a full-body shot');
  // Face close-up is head -> chin with headroom; never a bare head crop.
  assert.ok(plan.some(l => /frame\([^)]*top=head, bottom=chin/.test(l)));
  assert.ok(plan.some(l => /bottom=chin/.test(l) && /pad=0\.9/.test(l)));
});

test('full-body shots return home to zoom 1 (uncropped base camera)', () => {
  const plan = shotplan.buildShotPlan({ lines: linesTwo(), total: 9.8, shorts: true, actorNames: ['Krishna', 'Gopi'], baseX: 360, zoomBase: 1.06 });
  const homes = plan.filter(l => /cam: home\(/.test(l));
  assert.ok(homes.length >= 2, 'returns to the base camera between speaking lines');
  for (const h of homes) {
    const t = parseFloat(h);
    assert.ok(plan.some(l => parseFloat(l) === t && /cam: cut\(to=360, zoom=1\)/.test(l)), 'home pairs with zoom=1 for a full-body base shot');
  }
});

test('the frame/home channel never overlaps', () => {
  const plan = shotplan.buildShotPlan({ lines: linesTwo(), total: 9.8, shorts: true, actorNames: ['Krishna', 'Gopi'], baseX: 360, zoomBase: 1.06 });
  const frames = [];
  for (const l of plan) {
    const m = l.match(/^([\d.]+) cam: (frame|home)\(.*?over=([\d.]+)/);
    if (m) frames.push({ t: +m[1], over: +m[3] });
  }
  for (let i = 1; i < frames.length; i++) {
    assert.ok(frames[i].t >= frames[i - 1].t + frames[i - 1].over - 1e-6, 'a frame/home tween must finish before the next one starts');
  }
});

test('auto framing ignores a stale per-line camera; manual mode keeps it', () => {
  const d1 = tmpDir('auto');
  const d2 = tmpDir('manual');
  const lines = linesTwo().map(l => ({ ...l, camera: 'cam: frame(on=Krishna, top=head, bottom=chest, over=0)' }));
  try {
    const auto = buildFilm({ dir: d1, story: { id: 't', skins: ['krishna'] }, lang: 'en', mode: 'shorts', lines, title: 'T', sub: '', composition: { scene: 'village' } });
    assert.ok(!/bottom=chest/.test(auto.script), 'auto framing owns the camera');
    assert.ok(/bottom=chin/.test(auto.script), 'auto framing still shows the face');
    assert.ok(/zoom=1\)/.test(auto.script), 'auto framing still shows the full body');

    const manual = buildFilm({ dir: d2, story: { id: 't', skins: ['krishna'] }, lang: 'en', mode: 'shorts', lines, title: 'T', sub: '', composition: { scene: 'village', autoFraming: false, cameraMotion: false } });
    assert.ok(/bottom=chest/.test(manual.script), 'manual mode honours the authored camera');
  } finally { clean(d1); clean(d2); }
});

test('compiled full-body shots keep the real head top and feet inside the frame', () => {
  const d = tmpDir('measure');
  try {
    buildFilm({ dir: d, story: { id: 't', skins: ['krishna', 'gopi'] }, lang: 'en', mode: 'shorts', lines: linesTwo(), title: 'T', sub: '', composition: { scene: 'village' } });
    const eng = loadEngine(d);
    const film = eng.CharStage.compile(eng.CharScript.parse(fs.readFileSync(path.join(d, 'film.char'), 'utf8')), eng.lib, {});
    const fh = film.set.frameH || 1280;
    let checked = 0;
    for (let t = 0; t <= film.duration; t += 0.05) {
      const cam = film.camera(t);
      if (cam.z > 1.001) continue;               // only the guaranteed full-body base shot
      checked++;
      for (const A of film.actors) {
        const s = A.sample(t);
        // 1.25 is a generous crown allowance above the measured body height
        const head = s.y - (A.perf.height || 3 * (A.perf.scale || 1)) * 1.25;
        const [, headY] = film.toScreen([s.x, head], cam, 1);
        const [, feetY] = film.toScreen([s.x, s.y], cam, 1);
        assert.ok(headY >= -1, `${A.name} head is cropped at t=${t.toFixed(2)} (y=${headY.toFixed(1)})`);
        assert.ok(feetY <= fh + 1, `${A.name} feet are cropped at t=${t.toFixed(2)} (y=${feetY.toFixed(1)})`);
      }
    }
    assert.ok(checked > 8, 'the film spends real time on full-body shots');
  } finally { clean(d); }
});

test('a landscape film also gets face close-ups and full-body shots', () => {
  const d = tmpDir('landscape');
  try {
    const b = buildFilm({ dir: d, story: { id: 't', skins: ['krishna', 'gopi'] }, lang: 'en', mode: 'video', lines: linesTwo(), title: 'T', sub: '', composition: { scene: 'mountain' } });
    assert.ok(/bottom=chin/.test(b.script));
    assert.ok(/cam: home\(/.test(b.script));
    assert.ok(/zoom=1\)/.test(b.script));
  } finally { clean(d); }
});

test('fallback dialogue makes characters talk to each other, not a monologue', () => {
  const r = fallbackDialogue({ characters: [{ key: 'krishna', name: 'Krishna' }, { key: 'gopi', name: 'Gopi' }], topic: 'the missing butter', lineCount: 8 });
  assert.equal(r.ok, true);
  const speakers = new Set(r.lines.map(l => l.who));
  assert.ok(speakers.has('Krishna') && speakers.has('Gopi'), 'both characters speak');
  assert.ok(r.lines.filter(l => l.who === 'Krishna').length >= 2);
  assert.ok(r.lines.filter(l => l.who === 'Gopi').length >= 2);
  const script = toScript(r.lines);
  // no speaker-name labels in the spoken script; `lines[].who` keeps speaker routing
  assert.ok(script.trim().length > 0);
  assert.ok(!/^(narrator|Krishna|Gopi):/m.test(script));
  assert.match(script, /The story begins/);
});

test('dialogue text is sanitized for a one-line CharAI statement', () => {
  const script = toScript([{ who: 'Krishna', text: 'He said "hi"\nand left\\' }]);
  // No `narrator:`/`Krishna:` speaker labels; speaker stays in lines[].who for voice routing.
  assert.equal(script, 'He said hi and left');
});
