'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanLoiMontagne, cheminsZones, COULEURS_LOI_MONTAGNE, dateArrete, sourceLoiMontagne, sousLoiMontagne, texteLoiMontagne, titreLoiMontagne, type FichierLoiMontagne } from '@/lib/carte-meteo/loi-montagne';
import { dessinateurLoiMontagne, DUREE_LOI_MONTAGNE } from '@/lib/carte-meteo/loi-montagne-dessin';

/** Le fichier des communes (0,2 Mo) ne se lit qu'une fois par page. */
let lecture: Promise<FichierLoiMontagne> | null = null;
const lireFichier = () =>
  (lecture ??= fetch('/geo/loi-montagne.json')
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<FichierLoiMontagne>;
    })
    .catch((e) => {
      lecture = null;
      throw e;
    }));

/**
 * « Pneus hiver ou chaînes obligatoires » (loi montagne) : les communes où, du 1er novembre au 31 mars, une voiture doit avoir des pneus
 * hiver ou des chaînes à bord, en France ou dans la zone choisie (JPG, MP4, GIF).
 */
export default function LoiMontagne({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierLoiMontagne | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, niveau, nomZone, lieu, boite } = useZoneAffiche(zone, contours);

  useEffect(() => {
    let actif = true;
    lireFichier().then(
      (f) => actif && setFichier(f),
      () => actif && setErreur('La liste des communes n’a pas pu être lue. Réessayez dans un instant.')
    );
    return () => {
      actif = false;
    };
  }, []);

  const chemins = useMemo(() => (fichier ? cheminsZones(fichier) : null), [fichier]);
  const codes = useMemo(() => (niveau === 'france' ? null : [...selection]), [niveau, selection]);
  const b = useMemo(() => (fichier ? bilanLoiMontagne(fichier, codes, nomZone, lieu) : null), [fichier, codes, nomZone, lieu]);
  const dessiner = useMemo(() => {
    if (!b || !chemins || !contours.length || !terres.anneaux.length) return null;
    return dessinateurLoiMontagne(b, chemins, { departements: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: codes ? boite : BOITE_FRANCE });
  }, [b, chemins, contours, terres, codes, boite]);
  const source = b && fichier ? sourceLoiMontagne(b, fichier) : '';
  const coul = COULEURS_LOI_MONTAGNE.clair;

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_LOI_MONTAGNE}
      aJour={!!dessiner}
      titre={b ? titreLoiMontagne(b) : ''}
      sous={b ? sousLoiMontagne(b) : ''}
      source={source}
      nom={`loi montagne ${b?.zone ?? 'France'} hiver ${b?.saison.debut ?? ''}-${b?.saison.fin ?? ''}`}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteLoiMontagne(b, source) : ''}
      reglages={<p className="text-sm text-muted">La zone se choisit en haut de la page : France, région ou département.</p>}
    >
      {b && b.liste && (b.liste.toute.length > 0 || b.liste.partie.length > 0) && (
        <div className="max-w-3xl space-y-2 text-sm">
          <p>
            <span className="mr-1.5 inline-block h-3 w-4 rounded-sm align-middle" style={{ background: coul[1] }} />
            <strong>Toute la commune ({b.liste.toute.length}) :</strong> {b.liste.toute.join(', ')}.
          </p>
          {b.liste.partie.length > 0 && (
            <p>
              <span className="mr-1.5 inline-block h-3 w-4 rounded-sm align-middle" style={{ background: coul[5] }} />
              <strong>Sur certaines routes seulement ({b.liste.partie.length}) :</strong> {b.liste.partie.join(', ')}. L’arrêté du préfet dit lesquelles.
            </p>
          )}
        </div>
      )}
      {b && !b.liste && b.departements.length > 0 && (
        <div className="max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left">
              <tr>{['Département', 'Communes concernées', 'Toute la commune', 'Certaines routes', 'Arrêté du préfet'].map((h) => <th key={h} className="p-2">{h}</th>)}</tr>
            </thead>
            <tbody>
              {b.departements.map((d) => (
                <tr key={d.dep} className="border-t border-border">
                  <td className="p-2">{d.nom} ({d.dep})</td>
                  <td className="p-2 font-semibold">{d.total} sur {d.communes}</td>
                  <td className="p-2">{d.toute}</td>
                  <td className="p-2">{d.partie || '—'}</td>
                  <td className="p-2">{dateArrete(d.arrete)}{d.numero ? ' (plus récent que la liste nationale)' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Du 1er novembre au 31 mars, dans les communes listées par le préfet de chaque département de montagne, une voiture doit avoir au moins 4 pneus hiver (marquage 3PMSF, la montagne à trois pics et le flocon) ou au moins 2 chaînes ou chaussettes à neige à bord (décret du 16 octobre 2020). En orange, la commune n’est concernée que sur certaines routes. La liste vient du tableur de la Sécurité routière (22 octobre 2022), remplacé par les arrêtés publiés depuis pour l’Isère (7 janvier 2026) et le Vaucluse (17 octobre 2022). Les communes fusionnées depuis gardent leur zone. Pour un trajet précis, l’arrêté du département fait foi.
      </p>
    </AfficheFiche>
  );
}
