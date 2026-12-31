'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import BoutonGif from './BoutonGif';
import ChoixFin, { policesFin, useEcranFin } from './ChoixFin';
import ChoixVitesse, { useVitesse } from './ChoixVitesse';
import ChoixMusique, { useMusique } from './ChoixMusique';
import { DUREE_FICHE, POLICES_FICHE, type TextesFiche } from '@/lib/carte-meteo/affiche-fiche';
import { HABILLAGES, MISES, tailleSortie, type Habillage, type IdFormat, type IdHabillage, type Mise } from '@/lib/carte-meteo/affiche-style';
import { DUREE_FIN, avecFin, dessinerFin } from '@/lib/carte-meteo/ecran-fin';
import { exporterCanevas } from '@/lib/carte-meteo/ExportJpg';
import { FONDS_ANIMES, lecteurFond } from '@/lib/carte-meteo/fonds-animes';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { aVitesse } from '@/lib/carte-meteo/vitesse-video';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';

export const boutonFiche = (actif: boolean) => `rounded-full border px-3 py-1 text-sm font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-surface hover:border-brand'}`;
export const champFiche = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const boutonRouge = 'rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60';
const RATIO_APERCU = 1.35;
const LARGEUR_CM = 15;

export type Dessin = (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t?: number) => void;

interface Props {
  /** Dessine l'affiche ; nul tant que les données ne sont pas là. À garder d'un rendu à l'autre (useCallback). */
  dessiner: Dessin | null;
  /** L'affiche montrée est bien celle des réglages : l'export est permis. */
  aJour: boolean;
  titre: string;
  sous: string;
  source: string;
  /** Début du nom des fichiers. */
  nom: string;
  logoId: string;
  miniature?: boolean;
  /** L'affiche a ses propres couleurs : ni habillage, ni fond animé. */
  sansHabillage?: boolean;
  erreur: string;
  /** Texte prêt à publier. */
  texte: string;
  /** Choix propres à l'affiche, au-dessus du format. */
  reglages: ReactNode;
  /** Tableau et notes, sous l'affiche. */
  children?: ReactNode;
  /** Durée de l'animation (s) ; DUREE_FICHE par défaut. */
  duree?: number;
}

/** Affiche « fiche » : réglages, aperçu animé, exports JPG, MP4 et GIF, texte à publier. */
export default function AfficheFiche({ dessiner, aJour, titre: titreAuto, sous: sousAuto, source, nom, logoId, miniature, sansHabillage, erreur, texte, reglages, children, duree = DUREE_FICHE }: Props) {
  const [format, setFormat] = useState<IdFormat>('4x5');
  const [habillage, setHabillage] = useState<IdHabillage>('journal');
  const [titreLibre, setTitreLibre] = useState<string | null>(null);
  const [sousLibre, setSousLibre] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [polices, setPolices] = useState(false);
  const [lecture, setLecture] = useState(false);
  const [etat, setEtat] = useState('');
  const [erreurExport, setErreurExport] = useState('');
  const [copie, setCopie] = useState('');
  const [fondId, setFondId] = useState('');
  /** Vidéo du fond, pour l'aperçu et l'image ; nulle tant qu'elle n'est pas prête. */
  const [fondVideo, setFondVideo] = useState<HTMLVideoElement | null>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const musique = useMusique();
  const mise = MISES.find((m) => m.id === format)!;
  // Fonds animés : au format vertical seulement, celui des fichiers.
  const fond = format === '9x16' && !miniature ? FONDS_ANIMES.find((f) => f.id === fondId) ?? null : null;
  const hab = HABILLAGES[fond ? fond.habillage : habillage];

  useEffect(() => {
    let actif = true;
    Promise.all(POLICES_FICHE.map((p) => document.fonts.load(p).catch(() => []))).then(() => actif && setPolices(true));
    return () => {
      actif = false;
    };
  }, []);
  useEffect(() => {
    const l = LOGOS_PRESETS.find((x) => x.id === logoId);
    setLogo(null);
    if (!l?.fichier) return;
    const im = new Image();
    im.onload = () => setLogo(im);
    im.src = l.fichier;
    return () => {
      im.onload = null;
    };
  }, [logoId]);
  const fichierFond = fond?.fichier;
  useEffect(() => {
    setFondVideo(null);
    if (!fichierFond) return;
    const v = document.createElement('video');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.onloadeddata = () => setFondVideo(v);
    v.onerror = () => setErreurExport('Le fond animé n’a pas pu être chargé.');
    v.src = fichierFond;
    return () => {
      v.onloadeddata = v.onerror = null;
      v.pause();
      v.removeAttribute('src');
      v.load();
    };
  }, [fichierFond]);
  useEffect(() => {
    if (!fondVideo) return;
    if (!lecture) return fondVideo.pause();
    fondVideo.currentTime = 0;
    fondVideo.play().catch(() => {});
  }, [fondVideo, lecture]);
  // Autre sujet : les textes écrits à la main ne valent plus.
  useEffect(() => {
    setTitreLibre(null);
    setSousLibre(null);
    setLecture(false);
  }, [titreAuto, sousAuto]);

  const titre = titreLibre ?? titreAuto;
  const sous = sousLibre ?? sousAuto;
  const textes = useMemo(() => ({ titre, sous, source, logo, fond: fondVideo }), [titre, sous, source, logo, fondVideo]);
  const final = useEcranFin(titre, logoId);
  const fin = final.fin;
  const allure = useVitesse();
  const { vitesse } = allure;
  const dureeAffiche = duree / vitesse;
  const occupe = etat !== '';
  const pret = !!dessiner && aJour && polices && !occupe && (!fond || !!fondVideo);

  useEffect(() => {
    const ctx = toile.current?.getContext('2d');
    if (!ctx || !dessiner || !polices || occupe) return;
    let image = 0;
    const t0 = performance.now();
    const boucle = () => {
      const t = lecture ? (performance.now() - t0) / 1000 : Infinity;
      if (!lecture || !fin || t < dureeAffiche + 0.6) dessiner(ctx, mise, hab, textes, RATIO_APERCU, t * vitesse);
      if (!lecture) return;
      if (fin && t >= dureeAffiche) dessinerFin(ctx, mise.L, mise.H, RATIO_APERCU, fin, t - dureeAffiche);
      if (t >= dureeAffiche + (fin ? DUREE_FIN : 0)) setLecture(false);
      else image = requestAnimationFrame(boucle);
    };
    image = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(image);
  }, [dessiner, mise, hab, textes, lecture, occupe, polices, fin, vitesse, dureeAffiche]);

  const apercu = (
    <canvas
      ref={toile}
      width={mise.L * RATIO_APERCU}
      height={mise.H * RATIO_APERCU}
      role="img"
      aria-label={dessiner ? `${titre.replace(/\n/g, ' ')}. Le texte et le tableau sous l’affiche donnent les mêmes chiffres.` : 'Affiche en préparation'}
      className="mx-auto block h-auto w-full rounded-xl"
      style={{ background: hab.mer, maxWidth: miniature ? undefined : `min(100%, calc(86vh * ${mise.L / mise.H}))` }}
    />
  );
  if (miniature) return apercu;

  const exporter = async (type: 'jpg' | SortieVideo) => {
    if (!dessiner || !pret) return;
    setLecture(false);
    setErreurExport('');
    setEtat(type === 'jpg' ? 'Création de l’image…' : 'Préparation…');
    // La vidéo n'a pas de format imprimé : même mise en page, à la taille des réseaux.
    const m = type !== 'jpg' && mise.id === 'print' ? MISES[0] : mise;
    const fichier = `${nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${m.id === 'print' ? 'imprime' : m.id}`;
    let lecteur: Awaited<ReturnType<typeof lecteurFond>> | null = null;
    try {
      const t = tailleSortie(m, LARGEUR_CM);
      if (type === 'jpg') {
        const c = document.createElement('canvas');
        c.width = t.largeur;
        c.height = t.hauteur;
        dessiner(c.getContext('2d')!, m, hab, textes, t.ratio);
        await exporterCanevas(c, fichier, 'jpg', t.dpi);
      } else {
        const son = type === 'mp4' ? await musique.prete() : null;
        lecteur = fond ? await lecteurFond(fond.fichier) : null;
        if (fin) await policesFin();
        const ralenti = aVitesse(duree, async (ctx, s) => dessiner(ctx, m, hab, lecteur ? { ...textes, fond: await lecteur.image(s / vitesse) } : textes, t.ratio, s), vitesse);
        const anime = avecFin(ralenti.duree, ralenti.dessiner, fin, m.L, m.H, t.ratio);
        const blob = await encoderAnime(type, anime.duree, t.largeur, t.hauteur, anime.dessiner, { musique: son, progres: (p) => setEtat(avancementVideo(type, p)) });
        telechargerBlob(blob, `${fichier}.${type}`);
      }
    } catch (e) {
      console.error('Export de l’affiche', e);
      setErreurExport(e instanceof Error ? e.message : 'L’export a échoué.');
    } finally {
      lecteur?.fermer();
      setEtat('');
    }
  };

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3 [&_*]:min-w-0 [&_select]:max-w-full">
        {reglages}
        <div role="group" aria-label="Format" className="flex flex-wrap gap-1.5">
          {MISES.map((m) => (
            <button key={m.id} type="button" title={m.reseau} className={boutonFiche(format === m.id)} aria-pressed={format === m.id} onClick={() => setFormat(m.id)}>{m.libelle}</button>
          ))}
        </div>
        {!sansHabillage && <div role="group" aria-label="Habillage" className="flex flex-wrap gap-1.5">
          {Object.values(HABILLAGES).map((h) => (
            <button key={h.id} type="button" className={boutonFiche(!fond && habillage === h.id)} aria-pressed={!fond && habillage === h.id} onClick={() => { setHabillage(h.id); setFondId(''); }}>{h.libelle}</button>
          ))}
        </div>}
        {sansHabillage ? null : format === '9x16' ? (
          <div role="group" aria-label="Fond animé" className="flex w-full flex-wrap items-center gap-1.5">
            <span className="text-sm font-medium">🎞 Fond animé</span>
            <button type="button" className={boutonFiche(!fond)} aria-pressed={!fond} onClick={() => setFondId('')}>Sans fond</button>
            {FONDS_ANIMES.map((f) => (
              <button key={f.id} type="button" className={boutonFiche(fond?.id === f.id)} aria-pressed={fond?.id === f.id} onClick={() => setFondId(f.id)}>{f.nom}</button>
            ))}
            {fond && !fondVideo && <span role="status" className="text-sm text-muted">Chargement du fond…</span>}
          </div>
        ) : (
          <p className="w-full text-xs text-muted">🎞 Des fonds animés (Noël, Prestige, Réseau, Lagon) sont proposés au format 9:16.</p>
        )}
        <label className="w-full text-sm font-medium">
          <span className="mb-1 block">Titre</span>
          <textarea rows={2} className={`${champFiche} w-full`} value={titre} onChange={(e) => setTitreLibre(e.target.value)} />
        </label>
        <label className="w-full text-sm font-medium">
          <span className="mb-1 block">Sous-titre</span>
          <input className={`${champFiche} w-full`} value={sous} onChange={(e) => setSousLibre(e.target.value)} />
        </label>
      </div>

      {erreur && <p role="alert" className="text-danger">{erreur}</p>}
      {apercu}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={boutonFiche(lecture)} disabled={!pret} onClick={() => setLecture((l) => !l)}>{lecture ? '⏸ Arrêter' : '▶ Voir l’animation'}</button>
        <button type="button" disabled={!pret} onClick={() => exporter('jpg')} className={boutonRouge}>Exporter en JPG</button>
        <button type="button" disabled={!pret} onClick={() => exporter('mp4')} className={boutonRouge}>🎬 Vidéo MP4</button>
        <BoutonGif onClick={() => exporter('gif')} disabled={!pret} />
        {etat && <span role="status" className="text-sm font-medium">{etat}</span>}
        {erreurExport && <span role="alert" className="text-sm text-danger">{erreurExport}</span>}
      </div>
      <ChoixVitesse etat={allure} duree={dureeAffiche + (fin ? DUREE_FIN : 0)} />
      <ChoixFin etat={final} mise={mise} />
      <ChoixMusique etat={musique} />

      {texte && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="mb-2 text-lg font-bold">Texte à publier</h3>
          <p className="whitespace-pre-line text-sm">{texte}</p>
          <button
            type="button"
            className="mt-3 rounded-lg border border-border bg-bg px-3 py-1.5 text-sm font-semibold hover:border-brand"
            onClick={() => navigator.clipboard.writeText(texte).then(() => setCopie('Copié ✓'), () => setCopie('Copie impossible')).then(() => setTimeout(() => setCopie(''), 2000))}
          >
            <span aria-live="polite">{copie || 'Copier le texte'}</span>
          </button>
        </div>
      )}
      {children}
    </div>
  );
}
