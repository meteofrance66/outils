'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import {
  bilanNeigeSemaine,
  carteNeigeSemaine,
  finParDefaut,
  jourCourt,
  joursNeige,
  lireNeigeSemaine,
  pourcent,
  sourceNeigeSemaine,
  sousNeigeSemaine,
  texteNeigeSemaine,
  titreNeigeSemaine,
  type FichierNeigeSemaine,
} from '@/lib/carte-meteo/neige-semaine';

const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

/** Chargée une fois par page ; relue au bout de dix minutes. */
let recue: { a: number; p: Promise<FichierNeigeSemaine> } | null = null;
export function chargerNeigeSemaine(): Promise<FichierNeigeSemaine> {
  if (recue && Date.now() - recue.a < 600_000) return recue.p;
  const p = lire<unknown>('/api/neige-semaine/').then((brut) => {
    const f = lireNeigeSemaine(brut, aujourdhui());
    if (!f) throw new Error('Prévisions de neige momentanément indisponibles.');
    return f;
  });
  recue = { a: Date.now(), p };
  p.catch(() => (recue = null));
  return p;
}

/** Bilan par défaut (du premier jour au dimanche, 1 cm) d'une zone, pour les sujets du Studio Presse. */
export function neigeSemaineDeZone(f: FichierNeigeSemaine, dans: (lat: number, lon: number) => boolean, parVille: boolean) {
  const jours = joursNeige(f);
  return bilanNeigeSemaine(f, jours[0], finParDefaut(jours), Math.max(0, f.seuils_cm.indexOf(1)), dans, parVille);
}

/** « Probabilité qu'il neige cette semaine » : part des 50 prévisions du CEP qui donnent au moins 1, 5 ou 10 cm sur la période (JPG, MP4, GIF). */
export default function NeigeSemaine({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [fichier, setFichier] = useState<FichierNeigeSemaine | null>(null);
  const [erreur, setErreur] = useState('');
  const [choix, setChoix] = useState<{ debut: string; fin: string } | null>(null);
  const [seuil, setSeuil] = useState(1);
  const [nbVilles, setNbVilles] = useState(30);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau, dansZone } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerNeigeSemaine().then((f) => actif && setFichier(f), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);

  const jours = useMemo(() => (fichier ? joursNeige(fichier) : []), [fichier]);
  // Une période choisie qui n'existe plus (fichier plus récent) revient à la période par défaut.
  const debut = choix && jours.includes(choix.debut) ? choix.debut : jours[0];
  const fin = choix && jours.includes(choix.fin) && choix.fin >= debut ? choix.fin : jours.length ? finParDefaut(jours) : '';
  const s = fichier ? Math.max(0, fichier.seuils_cm.indexOf(seuil)) : 0;
  const bilan = useMemo(() => (fichier && dansZone && debut && fin ? bilanNeigeSemaine(fichier, debut, fin >= debut ? fin : debut, s, dansZone, niveau === 'departement') : null), [fichier, dansZone, debut, fin, s, niveau]);
  const dessiner = useMemo(() => {
    if (!fichier || !bilan || !contours.length || !terres.anneaux.length) return null;
    return dessinateurAnnees({ ...carteNeigeSemaine(fichier, bilan, s), nbVilles, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } });
  }, [fichier, bilan, s, contours, terres, selection, boite, nbVilles]);
  const vide = fichier && dansZone && !bilan?.villes.length ? 'Aucune ville suivie dans cette zone : choisissez une zone plus grande.' : '';

  return (
    <AfficheFiche
      dessiner={bilan?.villes.length ? dessiner : null}
      aJour={!!dessiner}
      titre={bilan ? titreNeigeSemaine(bilan, aujourdhui()) : ''}
      sous={bilan ? sousNeigeSemaine(bilan) : ''}
      source={fichier ? sourceNeigeSemaine(fichier) : ''}
      nom={bilan ? `probabilite neige ${bilan.debut} ${bilan.fin} ${niveau === 'france' ? 'france' : lieu}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || vide}
      texte={bilan ? texteNeigeSemaine(bilan, lieu, aujourdhui()) : ''}
      reglages={
        fichier && (
          <>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Du</span>
              <select className={champFiche} value={debut} onChange={(e) => setChoix({ debut: e.target.value, fin: fin < e.target.value ? e.target.value : fin })}>
                {jours.map((j) => <option key={j} value={j}>{jourCourt(j)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Au</span>
              <select className={champFiche} value={fin} onChange={(e) => setChoix({ debut, fin: e.target.value })}>
                {jours.filter((j) => j >= debut).map((j) => <option key={j} value={j}>{jourCourt(j)}</option>)}
              </select>
            </label>
            <div role="group" aria-label="Quantité de neige" className="flex flex-wrap items-end gap-1.5">
              {fichier.seuils_cm.map((cm) => (
                <button key={cm} type="button" className={boutonFiche(seuil === cm)} aria-pressed={seuil === cm} onClick={() => setSeuil(cm)}>
                  Au moins {cm} cm
                </button>
              ))}
            </div>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Villes sur la carte</span>
              <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
                {[15, 20, 30, 40].map((n) => <option key={n} value={n}>{n} villes</option>)}
              </select>
            </label>
          </>
        )
      }
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Ville</th><th className="p-2">Probabilité, au moins {bilan.seuil} cm</th></tr></thead>
            <tbody>
              {bilan.classees.map((v) => (
                <tr key={v.nom} className="border-t border-border">
                  <td className="p-2">{v.nom}</td>
                  <td className="p-2 font-semibold">{pourcent(v.p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Le modèle européen (CEP) calcule 50 prévisions légèrement différentes. 60 % veut dire que 30 d’entre elles donnent au moins ce cumul de neige sur toute la période, à cet endroit. C’est de la neige tombée, pas de la neige au sol : sur un sol doux, elle peut fondre en arrivant. Le modèle travaille par mailles d’environ 25 km : le risque peut être plus fort sur un sommet et plus faible au fond d’une vallée. Les journées vont de 1h à 1h le lendemain (heure d’hiver). « Quand ? » donne, pour chaque région, le jour où la neige est la plus probable.
      </p>
    </AfficheFiche>
  );
}
