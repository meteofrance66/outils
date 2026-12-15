'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import CarteDicrim, { FOND } from './CarteDicrim';
import TexteSurCarte from '@/components/carte-meteo/TexteSurCarte';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import { chargerContours, type Contour } from '@/lib/records-temperature/contours';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { REGION_PAR_DEPARTEMENT, appartientARegion } from '@/lib/carte-meteo/regions-fr';
import OptionsZonesFrance from '@/components/carte-meteo/OptionsZonesFrance';
import type { CarteTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { chargerContoursCommunes, type ContourCommune } from '@/lib/eau-qui-manque/geometrie';
import {
  CATEGORIES,
  DEFINITIONS,
  DEP_SANS_RISQUE,
  FAMILLES,
  FAMILLES_DEFAUT,
  LIBELLES_VALEUR,
  MENTION_DICRIM,
  PLUSIEURS_LIGNES,
  VIA_ANCIEN_CODE,
  categorie,
  classerTout,
  dateLongue,
  familleDe,
  lienGeorisques,
  naturelsSeulement,
  nombre,
  pourcent,
  synthese,
  type DonneesDicrim,
  type IdCategorie,
  type IdFamille,
  type ResultatCommune,
} from '@/lib/dicrim/dicrim';

const TITRE_DEFAUT = 'Risques majeurs : les lacunes de l’information recensée';
const TAILLES = { origine: [1040, 1300], '4x5': [1080, 1350], print: [1080, 1350], '16x9': [1920, 1080], '9x16': [1080, 1920] } as const;
const nomDep = (code: string) => DEPARTEMENTS_FR[code] ?? code;
const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const listeFr = (t: string[]) => (t.length < 2 ? t.join('') : `${t.slice(0, -1).join(', ')} et ${t[t.length - 1]}`);
const csvCellule = (c: string | number) => (/[;"\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c));
const telecharger = (nom: string, lignes: string[]) => {
  const blob = new Blob(['﻿' + lignes.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

type ColonneCommune = 'code' | 'nom' | 'dep' | 'categorie' | 'annee';
type ColonneTerritoire = 'code' | 'nom' | 'communes' | 'perimetre' | 'date' | 'a_verifier' | 'absente' | 'sans_risque' | 'indisponible';
interface LigneTerritoire {
  code: string;
  nom: string;
  communes: number;
  perimetre: number;
  n: Record<IdCategorie, number>;
}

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

export default function Dicrim() {
  const [donnees, setDonnees] = useState<DonneesDicrim | null>(null);
  const [contoursFrance, setContoursFrance] = useState<ContourCommune[] | null>(null);
  const [contoursDep, setContoursDep] = useState<ContourCommune[] | null>(null);
  const [departements, setDepartements] = useState<Contour[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [familles, setFamilles] = useState<IdFamille[]>(FAMILLES_DEFAUT);
  const [visibles, setVisibles] = useState<Set<IdCategorie>>(() => new Set(CATEGORIES.map((c) => c.id)));
  const [region, setRegion] = useState('');
  const [dep, setDep] = useState('');
  const [titre, setTitre] = useState(TITRE_DEFAUT);
  const [sousTitreLibre, setSousTitreLibre] = useState<string | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [vueTableau, setVueTableau] = useState<'territoires' | 'communes'>('territoires');
  const [filtre, setFiltre] = useState('');
  const [filtreCategorie, setFiltreCategorie] = useState<IdCategorie | ''>('');
  const [triC, setTriC] = useState<{ col: ColonneCommune; desc: boolean }>({ col: 'code', desc: false });
  const [triT, setTriT] = useState<{ col: ColonneTerritoire; desc: boolean }>({ col: 'code', desc: false });
  const [nbLignes, setNbLignes] = useState(100);
  const [exportEnCours, setExportEnCours] = useState(false);
  const carteRef = useRef<HTMLDivElement>(null);
  const formatExport = useFormatExport('origine', { note: 'L’aperçu est dessiné au format choisi : l’image exportée est identique, à la résolution du format.' });
  const origine = formatExport.format === '16x9' && !formatExport.en16x9;
  const [W, H] = TAILLES[origine ? 'origine' : formatExport.format];

  useEffect(() => {
    Promise.all([
      fetch('/climat/dicrim/donnees.json').then((r) => {
        if (!r.ok) throw new Error(`données GASPAR : HTTP ${r.status}`);
        return r.json() as Promise<DonneesDicrim>;
      }),
      chargerContoursCommunes(),
      chargerContours(),
    ])
      .then(([d, cf, deps]) => {
        setDonnees(d);
        setContoursFrance(cf);
        setDepartements(deps);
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

  const codesTous = useMemo(() => (donnees ? Object.keys(donnees.communes) : []), [donnees]);
  const codesZone = useMemo(() => (dep ? codesTous.filter((c) => donnees!.communes[c][1] === dep) : region ? codesTous.filter((c) => appartientARegion(donnees!.communes[c][1], region)) : codesTous), [codesTous, region, dep, donnees]);
  const zone = useMemo(() => new Set(codesZone), [codesZone]);
  const nomZone = dep ? `${nomDep(dep)} (${dep})` : region || 'France métropolitaine';
  // Sans article (« du Nord », « des Landes »…) : la zone en tête de phrase.
  const enTeteZone = dep || region ? `${nomZone} : p` : 'En France métropolitaine, p';

  const resultats = useMemo(() => (donnees && familles.length ? classerTout(donnees, codesZone, familles) : []), [donnees, codesZone, familles]);
  const parCode = useMemo(() => new Map(resultats.map((r) => [r.code, r])), [resultats]);
  const synth = useMemo(() => synthese(resultats), [resultats]);
  const departementsCarte = useMemo(
    () => (dep ? departements.filter((d) => d.code === dep) : region ? departements.filter((d) => appartientARegion(d.code, region)) : departements),
    [departements, dep, region],
  );

  const naturels = naturelsSeulement(familles);
  const libFamilles = familles.length === FAMILLES_DEFAUT.length && FAMILLES_DEFAUT.every((f) => familles.includes(f)) ? 'risques naturels (hors radon)' : listeFr(FAMILLES.filter((f) => familles.includes(f.id)).map((f) => f.libelle.toLowerCase()));
  const avecRisque = naturels ? 'un risque naturel recensé' : 'un risque recensé dans les catégories retenues';
  const extraction = donnees ? dateLongue(donnees.extraction) : '';
  const sousTitreAuto = synth.perimetre
    ? `${enTeteZone}armi les ${nombre(synth.perimetre)} communes avec ${avecRisque}, ${nombre(synth.parCategorie.absente)} n’ont aucune information DICRIM renseignée dans la base GASPAR consultée (extraction du ${extraction}).`
    : `${nomZone} : aucune commune avec ${avecRisque} dans l’extraction GASPAR du ${extraction}.`;
  const sousTitre = sousTitreLibre ?? sousTitreAuto;
  const statutsMasques = CATEGORIES.filter((c) => !visibles.has(c.id));
  const mentions = donnees
    ? `Source : ${donnees.source} (${donnees.licence}), extraction du ${extraction} ; ${donnees.referentiel}. Zone : ${nomZone}. Risques retenus : ${libFamilles}. ${statutsMasques.length ? `Statuts masqués : ${statutsMasques.map((c) => c.court).join(', ')}. ` : ''}Pourcentages calculés sur les communes avec un risque retenu recensé (${nombre(synth.perimetre)}). ${DEFINITIONS}`
    : '';

  // ——— Recherche par nom ou code INSEE ———
  const index = useMemo(() => (donnees ? codesTous.map((c) => ({ code: c, nom: donnees.communes[c][0], cle: sansAccents(donnees.communes[c][0]) })) : []), [donnees, codesTous]);
  const proposees = useMemo(() => {
    const q = sansAccents(recherche.trim());
    if (q.length < 2) return [];
    return index.filter((x) => x.cle.startsWith(q) || x.code.toLowerCase().startsWith(q)).slice(0, 12);
  }, [recherche, index]);
  function choisirCommune(code: string) {
    const d = donnees!.communes[code][1];
    setRegion(REGION_PAR_DEPARTEMENT[d] ?? '');
    setDep(d);
    setSelection(code);
    setRecherche('');
  }

  // ——— Tableau par commune ———
  const lignesCommunes = useMemo(() => {
    if (!donnees) return [];
    const q = sansAccents(filtre.trim());
    const ordre = (id: IdCategorie) => CATEGORIES.findIndex((c) => c.id === id);
    const val = (r: ResultatCommune, c: ColonneCommune): number | string => {
      const l = donnees.communes[r.code];
      if (c === 'code') return r.code;
      if (c === 'nom') return l[0];
      if (c === 'dep') return l[1];
      if (c === 'categorie') return ordre(r.categorie);
      return r.annee ?? -1;
    };
    return resultats
      .filter((r) => (!filtreCategorie || r.categorie === filtreCategorie) && (!q || sansAccents(donnees.communes[r.code][0]).includes(q) || r.code.toLowerCase().startsWith(q)))
      .sort((x, y) => {
        const p = val(x, triC.col);
        const s = val(y, triC.col);
        const c = typeof p === 'number' && typeof s === 'number' ? p - s : String(p).localeCompare(String(s), 'fr');
        return (triC.desc ? -c : c) || x.code.localeCompare(y.code);
      });
  }, [resultats, triC, filtre, filtreCategorie, donnees]);

  // ——— Tableau comparatif par territoire (départements ; régions en vue France) ———
  const parRegions = !region && !dep;
  const lignesTerritoires = useMemo(() => {
    if (!donnees) return [];
    const groupes = new Map<string, LigneTerritoire>();
    for (const r of resultats) {
      const d = donnees.communes[r.code][1];
      const cle = parRegions ? REGION_PAR_DEPARTEMENT[d] ?? '?' : d;
      let g = groupes.get(cle);
      if (!g) {
        g = { code: cle, nom: parRegions ? cle : nomDep(cle), communes: 0, perimetre: 0, n: Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<IdCategorie, number> };
        groupes.set(cle, g);
      }
      g.communes++;
      g.n[r.categorie]++;
      if (categorie(r.categorie).perimetre) g.perimetre++;
    }
    const val = (g: LigneTerritoire, c: ColonneTerritoire): number | string => {
      if (c === 'code') return g.code;
      if (c === 'nom') return g.nom;
      if (c === 'communes') return g.communes;
      if (c === 'perimetre') return g.perimetre;
      if (c === 'sans_risque' || c === 'indisponible') return g.n[c];
      return g.perimetre ? g.n[c] / g.perimetre : -1;
    };
    return [...groupes.values()].sort((x, y) => {
      const p = val(x, triT.col);
      const s = val(y, triT.col);
      const c = typeof p === 'number' && typeof s === 'number' ? p - s : String(p).localeCompare(String(s), 'fr');
      return (triT.desc ? -c : c) || x.code.localeCompare(y.code);
    });
  }, [resultats, donnees, parRegions, triT]);

  const nomFichier = `dicrim-${sansAccents(dep || region || 'france').replace(/[^a-z0-9]+/g, '-')}`;
  const enteteCsv = () => [
    `# ${titre}`,
    `# Source : ${donnees!.source} (${donnees!.licence}), extraction du ${donnees!.extraction} ; ${donnees!.referentiel}`,
    `# Zone : ${nomZone} ; risques retenus : ${libFamilles} (familles GASPAR ${familles.join(', ')})`,
    `# ${DEFINITIONS}`,
    `# ${MENTION_DICRIM}`,
  ];
  function exporterCsvCommunes() {
    if (!donnees) return;
    const entete = ['code_insee_2026', 'commune', 'departement', 'categorie', 'annee_publication_retenue', 'dat_publi_dicrim_brutes', 'types_des_valeurs', 'risques_recenses_codes', 'risques_retenus', 'anciens_codes_rattaches', 'remarques'];
    const corps = lignesCommunes.map((r) => {
      const l = donnees.communes[r.code];
      const remarques = [r.drapeaux & VIA_ANCIEN_CODE ? 'DICRIM enregistré sous un ancien code' : '', r.drapeaux & PLUSIEURS_LIGNES ? 'plusieurs lignes DICRIM' : '', r.drapeaux & DEP_SANS_RISQUE ? 'département sans risque recensé dans l’extraction' : ''].filter(Boolean).join(' ; ');
      return [r.code, l[0], l[1], categorie(r.categorie).libelle, r.annee ?? '', l[2] ?? '', r.valeurs.map((v) => v.type).join(' | '), r.risques.join(' '), r.famillesRetenues.map((f) => FAMILLES.find((x) => x.id === f)?.libelle ?? f).join(' | '), Array.isArray(l[5]) ? l[5].join(' ') : '', remarques]
        .map(csvCellule)
        .join(';');
    });
    telecharger(`${nomFichier}-communes.csv`, [...enteteCsv(), '# Valeurs brutes de dat_publi_dicrim telles que dans le fichier source, séparées par « | ».', entete.join(';'), ...corps]);
  }
  function exporterCsvTerritoires() {
    if (!donnees) return;
    const entete = ['territoire', 'communes', 'perimetre_etudie', ...CATEGORIES.filter((c) => c.perimetre).flatMap((c) => [`${c.id}_n`, `${c.id}_pct_du_perimetre`]), 'sans_risque_retenu', 'donnees_indisponibles'];
    const corps = lignesTerritoires.map((g) =>
      [g.nom, g.communes, g.perimetre, ...CATEGORIES.filter((c) => c.perimetre).flatMap((c) => [g.n[c.id], g.perimetre ? String(Math.round((g.n[c.id] / g.perimetre) * 1000) / 10).replace('.', ',') : '']), g.n.sans_risque, g.n.indisponible].map(csvCellule).join(';'),
    );
    telecharger(`${nomFichier}-${parRegions ? 'regions' : 'departements'}.csv`, [...enteteCsv(), entete.join(';'), ...corps]);
  }
  async function exporterImage() {
    if (!carteRef.current) return;
    setExportEnCours(true);
    try {
      await formatExport.exporter(carteRef.current, nomFichier, W, H, FOND);
    } finally {
      setExportEnCours(false);
    }
  }

  // ——— Textes : résultats calculés seulement, sans conclusion juridique ———
  function texteCalcule(): string | null {
    if (!donnees || !synth.perimetre) return null;
    const p: string[] = [];
    p.push(`${titre} (${nomZone}).`);
    p.push(
      `Dans la base nationale GASPAR (extraction du ${extraction}), ${nombre(synth.perimetre)} communes ont ${avecRisque}. Pour ${nombre(synth.parCategorie.absente)} d’entre elles (${pourcent(synth.part('absente'))}), aucune information sur le document d’information communal sur les risques majeurs (DICRIM) n’est renseignée.`,
    );
    p.push(`${nombre(synth.parCategorie.date)} communes (${pourcent(synth.part('date'))}) ont une année de publication renseignée ; ${nombre(synth.parCategorie.a_verifier)} (${pourcent(synth.part('a_verifier'), 1)}) ont un DICRIM enregistré dont la date est absente ou à vérifier.`);
    if (synth.parCategorie.indisponible) p.push(`Données indisponibles pour ${nombre(synth.parCategorie.indisponible)} communes : leur département n’a aucun risque recensé dans l’extraction.`);
    p.push(`Risques retenus : ${libFamilles}.`);
    p.push(MENTION_DICRIM);
    p.push(`Source : Géorisques, base GASPAR (extraction du ${extraction}).`);
    return p.join('\n');
  }
  function donneesIA(): CarteTexte | null {
    if (!donnees || !synth.perimetre) return null;
    const top = lignesTerritoires.filter((g) => g.perimetre >= 20).sort((a, b) => b.n.absente / b.perimetre - a.n.absente / a.perimetre);
    const rubriques: RubriqueTexte[] = [
      {
        nom: 'Communes avec un risque recensé, selon le renseignement du DICRIM dans la base',
        unite: 'communes',
        sens: 'plus hautes',
        preposition: 'pour',
        classement: [
          { lieu: 'communes étudiées (avec un risque retenu recensé)', valeur: synth.perimetre },
          { lieu: 'aucune information DICRIM renseignée', valeur: synth.parCategorie.absente },
          { lieu: 'année de publication renseignée', valeur: synth.parCategorie.date },
          { lieu: 'DICRIM enregistré, date absente ou à vérifier', valeur: synth.parCategorie.a_verifier },
          { lieu: 'données indisponibles (département sans risque recensé)', valeur: synth.parCategorie.indisponible },
        ],
      },
      {
        nom: `Part des communes étudiées sans information DICRIM renseignée, par ${parRegions ? 'région' : 'département'} (%)`,
        unite: '%',
        sens: 'plus hautes',
        classement: [...top.slice(0, 5), ...top.slice(-3)].map((g) => ({ lieu: g.nom, valeur: Math.round((g.n.absente / g.perimetre) * 1000) / 10 })),
      },
    ];
    return {
      // Tronqué à 200 caractères par la route : l'essentiel d'abord.
      type: 'DICRIM renseigné ou non dans la base GASPAR ; absent de la base ≠ document inexistant ; ni contrôle de conformité ni infraction',
      titre,
      periode: `extraction du ${extraction}`,
      zone: nomZone,
      source: `Géorisques, base GASPAR (ministère de la Transition écologique), extraction du ${extraction}`,
      rubriques,
    };
  }

  // ——— Rendu ———
  if (erreur) return <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">Les données n’ont pas pu être chargées ({erreur}).</p>;
  if (!donnees || !contoursFrance) return <p className="text-sm text-muted">Chargement des données GASPAR et des contours des communes (quelques secondes)…</p>;

  const champ = 'mt-1 block w-full rounded-md border border-border bg-surface p-1.5 text-sm';
  const depsRegion = Object.keys(DEPARTEMENTS_FR).filter((c) => c !== '99' && (!region || appartientARegion(c, region)) && codesTous.some((x) => donnees.communes[x][1] === c)).sort();
  const contoursCarte = dep && contoursDep ? contoursDep : contoursFrance;
  const detail = selection ? parCode.get(selection) ?? null : null;
  const ligneDetail = selection ? donnees.communes[selection] : null;
  const basculerFamille = (id: IdFamille) => setFamilles((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id].sort((a, b) => a - b)));
  const enTeteC = (col: ColonneCommune, libelle: string) => (
    <th key={col} scope="col" className="cursor-pointer select-none whitespace-nowrap px-1.5 py-1 text-left font-semibold hover:underline" aria-sort={triC.col === col ? (triC.desc ? 'descending' : 'ascending') : 'none'} onClick={() => setTriC((t) => ({ col, desc: t.col === col ? !t.desc : col === 'annee' }))}>
      {libelle}
      {triC.col === col ? (triC.desc ? ' ▼' : ' ▲') : ''}
    </th>
  );
  const enTeteT = (col: ColonneTerritoire, libelle: string) => (
    <th key={col} scope="col" className="cursor-pointer select-none whitespace-nowrap px-1.5 py-1 text-left font-semibold hover:underline" aria-sort={triT.col === col ? (triT.desc ? 'descending' : 'ascending') : 'none'} onClick={() => setTriT((t) => ({ col, desc: t.col === col ? !t.desc : col !== 'nom' && col !== 'code' }))}>
      {libelle}
      {triT.col === col ? (triT.desc ? ' ▼' : ' ▲') : ''}
    </th>
  );
  const groupes = [
    ['naturel', 'Risques naturels'],
    ['technologique', 'Risques technologiques'],
    ['minier', 'Risques miniers et autres'],
  ] as const;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-950">
        <strong>À lire avant tout.</strong> {MENTION_DICRIM} La carte montre ce que la base nationale enregistre, pas l’existence réelle des documents ni le respect d’une obligation.
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
        <fieldset className="lg:col-span-2">
          <legend className="text-sm font-semibold">Risques recensés retenus (DDRM)</legend>
          <div className="mt-1 flex flex-wrap gap-1">
            <button type="button" className="rounded-md border border-border px-2 py-0.5 text-xs" onClick={() => setFamilles(FAMILLES_DEFAUT)}>
              Risques naturels (par défaut)
            </button>
            <button type="button" className="rounded-md border border-border px-2 py-0.5 text-xs" onClick={() => setFamilles(FAMILLES.map((f) => f.id))}>
              Tous les risques
            </button>
          </div>
          <div className="mt-1 grid gap-x-4 sm:grid-cols-3">
            {groupes.map(([g, lib]) => (
              <div key={g}>
                <div className="mt-1 text-xs font-semibold text-muted">{lib}</div>
                {FAMILLES.filter((f) => f.groupe === g || (g === 'minier' && f.groupe === 'autre')).map((f) => (
                  <label key={f.id} className="flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={familles.includes(f.id)} onChange={() => basculerFamille(f.id)} />
                    {f.libelle}
                  </label>
                ))}
              </div>
            ))}
          </div>
          {!familles.length && <p className="mt-1 text-xs text-red-700">Choisissez au moins une catégorie de risque.</p>}
          <p className="mt-1 text-xs text-muted">Une commune entre dans le périmètre étudié si au moins un risque retenu est recensé pour elle dans le dossier départemental (DDRM) de l’extraction.</p>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Statuts affichés sur la carte</legend>
          {CATEGORIES.map((c) => (
            <label key={c.id} className="mt-1 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={visibles.has(c.id)} onChange={() => setVisibles((v) => { const n = new Set(v); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
              <span style={{ width: 12, height: 12, background: c.couleur, border: '1px solid rgba(0,0,0,0.25)', display: 'inline-block', flexShrink: 0 }} />
              {c.libelle}
            </label>
          ))}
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
            <input aria-label="Rechercher une commune ou un code INSEE" placeholder="Commune ou code INSEE…" className={champ} value={recherche} onChange={(e) => setRecherche(e.target.value)} />
            {proposees.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-surface text-sm shadow">
                {proposees.map((x) => (
                  <li key={x.code}>
                    <button type="button" className="w-full px-2 py-1 text-left hover:bg-black/5" onClick={() => choisirCommune(x.code)}>
                      {x.nom} <span className="text-muted">({x.code})</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </fieldset>
        <label className="text-sm font-semibold sm:col-span-2">
          Titre
          <input className={champ} value={titre} maxLength={80} onChange={(e) => setTitre(e.target.value)} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Sous-titre{' '}
          {sousTitreLibre !== null && (
            <button type="button" className="text-xs font-normal text-muted underline" onClick={() => setSousTitreLibre(null)}>
              (automatique)
            </button>
          )}
          <input className={champ} value={sousTitre} maxLength={260} onChange={(e) => setSousTitreLibre(e.target.value)} />
        </label>
      </div>

      {formatExport.selecteur}

      {dep && !contoursDep ? (
        <p className="text-sm text-muted">Chargement des contours détaillés du département…</p>
      ) : (
        <Apercu largeur={W} hauteur={H}>
          <CarteDicrim
            ref={carteRef}
            largeur={W}
            hauteur={H}
            communes={contoursCarte}
            resultats={parCode}
            zone={zone}
            departements={departementsCarte}
            visibles={visibles}
            titre={titre}
            sousTitre={sousTitre}
            synthese={synth}
            mentions={mentions}
            vueDepartement={!!dep}
            selection={selection}
            onSelection={setSelection}
          />
        </Apercu>
      )}

      <div className="flex flex-wrap items-start gap-2">
        <button type="button" disabled={exportEnCours || !familles.length} onClick={exporterImage} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {exportEnCours ? 'Export…' : 'Exporter en JPG'}
        </button>
        <button type="button" onClick={exporterCsvCommunes} disabled={!familles.length} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">
          CSV des communes (valeurs brutes)
        </button>
        <button type="button" onClick={exporterCsvTerritoires} disabled={!familles.length} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">
          CSV du tableau comparatif
        </button>
        <div className="w-full">
          <TexteSurCarte cible={carteRef} donnees={donneesIA} redacteur={async () => texteCalcule()} />
        </div>
      </div>
      <p className="text-xs text-muted">Cliquez sur une commune de la carte (ou une ligne du tableau des communes) pour son détail. Extraction GASPAR du {extraction}.</p>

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
          <p className="mt-1 text-sm">
            <span style={{ width: 12, height: 12, background: categorie(detail.categorie).couleur, border: '1px solid rgba(0,0,0,0.3)', display: 'inline-block', marginRight: 6, verticalAlign: 'middle' }} />
            <strong>{categorie(detail.categorie).libelle}</strong>
            {detail.annee !== null ? ` : année de publication ${detail.annee}` : ''}.
          </p>
          <h3 className="mt-3 text-sm font-semibold">Valeurs de la base (fichier dicrim_gaspar, extraction du {extraction})</h3>
          {detail.valeurs.length ? (
            <ul className="mt-1 list-disc pl-6 text-sm">
              {detail.valeurs.map((v, i) => (
                <li key={i}>
                  dat_publi_dicrim = <code>{v.brute === '' ? '(vide)' : v.brute}</code> → {LIBELLES_VALEUR[v.type]}
                  {v.annee !== null ? ` (${v.annee})` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm">Aucune ligne pour cette commune.</p>
          )}
          {detail.drapeaux & (VIA_ANCIEN_CODE | PLUSIEURS_LIGNES | DEP_SANS_RISQUE) ? (
            <ul className="mt-2 list-disc pl-6 text-sm text-amber-900">
              {detail.drapeaux & VIA_ANCIEN_CODE ? <li>Information enregistrée sous un ancien code de commune ({(ligneDetail[5] || []).join(', ')}), rattachée à la commune actuelle.</li> : null}
              {detail.drapeaux & PLUSIEURS_LIGNES ? <li>Plusieurs lignes DICRIM : l’année retenue est la plus récente des valeurs exploitables.</li> : null}
              {detail.drapeaux & DEP_SANS_RISQUE ? <li>Le département n’a aucun risque recensé dans l’extraction : on ne peut pas savoir si la commune entre dans le périmètre.</li> : null}
            </ul>
          ) : null}
          <h3 className="mt-3 text-sm font-semibold">Risques recensés (fichier ddrm_risq_gaspar)</h3>
          {detail.risques.length ? (
            <ul className="mt-1 flex flex-wrap gap-1 text-xs">
              {detail.risques.map((r) => (
                <li key={r} className={`rounded border px-1.5 py-0.5 ${familles.includes(familleDe(r)) ? 'border-black/40 bg-black/5 font-semibold' : 'border-border text-muted'}`}>
                  {donnees.libellesRisques[r] ?? r} ({r === 0 ? 'AUTRE' : r})
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm">Aucun risque recensé dans l’extraction (ce n’est pas l’absence de risque réel).</p>
          )}
          <p className="mt-1 text-xs text-muted">En gras : risques des catégories retenues.</p>
          <h3 className="mt-3 text-sm font-semibold">Liens officiels</h3>
          <ul className="mt-1 list-disc pl-6 text-sm">
            <li>
              <a className="underline" href={lienGeorisques(detail.code)} target="_blank" rel="noopener noreferrer">
                Document DICRIM déposé sur Géorisques
              </a>{' '}
              : adresse officielle du document de la commune sur Géorisques. Elle ne s’ouvre que si un document y a été déposé ; l’outil ne l’a pas vérifié, et ce dépôt n’apparaît pas dans le fichier de la base.
            </li>
            <li>
              <a className="underline" href={donnees.url} target="_blank" rel="noopener noreferrer">
                Base GASPAR sur data.gouv.fr
              </a>{' '}
              (fichiers téléchargés le {extraction}).
            </li>
          </ul>
        </section>
      )}

      <section aria-labelledby="stats-dicrim">
        <h2 id="stats-dicrim" className="text-xl font-bold">
          Statistiques · {nomZone}
        </h2>
        <p className="mt-1 text-sm text-muted">
          Chaque commune compte une fois. Les pourcentages portent sur le périmètre étudié : les {nombre(synth.perimetre)} communes avec un risque retenu recensé et des données disponibles.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              ['Communes de la zone', nombre(synth.communes)],
              ['Périmètre étudié (risque retenu recensé)', nombre(synth.perimetre)],
              ['Année de publication valide', `${nombre(synth.parCategorie.date)} · ${pourcent(synth.part('date'))}`],
              ['Information incomplète (date absente ou à vérifier)', `${nombre(synth.parCategorie.a_verifier)} · ${pourcent(synth.part('a_verifier'), 1)}`],
              ['Aucune information DICRIM renseignée', `${nombre(synth.parCategorie.absente)} · ${pourcent(synth.part('absente'))}`],
              ['Données non exploitables (département sans risque recensé)', nombre(synth.parCategorie.indisponible)],
              ['Hors périmètre (aucun risque retenu recensé)', nombre(synth.parCategorie.sans_risque)],
              ['dont avec une année DICRIM renseignée', nombre(synth.horsPerimetreAvecDate)],
              ['Contrôle : communes en double', String(synth.doublons)],
              ['Contrôle : catégories = communes', synth.totalOk ? 'oui' : 'NON'],
            ] as const
          ).map(([l, v]) => (
            <div key={l} className="rounded-lg border border-border p-2">
              <div className="text-xs text-muted">{l}</div>
              <div className="text-lg font-extrabold tabular-nums">{v}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          Fichier source : {nombre(donnees.controle.dicrim.lignes)} lignes DICRIM ({nombre(donnees.controle.dicrim.valeurs.date)} dates, {nombre(donnees.controle.dicrim.valeurs.defaut)} valeurs par défaut 1900-01-01, {nombre(donnees.controle.dicrim.valeurs.vide)} vides),{' '}
          {nombre(donnees.controle.dicrim.codesEnDouble)} communes sur deux lignes, {nombre(donnees.controle.rattachement.horsMetro.dicrim)} lignes hors métropole écartées, {donnees.controle.rattachement.nonApparies.dicrim.length} ligne(s) sans code de commune valide.
        </p>
      </section>

      <section aria-labelledby="tableau-dicrim">
        <h2 id="tableau-dicrim" className="text-xl font-bold">
          Tableau comparatif
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1">
            <input type="radio" name="vue-tableau" checked={vueTableau === 'territoires'} onChange={() => setVueTableau('territoires')} />
            Par {parRegions ? 'région' : 'département'}
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" name="vue-tableau" checked={vueTableau === 'communes'} onChange={() => setVueTableau('communes')} />
            Par commune
          </label>
        </div>
        {vueTableau === 'territoires' ? (
          <>
            <p className="mt-1 text-xs text-muted">Pourcentages : part des communes du périmètre étudié du territoire (dénominateur dans la colonne « Périmètre »).</p>
            <div className="mt-2 max-h-[70vh] overflow-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-surface">
                  <tr>
                    {enTeteT('nom', parRegions ? 'Région' : 'Département')}
                    {enTeteT('communes', 'Communes')}
                    {enTeteT('perimetre', 'Périmètre')}
                    {enTeteT('date', 'Année renseignée')}
                    {enTeteT('a_verifier', 'Date à vérifier')}
                    {enTeteT('absente', 'Aucune information')}
                    {enTeteT('sans_risque', 'Hors périmètre')}
                    {enTeteT('indisponible', 'Indisponibles')}
                  </tr>
                </thead>
                <tbody>
                  {lignesTerritoires.map((g) => (
                    <tr key={g.code} className="cursor-pointer border-t border-border hover:bg-black/5" onClick={() => { if (parRegions) setRegion(g.code); else { setRegion(REGION_PAR_DEPARTEMENT[g.code] ?? region); setDep(g.code); } setSelection(null); }}>
                      <td className="whitespace-nowrap px-1.5 py-0.5">{parRegions ? g.nom : `${g.code} · ${g.nom}`}</td>
                      <td className="px-1.5 text-right tabular-nums">{nombre(g.communes)}</td>
                      <td className="px-1.5 text-right font-semibold tabular-nums">{nombre(g.perimetre)}</td>
                      {(['date', 'a_verifier', 'absente'] as const).map((k) => (
                        <td key={k} className="px-1.5 text-right tabular-nums">
                          {nombre(g.n[k])} <span className="text-muted">· {g.perimetre ? pourcent(g.n[k] / g.perimetre, 1) : '–'}</span>
                        </td>
                      ))}
                      <td className="px-1.5 text-right tabular-nums">{nombre(g.n.sans_risque)}</td>
                      <td className="px-1.5 text-right tabular-nums">{nombre(g.n.indisponible)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <input placeholder="Filtrer (nom ou code)…" className="rounded-md border border-border bg-surface p-1.5" value={filtre} onChange={(e) => { setFiltre(e.target.value); setNbLignes(100); }} />
              <select aria-label="Catégorie" className="rounded-md border border-border bg-surface p-1.5" value={filtreCategorie} onChange={(e) => { setFiltreCategorie(e.target.value as IdCategorie | ''); setNbLignes(100); }}>
                <option value="">Toutes les catégories</option>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
              </select>
              <span className="text-muted">{nombre(lignesCommunes.length)} communes ; le CSV des communes contient toutes ces lignes, dans cet ordre.</span>
            </div>
            <div className="mt-2 max-h-[70vh] overflow-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-surface">
                  <tr>
                    {enTeteC('code', 'Code')}
                    {enTeteC('nom', 'Commune')}
                    {enTeteC('dep', 'Dép.')}
                    {enTeteC('categorie', 'Catégorie')}
                    {enTeteC('annee', 'Année')}
                    <th className="px-1.5 text-left font-semibold">Valeur brute</th>
                  </tr>
                </thead>
                <tbody>
                  {lignesCommunes.slice(0, nbLignes).map((r) => {
                    const l = donnees.communes[r.code];
                    return (
                      <tr key={r.code} className={`cursor-pointer border-t border-border hover:bg-black/5 ${selection === r.code ? 'bg-black/10' : ''}`} onClick={() => { if (!dep) { setRegion(REGION_PAR_DEPARTEMENT[l[1]] ?? ''); setDep(l[1]); } setSelection(r.code); }}>
                        <td className="px-1.5 py-0.5 tabular-nums">{r.code}</td>
                        <td className="whitespace-nowrap px-1.5">{l[0]}</td>
                        <td className="px-1.5">{l[1]}</td>
                        <td className="whitespace-nowrap px-1.5">{categorie(r.categorie).court}</td>
                        <td className="px-1.5 tabular-nums">{r.annee ?? ''}</td>
                        <td className="px-1.5 text-muted">{l[2] === null ? '' : l[2] || '(vide)'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {lignesCommunes.length > nbLignes && (
              <button type="button" className="mt-2 rounded-md border border-border px-3 py-1 text-sm" onClick={() => setNbLignes((n) => n + 500)}>
                Afficher 500 lignes de plus
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
