// Title generator. Accurate, non-clickbait, no keyword stuffing. No guaranteed performance. Optional Gemini AI.
'use strict';
const { generate } = require('../llm.cjs');

function generateTitles({ title, topic, character, format = 'video', series, language = 'en' } = {}) {
  const base = clean(title || topic || 'Puppet Story'); const name = clean(character || ''); const s = clean(series || '');
  const stem = (name ? name + ' ' : '') + base; const shorts = format === 'shorts';
  const options = shorts ? [base, `${base} — in one minute`, `What really happens in ${base}?`, `${name ? name + ': ' : ''}${base}`, `${base} #Shorts`, s ? `${s}: ${base}` : `${base} — short story`] : [base, `${stem} — the full story`, `What happens in ${base}?`, `${base}: a puppet retelling`, `${name ? name + ' and ' : ''}${base}`, s ? `${s}: ${base}` : `${base} — original puppet story`, `${base} explained`];
  const cleaned = uniq(options.map(clean)).filter(Boolean);
  return { options: cleaned, recommended: cleaned[0], note: 'Accurate; non-misleading; no keyword stuffing; no guaranteed ranking.', language, format };
}

async function generateTitlesAI(ep) {
  const local = generateTitles(ep);
  const system = 'You are a YouTube SEO copywriter. Produce accurate, non-clickbait, search-friendly titles. Do NOT invent facts or search-volume. No keyword stuffing. Respond with a JSON array of 5 strings.';
  const prompt = `Story title: ${ep.title || ep.topic || ''}\nSummary: ${ep.summary || ep.description || ''}\nCharacters: ${(ep.characters || ep.skins || []).join(', ')}\nFormat: ${ep.format || 'video'}\nSeries: ${ep.series || ''}\nLanguage: ${ep.language || 'en'}\nReturn JSON array of 5 title strings.`;
  const r = await generate({ system, prompt, task: 'seo' });
  const options = (r.ok ? parseArray(r.text) : null) || local.options;
  return { ...local, options, recommended: options[0], generatedBy: r.ok ? (r.provider || 'local') : 'local-fallback', aiError: r.ok ? null : (r.error || null) };
}
function parseArray(text) { try { const m = text.match(/\[[\s\S]*\]/); const a = JSON.parse(m ? m[0] : text); return Array.isArray(a) ? a.map(clean).filter(Boolean) : null; } catch (e) { return null; } }
function clean(s) { return String(s || '').replace(/["\\\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100); }
function uniq(a) { return [...new Set(a)]; }
module.exports = { generateTitles, generateTitlesAI };
