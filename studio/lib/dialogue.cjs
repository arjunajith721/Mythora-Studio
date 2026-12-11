// AI dialogue director: writes a real back-and-forth conversation between the
// studio's puppets (not a monologue), so two or more characters talk to each
// other and that conversation becomes a video.
'use strict';
const llm = require('./llm.cjs');

const LANG_NAME = { hi: 'Hindi', en: 'English', ml: 'Malayalam' };
const FACE = ['neutral', 'happy', 'scared', 'determined', 'surprised', 'sad', 'proud', 'excited', 'angry'];
const ACTION = ['nod()', 'bow()', 'point(at=650)', 'reach(at=620)', 'clap(times=2)', 'cheer()', 'look(at=front)', 'wave()'];

function cleanText(s) {
  // The film is one statement per line; strip characters that would break a
  // CharAI `say("...")` call or a `who:` prefix line.
  return String(s || '').replace(/[\r\n]+/g, ' ').replace(/["\\]/g, '').replace(/\s+/g, ' ').trim();
}

function safeName(s) {
  return String(s || '').replace(/[^A-Za-z0-9 _-]/g, '').trim();
}

// Turn structured dialogue lines into the script text the studio already parses.
function toScript(lines) {
  // No `narrator:` / `Krishna:` speaker labels; the `lines[].who` metadata still
  // carries speaker info for voice routing, but the spoken script is text-only.
  return (lines || [])
    .map(l => cleanText(l.text))
    .filter(Boolean)
    .join('\n');
}

// Deterministic fallback so the button always produces something usable when
// the model team is offline. Short, alternating, on-topic lines.
function fallbackDialogue({ characters = [], topic = '', language = 'en', lineCount = 8 }) {
  const names = characters.map(c => c.name).filter(Boolean);
  const a = names[0] || 'Krishna';
  const b = names[1] || a;
  const t = cleanText(topic) || 'a small question about the day';
  const bank = [
    { who: 'narrator', text: `The story begins: ${t}.` },
    { who: a, text: 'Did you see what happened here?' },
    { who: b, text: 'I saw it, but I do not believe it.' },
    { who: a, text: 'Then look again. The truth is standing in front of you.' },
    { who: b, text: 'You always say that, and you are always smiling.' },
    { who: a, text: 'A smile is not a lie. It is a door.' },
    { who: b, text: 'Then open it. I am listening.' },
    { who: 'narrator', text: 'And so the two of them talked until the sun went down.' },
  ];
  const out = [];
  for (let i = 0; i < Math.max(4, Math.min(14, lineCount)); i++) {
    const row = bank[i % bank.length];
    out.push({ who: row.who === 'narrator' ? 'narrator' : (i % 2 ? b : a), text: row.text });
  }
  return { ok: true, title: cleanText(topic) || 'A Conversation', lines: out, script: toScript(out), source: 'fallback' };
}

async function writeDialogue(opts) {
  const o = opts || {};
  const characters = (Array.isArray(o.characters) ? o.characters : [])
    .map(c => (typeof c === 'string' ? { key: c, name: safeName(c) } : { key: String(c.key || ''), name: safeName(c.name || c.key) }))
    .filter(c => c.name);
  const language = LANG_NAME[o.language] ? o.language : 'en';
  const format = o.format === 'video' ? 'long-form vertical-format video' : 'YouTube Short';
  const topic = cleanText(o.topic) || 'a small disagreement between friends';
  const lineCount = Math.max(4, Math.min(14, +o.lineCount || 8));
  const pace = o.pace === 'video' ? 'video' : 'short';
  if (!characters.length) return { ok: false, error: 'Pick at least one character.' };

  const cast = characters.map(c => `${c.name} (use exactly "${c.name}")`).join(', ');
  const style = o.style || null;
  const styleLine = style
    ? `Storytelling style reference: ${style.en || style.slug}${style.category ? ' (' + style.category + ')' : ''}. Match its rhythm and imagery as a tone reference only; never copy or name a real film, artist or performance. Describe the story world only — never mention cameras, rods, brushes, screens, code, puppets, the style name, or how the film is made. ${String(style.brief || '').slice(0, 700)}`
    : '';
  const prompt = [
    `Write a spoken conversation for a Hindu-mythology puppet ${format}.`,
    `Characters available: ${cast}.`,
    `Language: ${LANG_NAME[language]}. Write every line in ${LANG_NAME[language]}.`,
    `Topic: ${topic}`,
    styleLine,
    `The characters MUST talk TO EACH OTHER: alternate speakers, ask questions, answer, react, disagree, then resolve. Do not write a monologue.`,
    `Anything can speak, not just people: characters AND houses (who="house") can talk to each other.`,
    `A single narrator (who="narrator") EXPLAINS what is being said: opens, clarifies, comments on each exchange, and summarizes the moral. The rest are character/house dialogue.`,
    `Exactly ${lineCount} lines total. Keep each line short enough to say in ${pace === 'video' ? '2-5' : '1.5-4'} seconds.`,
    `Give each character line a face mood (${FACE.join(', ')}) and one simple action.`,
    `Family-safe, warm, culturally respectful, with a small moral. No analytics, no camera directions.`,
    `Return strict JSON: {"title":"","lines":[{"who":"<exact character name or narrator>","text":"","face":"happy","action":"nod()"}]}`,
  ].join('\n');

  const r = await llm.json({
    task: 'script',
    system: 'You are a dialogue director for Mythora Puppet Gods, a family-safe mythology puppet studio. You write natural conversations where characters actually respond to each other. Reply with JSON only.',
    prompt,
    maxTokens: 1800,
    temperature: 0.75,
  }).catch(e => ({ ok: false, data: null, error: String(e.message || e) }));

  const data = r.ok && r.data ? r.data : null;
  const raw = data && Array.isArray(data.lines) ? data.lines : null;
  if (!raw || !raw.length) {
    const fb = fallbackDialogue({ characters, topic, language, lineCount });
    return { ...fb, error: r.error || 'model unavailable', provider: r.provider || null };
  }

  const byLower = new Map(characters.map(c => [c.name.toLowerCase(), c.name]));
  const seen = new Set();
  const lines = [];
  for (const row of raw) {
    let who = cleanText(row && (row.who || row.speaker || row.character)) || 'narrator';
    if (who.toLowerCase() === 'narrator') who = 'narrator';
    else who = byLower.get(who.toLowerCase()) || null;
    if (!who) continue;                    // never invent a speaker that has no skin
    const text = cleanText(row && (row.text || row.line || row.dialogue));
    if (!text) continue;
    const key = who.toLowerCase() + '|' + text.toLowerCase();
    if (seen.has(key)) continue;           // no repeated line
    seen.add(key);
    const face = FACE.includes(String(row.face || '').toLowerCase()) ? String(row.face).toLowerCase() : undefined;
    const action = ACTION.includes(String(row.action || '')) ? String(row.action) : undefined;
    lines.push({ who, text, face, action });
  }
  if (lines.length < 3) {
    const fb = fallbackDialogue({ characters, topic, language, lineCount });
    return { ...fb, error: 'model returned no usable dialogue', provider: r.provider || null };
  }

  const title = cleanText(data.title) || cleanText(topic) || 'A Conversation';
  return {
    ok: true,
    title,
    language,
    format: o.format === 'video' ? 'video' : 'shorts',
    lines,
    script: toScript(lines),
    style: style ? { slug: style.slug, en: style.en, category: style.category || null } : null,
    provider: r.provider || null,
    model: r.model || null,
  };
}

module.exports = { writeDialogue, toScript, fallbackDialogue, cleanText };
