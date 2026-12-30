'use client';

import { casesRetro, dansZoneRetro, degresRetro, dureeRetro, ZONES_RETRO, type DonneesRetro, type FaitsRetro, type StationRetro } from '@/lib/carte-meteo/retro';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';

const jourFr = (iso: string, annee = false) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(annee ? { year: 'numeric' } : {}), timeZone: 'UTC' }).replace(/^1 /, '1er ');
const mm = (v: number) => `${Math.round(v).toLocaleString('fr-FR')} mm`;
const nomDep = (d: string) => (d === '20' ? 'Corse' : DEPARTEMENTS_FR[d] ?? d);

type Colonne = { titre: string; valeur: (s: StationRetro) => string; tri?: (s: StationRetro) => number | null };

/** Colonnes du tableau des stations, selon le genre d'épisode ; la première triée est celle du classement. */
function colonnes(d: DonneesRetro): Colonne[] {
  const avecDate = (x: [number, string] | null, f: (v: number) => string) => (x ? `${f(x[0])} (${jourFr(x[1])})` : '–');
  if (d.type === 'pluie')
    return [
      { titre: 'Cumul de l’épisode', valeur: (s) => (s.rr != null ? mm(s.rr) : '–'), tri: (s) => s.rr },
      { titre: 'Plus forte pluie d’un jour', valeur: (s) => avecDate(s.rrMax, mm) },
    ];
  if (d.type === 'verglas')
    return [
      { titre: 'Plus forte chute', valeur: (s) => avecDate(s.chute ?? null, (v) => `−${degresRetro(v)}`), tri: (s) => s.chute?.[0] ?? null },
      { titre: 'Jours de verglas possible', valeur: (s) => (s.verglas != null ? String(s.verglas) : '–') },
      { titre: 'Mini le plus bas', valeur: (s) => avecDate(s.tn, degresRetro) },
    ];
  if (d.type === 'chaleur')
    return [
      { titre: 'Maxi le plus haut', valeur: (s) => avecDate(s.tx, degresRetro), tri: (s) => s.tx?.[0] ?? null },
      { titre: 'Jours à 35°C ou plus', valeur: (s) => String(s.chaud) },
      { titre: 'Mini le plus haut', valeur: (s) => avecDate(s.tn, degresRetro) },
    ];
  return [
    { titre: 'Mini le plus bas', valeur: (s) => avecDate(s.tn, degresRetro), tri: (s) => (s.tn ? -s.tn[0] : null) },
    { titre: 'Jours de gel', valeur: (s) => String(s.gel) },
    { titre: 'Jours sans dégel (suite)', valeur: (s) => String(s.sansDegel) },
    { titre: 'Maxi le plus haut', valeur: (s) => avecDate(s.tx, degresRetro) },
  ];
}

/** Sous l'affiche de la Rétrospective : résumé de l'épisode (les quatre cases, en clair) et tableau des stations. */
export default function TableauRetro({ d, faits }: { d: DonneesRetro; faits: FaitsRetro }) {
  const cases = casesRetro(d, faits).annee;
  const cols = colonnes(d);
  const tri = cols.find((c) => c.tri)!.tri!;
  const stations = d.stations
    .filter((s) => dansZoneRetro(d.zone, s.dep) && tri(s) != null)
    .sort((a, b) => tri(b)! - tri(a)!);
  const avecAlt = stations.some((s) => s.alt > 0);
  const zone = ZONES_RETRO.find(([z]) => z === d.zone)?.[1] ?? '';
  const cellule = 'px-2 py-1';
  return (
    <section aria-label="Résumé de l’épisode" className="grid max-w-4xl gap-3">
      <h2 className="text-lg font-bold">Résumé de l’épisode</h2>
      <table className="w-full max-w-2xl text-sm">
        <tbody>
          <tr className="border-t border-border">
            <th className={`${cellule} w-56 text-left font-semibold`}>Dates</th>
            <td className={cellule}>
              {d.du === d.au ? jourFr(d.du, true) : `du ${jourFr(d.du, d.du.slice(0, 4) !== d.au.slice(0, 4))} au ${jourFr(d.au, true)}`} ({dureeRetro(d)} jour{dureeRetro(d) > 1 ? 's' : ''})
            </td>
          </tr>
          <tr className="border-t border-border">
            <th className={`${cellule} text-left font-semibold`}>Zone</th>
            <td className={cellule}>{zone}</td>
          </tr>
          {cases.map((c) => (
            <tr key={c.nom} className="border-t border-border">
              <th className={`${cellule} text-left font-semibold`}>{c.nom}</th>
              <td className={cellule}>
                <strong>{c.valeur}</strong>
                {c.detail ? ` : ${c.detail}` : ''}
              </td>
            </tr>
          ))}
          {d.archive && (
            <tr className="border-t border-border">
              <th className={`${cellule} text-left font-semibold`}>Relevés</th>
              <td className={cellule}>
                {d.archive.releves} relevés de la carte Météo-France « Pluies extrêmes »{d.archive.edite ? ` (éditée le ${d.archive.edite})` : ''}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {stations.length > 0 && (
        <div className="max-h-96 overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface text-left">
              <tr>
                {['', 'Station', 'Département', ...(avecAlt ? ['Altitude'] : []), ...cols.map((c) => c.titre)].map((x, i) => (
                  <th key={i} className={cellule}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stations.map((s, i) => (
                <tr key={`${s.nom}-${i}`} className="border-t border-border">
                  <td className={`${cellule} text-muted`}>{i + 1}</td>
                  <td className={cellule}>{s.nom}</td>
                  <td className={cellule}>{nomDep(s.dep)}</td>
                  {avecAlt && <td className={cellule}>{s.alt ? `${s.alt.toLocaleString('fr-FR')} m` : '–'}</td>}
                  {cols.map((c) => (
                    <td key={c.titre} className={cellule}>{c.valeur(s)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
