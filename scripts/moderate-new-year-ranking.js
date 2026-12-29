import { readFile } from 'node:fs/promises';

const rank = Number(process.argv[2]);
if (!Number.isSafeInteger(rank) || rank < 1) throw new Error('Usage: node scripts/moderate-new-year-ranking.js <rank>');
const secrets = JSON.parse(await readFile(new URL('../.env.new-year-secrets.json', import.meta.url), 'utf8'));
const response = await fetch('https://new-year-quiz-2027-api.shinchoku-kanri-bot.workers.dev/api/admin/anonymize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secrets.ADMIN_TOKEN}` },
    body: JSON.stringify({ rank }),
});
if (!response.ok) throw new Error(`Anonymization failed (${response.status})`);
console.log(`Rank ${rank} was anonymized. Re-registration of its name is disabled.`);
