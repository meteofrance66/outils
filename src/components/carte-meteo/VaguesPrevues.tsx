'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { useTerres } from './FondStyle';
import { dessinateurAnnees, type CarteAnnees } from '@/lib/carte-meteo/carte-annees-dessin';
import { versMonde } from '@/lib/carte-meteo/projection-france';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { affiner, bilanVagues, cadreVagues, carteVagues, COTES, etatMer, hauteur, pointsVagues, rvbVagues, sourceVagues, sousVagues, texteVagues, titreVagues, vaguesDevant, venantDe, type FichierVagues, type GrilleVagues } from '@/lib/carte-meteo/vagues-prevues';

/** Chargée une fois par page ; relue au bout de dix minutes. */
let recue: { a: number; p: Promise<FichierVagues> } | null = null;
export function chargerVagues(): Promise<FichierVagues> {
  if (recue && Date.now() - recue.a < 600_000) return recue.p;
  const p = lire<FichierVagues>('/api/vagues-prevues/');
  recue = { a: Date.now(), p };
  p.catch(() => (recue = null));
  return p;
}
/** Image des vagues du jour, dans la même projection que la carte : il suffit de l'étirer. */
function imageVagues(g: GrilleVagues, k: number): CarteAnnees['mer'] {
  const image = document.createElement('canvas');
  const FIN = 4;
  [image.width, image.height] = [g.largeur * FIN, g.hauteur * FIN];
  const ctx = image.getContext('2d')!;
  const pixels = ctx.createImageData(image.width, image.height);
  const hauteurs = affiner(Uint8Array.from(atob(g.octets[k]), (c) => c.charCodeAt(0)), g.largeur, g.hauteur, FIN);
  const couleurs = new Map<number, [number, number, number]>();
  for (let i = 0; i < hauteurs.length; i++) {
    if (Number.isNaN(hauteurs[i])) continue;
    const h = Math.round(hauteurs[i] * 50) / 50;
    let c = couleurs.get(h);
    if (!c) couleurs.set(h, (c = rvbVagues(h)));
    pixels.data.set(c, i * 4);
    pixels.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  const [a, b] = [versMonde(g.nord, g.ouest), versMonde(g.sud, g.est)];
  return { image, boite: { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y } };
}
interface Props { logoId: string; miniature?: boolean }

/** « Quelle hauteur de vagues ? » : la mer en couleurs et la hauteur prévue devant chaque plage, de Cerbère au Grau-du-Roi (JPG, MP4, GIF). */
export default function VaguesPrevues({ logoId, miniature }: Props) {
  const [fichier, setFichier] = useState<FichierVagues | null>(null);
  const [erreur, setErreur] = useState('');
  const [choisi, setChoisi] = useState('');
  const [idCote, setIdCote] = useState<string>('tout');
  const [nbVilles, setNbVilles] = useState(15);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  useEffect(() => {
    let actif = true;
    chargerVagues().then((f) => actif && setFichier(f), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const cote = COTES.find((c) => c.id === idCote) ?? COTES[0];
  const jours = fichier?.jours ?? [];
  const k = Math.max(0, jours.indexOf(choisi));
  const jour = jours[k] ?? '';
  const zone = useMemo(() => (fichier ? pointsVagues(fichier, k, cote.deps) : []), [fichier, k, cote]);
  const bilan = useMemo(() => bilanVagues(zone), [zone]);
  const points = useMemo(() => (bilan ? vaguesDevant(zone, bilan) : []), [zone, bilan]);
  const image = useMemo(() => (fichier ? imageVagues(fichier.grille, k) : undefined), [fichier, k]);
  const fond = useMemo(() => {
    if (!contours.length || !terres.anneaux.length || !zone.length) return null;
    const [sud, nord, ouest, est] = cadreVagues(zone);
    const [a, b] = [versMonde(nord, ouest), versMonde(sud, est)];
    return { france: contours, selection: new Set<string>(cote.deps), terres: terres.anneaux.map((x) => x.d), frontieres: terres.frontieres.map((x) => x.d), boite: { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y } };
  }, [contours, terres, zone, cote]);
  const dessiner = useMemo(() => (bilan && fond ? dessinateurAnnees({ ...carteVagues(points, bilan), nbVilles, fond, mer: image }) : null), [bilan, points, fond, nbVilles, image]);
  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={bilan ? titreVagues(bilan) : ''}
      sous={bilan ? sousVagues(jour, cote) : ''}
      source={fichier ? sourceVagues(fichier) : ''}
      nom={fichier ? `hauteur des vagues ${cote.ou} ${jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={bilan ? texteVagues(jour, bilan, cote, zone) : ''}
      reglages={fichier && <>
        <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
          {jours.map((j) => <button key={j} type="button" className={boutonFiche(jour === j)} aria-pressed={jour === j} onClick={() => setChoisi(j)}>{joursEnClair([j])}</button>)}
        </div>
        <div role="group" aria-label="Partie de la côte" className="flex w-full flex-wrap gap-1.5">
          {COTES.map((c) => <button key={c.id} type="button" className={boutonFiche(cote.id === c.id)} aria-pressed={cote.id === c.id} onClick={() => setIdCote(c.id)}>{c.nom}</button>)}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Plages sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n === 30 ? 'Toutes' : `${n} plages`}</option>)}
          </select>
        </label>
      </>}
    >
      {bilan && (
        <div className="max-h-96 max-w-3xl overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface text-left"><tr><th className="p-2">Plage</th><th className="p-2">Au plus fort</th><th className="p-2">Matin</th><th className="p-2">Après-midi</th><th className="p-2">Soirée</th><th className="p-2">Mer</th><th className="p-2">Vagues venant</th></tr></thead>
            <tbody>
              {zone.map((p) => (
                <tr key={p.nom} className="border-t border-border">
                  <td className="p-2">{p.nom} ({p.dep})</td>
                  <td className="p-2 font-semibold">{hauteur(p.h)} vers {p.heure} h</td>
                  <td className="p-2">{hauteur(p.matin)}</td>
                  <td className="p-2">{hauteur(p.apresMidi)}</td>
                  <td className="p-2">{hauteur(p.soir)}</td>
                  <td className="p-2">{etatMer(p.h).nom}</td>
                  <td className="p-2">{venantDe(p.sens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Cette carte suit la côte catalane et languedocienne, quelle que soit la zone choisie plus haut. Chaque étiquette donne la hauteur la plus forte prévue de 0 h à minuit, à 1 ou 2 km du bord, et l’heure où elle est atteinte ; sur le sable, les vagues sont souvent plus basses. C’est la hauteur moyenne du tiers des vagues les plus hautes : une vague isolée peut être presque deux fois plus haute.
        Vérifié avec les bouées de Leucate, Sète et l’Espiguette (Cerema) du 20 au 27 décembre 2026 : 10 à 15 cm d’écart en moyenne le jour même et un jour avant, un peu plus deux jours avant. Ces jours-là, les vagues mesurées n’ont pas dépassé 1,5 m : la carte n’a pas encore été comparée à une vraie tempête. Elle ne remplace pas la vigilance officielle.
      </p>
    </AfficheFiche>
  );
}
