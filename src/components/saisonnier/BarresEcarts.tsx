'use client';

import TexteSurCarte from '../carte-meteo/TexteSurCarte';
import { statsDe, type CarteTexte } from '@/lib/carte-meteo/texte-ia';
import { useLayoutEffect, useRef, useState } from 'react';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';

/** Une colonne du graphique : un mois (mois = AAAA-MM) ou une semaine (debut / fin = AAAA-MM-JJ). */
export type ColonneEcart = {
  cle: string;
  titre: string;
  sousTitre?: string;
  mois?: string;
  debut?: string;
  fin?: string;
  t: number | null;
  p: number | null;
};
export type ZoneEcarts = {
  id: string;
  nom: string;
  semaines: ColonneEcart[];
  mois: ColonneEcart[];
};
/** Autre source des graphiques mensuels (3 mois) : un modèle Copernicus C3S (Météo-France, CEP, leur moyenne). CFSv2 reste proposé. */
export type SourceMois = {
  id: string;
  /** Bouton. */
  nom: string;
  /** Sous-titre du graphique (« modèle Météo-France »). */
  legende: string;
  /** Pied du graphique (modèle, run, normale). */
  pied: string;
  /** Colonnes par zone (identifiant de ZoneEcarts). */
  zones: Record<string, ColonneEcart[]>;
};

type Periode = { id: string; libelle: string; n: number; mois: boolean };
const PERIODES: Periode[] = [
  { id: '3m', libelle: '3 mois', n: 3, mois: true },
  ...[4, 5, 6, 7, 8].map((n) => ({
    id: `${n}s`,
    libelle: `${n} semaines`,
    n,
    mois: false,
  })),
];

// Dessin en 1280 × 720 (exporté en 1920 × 1080).
const L = 1280;
const H = 720;
const X0 = 330;
const X1 = 1250;
const HAUT_COLONNES = 128;
const BAS_COLONNES = 684;
const HAUT_ENTETE = 66;
const RANGEES = {
  pluie: [HAUT_COLONNES + HAUT_ENTETE + 10, 437],
  t: [445, BAS_COLONNES - 6],
} as const;

const signe = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
const fmtT = (v: number) => `${signe(v)}${Math.abs(v).toFixed(1).replace('.', ',')}°C`;
const fmtP = (v: number) => `${signe(v)}${Math.abs(Math.round(v))} %`;

const nomMois = (aaaamm: string, annee = false) =>
  new Date(`${aaaamm}-15T12:00:00Z`).toLocaleDateString('fr-FR', {
    month: 'long',
    ...(annee ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const jour = (iso: string, annee: boolean) =>
  new Date(`${iso}T12:00:00Z`)
    .toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      ...(annee ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    })
    .replace(/^1 /, '1er ');

/** « janvier, février et mars 2027 » ; « décembre 2026, janvier et février 2027 » si l'année change. */
function listeMois(mois: string[]): string {
  const mots = mois.map((m, i) => nomMois(m, i === mois.length - 1 || mois[i + 1].slice(0, 4) !== m.slice(0, 4)));
  return mots.length > 1 ? `${mots.slice(0, -1).join(', ')} et ${mots[mots.length - 1]}` : (mots[0] ?? '');
}

/** « du 3 au 30 décembre 2026 », « du 3 décembre 2026 au 27 janvier 2027 ». */
function intervalle(debut: string, fin: string): string {
  if (debut.slice(0, 4) !== fin.slice(0, 4)) return `du ${jour(debut, true)} au ${jour(fin, true)}`;
  if (debut.slice(0, 7) === fin.slice(0, 7)) return `du ${jour(debut, false).replace(/ \S+$/, '')} au ${jour(fin, true)}`;
  return `du ${jour(debut, false)} au ${jour(fin, true)}`;
}

/** Dates courtes d'une semaine : « 3–9 déc. », « 31 déc. – 6 janv. ». */
function datesSemaine(debut: string, fin: string): string {
  const d = new Date(`${debut}T12:00:00Z`);
  const f = new Date(`${fin}T12:00:00Z`);
  const j = (x: Date) => (x.getUTCDate() === 1 ? '1er' : String(x.getUTCDate()));
  const m = (x: Date) => x.toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' });
  return d.getUTCMonth() === f.getUTCMonth() ? `${j(d)}–${j(f)} ${m(f)}` : `${j(d)} ${m(d)} – ${j(f)} ${m(f)}`;
}

/** Texte trop large pour sa colonne (largeur estimée en gras) : resserré pour tenir dans `max` px. */
const ajuste = (texte: string, taille: number, max: number) => (texte.length * taille * 0.57 > max ? { textLength: max, lengthAdjust: 'spacingAndGlyphs' as const } : {});

/** Position de la ligne zéro et échelle (px par unité) d'une rangée, avec la place des chiffres au-dessus / au-dessous des barres. */
function echelle(valeurs: (number | null)[], plageMin: number, haut: number, bas: number) {
  const v = valeurs.filter((x): x is number => x !== null);
  const maxP = Math.max(0, ...v);
  const maxN = Math.max(0, ...v.map((x) => -x));
  const salleHaut = maxP > 0 || maxN === 0 ? 52 : 16;
  const salleBas = maxN > 0 ? 52 : 16;
  const dispo = bas - haut - salleHaut - salleBas;
  const k = dispo / Math.max(maxP + maxN, plageMin);
  const base = maxN === 0 ? bas - salleBas : maxP === 0 ? haut + salleHaut : haut + salleHaut + (dispo - k * (maxP + maxN)) / 2 + k * maxP;
  return { base, k };
}

/** Barre aux coins arrondis côté valeur (vers le haut si positive, vers le bas si négative). */
function barre(x: number, largeur: number, base: number, h: number): string {
  const r = Math.min(7, Math.abs(h), largeur / 2);
  if (h >= 0) return `M${x} ${base}V${base - h + r}Q${x} ${base - h} ${x + r} ${base - h}H${x + largeur - r}Q${x + largeur} ${base - h} ${x + largeur} ${base - h + r}V${base}Z`;
  const b = base - h;
  return `M${x} ${base}V${b - r}Q${x} ${b} ${x + r} ${b}H${x + largeur - r}Q${x + largeur} ${b} ${x + largeur} ${b - r}V${base}Z`;
}

const bouton = (actif: boolean) => `rounded-full border px-4 py-1.5 text-sm font-semibold disabled:opacity-40 ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`;

export default function BarresEcarts({ zones, init, sourcesMois = [] }: { zones: ZoneEcarts[]; init: string; sourcesMois?: SourceMois[] }) {
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? '');
  const [sourceId, setSourceId] = useState(sourcesMois[0]?.id ?? 'cfsv2');
  const [periodeId, setPeriodeId] = useState('3m');
  const [logoId, setLogoId] = useState('alertesmeteo');
  const [exportEnCours, setExportEnCours] = useState(false);
  const planche = useRef<HTMLDivElement>(null);
  // Le graphique est toujours dessiné en 1280 × 720 (export net en 1920 × 1080) et réduit à l'écran par une transformation CSS,
  // que l'export neutralise. Échelle inconnue avant la mesure (rendu serveur) : graphique masqué le temps d'un affichage.
  const cadre = useRef<HTMLDivElement>(null);
  const [reduction, setReduction] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const mesurer = () => setReduction(el.clientWidth / L);
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);
  const zone = zones.find((z) => z.id === zoneId) ?? zones[0];
  if (!zone) return null;
  const run = new Date(`${init}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const piedCfs = `Modèle saisonnier CFSv2 (NOAA), run du ${run}`;
  const sources: SourceMois[] = [...sourcesMois, { id: 'cfsv2', nom: 'CFSv2 (NOAA)', legende: 'modèle CFSv2 (NOAA)', pied: piedCfs, zones: Object.fromEntries(zones.map((z) => [z.id, z.mois])) }];
  const source = sources.find((s) => s.id === sourceId) ?? sources[0];
  const moisZone = source.zones[zone.id] ?? [];
  const disponible = (p: Periode) => (p.mois ? moisZone.length : zone.semaines.length) >= p.n;
  const periode = PERIODES.find((p) => p.id === periodeId && disponible(p)) ?? PERIODES.find(disponible) ?? PERIODES[0];
  const colonnes = (periode.mois ? moisZone : zone.semaines).slice(0, periode.n);
  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const pied = periode.mois ? source.pied : piedCfs;

  const n = Math.max(1, colonnes.length);
  const larg = (X1 - X0) / n;
  const largBarre = Math.min(150, (larg - 14) * 0.6);
  const tailleChiffre = n <= 4 ? 34 : n <= 6 ? 30 : 26;
  const tailleTitre = periode.mois ? 32 : n <= 5 ? 27 : n <= 6 ? 24 : 21;
  const echPluie = echelle(
    colonnes.map((c) => c.p),
    30,
    ...RANGEES.pluie,
  );
  const echT = echelle(
    colonnes.map((c) => c.t),
    1.5,
    ...RANGEES.t,
  );
  const premier = colonnes[0];
  const dernier = colonnes[colonnes.length - 1];
  const sousTitre = periode.mois
    ? `${periode.n} prochains mois : ${listeMois(colonnes.flatMap((c) => (c.mois ? [c.mois] : [])))} · ${source.legende}`
    : `${periode.n} prochaines semaines${premier?.debut && dernier?.fin ? ` : ${intervalle(premier.debut, dernier.fin)}` : ''}`;

  const titreMois = (c: ColonneEcart) => (c.mois ? majuscule(nomMois(c.mois)) : c.titre);
  const datesColonne = (c: ColonneEcart) => (c.debut && c.fin ? datesSemaine(c.debut, c.fin) : (c.sousTitre ?? ''));

  const rangee = (variable: 't' | 'pluie') => {
    const { base, k } = variable === 't' ? echT : echPluie;
    const [haut, bas] = RANGEES[variable];
    return (
      <g>
        {[0, 1].map((ligne) => (
          <text key={ligne} x={40} y={(haut + bas) / 2 + (ligne ? 18 : -14)} fontSize={27} fontWeight={700} fill="#fff">
            {ligne ? (variable === 't' ? 'températures' : 'précipitations') : 'Anomalies des'}
          </text>
        ))}
        {colonnes.map((c, i) => {
          const v = variable === 't' ? c.t : c.p;
          const cx = X0 + larg * (i + 0.5);
          if (v === null)
            return (
              <text key={c.cle} x={cx} y={base - 14} textAnchor="middle" fontSize={tailleChiffre} fontWeight={800} fill="#fff" opacity={0.6}>
                —
              </text>
            );
          const h = v * k;
          const degrade = variable === 't' ? (v >= 0 ? 'url(#be-chaud)' : 'url(#be-froid)') : v >= 0 ? 'url(#be-humide)' : 'url(#be-sec)';
          return (
            <g key={c.cle}>
              {Math.abs(h) >= 1 ? <path d={barre(cx - largBarre / 2, largBarre, base, h)} fill={degrade} /> : null}
              <text
                x={cx}
                y={v >= 0 ? base - Math.max(h, 0) - 13 : base - h + tailleChiffre + 4}
                textAnchor="middle"
                fontSize={tailleChiffre}
                fontWeight={800}
                fill="#fff"
                stroke="#0a1f3a"
                strokeWidth={4}
                strokeOpacity={0.35}
                paintOrder="stroke"
                {...ajuste(variable === 't' ? fmtT(v) : fmtP(v), tailleChiffre, larg - 22)}
              >
                {variable === 't' ? fmtT(v) : fmtP(v)}
              </text>
            </g>
          );
        })}
        <line x1={X0 + 7} x2={X1 - 7} y1={base} y2={base} stroke="#fff" strokeWidth={3} strokeLinecap="round" />
      </g>
    );
  };

  const donneesTexte = (): CarteTexte | null => {
    const rubrique = (variable: 't' | 'pluie') => {
      const valeurs = colonnes.flatMap((c) => {
        const v = variable === 't' ? c.t : c.p;
        return v == null ? [] : [{ lieu: titreMois(c), valeur: v }];
      });
      return { nom: variable === 't' ? 'Écart de température' : 'Écart de pluie', unite: variable === 't' ? '°C' : '%', ecart: true, sens: 'plus hautes' as const, preposition: 'pour', classement: valeurs.sort((a, b) => b.valeur - a.valeur), stats: statsDe(valeurs.map((v) => v.valeur)) };
    };
    const rubriques = [rubrique('t'), rubrique('pluie')].filter((r) => r.classement.length);
    return rubriques.length ? { type: 'Prévisions saisonnières, écart à la normale', titre: 'Écarts à la normale', periode: sousTitre, zone: zone.nom, source: pied, rubriques } : null;
  };

  const formatExport = useFormatExport('origine');
  const exporter = async () => {
    if (!planche.current) return;
    setExportEnCours(true);
    try {
      await formatExport.exporter(planche.current, `ecarts-normale-${zone.id}-${periode.id === '3m' ? `3-mois-${source.id}` : `${periode.n}-semaines`}-${init}`, L, H);
    } finally {
      setExportEnCours(false);
    }
  };

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {PERIODES.map((p) => (
          <button key={p.id} type="button" className={bouton(p.id === periode.id)} aria-pressed={p.id === periode.id} disabled={!disponible(p)} onClick={() => setPeriodeId(p.id)}>
            {p.libelle}
          </button>
        ))}
      </div>
      {periode.mois && sources.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">Modèle</span>
          {sources.map((s) => (
            <button key={s.id} type="button" className={bouton(s.id === source.id)} aria-pressed={s.id === source.id} disabled={(s.zones[zone.id]?.length ?? 0) < 3} onClick={() => setSourceId(s.id)}>
              {s.nom}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {zones.length > 1
          ? zones.map((z) => (
              <button key={z.id} type="button" className={bouton(z.id === zone.id)} aria-pressed={z.id === zone.id} onClick={() => setZoneId(z.id)}>
                {z.nom}
              </button>
            ))
          : null}
        <label className="ml-2 flex items-center gap-2 text-sm font-medium">
          Logo
          <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className="rounded-lg border border-border bg-surface px-2 py-1.5">
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={exportEnCours}
          onClick={exporter}
          className="ml-auto rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50"
        >
          {exportEnCours ? 'Export…' : 'Exporter en JPG'}
        </button>
      </div>
      {formatExport.selecteur}
      <TexteSurCarte cible={planche} donnees={donneesTexte} />
      {formatExport.apercu(
<div ref={cadre} className="relative w-full overflow-hidden rounded-xl bg-[#0b2a4a]" style={{ aspectRatio: `${L} / ${H}` }}>
        <div
          ref={planche}
          className="absolute left-0 top-0"
          style={{
            width: L,
            height: H,
            transform: `scale(${reduction ?? 1})`,
            transformOrigin: 'top left',
            visibility: reduction === null ? 'hidden' : undefined,
          }}
        >
          <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} className="block" role="img" aria-label={`Écarts de pluie et de température à la normale, ${zone.nom}, ${sousTitre}`}>
            <defs>
              <linearGradient id="be-fond" x1="0" y1="0" x2="0.35" y2="1">
                <stop offset="0" stopColor="#0d3157" />
                <stop offset="1" stopColor="#081d36" />
              </linearGradient>
              <radialGradient id="be-halo" cx="0.18" cy="0.05" r="0.9">
                <stop offset="0" stopColor="#2f6fb0" stopOpacity={0.45} />
                <stop offset="1" stopColor="#2f6fb0" stopOpacity={0} />
              </radialGradient>
              <linearGradient id="be-humide" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#5fb0ff" />
                <stop offset="1" stopColor="#1f6fd6" />
              </linearGradient>
              <linearGradient id="be-sec" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#b8691d" />
                <stop offset="1" stopColor="#efad55" />
              </linearGradient>
              <linearGradient id="be-chaud" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ff5a4a" />
                <stop offset="1" stopColor="#c4161c" />
              </linearGradient>
              <linearGradient id="be-froid" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#1f5fc7" />
                <stop offset="1" stopColor="#62a8ff" />
              </linearGradient>
            </defs>
            <rect width={L} height={H} fill="url(#be-fond)" />
            <rect width={L} height={H} fill="url(#be-halo)" />
            <text x={40} y={66} fontSize={40} fontWeight={800} fill="#fff">
              Écarts à la normale · {zone.nom}
            </text>
            <text x={40} y={104} fontSize={24} fontWeight={600} fill="#cfe3ff" {...ajuste(majuscule(sousTitre), 24, logo?.fichier ? 990 : L - 80)}>
              {majuscule(sousTitre)}
            </text>
            {colonnes.map((c, i) => {
              const x = X0 + larg * i + 7;
              return (
                <g key={c.cle}>
                  <rect x={x} y={HAUT_COLONNES} width={larg - 14} height={BAS_COLONNES - HAUT_COLONNES} rx={12} fill="#ffffff" fillOpacity={0.06} stroke="#ffffff" strokeOpacity={0.14} />
                  <path
                    d={`M${x} ${HAUT_COLONNES + HAUT_ENTETE}V${HAUT_COLONNES + 12}Q${x} ${HAUT_COLONNES} ${x + 12} ${HAUT_COLONNES}H${x + larg - 26}Q${x + larg - 14} ${HAUT_COLONNES} ${x + larg - 14} ${HAUT_COLONNES + 12}V${HAUT_COLONNES + HAUT_ENTETE}Z`}
                    fill="#061529"
                    fillOpacity={0.75}
                  />
                  {periode.mois ? (
                    <text x={x + (larg - 14) / 2} y={HAUT_COLONNES + 44} textAnchor="middle" fontSize={tailleTitre} fontWeight={800} fill="#fff" {...ajuste(titreMois(c), tailleTitre, larg - 30)}>
                      {titreMois(c)}
                    </text>
                  ) : (
                    <>
                      <text x={x + (larg - 14) / 2} y={HAUT_COLONNES + 30} textAnchor="middle" fontSize={tailleTitre} fontWeight={800} fill="#fff" {...ajuste(c.titre, tailleTitre, larg - 30)}>
                        {c.titre}
                      </text>
                      <text
                        x={x + (larg - 14) / 2}
                        y={HAUT_COLONNES + 55}
                        textAnchor="middle"
                        fontSize={n <= 6 ? 17 : 15}
                        fontWeight={600}
                        fill="#cfe3ff"
                        {...ajuste(datesColonne(c), n <= 6 ? 17 : 15, larg - 26)}
                      >
                        {datesColonne(c)}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
            <line x1={24} x2={L - 24} y1={441} y2={441} stroke="#fff" strokeOpacity={0.18} strokeDasharray="6 6" />
            {rangee('pluie')}
            {rangee('t')}
            <text x={40} y={708} fontSize={15} fill="#fff" opacity={0.75} {...ajuste(`${pied} · tendance, pas une prévision jour par jour · www.alertes-meteo.com`, 15, L - 80)}>
              {pied} · tendance, pas une prévision jour par jour · www.alertes-meteo.com
            </text>
          </svg>
          {logo?.fichier ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo.fichier}
              alt=""
              className="absolute"
              style={{
                right: 34,
                top: 22,
                height: 84,
                background: logo.fondBlanc === false ? 'transparent' : '#fff',
                borderRadius: 8,
                padding: logo.fondBlanc === false ? 0 : 4,
              }}
            />
          ) : null}
        </div>
      </div>
)}
      <p className="text-xs text-muted">
        Écart à la normale moyen sur la zone : pluie en % de la normale, température en °C. Les barres de chaque rangée sont à la même échelle ; l’échelle change d’un graphique à l’autre.
        {periode.mois && source.id !== 'cfsv2' && source.id !== 'nasa'
          ? ' Prévisions saisonnières du Copernicus Climate Change Service (C3S), licence CC-BY : contient des informations modifiées du C3S ; normale = moyenne des rétroprévisions 1993-2016 du modèle.'
          : ''}
      </p>
    </div>
  );
}
