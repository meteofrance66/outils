// Choix entre la copie du VPS3.1 et celle de GitHub : npx tsx --conditions=react-server scripts/selftest-sources-copies.ts
import assert from 'node:assert/strict';
import { lireDepartement, passageCourant } from '../src/lib/carte-meteo/sources';

interface Simulee {
  run: string;
  heures: number;
  /** Communes publiées par département. */
  deps: Record<string, number>;
  /** Dernière échéance réellement présente dans les fichiers (par défaut : run + heures). */
  fin?: string;
  sansFichiers?: boolean;
  eteinte?: boolean;
}

const fin = (c: Simulee) => c.fin ?? new Date(Date.parse(c.run) + c.heures * 3_600_000).toISOString();

async function main() {
  const originalFetch = globalThis.fetch;
  const originalNow = Date.now;
  const originalError = console.error;
  let now = originalNow();
  Date.now = () => now;
  console.error = () => {};
  let copies: { vps: Simulee; github: Simulee };
  let fichiersLus: string[] = [];
  globalThis.fetch = (async (entree: string) => {
    const url = String(entree);
    const nom = url.startsWith('https://data.alertes-meteo.com') ? 'vps' : 'github';
    const copie = copies[nom];
    if (copie.eteinte) return new Response('', { status: 404 });
    if (url.endsWith('/index.json')) {
      const departments = Object.fromEntries(Object.entries(copie.deps).map(([d, communes]) => [d, { communes }]));
      return Response.json({ generated_at: copie.run, model: { run_time: copie.run, forecast_hours_requested: copie.heures }, departments });
    }
    fichiersLus.push(nom);
    const dep = url.match(/departements\/(\w+)\.json$/)?.[1] ?? '';
    if (copie.sansFichiers || !(dep in copie.deps)) return new Response('', { status: 404 });
    return Response.json({ source: nom, columns: { values: [] }, communes: [], forecast: [[fin(copie), []]] });
  }) as typeof fetch;

  const cas = async (titre: string, modele: 'arome' | 'harmonie' | 'harmonie2km' | 'iconeu', dep: string, vps: Simulee, github: Simulee, attendu: string, lus?: string[]) => {
    copies = { vps, github };
    now += 10 * 60_000; // les index sont relus
    fichiersLus = [];
    const f = (await lireDepartement(modele, dep)) as unknown as { source: string };
    assert.equal(f.source, attendu, titre);
    if (lus) assert.deepEqual(fichiersLus, lus, `${titre} : fichiers demandés`);
    console.log(`✓ ${titre}`);
  };

  const h12 = '2026-12-16T12:00:00Z';
  const h15 = '2026-12-16T15:00:00Z';
  const reduit = { '66': 226, '34': 114 };
  const france = { '66': 226, '34': 341, '29': 277 };
  try {
    await cas('AROME, même passage : GitHub va plus loin (48 h contre 30 h)', 'arome', '66', { run: h12, heures: 30, deps: reduit }, { run: h12, heures: 48, deps: france }, 'github', ['github']);
    assert.equal((await passageCourant('arome'))?.split('|')[0], h12);
    await cas('AROME, VPS3.1 plus récent mais plus court : GitHub', 'arome', '66', { run: h15, heures: 30, deps: reduit }, { run: h12, heures: 48, deps: france }, 'github', ['github']);
    await cas('AROME, GitHub figé depuis un jour : VPS3.1', 'arome', '66', { run: h15, heures: 30, deps: reduit }, { run: '2026-12-15T12:00:00Z', heures: 48, deps: france }, 'vps', ['vps']);
    await cas('AROME, GitHub en retard de 12 h mais plus long : VPS3.1', 'arome', '66', { run: '2026-12-17T00:00:00Z', heures: 30, deps: reduit }, { run: h12, heures: 48, deps: france }, 'vps', ['vps']);
    await cas('AROME, GitHub en retard de 6 h seulement : GitHub', 'arome', '66', { run: '2026-12-16T18:00:00Z', heures: 30, deps: reduit }, { run: h12, heures: 48, deps: france }, 'github', ['github']);
    await cas('AROME, département absent du VPS3.1 : GitHub seul interrogé', 'arome', '29', { run: h15, heures: 30, deps: reduit }, { run: h12, heures: 48, deps: france }, 'github', ['github']);
    await cas('Harmonie DMI, GitHub figé : VPS3.1', 'harmonie2km', '66', { run: h15, heures: 60, deps: { '66': 226 } }, { run: h12, heures: 60, deps: { '66': 226 } }, 'vps', ['vps']);
    await cas('Harmonie, GitHub plus récent : GitHub', 'harmonie', '29', { run: h12, heures: 60, deps: france }, { run: h15, heures: 60, deps: france }, 'github', ['github']);
    await cas('Harmonie, même passage : VPS3.1', 'harmonie', '29', { run: h15, heures: 60, deps: france }, { run: h15, heures: 60, deps: france }, 'vps', ['vps']);
    await cas('Fichier du VPS3.1 tronqué : GitHub', 'harmonie', '29', { run: h15, heures: 60, deps: france, fin: '2026-12-17T04:00:00Z' }, { run: h15, heures: 60, deps: france }, 'github', ['vps', 'github']);
    await cas('Fichier du VPS3.1 tronqué mais plus long que GitHub : VPS3.1', 'iconeu', '29', { run: h15, heures: 120, deps: france, fin: '2026-12-20T15:00:00Z' }, { run: '2026-12-15T00:00:00Z', heures: 120, deps: france }, 'vps', ['vps']);
    await cas('Fichier absent du VPS3.1 : GitHub', 'iconeu', '29', { run: h15, heures: 120, deps: france, sansFichiers: true }, { run: h12, heures: 120, deps: france }, 'github', ['vps', 'github']);
    await cas('GitHub injoignable : VPS3.1', 'harmonie', '66', { run: h15, heures: 60, deps: france }, { run: h15, heures: 60, deps: france, eteinte: true }, 'vps');
    console.log('Copies VPS3.1 / GitHub : choix et replis validés.');
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalNow;
    console.error = originalError;
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
