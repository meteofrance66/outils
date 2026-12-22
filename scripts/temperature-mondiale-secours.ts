// Copie de secours de la température mondiale (HadCRUT5), servie par /api/temperature-mondiale/ quand le Met Office ne répond pas.
// À relancer de temps en temps : npx tsx scripts/temperature-mondiale-secours.ts
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ecart, record } from '../src/lib/temperature-mondiale/donnees';
import { lireHadcrut5 } from '../src/lib/temperature-mondiale/met-office';

async function main() {
  const s = await lireHadcrut5();
  writeFileSync(resolve(__dirname, '../src/lib/temperature-mondiale/secours.json'), `${JSON.stringify(s)}\n`);
  const r = record(s);
  console.log(`HadCRUT5 ${s.version}, ${s.annees[0]} à ${s.dernierMois} (${s.mois} mois en ${s.annees[s.annees.length - 1]}), record ${r.annee} ${ecart(r.v)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
