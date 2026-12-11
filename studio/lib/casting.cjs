// Casting director. Chooses a Gemini voice + delivery style for every character,
// locally first, with GLM as the casting brain when a character is unknown.
'use strict';
const llm = require('./llm.cjs');

const LOCAL_VOICE_IDS = ['local:deep-male','local:warm-male','local:soft-female','local:narrator-deep','local:narrator-warm','local:british-male','local:bright-female','local:ml-deep','local:ml-warm','local:ml-light'];
const VOICES = ['Kore', 'Zephyr', 'Puck', 'Fenrir', 'Charon', 'Leda', 'Aoede', 'Sulafat', 'Gacrux', 'Sadachbia', 'Orus', 'Autonoe', 'Algieba', 'Achird', 'Vindemiatrix'];

const KNOWN = {
  narrator: { voice: 'Kore', style: 'warm, clear storyteller; gentle pace, honest emotion' },
  krishna: { voice: 'Zephyr', style: 'playful, warm, musical; a little mischief' },
  gopi: { voice: 'Leda', style: 'bright, affectionate, expressive' },
  hanuman: { voice: 'Fenrir', style: 'strong, loyal, energetic; deep chest voice' },
  shiva: { voice: 'Charon', style: 'calm, deep, timeless; slow and grounded' },
  rama: { voice: 'Sulafat', style: 'steady, kind, principled; clear articulation' },
  ganesha: { voice: 'Puck', style: 'cheerful, wise, friendly; light and bouncy' },
  durga: { voice: 'Aoede', style: 'fierce, protective, commanding; bright edge' },
  kali: { voice: 'Gacrux', style: 'intense, bold, primal; controlled power' },
  saraswati: { voice: 'Sadachbia', style: 'serene, musical, precise' },
  lakshmi: { voice: 'Vindemiatrix', style: 'graceful, generous, warm' },
  parvati: { voice: 'Autonoe', style: 'gentle, devoted, grounded' },
  indra: { voice: 'Orus', style: 'regal, confident, thunderous' },
  surya: { voice: 'Algieba', style: 'radiant, bright, authoritative' },
  vishnu: { voice: 'Achird', style: 'balanced, calm, cosmic' },
};

function clay(key) { return String(key || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

async function cast({ characters = [], language = 'en', topic = '', useAI = true } = {}) {
  const voices = { narrator: KNOWN.narrator.voice };
  const styles = { narrator: KNOWN.narrator.style };
  const unknown = [];
  for (const raw of characters) {
    const key = clay(raw);
    const known = KNOWN[key];
    if (known) { voices[raw] = known.voice; styles[raw] = known.style; }
    else unknown.push(raw);
  }
  let model = 'local-rules';
  let assignedBy = 'casting-rules';
  if (unknown.length && useAI) {
    const r = await llm.json({
      task: 'casting',
      system: 'You are a voice casting director. Choose from the allowed voice list only. Local voices (prefix local:) are offline. Reply with JSON. Match persona, age, energy and gender as well as possible.',
      prompt: `Language: ${language}\nTopic: ${topic}\nCharacters needing voices: ${unknown.join(', ')}\n)}', ')}\nReturn {"cast":[{"character":"","voice":"","style":"one sentence delivery direction"}]}`,
      maxTokens: 800,
      temperature: 0.4,
    }).catch(() => null);
    if (r && r.ok && r.data && Array.isArray(r.data.cast)) {
      for (const c of r.data.cast) {
        if (!c.character) continue;
        const allowed = VOICES.concat(LOCAL_VOICE_IDS); const v = allowed.includes(c.voice) ? c.voice : 'Zephyr';
        voices[c.character] = v;
        styles[c.character] = String(c.style || KNOWN.narrator.style).slice(0, 200);
      }
      model = r.model || 'glm';
      assignedBy = 'glm-casting';
    } else {
      const fallback = ['Zephyr', 'Leda', 'Fenrir', 'Sulafat', 'Puck', 'Aoede'];
      unknown.forEach((c, i) => { voices[c] = fallback[i % fallback.length]; styles[c] = 'natural, expressive puppet delivery'; });
    }
  } else {
    unknown.forEach((c, i) => { voices[c] = KNOWN[clay(c)]?.voice || ['Zephyr', 'Leda', 'Fenrir', 'Sulafat', 'Puck', 'Aoede'][i % 6]; styles[c] = 'natural, expressive puppet delivery'; });
  }
  return { ok: true, voices, styles, assignedBy, model, language, note: 'Voices can be overridden in the Create tab.' };
}

module.exports = { cast, VOICES, KNOWN };
