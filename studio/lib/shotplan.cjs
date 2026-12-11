// Cinematic shot planner for studio films.
//
// Goals:
//   * a speaking character shows its whole face (a head -> chin close-up, with
//     headroom, so a crown / turban is never cut)
//   * the video always returns to full-body shots. Full-body shots use the
//     engine's home camera at zoom 1, which is measured to keep the real head
//     top and the feet inside the frame with a margin (no crop, ever)
//   * every `cam` statement is emitted in forward time order and the `frame`
//     channel never overlaps (CharAI rule), so check.cjs stays error-free
//
// It only produces CharAI `cam:` lines. buildFilm() decides when to use it.
'use strict';

const round = n => Math.round(n * 100) / 100;
const uniq = list => {
  const out = [];
  for (const x of list || []) if (x && !out.includes(x)) out.push(x);
  return out;
};

// A true face close-up. `head` is the real top of the drawing (crown, bun,
// turban included); `chin` is the bottom of the face. pad adds 90% headroom, so
// the face occupies roughly half the frame with room above and below.
function faceShot(name, over, pad) {
  return `cam: frame(on=${name}, top=head, bottom=chin, x=0.5, over=${round(over)}, pad=${round(pad)})`;
}

// A medium shot: whole face plus chest. Used for narration / variety.
function mediumShot(name, over, pad) {
  return `cam: frame(on=${name}, top=head, bottom=chest, x=0.5, over=${round(over)}, pad=${round(pad)})`;
}

function buildShotPlan(opts) {
  const o = opts || {};
  const lines = Array.isArray(o.lines) ? o.lines : [];
  const total = Math.max(1.2, +o.total || 4);
  const shorts = o.shorts !== false;
  const names = uniq(o.actorNames || []);
  if (!names.length) return [];
  const multipleAngles = o.multipleAngles !== false;
  const baseX = Number.isFinite(+o.baseX) ? +o.baseX : 360;

  const over = shorts ? 0.26 : 0.32;       // face / medium tween
  const backOver = shorts ? 0.3 : 0.36;    // pull back to full body
  const gapOver = shorts ? 0.26 : 0.3;

  const events = [];
  let seq = 0;
  let frameEnd = 0;   // end of the last frame/home statement
  let lastFullEnd = -1;
  let inFrame = false; // is a face/medium close-up currently the active camera?

  // `cam: frame` / `cam: home` share the frame channel: never overlap.
  const pushFrame = (t, text, ov) => {
    const start = Math.max(0, Math.max(+t || 0, frameEnd + 0.02));
    events.push({ t: start, seq: seq++, line: text });
    frameEnd = start + ov;
    inFrame = true;
    return start;
  };

  // Whole cast, head to feet, using the base home camera at zoom 1. The engine
  // keeps the real head top and the feet ~200px inside a 1280-tall frame.
  const fullBody = (t, ov, gap) => {
    if (!inFrame) return;            // already on the uncropped base camera
    const start = Math.max(+t || 0, gap ? lastFullEnd + 0.02 : 0);
    pushFrame(start, 'cam: home(over=' + round(ov) + ')', ov);
    events.push({ t: start, seq: seq++, line: 'cam: cut(to=' + round(baseX) + ', zoom=1)' });
    lastFullEnd = start + ov;
    inFrame = false;
  };

  // Opening: the base camera (set at t=0) is already a full-body shot.
  events.push({ t: 0, seq: seq++, line: 'cam: cut(to=' + round(baseX) + ', zoom=1)' });

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i] || {};
    const start = Math.max(0, +l.start || 0);
    const dur = Math.max(0.45, +l.dur || 0.6);
    const end = +l.end || start + dur;
    const speaker = [l.actorName, l.who].find(x => x && names.includes(x)) || null;

    if (speaker) {
      if (dur >= 1.05) {
        // Face fills the frame while the character speaks.
        pushFrame(start + 0.02, faceShot(speaker, over, 0.9), over);
        // Pull back to the whole body inside the same line, so the viewer sees
        // the complete character (head to feet) before the next cut.
        const fb = Math.max(frameEnd + 0.06, start + Math.max(0.62, dur * 0.55));
        if (fb < end - 0.18) fullBody(fb, backOver, true);
      } else {
        // Very short line: no time for a close-up, stay on the full body.
        fullBody(start + 0.02, gapOver, true);
      }
    } else {
      // Narrator / scene voice: full cast, whole bodies.
      fullBody(start + 0.02, backOver, true);
      if (multipleAngles && names.length && dur > 2.4) {
        const mt = Math.max(frameEnd + 0.12, start + dur * 0.58);
        if (mt < end - 0.55) pushFrame(mt, mediumShot(names[i % names.length], over, 0.4), over);
      }
    }

    // In the pause before the next line, settle on the whole cast again.
    const next = lines[i + 1];
    if (next) {
      const gap = (+next.start || 0) - end;
      if (gap > 0.2) {
        const gt = end + Math.min(0.14, gap * 0.3);
        if (gt < (+next.start) - 0.14 && gt >= frameEnd) fullBody(gt, gapOver, true);
      }
    }
  }

  // Finale: whole cast, then hand the camera home for the closing card.
  const fin = Math.max(frameEnd + 0.05, total - 1.0);
  if (fin < total - 0.3) fullBody(fin, 0.34, true);
  if (inFrame) {
    const ht = Math.max(frameEnd + 0.04, total - 0.45);
    if (ht < total - 0.04) pushFrame(ht, 'cam: home(over=0.4)', 0.4);
  }

  events.sort((a, b) => a.t - b.t || a.seq - b.seq);
  // Drop an immediate repeat of the exact same shot.
  const out = [];
  for (const e of events) {
    const prev = out[out.length - 1];
    if (prev && prev.line === e.line && e.t - prev.t < 0.4) continue;
    out.push(e);
  }
  return out.map(e => `${round(e.t)} ${e.line}`);
}

function hasFullBodyShot(planLines) {
  return (planLines || []).some(l => /cam: (home|cut)\(/.test(l));
}
function hasFaceShot(planLines) {
  return (planLines || []).some(l => /cam: frame\([^)]*bottom=(chin|chest|waist)/.test(l));
}

module.exports = { buildShotPlan, hasFullBodyShot, hasFaceShot, faceShot, mediumShot };
