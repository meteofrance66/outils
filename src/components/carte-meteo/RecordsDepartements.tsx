'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { chargerCommunes } from './ChoixVilles';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { ALTITUDES_PALMARES, datePalmares, DEBUTS_PALMARES, type RecordDepartement, type SensPalmares } from '@/lib/carte-meteo/palmares';
import { bilanRecords, degRecord, nomRecord, sourceRecords, sousRecords, texteRecords, titreRecords, type ReponseRecordsDepartements } from '@/lib/carte-meteo/records-departements';
import { dessinateurRecordsDepartements, DUREE_RECORDS_DEPARTEMENTS } from '@/lib/carte-meteo/records-departements-dessin';

/** Le froid de novembre à mars, la chaleur le reste de l'année. */
const sensDeSaison = (): SensPalmares => {
  const m = Number(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).slice(5, 7));
  return m >= 11 || m <= 3 ? 'n' : 'x';
};

/** « Records par département » : le record absolu de chaleur ou de froid de chaque département, sur la carte de France (JPG, MP4, GIF). */
export default function RecordsDepartements({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [sens, setSens] = useState<SensPalmares>(sensDeSaison);
  const [alt, setAlt] = useState(ALTITUDES_PALMARES[0][0]);
  const [depuis, setDepuis] = useState(0);
  const [recu, setRecu] = useState<{ cle: string; r: ReponseRecordsDepartements } | null>(null);
  const [communes, setCommunes] = useState<Awaited<ReturnType<typeof chargerCommunes>> | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, niveau, nomZone } = useZoneAffiche(zone, contours);

  const cle = `alt=${alt}&depuis=${depuis}`;
  useEffect(() => {
    let actif = true;
    setErreur('');
    lire<ReponseRecordsDepartements>(`/api/records-departements/?${cle}`).then((r) => actif && setRecu({ cle, r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle]);
  useEffect(() => {
    // Sans la liste des communes, les noms des stations restent ceux de Météo-France.
    chargerCommunes().then(setCommunes, () => setCommunes({}));
  }, []);

  const r = recu?.cle === cle ? recu.r : null;
  const o = useMemo(() => ({ sens, alt, depuis, zone: niveau === 'france' ? [] : [...selection], nomZone: niveau === 'france' ? '' : nomZone }), [sens, alt, depuis, niveau, selection, nomZone]);
  const nom = useMemo(() => {
    const noms = new Map<RecordDepartement, string>();
    return (x: RecordDepartement) => noms.get(x) ?? noms.set(x, nomRecord(x, communes)).get(x)!;
  }, [communes]);
  const b = useMemo(() => (r && communes ? bilanRecords(r, o) : null), [r, communes, o]);
  const dessiner = useMemo(() => {
    if (!b || !contours.length || !terres.anneaux.length) return null;
    return dessinateurRecordsDepartements(b, nom, { departements: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE });
  }, [b, nom, contours, terres]);
  const source = r ? sourceRecords(r) : '';

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_RECORDS_DEPARTEMENTS}
      aJour={!!dessiner}
      titre={b ? titreRecords(b, o, nom) : ''}
      sous={b ? sousRecords(b, o) : ''}
      source={source}
      nom={`records ${sens === 'x' ? 'chaleur' : 'froid'} par departement${alt < ALTITUDES_PALMARES[0][0] ? ` ${alt} m` : ''}${depuis ? ` depuis ${depuis}` : ''}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (r && !b && communes ? 'Aucun record vérifié pour ces réglages.' : '')}
      texte={b ? texteRecords(b, o, nom, source) : ''}
      reglages={<>
        <div role="group" aria-label="Records" className="flex flex-wrap gap-1.5">
          {([['n', '❄️ Records de froid'], ['x', '🔥 Records de chaleur']] as const).map(([k, l]) => (
            <button key={k} type="button" className={boutonFiche(sens === k)} aria-pressed={sens === k} onClick={() => setSens(k)}>{l}</button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Années</span>
          <select className={champFiche} value={depuis} onChange={(e) => setDepuis(Number(e.target.value))}>
            <option value={0}>Toutes</option>
            {DEBUTS_PALMARES.filter(Boolean).map((a) => <option key={a} value={a}>Depuis {a}</option>)}
          </select>
        </label>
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
            <thead className="bg-surface text-left"><tr>{['Département', 'Record', 'Station', 'Date', 'Altitude'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>
              {b.liste.map((l) => (
                <tr key={l.dep} className="border-t border-border">
                  <td className="p-2">{DEPARTEMENTS_FR[l.dep] ?? l.dep} ({l.dep})</td>
                  <td className="p-2 font-semibold">{degRecord(l.v)}</td>
                  <td className="p-2">{nom(l)}</td>
                  <td className="p-2">{datePalmares(l.jour)}</td>
                  <td className="p-2">{l.alt.toLocaleString('fr-FR')} m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Pour chaque département, la température la plus haute ou la plus basse mesurée par une station de Météo-France, ouverte ou fermée, depuis le début de ses relevés. Comme pour le palmarès, une valeur n’est gardée que si d’autres stations la confirment ce jour-là, et les sommets de plus de 2 200 m sont à part : une mesure très ancienne et isolée peut manquer. Ce classement ne remplace pas la liste officielle des records de Météo-France.
      </p>
    </AfficheFiche>
  );
}
