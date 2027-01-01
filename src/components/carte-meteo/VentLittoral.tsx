'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';
import { chargerVagues } from './VaguesFrance';
import { momentVagues, type VaguesFrance } from '@/lib/carte-meteo/vagues-france';
import { bilanLittoral, sourceLittoral, sousLittoral, texteLittoral, titreLittoral, type VentLittoral as Donnees } from '@/lib/carte-meteo/vent-littoral';
import { dessinateurLittoral, DUREE_LITTORAL } from '@/lib/carte-meteo/vent-littoral-dessin';

/** Le vent des côtes, lu une fois par demi-heure. */
let recu: { a: number; p: Promise<Donnees> } | null = null;
function chargerVent(): Promise<Donnees> {
  if (recu && Date.now() - recu.a < 30 * 60_000) return recu.p;
  const p = fetch('/api/vent-littoral/').then(async (r) => {
    const j = (await r.json().catch(() => ({}))) as { vent?: Donnees; erreur?: string };
    if (!r.ok || !j.vent) throw new Error(j.erreur ?? 'Prévision du vent sur les côtes momentanément indisponible.');
    return j.vent;
  });
  recu = { a: Date.now(), p };
  p.catch(() => (recu = null));
  return p;
}

/** « Vent sur le littoral » : rafales, force du vent et vagues aux repères des côtes, sur 3 jours, animé (JPG, MP4, GIF). */
export default function VentLittoral({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [l, setL] = useState<Donnees | null>(null);
  /** Vagues : en plus, la carte se fait sans elles si elles manquent. undefined : en cours de lecture. */
  const [vagues, setVagues] = useState<VaguesFrance | null | undefined>(undefined);
  const [erreur, setErreur] = useState('');
  const [fixe, setFixe] = useState<number | null>(null);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  useEffect(() => {
    let actif = true;
    chargerVent().then((d) => actif && setL(d), (e: Error) => actif && setErreur(e.message));
    chargerVagues().then((v) => actif && setVagues(v), () => actif && setVagues(null));
    return () => {
      actif = false;
    };
  }, []);
  const b = useMemo(() => (l && vagues !== undefined ? bilanLittoral(l, vagues) : null), [l, vagues]);
  const dessiner = useMemo(() => {
    if (!l || !b || vagues === undefined || !contours.length || !terres.anneaux.length) return null;
    return dessinateurLittoral(l, b, vagues, { terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), france: contours.map((d) => d.d) }, fixe);
  }, [l, b, vagues, contours, terres, fixe]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_LITTORAL}
      aJour={!!dessiner}
      titre={b ? titreLittoral(b) : ''}
      sous={b ? sousLittoral(b) : ''}
      source={l ? sourceLittoral(l, !!vagues) : ''}
      nom={b ? `vent littoral ${b.du.slice(0, 10)}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteLittoral(b) : ''}
      reglages={
        l &&
        b && (
          <label className="min-w-0 max-w-full text-sm font-medium">
            <span className="mb-1 block">Image fixe (JPG)</span>
            <select className={`${champFiche} max-w-full`} value={fixe ?? ''} onChange={(e) => setFixe(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Au plus fort ({momentVagues(l.heures[b.pic])})</option>
              {l.heures.map((h, k) => (
                <option key={h} value={k}>
                  {momentVagues(h)}
                </option>
              ))}
            </select>
          </label>
        )
      }
    >
      {b && (
        <p className="max-w-3xl text-sm text-muted">
          Comment lire la carte : chaque pastille donne la rafale prévue (km/h) au repère de la côte, sa couleur la classe de rafales ; la flèche montre où souffle le vent ; dessous, la hauteur significative des vagues (modèle MFWAM). Vent : modèles AROME et ARPEGE de Météo-France, sur 3 jours, une image
          toutes les 3 heures. La force du vent moyen suit l’échelle de Beaufort des bulletins marine. Ce n’est pas un bulletin marine officiel : avant de prendre la mer, consultez ceux de Météo-France.
        </p>
      )}
    </AfficheFiche>
  );
}
