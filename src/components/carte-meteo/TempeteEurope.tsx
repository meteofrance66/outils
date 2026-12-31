'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';
import type { GrilleEurope } from '@/lib/carte-meteo/isobares';
import { versMonde } from '@/lib/carte-meteo/projection-france';
import { bilanTempete, HEURES_TEMPETE, sourceTempete, sousTempete, texteTempete, titreTempete } from '@/lib/carte-meteo/tempete-europe';
import { dessinateurTempete, DUREE_TEMPETE, VUE_TEMPETE } from '@/lib/carte-meteo/tempete-europe-dessin';

/** Les grilles des 48 prochaines heures (toutes les 3 heures), lues une fois par demi-heure. */
let recu: { a: number; p: Promise<GrilleEurope[]> } | null = null;
function chargerTempete(): Promise<GrilleEurope[]> {
  if (recu && Date.now() - recu.a < 30 * 60_000) return recu.p;
  const p = (async () => {
    const r = await fetch('/api/carte-meteo/europe/?modele=cep');
    if (!r.ok) throw new Error('Prévision du Centre européen indisponible pour le moment.');
    const idx = (await r.json()) as { echeances: { h: number; valide: string }[] };
    const depuis = Date.now() - 90 * 60_000;
    const choisies = idx.echeances.filter((e) => Date.parse(e.valide) >= depuis);
    const debut = choisies.length ? Date.parse(choisies[0].valide) : 0;
    const dans = choisies.filter((e) => Date.parse(e.valide) - debut <= HEURES_TEMPETE * 3_600_000 && (Date.parse(e.valide) - debut) % (3 * 3_600_000) === 0);
    if (dans.length < 5) throw new Error('Prévision du Centre européen trop ancienne.');
    return Promise.all(
      dans.map(async (e) => {
        const g = await fetch(`/api/carte-meteo/europe/?modele=cep&h=${e.h}&tempete=1`);
        if (!g.ok) throw new Error('Grille du Centre européen indisponible.');
        return (await g.json()) as GrilleEurope;
      }),
    );
  })();
  recu = { a: Date.now(), p };
  p.catch(() => (recu = null));
  return p;
}

/** « Pluie, neige, isobares et vent » : prévision CEP animée sur 48 heures, sur l'Europe de l'Ouest (JPG, MP4, GIF). */
export default function TempeteEurope({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [grilles, setGrilles] = useState<GrilleEurope[] | null>(null);
  const [erreur, setErreur] = useState('');
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  useEffect(() => {
    let actif = true;
    chargerTempete().then((g) => actif && setGrilles(g), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  // Un point est en France s'il tombe dans un département (contours en pixels monde).
  const b = useMemo(() => {
    if (!grilles || !contours.length) return null;
    const ctx = document.createElement('canvas').getContext('2d')!;
    const france = new Path2D(contours.map((c) => c.d).join(''));
    const enFrance = (lon: number, lat: number) => {
      if (lon < -5.5 || lon > 10 || lat < 41.2 || lat > 51.2) return false;
      const m = versMonde(lat, lon);
      return ctx.isPointInPath(france, m.x, m.y);
    };
    return bilanTempete(grilles, enFrance, { ...VUE_TEMPETE, nord: 60 });
  }, [grilles, contours]);
  const dessiner = useMemo(() => (grilles && b && terres.anneaux.length ? dessinateurTempete(grilles, b, { terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d) }) : null), [grilles, b, terres]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_TEMPETE}
      aJour={!!dessiner}
      titre={b ? titreTempete(b) : ''}
      sous={b ? sousTempete(b) : ''}
      source={grilles?.length ? sourceTempete(grilles[0]) : ''}
      nom={b ? `pluie neige vent europe ${b.du.slice(0, 10)}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteTempete(b) : ''}
      reglages={null}
    >
      <p className="max-w-3xl text-sm text-muted">
        Comment lire la carte : les couleurs donnent les précipitations tombées dans les 3 heures qui précèdent l’image (en mm ; la neige en bleus et violets). Les lignes blanches sont les isobares, tous les 4 hPa : plus elles sont serrées, plus le vent souffle. Les traits blancs montrent le vent moyen, qui
        tourne autour des dépressions (D) dans le sens inverse des aiguilles d’une montre. Prévision du Centre européen, une image toutes les 3 heures sur 48 heures.
      </p>
    </AfficheFiche>
  );
}
