'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import BoutonGif from './BoutonGif';
import ChoixMusique, { useMusique } from './ChoixMusique';
import { HABILLAGES, MISES, tailleSortie, type IdFormat, type IdHabillage } from '@/lib/carte-meteo/affiche-style';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { exporterCanevas } from '@/lib/carte-meteo/ExportJpg';
import { casesClimat, sourceFiche, sousTitreFiche, stationDeZone, stationVille, texteFiche, titreFiche, trierStations, villeDe, VILLES_CLIMAT, type FicheClimat, type StationClimat } from '@/lib/carte-meteo/fiche-climat';
import { dessinerFiche, DUREE_FICHE, POLICES_FICHE } from '@/lib/carte-meteo/fiche-climat-dessin';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';

const bouton = (actif: boolean) => `rounded-full border px-3 py-1 text-sm font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-surface hover:border-[#e00020]'}`;
const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
const boutonRouge = 'rounded-lg bg-[#e00020] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60';
const RATIO_APERCU = 1.35;
const LARGEUR_CM = 15;

async function lire<T>(adresse: string): Promise<T> {
  const r = await fetch(adresse);
  const j = (await r.json().catch(() => null)) as (T & { erreur?: string }) | null;
  if (!r.ok || !j) throw new Error(j?.erreur ?? 'Fiches climat momentanément indisponibles.');
  return j;
}
/** Le catalogue des stations ne se charge qu'une fois par page (miniature, puis fiche ouverte). */
let catalogue: Promise<StationClimat[]> | null = null;
const lireCatalogue = () =>
  (catalogue ??= lire<{ stations: StationClimat[] }>('/api/fiche-climat/').then((j) => j.stations).catch((e) => {
    catalogue = null;
    throw e;
  }));

interface Props {
  logoId: string;
  /** Départements de la zone choisie au-dessus (Studio Presse) ; nul : la France, avec Perpignan d'abord. */
  departements?: ReadonlySet<string> | null;
  /** Miniature du Studio Presse : l'affiche seule. */
  miniature?: boolean;
}

/** Fiche climat d'une ville : normales 1991-2020, jours de gel, de chaleur et de pluie, records, en une affiche (JPG, MP4, GIF). */
export default function FicheClimatVille({ logoId, departements = null, miniature }: Props) {
  const [stations, setStations] = useState<StationClimat[]>([]);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [fiche, setFiche] = useState<FicheClimat | null>(null);
  const [recherche, setRecherche] = useState('');
  const [format, setFormat] = useState<IdFormat>('4x5');
  const [habillage, setHabillage] = useState<IdHabillage>('journal');
  const [titreLibre, setTitreLibre] = useState<string | null>(null);
  const [sousLibre, setSousLibre] = useState<string | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [polices, setPolices] = useState(false);
  const [erreur, setErreur] = useState('');
  const [lecture, setLecture] = useState(false);
  const [etat, setEtat] = useState('');
  const [erreurExport, setErreurExport] = useState('');
  const [copie, setCopie] = useState('');
  const toile = useRef<HTMLCanvasElement>(null);
  const musique = useMusique();
  const mise = MISES.find((m) => m.id === format)!;
  const hab = HABILLAGES[habillage];
  const zone = departements ? [...departements].sort().join(' ') : '';

  useEffect(() => {
    let actif = true;
    lireCatalogue().then((l) => actif && setStations(l), (e: Error) => actif && setErreur(e.message));
    Promise.all(POLICES_FICHE.map((p) => document.fonts.load(p).catch(() => []))).then(() => actif && setPolices(true));
    return () => {
      actif = false;
    };
  }, []);
  // Autre zone choisie au-dessus : sa ville principale.
  useEffect(() => setChoisie(null), [zone]);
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

  const station = useMemo(
    () => stations.find((s) => s[0] === choisie) ?? (stations.length ? stationDeZone(stations, zone ? new Set(zone.split(' ')) : null) : undefined),
    [stations, choisie, zone],
  );
  const id = station?.[0];
  useEffect(() => {
    if (!id) return;
    let actif = true;
    setErreur('');
    setTitreLibre(null);
    setSousLibre(null);
    setLecture(false);
    lire<{ fiche: FicheClimat }>(`/api/fiche-climat/?station=${id}`).then((j) => actif && setFiche(j.fiche), (e: Error) => {
      if (!actif) return;
      setFiche(null);
      setErreur(e.message);
    });
    return () => {
      actif = false;
    };
  }, [id]);

  const departementsPrets = useMemo(() => [...new Set(stations.map((s) => s[2]))].sort(), [stations]);
  const duDepartement = useMemo(() => trierStations(stations.filter((s) => s[2] === station?.[2])), [stations, station]);
  const noms = useMemo(() => stations.map((s) => [s[0], `${s[1]} (${s[2]})`] as const), [stations]);
  const titre = titreLibre ?? (fiche ? titreFiche(fiche) : '');
  const sous = sousLibre ?? (fiche ? sousTitreFiche(fiche) : '');
  const textes = useMemo(() => ({ titre, sous, source: fiche ? sourceFiche(fiche) : '', logo }), [titre, sous, fiche, logo]);
  const occupe = etat !== '';
  // La fiche affichée doit être celle de la ville choisie avant un export.
  const pret = !!fiche && fiche.id === id && polices && !occupe;

  useEffect(() => {
    const ctx = toile.current?.getContext('2d');
    if (!ctx || !fiche || !polices || occupe) return;
    let image = 0;
    const t0 = performance.now();
    const boucle = () => {
      const t = lecture ? (performance.now() - t0) / 1000 : Infinity;
      dessinerFiche(ctx, fiche, mise, hab, textes, RATIO_APERCU, t);
      if (!lecture) return;
      if (t >= DUREE_FICHE) setLecture(false);
      else image = requestAnimationFrame(boucle);
    };
    image = requestAnimationFrame(boucle);
    return () => cancelAnimationFrame(image);
  }, [fiche, mise, hab, textes, lecture, occupe, polices]);

  const apercu = (
    <canvas
      ref={toile}
      width={mise.L * RATIO_APERCU}
      height={mise.H * RATIO_APERCU}
      role="img"
      aria-label={fiche ? `${titre.replace(/\n/g, ' ')}. Le texte et le tableau sous l’affiche donnent les mêmes chiffres.` : 'Fiche climat en préparation'}
      className="mx-auto block h-auto w-full rounded-xl"
      style={{ background: hab.mer, maxWidth: miniature ? undefined : `min(100%, calc(86vh * ${mise.L / mise.H}))` }}
    />
  );
  if (miniature) return apercu;

  const exporter = async (type: 'jpg' | SortieVideo) => {
    if (!fiche || !pret) return;
    setLecture(false);
    setErreurExport('');
    setEtat(type === 'jpg' ? 'Création de l’image…' : 'Préparation…');
    // La vidéo n'a pas de format imprimé : même mise en page, à la taille des réseaux.
    const m = type !== 'jpg' && mise.id === 'print' ? MISES[0] : mise;
    const nom = `fiche-climat-${fiche.nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${fiche.dep.toLowerCase()}-${m.id === 'print' ? 'imprime' : m.id}`;
    try {
      const t = tailleSortie(m, LARGEUR_CM);
      if (type === 'jpg') {
        const c = document.createElement('canvas');
        c.width = t.largeur;
        c.height = t.hauteur;
        dessinerFiche(c.getContext('2d')!, fiche, m, hab, textes, t.ratio);
        await exporterCanevas(c, nom, 'jpg', t.dpi);
      } else {
        const son = type === 'mp4' ? await musique.prete() : null;
        const blob = await encoderAnime(type, DUREE_FICHE, t.largeur, t.hauteur, (ctx, s) => dessinerFiche(ctx, fiche, m, hab, textes, t.ratio, s), { musique: son, progres: (p) => setEtat(avancementVideo(type, p)) });
        telechargerBlob(blob, `${nom}.${type}`);
      }
    } catch (e) {
      console.error('Export de la fiche climat', e);
      setErreurExport(e instanceof Error ? e.message : 'L’export a échoué.');
    } finally {
      setEtat('');
    }
  };
  const chercher = (texte: string) => {
    setRecherche(texte);
    const trouvee = noms.find((n) => n[1] === texte);
    if (!trouvee) return;
    setChoisie(trouvee[0]);
    setRecherche('');
  };
  const cases = fiche && casesClimat(fiche);

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-3">
        <div role="group" aria-label="Villes" className="flex w-full flex-wrap gap-1.5">
          {VILLES_CLIMAT.map((v) => {
            const s = stationVille(stations, v);
            return s && (
              <button key={v[0]} type="button" className={bouton(s[0] === id)} aria-pressed={s[0] === id} onClick={() => setChoisie(s[0])}>{villeDe({ nom: s[1], dep: s[2] })}</button>
            );
          })}
        </div>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Chercher une ville</span>
          <input type="search" list="villes-fiche-climat" className={`${champ} w-56 max-w-full`} value={recherche} placeholder="Narbonne, Aurillac…" onChange={(e) => chercher(e.target.value)} />
          <datalist id="villes-fiche-climat">{noms.map(([k, n]) => <option key={k} value={n} />)}</datalist>
        </label>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Département</span>
          <select className={`${champ} max-w-full`} value={station?.[2] ?? ''} onChange={(e) => setChoisie(stationDeZone(stations, new Set([e.target.value]))?.[0] ?? null)}>
            {departementsPrets.map((d) => <option key={d} value={d}>{d} — {DEPARTEMENTS_FR[d] ?? d}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm font-medium">
          <span className="mb-1 block">Station</span>
          <select className={`${champ} max-w-full`} value={id ?? ''} onChange={(e) => setChoisie(e.target.value)}>
            {duDepartement.map((s) => <option key={s[0]} value={s[0]}>{s[1]} ({s[3]} m{s[5] ? '' : ', fermée'})</option>)}
          </select>
        </label>
        <div role="group" aria-label="Format" className="flex flex-wrap gap-1.5">
          {MISES.map((m) => (
            <button key={m.id} type="button" title={m.reseau} className={bouton(format === m.id)} aria-pressed={format === m.id} onClick={() => setFormat(m.id)}>{m.libelle}</button>
          ))}
        </div>
        <div role="group" aria-label="Habillage" className="flex flex-wrap gap-1.5">
          {Object.values(HABILLAGES).map((h) => (
            <button key={h.id} type="button" className={bouton(habillage === h.id)} aria-pressed={habillage === h.id} onClick={() => setHabillage(h.id)}>{h.libelle}</button>
          ))}
        </div>
        <label className="w-full text-sm font-medium">
          <span className="mb-1 block">Titre</span>
          <textarea rows={2} className={`${champ} w-full`} value={titre} onChange={(e) => setTitreLibre(e.target.value)} />
        </label>
        <label className="w-full text-sm font-medium">
          <span className="mb-1 block">Sous-titre</span>
          <input className={`${champ} w-full`} value={sous} onChange={(e) => setSousLibre(e.target.value)} />
        </label>
      </div>

      {erreur && <p role="alert" className="text-danger">{erreur}</p>}
      {apercu}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={bouton(lecture)} disabled={!pret} onClick={() => setLecture((l) => !l)}>{lecture ? '⏸ Arrêter' : '▶ Voir l’animation'}</button>
        <button type="button" disabled={!pret} onClick={() => exporter('jpg')} className={boutonRouge}>Exporter en JPG</button>
        <button type="button" disabled={!pret} onClick={() => exporter('mp4')} className={boutonRouge}>🎬 Vidéo MP4</button>
        <BoutonGif onClick={() => exporter('gif')} disabled={!pret} />
        {etat && <span role="status" className="text-sm font-medium">{etat}</span>}
        {erreurExport && <span role="alert" className="text-sm text-danger">{erreurExport}</span>}
      </div>
      <ChoixMusique etat={musique} />

      {fiche && cases && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="mb-2 text-lg font-bold">Texte à publier</h3>
          <p className="whitespace-pre-line text-sm">{texteFiche(fiche)}</p>
          <button
            type="button"
            className="mt-3 rounded-lg border border-border bg-bg px-3 py-1.5 text-sm font-semibold hover:border-[#e00020]"
            onClick={() => navigator.clipboard.writeText(texteFiche(fiche)).then(() => setCopie('Copié ✓'), () => setCopie('Copie impossible')).then(() => setTimeout(() => setCopie(''), 2000))}
          >
            <span aria-live="polite">{copie || 'Copier le texte'}</span>
          </button>
        </div>
      )}
      {fiche && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm tabular-nums">
            <caption className="mb-2 text-left text-lg font-bold">{fiche.nom}, mois par mois (moyennes 1991-2020)</caption>
            <thead>
              <tr className="border-b border-border text-left">
                {['Mois', 'Mini', 'Maxi', 'Moyenne', 'Pluie', ...(fiche.an.soleil != null ? ['Soleil'] : [])].map((x) => <th key={x} className="py-1.5 pr-3">{x}</th>)}
              </tr>
            </thead>
            <tbody>
              {fiche.mois.map((m, i) => (
                <tr key={i} className="border-b border-border">
                  <th scope="row" className="py-1.5 pr-3 text-left font-semibold">{new Date(Date.UTC(2020, i, 1)).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' })}</th>
                  {[m.tn, m.tx, m.tm].map((v, k) => <td key={k} className="py-1.5 pr-3">{v.toFixed(1).replace('.', ',').replace('-', '−')}°C</td>)}
                  <td className="py-1.5 pr-3">{Math.round(m.rr)} mm</td>
                  {fiche.an.soleil != null && <td className="py-1.5 pr-3">{Math.round(m.soleil!)} h</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-3xl text-sm text-muted">
        Chiffres de la fiche climatologique officielle de Météo-France. La station est parfois à l’aéroport ou hors du centre : en ville, les nuits sont souvent plus douces. Jour de gel : mini de 0°C ou moins. Jour de pluie : 1 mm ou plus. Vent fort : rafale de 58 km/h ou plus, compté seulement
        dans certaines stations. Les records commencent avec les mesures de la station : une station récente a des records moins marquants.
      </p>
    </div>
  );
}
