'use client';

import { useCallback, useEffect, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche, type Dessin } from './AfficheFiche';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import {
  changement, decennies, nomZone, periodes, SAISONS, sourceEvolution, sousTitreEvolution, texteEvolution, titreEvolution, valeurTexte, type Evolution, type MesureSaisons,
} from '@/lib/carte-meteo/evolution-saisons';
import { dessinerEvolution } from '@/lib/carte-meteo/evolution-saisons-dessin';
import { VILLES_CLIMAT } from '@/lib/carte-meteo/fiche-climat';
import { REGION_PAR_DEPARTEMENT } from '@/lib/carte-meteo/regions-fr';

const RAPIDES = ['dep:66', 'dep:11', 'dep:09', 'dep:34', 'dep:31', 'reg:Occitanie', 'FR'];
/** Les stations de Corse sont réunies : une seule zone, la région. */
const CODES = Object.keys(DEPARTEMENTS_FR).filter((d) => d < '96' && !['20', '2A', '2B'].includes(d)).sort();
const REGIONS = [...new Set(Object.values(REGION_PAR_DEPARTEMENT))].sort((a, b) => a.localeCompare(b, 'fr'));
/** Zone montrée d'office : les Pyrénées-Orientales si la zone choisie les contient, sinon le département d'une grande ville, sinon le premier. */
function deZone(deps: string[]): string {
  if (!deps.length || deps.includes('66')) return 'dep:66';
  const d = VILLES_CLIMAT.find((v) => deps.includes(v[1]))?.[1] ?? deps[0];
  return d.startsWith('2A') || d.startsWith('2B') || d === '20' ? 'reg:Corse' : `dep:${d}`;
}
const MESURES: { id: MesureSaisons; nom: string }[] = [{ id: 't', nom: 'Température' }, { id: 'r', nom: 'Pluie' }];

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec les Pyrénées-Orientales d'abord. */
  departements?: ReadonlySet<string> | null;
  miniature?: boolean;
}

/** Évolution du climat par saison : chaque année depuis 1959, et les 30 dernières comparées aux 30 premières (JPG, MP4, GIF). */
export default function EvolutionSaisonsFiche({ logoId, departements = null, miniature }: Props) {
  const zoneHaut = departements ? [...departements].sort().join(' ') : '';
  const [zone, setZone] = useState(() => deZone(zoneHaut ? zoneHaut.split(' ') : []));
  const [mesure, setMesure] = useState<MesureSaisons>('t');
  const [e, setE] = useState<Evolution | null>(null);
  const [erreur, setErreur] = useState('');

  // Autre zone choisie au-dessus : son département principal.
  useEffect(() => setZone(deZone(zoneHaut ? zoneHaut.split(' ') : [])), [zoneHaut]);
  useEffect(() => {
    let actif = true;
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    setErreur('');
    const charger = async () => {
      try {
        const r = await fetch(`/api/evolution-saisons/?zone=${encodeURIComponent(zone)}&mesure=${mesure}`);
        const j = (await r.json().catch(() => null)) as { evolution?: Evolution; erreur?: string; calcul?: boolean } | null;
        if (!actif) return;
        if (j?.calcul) {
          setErreur('Le serveur relit les relevés depuis 1959 : la carte arrive dans quelques minutes.');
          minuterie = setTimeout(charger, 15_000);
          return;
        }
        if (!r.ok || !j?.evolution) throw new Error(j?.erreur ?? 'Relevés mensuels momentanément indisponibles.');
        setErreur('');
        setE(j.evolution);
      } catch (x) {
        if (!actif) return;
        setE(null);
        setErreur((x as Error).message);
      }
    };
    void charger();
    return () => {
      actif = false;
      clearTimeout(minuterie);
    };
  }, [zone, mesure]);

  const dessiner = useCallback<Dessin>((ctx, mise, hab, textes, ratio, t) => dessinerEvolution(ctx, e!, mise, hab, textes, ratio, t), [e]);
  const cellule = 'py-1.5 pr-3';

  return (
    <AfficheFiche
      dessiner={e && dessiner}
      aJour={e?.zone === zone && e.mesure === mesure}
      titre={e ? titreEvolution(e) : ''}
      sous={e ? sousTitreEvolution(e) : ''}
      source={e ? sourceEvolution(e) : ''}
      nom={e ? `saisons ${e.mesure === 't' ? 'temperature' : 'pluie'} ${nomZone(e.zone)} ${e.fin}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={e ? texteEvolution(e) : ''}
      reglages={<>
        <div role="group" aria-label="Mesure" className="flex w-full flex-wrap gap-1.5">
          {MESURES.map((m) => <button key={m.id} type="button" className={boutonFiche(m.id === mesure)} aria-pressed={m.id === mesure} onClick={() => setMesure(m.id)}>{m.nom}</button>)}
        </div>
        <div role="group" aria-label="Zones" className="flex w-full flex-wrap gap-1.5">
          {RAPIDES.map((z) => <button key={z} type="button" className={boutonFiche(z === zone)} aria-pressed={z === zone} onClick={() => setZone(z)}>{nomZone(z)}</button>)}
        </div>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Zone</span>
          <select className={`${champFiche} max-w-full`} value={zone} onChange={(x) => setZone(x.target.value)}>
            <option value="FR">France</option>
            <optgroup label="Régions">{REGIONS.map((r) => <option key={r} value={`reg:${r}`}>{r}</option>)}</optgroup>
            <optgroup label="Départements">{CODES.map((d) => <option key={d} value={`dep:${d}`}>{d} — {DEPARTEMENTS_FR[d]}</option>)}</optgroup>
          </select>
        </label>
      </>}
    >
      {e && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] max-w-3xl text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{nomZone(e.zone)}, saison par saison</caption>
            <thead>
              <tr className="border-b border-border text-left">{['Années', ...SAISONS.map((s) => s.nom)].map((x) => <th key={x} className={cellule}>{x}</th>)}</tr>
            </thead>
            <tbody>
              {decennies(e).map((d) => (
                <tr key={d.nom} className="border-b border-border">
                  <th scope="row" className={`${cellule} text-left font-semibold`}>{d.nom}</th>
                  {d.valeurs.map((v, i) => <td key={SAISONS[i].id} className={cellule}>{v == null ? '–' : valeurTexte(e, v)}</td>)}
                </tr>
              ))}
              <tr className="border-b border-border font-bold">
                <th scope="row" className={`${cellule} text-left`}>{periodes(e)[0]} → {periodes(e)[1]}</th>
                {e.saisons.map((s) => <td key={s.id} className={cellule}>{changement(e, s)}{s.net ? '' : ' *'}</td>)}
              </tr>
            </tbody>
          </table>
          {e.saisons.some((s) => !s.net) && <p className="mt-2 text-sm text-muted">* Changement trop petit pour conclure, au vu des différences d’une année à l’autre.</p>}
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        La carte compare la moyenne des 30 dernières années à celle des 30 premières depuis 1959. Hiver : décembre à février (l’hiver 2020 commence en décembre 2019) ; printemps : mars à mai ; été : juin à août ; automne : septembre à novembre. Les chiffres viennent des
        relevés mensuels des stations de Météo-France à moins de 800 m d’altitude. Les stations ouvrent, ferment et déménagent : elles sont raccordées entre elles, mais pas corrigées une à une. À l’échelle d’un département, comptez une incertitude de quelques dixièmes de degré.
      </p>
    </AfficheFiche>
  );
}
