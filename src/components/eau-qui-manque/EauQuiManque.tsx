'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import CarteEau, { FOND } from './CarteEau';
import TexteSurCarte from '@/components/carte-meteo/TexteSurCarte';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import { chargerContours, type Contour } from '@/lib/records-temperature/contours';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { REGION_PAR_DEPARTEMENT, appartientARegion } from '@/lib/carte-meteo/regions-fr';
import OptionsZonesFrance from '@/components/carte-meteo/OptionsZonesFrance';
import type { CarteTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { arretesDuDepartement, chargerContoursCommunes, type ContourCommune } from '@/lib/eau-qui-manque/geometrie';
import {
  ABSENTE,
  CLASSES_FIXES,
  DEBUT_FIABLE,
  FUSION,
  INDICATEUR,
  MENTION_EAU,
  NIVEAUX,
  PARTAGEE_SOU,
  PARTAGEE_SUP,
  PARTIELLE_SOU,
  PARTIELLE_SUP,
  RATTACHEMENT,
  RATTACHEMENT_PARTIEL,
  RESSOURCES,
  SEUILS,
  anDe,
  calculerTout,
  classesAdaptees,
  dateLongue,
  isoDe,
  jourDe,
  niveauxJournaliers,
  nombre,
  plages,
  pourcent,
  synthese,
  type DonneesEau,
  type IdRessource,
  type IdSeuil,
  type ResultatCommune,
} from '@/lib/eau-qui-manque/restrictions';

const TITRE_DEFAUT = 'L’eau qui manque';
const TAILLES = { origine: [1040, 1300], '4x5': [1080, 1350], print: [1080, 1350], '16x9': [1920, 1080], '9x16': [1080, 1920] } as const;
const nomDep = (code: string) => DEPARTEMENTS_FR[code] ?? code;
const listeFr = (t: string[]) => (t.length < 2 ? t.join('') : `${t.slice(0, -1).join(', ')} et ${t[t.length - 1]}`);
const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
type Colonne = 'code' | 'nom' | 'dep' | 'jours' | 'part' | 'couverture' | 'population';

function Apercu({ largeur, hauteur, children }: { largeur: number; hauteur: number; children: ReactNode }) {
  const cadre = useRef<HTMLDivElement>(null);
  const [echelle, setEchelle] = useState(0);
  useEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const mesurer = () => setEchelle(el.clientWidth / largeur);
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, [largeur]);
  return (
    <div ref={cadre} style={{ width: '100%', maxWidth: `min(100%, calc(86vh * ${largeur / hauteur}))`, aspectRatio: `${largeur} / ${hauteur}`, margin: '0 auto', position: 'relative', overflow: 'hidden', borderRadius: 8, boxShadow: '0 1px 6px rgba(0,0,0,0.18)', background: FOND }}>
      {echelle > 0 && <div style={{ position: 'absolute', left: 0, top: 0, width: largeur, height: hauteur, transform: `scale(${echelle})`, transformOrigin: '0 0' }}>{children}</div>}
    </div>
  );
}

/** Calendrier des niveaux d'une commune : une ligne par année, un carré par jour. */
function CalendrierNiveaux({ donnees, code, a, b, ressources }: { donnees: DonneesEau; code: string; a: number; b: number; ressources: IdRessource[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const l = donnees.communes[code];
  const an0 = anDe(a);
  const an1 = anDe(b - 1);
  const c = 3;
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !l) return;
    const listes = ressources.map((r) => {
      const i = l[2 + RESSOURCES.findIndex((x) => x.id === r)] as number;
      return i < 0 ? [] : plages(donnees.sequences[r][i]);
    });
    const R = 2;
    cv.width = (40 + 366 * c) * R;
    cv.height = (an1 - an0 + 1) * (c * 3 + 2) * R + 4;
    const ctx = cv.getContext('2d')!;
    ctx.scale(R, R);
    ctx.font = '10px system-ui';
    ctx.textBaseline = 'middle';
    const debutDep = donnees.debutDepartements[l[1]] ?? 0;
    const debutAEP = jourDe(donnees.debutEauPotable);
    const dernier = jourDe(donnees.dernierJour);
    for (let an = an0; an <= an1; an++) {
      const j0 = jourDe(`${an}-01-01`);
      const j1 = jourDe(`${an + 1}-01-01`);
      const niv = niveauxJournaliers(listes, j0, j1);
      const y = (an - an0) * (c * 3 + 2);
      ctx.fillStyle = '#333';
      ctx.fillText(String(an), 0, y + (c * 3) / 2);
      for (let j = j0; j < j1; j++) {
        const x = 40 + (j - j0) * c;
        const hors = j < a || j >= b;
        const nonDoc = j < debutDep || j > dernier || (ressources.length === 1 && ressources[0] === 'AEP' && j < debutAEP);
        ctx.fillStyle = nonDoc ? '#c9c6c0' : niv[j - j0] ? NIVEAUX[niv[j - j0] - 1].couleur : '#eef3e6';
        ctx.globalAlpha = hors ? 0.25 : 1;
        ctx.fillRect(x, y, c - 0.4, c * 3);
      }
      ctx.globalAlpha = 1;
    }
  }, [donnees, l, a, b, an0, an1, ressources]);
  return <canvas ref={ref} style={{ width: 40 + 366 * c, maxWidth: '100%', height: 'auto', display: 'block' }} />;
}

export default function EauQuiManque() {
  const [donnees, setDonnees] = useState<DonneesEau | null>(null);
  const [contoursFrance, setContoursFrance] = useState<ContourCommune[] | null>(null);
  const [contoursDep, setContoursDep] = useState<ContourCommune[] | null>(null);
  const [departements, setDepartements] = useState<Contour[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [debut, setDebut] = useState(DEBUT_FIABLE);
  const [fin, setFin] = useState('');
  const [seuil, setSeuil] = useState<IdSeuil>('alerte');
  const [ressources, setRessources] = useState<IdRessource[]>(['SUP', 'SOU', 'AEP']);
  const [region, setRegion] = useState('');
  const [dep, setDep] = useState('');
  const [echelle, setEchelle] = useState<'auto' | 'fixe' | 'adaptee'>('auto');
  const [signalerPartiel, setSignalerPartiel] = useState<boolean | null>(null);
  const [titre, setTitre] = useState(TITRE_DEFAUT);
  const [sousTitreLibre, setSousTitreLibre] = useState<string | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [filtre, setFiltre] = useState('');
  const [tri, setTri] = useState<{ col: Colonne; desc: boolean }>({ col: 'jours', desc: true });
  const [nbLignes, setNbLignes] = useState(100);
  const [exportEnCours, setExportEnCours] = useState(false);
  const carteRef = useRef<HTMLDivElement>(null);
  const formatExport = useFormatExport('origine', { note: 'L’aperçu est dessiné au format choisi : l’image exportée est identique, à la résolution du format.' });
  const origine = formatExport.format === '16x9' && !formatExport.en16x9;
  const [W, H] = TAILLES[origine ? 'origine' : formatExport.format];

  useEffect(() => {
    Promise.all([
      fetch('/climat/eau-qui-manque/donnees.json').then((r) => {
        if (!r.ok) throw new Error(`données VigiEau : HTTP ${r.status}`);
        return r.json() as Promise<DonneesEau>;
      }),
      chargerContoursCommunes(),
      chargerContours(),
    ])
      .then(([d, cf, deps]) => {
        setDonnees(d);
        setContoursFrance(cf);
        setDepartements(deps);
        setFin(d.dernierJour);
      })
      .catch((e: Error) => setErreur(e.message));
  }, []);
  useEffect(() => {
    if (!dep) {
      setContoursDep(null);
      return;
    }
    let actif = true;
    chargerContoursCommunes(dep)
      .then((c) => actif && setContoursDep(c))
      .catch((e: Error) => setErreur(e.message));
    return () => {
      actif = false;
    };
  }, [dep]);

  const a = jourDe(debut);
  const b = fin ? jourDe(fin) + 1 : a + 1;
  const periodeValide = !!donnees && !!fin && b > a;
  const codesTous = useMemo(() => (donnees ? Object.keys(donnees.communes) : []), [donnees]);
  const codesZone = useMemo(() => (dep ? codesTous.filter((c) => donnees!.communes[c][1] === dep) : region ? codesTous.filter((c) => appartientARegion(donnees!.communes[c][1], region)) : codesTous), [codesTous, region, dep, donnees]);
  const zone = useMemo(() => new Set(codesZone), [codesZone]);
  const nomZone = dep ? `${nomDep(dep)} (${dep})` : region || 'France métropolitaine';

  const reglage = useMemo(() => ({ a, b, seuil, ressources }), [a, b, seuil, ressources]);
  const resultats = useMemo(() => (periodeValide && ressources.length ? calculerTout(donnees!, codesZone, reglage) : []), [donnees, codesZone, reglage, periodeValide, ressources.length]);
  const parCode = useMemo(() => new Map(resultats.map((r) => [r.code, r])), [resultats]);
  const synth = useMemo(() => (donnees ? synthese(donnees, resultats) : null), [donnees, resultats]);

  const jours = b - a;
  const adaptee = echelle === 'adaptee' || (echelle === 'auto' && jours < 5 * 365);
  const bornes = useMemo(() => (adaptee ? classesAdaptees(jours) : CLASSES_FIXES), [adaptee, jours]);
  const partielVisible = signalerPartiel ?? !!(region || dep);
  const seuilInfo = SEUILS.find((s) => s.id === seuil)!;
  const libRes = ressources.length === 3 ? 'toutes ressources, niveau maximal quotidien' : listeFr(RESSOURCES.filter((r) => ressources.includes(r.id)).map((r) => r.court));
  const datesTexte = `du ${dateLongue(debut)} au ${fin ? dateLongue(fin) : '…'}`;
  const sousTitreAuto = `Nombre de jours sous restriction d’eau de niveau ${seuilInfo.court}, commune par commune, ${datesTexte}. ${MENTION_EAU}`;
  const sousTitre = sousTitreLibre ?? sousTitreAuto;
  const titreLegende = `Jours sous restriction ${seuilInfo.court}, ${debut.slice(0, 4) === fin.slice(0, 4) ? debut.slice(0, 4) : `${debut.slice(0, 4)}-${fin.slice(0, 4)}`}`;
  const avantFiable = debut < DEBUT_FIABLE;
  const aepManquante = ressources.includes('AEP') && donnees && debut < donnees.debutEauPotable;
  const mentions = donnees
    ? `Sources : ${donnees.source}, mise à jour du ${dateLongue(donnees.miseAJour)} ; ${donnees.referentiel}. Période : ${datesTexte}${avantFiable ? ' (archives incomplètes avant 2017)' : ''}. Seuil : ${seuilInfo.court}. Ressources : ${libRes}${aepManquante ? ` ; eau potable documentée seulement depuis le ${dateLongue(donnees.debutEauPotable)}` : ''}. Chaque jour compte une fois. ${RATTACHEMENT} ${MENTION_EAU} ${INDICATEUR}`
    : '';

  // ——— Recherche d'une commune ———
  const index = useMemo(() => (donnees ? codesTous.map((c) => ({ code: c, nom: donnees.communes[c][0], cle: sansAccents(donnees.communes[c][0]) })) : []), [donnees, codesTous]);
  const proposees = useMemo(() => {
    const q = sansAccents(recherche.trim());
    if (q.length < 2) return [];
    return index.filter((x) => x.cle.startsWith(q) || x.code === q).slice(0, 12);
  }, [recherche, index]);
  function choisirCommune(code: string) {
    const d = donnees!.communes[code][1];
    setRegion(REGION_PAR_DEPARTEMENT[d] ?? '');
    setDep(d);
    setSelection(code);
    setRecherche('');
  }

  // ——— Tableau ———
  const lignes = useMemo(() => {
    if (!donnees) return [];
    const q = sansAccents(filtre.trim());
    const val = (r: ResultatCommune, c: Colonne): number | string => {
      const l = donnees.communes[r.code];
      if (c === 'code') return r.code;
      if (c === 'nom') return l[0];
      if (c === 'dep') return l[1];
      if (c === 'jours') return r.jours ?? -1;
      if (c === 'part') return r.jours === null ? -1 : r.jours / r.documentes;
      if (c === 'couverture') return r.documentes / r.periode;
      return l[6] ?? -1;
    };
    return resultats
      .filter((r) => !q || sansAccents(donnees.communes[r.code][0]).includes(q) || r.code.startsWith(q))
      .sort((x, y) => {
        const p = val(x, tri.col);
        const s = val(y, tri.col);
        const c = typeof p === 'number' && typeof s === 'number' ? p - s : String(p).localeCompare(String(s), 'fr');
        return (tri.desc ? -c : c) || x.code.localeCompare(y.code);
      });
  }, [resultats, tri, filtre, donnees]);

  function exporterCsv() {
    if (!donnees) return;
    const meta = [
      `# ${titre}`,
      `# Sources : ${donnees.source} (${donnees.licence}), mise à jour du ${donnees.miseAJour} ; ${donnees.referentiel}`,
      `# Zone : ${nomZone} ; période : ${debut} au ${fin} (${jours} jours) ; seuil : ${seuilInfo.libelle} ; ressources : ${libRes}`,
      `# ${RATTACHEMENT}`,
      `# ${MENTION_EAU} ${INDICATEUR}`,
      '# jours vide : aucune donnée documentée sur la période (ce n’est pas zéro jour).',
    ];
    const entete = ['code_insee_2026', 'commune', 'departement', 'jours_restriction', 'jours_documentes', 'jours_periode', 'part_jours_documentes_pct', 'population', 'superficie_km2', 'rattachement_partiel', 'anciens_codes'];
    const corps = lignes.map((r) => {
      const l = donnees.communes[r.code];
      return [r.code, l[0], l[1], r.jours ?? '', r.documentes, r.periode, r.jours === null ? '' : String(Math.round((r.jours / r.documentes) * 1000) / 10).replace('.', ','), l[6] ?? '', l[7] === null ? '' : String(l[7]).replace('.', ','), r.drapeaux & RATTACHEMENT_PARTIEL ? 'oui' : 'non', Array.isArray(l[8]) ? l[8].join(' ') : '']
        .map((c) => (/[;"\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c)))
        .join(';');
    });
    const blob = new Blob(['﻿' + [...meta, entete.join(';'), ...corps].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(blob);
    lien.download = `eau-qui-manque-${sansAccents(dep || region || 'france').replace(/[^a-z0-9]+/g, '-')}-${debut}-${fin}.csv`;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 2000);
  }

  async function exporterImage() {
    if (!carteRef.current) return;
    setExportEnCours(true);
    try {
      await formatExport.exporter(carteRef.current, `eau-qui-manque-${sansAccents(dep || region || 'france').replace(/[^a-z0-9]+/g, '-')}-${debut}-${fin}`, W, H, FOND);
    } finally {
      setExportEnCours(false);
    }
  }

  // ——— Textes (résultats calculés uniquement ; aucune interdiction déduite du niveau) ———
  function texteCalcule(): string | null {
    if (!synth || !donnees || !synth.documentees) return null;
    const p: string[] = [];
    p.push(`${titre} : ${nomZone}, ${datesTexte} (${nombre(jours)} jours), niveau ${seuilInfo.court}, ${libRes}.`);
    if (synth.medianeCommunes !== null) p.push(`La moitié des communes documentées a passé au moins ${nombre(synth.medianeCommunes)} jours sous restriction à ce niveau.`);
    p.push(`${pourcent(synth.partCommunes)} des communes documentées ont connu au moins un jour de restriction${synth.partPopulation !== null ? `, soit ${pourcent(synth.partPopulation)} de leur population` : ''}${synth.partSurface !== null ? ` et ${pourcent(synth.partSurface)} de leur superficie` : ''}.`);
    if (synth.medianePopulation !== null) p.push(`Médiane pondérée par la population : ${nombre(synth.medianePopulation)} jours ; par la superficie : ${nombre(synth.medianeSurface ?? 0)} jours.`);
    if (synth.max) p.push(`Durée la plus longue : ${nombre(synth.max.jours)} jours à ${donnees.communes[synth.max.code][0]} (${donnees.communes[synth.max.code][1]}).`);
    p.push(`Données : ${pourcent(synth.couverture)} des jours-communes documentés${synth.absentes ? `, ${nombre(synth.absentes)} commune${synth.absentes > 1 ? 's' : ''} sans donnée` : ''}.`);
    if (synth.partagees) p.push(`${nombre(synth.partagees)} communes ne sont rattachées qu’en partie à une zone d’alerte : la restriction peut n’en concerner qu’une partie.`);
    p.push(`Source : VigiEau, mise à jour du ${dateLongue(donnees.miseAJour)}. ${MENTION_EAU} ${INDICATEUR}`);
    return p.join('\n');
  }

  function donneesIA(): CarteTexte | null {
    if (!synth || !donnees || !synth.documentees) return null;
    const top = [...resultats].filter((r) => r.jours !== null).sort((x, y) => y.jours! - x.jours!).slice(0, 8);
    const rubriques: RubriqueTexte[] = [
      {
        nom: `Jours sous restriction ${seuilInfo.court}`,
        unite: 'jours',
        sens: 'plus hautes',
        classement: top.map((r) => ({ lieu: donnees.communes[r.code][0], departement: donnees.communes[r.code][1], valeur: r.jours! })),
        stats: { nombre: synth.documentees, min: 0, max: synth.max?.jours ?? 0, moyenne: synth.medianeCommunes ?? 0 },
      },
      {
        nom: 'Statistiques de la zone (médianes et parts concernées)',
        unite: '',
        sens: 'plus hautes',
        preposition: 'pour',
        classement: [
          { lieu: 'médiane des communes (jours)', valeur: synth.medianeCommunes ?? 0 },
          { lieu: 'médiane pondérée par la population (jours)', valeur: synth.medianePopulation ?? 0 },
          { lieu: 'médiane pondérée par la superficie (jours)', valeur: synth.medianeSurface ?? 0 },
          { lieu: 'part des communes concernées (%)', valeur: Math.round(synth.partCommunes * 1000) / 10 },
          { lieu: 'part de la population concernée (%)', valeur: Math.round((synth.partPopulation ?? 0) * 1000) / 10 },
          { lieu: 'jours documentés (%)', valeur: Math.round(synth.couverture * 1000) / 10 },
        ],
      },
    ];
    return {
      type: `bilan historique des restrictions administratives d’usage de l’eau (arrêtés préfectoraux de sécheresse) ; nombre de jours où le niveau ${seuilInfo.court} s’appliquait. Ce n’est ni le déficit de pluie, ni le volume d’eau manquant ; ne pas en déduire d’interdictions précises, qui varient selon les arrêtés.`,
      titre,
      periode: datesTexte,
      zone: nomZone,
      source: `VigiEau (ministère de la Transition écologique), mise à jour du ${dateLongue(donnees.miseAJour)}`,
      rubriques,
    };
  }

  // Mémorisée : une nouvelle liste à chaque rendu ferait redessiner toute la carte (à chaque lettre du titre, par exemple).
  const departementsCarte = useMemo(
    () => (dep ? departements.filter((d) => d.code === dep) : region ? departements.filter((d) => appartientARegion(d.code, region)) : departements),
    [departements, dep, region],
  );

  // ——— Rendu ———
  if (erreur) return <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">Les données n’ont pas pu être chargées ({erreur}).</p>;
  if (!donnees || !contoursFrance || !synth) return <p className="text-sm text-muted">Chargement des données VigiEau et des contours des communes (quelques secondes)…</p>;

  const champ = 'mt-1 block w-full rounded-md border border-border bg-surface p-1.5 text-sm';
  const dernier = donnees.dernierJour;
  const anDernier = Number(dernier.slice(0, 4));
  const raccourci = (libelle: string, d: string, f: string) => (
    <button type="button" className={`rounded-md border px-2 py-1 text-xs ${debut === d && fin === f ? 'border-primary bg-primary text-white' : 'border-border'}`} onClick={() => { setDebut(d); setFin(f); }}>
      {libelle}
    </button>
  );
  const moins5 = isoDe(jourDe(dernier) - 5 * 365 - 1 + 1);
  const depsRegion = Object.keys(DEPARTEMENTS_FR).filter((c) => c !== '99' && (!region || appartientARegion(c, region)) && donnees.debutDepartements[c] !== undefined).sort();
  const contoursCarte = dep && contoursDep ? contoursDep : contoursFrance;
  const detail = selection ? parCode.get(selection) ?? null : null;
  const ligneDetail = selection ? donnees.communes[selection] : null;
  const enTete = (col: Colonne, libelle: string) => (
    <th key={col} scope="col" className="cursor-pointer select-none whitespace-nowrap px-1.5 py-1 text-left font-semibold hover:underline" aria-sort={tri.col === col ? (tri.desc ? 'descending' : 'ascending') : 'none'} onClick={() => setTri((t) => ({ col, desc: t.col === col ? !t.desc : col !== 'nom' && col !== 'code' && col !== 'dep' }))}>
      {libelle}
      {tri.col === col ? (tri.desc ? ' ▼' : ' ▲') : ''}
    </th>
  );
  const parAn = detail && ligneDetail && detail.jours !== null
    ? Array.from({ length: anDe(b - 1) - anDe(a) + 1 }, (_, k) => {
        const an = anDe(a) + k;
        const x = Math.max(a, jourDe(`${an}-01-01`));
        const y = Math.min(b, jourDe(`${an + 1}-01-01`));
        const r = calculerTout(donnees, [selection!], { a: x, b: y, seuil, ressources })[0];
        return { an, jours: r.jours, documentes: r.documentes, periode: y - x };
      })
    : [];
  const arretes = dep && selection ? (arretesDuDepartement(dep) ?? []).filter(([d0, d1, niv]) => niv >= seuilInfo.min && d0 <= (fin || dernier) && (d1 ?? dernier) >= debut) : [];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <strong>Ce que mesure la carte.</strong> {INDICATEUR} Les données viennent des arrêtés saisis dans VigiEau : {MENTION_EAU.toLowerCase()}
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
        <fieldset>
          <legend className="text-sm font-semibold">Période</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <label className="text-xs">
              Du
              <input type="date" className={champ} min={donnees.origine} max={dernier} value={debut} onChange={(e) => e.target.value && setDebut(e.target.value)} />
            </label>
            <label className="text-xs">
              Au
              <input type="date" className={champ} min={donnees.origine} max={dernier} value={fin} onChange={(e) => e.target.value && setFin(e.target.value)} />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {raccourci(`Depuis 2017`, DEBUT_FIABLE, dernier)}
            {raccourci('5 dernières années', moins5, dernier)}
            {raccourci('Toutes les archives', donnees.origine, dernier)}
            <select aria-label="Année" className="rounded-md border border-border bg-surface px-1 text-xs" value={debut.endsWith('-01-01') && (fin === `${debut.slice(0, 4)}-12-31` || (fin === dernier && debut.slice(0, 4) === String(anDernier))) ? debut.slice(0, 4) : ''} onChange={(e) => { const an = e.target.value; if (!an) return; setDebut(`${an}-01-01`); setFin(Number(an) === anDernier ? dernier : `${an}-12-31`); }}>
              <option value="">Une année…</option>
              {Array.from({ length: anDernier - 2011 }, (_, k) => anDernier - k).map((an) => <option key={an}>{an}</option>)}
            </select>
          </div>
          {!periodeValide && <p className="mt-1 text-xs text-red-700">La date de fin doit suivre la date de début.</p>}
          {avantFiable && <p className="mt-1 text-xs text-amber-800">Avant 2017, les archives sont incomplètes : les jours des départements non encore couverts sont comptés comme non documentés (hachures).</p>}
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Seuil</legend>
          {SEUILS.map((s) => (
            <label key={s.id} className="mt-1 flex items-center gap-2 text-sm">
              <input type="radio" name="seuil" checked={seuil === s.id} onChange={() => setSeuil(s.id)} />
              {s.libelle}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Ressources</legend>
          <label className="mt-1 flex items-center gap-2 text-sm">
            <input type="radio" name="res" checked={ressources.length === 3} onChange={() => setRessources(['SUP', 'SOU', 'AEP'])} />
            Toutes ressources : niveau maximal quotidien
          </label>
          {RESSOURCES.map((r) => (
            <label key={r.id} className="mt-1 flex items-center gap-2 text-sm">
              <input type="radio" name="res" checked={ressources.length === 1 && ressources[0] === r.id} onChange={() => setRessources([r.id])} />
              {r.libelle} seulement
            </label>
          ))}
          {aepManquante && <p className="mt-1 text-xs text-amber-800">Eau potable : documentée seulement depuis le {dateLongue(donnees.debutEauPotable)}.</p>}
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Zone</legend>
          <select aria-label="Région" className={champ} value={region} onChange={(e) => { setRegion(e.target.value); setDep(''); setSelection(null); }}>
            <option value="">France métropolitaine</option>
            <OptionsZonesFrance grandesZones="reg" />
          </select>
          <select aria-label="Département" className={champ} value={dep} onChange={(e) => { setDep(e.target.value); setSelection(null); }}>
            <option value="">{region ? 'Toute la région' : 'Tous les départements'}</option>
            {depsRegion.map((c) => <option key={c} value={c}>{c} · {nomDep(c)}</option>)}
          </select>
          <div className="relative">
            <input aria-label="Rechercher une commune" placeholder="Rechercher une commune…" className={champ} value={recherche} onChange={(e) => setRecherche(e.target.value)} />
            {proposees.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-surface text-sm shadow">
                {proposees.map((x) => (
                  <li key={x.code}>
                    <button type="button" className="w-full px-2 py-1 text-left hover:bg-black/5" onClick={() => choisirCommune(x.code)}>
                      {x.nom} <span className="text-muted">({donnees.communes[x.code][1]})</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="text-sm font-semibold">Échelle et affichage</legend>
          <div className="mt-1 flex flex-wrap gap-3 text-sm">
            {(
              [
                ['auto', 'Automatique'],
                ['fixe', 'Classes fixes (0 à 1 500 jours et plus)'],
                ['adaptee', 'Adaptée à la période'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="flex items-center gap-1">
                <input type="radio" name="echelle" checked={echelle === k} onChange={() => setEchelle(k)} />
                {l}
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">Automatique : classes fixes à partir de 5 ans, échelle adaptée (signalée dans la légende) en dessous.</p>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={partielVisible} onChange={(e) => setSignalerPartiel(e.target.checked)} />
            Rayer les communes qu’une restriction peut ne concerner qu’en partie
          </label>
        </fieldset>
        <label className="text-sm font-semibold">
          Titre
          <input className={champ} value={titre} maxLength={60} onChange={(e) => setTitre(e.target.value)} />
        </label>
        <label className="text-sm font-semibold">
          Sous-titre{' '}
          {sousTitreLibre !== null && (
            <button type="button" className="text-xs font-normal text-muted underline" onClick={() => setSousTitreLibre(null)}>
              (automatique)
            </button>
          )}
          <input className={champ} value={sousTitre} maxLength={240} onChange={(e) => setSousTitreLibre(e.target.value)} />
        </label>
      </div>

      {formatExport.selecteur}

      {dep && !contoursDep ? (
        <p className="text-sm text-muted">Chargement des contours détaillés du département…</p>
      ) : (
        <Apercu largeur={W} hauteur={H}>
          <CarteEau
            ref={carteRef}
            largeur={W}
            hauteur={H}
            communes={contoursCarte}
            resultats={parCode}
            zone={zone}
            departements={departementsCarte}
            bornes={bornes}
            echelleAdaptee={adaptee}
            titre={titre}
            sousTitre={sousTitre}
            titreLegende={titreLegende}
            synthese={synth}
            mentions={mentions}
            signalerPartiel={partielVisible}
            vueDepartement={!!dep}
            selection={selection}
            onSelection={setSelection}
          />
        </Apercu>
      )}

      <div className="flex flex-wrap items-start gap-2">
        <button type="button" disabled={exportEnCours || !periodeValide} onClick={exporterImage} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {exportEnCours ? 'Export…' : 'Exporter en JPG'}
        </button>
        <button type="button" onClick={exporterCsv} disabled={!periodeValide} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">
          Exporter le tableau (CSV)
        </button>
        <div className="w-full">
          <TexteSurCarte cible={carteRef} donnees={donneesIA} redacteur={async () => texteCalcule()} />
        </div>
      </div>
      <p className="text-xs text-muted">Cliquez sur une commune de la carte (ou une ligne du tableau) pour son détail. Données mises à jour le {dateLongue(donnees.miseAJour)}, dernier jour disponible : {dateLongue(dernier)}.</p>

      {detail && ligneDetail && (
        <section className="rounded-xl border border-border bg-surface p-4" aria-labelledby="detail-commune">
          <div className="flex items-start justify-between gap-3">
            <h2 id="detail-commune" className="text-lg font-bold">
              {ligneDetail[0]} ({detail.code}, {nomDep(ligneDetail[1])})
            </h2>
            <button type="button" className="text-sm text-muted underline" onClick={() => setSelection(null)}>
              Fermer
            </button>
          </div>
          {detail.jours === null ? (
            <p className="mt-1 text-sm">Aucune donnée documentée sur la période : ce n’est pas « zéro jour ».</p>
          ) : (
            <p className="mt-1 text-sm">
              <strong>{nombre(detail.jours)} jours</strong> sous restriction {seuilInfo.court} ({libRes}), sur {nombre(detail.documentes)} jours documentés ({pourcent(detail.documentes / detail.periode)} des {nombre(detail.periode)} jours de la période), soit{' '}
              {pourcent(detail.jours / detail.documentes)} des jours documentés.
              {detail.ressourcesManquantes.length ? ` Eau potable non documentée avant le ${dateLongue(donnees.debutEauPotable)}.` : ''}
            </p>
          )}
          {detail.drapeaux & (RATTACHEMENT_PARTIEL | FUSION) ? (
            <ul className="mt-2 list-disc pl-6 text-sm text-amber-900">
              {detail.drapeaux & (PARTAGEE_SUP | PARTAGEE_SOU) ? (
                <li>
                  Commune partagée entre plusieurs zones d’alerte (
                  {Object.entries(donnees.partages[detail.code] ?? {})
                    .map(([t, parts]) => `${t === 'SUP' ? 'eaux superficielles' : 'eaux souterraines'} : ${parts!.map((x) => pourcent(x)).join(' / ')} de la surface`)
                    .join(' ; ')}
                  ) : le niveau retenu est le plus élevé ; la restriction peut ne concerner qu’une partie de la commune.
                </li>
              ) : null}
              {detail.drapeaux & (PARTIELLE_SUP | PARTIELLE_SOU) ? (
                <li>
                  Commune couverte en partie seulement par les zones d’alerte (
                  {(['SUP', 'SOU'] as const)
                    .filter((t) => detail.drapeaux & (t === 'SUP' ? PARTIELLE_SUP : PARTIELLE_SOU))
                    .map((t) => `${t === 'SUP' ? 'eaux superficielles' : 'eaux souterraines'} : ${pourcent(donnees.couvertures[detail.code]?.[t] ?? 0)}`)
                    .join(' ; ')}
                  ).
                </li>
              ) : null}
              {detail.drapeaux & FUSION ? <li>Commune nouvelle : niveau le plus élevé de ses anciennes communes ({(ligneDetail[8] || []).join(', ')}).</li> : null}
            </ul>
          ) : null}
          {parAn.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">Jours sous restriction par année</h3>
              <div className="mt-1 flex items-end gap-1 overflow-x-auto" style={{ height: 150 }}>
                {parAn.map((x) => {
                  const max = Math.max(1, ...parAn.map((y) => y.periode));
                  return (
                    <div key={x.an} className="flex w-10 shrink-0 flex-col items-center justify-end text-[10px]" title={`${x.an} : ${x.jours ?? '–'} jours sur ${x.documentes} documentés`}>
                      <span className="font-semibold">{x.jours ?? '–'}</span>
                      <div style={{ height: x.jours ? (x.jours / max) * 100 : 0, width: 22, background: '#A76E35' }} />
                      <div style={{ height: 3, width: 22, background: x.documentes < x.periode ? '#c9c6c0' : '#e8dcc4' }} />
                      <span>{x.an}</span>
                    </div>
                  );
                })}
              </div>
              <h3 className="mt-4 text-sm font-semibold">Calendrier des niveaux (toutes ressources choisies, niveau maximal du jour)</h3>
              <div className="mt-1 flex flex-wrap gap-3 text-xs">
                {NIVEAUX.map((n) => (
                  <span key={n.id} className="flex items-center gap-1">
                    <span style={{ width: 12, height: 12, background: n.couleur, display: 'inline-block' }} />
                    {n.libelle}
                  </span>
                ))}
                <span className="flex items-center gap-1">
                  <span style={{ width: 12, height: 12, background: '#eef3e6', display: 'inline-block' }} />
                  aucune restriction
                </span>
                <span className="flex items-center gap-1">
                  <span style={{ width: 12, height: 12, background: '#c9c6c0', display: 'inline-block' }} />
                  non documenté
                </span>
              </div>
              <div className="mt-2 overflow-x-auto">
                <CalendrierNiveaux donnees={donnees} code={detail.code} a={a} b={b} ressources={ressources} />
              </div>
            </>
          )}
          <h3 className="mt-4 text-sm font-semibold">Sources</h3>
          <ul className="mt-1 list-disc pl-6 text-sm">
            <li>
              <a className="underline" href={donnees.url} target="_blank" rel="noopener noreferrer">
                Données VigiEau sur data.gouv.fr
              </a>{' '}
              (historique des restrictions par commune, arrêtés).
            </li>
            <li>
              <a className="underline" href="https://vigieau.gouv.fr/" target="_blank" rel="noopener noreferrer">
                VigiEau
              </a>{' '}
              : restrictions en vigueur aujourd’hui et détail des usages concernés.
            </li>
            {dep && arretes.length > 0 && (
              <li>
                Arrêtés du département de niveau {seuilInfo.court} sur la période ({arretes.length}, dont ceux qui ne concernent pas cette commune) :
                <ul className="mt-1 max-h-48 list-none overflow-auto pl-0 text-xs">
                  {arretes
                    .slice()
                    .reverse()
                    .slice(0, 60)
                    .map(([d0, d1, niv, num, pdf], i) => (
                      <li key={i}>
                        {d0} → {d1 ?? 'en cours'} · {NIVEAUX[niv - 1]?.libelle ?? '–'} max ·{' '}
                        {pdf ? (
                          <a className="underline" href={pdf} target="_blank" rel="noopener noreferrer">
                            {num || 'arrêté'} (PDF)
                          </a>
                        ) : (
                          `${num || 'arrêté'} (PDF non disponible)`
                        )}
                      </li>
                    ))}
                </ul>
              </li>
            )}
          </ul>
        </section>
      )}

      <section aria-labelledby="stats-eau">
        <h2 id="stats-eau" className="text-xl font-bold">
          Statistiques · {nomZone}
        </h2>
        <p className="mt-1 text-sm text-muted">
          Statistiques par commune (chaque commune compte une fois) et pondérées par la population ou la superficie (une grande commune pèse davantage). Seules les communes documentées entrent dans les
          médianes et les parts.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              ['Médiane des communes', synth.medianeCommunes === null ? '–' : `${nombre(synth.medianeCommunes)} j`],
              ['Médiane pondérée par la population', synth.medianePopulation === null ? '–' : `${nombre(synth.medianePopulation)} j`],
              ['Médiane pondérée par la superficie', synth.medianeSurface === null ? '–' : `${nombre(synth.medianeSurface)} j`],
              ['Communes concernées (≥ 1 jour)', `${nombre(synth.concernees)} · ${pourcent(synth.partCommunes)}`],
              ['Population concernée', synth.partPopulation === null ? '–' : pourcent(synth.partPopulation)],
              ['Superficie concernée', synth.partSurface === null ? '–' : pourcent(synth.partSurface)],
              ['Couverture des données', pourcent(synth.couverture, 1)],
              ['Communes sans donnée', nombre(synth.absentes)],
              ['Communes documentées en partie', nombre(synth.partielles)],
              ['Rattachement partiel possible', nombre(synth.partagees)],
              ['Maximum', synth.max ? `${nombre(synth.max.jours)} j · ${donnees.communes[synth.max.code][0]}` : '–'],
              ['Contrôle : cumuls > jours documentés', String(synth.depassements)],
            ] as const
          ).map(([l, v]) => (
            <div key={l} className="rounded-lg border border-border p-2">
              <div className="text-xs text-muted">{l}</div>
              <div className="text-lg font-extrabold tabular-nums">{v}</div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="tableau-eau">
        <h2 id="tableau-eau" className="text-xl font-bold">
          Tableau comparatif
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <input placeholder="Filtrer (nom ou code)…" className="rounded-md border border-border bg-surface p-1.5" value={filtre} onChange={(e) => { setFiltre(e.target.value); setNbLignes(100); }} />
          <span className="text-muted">
            {nombre(lignes.length)} communes ; le CSV contient toutes les lignes, dans cet ordre.
          </span>
        </div>
        <div className="mt-2 max-h-[70vh] overflow-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-surface">
              <tr>
                {enTete('code', 'Code')}
                {enTete('nom', 'Commune')}
                {enTete('dep', 'Dép.')}
                {enTete('jours', 'Jours')}
                {enTete('part', '% des jours documentés')}
                {enTete('couverture', 'Couverture')}
                {enTete('population', 'Population')}
                <th className="px-1.5 text-left font-semibold">Remarque</th>
              </tr>
            </thead>
            <tbody>
              {lignes.slice(0, nbLignes).map((r) => {
                const l = donnees.communes[r.code];
                return (
                  <tr key={r.code} className={`cursor-pointer border-t border-border hover:bg-black/5 ${selection === r.code ? 'bg-black/10' : ''}`} onClick={() => { if (!dep) { setRegion(REGION_PAR_DEPARTEMENT[l[1]] ?? ''); setDep(l[1]); } setSelection(r.code); }}>
                    <td className="px-1.5 py-0.5 tabular-nums">{r.code}</td>
                    <td className="whitespace-nowrap px-1.5">{l[0]}</td>
                    <td className="px-1.5">{l[1]}</td>
                    <td className="px-1.5 text-right font-semibold tabular-nums">{r.jours === null ? 'n. d.' : nombre(r.jours)}</td>
                    <td className="px-1.5 text-right tabular-nums">{r.jours === null ? '–' : pourcent(r.jours / r.documentes, 1)}</td>
                    <td className="px-1.5 text-right tabular-nums">{pourcent(r.documentes / r.periode)}</td>
                    <td className="px-1.5 text-right tabular-nums">{l[6] === null ? '–' : nombre(l[6])}</td>
                    <td className="px-1.5 text-muted">
                      {[r.drapeaux & ABSENTE ? 'absente de VigiEau' : '', r.drapeaux & RATTACHEMENT_PARTIEL ? 'rattachement partiel' : '', r.drapeaux & FUSION ? 'commune nouvelle' : ''].filter(Boolean).join(', ')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {lignes.length > nbLignes && (
          <button type="button" className="mt-2 rounded-md border border-border px-3 py-1 text-sm" onClick={() => setNbLignes((n) => n + 500)}>
            Afficher 500 lignes de plus
          </button>
        )}
      </section>
    </div>
  );
}
