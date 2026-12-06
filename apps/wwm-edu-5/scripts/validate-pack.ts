// Validate one question-pack JSON file: npx tsx scripts/validate-pack.ts <file.json> [minPerTier]
import { readFileSync } from 'node:fs';
import { validatePack } from '../src/content/schema';

const file = process.argv[2];
const minPerTier = Number(process.argv[3] ?? 30);
const result = validatePack(JSON.parse(readFileSync(file, 'utf8')));
if (!result.ok) {
  console.error(`INVALID ${file}\n${result.errors.join('\n')}`);
  process.exit(1);
}
const counts = { standard: 0, advanced: 0 };
const answerSlots = [0, 0, 0, 0];
for (const question of result.pack.questions) {
  counts[question.difficulty] += 1;
  answerSlots[question.choices.indexOf(question.answer)] += 1;
}
console.log(`OK ${result.pack.id}: ${counts.standard} standard / ${counts.advanced} advanced; answer positions as authored ${answerSlots.join('/')}`);
if (counts.standard < minPerTier || counts.advanced < minPerTier) {
  console.error(`Needs at least ${minPerTier} per tier.`);
  process.exit(1);
}
