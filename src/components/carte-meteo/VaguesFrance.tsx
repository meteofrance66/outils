'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { champFiche } from './AfficheFiche';
import { FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';
import { ADRESSE_VAGUES_FRANCE, bilanVagues, lireVagues, momentVagues, sourceVagues, sousVagues, texteVagues, titreVagues, type IndexVagues, type VaguesFrance as Donnees } from '@/lib/carte-meteo/vagues-france';
import { dessinateurVagues, DUREE_VAGUES } from '@/lib/carte-meteo/vagues-france-dessin';

/** Les grilles, lues une fois par prévision (une demi-heure au plus). */
let recu: { a: number; p: Promise<Donnees> } | null = null;
export function chargerVagues(): Promise<Donnees> {
  if (recu && Date.now() - recu.a < 30 * 60_000) return recu.p;
  const p = (async () => {
    const r = await fetch(`${ADRESSE_VAGUES_FRANCE}index.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error('Prévision des vagues indisponible pour le moment.');
    const index = (await r.json()) as IndexVagues;
    const g = await fetch(`${ADRESSE_VAGUES_FRANCE}${index.fichier}`);
    if (!g.ok) throw new Error('Prévision des vagues indisponible pour le moment.');
    const v = lireVagues(index, await g.arrayBuffer());
    if (!v) throw new Error('Prévision des vagues illisible.');
    return v;
  })();
  recu = { a: Date.now(), p };
  p.catch(() => (recu = null));
  return p;
}

/** « Hauteur des vagues autour de la France » : 48 heures de prévision MFWAM, animées (JPG, MP4, GIF). */
export default function VaguesFrance({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [v, setV] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState('');
  /** Échéance de l'image fixe ; null : au plus fort sur les côtes. */
  const [fixe, setFixe] = useState<number | null>(null);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  useEffect(() => {
    let actif = true;
    chargerVagues().then((d) => actif && setV(d), (e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
  const b = useMemo(() => (v ? bilanVagues(v) : null), [v]);
  const dessiner = useMemo(() => {
    if (!v || !b || !contours.length || !terres.anneaux.length) return null;
    return dessinateurVagues(v, b, { terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), france: contours.map((d) => d.d) }, fixe);
  }, [v, b, contours, terres, fixe]);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_VAGUES}
      aJour={!!dessiner}
      titre={b ? titreVagues(b) : ''}
      sous={b ? sousVagues(b) : ''}
      source={v ? sourceVagues(v) : ''}
      nom={b ? `vagues france ${b.du.slice(0, 10)}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteVagues(b) : ''}
      reglages={v && b && (
        <label className="min-w-0 max-w-full text-sm font-medium">
          <span className="mb-1 block">Image fixe (JPG)</span>
          <select className={`${champFiche} max-w-full`} value={fixe ?? ''} onChange={(e) => setFixe(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">Au plus fort sur les côtes ({momentVagues(v.index.echeances[b.pic])})</option>
            {v.index.echeances.map((e, k) => <option key={e} value={k}>{momentVagues(e)}</option>)}
          </select>
        </label>
      )}
    >
      {b && (
        <p className="max-w-3xl text-sm text-muted">
          Comment lire la carte : la couleur donne la hauteur significative des vagues, c’est-à-dire la moyenne du tiers des plus hautes. Des vagues isolées peuvent atteindre près du double. Les traits blancs avancent dans le sens de la houle. Les étiquettes donnent la hauteur au large de chaque ville, la plus forte à
          quelques kilomètres de la côte. Prévision du modèle MFWAM de Météo-France, sur 48 heures, une image toutes les 3 heures.
        </p>
      )}
    </AfficheFiche>
  );
}
