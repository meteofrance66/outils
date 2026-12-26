'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { chargerCommunes } from './ChoixVilles';
import type { useZone } from './ChoixZone';
import { useTerres } from './FondStyle';
import InversionFiche from './InversionFiche';
import { useZoneAffiche } from './useZoneAffiche';
import { bilanCiel, sourceCiel, sousCiel, texteCiel, titreCiel, villesCiel, type CielPrevu } from '@/lib/carte-meteo/ciel-gris';
import { dessinateurCiel, type Pression } from '@/lib/carte-meteo/ciel-gris-dessin';
import { centresAction, pressionEn, tracerIsobares, versLonLat, type Cadre, type GrilleEurope } from '@/lib/carte-meteo/isobares';
import { versMonde } from '@/lib/carte-meteo/projection-france';
import { joursEnClair } from '@/lib/carte-meteo/soleil-week-end';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';

/** La prévision d'un jour ne se charge qu'une fois par page (sujets, miniature, puis carte ouverte) ; relue au bout de dix minutes. */
const recus = new Map<string, { a: number; p: Promise<{ ciel: CielPrevu; grille: GrilleEurope | null }> }>();
export function chargerCiel(jour: string) {
  const connu = recus.get(jour);
  if (connu && Date.now() - connu.a < 600_000) return connu.p;
  const p = (async () => {
    const ciel = await lire<CielPrevu>(`/api/ciel-gris/${jour ? `?jour=${jour}` : ''}`);
    return { ciel, grille: await lireGrille(ciel.jour).catch(() => null) };
  })();
  recus.set(jour, { a: Date.now(), p });
  p.catch(() => recus.delete(jour));
  return p;
}
/** Pression prévue par ARPEGE à la mi-journée ; sans elle, la carte se dessine sans les lignes. */
async function lireGrille(jour: string): Promise<GrilleEurope | null> {
  const adresse = '/api/carte-meteo/europe/?modele=arpege';
  const { echeances } = await lire<{ echeances: { h: number; valide: string }[] }>(adresse);
  const midi = Date.parse(`${jour}T12:00:00Z`);
  const e = echeances.reduce((a, b) => (Math.abs(Date.parse(b.valide) - midi) < Math.abs(Date.parse(a.valide) - midi) ? b : a));
  return Math.abs(Date.parse(e.valide) - midi) <= 3 * 3_600_000 ? lire<GrilleEurope>(`${adresse}&h=${e.h}`) : null;
}
/** Pression moyenne de la zone (hPa). */
export function pressionMoyenne(grille: GrilleEurope | null, points: { lat: number; lon: number }[]): number | null {
  const v = grille ? points.flatMap((p) => pressionEn(grille, p.lon, p.lat) ?? []) : [];
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}
type Vue = 'deux' | 'carte' | 'planche';
const VUES: [Vue, string][] = [['deux', 'Carte + explication'], ['carte', 'Carte seule'], ['planche', 'Planche d’explication']];
/** La France et ses abords : seules les lignes proches de la carte servent. */
const CADRE: Cadre = { ouest: -16, est: 20, sud: 37, largeur: 1800, hauteur: 1500 };

/** « Gris ou soleil ? » : carte météo du ciel prévu, avec les pictos, les températures et l'anticyclone (JPG, MP4, GIF). */
export default function CielGris({ zone, logoId, miniature }: { zone: ReturnType<typeof useZone>; logoId: string; miniature?: boolean }) {
  const [jour, setJour] = useState('');
  const [vue, setVue] = useState<Vue | null>(null);
  const [nbVilles, setNbVilles] = useState(15);
  const [recu, setRecu] = useState<{ cle: string; ciel: CielPrevu; grille: GrilleEurope | null } | null>(null);
  const [erreur, setErreur] = useState('');
  const [altitudes, setAltitudes] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    let actif = true;
    chargerCommunes().then((c) => actif && setAltitudes(new Map(Object.entries(c).flatMap(([dep, l]) => l.map((v): [string, number] => [`${dep}|${v[0]}`, v[3]])))), () => {});
    return () => {
      actif = false;
    };
  }, []);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const { selection, boite, lieu, niveau } = useZoneAffiche(zone, contours);

  useEffect(() => {
    let actif = true;
    setErreur('');
    chargerCiel(jour).then((r) => actif && setRecu({ cle: jour, ...r }), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [jour]);

  const pression = useMemo((): Pression | null => {
    const g = recu?.grille;
    if (!g) return null;
    const monde = (x: number, y: number) => {
      const { lat, lon } = versLonLat(CADRE, x, y);
      return versMonde(lat, lon);
    };
    return {
      lignes: tracerIsobares(g, CADRE, 2).map(({ niveau: n, points }) => ({ niveau: n, points: Array.from({ length: points.length / 2 }, (_, i) => monde(points[2 * i], points[2 * i + 1])) })),
      centres: centresAction(g, CADRE).map((c) => ({ ...monde(c.x, c.y), type: c.type, hpa: c.hpa })),
    };
  }, [recu]);
  const carte = useMemo(() => {
    if (!recu || !contours.length || !terres.anneaux.length || !altitudes.size) return null;
    const points = recu.ciel.points.filter((p) => selection.has(p.dep));
    const bilan = bilanCiel(points, pressionMoyenne(recu.grille, points));
    if (!bilan) return null;
    // L'explication n'a de sens que sous un anticyclone ; proposée d'office quand il y a vraiment du gris.
    const explication = vue === 'deux' ? bilan.anticyclone : vue == null && bilan.anticyclone && bilan.gris >= 15;
    const villes = villesCiel(points, VILLES_REPERES, altitudes);
    return { bilan, villes, explication, dessiner: dessinateurCiel({ explication, lieu, points: recu.ciel.points, villes, nbVilles, bilan, pression, fond: { france: contours, selection, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite } }) };
  }, [recu, contours, terres, selection, boite, pression, nbVilles, altitudes, lieu, vue]);
  const ciel = recu?.ciel;
  const active: Vue = vue === 'planche' ? 'planche' : carte?.explication ? 'deux' : 'carte';
  const choixVue = (
    <div role="group" aria-label="Contenu de l’affiche" className="flex w-full flex-wrap gap-1.5">
      {VUES.filter(([v]) => v !== 'deux' || !carte || carte.bilan.anticyclone).map(([v, nom]) => <button key={v} type="button" className={boutonFiche(active === v)} aria-pressed={active === v} onClick={() => setVue(v)}>{nom}</button>)}
    </div>
  );
  if (vue === 'planche' && !miniature) return <InversionFiche logoId={logoId} reglages={choixVue} />;

  return (
    <AfficheFiche
      dessiner={carte?.dessiner ?? null}
      aJour={recu?.cle === jour}
      titre={carte ? titreCiel(carte.bilan, lieu) : ''}
      sous={ciel ? sousCiel(ciel.jour, lieu) : ''}
      source={ciel ? sourceCiel(ciel, !!pression) : ''}
      nom={ciel ? `gris ou soleil ${niveau === 'france' ? 'france' : lieu} ${ciel.jour}${carte?.explication ? ' explication' : ''}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={ciel && carte ? texteCiel(ciel.jour, lieu, carte.bilan, carte.villes.slice(0, 10)) : ''}
      reglages={ciel && <>
        {choixVue}
        <div role="group" aria-label="Jour" className="flex w-full flex-wrap gap-1.5">
          {ciel.jours.map((j) => <button key={j} type="button" className={boutonFiche(ciel.jour === j)} aria-pressed={ciel.jour === j} onClick={() => setJour(j)}>{joursEnClair([j])}</button>)}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes sur la carte</span>
          <select className={champFiche} value={nbVilles} onChange={(e) => setNbVilles(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes</option>)}
          </select>
        </label>
      </>}
    >
      <p className="max-w-3xl text-sm text-muted">
        Couleur : part de la journée avec du soleil, du lever au coucher, estimée d’après les nuages prévus par ARPEGE (Météo-France). Le chiffre est la température la plus haute prévue entre 8 h et 18 h. Le brouillard très local et les vallées étroites peuvent échapper au modèle, qui
        calcule une valeur tous les 10 km environ. Les lignes blanches relient les lieux qui ont la même pression ; au-dessus de 1020 hPa, on parle d’anticyclone. En montagne, la température n’est écrite que si le calcul est fait à peu près à l’altitude de la commune ; sinon, seul le ciel est montré. S’il n’y a plus de place, moins de villes sont écrites.
      </p>
    </AfficheFiche>
  );
}
