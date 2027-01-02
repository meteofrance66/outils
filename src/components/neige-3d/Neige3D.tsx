'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLogoCommun } from '@/components/studio/modeles-client';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import ChoixFin, { policesFin, useEcranFin } from '@/components/carte-meteo/ChoixFin';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';
import { HABILLAGES, MISES, tailleSortie, type IdFormat, type IdHabillage } from '@/lib/carte-meteo/affiche-style';
import { DUREE_FIN, avecFin, dessinerFin } from '@/lib/carte-meteo/ecran-fin';
import { exporterCanevas } from '@/lib/carte-meteo/ExportJpg';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import type { PointsNeige } from '@/lib/carte-meteo/sources';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { paletteAdaptee, RAMPE_NEIGE } from '@/lib/carte-meteo/video-neige';
import { appareilPour, dessinerNeige3D, neigeDuLieu, type Contenu, type Scene } from '@/lib/neige-3d/affiche';
import { ALT_MAX, arrondirNeige, calculerChamp, ecrireNeige, lire, neigeAu, pixelMonde, type CadreRelief, type NeigeAuSol } from '@/lib/neige-3d/calcul';
import { GRADIENT } from '@/lib/neige-3d/physique';
import { altitudeEn, chargerPhoto, chargerRelief3D, Montagne3D, type Rendu } from '@/lib/neige-3d/rendu';
import { lieu3D, SECTEURS_3D, secteur3D, vueDeDepart, type IdSecteur3D, type Vue3D } from '@/lib/neige-3d/secteurs';
import { texteNeige3D } from '@/lib/neige-3d/texte';

type Modele = 'arome' | 'arpege';
const MODELES: { id: Modele; nom: string; duree: string }[] = [
  { id: 'arome', nom: 'AROME', duree: '2 jours' },
  { id: 'arpege', nom: 'ARPEGE', duree: '4 jours' },
];
const bouton = (actif: boolean) => `rounded-full border px-3 py-1 text-sm font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-surface hover:border-brand'}`;
const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
/** Vidéo : les heures défilent, puis l'image finale reste ; la montagne tourne doucement tout du long. */
const DUREE = 14;
const DEFILE = 10.5;
const ROTATION = 26;
/** Instants de la rotation où l'on vérifie que les étiquettes ne se touchent pas. */
const VUES = [1, 0.8, 0.6, 0.4, 0.2, 0];

const jourLong = (d: number | string) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
const heure = (d: number | string) => `${Number(new Date(d).toLocaleString('fr-FR', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).replace(/\D/g, ''))}h00`;
const soleilPour = (v: Vue3D): [number, number] => {
  // Soleil d'hiver, d'est à ouest par le sud, plutôt de côté que dans le dos ou de face.
  const cotes = [v.azimut + 80, v.azimut - 80].map((a) => ((a % 360) + 360) % 360);
  const ecart = (a: number) => Math.abs(a - 180);
  const a = ecart(cotes[0]) <= ecart(cotes[1]) ? cotes[0] : cotes[1];
  return [Math.max(115, Math.min(245, a)), 27];
};

/** Limites des départements, en blanc, à la taille du secteur. */
async function traitsDepartements(c: CadreRelief): Promise<HTMLCanvasElement> {
  const g = (await fetch('/geo/departements.geojson').then((r) => r.json())) as { features: { geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] };
  const k = Math.min(3, 2048 / Math.max(c.l, c.h));
  const t = document.createElement('canvas');
  t.width = Math.round(c.l * k);
  t.height = Math.round(c.h * k);
  const ctx = t.getContext('2d')!;
  ctx.strokeStyle = 'rgba(255,214,64,0.9)';
  ctx.lineWidth = Math.max(2, t.width / 600);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const f of g.features) {
    const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
    for (const p of polys)
      for (const a of p) {
        const q = a.map(([lon, lat]) => pixelMonde(lat, lon, c.z)).map((x) => [(x.x - c.x) * k, (x.y - c.y) * k]);
        if (!q.some(([x, y]) => x > -50 && y > -50 && x < t.width + 50 && y < t.height + 50)) continue;
        q.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      }
  }
  ctx.stroke();
  return t;
}

/** Neige en 3D sur les montagnes des Pyrénées, du Pays basque à la Méditerranée. */
export default function Neige3D() {
  const [idSecteur, setIdSecteur] = useState<IdSecteur3D>('cerdagne-capcir');
  const [contenu, setContenu] = useState<Contenu>('sol');
  const [modele, setModele] = useState<Modele>('arpege');
  const [rendu, setRendu] = useState<Rendu>('realiste');
  const [habillage, setHabillage] = useState<IdHabillage>('marine');
  const [format, setFormat] = useState<IdFormat>('4x5');
  const [logoId, setLogoId] = useLogoCommun();
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [titreLibre, setTitreLibre] = useState<string | null>(null);
  const [montagne, setMontagne] = useState<{ id: IdSecteur3D; m: Montagne3D } | null>(null);
  const [erreur3D, setErreur3D] = useState('');
  /** Par zone des prévisions et par modèle (« pyrenees-est/arpege »). */
  const [previsions, setPrevisions] = useState<Partial<Record<string, PointsNeige | string>>>({});
  const [sol, setSol] = useState<NeigeAuSol | string | null>(null);
  const [vue, setVue] = useState<Vue3D>(secteur3D('cerdagne-capcir').vue);
  const [rang, setRang] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [etat, setEtat] = useState('');
  const [erreurExport, setErreurExport] = useState('');
  const [point, setPoint] = useState<{ u: number; v: number } | null>(null);
  const [copie, setCopie] = useState('');
  const toile = useRef<HTMLCanvasElement>(null);
  const musique = useMusique();
  const secteur = secteur3D(idSecteur);
  const mise = MISES.find((m) => m.id === format)!;

  // Relief, photo et limites du secteur.
  useEffect(() => {
    let actif = true;
    let m: Montagne3D | null = null;
    setErreur3D('');
    (async () => {
      const s = secteur3D(idSecteur);
      const cadres = (await fetch('/geo/neige-3d/index.json').then((r) => r.json())) as Record<string, CadreRelief>;
      const c = cadres[s.id];
      const [relief, photo, traits] = await Promise.all([
        chargerRelief3D(s.id, c, s.relief),
        chargerPhoto(s.id),
        traitsDepartements(c),
        ...["900 42px 'Montserrat Meteo'", ...[500, 600, 700, 800, 900].map((g) => `${g} 18px 'Inter Meteo'`)].map((p) => document.fonts.load(p).catch(() => [])),
      ] as const);
      if (!actif) return;
      m = new Montagne3D(relief, photo, traits, soleilPour(s.vue), s.relief);
      setMontagne({ id: s.id, m });
    })().catch((e: Error) => {
      console.error('Neige en 3D', e);
      if (actif) setErreur3D(e.message);
    });
    return () => {
      actif = false;
      m?.fermer();
    };
  }, [idSecteur]);

  useEffect(() => {
    let actif = true;
    fetch('/api/carte-meteo/neige-au-sol/')
      .then(async (r) => {
        const j = (await r.json()) as NeigeAuSol & { erreur?: string };
        if (!r.ok) throw new Error(j.erreur);
        if (actif) setSol(j);
      })
      .catch((e: Error) => actif && setSol(e.message || 'Neige au sol momentanément indisponible.'));
    return () => {
      actif = false;
    };
  }, []);

  // PO, Aude et Ariège : les points de ces trois départements ; plus à l'ouest, ceux de toute la chaîne.
  const massif = secteur.massif ?? 'pyrenees-est';
  const cle = `${massif}/${modele}`;
  const dejaLu = !!previsions[cle];
  useEffect(() => {
    if (dejaLu) return;
    let actif = true;
    fetch(`/api/carte-meteo/neige-massif/?massif=${massif}&modele=${modele}`)
      .then(async (r) => {
        const j = (await r.json()) as PointsNeige & { erreur?: string };
        if (!r.ok) throw new Error(j.erreur);
        if (actif) setPrevisions((p) => ({ ...p, [cle]: j }));
      })
      .catch((e: Error) => actif && setPrevisions((p) => ({ ...p, [cle]: e.message || 'Prévisions momentanément indisponibles.' })));
    return () => {
      actif = false;
    };
  }, [massif, modele, cle, dejaLu]);

  useEffect(() => {
    const l = LOGOS_PRESETS.find((x) => x.id === logoId);
    if (!l?.fichier) {
      setLogo(null);
      return;
    }
    const im = new Image();
    im.onload = () => setLogo(im);
    im.src = l.fichier;
    return () => {
      im.onload = null;
    };
  }, [logoId]);

  const points = previsions[cle];
  const auSol = contenu === 'sol';
  const pret = montagne?.id === idSecteur ? montagne.m : null;
  const calcul = useMemo(() => {
    if (!pret || !points || typeof points === 'string' || (auSol && (!sol || typeof sol === 'string'))) return null;
    return calculerChamp(points, pret.relief.cadre, auSol ? (sol as NeigeAuSol) : null, Date.now());
  }, [pret, points, sol, auSol]);
  useEffect(() => {
    // Neige fraîche : la carte utile est celle de la fin ; neige au sol : celle d'aujourd'hui.
    setRang(calcul && !auSol ? calcul.t.length - 1 : 0);
    setPoint(null);
  }, [calcul, auSol]);

  const maximum = useMemo(() => {
    if (!calcul || !pret) return 5;
    let m = 0;
    for (const g of [calcul.neige[0], calcul.neige[calcul.neige.length - 1]])
      for (let j = 1; j < 60; j++) for (let i = 1; i < 60; i++) m = Math.max(m, lire(g, i / 60, j / 60, Math.max(0, altitudeEn(pret.relief, i / 60, j / 60))));
    return m;
  }, [calcul, pret]);
  const palette = useMemo(() => paletteAdaptee(RAMPE_NEIGE, maximum), [maximum]);

  const lignes = useMemo(() => {
    if (!calcul || !pret) return [];
    const [a, b] = [calcul.neige[0], calcul.neige[calcul.neige.length - 1]];
    return secteur.lieux.map((nom) => {
      const l = lieu3D(nom);
      return { l, debut: neigeDuLieu(a, pret.relief.cadre, l), fin: neigeDuLieu(b, pret.relief.cadre, l) };
    });
  }, [calcul, pret, secteur]);

  const fin = calcul?.t[calcul.t.length - 1] ?? 0;
  const titreAuto = auSol ? `NEIGE AU SOL\n[${secteur.ou}]` : `NEIGE FRAÎCHE ATTENDUE\n[${secteur.ou}]`;
  const titre = titreLibre ?? titreAuto;
  const nomModele = MODELES.find((m) => m.id === modele)!.nom;
  const sousTitre = useMemo(() => {
    if (!calcul) return '';
    const jusqu = `d’ici ${jourLong(fin)}`;
    if (!auSol) return maximum < 0.5 ? `Pas de neige prévue ${jusqu}` : `Jusqu’à ${Math.max(1, arrondirNeige(maximum))} cm sur les sommets ${jusqu}`;
    let plus = 0;
    for (const { debut, fin: f } of lignes) plus = Math.max(plus, (f.haut ?? f.bas) - (debut.haut ?? debut.bas));
    return plus < 1 ? `Pas de neige nouvelle attendue ${jusqu}` : `Jusqu’à ${arrondirNeige(plus)} cm de plus ${jusqu}`;
  }, [calcul, auSol, fin, lignes, maximum]);
  const source = `${auSol && sol && typeof sol !== 'string' ? `Estimation : analyse Météo-France (SIM) du ${jourLong(`${sol.jour}T12:00:00Z`)}${sol.stations.length ? ',' : ''} ${sol.stations.length ? `${sol.stations.length} stations de mesure et ` : 'et '}prévision ${nomModele}` : `Prévision Météo-France ${nomModele}, 1 mm d’eau = 1 cm de neige`}. Photo © IGN. Relief accentué. alertes-meteo.com`;

  // Texte animé de fin (vidéo et GIF) et texte à publier, comme sur les affiches du Studio.
  // Sujet suivant proposé : l'autre neige du même secteur.
  const final = useEcranFin(titre, logoId, `${auSol ? 'La neige fraîche attendue' : 'La neige au sol'} ${secteur.ou}`);
  const ecranFin = final.fin;
  const texte = useMemo(() => (calcul && lignes.length ? texteNeige3D({ auSol, ou: secteur.ou, sousTitre, jourFin: jourLong(fin), lignes, source }) : ''), [calcul, lignes, auSol, secteur, sousTitre, fin, source]);

  const scene = useMemo<Scene | null>(
    () => (calcul && pret ? { secteur, montagne: pret, champ: calcul, contenu, rendu, palette, habillage, mise, titre, sousTitre, source, logo } : null),
    [calcul, pret, secteur, contenu, rendu, palette, habillage, mise, titre, sousTitre, source, logo],
  );
  const tampon = useRef<Float32Array | undefined>(undefined);
  const dessiner = useCallback((ctx: CanvasRenderingContext2D, s: Scene, v: Vue3D, r: number, t: number, ratio: number, vues?: Vue3D[]) => {
    tampon.current = neigeAu(s.champ, r, tampon.current);
    dessinerNeige3D(ctx, s, v, r, t, tampon.current, ratio, vues);
  }, []);
  /** Une image de la vidéo : heure et angle à l'instant t. */
  const image = useCallback(
    (ctx: CanvasRenderingContext2D, s: Scene, base: Vue3D, t: number, ratio: number) => {
      const f = Math.min(1, t / DUREE);
      // La rotation s'arrête sur la vue choisie.
      const a = (f: number) => ({ ...base, azimut: base.azimut - ROTATION * (1 - f) });
      dessiner(ctx, s, a(f * f * (3 - 2 * f)), Math.min(1, t / DEFILE) * (s.champ.t.length - 1), t, ratio, VUES.map(a));
    },
    [dessiner],
  );

  const occupe = etat !== '';
  // Aperçu : une image à chaque changement, ou l'animation pendant la lecture.
  useEffect(() => {
    const ctx = toile.current?.getContext('2d');
    if (!ctx || !scene || occupe) return;
    let id = 0;
    const ratio = ctx.canvas.width / scene.mise.L;
    if (!lecture) {
      id = requestAnimationFrame(() => dessiner(ctx, scene, vue, Math.min(rang, scene.champ.t.length - 1), 3, ratio));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    const boucle = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= DUREE + (ecranFin ? DUREE_FIN : 0)) {
        setLecture(false);
        setRang(scene.champ.t.length - 1);
        return;
      }
      // Une fois le panneau de fin monté, la montagne n'a plus à être dessinée.
      if (t < DUREE + 0.6) image(ctx, scene, vue, Math.min(t, DUREE - 0.02), ratio);
      if (ecranFin && t >= DUREE) dessinerFin(ctx, scene.mise.L, scene.mise.H, ratio, ecranFin, t - DUREE);
      id = requestAnimationFrame(boucle);
    };
    id = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(id);
  }, [scene, vue, rang, lecture, occupe, dessiner, image, ecranFin]);

  const tourner = (azimut: number, hauteur = 0, distance = 1) =>
    setVue((v) => ({ azimut: (v.azimut + azimut + 360) % 360, hauteur: Math.max(12, Math.min(75, v.hauteur + hauteur)), distance: Math.max(0.45, Math.min(1.5, v.distance * distance)) }));

  const glisse = useRef<{ x: number; y: number; bouge: boolean } | null>(null);
  const viser = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!scene) return;
    const b = e.currentTarget.getBoundingClientRect();
    setPoint(appareilPour(scene, vue).viser(((e.clientX - b.left) / b.width) * mise.L, ((e.clientY - b.top) / b.height) * mise.H));
  };
  const detail = useMemo(() => {
    if (!point || !calcul || !pret) return null;
    const alt = altitudeEn(pret.relief, point.u, point.v);
    if (alt < 0) return 'Mer.';
    const r = Math.min(calcul.t.length - 1, Math.round(rang));
    const cm = arrondirNeige(lire(calcul.neige[r], point.u, point.v, Math.min(ALT_MAX, alt)));
    const temp = Math.round(lire(calcul.t0[r], point.u, point.v, null) - GRADIENT * alt);
    return `Altitude ${Math.round(alt / 10) * 10} m · ${cm} cm de neige · ${String(temp).replace('-', '−')}°C`;
  }, [point, calcul, pret, rang]);

  const nomFichier = `neige-3d-${idSecteur}-${contenu === 'sol' ? 'au-sol' : 'fraiche'}-${modele}-${format}`;
  const exporter = async (type: 'jpg' | SortieVideo) => {
    if (!scene) return;
    setLecture(false);
    setErreurExport('');
    setEtat(type === 'jpg' ? 'Création de l’image…' : 'Préparation…');
    try {
      const t = tailleSortie(mise, 0);
      if (type === 'jpg') {
        const c = document.createElement('canvas');
        c.width = t.largeur;
        c.height = t.hauteur;
        dessiner(c.getContext('2d')!, scene, vue, Math.min(rang, scene.champ.t.length - 1), 3, t.ratio);
        await exporterCanevas(c, nomFichier, 'jpg');
      } else {
        const son = type === 'mp4' ? await musique.prete() : null;
        if (ecranFin) await policesFin();
        const anime = avecFin(DUREE, (ctx, s) => image(ctx, scene, vue, s, t.ratio), ecranFin, mise.L, mise.H, t.ratio);
        const blob = await encoderAnime(type, anime.duree, t.largeur, t.hauteur, anime.dessiner, { musique: son, debit: 12_000_000, progres: (p) => setEtat(avancementVideo(type, p)) });
        telechargerBlob(blob, `${nomFichier}.${type}`);
      }
    } catch (e) {
      console.error('Export de la neige en 3D', e);
      setErreurExport(e instanceof Error ? e.message : 'L’export a échoué.');
    } finally {
      setEtat('');
    }
  };

  const message = erreur3D || (typeof points === 'string' ? points : '') || (auSol && typeof sol === 'string' ? `${sol} Choisissez « Neige fraîche ».` : '');

  return (
    <div className="mt-6 grid min-w-0 gap-4">
      <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <label className="text-sm font-medium">
          <span className="mb-1 block">Secteur</span>
          <select
            className={champ}
            value={idSecteur}
            onChange={(e) => {
              const id = e.target.value as IdSecteur3D;
              setLecture(false);
              setIdSecteur(id);
              setVue(vueDeDepart(secteur3D(id), format));
              setTitreLibre(null);
            }}
          >
            {[...new Set(SECTEURS_3D.map((s) => s.groupe))].map((g) => (
              <optgroup key={g} label={g}>
                {SECTEURS_3D.filter((s) => s.groupe === g).map((s) => (
                  <option key={s.id} value={s.id}>{s.nom}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div role="group" aria-label="Neige affichée" className="flex flex-wrap gap-1.5">
          {([['sol', 'Neige au sol'], ['fraiche', 'Neige fraîche prévue']] as const).map(([id, nom]) => (
            <button key={id} type="button" className={bouton(contenu === id)} aria-pressed={contenu === id} onClick={() => { setLecture(false); setContenu(id); setTitreLibre(null); }}>{nom}</button>
          ))}
        </div>
        <div role="group" aria-label="Prévision" className="flex flex-wrap gap-1.5">
          {MODELES.map((m) => (
            <button key={m.id} type="button" className={bouton(modele === m.id)} aria-pressed={modele === m.id} onClick={() => { setLecture(false); setModele(m.id); }}>{m.nom} ({m.duree})</button>
          ))}
        </div>
        <div role="group" aria-label="Rendu" className="flex flex-wrap gap-1.5">
          {([['realiste', 'Neige réaliste'], ['epaisseur', 'Épaisseur en couleurs']] as const).map(([id, nom]) => (
            <button key={id} type="button" className={bouton(rendu === id)} aria-pressed={rendu === id} onClick={() => setRendu(id)}>{nom}</button>
          ))}
        </div>
        <div role="group" aria-label="Format" className="flex flex-wrap gap-1.5">
          {MISES.filter((m) => m.id !== 'print').map((m) => (
            <button key={m.id} type="button" title={m.reseau} className={bouton(format === m.id)} aria-pressed={format === m.id} onClick={() => { setFormat(m.id); setVue((v) => (v === vueDeDepart(secteur, format) ? vueDeDepart(secteur, m.id) : v)); }}>{m.libelle}</button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Couleurs</span>
          <select className={champ} value={habillage} onChange={(e) => setHabillage(e.target.value as IdHabillage)}>
            {Object.values(HABILLAGES).map((h) => <option key={h.id} value={h.id}>{h.libelle}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Logo</span>
          <select className={champ} value={logoId} onChange={(e) => setLogoId(e.target.value)}>
            {LOGOS_PRESETS.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
          </select>
        </label>
        <label className="w-full text-sm font-medium">
          <span className="mb-1 block">Titre <span className="font-normal text-muted">(crochets : passage en couleur ; Entrée : ligne suivante)</span></span>
          <textarea rows={2} className={`${champ} w-full`} value={titre} onChange={(e) => setTitreLibre(e.target.value)} />
        </label>
      </div>

      {message ? (
        <p role="alert" className="rounded-lg border border-border bg-surface p-4 text-danger">{message}</p>
      ) : (
        <>
          <div className="relative mx-auto w-full" style={{ maxWidth: `min(100%, calc(86vh * ${mise.L / mise.H}))` }}>
            <canvas
              ref={toile}
              width={mise.L * 1.35}
              height={mise.H * 1.35}
              tabIndex={0}
              role="img"
              aria-label={`${titre.replace(/[[\]]/g, '').replace('\n', ' ')}. ${sousTitre}. Flèches du clavier pour tourner.`}
              className="block h-auto w-full cursor-grab touch-pan-y rounded-xl active:cursor-grabbing"
              onPointerDown={(e) => {
                glisse.current = { x: e.clientX, y: e.clientY, bouge: false };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const g = glisse.current;
                if (!g) return;
                const [dx, dy] = [e.clientX - g.x, e.clientY - g.y];
                if (!g.bouge && Math.hypot(dx, dy) < 5) return;
                setLecture(false);
                tourner(dx * 0.35, dy * 0.2);
                glisse.current = { x: e.clientX, y: e.clientY, bouge: true };
              }}
              onPointerUp={(e) => {
                if (glisse.current && !glisse.current.bouge && !lecture) viser(e);
                glisse.current = null;
              }}
              onPointerCancel={() => (glisse.current = null)}
              onKeyDown={(e) => {
                const g = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
                if (!g) return;
                e.preventDefault();
                tourner(g[0], g[1]);
              }}
            />
            {!scene && <p role="status" className="absolute inset-0 grid place-items-center rounded-xl bg-[#0b152e] p-6 text-center font-semibold text-white">Préparation de la montagne et de la neige…</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={bouton(lecture)} disabled={!scene || occupe} onClick={() => setLecture((l) => !l)}>{lecture ? '⏸ Pause' : '▶ Lecture'}</button>
            {([['⟲', 'Tourner à gauche', -15, 0, 1], ['⟳', 'Tourner à droite', 15, 0, 1], ['▲', 'Vue plus haute', 0, 7, 1], ['▼', 'Vue plus basse', 0, -7, 1], ['+', 'Rapprocher', 0, 0, 0.85], ['−', 'Éloigner', 0, 0, 1.18]] as const).map(([signe, nom, a, h, d]) => (
              <button key={nom} type="button" title={nom} aria-label={nom} className="h-9 w-9 rounded-lg border border-border bg-surface font-bold hover:border-brand" onClick={() => tourner(a, h, d)}>{signe}</button>
            ))}
            <button type="button" className={bouton(false)} onClick={() => setVue(vueDeDepart(secteur, format))}>Vue de départ</button>
            {calcul && (
              <label className="flex min-w-60 flex-1 items-center gap-2 text-sm font-medium">
                <input type="range" className="min-w-0 flex-1 accent-brand" min={0} max={calcul.t.length - 1} step={1} value={Math.round(rang)} aria-label="Heure" onChange={(e) => { setLecture(false); setRang(Number(e.target.value)); }} />
                <span className="w-44 tabular-nums">{jourLong(calcul.t[Math.min(calcul.t.length - 1, Math.round(rang))])}, {heure(calcul.t[Math.min(calcul.t.length - 1, Math.round(rang))])}</span>
              </label>
            )}
          </div>
          <p role="status" className="text-sm text-muted">{detail ?? 'Faites glisser la montagne pour la tourner. Un clic donne l’altitude, la neige et la température à cet endroit.'}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!scene || occupe} onClick={() => exporter('jpg')} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">Exporter en JPG</button>
            <button type="button" disabled={!scene || occupe} onClick={() => exporter('mp4')} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">🎬 Vidéo MP4</button>
            <BoutonGif onClick={() => exporter('gif')} disabled={!scene || occupe} />
            {etat && <span role="status" className="text-sm font-medium">{etat}</span>}
            {erreurExport && <span role="alert" className="text-sm text-danger">{erreurExport}</span>}
          </div>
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
        </>
      )}

      {lignes.length > 0 && !message && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-sm">
            <caption className="mb-2 text-left text-xl font-bold">{auSol ? 'Neige au sol, lieu par lieu' : 'Neige fraîche, lieu par lieu'}</caption>
            <thead>
              <tr className="border-b border-border text-left">
                <th className="py-2 pr-3">Lieu</th>
                <th className="py-2 pr-3">Altitude</th>
                {auSol && <th className="py-2 pr-3">Aujourd’hui</th>}
                <th className="py-2">{jourLong(fin)}</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map(({ l, debut, fin: f }) => (
                <tr key={l.nom} className="border-b border-border">
                  <td className="py-1.5 pr-3 font-semibold">{l.genre === 'ski' ? '⛷️ ' : ''}{l.nom}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{l.alt}{l.haut ? ` à ${l.haut}` : ''} m</td>
                  {auSol && <td className="py-1.5 pr-3 tabular-nums">{ecrireNeige(debut)}</td>}
                  <td className="py-1.5 tabular-nums">{ecrireNeige(f)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {auSol && sol && typeof sol !== 'string' && sol.stations.length > 0 && (
        <p className="text-sm text-muted">
          <strong>Mesures des stations :</strong> {sol.stations.map((s) => `${s.nom} (${Math.round(s.alt)} m) ${s.cm} cm`).join(' · ')}
        </p>
      )}
    </div>
  );
}
