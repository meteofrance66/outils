'use client';

import SelecteurZone from './SelecteurZone';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ajouterJours } from '@/lib/carte-meteo/previsions-modeles';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { departementsDeLaRegion } from '@/lib/carte-meteo/regions-fr';
import { avecFlocons, chargerJourChamps } from '@/lib/carte-meteo/donnees-champs';
import { THEMES_CHAMPS, dessinerPlancheChamps, jourLong, prechargerPictos, titreAuto, type EcritCarte, type PointChampJour, type ThemeChamp } from '@/lib/carte-meteo/planche-champs';
import { REPERES_66, useGeoChamps } from './useGeoChamps';
import { exporterCanevas } from '@/lib/carte-meteo/ExportJpg';
import { LARGEUR_IMPRESSION_DEFAUT_CM, suffixeFichier, tailleCanevas, type IdFormatExport } from '@/lib/carte-meteo/formats-export';
import { ChoixFormatExport } from './FormatExport';
import TableauChamps from './TableauChamps';
import RetenirChamps from './RetenirChamps';

/** Formats propres à cette planche, en plus des quatre formats communs (4:5, 16:9, 9:16, presse imprimée). */
const FORMATS = [
  { id: 'carre', titre: 'Carré 1:1', detail: '1200 × 1200 px', l: 1200, h: 1200, vignette: [30, 30] as [number, number] },
  { id: 'pinterest', titre: 'Pinterest 2:3', detail: '1000 × 1500 px', l: 1000, h: 1500, vignette: [24, 36] as [number, number] },
];

type ModeleJour = 'arome' | 'harmonie' | 'cep';
const NOMS_MODELES: Record<ModeleJour, string> = { arome: 'AROME', harmonie: 'Harmonie', cep: 'CEP' };

/**
 * Modèle de chaque jour : AROME pour aujourd'hui (J0), Harmonie pour demain (J+1), puis le CEP. Si le modèle n'a pas le jour, on passe
 * au suivant de la liste. Harmonie s'arrête à J+1 : sa journée de J+2 n'est couverte qu'en partie (pas de maxi ni d'après-midi).
 */
const modelesDuJour = (k: number): ModeleJour[] => (k <= 0 ? ['arome', 'harmonie', 'cep'] : k === 1 ? ['harmonie', 'arome', 'cep'] : ['cep']);
/** La veille du premier jour (flèche de tendance) : AROME, sinon le CEP. */
const MODELES_VEILLE: ModeleJour[] = ['arome', 'cep'];

type JourLu = { points: PointChampJour[] | null; modele: ModeleJour | null };

const bouton = (actif: boolean) => `rounded-lg border px-3 py-1.5 text-sm ${actif ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`;

/**
 * Planche « cartes en couleurs » : 2 ou 4 cartes (une par jour, dès demain par défaut, ou dès aujourd'hui), champ coloré, isolignes et
 * étiquettes de fourchette, pour les maxi, les mini, la pluie, les rafales ou le résumé (pluie, rafales de 80 km/h et plus, moyennes
 * de l'après-midi au Nord et au Sud avec flèche de tendance, gel) ; France entière, région ou département (au choix, ou fixé par `departement`). Modèle par
 * jour : AROME (J0), Harmonie (J+1), puis CEP ; le CEP de la France arrive déjà lu côté serveur (`jours`), le reste est lu ici à la
 * demande. Export en JPG. La vidéo TikTok de ces cartes est sur la page vidéo.
 */
export default function PlancheChamps({ aujourdhui, jours: joursFrance, departement, joursMax = 9 }: { aujourdhui: string; jours?: Record<string, PointChampJour[] | null>; departement?: string; joursMax?: number }) {
  // Par défaut, pour toutes les zones : résumé sur 4 jours dès J0, en format Facebook.
  const [theme, setTheme] = useState<ThemeChamp>('resume');
  const [duree, setDuree] = useState<2 | 4>(4);
  const [depart, setDepart] = useState(0);
  const [formatId, setFormatId] = useState<string>('4x5');
  const [largeurCm, setLargeurCm] = useState(LARGEUR_IMPRESSION_DEFAUT_CM);
  /** Zone : « FR », « dep:66 » ou « reg:Bretagne ». Fixée par `departement` (page d'un département), sinon au choix. */
  const [zoneId, setZoneId] = useState(departement ? `dep:${departement}` : 'FR');
  const [titre1, setTitre1] = useState('');
  const [titre2, setTitre2] = useState('');
  /** Prévisions lues, par zone (France ou département) puis par jour, avec le modèle qui les a données. */
  const [lus, setLus] = useState<Record<string, Record<string, JourLu>>>({});
  const [chargement, setChargement] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propre = FORMATS.find((f) => f.id === formatId);
  const dessin = propre ? { l: propre.l, h: propre.h, echelle: 1, dpi: undefined as number | undefined } : tailleCanevas(formatId as IdFormatExport, largeurCm);
  const format = { id: propre ? propre.id : suffixeFichier(formatId as IdFormatExport, largeurCm), l: dessin.l, h: dessin.h };
  // Codes des départements de la zone : null pour la France, un seul pour un département, plusieurs pour une région.
  const codes = useMemo(() => (zoneId === 'FR' ? null : zoneId.startsWith('dep:') ? [zoneId.slice(4)] : departementsDeLaRegion(zoneId.slice(4))), [zoneId]);
  const zoneApi = codes === null ? null : codes.length === 1 ? codes[0] : codes;
  const nomZone = zoneId === 'FR' ? 'FRANCE' : (zoneId.startsWith('dep:') ? (DEPARTEMENTS_FR[zoneId.slice(4)] ?? zoneId.slice(4)) : zoneId.slice(4)).toUpperCase();
  const zone = zoneId;

  // Jusqu'à J+8 (échéance utile du CEP) ; on peut commencer dès aujourd'hui (J0).
  const departMax = Math.max(0, joursMax - duree);
  const departEff = Math.min(depart, departMax);
  const isos = useMemo(() => Array.from({ length: duree }, (_, k) => ajouterJours(aujourdhui, departEff + k)), [aujourdhui, departEff, duree]);
  const auto = titreAuto(theme, isos, codes ? nomZone : undefined);
  const titre: [string, string] = [titre1.trim() || auto[0], titre2.trim() || auto[1]];

  // Jours voulus : ceux de la planche, plus la veille du premier pour la flèche de tendance du résumé.
  const veilleIso = ajouterJours(isos[0], -1);
  const voulus = useMemo(() => (theme === 'resume' ? [veilleIso, ...isos] : isos), [theme, veilleIso, isos]);
  const connus = useMemo(() => lus[zone] ?? {}, [lus, zone]);

  useEffect(() => {
    const manquants = voulus.filter((d) => !(d in connus));
    if (manquants.length === 0) return;
    const controleur = new AbortController();
    const indice = (iso: string) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${aujourdhui}T12:00:00Z`)) / 86_400_000);
    // Un jour : le premier modèle de sa liste qui a une prévision (le CEP de la France est déjà lu côté serveur).
    const lire = async (iso: string): Promise<JourLu> => {
      for (const m of indice(iso) < 0 ? MODELES_VEILLE : modelesDuJour(indice(iso))) {
        const points = m === 'cep' && !codes && joursFrance?.[iso] ? await avecFlocons(joursFrance[iso]!, m, iso, controleur.signal) : await chargerJourChamps(m, iso, zoneApi, controleur.signal).catch((e: Error) => (e.name === 'AbortError' ? Promise.reject(e) : null));
        if (points && points.length > 0) {
          await prechargerPictos([points]);
          return { points, modele: m };
        }
      }
      return { points: null, modele: null };
    };
    setChargement(true);
    Promise.all(manquants.map(async (iso) => [iso, await lire(iso)] as const))
      .then((r) => setLus((avant) => ({ ...avant, [zone]: { ...avant[zone], ...Object.fromEntries(r) } })))
      .catch(() => {})
      .finally(() => {
        if (!controleur.signal.aborted) setChargement(false);
      });
    return () => controleur.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voulus, connus, zone, joursFrance, aujourdhui]);

  const geo = useGeoChamps(zoneApi ?? undefined, zoneId === 'dep:66' ? REPERES_66 : undefined);
  // Aujourd'hui (J0) : la pluie compte à partir de 5 h du matin (le reste de la nuit est déjà passé).
  const joursPlanche = useMemo(
    () => isos.map((iso) => ({ iso, points: iso === aujourdhui ? (connus[iso]?.points?.map((p) => (p.pluie5 != null ? { ...p, pluie: p.pluie5 } : p)) ?? null) : (connus[iso]?.points ?? null) })),
    [isos, connus, aujourdhui]
  );
  const veille = connus[veilleIso]?.points ?? null;
  const pret = !!geo && isos.every((iso) => iso in connus) && (theme !== 'resume' || veilleIso in connus);
  // Source écrite sur l'image : les modèles réellement utilisés, dans l'ordre des jours.
  const modelesUtilises = [...new Set(isos.map((iso) => connus[iso]?.modele).filter((m): m is ModeleJour => !!m))];
  const sourceTexte = modelesUtilises.length ? `Prévisions : ${modelesUtilises.map((m) => NOMS_MODELES[m]).join(', ')}` : 'Prévisions indisponibles';

  // Passage (run) de chaque modèle utilisé, écrit dans le tableau : « run 12z du 19/12 ».
  const [runs, setRuns] = useState<Partial<Record<ModeleJour, string>>>({});
  const modelesALire = modelesUtilises.filter((m) => !(m in runs)).join(',');
  useEffect(() => {
    if (!modelesALire) return;
    let actif = true;
    for (const m of modelesALire.split(',') as ModeleJour[]) {
      fetch(`/api/carte-meteo/run/?modele=${m}`)
        .then((r) => (r.ok ? (r.json() as Promise<{ z?: string | null; date?: string | null }>) : null))
        .catch(() => null)
        .then((j) => actif && setRuns((x) => ({ ...x, [m]: j?.z ? `run ${j.z}${j.date ? ` du ${j.date.slice(8, 10)}/${j.date.slice(5, 7)}` : ''}` : '' })));
    }
    return () => {
      actif = false;
    };
  }, [modelesALire]);
  const modelesEcrits = isos.map((iso) => {
    if (!(iso in connus)) return '…';
    const m = connus[iso].modele;
    return m ? [NOMS_MODELES[m], runs[m]].filter(Boolean).join(' · ') : 'Pas de prévision';
  });
  const nomFichierZone = `${nomZone.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')}-${theme}-${isos[0]}-${duree}-jours`;

  /** Ce que le dernier dessin a écrit sur chaque carte : repris dans le tableau des valeurs. */
  const [ecrits, setEcrits] = useState<EcritCarte[][]>([]);
  useEffect(() => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx || !geo) return;
    c.width = format.l;
    c.height = format.h;
    const journal: EcritCarte[][] = [];
    dessinerPlancheChamps({ ctx, largeur: format.l, hauteur: format.h, theme, jours: joursPlanche, titre, geo, source: sourceTexte, veille, journal });
    setEcrits(journal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, format.l, format.h, theme, joursPlanche, veille, titre[0], titre[1], sourceTexte]);

  const exporter = async () => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(format.l * dessin.echelle);
    cv.height = Math.round(format.h * dessin.echelle);
    const ctx = cv.getContext('2d');
    if (!ctx || !geo) return;
    // Presse imprimée : le dessin est refait à l'échelle voulue (texte et formes nets), pas agrandi après coup.
    ctx.scale(dessin.echelle, dessin.echelle);
    dessinerPlancheChamps({ ctx, largeur: format.l, hauteur: format.h, theme, jours: joursPlanche, titre, geo, source: sourceTexte, veille });
    await exporterCanevas(cv, `carte-${nomFichierZone}-${format.id}`, 'jpg', dessin.dpi);
  };

  return (
    <section id="planche-champs" className="scroll-mt-20">
      <h2 className="text-2xl font-extrabold">{`${codes ? nomZone.charAt(0) + nomZone.slice(1).toLowerCase() : 'France'} : cartes en couleurs sur 2 ou 4 jours`}</h2>
      <p className="mt-2 max-w-3xl text-muted">
        Une carte par jour, en couleurs, avec les lignes de même valeur et les fourchettes écrites dessus (« 22 à 24°C ») : températures maxi ou mini, pluie, rafales, ou le résumé (pluie, rafales de 80 km/h et plus,
        température de l&apos;après-midi avec une flèche de tendance, gel). Modèles : AROME pour aujourd&apos;hui, Harmonie pour demain, puis CEP ; valeurs {codes ? 'des villes et des communes de montagne' : 'des 96 départements'} lissées. Titre
        modifiable, export en JPG.
      </p>
      <div className="mt-4 flex flex-col gap-6 lg:flex-row">
        <div className="flex flex-col gap-4 lg:w-80">
          {!departement && (
            <SelecteurZone valeur={zoneId} onChange={setZoneId} valeurFrance="FR" />
          )}
          <div>
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Thème</span>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(THEMES_CHAMPS) as ThemeChamp[]).map((id) => (
                <button key={id} type="button" aria-pressed={theme === id} onClick={() => setTheme(id)} className={bouton(theme === id)}>
                  {THEMES_CHAMPS[id].libelle}
                </button>
              ))}
            </div>
            {theme === 'resume' && (
              <span className="mt-1 block text-xs text-muted">
                Pluie en couleurs, rafales de 80 km/h et plus écrites sur la carte, température moyenne de l&apos;après-midi au Nord et au Sud (une seule moyenne pour une région ou un département) avec une flèche (hausse ou baisse sur la carte précédente), « GEL » si le matin gèle en plaine sur plus de 3
                départements (France entière).
              </span>
            )}
          </div>
          <div>
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Nombre de cartes</span>
            <div className="flex gap-2">
              {([2, 4] as const).map((d) => (
                <button key={d} type="button" aria-pressed={duree === d} onClick={() => setDuree(d)} className={bouton(duree === d)}>
                  {d} jours
                </button>
              ))}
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
            <span className="mt-1 block text-xs text-muted">
              Modèle de chaque carte : {isos.map((iso, k) => `${NOMS_MODELES[(connus[iso]?.modele ?? modelesDuJour(departEff + k)[0]) as ModeleJour]}`).join(', ')}.
            </span>
          </label>
        </div>
        <div className="min-w-0 flex-1">
          {(!geo || chargement) && <p className="text-muted">{!geo ? 'Chargement du fond de carte…' : 'Chargement des prévisions…'}</p>}
          <canvas ref={canvasRef} className="h-auto w-full rounded-lg shadow" style={{ aspectRatio: `${format.l} / ${format.h}`, maxWidth: format.l > format.h ? 760 : 540 }} />
        </div>
        {/* À droite de la planche : format, titre et export. */}
        <div className="flex flex-col gap-4 lg:w-72">
          <div className="text-sm font-medium">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Format de l’image</span>
            <ChoixFormatExport compact format={formatId} onFormat={setFormatId} largeurCm={largeurCm} onLargeurCm={setLargeurCm} supplementaires={FORMATS.map((f) => ({ id: f.id, titre: f.titre, detail: f.detail, vignette: f.vignette }))} note={false} />
          </div>
          <label className="text-sm font-medium">
            <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-primary">Titre (bandeau rouge)</span>
            <input value={titre1} onChange={(e) => setTitre1(e.target.value)} placeholder={auto[0]} className="mb-2 w-full rounded-lg border border-border bg-surface p-1.5 text-sm" />
            <input value={titre2} onChange={(e) => setTitre2(e.target.value)} placeholder={auto[1]} className="w-full rounded-lg border border-border bg-surface p-1.5 text-sm" />
            <span className="mt-1 block text-xs text-muted">Vide : titre automatique.</span>
          </label>
          <button type="button" onClick={exporter} disabled={!pret} className="rounded-lg bg-primary px-4 py-2 font-bold text-white disabled:opacity-50">
            Exporter la planche en JPG
          </button>
          {(codes === null || codes.length === 1) && (
            <a href={`/outils/carte-meteo/video/?type=cartes&zone=${codes?.[0] ?? 'FR'}&format=tiktok`} className="rounded-lg border-2 border-primary bg-surface px-4 py-2 text-center text-sm font-semibold text-primary hover:bg-primary hover:text-white">
              🎬 Vidéo TikTok de ces cartes →
            </a>
          )}
        </div>
      </div>
      <TableauChamps jours={joursPlanche} ecrits={ecrits} theme={theme} titre={titre} modeles={modelesEcrits} france={codes === null} nomFichier={`tableau-${nomFichierZone}`} />
      <RetenirChamps
        jours={joursPlanche}
        pret={pret}
        theme={theme}
        codes={codes}
        nomZone={zoneId === 'FR' ? 'France' : zoneId.startsWith('dep:') ? `${DEPARTEMENTS_FR[zoneId.slice(4)] ?? zoneId.slice(4)} (${zoneId.slice(4)})` : zoneId.slice(4)}
        source={sourceTexte}
        nomFichier={`a-retenir-${nomFichierZone}`}
      />
    </section>
  );
}
