'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { useTerres } from './FondStyle';
import { bulletin, nombre, sourceBulletin, sousBulletin, texteBulletin, titreBulletin, type PointVerglasBulletin } from '@/lib/carte-meteo/bulletin-neige';
import { dessinateurBulletin, STYLE_ZONES, type MasquesBulletin, type Retouches } from '@/lib/carte-meteo/bulletin-neige-dessin';
import { chargerPictoAnime, type PictoAnime } from '@/lib/carte-meteo/pictos-animes';
import type { GrilleEurope } from '@/lib/carte-meteo/isobares';
import type { LimitePrevue } from '@/lib/carte-meteo/pluie-neige';

const veille = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const jourCourt = (iso: string) => {
  const t = new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/(^| )1 (?=\p{L})/u, '$11er ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Verglas de la nuit qui précède le jour (du soir de la veille à midi). */
async function verglasDu(jour: string): Promise<PointVerglasBulletin[] | null> {
  try {
    const r = await lire<{ verglas?: { soir: string }; stations?: { dep: string; lat: number; lon: number; v: number }[] }>(`/api/carte-meteo/observations-temperature/?verglas=${veille(jour)}`);
    return r.verglas?.soir === veille(jour) && r.stations ? r.stations.map(({ dep, lat, lon, v }) => ({ dep, lat, lon, v })) : null;
  } catch {
    return null;
  }
}
/** Pression et air à 1 500 m du CEP, à midi (UTC) du jour. */
async function airDu(jour: string): Promise<GrilleEurope | null> {
  try {
    const idx = await lire<{ echeances: { h: number; valide: string }[] }>('/api/carte-meteo/europe/?modele=cep');
    const midi = Date.parse(`${jour}T12:00:00Z`);
    const e = idx.echeances.reduce<{ h: number; valide: string } | null>((m, x) => (!m || Math.abs(Date.parse(x.valide) - midi) < Math.abs(Date.parse(m.valide) - midi) ? x : m), null);
    if (!e || Math.abs(Date.parse(e.valide) - midi) > 3 * 3_600_000) return null;
    return await lire<GrilleEurope>(`/api/carte-meteo/europe/?modele=cep&h=${e.h}&air=1`);
  } catch {
    return null;
  }
}

const PICTOS = [...new Set(Object.values(STYLE_ZONES).map((s) => s.picto))];

/** Bulletin « Neige possible le … » : zones de neige, de pluie abondante et de verglas, flux d'air froid et dépression (JPG, MP4, GIF). */
export default function BulletinNeige({ logoId, miniature, jourInitial = '' }: { logoId: string; miniature?: boolean; jourInitial?: string }) {
  const [jour, setJour] = useState(jourInitial);
  const [limite, setLimite] = useState<LimitePrevue | null>(null);
  const [verglas, setVerglas] = useState<PointVerglasBulletin[] | null>(null);
  const [air, setAir] = useState<GrilleEurope | null>(null);
  const [erreur, setErreur] = useState('');
  const [seuilPluie, setSeuilPluie] = useState(20);
  const [masques, setMasques] = useState<MasquesBulletin>({ neige: true, pluie: true, verglas: true, fleches: true, centres: true, vent: true, tombe: true });
  const [retouches, setRetouches] = useState<Retouches>({});
  const [pictos, setPictos] = useState<Map<string, PictoAnime | HTMLImageElement>>(new Map());
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);

  useEffect(() => {
    let actif = true;
    setErreur('');
    lire<LimitePrevue>(`/api/pluie-neige/${jour ? `?jour=${jour}` : ''}`).then(
      (l) => {
        if (!actif) return;
        setLimite(l);
        setVerglas(null);
        setAir(null);
        verglasDu(l.jour).then((v) => actif && setVerglas(v));
        airDu(l.jour).then((a) => actif && setAir(a));
      },
      (e: Error) => actif && setErreur(e.message || 'Prévision de la neige momentanément indisponible.')
    );
    return () => {
      actif = false;
    };
  }, [jour]);
  useEffect(() => {
    let actif = true;
    Promise.all(PICTOS.map(async (url) => [url, (await chargerPictoAnime(url)) ?? (await new Promise<HTMLImageElement>((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = url; }))] as const)).then(
      (l) => actif && setPictos(new Map(l)),
      () => {}
    );
    return () => {
      actif = false;
    };
  }, []);
  // Autre jour ou autres réglages : les textes retouchés ne valent plus.
  useEffect(() => setRetouches({}), [limite, seuilPluie]);

  const b = useMemo(() => (limite ? bulletin(limite, verglas, air, { seuilPluie }) : null), [limite, verglas, air, seuilPluie]);
  const dessiner = useMemo(() => {
    if (!b || !contours.length || !terres.anneaux.length) return null;
    return dessinateurBulletin(b, { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE }, masques, retouches, pictos);
  }, [b, contours, terres, masques, retouches, pictos]);

  const elements = b
    ? [
        ...b.zones.map((z, i) => ({ cle: `zone-${i}`, nom: `${STYLE_ZONES[z.type].nom} (${z.deps.length} dép.)`, texte: [z.titre, z.detail] as [string, string], cache: !masques[z.type] })),
        ...b.fleches.map((f, i) => ({ cle: `fleche-${i}`, nom: 'Flèche du flux d’air', texte: [f.titre, f.detail] as [string, string], cache: !masques.fleches })),
        ...b.centres.map((c, i) => ({ cle: `centre-${i}`, nom: c.type === 'D' ? 'Dépression' : 'Anticyclone', texte: [c.type === 'D' ? 'Dépression' : 'Anticyclone', `${nombre(c.hpa)} hPa`] as [string, string], cache: !masques.centres })),
      ]
    : [];
  const bascule = (k: keyof MasquesBulletin, nom: string) => (
    <button key={k} type="button" className={boutonFiche(masques[k])} aria-pressed={masques[k]} onClick={() => setMasques((m) => ({ ...m, [k]: !m[k] }))}>
      {nom}
    </button>
  );

  return (
    <AfficheFiche
      dessiner={dessiner}
      aJour={!!dessiner}
      titre={b ? titreBulletin(b) : ''}
      sous={b ? sousBulletin(b) : ''}
      source={limite ? sourceBulletin(limite, !!air) : ''}
      nom={b ? `bulletin neige ${b.jour}` : ''}
      logoId={logoId}
      miniature={miniature}
      erreur={erreur}
      texte={b ? texteBulletin(b) : ''}
      reglages={
        limite && (
          <>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Jour</span>
              <select className={champFiche} value={limite.jour} onChange={(e) => setJour(e.target.value)}>
                {limite.jours.map((j) => <option key={j} value={j}>{jourCourt(j)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              <span className="mb-1 block">Pluie abondante dès</span>
              <select className={champFiche} value={seuilPluie} onChange={(e) => setSeuilPluie(Number(e.target.value))}>
                {[10, 20, 30, 50].map((n) => <option key={n} value={n}>{n} mm</option>)}
              </select>
            </label>
            <div role="group" aria-label="Éléments de la carte" className="flex w-full flex-wrap gap-1.5">
              {bascule('neige', '❄️ Neige')}
              {bascule('pluie', '🌧️ Pluie abondante')}
              {bascule('verglas', '🧊 Verglas')}
              {bascule('fleches', '➜ Flux d’air')}
              {bascule('centres', '🌀 Dépression')}
              {bascule('vent', '💨 Vent animé')}
              {bascule('tombe', '🌧️ Pluie qui tombe')}
            </div>
            {elements.length > 0 && (
              <details className="w-full text-sm">
                <summary className="cursor-pointer font-medium">Retoucher les étiquettes de la carte</summary>
                <div className="mt-2 grid gap-2">
                  {elements.map((el) => {
                    const [t, d] = retouches[el.cle] ?? el.texte;
                    return (
                      <div key={el.cle} className={`flex flex-wrap items-center gap-2 ${el.cache ? 'opacity-50' : ''}`}>
                        <span className="w-44 text-muted">{el.nom}</span>
                        <input className={champFiche} value={t} aria-label={`${el.nom} : titre`} onChange={(e) => setRetouches((r) => ({ ...r, [el.cle]: [e.target.value, d] }))} />
                        <input className={champFiche} value={d} aria-label={`${el.nom} : détail`} onChange={(e) => setRetouches((r) => ({ ...r, [el.cle]: [t, e.target.value] }))} />
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
          </>
        )
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Tout est calculé à partir des modèles. Neige : départements où ARPEGE voit de la neige sur au moins un point sur cinq, soit au sol, soit avec une limite pluie-neige sous le relief ; l’altitude indiquée va de la limite basse à la limite haute de la zone. Pluie abondante : un point sur dix reçoit au moins le seuil choisi dans la journée. Verglas : nuit qui précède, de 18h à midi (AROME, puis ARPEGE). La flèche suit le vent à 1 500 m du CEP en remontant 600 km depuis la zone ; « air polaire » à −5°C et moins à cette altitude. En vidéo, le vent à 1 500 m (CEP) file sur la carte, plus vite là où il souffle fort, et la pluie tombe sur les départements où ARPEGE en prévoit (au moins 2 mm sur un point sur dix), plus dense là où il en tombe beaucoup ; la neige, elle, tombe du picto. L’image fixe montre tout figé. Les étiquettes se retouchent avant l’export ; un élément peut être caché.
        {limite && !air && ' Pression et air à 1 500 m pas encore disponibles pour ce jour : ni flèche, ni vent, ni dépression.'}
        {limite && !verglas && ' Verglas de la nuit pas disponible pour ce jour.'}
      </p>
    </AfficheFiche>
  );
}
