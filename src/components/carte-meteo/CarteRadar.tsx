'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ajusterVue, unirBoites, versEcran, versMonde } from '@/lib/carte-meteo/projection-france';
import { capturerCanevas, exporterEnJpg } from '@/lib/carte-meteo/ExportJpg';
import { DPI_IMPRESSION, tailleExport } from '@/lib/carte-meteo/formats-export';
import { HABILLAGES, MISES, tailleSortie, type IdFormat, type IdHabillage } from '@/lib/carte-meteo/affiche-style';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import { surZone } from '@/lib/carte-meteo/texte-voix';
import { typographieFr, heureParis } from '@/lib/carte-meteo/affiche-textes';
import { VILLES_REPERES } from '@/lib/carte-meteo/villes-coords';
import { encoderMp4, telechargerBlob, type ImageVideo } from '@/lib/carte-meteo/video-mp4';
import { encoderGif, tailleGif } from '@/lib/carte-meteo/video-gif';
import {
  analyserRadar,
  chargerImageRadar,
  chargerIndexRadar,
  classeAuLieu,
  distanceKm,
  latLonDePoint,
  projeterRadar,
  textesRadar,
  type AnalyseRadar,
  type IndexRadar,
} from '@/lib/carte-meteo/radar';
import { BOITE_FRANCE, FICHIERS_CONTOURS, codesDeLaZone, normaliser, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';
import ChoixZone, { useZone } from './ChoixZone';
import { ChoixFormatExport } from './FormatExport';

const POLICE = "Inter, 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const champTexte = 'w-full rounded-lg border border-border bg-surface p-1.5 text-sm';

const dateCourte = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso)).toUpperCase();

/** Texte lisible sur une couleur : sombre sur les teintes claires, blanc sur les teintes foncées. */
function encreSur(couleur: string, sombre: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5 ? sombre : '#ffffff';
}

/** « en Occitanie », « dans les Hauts-de-France », « sur les Pyrénées-Orientales »… */
function dansLaZone(niveau: 'france' | 'region' | 'departement', nom: string): string {
  if (niveau === 'france') return 'en France';
  if (niveau === 'departement') return surZone(nom);
  if (nom === 'Hauts-de-France' || nom === 'Pays de la Loire') return `dans les ${nom}`;
  if (nom === 'Grand Est') return 'dans le Grand Est';
  if (/^(Nord|Sud|Moitié|Quart)/i.test(nom)) return `sur le ${nom.toLowerCase()}`;
  return `en ${nom}`;
}

interface Etiquette {
  nom: string;
  x: number;
  y: number;
  gauche: boolean;
  classe: number;
  /** Largeur du nom et de la pastille d'intensité (0 : pas de pluie), en pixels. */
  wNom: number;
  wPastille: number;
}

interface Props {
  logoId: string;
  /** Début du nom du fichier exporté. */
  nomFichier: string;
}

/**
 * Vue radar de la pluie pour les réseaux sociaux, la presse en ligne, les stories et la presse imprimée : la mosaïque radar de Météo-France
 * (observée, puis extrapolée à une heure) sur la France, une région ou un département, avec les villes, la légende et un titre écrit d'après
 * l'image. Export en JPG (image affichée) ou en vidéo MP4 (animation de toutes les images).
 */
export default function CarteRadar({ logoId, nomFichier }: Props) {
  const zoneEtat = useZone('obs-radar-zone');
  const { zone, niveau, region, departement } = zoneEtat;
  const [formatId, setFormatId] = useState<IdFormat>('4x5');
  const [largeurCm, setLargeurCm] = useState(15);
  const [habillageId, setHabillageId] = useState<IdHabillage>('journal');
  const hab = HABILLAGES[habillageId];
  const [index, setIndex] = useState<IndexRadar | null>(null);
  const [images, setImages] = useState<(ImageData | null)[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);
  const [numero, setNumero] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [titreSaisi, setTitreSaisi] = useState<string | null>(null);
  const [sousSaisi, setSousSaisi] = useState<string | null>(null);
  const [avecVilles, setAvecVilles] = useState(true);
  const [largeurColonne, setLargeurColonne] = useState(800);
  const [etat, setEtat] = useState<string | null>(null);
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const carteRef = useRef<HTMLDivElement>(null);
  const mise = MISES.find((m) => m.id === formatId)!;
  const { L, H } = mise;
  const facteur = Math.min(1.25, largeurColonne / L, 1250 / H);
  const T = mise.texte;

  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    const observateur = new ResizeObserver(() => setLargeurColonne(colonne.clientWidth));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, []);

  // Radar : index puis toutes les images ; renouvelé toutes les 5 minutes.
  useEffect(() => {
    const controleur = new AbortController();
    let actif = true;
    const charger = (premiere: boolean) =>
      chargerIndexRadar(controleur.signal)
        .then(async (idx) => {
          const imgs = await Promise.all(idx.frames.map((f) => chargerImageRadar(idx, f).catch(() => null)));
          if (!actif) return;
          if (imgs.every((i) => i == null)) throw new Error('Images du radar indisponibles.');
          setIndex(idx);
          setImages(imgs);
          setErreur(null);
          if (premiere) setNumero(Math.min(idx.frames.length - 1, Math.max(0, idx.render.default_frame ?? idx.frames.findIndex((f) => f.offset_minutes === 0))));
        })
        .catch((e: Error) => {
          if (actif && premiere && e.name !== 'AbortError') setErreur(e.message || 'Radar momentanément indisponible.');
        });
    charger(true);
    const id = setInterval(() => {
      if (!document.hidden) charger(false);
    }, 5 * 60_000);
    return () => {
      actif = false;
      controleur.abort();
      clearInterval(id);
    };
  }, [essai]);

  // Aperçu animé : une image toutes les 900 ms.
  useEffect(() => {
    if (!lecture || !index) return;
    const id = setInterval(() => setNumero((n) => (n + 1) % index.frames.length), 900);
    return () => clearInterval(id);
  }, [lecture, index]);

  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const codes = useMemo(() => codesDeLaZone(zone), [zone]);
  const selection = useMemo(() => new Set(codes), [codes]);
  const vue = useMemo(() => {
    const boite = niveau === 'france' ? BOITE_FRANCE : (unirBoites(contoursDep.filter((c) => selection.has(c.code)).map((c) => c.boite)) ?? BOITE_FRANCE);
    return ajusterVue(boite, mise.france, niveau === 'france' ? 0.02 : 0.05);
  }, [contoursDep, selection, niveau, mise]);
  const transformation = `translate(${vue.tx} ${vue.ty}) scale(${vue.echelle})`;

  const nomZone = useMemo(() => {
    if (niveau === 'france') return 'France';
    if (niveau === 'departement') return DEPARTEMENTS_FR[departement] ?? departement;
    return region.startsWith('gz:') ? (grandeZone(region.slice(3))?.nom ?? region) : region;
  }, [niveau, departement, region]);

  /** La zone contient-elle ce point (latitude, longitude) ? Test sur les contours des départements de la zone. */
  const dansZone = useMemo(() => {
    if (niveau === 'france') return () => true;
    if (typeof document === 'undefined' || contoursDep.length === 0) return null;
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    const chemins = contoursDep.filter((c) => selection.has(c.code)).map((c) => ({ boite: c.boite, chemin: new Path2D(c.d) }));
    return (lat: number, lon: number) => {
      const m = versMonde(lat, lon);
      return chemins.some((c) => m.x >= c.boite.minX && m.x <= c.boite.maxX && m.y >= c.boite.minY && m.y <= c.boite.maxY && ctx.isPointInPath(c.chemin, m.x, m.y));
    };
  }, [contoursDep, selection, niveau]);

  const image = index?.frames[numero] ?? null;
  const pixels = images[numero] ?? null;

  /** Radar replacé dans la projection de la carte. */
  const radarUrl = useMemo(() => (index && pixels ? projeterRadar(pixels, index.render.bounds, vue, L, H, 2) : null), [index, pixels, vue, L, H]);

  const analyse: AnalyseRadar | null = useMemo(() => (index && pixels && dansZone ? analyserRadar(pixels, index.render.bounds, index.legend, dansZone) : null), [index, pixels, dansZone]);

  /** Villes étiquetées : celles de la vue, des plus grandes aux plus petites, sans chevauchement. */
  const etiquettes: Etiquette[] = useMemo(() => {
    if (!avecVilles || !index || !pixels) return [];
    const cadre = mise.cadre;
    const maxVilles = niveau === 'france' ? 16 : niveau === 'region' ? 14 : 11;
    const choisies: Etiquette[] = [];
    const pris: { x: number; y: number; w: number; h: number }[] = [];
    const gene = (a: { x: number; y: number; w: number; h: number }, o: { x: number; y: number; w: number; h: number }) => a.x < o.x + o.w + 6 && a.x + a.w + 6 > o.x && a.y < o.y + o.h + 4 && a.y + a.h + 4 > o.y;
    // Villes de la zone d'abord, puis les voisines.
    const liste = [...VILLES_REPERES].sort((a, b) => Number(selection.has(b[3])) - Number(selection.has(a[3])) || 0);
    for (const [nom, lat, lon] of liste) {
      if (choisies.length >= maxVilles) break;
      const p = versEcran(versMonde(lat, lon), vue);
      if (p.x < cadre.gauche + 26 || p.x > cadre.droite - 26 || p.y < cadre.haut + 18 || p.y > cadre.bas - 16) continue;
      const classe = classeAuLieu(pixels, index.render.bounds, index.legend, lat, lon, 2);
      const wNom = nom.length * 8.4 + 4;
      const wPastille = classe >= 0 ? index.legend[classe].label.length * 7.4 + 20 : 0;
      const largeur = wNom + (wPastille ? wPastille + 6 : 0);
      // Le nom se place à droite du point, ou à gauche s'il sort du cadre ou gêne un autre nom.
      const point = { x: p.x - 7, y: p.y - 7, w: 14, h: 14 };
      const cotes = p.x + 12 + largeur > cadre.droite - 6 ? [true] : [false, true];
      let choix: { gauche: boolean; rect: { x: number; y: number; w: number; h: number } } | null = null;
      for (const g of cotes) {
        const rect = { x: g ? p.x - 9 - largeur : p.x + 9, y: p.y - 11, w: largeur, h: 22 };
        if (rect.x < cadre.gauche + 4) continue;
        if (pris.some((o) => gene(rect, o) || gene(point, o))) continue;
        choix = { gauche: g, rect };
        break;
      }
      if (!choix) continue;
      const gauche = choix.gauche;
      pris.push(choix.rect, point);
      choisies.push({ nom, x: p.x, y: p.y, gauche, classe, wNom, wPastille });
    }
    return choisies;
  }, [avecVilles, index, pixels, mise, niveau, selection, vue]);

  const textes = useMemo(() => {
    if (!index || !image || !analyse) return { titre: '', sous: '' };
    let villeMax: { nom: string; km: number } | null = null;
    if (analyse.lieuMax) {
      for (const [nom, lat, lon] of VILLES_REPERES) {
        const km = distanceKm(analyse.lieuMax.lat, analyse.lieuMax.lon, lat, lon);
        if (!villeMax || km < villeMax.km) villeMax = { nom, km };
      }
    }
    return textesRadar({ zone: dansLaZone(niveau, nomZone), niveau, analyse, legende: index.legend, nature: image.kind, echeanceMin: image.lead_minutes, villeMax });
  }, [index, image, analyse, niveau, nomZone]);
  const titre = typographieFr(titreSaisi ?? textes.titre);
  const sousTitre = typographieFr(sousSaisi ?? textes.sous);
  const morceauxTitre = titre.split(/(\[[^\]]*\])/).filter((m) => m !== '');

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = logo?.fichier || null;
  const instant = image?.time ?? '';
  const pastille = instant ? [dateCourte(instant), typographieFr(heureParis(instant))] : ['', ''];
  const natureTexte = !image ? '' : image.kind === 'observation' ? (image.offset_minutes === 0 ? 'RADAR · MAINTENANT' : `RADAR OBSERVÉ`) : `EXTRAPOLATION +${image.lead_minutes} MIN`;
  const pied = image?.kind === 'nowcast' ? 'Source : radar Météo-France (mosaïque nationale, lame d’eau sur 5 minutes). Extrapolation : calcul Alertes-Météo, pas une prévision officielle de Météo-France.' : 'Source : radar Météo-France, mosaïque nationale (lame d’eau sur 5 minutes).';
  const legende = index?.legend ?? [];
  const surlignage = { fond: hab.surlignage.bleu, texte: hab.surlignage.texte };

  const visible = (a: { minX: number; minY: number; maxX: number; maxY: number }) =>
    a.maxX * vue.echelle + vue.tx >= -20 && a.minX * vue.echelle + vue.tx <= L + 20 && a.maxY * vue.echelle + vue.ty >= -20 && a.minY * vue.echelle + vue.ty <= H + 20;

  const nomExport = `${normaliser(nomFichier).replace(/ /g, '-')}-${zoneEtat.nomFichier}`;
  const sortie = tailleSortie(mise, largeurCm);

  async function exporterJpg() {
    if (!carteRef.current) return;
    setErreurExport(null);
    setEtat('Export…');
    try {
      const suffixe = `${instant.slice(0, 10)}-${typographieFr(heureParis(instant)).replace(/[^0-9]+/g, 'h')}-${mise.id === 'print' ? 'imprime' : mise.id}`;
      await exporterEnJpg(carteRef.current, `${nomExport}-${suffixe}`, L, H, hab.mer, sortie.ratio, sortie.dpi);
    } catch (e) {
      console.error('Export de la vue radar', e);
      setErreurExport("L'export a échoué. Réessayez dans un instant.");
    } finally {
      setEtat(null);
    }
  }

  /** Animation (MP4 ou GIF) : toutes les images du radar, observées puis extrapolées. */
  async function exporterAnimation(type: 'mp4' | 'gif') {
    if (!carteRef.current || !index) return;
    setErreurExport(null);
    setLecture(false);
    const initial = numero;
    const idFormatVideo = mise.id === 'print' ? '4x5' : mise.id;
    const t = tailleExport(idFormatVideo);
    const tg = tailleGif(t.largeur, t.hauteur);
    const largeurSortie = type === 'gif' ? tg.largeur : t.largeur;
    const ratio = largeurSortie / L;
    const prises: ImageVideo[] = [];
    try {
      for (let i = 0; i < index.frames.length; i++) {
        if (!images[i]) continue;
        setEtat(`Image ${i + 1} sur ${index.frames.length}…`);
        flushSync(() => setNumero(i));
        await new Promise((r) => setTimeout(r, 450));
        const c = await capturerCanevas(carteRef.current, L, H, ratio, hab.mer);
        const derniere = i === index.frames.length - 1;
        prises.push({ canevas: c, duree: type === 'gif' ? (derniere ? 2.2 : 0.9) : derniere ? 2.4 : 1.4 });
      }
      const nom = `${nomExport}-${instant.slice(0, 10)}-${idFormatVideo}`;
      if (type === 'gif') {
        const blob = await encoderGif(prises, tg.largeur, tg.hauteur, { progres: (p) => setEtat(`Création du GIF… ${Math.round(p * 100)} %`) });
        telechargerBlob(blob, `${nom}.gif`);
      } else {
        const blob = await encoderMp4(prises, t.largeur, t.hauteur, { progres: (p) => setEtat(`Encodage de la vidéo… ${Math.round(p * 100)} %`) });
        telechargerBlob(blob, `${nom}.mp4`);
      }
    } catch (e) {
      console.error('Animation du radar', e);
      setErreurExport(e instanceof Error && e.message ? e.message : "L'animation a échoué. Réessayez dans un instant.");
    } finally {
      flushSync(() => setNumero(initial));
      setEtat(null);
    }
  }

  const iconeGoutte = <path d="M10 2.6C10 2.6 4.8 8.6 4.8 12.2a5.2 5.2 0 0 0 10.4 0C15.2 8.6 10 2.6 10 2.6z" fill="none" stroke={hab.puce.texte} strokeWidth={1.6} strokeLinejoin="round" />;
  const iconeLieu = <path d="M10 18s-5.5-5.2-5.5-9.3a5.5 5.5 0 0 1 11 0C15.5 12.8 10 18 10 18zm0-7.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" fill="none" stroke={hab.puce.texte} strokeWidth={1.6} strokeLinejoin="round" />;
  const iconePoint = <circle cx={10} cy={10} r={4.4} fill={hab.puce.texte} />;
  const bouton = (actif: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;

  return (
    <div className="min-w-0" ref={colonneRef}>
      <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <ChoixFormatExport className="w-full" format={formatId} onFormat={(id) => setFormatId(id as IdFormat)} largeurCm={largeurCm} onLargeurCm={setLargeurCm} note={false} />
        <ChoixZone etat={zoneEtat} />
        <label className="text-sm font-medium">
          <span className="mb-1 block">Couleurs</span>
          <select value={habillageId} onChange={(e) => setHabillageId(e.target.value as IdHabillage)} className={selectBarre}>
            <option value="journal">Journal : ivoire et gris (par défaut)</option>
            <option value="chaud">Chaleureux : sable et brun</option>
            <option value="marine">Bleu nuit</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 pb-1.5 text-sm font-medium">
          <input type="checkbox" checked={avecVilles} onChange={(e) => setAvecVilles(e.target.checked)} />
          Noms des villes
        </label>
        <div className="flex flex-wrap items-center gap-3 pb-0.5">
          <button type="button" onClick={exporterJpg} disabled={!!etat || !pixels} className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            {etat ?? `Exporter l’image en JPG (${sortie.largeur} × ${sortie.hauteur})`}
          </button>
          <button type="button" onClick={() => exporterAnimation('mp4')} disabled={!!etat || !pixels} title="Toutes les images du radar : observées, puis extrapolées à une heure" className="rounded-lg border border-red-600 px-3 py-1.5 text-sm font-semibold text-red-600 disabled:opacity-60">
            🎬 Vidéo MP4 du radar
          </button>
          <button type="button" onClick={() => exporterAnimation('gif')} disabled={!!etat || !pixels} title="Même animation en GIF, en boucle (grand côté de 960 px)" className="rounded-lg border border-red-600 px-3 py-1.5 text-sm font-semibold text-red-600 disabled:opacity-60">
            🖼 GIF animé du radar
          </button>
        </div>
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            <span className="mb-1 block">
              Titre <span className="font-normal text-muted">(crochets : passage surligné)</span>
            </span>
            <textarea rows={2} lang="fr" spellCheck value={titreSaisi ?? textes.titre} onChange={(e) => setTitreSaisi(e.target.value)} className={champTexte} />
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block">Sous-titre</span>
            <input lang="fr" spellCheck value={sousSaisi ?? textes.sous} onChange={(e) => setSousSaisi(e.target.value)} className={champTexte} />
          </label>
          {(titreSaisi != null || sousSaisi != null) && (
            <button type="button" onClick={() => { setTitreSaisi(null); setSousSaisi(null); }} className="w-fit rounded-lg border border-border px-3 py-1 text-sm">
              Revenir au texte proposé
            </button>
          )}
        </div>
        {index && (
          <div className="flex w-full flex-wrap items-center gap-2" role="group" aria-label="Image du radar">
            <button type="button" onClick={() => setLecture((v) => !v)} className={bouton(lecture)}>
              {lecture ? '⏸ Pause' : '▶ Animation'}
            </button>
            {index.frames.map((f, i) => (
              <button key={f.file} type="button" aria-pressed={numero === i} onClick={() => { setLecture(false); setNumero(i); }} className={bouton(numero === i)}>
                {f.kind === 'observation' ? (f.offset_minutes === 0 ? 'Maintenant' : `${f.offset_minutes} min`) : `+${f.lead_minutes} min`}
              </button>
            ))}
          </div>
        )}
      </div>
      {erreurExport && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreurExport}
        </p>
      )}

      {erreur ? (
        <p role="alert" className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-danger">
          {erreur}
          <button type="button" onClick={() => setEssai((n) => n + 1)} className="rounded-lg border border-border px-3 py-1 text-sm text-text">
            Réessayer
          </button>
        </p>
      ) : !index || !pixels ? (
        <p className="text-sm text-muted">Chargement du radar…</p>
      ) : (
        <div style={{ width: L * facteur, height: H * facteur, margin: '0 auto' }}>
          <div ref={carteRef} style={{ width: L, height: H, transform: `scale(${facteur})`, transformOrigin: 'top left', position: 'relative', overflow: 'hidden', background: hab.mer, fontFamily: POLICE, color: hab.titre }}>
            <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} style={{ position: 'absolute', left: 0, top: 0 }}>
              <rect width={L} height={H} fill={hab.mer} />
              <g transform={transformation}>
                {terres.anneaux.filter(visible).map((a, i) => (
                  <path key={i} d={a.d} fill={hab.terres} />
                ))}
                {contoursDep.map((c) => (
                  <path key={c.code} d={c.d} fill={hab.france} />
                ))}
                {terres.frontieres.filter(visible).map((a, i) => (
                  <path key={i} d={a.d} fill="none" stroke={hab.frontieres} strokeWidth={1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              {radarUrl && <image href={radarUrl} x={0} y={0} width={L} height={H} preserveAspectRatio="none" />}
              <g transform={transformation}>
                {contoursDep.map((c) => (
                  <path key={c.code} d={c.d} fill="none" stroke={hab.titre} strokeOpacity={selection.has(c.code) ? (niveau === 'france' ? 0.32 : 0.62) : 0.14} strokeWidth={selection.has(c.code) ? (niveau === 'france' ? 0.7 : 1.3) : 0.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              {etiquettes.map((e) => (
                <g key={e.nom}>
                  <circle cx={e.x} cy={e.y} r={4.2} fill={hab.point.fond} stroke={hab.point.bord} strokeWidth={1.5} />
                  <text x={e.gauche ? e.x - 9 : e.x + 9} y={e.y + 5.5} textAnchor={e.gauche ? 'end' : 'start'} fontFamily={POLICE} fontSize={15.5} fontWeight={800} fill={hab.ville.fond} stroke={hab.ville.halo} strokeWidth={3.4} strokeLinejoin="round" paintOrder="stroke">
                    {e.nom}
                  </text>
                </g>
              ))}
            </svg>

            {/* Haut : marque et heure, titre, sous-titre, nature des données. */}
            <div style={{ position: 'absolute', left: T.x, top: T.y, width: T.w, display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
                <div style={{ height: 36, display: 'flex', alignItems: 'center', flex: 'none' }}>
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt="" style={{ height: 36, width: 'auto', borderRadius: 6, background: logo?.fondBlanc !== false ? '#fff' : undefined, padding: logo?.fondBlanc !== false ? 2 : 0, boxSizing: 'border-box' }} />
                  ) : (
                    <span style={{ fontSize: T.w < 500 ? 21 : 24, fontWeight: 900, letterSpacing: '-0.02em', whiteSpace: 'nowrap', color: hab.signature }}>
                      <span style={{ color: '#e00020' }}>A</span>lertes-meteo.com
                    </span>
                  )}
                </div>
                <div style={{ height: 36, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderRadius: 18, background: hab.date.fond, color: hab.date.texte, border: habillageId === 'marine' ? undefined : `1.5px solid ${hab.date.trait}`, boxSizing: 'border-box', fontSize: T.w < 500 ? 17 : 18, flex: 'none', fontWeight: 800, letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>
                  <span>{pastille[0]}</span>
                  <span style={{ width: 1.5, height: 20, background: hab.date.trait }} />
                  <span>{pastille[1]}</span>
                </div>
              </div>
              <div style={{ marginTop: 18, fontSize: T.titre, fontWeight: 800, lineHeight: `${T.interligne}px`, letterSpacing: '-0.015em', whiteSpace: 'pre-wrap' }}>
                {morceauxTitre.map((m, i) =>
                  m.startsWith('[') && m.endsWith(']') ? (
                    <span key={i} style={{ display: 'inline-block', padding: '0 14px', margin: '0 2px', borderRadius: 14, lineHeight: 1.12, whiteSpace: 'nowrap', background: surlignage.fond, color: surlignage.texte }}>
                      {m.slice(1, -1)}
                    </span>
                  ) : (
                    <span key={i}>{m}</span>
                  )
                )}
              </div>
              <div style={{ marginTop: 8, fontSize: T.sous, fontWeight: 500, lineHeight: 1.3, color: hab.secondaire }}>{sousTitre}</div>
              <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { texte: 'PLUIE', icone: iconeGoutte },
                  { texte: nomZone.toUpperCase(), icone: iconeLieu },
                  { texte: natureTexte, icone: iconePoint },
                ].map((c) => (
                  <div key={c.texte} style={{ height: 32, display: 'flex', alignItems: 'center', gap: 6, padding: '0 14px 0 10px', borderRadius: 16, border: `1.5px solid ${hab.puce.bord}`, background: hab.puce.fond, color: hab.puce.texte, fontSize: 14, fontWeight: 800, letterSpacing: '0.03em', whiteSpace: 'nowrap' }}>
                    <svg viewBox="0 0 20 20" width={17} height={17} aria-hidden>
                      {c.icone}
                    </svg>
                    {c.texte}
                  </div>
                ))}
              </div>
            </div>

            {/* Pastilles d'intensité aux villes sous la pluie. */}
            {etiquettes
              .filter((e) => e.classe >= 0)
              .map((e) => {
                const c = legende[e.classe];
                return (
                  <div
                    key={`p${e.nom}`}
                    style={{
                      position: 'absolute',
                      left: e.gauche ? e.x - 9 - e.wNom - 6 - e.wPastille : e.x + 9 + e.wNom + 6,
                      top: e.y - 11,
                      height: 22,
                      width: e.wPastille,
                      padding: 0,
                      justifyContent: 'center',
                      borderRadius: 11,
                      background: c.color,
                      color: encreSur(c.color, hab.encreSurClair),
                      fontSize: 12.5,
                      fontWeight: 800,
                      whiteSpace: 'nowrap',
                      display: 'flex',
                      alignItems: 'center',
                      border: `2px solid ${hab.bordBulle}`,
                      boxShadow: hab.anneauBulle ? `0 0 0 1px ${hab.anneauBulle}` : undefined,
                      boxSizing: 'border-box',
                    }}
                  >
                    {c.label}
                  </div>
                );
              })}

            {/* Pied : légende de l'intensité, puis source. */}
            <div style={{ position: 'absolute', left: mise.pied.x, bottom: mise.pied.bas, width: mise.pied.w, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ width: mise.pied.legende }}>
                <div style={{ fontSize: 14, lineHeight: 1.25 }}>
                  <span style={{ fontWeight: 900, letterSpacing: '0.07em', fontSize: 15 }}>INTENSITÉ DE LA PLUIE</span>
                  <span style={{ marginLeft: 10, fontWeight: 500, color: hab.secondaire }}>radar Météo-France</span>
                </div>
                <div style={{ marginTop: 7, display: 'flex', height: 13, borderRadius: 7, overflow: 'hidden', boxShadow: `0 0 0 1px ${hab.contourLegende}` }}>
                  {legende.map((c) => (
                    <div key={c.label} style={{ flex: 1, background: c.color }} />
                  ))}
                </div>
                <div style={{ position: 'relative', height: 21, marginTop: 5 }}>
                  {legende.map((c, i) =>
                    i % 2 === 0 ? (
                      <div key={c.label} style={{ position: 'absolute', left: ((i + 0.5) / legende.length) * mise.pied.legende - 48, top: 0, width: 96, textAlign: 'center', fontSize: 14, fontWeight: 800, color: hab.reperes, lineHeight: '21px', whiteSpace: 'nowrap' }}>
                        {c.label}
                      </div>
                    ) : null
                  )}
                </div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.3, color: hab.source }}>{typographieFr(pied)}</div>
            </div>
          </div>
        </div>
      )}
      {index && (
        <p className="mt-2 text-xs text-muted">
          Format {mise.id === 'print' ? `presse imprimée (${sortie.largeur} × ${sortie.hauteur} px à ${DPI_IMPRESSION} dpi, ${largeurCm} cm de large)` : `${mise.ratio} (${sortie.largeur} × ${sortie.hauteur} px à l’export)`}. Radar : mosaïque nationale de Météo-France, une image toutes les 5 minutes ; les images « extrapolation » sont un calcul d’Alertes-Météo à partir du mouvement des pluies, pas une prévision officielle. La vidéo et le GIF sont faits des {index.frames.length} images (vidéo en fondu enchaîné ; GIF en boucle, grand côté de 960 px ; format 4:5 pour la presse imprimée).
        </p>
      )}
    </div>
  );
}
