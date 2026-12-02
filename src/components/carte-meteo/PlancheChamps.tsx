'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ajouterJours, ECHEANCE_MAX } from '@/lib/carte-meteo/previsions-modeles';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { chargerJoursChamps } from '@/lib/carte-meteo/donnees-champs';
import { THEMES_CHAMPS, dessinerPlancheChamps, jourLong, titreAuto, type PointChampJour, type ThemeChamp } from '@/lib/carte-meteo/planche-champs';
import { REPERES_66, useGeoChamps } from './useGeoChamps';

/** Formats de l'image (pixels) : réseaux sociaux. */
const FORMATS = [
  { id: 'tiktok', libelle: 'TikTok, Reels, Shorts (9:16) · 1080 × 1920', l: 1080, h: 1920 },
  { id: 'facebook', libelle: 'Facebook, Instagram, LinkedIn (4:5) · 1080 × 1350', l: 1080, h: 1350 },
  { id: 'carre', libelle: 'LinkedIn, Instagram, Facebook (carré 1:1) · 1200 × 1200', l: 1200, h: 1200 },
  { id: 'pinterest', libelle: 'Pinterest (2:3) · 1000 × 1500', l: 1000, h: 1500 },
  { id: 'paysage', libelle: 'LinkedIn, X, YouTube (paysage 16:9) · 1920 × 1080', l: 1920, h: 1080 },
] as const;
type FormatId = (typeof FORMATS)[number]['id'];

/** Modèles proposés, dans l'ordre : les deux modèles fins à courte échéance, puis le CEP (jusqu'à J+8 ici). */
const MODELES_CHOIX = [
  { id: 'arome', libelle: 'AROME (Météo-France)', court: 'AROME' },
  { id: 'harmonie', libelle: 'Harmonie (KNMI)', court: 'Harmonie' },
  { id: 'cep', libelle: 'CEP (ECMWF)', court: 'CEP' },
] as const;
type ModeleChoixId = (typeof MODELES_CHOIX)[number]['id'];

type Jours = Record<string, PointChampJour[] | null>;

const bouton = (actif: boolean, desactive = false) => `rounded-lg border px-3 py-1.5 text-sm ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'} ${desactive ? 'cursor-not-allowed opacity-40' : ''}`;

/**
 * Planche « cartes en couleurs » : 2 ou 4 cartes (une par jour, dès demain par défaut, ou dès aujourd'hui), champ coloré, isolignes et
 * étiquettes de fourchette, pour les maxi, les mini, la pluie, les rafales ou le résumé (pluie + rafales + flèche de tendance des
 * maxi) ; France entière (`jours`, lus côté serveur pour le CEP) ou un département (`departement`) ; modèle AROME, Harmonie ou CEP
 * (prévisions lues ici, à la demande) ; export en JPG. La vidéo TikTok de ces cartes est sur la page vidéo.
 */
export default function PlancheChamps({ aujourdhui, jours: joursFrance, departement, modeleInitial = 'cep', joursMax = 9 }: { aujourdhui: string; jours?: Jours; departement?: string; modeleInitial?: ModeleChoixId; joursMax?: number }) {
  const [theme, setTheme] = useState<ThemeChamp>('tx');
  const [duree, setDuree] = useState<2 | 4>(4);
  const [depart, setDepart] = useState(1);
  const [formatId, setFormatId] = useState<FormatId>('tiktok');
  const [modeleId, setModeleId] = useState<ModeleChoixId>(modeleInitial);
  const [titre1, setTitre1] = useState('');
  const [titre2, setTitre2] = useState('');
  /** Prévisions lues ici, par modèle et zone (France : `cep|FR`). */
  const [lus, setLus] = useState<Record<string, Jours>>({});
  const [chargement, setChargement] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const format = FORMATS.find((f) => f.id === formatId)!;
  const modele = MODELES_CHOIX.find((m) => m.id === modeleId)!;
  const nomZone = departement ? (DEPARTEMENTS_FR[departement] ?? departement).toUpperCase() : 'FRANCE';

  // Échéance du modèle : AROME J+1 (2 cartes), Harmonie J+2 (3 cartes), CEP jusqu'à J+8 ; on peut commencer dès aujourd'hui (J0).
  const echeance = Math.min(ECHEANCE_MAX[modeleId], joursMax - 1);
  const nbMax = echeance + 1;
  const dureeEff = duree === 4 && nbMax < 4 ? 2 : duree;
  const departMax = Math.max(0, echeance - dureeEff + 1);
  const departEff = Math.min(depart, departMax);
  const isos = useMemo(() => Array.from({ length: dureeEff }, (_, k) => ajouterJours(aujourdhui, departEff + k)), [aujourdhui, departEff, dureeEff]);
  const auto = titreAuto(theme, isos, departement ? nomZone : undefined);
  const titre: [string, string] = [titre1.trim() || auto[0], titre2.trim() || auto[1]];
  const sourceTexte = `Prévisions du modèle ${modele.court}`;

  // Jours voulus : ceux de la planche, plus la veille du premier pour la flèche de tendance du résumé.
  const veilleIso = ajouterJours(isos[0], -1);
  const voulus = useMemo(() => (theme === 'resume' ? [veilleIso, ...isos] : isos), [theme, veilleIso, isos]);
  const cle = `${modeleId}|${departement ?? 'FR'}`;
  // France avec le CEP : prévisions déjà lues côté serveur ; sinon (autre modèle, département, jours hors de la lecture) : lues ici à la demande et gardées.
  const connus = useMemo<Jours>(() => ({ ...(!departement && modeleId === 'cep' ? joursFrance : {}), ...lus[cle] }), [departement, modeleId, joursFrance, lus, cle]);

  useEffect(() => {
    const manquants = voulus.filter((d) => !(d in connus));
    if (manquants.length === 0) return;
    const controleur = new AbortController();
    setChargement(true);
    chargerJoursChamps(modeleId, manquants, departement ?? null, controleur.signal)
      .then((r) => setLus((avant) => ({ ...avant, [cle]: { ...avant[cle], ...r } })))
      .catch(() => {})
      .finally(() => {
        if (!controleur.signal.aborted) setChargement(false);
      });
    return () => controleur.abort();
  }, [voulus, connus, modeleId, departement, cle]);

  const geo = useGeoChamps(departement, departement === '66' ? REPERES_66 : undefined);
  const joursPlanche = useMemo(() => isos.map((iso) => ({ iso, points: connus[iso] ?? null })), [isos, connus]);
  const veille = connus[veilleIso] ?? null;
  const pret = !!geo && joursPlanche.every((j) => j.iso in connus) && (theme !== 'resume' || veilleIso in connus);

  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx || !geo) return;
    c.width = format.l;
    c.height = format.h;
    dessinerPlancheChamps({ ctx, largeur: format.l, hauteur: format.h, theme, jours: joursPlanche, titre, geo, source: sourceTexte, veille });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, format, theme, joursPlanche, veille, titre[0], titre[1], sourceTexte]);

  const exporter = () =>
    canvasRef.current?.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `carte-${departement ?? 'france'}-${theme}-${modeleId}-${isos[0]}-${dureeEff}-jours-${format.id}.jpg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      },
      'image/jpeg',
      0.93
    );

  return (
    <section id="planche-champs" className="scroll-mt-20">
      <h2 className="text-2xl font-extrabold">{departement ? `${DEPARTEMENTS_FR[departement] ?? departement} : cartes en couleurs sur 2 ou 4 jours` : 'France : cartes en couleurs sur 2 ou 4 jours'}</h2>
      <p className="mt-2 max-w-3xl text-muted">
        Une carte par jour, en couleurs, avec les lignes de même valeur et les fourchettes écrites dessus (« 22 à 24 °C ») : températures maxi ou mini, pluie, rafales, ou le résumé (pluie, rafales fortes et flèche de
        tendance des maxi). Modèle AROME, Harmonie ou CEP, valeurs {departement ? 'des villes et des communes de montagne' : 'des 96 départements'} lissées. Titre modifiable, export en JPG.
      </p>
      <div className="mt-4 flex flex-col gap-6 lg:flex-row">
        <div className="flex flex-col gap-4 lg:w-80">
          <div>
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Thème</span>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(THEMES_CHAMPS) as ThemeChamp[]).map((id) => (
                <button key={id} type="button" aria-pressed={theme === id} onClick={() => setTheme(id)} className={bouton(theme === id)}>
                  {THEMES_CHAMPS[id].libelle}
                </button>
              ))}
            </div>
            {theme === 'resume' && <span className="mt-1 block text-xs text-muted">Pluie en couleurs, pastilles pour les rafales de 70 km/h et plus, flèche rouge (hausse) ou bleue (baisse) des maxi moyens par rapport à la veille.</span>}
          </div>
          <div>
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Modèle</span>
            <div className="flex flex-wrap gap-2">
              {MODELES_CHOIX.map((m) => (
                <button key={m.id} type="button" aria-pressed={modeleId === m.id} onClick={() => setModeleId(m.id)} className={bouton(modeleId === m.id)} title={m.libelle}>
                  {m.court}
                </button>
              ))}
            </div>
            <span className="mt-1 block text-xs text-muted">
              {modele.libelle} : {nbMax >= 9 ? `jusqu'à J+${echeance}` : `${nbMax} jours (aujourd'hui${nbMax > 2 ? ` à J+${echeance}` : ' et demain'})`}.
            </span>
          </div>
          <div>
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Nombre de cartes</span>
            <div className="flex gap-2">
              {([2, 4] as const).map((d) => {
                const impossible = d === 4 && nbMax < 4;
                return (
                  <button key={d} type="button" aria-pressed={dureeEff === d} disabled={impossible} onClick={() => setDuree(d)} className={bouton(dureeEff === d, impossible)}>
                    {d} jours
                  </button>
                );
              })}
            </div>
          </div>
          <label className="text-sm font-medium">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Premier jour</span>
            <select value={departEff} onChange={(e) => setDepart(Number(e.target.value))} className="w-full rounded-lg border border-border bg-surface p-1.5 text-sm">
              {Array.from({ length: departMax + 1 }, (_, k) => k).map((k) => (
                <option key={k} value={k}>
                  {k === 0 ? 'J0 · Aujourd’hui' : k === 1 ? 'J+1 · Demain' : `J+${k}`} ({jourLong(ajouterJours(aujourdhui, k)).toLowerCase()})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Format de l’image</span>
            <select value={formatId} onChange={(e) => setFormatId(e.target.value as FormatId)} className="w-full rounded-lg border border-border bg-surface p-1.5 text-sm">
              {FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.libelle}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Titre (bandeau rouge)</span>
            <input value={titre1} onChange={(e) => setTitre1(e.target.value)} placeholder={auto[0]} className="mb-2 w-full rounded-lg border border-border bg-surface p-1.5 text-sm" />
            <input value={titre2} onChange={(e) => setTitre2(e.target.value)} placeholder={auto[1]} className="w-full rounded-lg border border-border bg-surface p-1.5 text-sm" />
            <span className="mt-1 block text-xs text-muted">Vide : titre automatique.</span>
          </label>
          <button type="button" onClick={exporter} disabled={!pret} className="rounded-lg bg-primary px-4 py-2 font-bold text-white disabled:opacity-50">
            Exporter la planche en JPG
          </button>
          <a href={`/outils/carte-meteo/video/?type=cartes&zone=${departement ?? 'FR'}&format=tiktok`} className="rounded-lg border-2 border-primary bg-surface px-4 py-2 text-center text-sm font-semibold text-primary hover:bg-primary hover:text-white">
            🎬 Vidéo TikTok de ces cartes →
          </a>
        </div>
        <div className="min-w-0 flex-1">
          {(!geo || chargement) && <p className="text-muted">{!geo ? 'Chargement du fond de carte…' : 'Chargement des prévisions…'}</p>}
          <canvas ref={canvasRef} className="h-auto w-full rounded-lg shadow" style={{ aspectRatio: `${format.l} / ${format.h}`, maxWidth: format.l > format.h ? 760 : 540 }} />
        </div>
      </div>
    </section>
  );
}
