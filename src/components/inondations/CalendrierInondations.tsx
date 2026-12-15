'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import CarteCalendrier, { FOND, Histogramme, type Options } from './CarteCalendrier';
import TexteSurCarte from '@/components/carte-meteo/TexteSurCarte';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import { chargerContours, type Contour } from '@/lib/records-temperature/contours';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { REGION_PAR_DEPARTEMENT, appartientARegion } from '@/lib/carte-meteo/regions-fr';
import OptionsZonesFrance from '@/components/carte-meteo/OptionsZonesFrance';
import type { CarteTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import {
  CATEGORIES,
  COULEURS_MOIS,
  MENTION_CATNAT,
  METHODE_COURTE,
  MOIS,
  MOIS_COURTS,
  SAISONS,
  SEUIL_EPISODES,
  calculer,
  dateLongue,
  episodesDepartement,
  isoDe,
  pourcent,
  synthese,
  type DonneesCatnat,
  type IdCategorie,
  type StatDepartement,
} from '@/lib/inondations/calendrier';

const TITRE_DEFAUT = 'Le calendrier des inondations';
/** Taille du visuel (pixels logiques = pixels du fichier, sauf presse imprimée et format d'origine, agrandis à l'export). */
const TAILLES = { origine: [1040, 1300], '4x5': [1080, 1350], print: [1080, 1350], '16x9': [1920, 1080], '9x16': [1080, 1920] } as const;

const nomDep = (code: string) => DEPARTEMENTS_FR[code] ?? code;
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const pluriel = (n: number, mot: string) => `${n.toLocaleString('fr-FR')} ${mot}${n > 1 ? 's' : ''}`;
const listeFr = (t: string[]) => (t.length < 2 ? t.join('') : `${t.slice(0, -1).join(', ')} et ${t[t.length - 1]}`);
const moisDominants = (s: StatDepartement) => s.dominants.map((m) => MOIS[m]).join(' = ');

type Zone = { region: string; dep: string };
type Colonne = 'code' | 'nom' | 'region' | 'total' | 'dominant' | 'part' | `m${number}`;

/** Aperçu à l'échelle de la colonne : le visuel est dessiné à la taille du fichier, puis réduit (rien n'est redessiné pour l'export). */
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

export default function CalendrierInondations() {
  const [donnees, setDonnees] = useState<DonneesCatnat | null>(null);
  const [contours, setContours] = useState<Contour[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [anDebut, setAnDebut] = useState(1982);
  const [anFin, setAnFin] = useState(2025);
  const [cats, setCats] = useState<IdCategorie[]>(['inondation', 'nappe']);
  const [zone, setZone] = useState<Zone>({ region: '', dep: '' });
  const [options, setOptions] = useState<Options>({ mois: true, numeros: false, noms: false });
  const [titre, setTitre] = useState(TITRE_DEFAUT);
  const [sousTitreLibre, setSousTitreLibre] = useState<string | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [tri, setTri] = useState<{ col: Colonne; desc: boolean }>({ col: 'code', desc: false });
  const [exportEnCours, setExportEnCours] = useState(false);
  const carteRef = useRef<HTMLDivElement>(null);
  const formatExport = useFormatExport('origine', { note: 'L’aperçu est dessiné au format choisi : l’image exportée est identique, à la résolution du format.' });
  const origine = formatExport.format === '16x9' && !formatExport.en16x9;
  const [W, H] = TAILLES[origine ? 'origine' : formatExport.format];

  useEffect(() => {
    Promise.all([
      fetch('/climat/inondations-catnat.json').then((r) => {
        if (!r.ok) throw new Error(`données GASPAR : HTTP ${r.status}`);
        return r.json() as Promise<DonneesCatnat>;
      }),
      chargerContours(),
    ])
      .then(([d, c]) => {
        setDonnees(d);
        setContours(c);
        setAnFin(Number(d.derniereDate.slice(0, 4)));
      })
      .catch((e: Error) => setErreur(e.message));
  }, []);

  const anneeMin = donnees ? Number(donnees.premiereDate.slice(0, 4)) : 1982;
  const anneeMax = donnees ? Number(donnees.derniereDate.slice(0, 4)) : 2025;
  const annees = Array.from({ length: anneeMax - anneeMin + 1 }, (_, i) => anneeMin + i);

  const tousCodes = useMemo(() => (contours ?? []).map((c) => c.code).sort(), [contours]);
  const codesZone = useMemo(() => (zone.dep ? [zone.dep] : zone.region ? tousCodes.filter((c) => appartientARegion(c, zone.region)) : tousCodes), [zone, tousCodes]);
  const nomZone = zone.dep ? `${nomDep(zone.dep)} (${zone.dep})` : zone.region || 'France métropolitaine';

  // Statistiques de tous les départements (la carte grise ceux hors zone), synthèse sur la zone seulement.
  const stats = useMemo(() => (donnees && tousCodes.length && cats.length ? calculer(donnees, tousCodes, cats, anDebut, anFin) : []), [donnees, tousCodes, cats, anDebut, anFin]);
  const statsZone = useMemo(() => stats.filter((s) => codesZone.includes(s.code)), [stats, codesZone]);
  const synth = useMemo(() => synthese(statsZone), [statsZone]);
  const parCode = useMemo(() => new Map(stats.map((s) => [s.code, s])), [stats]);

  const libellesCats = CATEGORIES.filter((c) => cats.includes(c.id)).map((c) => c.court);
  const periode = anDebut === anFin ? `${anDebut}` : `${anDebut}-${anFin}`;
  const sousTitreAuto = `Mois où débutent le plus souvent les épisodes reconnus en catastrophe naturelle, ${zone.dep ? 'dans le département' : 'par département'} · ${periode} · ${listeFr(libellesCats)}`;
  const sousTitre = sousTitreLibre ?? sousTitreAuto;

  const debut1982 = anDebut <= 1982 && donnees ? ` (premiers événements reconnus : ${dateLongue(donnees.premiereDate)})` : '';
  const recentes = anFin >= anneeMax - 1;
  const mentions = donnees
    ? `Source : Géorisques, base GASPAR (arrêtés de catastrophe naturelle)${donnees.extraction ? `, extraction du ${dateLongue(donnees.extraction)}` : ''}. Période : épisodes ayant débuté de ${anDebut} à ${anFin}${debut1982}${recentes ? ' ; années récentes incomplètes (délai de reconnaissance)' : ''}. Catégories : ${listeFr(libellesCats)}. Méthode : ${METHODE_COURTE} ${MENTION_CATNAT} Statistique historique : ni une prévision, ni un niveau de risque.`
    : '';

  // ——— Détail du département cliqué ———
  const detail = selection ? parCode.get(selection) ?? null : null;
  const episodesDetail = useMemo(() => (donnees && selection ? episodesDepartement(donnees.deps[selection] ?? [], cats, donnees.categories, anDebut, anFin) : []), [donnees, selection, cats, anDebut, anFin]);

  // ——— Tableau ———
  const lignes = useMemo(() => {
    const val = (s: StatDepartement, c: Colonne): number | string => {
      if (c === 'code') return s.code;
      if (c === 'nom') return nomDep(s.code);
      if (c === 'region') return REGION_PAR_DEPARTEMENT[s.code] ?? '';
      if (c === 'total') return s.total;
      if (c === 'part') return s.statut === 'ok' || s.statut === 'egalite' ? s.part : -1;
      if (c === 'dominant') return s.statut === 'ok' ? s.dominants[0] : s.statut === 'egalite' ? 12 + s.dominants[0] : 99;
      return s.mois[Number(c.slice(1))];
    };
    return [...statsZone].sort((a, b) => {
      const x = val(a, tri.col);
      const y = val(b, tri.col);
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
      return (tri.desc ? -r : r) || a.code.localeCompare(b.code);
    });
  }, [statsZone, tri]);

  const libelleDominant = (s: StatDepartement) =>
    s.statut === 'aucun' ? 'aucun épisode' : s.statut === 'insuffisant' ? `moins de ${SEUIL_EPISODES} épisodes` : s.statut === 'egalite' ? `égalité : ${moisDominants(s)}` : MOIS[s.dominants[0]];

  function exporterCsv() {
    if (!donnees) return;
    const v = (x: number) => String(Math.round(x * 1000) / 10).replace('.', ',');
    const meta = [
      `# ${titre}`,
      `# Source : Géorisques, base GASPAR${donnees.extraction ? `, extraction du ${donnees.extraction}` : ''} (${donnees.licence})`,
      `# Zone : ${nomZone} ; période : épisodes ayant débuté de ${anDebut} à ${anFin} ; catégories : ${libellesCats.join(', ')}`,
      `# Méthode : ${METHODE_COURTE}`,
      `# ${MENTION_CATNAT}`,
    ];
    const entete = ['code', 'departement', 'region', 'episodes', ...MOIS, 'mois_dominant', 'part_mois_dominant_pct', 'statut', 'reconnaissances_departementales', 'communes_reconnues'];
    const corps = lignes.map((s) =>
      [s.code, nomDep(s.code), REGION_PAR_DEPARTEMENT[s.code] ?? '', s.total, ...s.mois, s.statut === 'ok' || s.statut === 'egalite' ? s.dominants.map((m) => MOIS[m]).join(' = ') : '', s.statut === 'ok' || s.statut === 'egalite' ? v(s.part) : '', s.statut, s.reconnaissances, s.communes]
        .map((c) => (/[;"\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c)))
        .join(';')
    );
    const blob = new Blob(['﻿' + [...meta, entete.join(';'), ...corps].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `calendrier-inondations-${zone.dep || zone.region || 'france'}-${periode}.csv`.toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function exporterImage() {
    if (!carteRef.current) return;
    setExportEnCours(true);
    try {
      const nom = `calendrier-inondations-${(zone.dep || zone.region || 'france').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}-${periode}`;
      await formatExport.exporter(carteRef.current, nom, W, H, FOND);
    } finally {
      setExportEnCours(false);
    }
  }

  // ——— Textes (calculés uniquement à partir des résultats affichés) ———
  const statsAvecMois = statsZone.filter((s) => s.statut === 'ok' || s.statut === 'egalite');
  function texteCalcule(): string | null {
    if (!statsZone.length) return null;
    const p: string[] = [];
    const intro = `${titre} (${nomZone}, épisodes ayant débuté de ${anDebut} à ${anFin} ; ${listeFr(libellesCats)}).`;
    p.push(intro);
    if (zone.dep) {
      const s = statsZone[0];
      if (s.statut === 'aucun') p.push(`Aucun épisode reconnu en catastrophe naturelle sur cette période.`);
      else {
        const classes = s.mois.map((n, m) => ({ n, m })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
        p.push(`${pluriel(s.total, 'épisode')} reconnu${s.total > 1 ? 's' : ''} en catastrophe naturelle (${pluriel(s.reconnaissances, 'reconnaissance')} départementale${s.reconnaissances > 1 ? 's' : ''}).`);
        if (s.statut === 'insuffisant') p.push(`C’est trop peu pour dégager un mois dominant (moins de ${SEUIL_EPISODES} épisodes).`);
        else if (s.statut === 'egalite') p.push(`Égalité entre ${listeFr(s.dominants.map((m) => MOIS[m]))}, avec ${s.maximum} épisode${s.maximum > 1 ? 's' : ''} chacun (${pourcent(s.part)} du total chacun).`);
        else p.push(`${majuscule(MOIS[s.dominants[0]])} arrive en tête avec ${s.maximum} épisode${s.maximum > 1 ? 's' : ''}, soit ${pourcent(s.part)} du total.`);
        const suite = classes.filter((x) => !s.dominants.includes(x.m)).slice(0, 3);
        if (suite.length && s.statut !== 'insuffisant') p.push(`Suivent ${listeFr(suite.map((x) => `${MOIS[x.m]} (${x.n})`))}.`);
      }
    } else {
      const tops = synth.parMois.map((n, m) => ({ n, m })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
      if (tops.length) {
        p.push(`${majuscule(MOIS[tops[0].m])} est le mois où débutent le plus souvent ces épisodes dans ${pluriel(tops[0].n, 'département')} sur ${synth.departements}${tops.length > 1 ? `, devant ${listeFr(tops.slice(1, 4).map((x) => `${MOIS[x.m]} (${x.n})`))}` : ''}.`);
      }
      const saisons = SAISONS.map((s) => ({ s, n: synth.parSaison[s.id] })).sort((a, b) => b.n - a.n);
      p.push(`Par saison : ${saisons.map((x) => `${x.s.libelle.split(' (')[0].toLowerCase()} ${x.n}`).join(', ')}.`);
      if (synth.egalites) {
        const eg = statsZone.filter((s) => s.statut === 'egalite');
        p.push(`${pluriel(synth.egalites, 'département')} à égalité entre plusieurs mois : ${eg.map((s) => `${nomDep(s.code)} (${moisDominants(s)})`).join(', ')}.`);
      }
      if (synth.insuffisants) p.push(`Moins de ${SEUIL_EPISODES} épisodes, pas de mois dominant : ${statsZone.filter((s) => s.statut === 'insuffisant').map((s) => nomDep(s.code)).join(', ')}.`);
      if (synth.aucun) p.push(`Aucun épisode : ${statsZone.filter((s) => s.statut === 'aucun').map((s) => nomDep(s.code)).join(', ')}.`);
      const fort = [...statsAvecMois].sort((a, b) => b.part - a.part)[0];
      if (fort) p.push(`Mois dominant le plus marqué : ${nomDep(fort.code)}, où ${moisDominants(fort)} concentre ${pourcent(fort.part)} des ${fort.total} épisodes.`);
      p.push(`Au total, ${pluriel(synth.episodes, 'épisode')} départementa${synth.episodes > 1 ? 'ux' : 'l'}.`);
    }
    p.push(`Source : Géorisques (base GASPAR). ${MENTION_CATNAT} Statistique historique, ni prévision ni niveau de risque.`);
    return p.join('\n');
  }

  function donneesIA(): CarteTexte | null {
    if (!statsZone.length) return null;
    const rubriques: RubriqueTexte[] = [];
    if (zone.dep) {
      const s = statsZone[0];
      rubriques.push({
        nom: 'Épisodes reconnus en catastrophe naturelle, par mois de début',
        unite: 'épisodes',
        sens: 'plus hautes',
        preposition: 'en',
        classement: s.mois.map((n, m) => ({ lieu: MOIS[m], valeur: n })).filter((x) => x.valeur > 0).sort((a, b) => b.valeur - a.valeur).slice(0, 8),
        stats: { nombre: s.total, min: Math.min(...s.mois), max: s.maximum, moyenne: s.total / 12 },
      });
    } else {
      rubriques.push({
        nom: 'Nombre de départements dont c’est le mois dominant',
        unite: 'départements',
        sens: 'plus hautes',
        preposition: 'en',
        classement: synth.parMois.map((n, m) => ({ lieu: MOIS[m], valeur: n })).filter((x) => x.valeur > 0).sort((a, b) => b.valeur - a.valeur).slice(0, 8),
      });
      rubriques.push({ nom: 'Départements par saison dominante', unite: 'départements', sens: 'plus hautes', preposition: 'en', classement: SAISONS.map((s) => ({ lieu: s.libelle, valeur: synth.parSaison[s.id] })) });
      rubriques.push({
        nom: 'Part du mois dominant dans le total des épisodes',
        unite: '%',
        sens: 'plus hautes',
        preposition: 'pour',
        classement: [...statsAvecMois].sort((a, b) => b.part - a.part).slice(0, 8).map((s) => ({ lieu: `${nomDep(s.code)} (${moisDominants(s)})`, departement: s.code, valeur: Math.round(s.part * 1000) / 10 })),
      });
      rubriques.push({
        nom: 'Départements comptant le plus d’épisodes',
        unite: 'épisodes',
        sens: 'plus hautes',
        preposition: 'pour',
        classement: [...statsZone].sort((a, b) => b.total - a.total).slice(0, 8).map((s) => ({ lieu: nomDep(s.code), departement: s.code, valeur: s.total })),
      });
      if (synth.egalites || synth.insuffisants) rubriques.push({ nom: 'Départements sans mois dominant unique', unite: 'départements', sens: 'plus hautes', preposition: 'pour', classement: [{ lieu: 'égalité entre mois', valeur: synth.egalites }, { lieu: `moins de ${SEUIL_EPISODES} épisodes`, valeur: synth.insuffisants }] });
    }
    return {
      type: `statistique historique des catastrophes naturelles (pas une prévision ni un niveau de risque) : mois où débutent le plus souvent les épisodes ${listeFr(libellesCats)} reconnus en catastrophe naturelle. ${MENTION_CATNAT}`,
      titre,
      periode: `épisodes ayant débuté de ${anDebut} à ${anFin}`,
      zone: nomZone,
      source: 'Géorisques, base GASPAR (arrêtés de catastrophe naturelle)',
      rubriques,
    };
  }

  // ——— Rendu ———
  if (erreur) return <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">Les données n’ont pas pu être chargées ({erreur}).</p>;
  if (!donnees || !contours) return <p className="text-sm text-muted">Chargement des données GASPAR et des contours…</p>;

  const champ = 'mt-1 block w-full rounded-md border border-border bg-surface p-1.5 text-sm';
  const depsRegion = zone.region ? tousCodes.filter((c) => appartientARegion(c, zone.region)) : tousCodes;
  const enTete = (col: Colonne, libelle: string, titreCol?: string) => (
    <th key={col} scope="col" className="cursor-pointer select-none whitespace-nowrap px-1.5 py-1 text-left font-semibold hover:underline" title={titreCol} aria-sort={tri.col === col ? (tri.desc ? 'descending' : 'ascending') : 'none'} onClick={() => setTri((t) => ({ col, desc: t.col === col ? !t.desc : col === 'total' || col === 'part' || col.startsWith('m') }))}>
      {libelle}
      {tri.col === col ? (tri.desc ? ' ▼' : ' ▲') : ''}
    </th>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <strong>Statistique historique, pas une prévision.</strong> La carte montre le mois où ont débuté le plus souvent, par le passé, les épisodes reconnus en catastrophe naturelle. Elle ne dit rien du risque actuel ni des
        inondations à venir. {MENTION_CATNAT}
      </div>

      {/* Réglages */}
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-4">
        <fieldset>
          <legend className="text-sm font-semibold">Période (année de début des épisodes)</legend>
          <div className="mt-1 flex items-center gap-2">
            <select aria-label="Première année" className={champ} value={anDebut} onChange={(e) => { const a = Number(e.target.value); setAnDebut(a); if (a > anFin) setAnFin(a); }}>
              {annees.map((a) => <option key={a}>{a}</option>)}
            </select>
            <span>à</span>
            <select aria-label="Dernière année" className={champ} value={anFin} onChange={(e) => { const a = Number(e.target.value); setAnFin(a); if (a < anDebut) setAnDebut(a); }}>
              {annees.map((a) => <option key={a}>{a}</option>)}
            </select>
          </div>
          <button type="button" className="mt-1 text-xs text-muted underline" onClick={() => { setAnDebut(anneeMin); setAnFin(anneeMax); }}>
            Toute la période ({anneeMin}-{anneeMax})
          </button>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Catégories</legend>
          {CATEGORIES.map((c) => (
            <label key={c.id} className="mt-1 flex items-start gap-2 text-sm" title={c.aide}>
              <input type="checkbox" className="mt-1" checked={cats.includes(c.id)} onChange={(e) => setCats((a) => (e.target.checked ? [...a, c.id] : a.filter((x) => x !== c.id)))} />
              <span>
                {c.libelle} <span className="text-xs text-muted">({donnees.perils ? c.perils : ''})</span>
              </span>
            </label>
          ))}
          {!cats.length && <p className="mt-1 text-xs text-red-700">Cochez au moins une catégorie.</p>}
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Zone</legend>
          <select aria-label="Région" className={champ} value={zone.region} onChange={(e) => { setZone({ region: e.target.value, dep: '' }); setSelection(null); }}>
            <option value="">France métropolitaine</option>
            <OptionsZonesFrance grandesZones="reg" />
          </select>
          <select aria-label="Département" className={champ} value={zone.dep} onChange={(e) => { setZone((z) => ({ ...z, dep: e.target.value })); setSelection(e.target.value || null); }}>
            <option value="">{zone.region ? 'Toute la région' : 'Tous les départements'}</option>
            {depsRegion.map((c) => <option key={c} value={c}>{c} · {nomDep(c)}</option>)}
          </select>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">Sur la carte</legend>
          {(
            [
              ['mois', 'Mois dominant'],
              ['numeros', 'Numéros'],
              ['noms', 'Noms des départements'],
            ] as const
          ).map(([k, l]) => (
            <label key={k} className="mt-1 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={options[k]} onChange={(e) => setOptions((o) => ({ ...o, [k]: e.target.checked }))} />
              {l}
            </label>
          ))}
        </fieldset>
        <label className="text-sm font-semibold sm:col-span-2">
          Titre
          <input className={champ} value={titre} maxLength={70} onChange={(e) => setTitre(e.target.value)} />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Sous-titre{' '}
          {sousTitreLibre !== null && (
            <button type="button" className="text-xs font-normal text-muted underline" onClick={() => setSousTitreLibre(null)}>
              (revenir au sous-titre automatique)
            </button>
          )}
          <input className={champ} value={sousTitre} maxLength={200} onChange={(e) => setSousTitreLibre(e.target.value)} />
        </label>
      </div>

      {formatExport.selecteur}

      {/* Aperçu = image exportée */}
      <Apercu largeur={W} hauteur={H}>
        <CarteCalendrier
          ref={carteRef}
          largeur={W}
          hauteur={H}
          stats={stats}
          synthese={synth}
          contours={contours}
          codesZone={codesZone}
          departement={zone.dep || null}
          options={options}
          titre={titre}
          sousTitre={sousTitre}
          mentions={mentions}
          selection={selection}
          onSelection={setSelection}
        />
      </Apercu>

      <div className="flex flex-wrap items-start gap-2">
        <button type="button" disabled={exportEnCours || !cats.length} onClick={exporterImage} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {exportEnCours ? 'Export…' : 'Exporter en JPG'}
        </button>
        <button type="button" onClick={exporterCsv} disabled={!cats.length} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">
          Exporter le tableau (CSV)
        </button>
        <div className="w-full">
          <TexteSurCarte cible={carteRef} donnees={donneesIA} redacteur={async () => texteCalcule()} />
        </div>
      </div>
      <p className="text-xs text-muted">Cliquez sur un département de la carte pour afficher son détail mois par mois.</p>

      {/* Détail d'un département */}
      {detail && (
        <section className="rounded-xl border border-border bg-surface p-4" aria-labelledby="detail-dep">
          <div className="flex items-start justify-between gap-3">
            <h2 id="detail-dep" className="text-lg font-bold">
              {nomDep(detail.code)} ({detail.code}) · {periode}
            </h2>
            <button type="button" className="text-sm text-muted underline" onClick={() => setSelection(null)}>
              Fermer
            </button>
          </div>
          <p className="mt-1 text-sm">
            <strong>{pluriel(detail.total, 'épisode')}</strong> · mois dominant : <strong>{libelleDominant(detail)}</strong>
            {detail.statut === 'ok' || detail.statut === 'egalite' ? ` (${detail.maximum} épisode${detail.maximum > 1 ? 's' : ''}, ${pourcent(detail.part)} du total)` : ''} · {pluriel(detail.reconnaissances, 'reconnaissance')}{' '}
            départementale{detail.reconnaissances > 1 ? 's' : ''} regroupée{detail.reconnaissances > 1 ? 's' : ''} · {detail.communes.toLocaleString('fr-FR')} reconnaissances communales
          </p>
          <div className="mt-3 overflow-x-auto">
            <Histogramme s={detail} u={1} largeur={640} />
          </div>
          <table className="mt-3 text-sm">
            <thead>
              <tr>
                <th className="px-1.5 text-left">Mois</th>
                {MOIS_COURTS.map((m) => <th key={m} className="px-1.5 text-right font-semibold">{m}</th>)}
                <th className="px-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-1.5">Épisodes</td>
                {detail.mois.map((n, m) => <td key={m} className="px-1.5 text-right tabular-nums">{n}</td>)}
                <td className="px-1.5 text-right font-bold tabular-nums">{detail.total}</td>
              </tr>
              <tr className="text-muted">
                <td className="px-1.5">Part</td>
                {detail.mois.map((n, m) => <td key={m} className="px-1.5 text-right tabular-nums">{detail.total ? pourcent(n / detail.total) : '–'}</td>)}
                <td className="px-1.5 text-right tabular-nums">{detail.total ? '100 %' : '–'}</td>
              </tr>
            </tbody>
          </table>
          {episodesDetail.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-semibold">Épisodes touchant le plus de communes</h3>
              <ul className="mt-1 list-disc pl-6 text-sm">
                {[...episodesDetail]
                  .sort((a, b) => b.communes - a.communes)
                  .slice(0, 6)
                  .map((e) => (
                    <li key={e.debut}>
                      {dateLongue(isoDe(e.debut))}
                      {e.dernierDebut > e.debut ? ` au ${dateLongue(isoDe(e.dernierDebut))}` : ''} : {pluriel(e.communes, 'reconnaissance')} communale{e.communes > 1 ? 's' : ''} ({e.categories.map((c) => CATEGORIES.find((x) => x.id === c)?.court).join(', ')})
                    </li>
                  ))}
              </ul>
            </>
          )}
          <p className="mt-3 text-xs text-muted">Méthode : {METHODE_COURTE}</p>
        </section>
      )}

      {/* Encadrés de synthèse */}
      <section aria-labelledby="synthese">
        <h2 id="synthese" className="text-xl font-bold">
          Ce que dit la carte · {nomZone}, {periode}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {pluriel(synth.departements, 'département')} · {pluriel(synth.episodes, 'épisode')} départementa{synth.episodes > 1 ? 'ux' : 'l'}. Un département à égalité entre plusieurs mois n’est compté dans aucun mois ;
          il l’est dans une saison si tous ses mois à égalité y tombent.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
          {synth.parMois.map((n, m) => (
            <div key={m} className="rounded-lg border border-border p-2 text-center" style={{ borderTop: `6px solid ${COULEURS_MOIS[m].fond}` }}>
              <div className="text-xs">{majuscule(MOIS[m])}</div>
              <div className="text-2xl font-extrabold tabular-nums">{n}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {SAISONS.map((s) => (
            <div key={s.id} className="rounded-lg border border-border p-2 text-center">
              <div className="text-xs">{s.libelle}</div>
              <div className="text-2xl font-extrabold tabular-nums">{synth.parSaison[s.id]}</div>
            </div>
          ))}
          <div className="rounded-lg border border-border p-2 text-center" title="Égalités entre mois d’une même saison (comptées dans la saison) / entre saisons différentes (non attribuées)">
            <div className="text-xs">Égalités (même saison / entre saisons)</div>
            <div className="text-2xl font-extrabold tabular-nums">
              {synth.egalitesMemeSaison} / {synth.egalitesEntreSaisons}
            </div>
          </div>
          <div className="rounded-lg border border-border p-2 text-center">
            <div className="text-xs">Moins de {SEUIL_EPISODES} épisodes</div>
            <div className="text-2xl font-extrabold tabular-nums">{synth.insuffisants}</div>
          </div>
          <div className="rounded-lg border border-border p-2 text-center">
            <div className="text-xs">Aucun épisode</div>
            <div className="text-2xl font-extrabold tabular-nums">{synth.aucun}</div>
          </div>
        </div>
      </section>

      {/* Tableau comparatif */}
      <section aria-labelledby="tableau">
        <h2 id="tableau" className="text-xl font-bold">
          Tableau comparatif
        </h2>
        <p className="mt-1 text-sm text-muted">Cliquez sur un en-tête pour trier ; sur une ligne pour voir le détail. Le CSV reprend ce tableau, dans cet ordre.</p>
        <div className="mt-2 max-h-[70vh] overflow-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-surface">
              <tr>
                {enTete('code', 'N°')}
                {enTete('nom', 'Département')}
                {!zone.region && !zone.dep && enTete('region', 'Région')}
                {enTete('total', 'Épisodes')}
                {MOIS_COURTS.map((m, i) => enTete(`m${i}`, m, MOIS[i]))}
                {enTete('dominant', 'Mois dominant')}
                {enTete('part', 'Part')}
              </tr>
            </thead>
            <tbody>
              {lignes.map((s) => (
                <tr key={s.code} className={`cursor-pointer border-t border-border hover:bg-black/5 ${selection === s.code ? 'bg-black/10' : ''}`} onClick={() => setSelection(s.code)}>
                  <td className="px-1.5 py-0.5 tabular-nums">{s.code}</td>
                  <td className="whitespace-nowrap px-1.5">{nomDep(s.code)}</td>
                  {!zone.region && !zone.dep && <td className="whitespace-nowrap px-1.5">{REGION_PAR_DEPARTEMENT[s.code]}</td>}
                  <td className="px-1.5 text-right font-semibold tabular-nums">{s.total}</td>
                  {s.mois.map((n, m) => {
                    const dom = s.dominants.includes(m) && s.statut !== 'insuffisant';
                    return (
                      <td key={m} className="px-1.5 text-right tabular-nums" style={dom ? { background: COULEURS_MOIS[m].fond, color: COULEURS_MOIS[m].texte, fontWeight: 700 } : undefined}>
                        {n}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-1.5">{libelleDominant(s)}</td>
                  <td className="px-1.5 text-right tabular-nums">{s.statut === 'ok' || s.statut === 'egalite' ? pourcent(s.part) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-muted">
        Données : {donnees.source}, {donnees.url}
        {donnees.extraction ? `, extraction du ${dateLongue(donnees.extraction)}` : ''} ({donnees.licence}). Épisodes de {dateLongue(donnees.premiereDate)} à {dateLongue(donnees.derniereDate)}. Saisons : hiver = décembre à février, printemps = mars à mai, été = juin à août, automne = septembre à novembre.
      </p>
    </div>
  );
}
