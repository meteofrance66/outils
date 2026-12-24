'use client';

import { clicPause } from '@/lib/clic-pause';
import { useEffect, useMemo, useRef, useState } from 'react';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import ChoixMusique, { useMusique } from '@/components/carte-meteo/ChoixMusique';
import SelecteurZone from '@/components/carte-meteo/SelecteurZone';
import { ChoixVoix, useApercu, useLogo, ZonesTikTok, type Voix } from '@/components/climat-video/commun';
import ReglagesClimat from '@/components/climat-video/ReglagesClimat';
import TexteClimat from '@/components/climat-video/TexteClimat';
import { resumeNoel } from '@/lib/climat-video/textes';
import { avancementVideo, encoderAnime, type SortieVideo } from '@/lib/carte-meteo/video-gif';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { CONFIG_CLIMAT, FORMATS_CLIMAT, NOMS_COULEURS, rampe, rvb, type ConfigClimat } from '@/lib/climat-video/config';
import { chargerPolices, dessinerHabillage, miseClimat, preparerGrapheClimat } from '@/lib/climat-video/habillage';
import { chargerGeo, chargerRelief, dessinerVilles, partsZone, peindreCarte, peindreMailles, preparerFixe, reliefDeLaZone, type Fixe, type Geo, type Relief, type Vue } from '@/lib/neige-france/carte';
import { chargerNeige, dateDuJour, versLambert2e, type DonneesNeige } from '@/lib/neige-france/donnees';
import { calculerNoels, chronologieNoel, ECHELLE_ANS, grandsNoels, JAMAIS, partsNoel, sujetNoel } from '@/lib/neige-france/noel';
import { VALEUR_MEDITERRANEE, villesDeLaZone, zoneNeige, type Ville } from '@/lib/neige-france/zones';

const CLE = 'climat-video-noel';
/** Cartes de la même qualité que « La neige en France » : contours adoucis entre les mailles, du bleu glacé au gris ardoise. */
const COULEURS_NOEL = { ...CONFIG_CLIMAT.couleurs, recent: '#d6e8fa', ancien: '#8092ac', tresAncien: '#4e5a6e', absent: '#e3a857' };
const DEFAUT: ConfigClimat = { ...CONFIG_CLIMAT, question: 'Et [chez vous], à quand remonte le dernier {Noël blanc} ?', duree: 45, contours: 'doux', couleurs: COULEURS_NOEL };
/** Réglages gardés avant le passage à ces cartes : leurs couleurs et leurs mailles carrées sont remplacées une fois. */
const CLE_CARTES = 'climat-video-noel-cartes-2';
const NOMS = { ...NOMS_COULEURS, actuel: 'Neige ce Noël-là', recent: 'Noël blanc récent', ancien: 'Il y a 10 ans', tresAncien: 'Il y a 20 ans et plus', absent: 'Jamais depuis 1958' };
delete (NOMS as Partial<typeof NOMS>).inconnu;

/** Villes du tableau sous la carte : nom, latitude, longitude. */
const VILLES: [string, number, number][] = [
  ['Lille', 50.633, 3.06], ['Paris', 48.857, 2.35], ['Strasbourg', 48.583, 7.746], ['Rennes', 48.114, -1.68], ['Dijon', 47.323, 5.042], ['Nantes', 47.218, -1.554], ['Clermont-Ferrand', 45.777, 3.087], ['Lyon', 45.758, 4.835],
  ['Grenoble', 45.188, 5.725], ['Bordeaux', 44.838, -0.579], ['Toulouse', 43.604, 1.444], ['Montpellier', 43.611, 3.877], ['Marseille', 43.296, 5.38], ['Nice', 43.71, 7.262], ['Perpignan', 42.699, 2.896], ['Ajaccio', 41.927, 8.737],
];

/** Flocons derrière la carte et les textes : un décor, jamais posé sur les données. Autant par surface dans chaque format. */
const FLOCONS = Array.from({ length: 125 }, (_, i) => {
  const h = (k: number) => Math.abs(Math.sin((i + 1) * k) * 43758.5453) % 1;
  return { x: h(12.9898), y: h(78.233), r: 2 + h(37.719) * 4, v: 45 + h(4.581) * 75, d: h(9.137) * 6.28 };
});
function dessinerFlocons(ctx: CanvasRenderingContext2D, t: number, L: number, H: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  const n = Math.round((FLOCONS.length * L * H) / (1920 * 1920));
  for (const f of FLOCONS.slice(0, n)) {
    ctx.beginPath();
    ctx.arc(f.x * L + 18 * Math.sin(t * 0.8 + f.d), (f.y * H + f.v * t) % (H + 20) - 10, f.r, 0, 2 * Math.PI);
    ctx.fill();
  }
}

/** « Depuis quand n'a-t-il pas neigé à Noël chez vous ? » : tous les 25 décembre depuis 1958, en image et en vidéo verticale. */
export default function NoelBlanc() {
  const [d, setD] = useState<DonneesNeige | null>(null);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [progres, setProgres] = useState(0);
  const [erreur, setErreur] = useState<string | null>(null);
  const [zoneId, setZoneId] = useState('france');
  const [decor, setDecor] = useState<{ id: string; relief: Relief; villes: Ville[] } | null>(null);
  const [config, setConfig] = useState(DEFAUT);
  const [rang, setRang] = useState(-1);
  const [apercu, setApercu] = useState(false);
  const [finale, setFinale] = useState(false);
  const [zonesTikTok, setZonesTikTok] = useState(false);
  const [formatId, setFormatId] = useState<string>('tiktok');
  const format = FORMATS_CLIMAT.find((f) => f.id === formatId) ?? FORMATS_CLIMAT[0];
  const { L, H } = format;
  const [polices, setPolices] = useState(false);
  const [voix, setVoix] = useState<Voix | null>(null);
  const [export_, setExport] = useState<string | null>(null);
  const musique = useMusique();
  const logo = useLogo(config.logoId);
  const toile = useRef<HTMLCanvasElement>(null);

  const regler = (c: Partial<ConfigClimat>) =>
    setConfig((avant) => {
      const apres = { ...avant, ...c };
      try {
        localStorage.setItem(CLE, JSON.stringify(apres));
      } catch {}
      return apres;
    });
  useEffect(() => {
    try {
      const garde = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Partial<ConfigClimat> | null;
      const nouvelles = !localStorage.getItem(CLE_CARTES);
      if (garde) setConfig(nouvelles ? { ...DEFAUT, ...garde, contours: DEFAUT.contours, couleurs: DEFAUT.couleurs } : { ...DEFAUT, ...garde, couleurs: { ...DEFAUT.couleurs, ...garde.couleurs } });
      localStorage.setItem(CLE_CARTES, '1');
    } catch {}
    void chargerPolices().then(() => setPolices(true));
    chargerNeige(setProgres).then(setD, (e: Error) => setErreur(e.message));
    chargerGeo().then(setGeo, () => setErreur('Contours indisponibles.'));
  }, []);
  // Zone : relief fin et villes repères, chargés à la demande.
  useEffect(() => {
    const zone = zoneNeige(zoneId);
    if (!zone || !geo) return;
    let actif = true;
    Promise.all([chargerRelief(reliefDeLaZone(geo, zone.codes)).catch(() => geo.relief), villesDeLaZone(zone.codes).catch(() => [])]).then(([relief, villes]) => {
      if (actif) setDecor({ id: zoneId, relief, villes });
    });
    return () => {
      actif = false;
    };
  }, [zoneId, geo]);

  const noels = useMemo(() => (d ? calculerNoels(d) : null), [d]);
  const calcul = useMemo(() => {
    const zone = zoneNeige(zoneId);
    if (!zone || !d || !geo) return null;
    const parts = partsZone(d, geo, zone.codes);
    return { zone, parts, total: parts.reduce((a, b) => a + b, 0) };
  }, [zoneId, d, geo]);
  const vue = useMemo<Vue | null>(() => (calcul && decor?.id === zoneId ? { ...calcul, relief: decor.relief, villes: decor.villes } : null), [calcul, decor, zoneId]);
  const attente = zoneId !== 'france' && !vue;
  const parts = useMemo(() => (d && noels ? partsNoel(noels, d.x.length, calcul?.parts ?? null) : null), [d, noels, calcul]);
  const evenements = useMemo(() => (d && noels && parts ? grandsNoels(d, noels, parts, config.choixEvenements) : []), [d, noels, parts, config.choixEvenements]);
  const sujet = useMemo(() => (noels && parts ? sujetNoel({ zone: calcul?.zone ?? null, noels, parts, evenements }) : null), [noels, parts, calcul, evenements]);
  const chrono = useMemo(
    () => (noels ? chronologieNoel(noels, Math.max(15, config.duree), config.fin, config.evenements && config.ralentir ? evenements.filter((e) => e.actif).map((e) => e.jour) : []) : null),
    [noels, config.duree, config.fin, config.evenements, config.ralentir, evenements],
  );

  const mise = useMemo(() => miseClimat(config, zoneId !== 'france', format), [config, zoneId, format]);
  const { mer, terres } = config.couleurs;
  const { x, y, w, h } = mise.carte;
  // Le fond de carte ne dépend que du cadre et de deux couleurs : changer un texte ne le recalcule pas.
  const fabriquerFixe = useMemo(() => {
    const faits = new Map<number, Fixe>();
    return (k: number): Fixe | null => {
      if (!d || !geo || attente) return null;
      const f = faits.get(k) ?? preparerFixe(d, { carte: { x, y, w, h } }, geo, L, H, k, vue, { mer, terres, frontieres: '#2c3f64' });
      faits.set(k, f);
      return f;
    };
  }, [d, geo, attente, vue, x, y, w, h, mer, terres, L, H]);
  const dessinateur = useMemo(() => {
    const faits = new Map<number, ReturnType<typeof preparerGrapheClimat>>();
    return (ctx: CanvasRenderingContext2D, k: number, q: number, t: number, fin: number) => {
      const fixe = fabriquerFixe(k);
      if (!d || !noels || !sujet || !fixe) return false;
      const j = noels.jours;
      const graphe = faits.get(k) ?? preparerGrapheClimat(sujet, mise, config, j[0] - 330, j[j.length - 1], (n) => dateDuJour(d, n), k);
      faits.set(k, graphe);
      const nb = d.x.length;
      for (let i = 0; i < nb; i++) {
        const v = noels.depuis[q * nb + i];
        const p = fixe.pix[i];
        fixe.champs.neige[p] = v === 0 ? 1 : 0;
        fixe.champs.ambre[p] = v === JAMAIS ? 1 : 0;
        fixe.champs.inconnu[p] = 0;
        fixe.champs.age[p] = Math.min(1, v / ECHELLE_ANS);
      }
      const c = config.couleurs;
      (config.contours === 'doux' ? peindreCarte : peindreMailles)(fixe, { neige: rvb(c.actuel), ambre: rvb(c.absent), age: rampe(c), inconnu: rvb(c.inconnu) });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fixe.fond, 0, 0);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      dessinerFlocons(ctx, Number.isFinite(t) ? t : 0, mise.L, mise.H);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fixe.calque, fixe.zx, fixe.zy);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      dessinerVilles(ctx, fixe);
      dessinerHabillage(ctx, sujet, config, mise, graphe, { n: j[q], date: dateDuJour(d, j[q]), t, fin }, logo);
      return true;
    };
  }, [fabriquerFixe, d, noels, sujet, mise, config, logo]);

  const dernier = noels ? noels.jours.length - 1 : 0;
  const q = rang < 0 ? dernier : Math.min(rang, dernier);
  const peindre = (k: number, noel: number, t: number, fin: number) => {
    const c = toile.current;
    if (!c) return;
    if (c.width !== L * k || c.height !== H * k) {
      c.width = L * k;
      c.height = H * k;
    }
    dessinateur(c.getContext('2d')!, k, noel, t, fin);
  };
  useEffect(() => {
    if (!apercu && polices) peindre(2, finale ? dernier : q, Infinity, finale ? 3 : -1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apercu, polices, dessinateur, q, finale, dernier]);
  const image = (t: number) => chrono && peindre(1, chrono.rang(t), t, chrono.fin(t));
  const total = chrono?.total ?? 0;
  const { pause, position, basculerPause } = useApercu({ actif: apercu, total, image, finir: () => {
      setApercu(false);
      setFinale(true);
    }, musique: musique.musique, voix });
  // Réglage changé pendant la pause : l'image figée le montre.
  useEffect(() => {
    if (pause) image(position.current);
  });

  const nomFichier = (ext: string) => `noel-blanc-${calcul?.zone.id ?? 'france'}-${format.id}${ext === 'png' ? `-${noels?.annees[q] ?? ''}` : ''}.${ext}`;
  async function exporterImage() {
    if (apercu) {
      setExport('Arrêtez l’aperçu pour enregistrer l’image.');
      return;
    }
    const blob = await new Promise<Blob | null>((r) => toile.current!.toBlob(r, 'image/png'));
    if (blob) telechargerBlob(blob, nomFichier('png'));
  }
  async function exporterVideo(sortie: SortieVideo) {
    if (!chrono) return;
    setApercu(false);
    try {
      setExport(sortie === 'gif' ? 'Création du GIF…' : 'Création de la vidéo…');
      const blob = await encoderAnime(sortie, chrono.total, L, H, (ctx, t) => void dessinateur(ctx, 1, chrono.rang(t), t, chrono.fin(t)), {
        musique: sortie === 'mp4' ? await musique.prete() : null,
        voix: voix?.buffer,
        fps: config.fps,
        debit: config.fps === 60 ? 14_000_000 : 10_000_000,
        progres: (p) => setExport(avancementVideo(sortie, p)),
      });
      telechargerBlob(blob, nomFichier(sortie));
      setExport(null);
    } catch (e) {
      setExport(e instanceof Error ? e.message : "L'animation n'a pas pu être créée.");
    }
  }

  const tableau = useMemo(() => {
    if (!d || !noels) return [];
    const nb = d.x.length;
    return VILLES.map(([nom, lat, lon]) => {
      const [vx, vy] = versLambert2e(lon, lat);
      let i = 0;
      for (let k = 1; k < nb; k++) if (Math.hypot(d.x[k] - vx, d.y[k] - vy) < Math.hypot(d.x[i] - vx, d.y[i] - vy)) i = k;
      const v = noels.depuis[(noels.annees.length - 1) * nb + i];
      return { nom, annee: v === JAMAIS ? null : noels.annees[noels.annees.length - 1] - v, fois: noels.annees.filter((_, k) => noels.depuis[k * nb + i] === 0).length };
    });
  }, [d, noels]);

  if (erreur) return <p role="alert" className="text-sm text-danger">{erreur}</p>;
  if (!d || !geo || !noels || !sujet || !chrono || !parts) return <p className="text-sm text-muted">Chargement des Noëls depuis 1958… {Math.round(progres * 100)} %</p>;

  const rouge = 'rounded-lg bg-[#e00020] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60';
  const pastille = (actif: boolean) => `rounded-full border px-3 py-1 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`;
  const montrer = (k: number) => {
    setApercu(false);
    setFinale(false);
    setRang(k);
  };
  const occupe = !!export_ && (export_.endsWith('…') || export_.includes('%'));
  const record = parts.reduce((m, p, k) => (p.blanc >= parts[m].blanc ? k : m), 0);

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-end gap-3">
          <SelecteurZone valeur={zoneId} onChange={setZoneId} />
          <button type="button" aria-pressed={zoneId === VALEUR_MEDITERRANEE} onClick={() => setZoneId(VALEUR_MEDITERRANEE)} className={pastille(zoneId === VALEUR_MEDITERRANEE)}>
            🌊 Pourtour méditerranéen
          </button>
          {attente && <span className="text-sm text-muted" aria-live="polite">Chargement de la zone…</span>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!polices || attente} onClick={() => { setFinale(false); setApercu((a) => !a); }} className={rouge}>
            {apercu ? '⏹ Arrêter' : '▶ Aperçu de la vidéo'}
          </button>
          {apercu && (
            <button type="button" onClick={basculerPause} className="rounded-lg border border-border px-4 py-1.5 text-sm font-semibold">
              {pause ? '▶ Reprendre' : '⏸ Pause'}
            </button>
          )}
          <button type="button" aria-pressed={finale && !apercu} onClick={() => { setApercu(false); setFinale((f) => !f); }} className={pastille(finale && !apercu)}>
            Voir la fin
          </button>
          <label className="flex items-center gap-2 text-sm">
            Noël
            <select value={q} onChange={(e) => montrer(Number(e.target.value))} className="rounded-lg border border-border bg-surface p-1.5 text-sm">
              {noels.annees.map((a, k) => (
                <option key={a} value={k}>{a}</option>
              )).reverse()}
            </select>
          </label>
          <button type="button" onClick={() => montrer(record)} className={pastille(q === record && !finale)}>❄️ Le plus blanc : {noels.annees[record]}</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FORMATS_CLIMAT.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === formatId} onClick={() => { setApercu(false); setFormatId(f.id); }} className={pastille(f.id === formatId)}>
              {f.nom} <span className="opacity-70">{f.L}×{f.H}</span>
            </button>
          ))}
          {formatId === 'tiktok' && (
            <label className="ml-1 flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={zonesTikTok} onChange={(e) => setZonesTikTok(e.target.checked)} />
              Zones cachées par TikTok
            </label>
          )}
          <button type="button" disabled={attente} onClick={exporterImage} className={rouge}>Image PNG haute définition</button>
        </div>
        <TexteClimat resume={() => (noels && parts ? resumeNoel({ annees: noels.annees, parts, zone: calcul?.zone ?? null }) : null)} />
        <fieldset className="grid gap-2 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">🎬 Vidéo {format.nom} {L}×{H} · {Math.round(chrono.total)} s</legend>
          <ReglagesClimat
            config={config}
            onChange={regler}
            onReset={() => regler(DEFAUT)}
            titreAuto={sujet.titre}
            sousTitreAuto={sujet.sousTitre}
            evenements={evenements}
            texteEvenement={sujet.texteEvenement}
            vitesses={[]}
            jours={0}
            nomsCouleurs={NOMS}
            noteEpisodes="Les huit Noëls les plus enneigés du territoire choisi, d’après les données."
          />
          <ChoixMusique etat={musique} />
          <ChoixVoix voix={voix} onChange={setVoix} duree={chrono.total} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={occupe || attente || !polices} onClick={() => exporterVideo('mp4')} className={rouge}>🎞️ Créer la vidéo MP4</button>
            <BoutonGif disabled={occupe || attente || !polices} onClick={() => exporterVideo('gif')} />
          </div>
          {export_ && <p className="text-sm text-muted" aria-live="polite">{export_}</p>}
        </fieldset>
      </div>

      <div style={{ position: 'relative', width: L > 1080 ? 900 : 540, maxWidth: '100%', margin: '0 auto' }}>
        <canvas ref={toile} {...clicPause(apercu && !pause, () => { if (apercu) basculerPause(); else { setFinale(false); setApercu(true); } }, polices && !attente && !occupe)} style={{ width: '100%', height: 'auto', borderRadius: 10, display: 'block' }} aria-label={`Noëls blancs ${calcul?.zone.lieu ?? 'en France'}, carte de l’année ${noels.annees[q]}`} />
        {zonesTikTok && formatId === 'tiktok' && <ZonesTikTok />}
      </div>

      <section className="prose-tool max-w-3xl text-sm">
        <h2>Le dernier Noël blanc de quelques villes</h2>
        <table>
          <thead>
            <tr><th>Ville</th><th>Dernier Noël blanc</th><th>Noëls blancs depuis {noels.annees[0]}</th></tr>
          </thead>
          <tbody>
            {tableau.map((v) => (
              <tr key={v.nom}><td>{v.nom}</td><td>{v.annee ?? `aucun depuis ${noels.annees[0]}`}</td><td>{v.fois} sur {noels.annees.length}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-muted">Maille de 8 km autour de chaque ville : quelques flocons, ou une neige sur les seules hauteurs voisines, peuvent donner un résultat différent d’un relevé en ville.</p>
      </section>
    </div>
  );
}
