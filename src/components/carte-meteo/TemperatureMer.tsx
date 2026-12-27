'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import { useZoneAffiche } from './useZoneAffiche';
import { dessinateurAnnees, type CarteAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { versMonde } from '@/lib/carte-meteo/projection-france';
import { bilanMer, cadreDesPlages, carteMer, depuisOctet, extremesMer, plagesEspacees, rvbMer, sourceMer, sousMer, texteMer, titreMer, type GrilleMer, type MerDuJour } from '@/lib/carte-meteo/temperature-mer';

/** Chargée une fois par page ; relue au bout de dix minutes. */
let recue: { a: number; p: Promise<MerDuJour> } | null = null;
export function chargerMer(): Promise<MerDuJour> {
  if (recue && Date.now() - recue.a < 600_000) return recue.p;
  const p = lire<MerDuJour>('/api/temperature-mer/');
  recue = { a: Date.now(), p };
  p.catch(() => (recue = null));
  return p;
}
export function merDeZone(m: MerDuJour, dans: (dep: string) => boolean, niveau: string) {
  const zone = m.points.filter((p) => dans(p.dep));
  const bilan = bilanMer(zone);
  const points = bilan ? extremesMer(zone, bilan) : zone;
  return { points: niveau === 'departement' ? points : plagesEspacees(points), bilan };
}
/** Image des couleurs de la mer, dans la même projection que la carte : il suffit de l'étirer. */
function imageMer(g: GrilleMer): CarteAnnees['mer'] {
  const image = document.createElement('canvas');
  [image.width, image.height] = [g.largeur, g.hauteur];
  const ctx = image.getContext('2d')!;
  const pixels = ctx.createImageData(g.largeur, g.hauteur);
  const octets = atob(g.octets);
  for (let i = 0; i < octets.length; i++) {
    const t = depuisOctet(octets.charCodeAt(i));
    if (t == null) continue;
    pixels.data.set([...rvbMer(t), 255], i * 4);
  }
  ctx.putImageData(pixels, 0, 0);
  const [a, b] = [versMonde(g.nord, g.ouest), versMonde(g.sud, g.est)];
  return { image, boite: { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y } };
}
interface Props { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }

/** « Quelle est la température de la mer ? » : la mer en couleurs et la valeur au large de chaque plage (JPG, MP4, GIF). */
export default function TemperatureMer({ zone, logoId, miniature }: Props) {
  const [mer, setMer] = useState<MerDuJour | null>(null);
  const [erreur, setErreur] = useState('');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);
  useEffect(() => {
    let actif = true;
    chargerMer().then((m) => actif && setMer(m), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const image = useMemo(() => (mer ? imageMer(mer.grille) : undefined), [mer]);
  const donnees = useMemo(() => (mer ? merDeZone(mer, (d) => selection.has(d), niveau) : null), [mer, selection, niveau]);
  const vue = useMemo(() => {
    if (niveau === 'france' || !donnees?.points.length) return boite;
    const [sud, nord, ouest, est] = cadreDesPlages(donnees.points);
    const [a, b] = [versMonde(nord, ouest), versMonde(sud, est)];
    return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
  }, [boite, donnees, niveau]);
  const fond = useMemo(() => (contours.length && terres.anneaux.length ? { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: vue } : null), [contours, terres, selection, vue]);
  const bilan = donnees?.bilan;
  const dessiner = useMemo(() => (donnees?.bilan && fond ? dessinateurAnnees({ ...carteMer(donnees.points, donnees.bilan), nbVilles, fond, mer: image }) : null), [donnees, fond, nbVilles, image]);
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreMer(bilan) : ''}
      sous={mer ? sousMer(mer, lieu) : ''}
      source={mer ? sourceMer(mer) : ''}
      nom={mer ? `temperature de la mer ${niveau === 'france' ? 'france' : lieu} ${mer.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur || (donnees && !bilan ? 'Pas de plage dans cette zone. Choisissez une zone au bord de la mer.' : '')}
      texte={mer && bilan ? texteMer(mer, bilan, lieu, donnees.points.slice(0, nbVilles)) : ''}
      reglages={mer && (
        <label className="text-sm font-medium">
          <span className="mb-1 block">Plages sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} plages</option>)}
          </select>
        </label>
      )}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Plage</th><th className="p-2">Température de la mer</th><th className="p-2">Écart à la moyenne</th></tr></thead>
            <tbody>
              {[...donnees.points].sort((a, b) => b.t - a.t).map((p) => (
                <tr key={p.nom} className="border-t border-border">
                  <td className="p-2">{p.nom} ({p.dep})</td>
                  <td className="p-2 font-semibold">{p.t.toLocaleString('fr-FR')}°C</td>
                  <td className="p-2">{p.ecart == null ? '–' : `${p.ecart > 0 ? '+' : ''}${p.ecart.toLocaleString('fr-FR')}°C`.replace('-', '−')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        La carte montre la température de la surface de la mer, au large de chaque plage. Elle vient d’une analyse de la NASA, qui rassemble chaque jour les satellites et les bouées ; ce n’est pas une prévision. Le jour écrit est celui de l’analyse, en général la veille. Le petit chiffre est l’écart à la moyenne 2003-2014 pour la même date : c’est une période courte, pas une normale officielle.
        Au bord, là où l’on se baigne, l’eau peut différer d’un à deux degrés, surtout l’été ou après un coup de tramontane. Vérifié le 27 décembre 2026 avec sept bouées : 0,3°C d’écart au plus.
      </p>
    </AfficheFiche>
  );
}
