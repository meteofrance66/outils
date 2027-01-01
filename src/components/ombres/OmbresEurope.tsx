'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLogoCommun } from '@/components/studio/modeles-client';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';
import { MISES, tailleSortie, type IdFormat } from '@/lib/carte-meteo/affiche-style';
import { exporterCanevas } from '@/lib/carte-meteo/ExportJpg';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { dessinerOmbres, preparerPlan, type GeoEurope } from '@/lib/ombres/carte';
import { ecrireHeure, ecrireOmbre, hauteurSoleil, instantParis, journeeSoleil, ombre, saisons, soleilA } from '@/lib/ombres/soleil';
import { ZONES_OMBRE, zoneOmbre, type IdZoneOmbre } from '@/lib/ombres/villes';

const bouton = (actif: boolean) => `rounded-full border px-3 py-1 text-sm font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-surface hover:border-brand'}`;
const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
/** Durée de la vidéo (s) : la journée défile, et la dernière carte s'arrête un instant. */
const DUREE = 14.5;
const DEFILE = 14;
const RATIO_APERCU = 1.35;

/** Longueur des ombres au fil de la journée, ville par ville. `aujourdhui` : jour de Paris (AAAA-MM-JJ). */
export default function OmbresEurope({ aujourdhui }: { aujourdhui: string }) {
  const [idZone, setIdZone] = useState<IdZoneOmbre>('europe');
  const [jour, setJour] = useState(aujourdhui);
  const [taille, setTaille] = useState(1.8);
  const [nombre, setNombre] = useState(20);
  const [format, setFormat] = useState<IdFormat>('4x5');
  const [minutes, setMinutes] = useState(12 * 60);
  const [titreLibre, setTitreLibre] = useState<string | null>(null);
  const [logoId, setLogoId] = useLogoCommun();
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [geo, setGeo] = useState<GeoEurope | null>(null);
  const [erreur, setErreur] = useState('');
  const [lecture, setLecture] = useState(false);
  const [etat, setEtat] = useState('');
  const [erreurExport, setErreurExport] = useState('');
  const toile = useRef<HTMLCanvasElement>(null);
  const musique = useMusique();
  const zone = zoneOmbre(idZone);
  const mise = MISES.find((m) => m.id === format)!;

  useEffect(() => {
    let actif = true;
    Promise.all([
      fetch('/geo/europe.json').then((r) => (r.ok ? (r.json() as Promise<GeoEurope>) : Promise.reject(new Error('Fond de carte indisponible.')))),
      ...["900 40px 'Montserrat Meteo'", ...[500, 600, 700, 800, 900].map((g) => `${g} 18px 'Inter Meteo'`)].map((p) => document.fonts.load(p).catch(() => [])),
    ])
      .then(([g]) => actif && setGeo(g as GeoEurope))
      .catch((e: Error) => actif && setErreur(e.message));
    return () => {
      actif = false;
    };
  }, []);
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

  const dates = useMemo(() => {
    const annee = Number(aujourdhui.slice(0, 4));
    return [...saisons(annee), ...saisons(annee + 1)].filter((s) => s.jour >= aujourdhui).slice(0, 4);
  }, [aujourdhui]);
  const plan = useMemo(() => (geo ? preparerPlan(geo, zone, mise, nombre, RATIO_APERCU) : null), [geo, zone, mise, nombre]);
  const journees = useMemo(() => (plan?.villes ?? []).map(({ v }) => ({ v, j: journeeSoleil(jour, v.lat, v.lon) })), [plan, jour]);
  // La vidéo va du premier lever au dernier coucher des villes affichées, avec un peu de nuit de chaque côté.
  const [debut, fin] = useMemo(() => {
    const leves = journees.filter((x) => x.j.lever != null);
    if (!leves.length) return [0, 1439];
    return [Math.max(0, Math.min(...leves.map((x) => x.j.lever!)) - 40), Math.min(1439, Math.max(...leves.map((x) => x.j.coucher!)) + 40)];
  }, [journees]);

  const tailleEcrite = `${taille.toFixed(2).replace('.', ',')} m`;
  const titreAuto = `LONGUEUR DES OMBRES\n[${zone.ou}]`;
  const titre = titreLibre ?? titreAuto;
  const textes = useMemo(() => ({ titre, sousTitre: `Ombre au sol d’une personne de ${tailleEcrite}`, source: 'Calcul astronomique, terrain plat. alertes-meteo.com', logo }), [titre, tailleEcrite, logo]);
  const minutesA = useCallback((t: number) => debut + (fin - debut) * Math.min(1, t / DEFILE), [debut, fin]);
  const occupe = etat !== '';

  useEffect(() => {
    const ctx = toile.current?.getContext('2d');
    if (!ctx || !plan || occupe) return;
    let id = 0;
    if (!lecture) {
      id = requestAnimationFrame(() => dessinerOmbres(ctx, plan, instantParis(jour, minutes), taille, textes, RATIO_APERCU));
      return () => cancelAnimationFrame(id);
    }
    const t0 = performance.now();
    const boucle = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= DEFILE) {
        setLecture(false);
        setMinutes(Math.round(fin));
        return;
      }
      dessinerOmbres(ctx, plan, instantParis(jour, minutesA(t)), taille, textes, RATIO_APERCU);
      id = requestAnimationFrame(boucle);
    };
    id = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(id);
  }, [plan, jour, minutes, taille, textes, lecture, occupe, fin, minutesA]);

  const nomFichier = `ombres-${idZone}-${jour}-${format}`;
  const exporter = async (type: 'jpg' | SortieVideo) => {
    if (!geo) return;
    setLecture(false);
    setErreurExport('');
    setEtat(type === 'jpg' ? 'Création de l’image…' : 'Préparation…');
    try {
      const t = tailleSortie(mise, 0);
      const grand = preparerPlan(geo, zone, mise, nombre, t.ratio);
      if (type === 'jpg') {
        const c = document.createElement('canvas');
        c.width = t.largeur;
        c.height = t.hauteur;
        dessinerOmbres(c.getContext('2d')!, grand, instantParis(jour, minutes), taille, textes, t.ratio);
        await exporterCanevas(c, nomFichier, 'jpg');
      } else {
        const son = type === 'mp4' ? await musique.prete() : null;
        const blob = await encoderAnime(type, DUREE, t.largeur, t.hauteur, (ctx, s) => dessinerOmbres(ctx, grand, instantParis(jour, minutesA(s)), taille, textes, t.ratio), { musique: son, progres: (p) => setEtat(avancementVideo(type, p)) });
        telechargerBlob(blob, `${nomFichier}.${type}`);
      }
    } catch (e) {
      console.error('Export des ombres', e);
      setErreurExport(e instanceof Error ? e.message : 'L’export a échoué.');
    } finally {
      setEtat('');
    }
  };

  if (erreur) return <p role="alert" className="mt-6 text-danger">{erreur}</p>;
  return (
    <div className="mt-6 grid min-w-0 gap-4">
      <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <div role="group" aria-label="Zone" className="flex flex-wrap gap-1.5">
          {ZONES_OMBRE.map((z) => (
            <button key={z.id} type="button" className={bouton(idZone === z.id)} aria-pressed={idZone === z.id} onClick={() => { setIdZone(z.id); setTitreLibre(null); setLecture(false); }}>{z.nom}</button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Jour</span>
          <input type="date" className={champ} value={jour} min="1950-01-01" max="2099-12-31" onChange={(e) => /^(19[5-9]|20)\d/.test(e.target.value) && setJour(e.target.value)} />
        </label>
        <div role="group" aria-label="Jours remarquables" className="flex flex-wrap gap-1.5">
          <button type="button" className={bouton(jour === aujourdhui)} aria-pressed={jour === aujourdhui} onClick={() => setJour(aujourdhui)}>Aujourd’hui</button>
          {dates.map((d) => (
            <button key={d.jour} type="button" className={bouton(jour === d.jour)} aria-pressed={jour === d.jour} onClick={() => setJour(d.jour)}>
              {d.nom} ({new Date(`${d.jour}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ')})
            </button>
          ))}
        </div>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Taille de la personne</span>
          <select className={champ} value={taille} onChange={(e) => setTaille(Number(e.target.value))}>
            {[1.2, 1.5, 1.6, 1.7, 1.75, 1.8, 1.9, 2].map((t) => <option key={t} value={t}>{t.toFixed(2).replace('.', ',')} m</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Villes</span>
          <select className={champ} value={nombre} onChange={(e) => setNombre(Number(e.target.value))}>
            {[10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} villes au plus</option>)}
          </select>
        </label>
        <div role="group" aria-label="Format" className="flex flex-wrap gap-1.5">
          {MISES.filter((m) => m.id !== 'print').map((m) => (
            <button key={m.id} type="button" title={m.reseau} className={bouton(format === m.id)} aria-pressed={format === m.id} onClick={() => setFormat(m.id)}>{m.libelle}</button>
          ))}
        </div>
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

      <canvas
        ref={toile}
        width={mise.L * RATIO_APERCU}
        height={mise.H * RATIO_APERCU}
        role="img"
        aria-label={`${titre.replace(/[[\]]/g, '').replace('\n', ' ')}, à ${ecrireHeure(minutes)}. Le tableau ci-dessous donne les longueurs.`}
        className="mx-auto block h-auto w-full rounded-xl bg-[#0b152e]"
        style={{ maxWidth: `min(100%, calc(86vh * ${mise.L / mise.H}))` }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={bouton(lecture)} disabled={!plan || occupe} onClick={() => setLecture((l) => !l)}>{lecture ? '⏸ Arrêter' : '▶ Lecture'}</button>
        <label className="flex min-w-60 flex-1 items-center gap-2 text-sm font-medium">
          <input type="range" className="min-w-0 flex-1 accent-brand" min={0} max={1435} step={5} value={minutes} aria-label="Heure de Paris" onChange={(e) => { setLecture(false); setMinutes(Number(e.target.value)); }} />
          <span className="w-20 tabular-nums">{ecrireHeure(minutes)}</span>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!plan || occupe} onClick={() => exporter('jpg')} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">Exporter en JPG</button>
        <button type="button" disabled={!plan || occupe} onClick={() => exporter('mp4')} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">🎬 Vidéo MP4</button>
        <BoutonGif onClick={() => exporter('gif')} disabled={!plan || occupe} />
        {etat && <span role="status" className="text-sm font-medium">{etat}</span>}
        {erreurExport && <span role="alert" className="text-sm text-danger">{erreurExport}</span>}
      </div>
      <ChoixMusique etat={musique} />

      {journees.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="mb-2 text-left text-xl font-bold">Ville par ville, à l’heure de Paris</caption>
            <thead>
              <tr className="border-b border-border text-left">
                <th className="py-2 pr-3">Ville</th>
                <th className="py-2 pr-3">Lever</th>
                <th className="py-2 pr-3">Ombre la plus courte</th>
                <th className="py-2 pr-3">Coucher</th>
                <th className="py-2">Ombre à {ecrireHeure(minutes)}</th>
              </tr>
            </thead>
            <tbody>
              {journees.map(({ v, j }) => {
                const a = (m: number) => ecrireOmbre(ombre(hauteurSoleil(soleilA(instantParis(jour, m)), v.lat, v.lon).hauteur, taille));
                const polaire = j.polaire === 'nuit' ? 'nuit polaire' : 'jour polaire';
                return (
                  <tr key={v.nom} className="border-b border-border">
                    <td className="py-1.5 pr-3 font-semibold">{v.nom}</td>
                    <td className="py-1.5 pr-3 tabular-nums">{j.lever == null ? polaire : ecrireHeure(j.lever)}</td>
                    <td className="py-1.5 pr-3 tabular-nums">{j.polaire === 'nuit' ? '–' : `${a(j.midi)} à ${ecrireHeure(j.midi)}`}</td>
                    <td className="py-1.5 pr-3 tabular-nums">{j.coucher == null ? polaire : ecrireHeure(j.coucher)}</td>
                    <td className="py-1.5 tabular-nums">{a(minutes)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
