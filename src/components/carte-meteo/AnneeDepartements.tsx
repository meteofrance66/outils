'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { chargerCommunes } from './ChoixVilles';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanAnneeDepartements, jourAnnee, sourceAnneeDepartements, sousAnneeDepartements, texteAnneeDepartements, titreAnneeDepartements } from '@/lib/carte-meteo/annee-departements';
import { dessinateurAnneeDepartements, DUREE_ANNEE_DEPARTEMENTS } from '@/lib/carte-meteo/annee-departements-dessin';
import type { FichierAnnee } from '@/lib/carte-meteo/bilan-annee';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { ALTITUDES_PALMARES, type RecordDepartement, type SensPalmares } from '@/lib/carte-meteo/palmares';
import { degRecord, nomRecord } from '@/lib/carte-meteo/records-departements';

/** « Maxi et mini de l'année par département » : la température la plus haute ou la plus basse de l'année dans chaque département (JPG, MP4, GIF). */
export default function AnneeDepartements({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [sens, setSens] = useState<SensPalmares>('x');
  const [alt, setAlt] = useState(ALTITUDES_PALMARES[0][0]);
  const [fichier, setFichier] = useState<FichierAnnee | null>(null);
  const [communes, setCommunes] = useState<Awaited<ReturnType<typeof chargerCommunes>> | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, niveau } = useZoneAffiche(zone, contours);

  useEffect(() => {
    let actif = true;
    // Même adresse que « Le bilan de l'année » : refaite chaque matin, gardée un quart d'heure par le navigateur.
    lire<FichierAnnee>('/api/bilan-annee/').then((f) => actif && setFichier(f), (e: Error) => actif && setErreur(e.message));
    // Sans la liste des communes, les noms des stations restent ceux de Météo-France.
    chargerCommunes().then((c) => actif && setCommunes(c), () => actif && setCommunes({}));
    return () => {
      actif = false;
    };
  }, []);

  const o = useMemo(() => ({ sens, alt, zone: niveau === 'france' ? [] : [...selection] }), [sens, alt, niveau, selection]);
  const nom = useMemo(() => {
    const noms = new Map<RecordDepartement, string>();
    return (x: RecordDepartement) => noms.get(x) ?? noms.set(x, nomRecord(x, communes)).get(x)!;
  }, [communes]);
  const b = useMemo(() => (fichier && communes ? bilanAnneeDepartements(fichier, o) : null), [fichier, communes, o]);
  const dessiner = useMemo(() => {
    if (!b || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnneeDepartements(b, nom, { departements: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE });
  }, [b, nom, contours, terres]);
  const source = b ? sourceAnneeDepartements(b) : '';
  const annee = fichier?.annee ?? '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_ANNEE_DEPARTEMENTS}
      aJour={!!dessiner}
      titre={b ? titreAnneeDepartements(b, nom) : ''}
      sous={b ? sousAnneeDepartements(b) : ''}
      source={source}
      nom={`${sens === 'x' ? 'maxi' : 'mini'} ${annee} par departement${alt < ALTITUDES_PALMARES[0][0] ? ` ${alt} m` : ''}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (fichier && communes && !b ? 'Aucune valeur vérifiée pour ces réglages.' : '')}
      texte={b ? texteAnneeDepartements(b, nom, source) : ''}
      reglages={<>
        <div role="group" aria-label="Maxi ou mini" className="flex flex-wrap gap-1.5">
          {([['x', `🔥 Maxi de ${annee || 'l’année'}`], ['n', `❄️ Mini de ${annee || 'l’année'}`]] as const).map(([k, l]) => (
            <button key={k} type="button" className={boutonFiche(sens === k)} aria-pressed={sens === k} onClick={() => setSens(k)}>{l}</button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">⛰️ Stations de montagne</span>
          <select className={champFiche} value={alt} onChange={(e) => setAlt(Number(e.target.value))}>
            {ALTITUDES_PALMARES.map(([a, l]) => <option key={a} value={a}>{l}</option>)}
          </select>
        </label>
      </>}
    >
      {b && (
        <div className="max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left"><tr>{['Département', sens === 'x' ? 'Maxi' : 'Mini', 'Station', 'Date', 'Altitude'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>
              {b.liste.map((l) => (
                <tr key={l.dep} className={`border-t border-border${o.zone.includes(l.dep) ? ' bg-surface font-medium' : ''}`}>
                  <td className="p-2">{DEPARTEMENTS_FR[l.dep] ?? l.dep} ({l.dep})</td>
                  <td className="p-2 font-semibold">{degRecord(l.v)}</td>
                  <td className="p-2">{nom(l)}</td>
                  <td className="p-2">{jourAnnee(l.jour)}</td>
                  <td className="p-2">{l.alt.toLocaleString('fr-FR')} m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Pour chaque département, la température la plus haute ou la plus basse de l’année mesurée par une station de Météo-France, d’après les relevés quotidiens publiés chaque matin. Une valeur n’est gardée que si des stations voisines la confirment le même jour, et les sommets de plus de 2 200 m sont à part. En janvier et février, la carte montre l’année précédente ; à partir de mars, l’année en cours depuis le 1er janvier.
      </p>
    </AfficheFiche>
  );
}
