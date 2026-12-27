'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { dansLieu } from '@/lib/carte-meteo/liste';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurDeuxJours } from '@/lib/carte-meteo/affiche-tableau';
import { deg, ecartTexte, jourCourt2J, lignes2J, mesuree, NB_2J, source2J, sous2J, texte2J, titre2J, TRIS_2J, type DeuxJours as Donnees, type Mesure2J, type Tri2J } from '@/lib/carte-meteo/deux-jours';

const maj = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/** Premier jour du tableau, compté depuis aujourd'hui. */
export type DebutDeuxJours = -2 | -1 | 0 | 1;

/** « Températures de deux journées » : un tableau par ville, avec l'écart entre les deux (JPG, MP4, GIF). */
export default function DeuxJours({ zone, logoId, miniature, debutInitial = 0 }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean; debutInitial?: DebutDeuxJours }) {
  const [debut, setDebut] = useState<DebutDeuxJours>(debutInitial);
  const [mesure, setMesure] = useState<Mesure2J>('x');
  const [nb, setNb] = useState(15);
  const [tri, setTri] = useState<Tri2J>('ecart');
  const [recu, setRecu] = useState<{ cle: string; d: Donnees } | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const { selection, lieu: nomLieu, niveau } = useZoneAffiche(zone, contours);
  const lieu = dansLieu(nomLieu);
  const deps = niveau === 'france' ? '' : [...selection].sort().join();
  const cle = `debut=${debut}${deps ? `&deps=${deps}` : ''}`;
  const pretZone = niveau === 'france' || !!deps;

  useEffect(() => {
    if (!pretZone) return;
    let actif = true;
    setErreur('');
    lire<Donnees>(`/api/deux-jours/?${cle}`).then((d) => actif && setRecu({ cle, d }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [cle, pretZone]);

  const d = recu?.cle === cle ? recu.d : null;
  const lignes = useMemo(() => (d ? lignes2J(d, mesure, nb, tri) : []), [d, mesure, nb, tri]);
  const dessiner = useMemo(() => {
    if (!d || !lignes.length) return null;
    const [a, b] = [mesuree(d, 0, mesure), mesuree(d, 1, mesure)];
    return dessinateurDeuxJours(lignes, d.jours, `${maj(lieu)} · ${a && b ? 'mesures' : a ? 'mesures et prévisions' : 'prévisions'}`);
  }, [d, lignes, mesure, lieu]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={d ? titre2J(d, mesure) : ''}
      sous={d && lignes.length ? sous2J(lignes, d) : ''}
      source={d ? source2J(d, mesure) : ''}
      nom={d ? `temperatures ${d.jours[0]} et ${d.jours[1]} ${niveau === 'france' ? 'france' : lieu}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (d && !lignes.length ? 'Températures momentanément indisponibles pour ces deux journées.' : '')}
      texte={d && lignes.length ? texte2J(lignes, d, mesure, lieu) : ''}
      reglages={<>
        <div role="group" aria-label="Journées" className="flex flex-wrap gap-1.5">
          {([[-2, 'J-2 et J-1 (avant-hier et hier)'], [-1, 'J-1 et J0 (hier et aujourd’hui)'], [0, 'J0 et J+1 (aujourd’hui et le jour suivant)'], [1, 'J+1 et J+2 (les deux jours suivants)']] as const).map(([k, l]) => (
            <button key={k} type="button" className={boutonFiche(debut === k)} aria-pressed={debut === k} onClick={() => setDebut(k)}>{l}</button>
          ))}
        </div>
        <div role="group" aria-label="Température" className="flex flex-wrap gap-1.5">
          {([['x', '🔥 Maximales'], ['n', '❄️ Minimales']] as const).map(([k, l]) => (
            <button key={k} type="button" className={boutonFiche(mesure === k)} aria-pressed={mesure === k} onClick={() => setMesure(k)}>{l}</button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes</span>
          <select className={champFiche} value={nb} onChange={(e) => setNb(Number(e.target.value))}>
            {NB_2J.map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Ordre</span>
          <select className={champFiche} value={tri} onChange={(e) => setTri(e.target.value as Tri2J)}>
            {TRIS_2J.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </>}
    >
      {d && lignes.length > 0 && (
        <div className="max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left"><tr>{['Ville', ...d.jours.map((j) => maj(jourCourt2J(j))), 'Écart'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr></thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.nom} className="border-t border-border">
                  <th scope="row" className="p-2 text-left font-semibold">{l.nom} ({l.dep})</th>
                  <td className="p-2">{deg(l.a)}</td>
                  <td className="p-2">{deg(l.b)}</td>
                  <td className={`p-2 font-bold ${l.ecart > 0 ? 'text-[#c0321f]' : l.ecart < 0 ? 'text-[#1f66b8]' : ''}`}>{ecartTexte(l.ecart)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Une journée passée montre les mesures de Météo-France ; la maximale compte de 7 h à 7 h le lendemain (8 h en été), comme sur les cartes. Le jour même, la maximale est la mesure à partir de 17 h, la minimale à partir de 9 h ; avant, c’est la prévision. Perpignan est toujours dans le tableau quand elle est dans la zone choisie.
      </p>
    </AfficheFiche>
  );
}
