'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import CarteAtmo, { FOND, pourcent, type Effectifs } from './CarteAtmo';
import TexteSurCarte from '@/components/carte-meteo/TexteSurCarte';
import { useFormatExport } from '@/components/carte-meteo/FormatExport';
import BoutonGif from '@/components/carte-meteo/BoutonGif';
import { useGifJours } from '@/components/carte-meteo/useGifJours';
import { avancementVideo } from '@/lib/carte-meteo/video-gif';
import { chargerContours, type Contour } from '@/lib/records-temperature/contours';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { appartientARegion } from '@/lib/carte-meteo/regions-fr';
import OptionsZonesFrance from '@/components/carte-meteo/OptionsZonesFrance';
import { chargerContoursCommunes, type ContourCommune } from '@/lib/eau-qui-manque/geometrie';
import type { CarteTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { CLASSES_ATMO, MENTION_ATMO, MENTION_CAMS, POLLUANTS, classe, indiceDe, responsables, type ReponseAtmo } from '@/lib/pollution/atmo-commun';

const TAILLES = { origine: [1040, 1300], '4x5': [1080, 1350], print: [1080, 1350], '16x9': [1920, 1080], '9x16': [1080, 1920] } as const;
const nomDep = (code: string) => DEPARTEMENTS_FR[code] ?? code;
const depDe = (commune: string) => (commune.startsWith('97') ? commune.slice(0, 3) : commune.slice(0, 2));
const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const jourLong = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
const heureMaj = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(':', 'h');
};
/** Nom d'un polluant dans une phrase (« l'ozone », « les particules fines PM2,5 »). */
const polluantDansPhrase = (nom: string) => {
  const p = POLLUANTS.find((x) => x.nom === nom);
  if (!p) return nom;
  return p.indice === 3 ? 'l’ozone' : p.indice >= 4 ? `les ${p.long}` : `le ${p.long}`;
};

/** « de » devant un groupe nominal : « de l’ozone », « du dioxyde d’azote », « des particules fines PM2,5 ». */
const deContracte = (groupe: string) => (groupe.startsWith('les ') ? `des ${groupe.slice(4)}` : groupe.startsWith('le ') ? `du ${groupe.slice(3)}` : `de ${groupe}`);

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

type Source = 'atmo' | 'cams';
const SOURCES: { id: Source; libelle: string; aide: string }[] = [
  { id: 'atmo', libelle: 'Indice ATMO officiel (hier, aujourd’hui, demain)', aide: 'Indice publié par les observatoires régionaux (AASQA), via Atmo France' },
  { id: 'cams', libelle: 'Prévision Copernicus (hier et 4 jours)', aide: 'Prévision européenne CAMS (ensemble de modèles, maille de 10 km), indice calculé avec les seuils ATMO' },
];
const ecartJours = (de: string, a: string) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
const libelleJour = (n: number) => (n === -1 ? 'Hier' : n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n === 2 ? 'Après-demain' : n < 0 ? `J${n}` : `J+${n}`);
interface EtatSource {
  donnees?: ReponseAtmo;
  erreur?: string;
  attente?: string;
}

/** Carte de la qualité de l'air (indice ATMO d'Atmo France) par commune, d'hier à demain, exportable pour les réseaux. */
export default function QualiteAir() {
  const [source, setSource] = useState<Source>('atmo');
  const [parSource, setParSource] = useState<Partial<Record<Source, EtatSource>>>({});
  const etatSource = parSource[source];
  const donnees = etatSource?.donnees ?? null;
  const [contoursFrance, setContoursFrance] = useState<ContourCommune[] | null>(null);
  const [contoursDep, setContoursDep] = useState<ContourCommune[] | null>(null);
  const [departements, setDepartements] = useState<Contour[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Jour choisi (AAAA-MM-JJ) ; par défaut, aujourd'hui (ou le premier jour à venir). */
  const [dateJour, setDateJour] = useState<string | null>(null);
  const [region, setRegion] = useState('');
  const [dep, setDep] = useState('');
  const [titreLibre, setTitreLibre] = useState<string | null>(null);
  const [sousTitreLibre, setSousTitreLibre] = useState<string | null>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [exportEnCours, setExportEnCours] = useState(false);
  const gif = useGifJours();
  const carteRef = useRef<HTMLDivElement>(null);
  const formatExport = useFormatExport('origine', { note: 'L’aperçu est dessiné au format choisi : l’image exportée est identique, à la résolution du format.' });
  const origine = formatExport.format === '16x9' && !formatExport.en16x9;
  const [W, H] = TAILLES[origine ? 'origine' : formatExport.format];

  useEffect(() => {
    Promise.all([chargerContoursCommunes(), chargerContours()])
      .then(([cf, deps]) => {
        setContoursFrance(cf);
        setDepartements(deps);
      })
      .catch((e: Error) => setErreur(e.message));
  }, []);
  // Indices de la source choisie, chargés une fois ; Copernicus peut répondre « en préparation » (202) : on réessaie toutes les 30 s.
  const dejaCharge = !!etatSource;
  useEffect(() => {
    if (dejaCharge) return;
    let actif = true;
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const charger = () =>
      fetch(`/api/pollution/${source}/`)
        .then(async (r) => {
          const j = (await r.json().catch(() => ({}))) as ReponseAtmo & { erreur?: string };
          if (!actif) return;
          if (r.status === 202) {
            setParSource((p) => ({ ...p, [source]: { attente: j.erreur ?? 'Préparation en cours…' } }));
            minuterie = setTimeout(charger, 30_000);
          } else if (!r.ok) setParSource((p) => ({ ...p, [source]: { erreur: j.erreur ?? `HTTP ${r.status}` } }));
          else setParSource((p) => ({ ...p, [source]: { donnees: j } }));
        })
        .catch((e: Error) => actif && setParSource((p) => ({ ...p, [source]: { erreur: e.message } })));
    setParSource((p) => ({ ...p, [source]: { attente: 'Chargement…' } }));
    charger();
    return () => {
      actif = false;
      clearTimeout(minuterie);
      // Chargement interrompu (autre source choisie) : on le relancera au retour sur cette source.
      setParSource((p) => (p[source]?.donnees || p[source]?.erreur ? p : { ...p, [source]: undefined }));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);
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

  const jour = donnees ? (donnees.jours.find((j) => j.date === dateJour) ?? donnees.jours.find((j) => j.date >= donnees.aujourdhui) ?? donnees.jours[0] ?? null) : null;
  const contoursCarte = dep && contoursDep ? contoursDep : contoursFrance;
  // Métropole seulement : les communes d'outre-mer (97x) et du Pacifique (98x) du fichier de contours étireraient le cadre de la carte de France.
  const codesTous = useMemo(() => (contoursFrance ? contoursFrance.map((c) => c.code).filter((c) => !/^9[78]/.test(c)) : []), [contoursFrance]);
  const codesZone = useMemo(() => (dep ? codesTous.filter((c) => depDe(c) === dep) : region ? codesTous.filter((c) => appartientARegion(depDe(c), region)) : codesTous), [codesTous, region, dep]);
  const zone = useMemo(() => new Set(codesZone), [codesZone]);
  const nomZone = dep ? `${nomDep(dep)} (${dep})` : region || 'France métropolitaine';
  const departementsCarte = useMemo(
    () => (dep ? departements.filter((d) => d.code === dep) : region ? departements.filter((d) => appartientARegion(d.code, region)) : departements),
    [departements, dep, region],
  );
  const depsRegion = useMemo(() => [...new Set(codesTous.map(depDe))].filter((c) => !region || appartientARegion(c, region)).sort(), [codesTous, region]);

  const effectifs = useMemo<Effectifs>(() => {
    const n: Effectifs = {};
    if (!jour) return n;
    for (const c of codesZone) {
      const q = indiceDe(jour.communes, c)?.[0] ?? 0;
      n[q] = (n[q] ?? 0) + 1;
    }
    return n;
  }, [jour, codesZone]);
  /** Polluants qui fixent l'indice des communes en qualité dégradée ou pire, du plus fréquent au moins fréquent. */
  const polluantsEnCause = useMemo(() => {
    const n = new Map<string, number>();
    if (!jour) return [];
    for (const c of codesZone) {
      const i = indiceDe(jour.communes, c);
      if (!i || i[0] < 3 || i[0] > 6) continue;
      for (const p of responsables(i)) n.set(p, (n.get(p) ?? 0) + 1);
    }
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [jour, codesZone]);
  const pire = useMemo(() => [6, 5, 4, 3, 2, 1].find((q) => (effectifs[q] ?? 0) > 0) ?? 0, [effectifs]);
  const avecDonnee = codesZone.length - (effectifs[0] ?? 0);
  const degradees = [3, 4, 5, 6].reduce((s, q) => s + (effectifs[q] ?? 0), 0);

  const ecart = jour && donnees ? ecartJours(donnees.aujourdhui, jour.date) : 0;
  const estDemain = ecart > 0;
  const titreAuto = ecart === -1 ? 'Qualité de l’air hier' : ecart === 0 ? 'Qualité de l’air aujourd’hui' : `Qualité de l’air ${jour ? jourLong(jour.date) : ''}`;
  const cams = source === 'cams';
  const mention = cams ? MENTION_CAMS : MENTION_ATMO;
  const titre = titreLibre ?? titreAuto;
  const sousTitreAuto = !jour
    ? ''
    : !avecDonnee
      ? `${majuscule(jourLong(jour.date))} · ${nomZone} : pas d’indice publié pour cette zone.`
      : degradees === 0
        ? `${majuscule(jourLong(jour.date))} · ${nomZone} : qualité de l’air bonne ou moyenne dans toutes les communes.`
        : `${majuscule(jourLong(jour.date))} · ${nomZone} : ${pourcent(degradees / avecDonnee)} des communes en qualité dégradée ou pire${polluantsEnCause.length ? `, surtout à cause ${deContracte(polluantDansPhrase(polluantsEnCause[0][0]))}` : ''}.`;
  const sousTitre = sousTitreLibre ?? sousTitreAuto;
  const mentions = jour
    ? cams
      ? `Prévision pour le ${jourLong(jour.date)}, d’après la prévision Copernicus du ${jourLong(jour.maj.slice(0, 10))} (0 h UTC). Concentrations de la maille de 10 km la plus proche du centre de chaque commune : maximum horaire de l’ozone et du NO₂, moyenne de la journée des PM10 et PM2,5, classées avec les seuils de l’indice ATMO (indice non officiel, SO₂ non compté). Zone : ${nomZone}.`
      : `${estDemain ? 'Prévision' : ecart < 0 ? 'Indice' : 'Indice du jour'} pour le ${jourLong(jour.date)}, mise à jour du ${heureMaj(jour.maj)} (heure de Paris). Indice ATMO par commune (ou par intercommunalité selon l’observatoire régional), le plus mauvais des sous-indices NO₂, SO₂, O₃, PM10 et PM2,5. Zone : ${nomZone}.`
    : '';
  const nomFichier = `qualite-air-${jour?.date ?? ''}-${sansAccents(dep || region || 'france').replace(/[^a-z0-9]+/g, '-')}`;

  async function exporterImage() {
    if (!carteRef.current) return;
    setExportEnCours(true);
    try {
      await formatExport.exporter(carteRef.current, nomFichier, W, H, FOND);
    } finally {
      setExportEnCours(false);
    }
  }

  /** Tous les jours publiés, l'un après l'autre. */
  function exporterGif() {
    if (!donnees || !jour) return;
    const [avantDate, avantSelection] = [dateJour, selection];
    setSelection(null);
    gif.creer(donnees.jours.map((j) => j.date), setDateJour, () => formatExport.capturerGif(carteRef.current!, W, H, FOND), `${nomFichier.replace(jour.date, `du-${donnees.jours[0].date}`)}.gif`, () => {
      setDateJour(avantDate);
      setSelection(avantSelection);
    });
  }

  function texteCalcule(): string | null {
    if (!jour || !avecDonnee) return null;
    const lignes: string[] = [`${titre} (${nomZone}), ${jourLong(jour.date)}.`];
    const parClasse = CLASSES_ATMO.filter((c) => (effectifs[c.code] ?? 0) > 0).map((c) => `${c.libelle.toLowerCase()} : ${pourcent((effectifs[c.code] ?? 0) / avecDonnee)}`);
    lignes.push(`${cams ? 'Indice de qualité de l’air calculé d’après la prévision Copernicus' : 'Indice ATMO des communes'}, ${parClasse.join(' ; ')}.`);
    if (degradees > 0 && polluantsEnCause.length) lignes.push(`Polluant le plus souvent en cause dans les communes en qualité dégradée ou pire : ${polluantDansPhrase(polluantsEnCause[0][0])}.`);
    if (pire >= 4) lignes.push('Les personnes sensibles (asthmatiques, malades du cœur ou des poumons, femmes enceintes, jeunes enfants) limitent les efforts physiques intenses en plein air.');
    lignes.push(mention);
    return lignes.join('\n');
  }

  /** Données du texte IA : part des communes par classe et polluants en cause. */
  function donneesIA(): CarteTexte | null {
    if (!jour || !avecDonnee) return null;
    const rubriques: RubriqueTexte[] = [
      {
        nom: 'Part des communes par classe de l’indice ATMO (%)',
        unite: '%',
        sens: 'plus hautes',
        preposition: 'pour',
        classement: CLASSES_ATMO.filter((c) => (effectifs[c.code] ?? 0) > 0).map((c) => ({ lieu: `qualité « ${c.libelle} »`, valeur: Math.round(((effectifs[c.code] ?? 0) / avecDonnee) * 1000) / 10 })),
      },
    ];
    if (polluantsEnCause.length) {
      rubriques.push({
        nom: 'Polluants qui fixent l’indice des communes en qualité dégradée ou pire (nombre de communes)',
        unite: 'communes',
        sens: 'plus hautes',
        preposition: 'pour',
        classement: polluantsEnCause.map(([nom, n]) => ({ lieu: nom, valeur: n })),
      });
    }
    return {
      type: `${estDemain || cams ? 'Prévision' : ecart < 0 ? 'Indice de la veille' : 'Indice du jour'} de la qualité de l’air (indice ${cams ? 'calculé aux seuils ATMO' : 'ATMO'}, de Bon à Extrêmement mauvais)`,
      titre,
      periode: jourLong(jour.date),
      zone: nomZone,
      source: cams ? 'Copernicus CAMS, prévision d’ensemble européenne, indice calculé avec les seuils ATMO' : 'Atmo France / AASQA, indice ATMO',
      rubriques,
    };
  }

  // ——— Rendu ———
  const champ = 'mt-1 block w-full rounded-md border border-border bg-surface p-1.5 text-sm';
  const bouton = (actif: boolean) => `rounded-full border px-4 py-1.5 text-sm font-semibold ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`;
  const choixSource = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Source">
      {SOURCES.map((x) => (
        <button
          key={x.id}
          type="button"
          title={x.aide}
          className={bouton(source === x.id)}
          aria-pressed={source === x.id}
          onClick={() => {
            setSource(x.id);
            setDateJour(null);
            setSelection(null);
            setTitreLibre(null);
            setSousTitreLibre(null);
          }}
        >
          {x.libelle}
        </button>
      ))}
    </div>
  );
  const message = (texte: string, alerte = false) => (
    <div className="flex flex-col gap-4">
      {choixSource}
      <p className={alerte ? 'rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800' : 'text-sm text-muted'}>{texte}</p>
    </div>
  );
  if (erreur) return message(`Les contours des communes n’ont pas pu être chargés : ${erreur}`, true);
  if (etatSource?.erreur) return message(`La qualité de l’air n’a pas pu être chargée : ${etatSource.erreur}`, true);
  if (!donnees || !contoursFrance)
    return message(
      cams
        ? `${etatSource?.attente ?? 'Chargement…'} La prévision Copernicus est préparée une fois par jour (quelques minutes) ; la page se met à jour toute seule.`
        : 'Chargement des indices ATMO et des contours des communes (quelques secondes)…',
    );
  if (!donnees.jours.length || !jour) return message(cams ? 'Aucune journée de prévision disponible pour le moment.' : 'Aucun indice ATMO publié pour aujourd’hui pour le moment (publication vers 11 h).');
  const detail = selection ? (indiceDe(jour.communes, selection) ?? null) : null;

  return (
    <div className="flex flex-col gap-4">
      {choixSource}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Jour">
        {donnees.jours.map((j) => (
          <button key={j.date} type="button" className={bouton(j.date === jour.date)} aria-pressed={j.date === jour.date} onClick={() => { setDateJour(j.date); setTitreLibre(null); setSousTitreLibre(null); }}>
            {libelleJour(ecartJours(donnees.aujourdhui, j.date))} · {jourLong(j.date)}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Région
          <select className={champ} value={region} onChange={(e) => { setRegion(e.target.value); setDep(''); setSelection(null); setSousTitreLibre(null); }}>
            <option value="">France métropolitaine</option>
            <OptionsZonesFrance grandesZones="reg" />
          </select>
        </label>
        <label className="text-sm font-semibold">
          Département
          <select className={champ} value={dep} onChange={(e) => { setDep(e.target.value); setSelection(null); setSousTitreLibre(null); }}>
            <option value="">{region ? 'Toute la région' : 'Tous les départements'}</option>
            {depsRegion.map((c) => <option key={c} value={c}>{c} · {nomDep(c)}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Titre{' '}
          {titreLibre !== null && (
            <button type="button" className="text-xs font-normal text-muted underline" onClick={() => setTitreLibre(null)}>
              (automatique)
            </button>
          )}
          <input className={champ} value={titre} maxLength={80} onChange={(e) => setTitreLibre(e.target.value)} />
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
          <CarteAtmo
            ref={carteRef}
            largeur={W}
            hauteur={H}
            communes={contoursCarte!}
            indices={jour.communes}
            zone={zone}
            departements={departementsCarte}
            effectifs={effectifs}
            titre={titre}
            sousTitre={sousTitre}
            mentions={mentions}
            mention={mention}
            titreLegende={cams ? 'Indice aux seuils ATMO' : undefined}
            vueDepartement={!!dep}
            selection={selection}
            onSelection={setSelection}
          />
        </Apercu>
      )}

      <div className="flex flex-wrap items-start gap-2">
        <button type="button" disabled={exportEnCours} onClick={exporterImage} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {exportEnCours ? 'Export…' : 'Exporter en JPG'}
        </button>
        {donnees.jours.length > 1 && <BoutonGif onClick={exporterGif} disabled={exportEnCours || gif.part != null || (!!dep && !contoursDep)} />}
        {gif.part != null && <span className="text-sm font-medium" role="status">{avancementVideo('gif', gif.part)}</span>}
        {gif.erreur && <span className="text-sm text-danger" role="alert">{gif.erreur}</span>}
        <div className="w-full">
          <TexteSurCarte cible={carteRef} donnees={donneesIA} redacteur={async () => texteCalcule()} />
        </div>
      </div>

      {selection && (
        <section className="rounded-xl border border-border bg-surface p-4 text-sm" aria-label="Détail de la commune">
          {detail ? (
            <>
              <p className="font-bold">
                {jour.zones[detail[6]] || selection} <span className="font-normal text-muted">({selection})</span> :{' '}
                <span className="rounded px-2 py-0.5" style={{ background: classe(detail[0]).couleur, color: detail[0] >= 5 ? '#fff' : '#111' }}>
                  {classe(detail[0]).libelle}
                </span>
              </p>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {POLLUANTS.map((p) => (
                  <span key={p.nom}>
                    {p.nom} : <b>{classe(detail[p.indice]).libelle}</b>
                  </span>
                ))}
              </p>
            </>
          ) : (
            <p>Pas d’indice publié pour cette commune ({selection}).</p>
          )}
        </section>
      )}

      <p className="text-xs text-muted">
        Cliquez sur une commune pour son détail. {mention} {cams ? `Prévision Copernicus du ${jourLong(jour.maj.slice(0, 10))} (0 h UTC).` : `Observatoires : ${jour.sources.join(', ') || 'non précisés'}. Mise à jour : ${heureMaj(jour.maj)}.`}
      </p>
    </div>
  );
}
