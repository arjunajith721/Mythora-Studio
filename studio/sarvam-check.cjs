// Minimal Sarvam sanity check: one chat completion with sarvam-105b-conversations.
// Reads SARVAM_API_KEY from the environment (.env). Never prints the key.
'use strict';
const { SarvamAIClient } = require('sarvamai');

async function main() {
  const key = process.env.SARVAM_API_KEY;
  if (!key) {
    console.error('SARVAM_API_KEY missing. Paste it into studio/.env (SARVAM_API_KEY=...) and run with node --env-file=studio/.env.');
    process.exit(1);
  }
  const client = new SarvamAIClient({ apiSubscriptionKey: key });
  const response = await client.chat.completions({
    model: 'sarvam-105b-conversations',
    messages: [{ role: 'user', content: 'What is the capital of India?' }],
  });
  console.log('Reply:', response.choices[0].message.content);
}

main().catch(e => { console.error('Error:', e && e.message ? e.message : String(e)); process.exit(1); });
