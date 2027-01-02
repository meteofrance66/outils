'use client';

import SelecteurZone from './SelecteurZone';
import SelecteurZonage from './SelecteurZonage';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { THEMES_PREVISION, type ThemePrevision } from '@/lib/carte-meteo/cartes-info';
import { COORDS_DEPARTEMENTS } from '@/lib/carte-meteo/departements-coords';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { departementsDeLaRegion } from '@/lib/carte-meteo/regions-fr';
import { CADRES, type GrilleEurope, type ModeleEurope } from '@/lib/carte-meteo/isobares';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { plageCourte } from '@/lib/carte-meteo/planche-champs';
import { ECHEANCE_MAX, MODELES, ajouterJours, type ModeleSource, type PointCarte } from '@/lib/carte-meteo/previsions-modeles';
import {
  NOMBRE_COMPARES,
  arrondiCarte,
  finIncomplete,
  jourEcrit,
  modelesDeLaPeriode,
  modelesParDefaut,
  periodeEcrite,
  pointsARetenir,
  situationEurope,
  situationJet,
  type ComparaisonTexte,
} from '@/lib/carte-meteo/dossier-cartes';
import type { CarteTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { MASQUES_FRANCE, codesDeLaZone, libelleJour, nomEcheanceCarte, normaliser } from './CarteMeteo';
import { CarteEurope, MODELES_EUROPE, NOM_MODELE, chargerFond } from './CartesEurope';
import CarteInfo, { AffichageContexte, type AffichageCarte, type PointInfo } from './CarteInfo';
import ComparaisonModeles, { type ModeleCompare } from './ComparaisonModeles';
import PlancheRetenir from './PlancheRetenir';
import { nomDossier, type ThemeDossier } from '@/lib/carte-meteo/dossiers-themes';

type PointRecu = PointCarte & { dep?: string };
type Reponse = { points: PointRecu[] } | { erreur: string };
interface EcheanceEurope {
  h: number;
  valide: string;
  jet?: boolean;
}
type ListeEurope = { run: string; liste: EcheanceEurope[] } | { erreur: string };

const AFFICHAGE: AffichageCarte = { theme: null, fond: null, relief: true, reliefPourcent: 22, fleuves: null, opaciteFleuves: 100, contours: 'defaut', dateElaboration: true, reperes: false, policeValeurs: 'condensee', tailleNoms: 1.2 };
const themeDe = (id: string) => THEMES_PREVISION.find((t) => t.id === id) as ThemePrevision;
const PLUIE = themeDe('pluie-periode');
const RAFALES = themeDe('rafales-periode');
const COMPARABLES: { id: string; libelle: string; theme: ThemePrevision; titre: string }[] = [
  { id: 'pluie', libelle: '🌧️ Pluie', theme: PLUIE, titre: 'CUMULS DE PLUIE : LES MODÈLES COMPARÉS' },
  { id: 'rafales', libelle: '🚩 Rafales', theme: RAFALES, titre: 'RAFALES MAXIMALES : LES MODÈLES COMPARÉS' },
  { id: 'tmax', libelle: '🌡️ Maximales', theme: themeDe('tmax-periode'), titre: 'TEMPÉRATURES MAXIMALES : LES MODÈLES COMPARÉS' },
  { id: 'tmin', libelle: '❄️ Minimales', theme: themeDe('tmin-periode'), titre: 'TEMPÉRATURES MINIMALES : LES MODÈLES COMPARÉS' },
  { id: 'neige', libelle: '🌨️ Neige en plaine', theme: themeDe('neige-periode'), titre: 'NEIGE FRAÎCHE : LES MODÈLES COMPARÉS' },
];
/** Neige fraîche en montagne (communes à 1 000 m et plus) : lue à part, les points de la période sont ceux de plaine. */
const NEIGE_MONTAGNE = themeDe('neige-montagne-periode');
/** Thèmes du dossier : les cartes de la période, la grandeur comparée entre modèles et le texte « à retenir » changent avec le thème. */
const THEMES_DOSSIER: { id: ThemeDossier; libelle: string; cartes: ThemePrevision[]; comparaison: string }[] = [
  { id: 'tempete', libelle: nomDossier('tempete'), cartes: [RAFALES, themeDe('risque-tempete-periode'), PLUIE], comparaison: 'rafales' },
  { id: 'orages', libelle: nomDossier('orages'), cartes: [themeDe('orages'), PLUIE, RAFALES], comparaison: 'pluie' },
  { id: 'canicules', libelle: nomDossier('canicules'), cartes: [themeDe('tmax-periode'), themeDe('tmin-periode'), themeDe('risque-chaleur-periode')], comparaison: 'tmax' },
  { id: 'pluies', libelle: nomDossier('pluies'), cartes: [PLUIE, themeDe('risque-pluie-periode'), RAFALES], comparaison: 'pluie' },
  { id: 'froid', libelle: nomDossier('froid'), cartes: [themeDe('tmin-periode'), themeDe('tmax-periode'), themeDe('risque-froid-periode')], comparaison: 'tmin' },
  { id: 'neige', libelle: nomDossier('neige'), cartes: [NEIGE_MONTAGNE, themeDe('neige-periode'), themeDe('tmin-periode')], comparaison: 'neige' },
];
const infos = (m: string) => MODELES.find((x) => x.id === m)!;
const CLE_CHOIX_DOSSIER = 'dossier-cartes-choix-v1';
/** Dernière échéance (J+n) du CEP sur les cartes Europe ; au-delà, GFS. */
const FIN_CEP_EUROPE = 10;

/** « Dossier complet » : jet stream et isobares d'une date, pluie et rafales d'une période, comparaison des modèles, et la planche qui les résume. */
export default function DossierCartes({ aujourdhui }: { aujourdhui: string }) {
  const [zone, setZone] = useState('france');
  const [zonageFin, setZonageFin] = useState(false);
  const [zonageRegion, setZonageRegion] = useState(false);
  const [themeId, setThemeId] = useState<string>('tempete');
  const [date, setDate] = useState(aujourdhui);
  const [debut, setDebut] = useState(aujourdhui);
  const [fin, setFin] = useState(ajouterJours(aujourdhui, 2));
  const [principalChoisi, setPrincipal] = useState<ModeleSource | null>(null);
  const [comparesChoisis, setCompares] = useState<ModeleSource[] | null>(null);
  const [grandeur, setGrandeur] = useState('rafales');
  const [logoChoisi, setLogo] = useState<string | null>(null);
  const [modeleEuropeChoisi, setModeleEurope] = useState<ModeleEurope>('cep');
  // Choix gardés dans le navigateur, même onglet fermé : zone, thème, modèles, logo, et les dates si elles ne sont pas passées.
  const [choixLus, setChoixLus] = useState(false);
  useEffect(() => {
    try {
      const e = JSON.parse(localStorage.getItem(CLE_CHOIX_DOSSIER) ?? 'null') as Record<string, unknown> | null;
      if (e) {
        const prendre = <T,>(champ: string, appliquer: (valeur: T) => void) => {
          if (champ in e && e[champ] !== undefined) appliquer(e[champ] as T);
        };
        prendre<string>('zone', setZone);
        prendre<boolean>('zonageFin', setZonageFin);
        prendre<boolean>('zonageRegion', setZonageRegion);
        if (THEMES_DOSSIER.some((t) => t.id === e.themeId)) setThemeId(e.themeId as string);
        prendre<ModeleSource | null>('principalChoisi', setPrincipal);
        prendre<ModeleSource[] | null>('comparesChoisis', setCompares);
        if (COMPARABLES.some((c) => c.id === e.grandeur)) setGrandeur(e.grandeur as string);
        prendre<string | null>('logoChoisi', setLogo);
        prendre<ModeleEurope>('modeleEuropeChoisi', setModeleEurope);
        const jourValide = (x: unknown): x is string => typeof x === 'string' && x >= aujourdhui && x <= ajouterJours(aujourdhui, ECHEANCE_MAX.cep);
        if (jourValide(e.debut) && jourValide(e.fin) && e.debut <= e.fin) {
          setDebut(e.debut);
          setFin(e.fin);
        }
        if (jourValide(e.date)) setDate(e.date);
      }
    } catch {
      // rien de gardé ou stockage bloqué
    }
    // « ?theme=neige » (liens des dossiers en haut du Studio) : ce thème, quel que soit celui gardé.
    const demande = THEMES_DOSSIER.find((t) => t.id === new URLSearchParams(window.location.search).get('theme'));
    if (demande) {
      setThemeId(demande.id);
      setGrandeur(demande.comparaison);
    }
    setChoixLus(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!choixLus) return;
    try {
      localStorage.setItem(CLE_CHOIX_DOSSIER, JSON.stringify({ zone, zonageFin, zonageRegion, themeId, principalChoisi, comparesChoisis, grandeur, logoChoisi, modeleEuropeChoisi, date, debut, fin }));
    } catch {
      // stockage bloqué
    }
  }, [choixLus, zone, zonageFin, zonageRegion, themeId, principalChoisi, comparesChoisis, grandeur, logoChoisi, modeleEuropeChoisi, date, debut, fin]);
  const [reponses, setReponses] = useState<Record<string, Reponse>>({});
  const [essai, setEssai] = useState(0);

  const dep = zone.startsWith('dep:') ? zone.slice(4) : null;
  const codes = useMemo(() => codesDeLaZone(zone), [zone]);
  const limite = ajouterJours(aujourdhui, ECHEANCE_MAX.cep);
  // Sans logo par défaut ; le choix reste libre dans la liste.
  const logoId = logoChoisi ?? 'aucun';
  const nomZone = zone === 'france' ? 'France' : dep ? `${DEPARTEMENTS_FR[dep]} (${dep})` : zone.slice(4);
  const centre = useMemo(() => {
    const l = codes.map((c) => COORDS_DEPARTEMENTS[c]).filter(Boolean);
    return { lat: l.reduce((s, c) => s + c.lat, 0) / l.length, lon: l.reduce((s, c) => s + c.lon, 0) / l.length };
  }, [codes]);

  // Modèles : ceux qui vont jusqu'au dernier jour de la période et qui sont publiés pour la zone.
  const proposes = useMemo(() => modelesDeLaPeriode(aujourdhui, fin, dep), [aujourdhui, fin, dep]);
  const zonesFines = zonageFin && zone === 'france';
  const cleDe = (m: string) => `${m}|${zone}${zonesFines ? '|fin' : ''}|${debut}|${fin}`;
  // Un modèle sans donnée cède sa place au suivant de la liste.
  const enErreur = proposes.filter((m) => {
    const r = reponses[cleDe(m)];
    return r && 'erreur' in r;
  });
  const defautsDisponibles = modelesParDefaut(aujourdhui, fin, dep, enErreur);
  const defauts = defautsDisponibles.length >= 2 ? defautsDisponibles : modelesParDefaut(aujourdhui, fin, dep);
  const gardes = comparesChoisis ? proposes.filter((m) => comparesChoisis.includes(m)) : [];
  const compares = gardes.length >= 2 ? gardes : defauts;
  const principal = principalChoisi && proposes.includes(principalChoisi) ? principalChoisi : defauts[0];

  const demandes = [principal, ...compares.filter((m) => m !== principal)];
  const suivant = demandes.find((m) => !reponses[cleDe(m)]) ?? null;

  // Un modèle après l'autre : la carte de France de plusieurs modèles à la fois chargerait trop le serveur.
  useEffect(() => {
    if (!suivant) return;
    const controleur = new AbortController();
    const requeteZone = zone === 'france' ? (zonesFines ? '&zones=9' : '') : dep ? `&dep=${dep}` : `&deps=${departementsDeLaRegion(zone.slice(4)).join(',')}`;
    // Court délai : pas de demande pour chaque date intermédiaire pendant un réglage.
    const minuteur = setTimeout(async () => {
      let reponse: Reponse;
      try {
        const r = await fetch(`/api/carte-meteo/previsions/?modele=${suivant}&date=${debut}&fin=${fin}${requeteZone}`, { signal: controleur.signal });
        const json = (await r.json().catch(() => null)) as { points?: PointRecu[]; erreur?: string } | null;
        reponse = r.ok && json?.points?.length ? { points: json.points } : { erreur: json?.erreur ?? 'Prévisions momentanément indisponibles' };
      } catch {
        reponse = { erreur: 'Connexion interrompue' };
      }
      if (!controleur.signal.aborted) setReponses((x) => ({ ...x, [`${suivant}|${zone}${zonesFines ? '|fin' : ''}|${debut}|${fin}`]: reponse }));
    }, 250);
    return () => {
      clearTimeout(minuteur);
      controleur.abort();
    };
  }, [suivant, zone, zonesFines, dep, debut, fin]);

  // Thème « Neige » : les communes de montagne du modèle principal (1 000 m et plus), en plus des points de plaine.
  const avecMontagne = THEMES_DOSSIER.find((t) => t.id === themeId)!.cartes.some((t) => t.montagne);
  const cleMontagne = `${principal}|${zone}|${debut}|${fin}`;
  const [montagnes, setMontagnes] = useState<Record<string, PointRecu[] | null>>({});
  useEffect(() => {
    if (!avecMontagne || cleMontagne in montagnes) return;
    const controleur = new AbortController();
    const requeteZone = zone === 'france' ? '' : dep ? `&dep=${dep}` : `&deps=${departementsDeLaRegion(zone.slice(4)).join(',')}`;
    const minuteur = setTimeout(async () => {
      let points: PointRecu[] | null = null;
      try {
        const r = await fetch(`/api/carte-meteo/previsions/?modele=${principal}&date=${debut}&fin=${fin}${requeteZone}&montagne=1&alt=1000`, { signal: controleur.signal });
        const json = (await r.json().catch(() => null)) as { points?: PointRecu[] } | null;
        points = r.ok && json?.points?.length ? json.points : null;
      } catch {
        points = null;
      }
      if (!controleur.signal.aborted) setMontagnes((x) => ({ ...x, [cleMontagne]: points }));
    }, 250);
    return () => {
      clearTimeout(minuteur);
      controleur.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avecMontagne, cleMontagne]);
  const pointsMontagne = montagnes[cleMontagne] ?? null;

  const pointsDe = (m: ModeleSource): PointRecu[] | null => {
    const r = reponses[cleDe(m)];
    return r && 'points' in r ? r.points : null;
  };
  const erreurDe = (m: ModeleSource) => {
    const r = reponses[cleDe(m)];
    return r && 'erreur' in r ? r.erreur.replace(/\.$/, '') : null;
  };
  const versPoints = (theme: ThemePrevision, points: PointRecu[] | null): PointInfo[] =>
    (points ?? []).flatMap((p) => {
      if (zone === 'france' && MASQUES_FRANCE.has(p.code)) return [];
      const c = p.lat != null && p.lon != null ? { lat: p.lat, lon: p.lon } : COORDS_DEPARTEMENTS[p.code];
      const v = theme.valeur(p);
      if (!c || v == null || !Number.isFinite(v)) return [];
      return [
        {
          code: p.code,
          // Carte de France : un point par département (pour la pluie, sa commune la plus arrosée), nommé par le département.
          nom: zone === 'france' ? DEPARTEMENTS_FR[p.code] ?? p.nom : p.nom,
          dep: p.dep ?? dep ?? p.code,
          lat: c.lat,
          lon: c.lon,
          valeur: theme.unite === '°' ? v : arrondiCarte(v, theme.unite),
          direction: theme.direction?.(p) ?? null,
        },
      ];
    });
  const finDe = (m: ModeleSource) => finIncomplete((pointsDe(m) ?? []).map((x) => x.finPeriode), fin);

  // Cartes Europe de la date : CEP, ou GFS au-delà de J+10.
  const [listes, setListes] = useState<Partial<Record<ModeleEurope, ListeEurope>>>({});
  const [grilles, setGrilles] = useState<Record<string, GrilleEurope>>({});
  const [fond, setFond] = useState<{ terres: string; frontieres: string } | null>(null);
  const [erreurEurope, setErreurEurope] = useState<string | null>(null);
  const auDelaDuCep = date > ajouterJours(aujourdhui, FIN_CEP_EUROPE);
  const modeleEurope: ModeleEurope = auDelaDuCep ? 'gfs' : modeleEuropeChoisi;
  const listeEurope = listes[modeleEurope];
  useEffect(() => {
    chargerFond(CADRES.cep)
      .then(setFond)
      .catch(() => setErreurEurope('Fond de carte Europe indisponible.'));
  }, [essai]);
  useEffect(() => {
    if (listeEurope) return;
    const controleur = new AbortController();
    const noter = (l: ListeEurope) => setListes((x) => ({ ...x, [modeleEurope]: l }));
    fetch(`/api/carte-meteo/europe/?modele=${modeleEurope}`, { signal: controleur.signal })
      .then(async (r) => {
        const json = (await r.json().catch(() => null)) as { run?: string; echeances?: EcheanceEurope[]; erreur?: string } | null;
        noter(r.ok && json?.run && json.echeances ? { run: json.run, liste: json.echeances } : { erreur: json?.erreur ?? 'Données du modèle momentanément indisponibles.' });
      })
      .catch(() => !controleur.signal.aborted && noter({ erreur: 'Données du modèle momentanément indisponibles.' }));
    return () => controleur.abort();
  }, [modeleEurope, listeEurope]);
  // 12 h UTC ; à défaut, une autre échéance du même jour.
  const echeance = useMemo(() => {
    if (!listeEurope || 'erreur' in listeEurope) return null;
    const duJour = listeEurope.liste.filter((e) => e.valide.startsWith(date));
    return duJour.find((e) => e.valide.startsWith(`${date}T12`)) ?? duJour.find((e) => e.valide > `${date}T12`) ?? duJour[duJour.length - 1] ?? null;
  }, [listeEurope, date]);
  const cleEurope = echeance && listeEurope && 'run' in listeEurope ? `${modeleEurope}|${listeEurope.run}|${echeance.h}` : null;
  useEffect(() => {
    if (!cleEurope || !echeance) return;
    setErreurEurope(null);
    const controleur = new AbortController();
    const charger = async (style: 'sombre' | 'jet', parametres: string) => {
      const r = await fetch(`/api/carte-meteo/europe/?modele=${modeleEurope}&h=${echeance.h}${parametres}`, { signal: controleur.signal });
      const json = (await r.json().catch(() => null)) as (GrilleEurope & { erreur?: string }) | null;
      if (!r.ok || !json?.p) throw new Error(json?.erreur ?? 'Carte Europe momentanément indisponible.');
      setGrilles((x) => ({ ...x, [`${cleEurope}|${style}`]: json }));
    };
    Promise.all([charger('sombre', '&complet=1&fronts=1'), echeance.jet ? charger('jet', '&jet=1') : null]).catch((e: Error) => !controleur.signal.aborted && setErreurEurope(e.message));
    return () => controleur.abort();
  }, [cleEurope, echeance, modeleEurope, essai]);
  const grilleIsobares = cleEurope ? grilles[`${cleEurope}|sombre`] ?? null : null;
  const grilleJet = cleEurope ? grilles[`${cleEurope}|jet`] ?? null : null;

  const recus = pointsDe(principal);
  const pluie = versPoints(PLUIE, recus);
  const rafales = versPoints(RAFALES, recus);
  const themeDossier = THEMES_DOSSIER.find((t) => t.id === themeId)!;
  const utilise = (id: string) => themeDossier.cartes.some((t) => t.id === id);
  const tmax = utilise('tmax-periode') ? versPoints(themeDe('tmax-periode'), recus) : [];
  const tmin = utilise('tmin-periode') ? versPoints(themeDe('tmin-periode'), recus) : [];
  const neigeMontagne = utilise(NEIGE_MONTAGNE.id) ? versPoints(NEIGE_MONTAGNE, pointsMontagne) : [];
  const neigePlaine = utilise('neige-periode') ? versPoints(themeDe('neige-periode'), recus) : [];
  const finPrincipal = finDe(principal);
  const plage = debut === fin ? libelleJour(debut).replace(/ \d{4}$/, '') : plageCourte(debut, fin);
  const sousTitrePeriode = `${plage}${finPrincipal ? ` (JUSQU’AU ${jourEcrit(finPrincipal.date).toUpperCase()} À ${finPrincipal.heure}h)` : ''} · ${infos(principal).libelle}`;
  const prefixe = `${normaliser(nomZone).replace(/ /g, '-')}-${debut}${fin === debut ? '' : `-au-${fin}`}`;

  const compare = COMPARABLES.find((c) => c.id === grandeur)!;
  const modelesCompares = (theme: ThemePrevision): ModeleCompare[] =>
    compares.flatMap((m) => {
      const points = versPoints(theme, pointsDe(m));
      const f = finDe(m);
      return points.length ? [{ id: m, libelle: infos(m).libelle, points, finCourte: f ? `${jourEcrit(f.date).split(' ').slice(0, 2).join(' ')} à ${f.heure}h` : null }] : [];
    });
  const affichesCompares = modelesCompares(compare.theme);
  const enAttente = compares.filter((m) => !reponses[cleDe(m)]);
  const sansDonnee = proposes.filter((m) => enErreur.includes(m) || (compares.includes(m) && reponses[cleDe(m)] && !affichesCompares.some((a) => a.id === m)));

  // Accord des modèles : au lieu où leur moyenne est la plus forte, sans ceux qui s'arrêtent avant la fin.
  const comparaisonDe = (theme: ThemePrevision, unite: 'mm' | 'km/h'): ComparaisonTexte[] => {
    const l = modelesCompares(theme).filter((m) => !m.finCourte);
    if (l.length < 2) return [];
    const tables = l.map((m) => new Map(m.points.map((p) => [p.code, p.valeur])));
    const lieu = l[0].points
      .filter((p) => tables.every((t) => t.has(p.code)))
      .map((p) => ({ p, somme: tables.reduce((a, t) => a + t.get(p.code)!, 0) }))
      .sort((a, b) => b.somme - a.somme)[0]?.p;
    return lieu ? [{ unite, lieu: lieu.nom, valeurs: l.map((m, i) => ({ modele: m.libelle, valeur: tables[i].get(lieu.code)! })) }] : [];
  };
  const classer = (l: PointInfo[]) => [...l].sort((a, b) => b.valeur - a.valeur).map((p) => ({ lieu: p.nom, valeur: p.valeur }));
  const comparaisons = enAttente.length ? [] : [...(utilise('pluie-periode') ? comparaisonDe(PLUIE, 'mm') : []), ...(utilise('rafales-periode') ? comparaisonDe(RAFALES, 'km/h') : [])];
  const europe = useMemo(() => (grilleIsobares ? situationEurope(grilleIsobares, centre) : null), [grilleIsobares, centre]);
  const jet = useMemo(() => (grilleJet ? situationJet(grilleJet, centre) : null), [grilleJet, centre]);
  const messageEurope =
    listeEurope && 'erreur' in listeEurope ? listeEurope.erreur : erreurEurope ?? (listeEurope && !echeance ? `Pas d’échéance ${NOM_MODELE[modeleEurope]} le ${jourEcrit(date)} dans le dernier passage.` : null);
  const complet = !suivant && (!!messageEurope || (!!grilleIsobares && (!echeance?.jet || !!grilleJet)));
  const points = pointsARetenir({
    date,
    debut,
    fin,
    modelePrincipal: infos(principal).libelle,
    europe,
    jet,
    pluie: utilise('pluie-periode') ? classer(pluie) : [],
    vent: utilise('rafales-periode') ? classer(rafales) : [],
    tmax: classer(tmax),
    tmin: classer(tmin).reverse(),
    neigeMontagne: classer(neigeMontagne),
    neigePlaine: utilise('neige-periode') ? classer(neigePlaine) : undefined,
    finModele: finPrincipal ? `${jourEcrit(finPrincipal.date)} à ${finPrincipal.heure}h` : null,
    comparaisons,
  });

  /** Données du texte suivi : six rubriques au plus, seulement des valeurs lues sur les cartes. */
  const donneesIA = (): CarteTexte | null => {
    const rubrique = (nom: string, unite: string, classement: { lieu: string; valeur: number }[]): RubriqueTexte[] =>
      classement.length ? [{ nom: nom.slice(0, 60), unite, sens: 'plus hautes', classement: classement.map((c) => ({ ...c, lieu: c.lieu.slice(0, 60) })) }] : [];
    const rubriques = [
      ...(utilise('pluie-periode') ? rubrique('Cumuls de pluie sur la période', 'mm', classer(pluie).slice(0, 6)) : []),
      ...(utilise('rafales-periode') ? rubrique('Rafales maximales sur la période', 'km/h', classer(rafales).slice(0, 6)) : []),
      ...rubrique('Neige fraîche en montagne sur la période', 'cm', classer(neigeMontagne).filter((c) => c.valeur >= 1).slice(0, 6)),
      ...rubrique('Neige fraîche en plaine sur la période', 'cm', classer(neigePlaine).filter((c) => c.valeur >= 1).slice(0, 6)),
      ...rubrique('Températures maximales sur la période', '°C', classer(tmax).slice(0, 6)),
      ...(tmin.length ? [{ nom: 'Températures minimales sur la période', unite: '°C', sens: 'plus basses' as const, classement: classer(tmin).reverse().slice(0, 6).map((c) => ({ ...c, lieu: c.lieu.slice(0, 60) })) }] : []),
      ...rubrique('Pression au niveau de la mer', 'hPa', [
        ...(europe?.pression != null ? [{ lieu: `sur la zone ${nomZone}`, valeur: europe.pression }] : []),
        ...(europe?.anticyclone ? [{ lieu: `anticyclone ${europe.anticyclone.lieu}`, valeur: europe.anticyclone.hpa }] : []),
        ...(europe?.depression ? [{ lieu: `dépression ${europe.depression.lieu}`, valeur: europe.depression.hpa }] : []),
      ]),
      ...rubrique('Jet stream (vent à 300 hPa, vers 9 000 m)', 'km/h', jet ? [{ lieu: `pointe ${jet.lieu}`, valeur: jet.max }, ...(jet.zone != null ? [{ lieu: 'au-dessus de la zone', valeur: jet.zone }] : [])] : []),
      ...comparaisons.flatMap((c) => rubrique(`Écart entre modèles, ${c.unite === 'mm' ? 'pluie' : 'rafales'} : ${c.lieu}`, c.unite, c.valeurs.map((v) => ({ lieu: `modèle ${v.modele}`, valeur: v.valeur })))),
    ];
    if (rubriques.length === 0) return null;
    return {
      type: `Prévision, dossier « ${themeDossier.libelle.replace(/^\S+\s/, '')} » : synthèse de plusieurs cartes (pression, jet stream, cartes du thème, comparaison des modèles)`,
      titre: 'Ce qu’il faut retenir',
      periode: `${periodeEcrite(debut, fin)} ; pression et jet stream : ${jourEcrit(date)}`,
      zone: nomZone,
      source: `modèle ${infos(principal).libelle} ; pression et jet stream : ${NOM_MODELE[modeleEurope]}`,
      rubriques,
    };
  };

  const valide = (d: string) => !!d && d >= aujourdhui && d <= limite;
  const basculer = (m: ModeleSource) => {
    const suite = compares.includes(m) ? compares.filter((x) => x !== m) : [...compares, m];
    if (suite.length >= 2 && suite.length <= NOMBRE_COMPARES) setCompares(suite);
  };

  const jours = Math.round((Date.parse(date) - Date.parse(aujourdhui)) / 86_400_000);
  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  const attente = (texte: string) => <p className="rounded-xl border border-border bg-surface p-6 text-sm text-muted">{texte}</p>;
  const carteEurope = (style: 'jet' | 'sombre') =>
    messageEurope || !echeance ? (
      attente(messageEurope ?? 'Chargement…')
    ) : style === 'jet' && !echeance.jet ? (
      attente(`Pas encore de jet stream ${NOM_MODELE[modeleEurope]} à cette échéance.`)
    ) : (
      <CarteEurope
        key={`${cleEurope}-${style}`}
        immediat
        style={style}
        fleches
        avecFronts={style === 'sombre'}
        modele={modeleEurope}
        cadre={CADRES[modeleEurope]}
        echeance={echeance}
        grilleFournie={style === 'jet' ? grilleJet : grilleIsobares}
        titre={libelleJour(date)}
        libelleJour={nomEcheanceCarte(jours, date)}
        fond={fond}
        logoId={logoId}
      />
    );
  const cartePeriode = (theme: ThemePrevision, valeurs: PointInfo[]) =>
    erreurDe(principal) ? (
      attente(`${infos(principal).libelle} : ${erreurDe(principal)}.`)
    ) : !recus ? (
      attente('Chargement…')
    ) : valeurs.length === 0 ? (
      attente(`${infos(principal).libelle} ne donne pas cette valeur : choisissez un autre modèle.`)
    ) : (
      <CarteInfo
        key={`${theme.id}-${cleDe(principal)}`}
        theme={theme}
        zone={zone}
        zonageFin={zonesFines}
        zonageRegion={zonageRegion && zone === 'france'}
        points={valeurs}
        sousTitre={sousTitrePeriode}
        logoId={logoId}
        prefixeFichier={prefixe}
        contexte={`Prévision du modèle ${infos(principal).libelle} (${infos(principal).fournisseur})`}
        modelePrevision={`Prévision du modèle ${infos(principal).libelle} (${infos(principal).fournisseur})`}
        dateCarte={debut}
      />
    );

  return (
    <AffichageContexte.Provider value={AFFICHAGE}>
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Thème du dossier">
        <span className="text-sm font-medium">Thème :</span>
        {THEMES_DOSSIER.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={themeId === t.id}
            onClick={() => {
              setThemeId(t.id);
              setGrandeur(t.comparaison);
            }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${themeId === t.id ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
          >
            {t.libelle}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-border bg-surface p-4">
        <SelecteurZone valeur={zone} onChange={setZone} />
        {zone === 'france' && <SelecteurZonage fin={zonageFin} region={zonageRegion} onChange={(f, r) => { setZonageFin(f); setZonageRegion(r); }} />}
        <label className="text-sm font-medium">
          <span className="mb-1 block">Date (jet stream, isobares)</span>
          <input type="date" value={date} min={aujourdhui} max={limite} onChange={(e) => valide(e.target.value) && setDate(e.target.value)} className={champ} data-dossier="date" />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Période : du</span>
          <input
            type="date"
            value={debut}
            min={aujourdhui}
            max={limite}
            onChange={(e) => {
              const d = e.target.value;
              if (!valide(d)) return;
              setDebut(d);
              if (fin < d) setFin(d);
            }}
            className={champ}
          />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">au</span>
          <input
            type="date"
            value={fin}
            min={aujourdhui}
            max={limite}
            onChange={(e) => {
              const d = e.target.value;
              if (!valide(d)) return;
              setFin(d);
              if (debut > d) setDebut(d);
            }}
            className={champ}
            data-dossier="fin"
          />
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Modèle (cartes du thème)</span>
          <select value={principal} onChange={(e) => setPrincipal(e.target.value as ModeleSource)} className={champ}>
            {proposes.map((m) => (
              <option key={m} value={m}>
                {infos(m).libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Modèle (Europe)</span>
          <select value={modeleEurope} disabled={auDelaDuCep} onChange={(e) => setModeleEurope(e.target.value as ModeleEurope)} className={champ}>
            {MODELES_EUROPE.filter((m) => m.id === 'cep' || m.id === 'gfs').map((m) => (
              <option key={m.id} value={m.id}>
                {m.libelle}, {m.detail}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          <span className="mb-1 block">Logo</span>
          <select value={logoId} onChange={(e) => setLogo(e.target.value)} className={champ}>
            {LOGOS_PRESETS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </label>
        {(messageEurope || enErreur.length > 0) && (
          <button
            type="button"
            className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium"
            onClick={() => {
              setReponses((x) => Object.fromEntries(Object.entries(x).filter(([, r]) => 'points' in r)));
              setListes((x) => Object.fromEntries(Object.entries(x).filter(([, l]) => l && 'run' in l)));
              setErreurEurope(null);
              setEssai((x) => x + 1);
            }}
          >
            ↻ Réessayer
          </button>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-8 xl:grid-cols-2">
        <Bloc titre="1. Jet stream">{carteEurope('jet')}</Bloc>
        <Bloc titre="2. Europe : isobares">{carteEurope('sombre')}</Bloc>
        {themeDossier.cartes.map((t, i) => (
          <Bloc key={t.id} titre={`${3 + i}. ${t.court}`}>
            {t.montagne && !(cleMontagne in montagnes) ? (
              <p className="text-sm text-muted">Chargement des communes de montagne…</p>
            ) : t.montagne && !pointsMontagne ? (
              <p className="text-sm text-muted">Pas de commune de montagne pour cette zone avec le modèle {infos(principal).libelle}.</p>
            ) : (
              cartePeriode(t, versPoints(t, t.montagne ? pointsMontagne : recus))
            )}
          </Bloc>
        ))}
      </div>

      <div className="mt-8">
        <Bloc titre={`${3 + themeDossier.cartes.length}. Comparaison des modèles`}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {COMPARABLES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={grandeur === c.id}
                onClick={() => setGrandeur(c.id)}
                className={`rounded-full border px-3 py-1 text-sm font-semibold ${grandeur === c.id ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
              >
                {c.libelle}
              </button>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" role="group" aria-label="Modèles comparés">
            <span className="font-medium">Modèles ({NOMBRE_COMPARES} au plus) :</span>
            {proposes.map((m) => (
              <label key={m} className="flex items-center gap-1.5">
                <input type="checkbox" checked={compares.includes(m)} disabled={compares.includes(m) ? compares.length <= 2 : compares.length >= NOMBRE_COMPARES} onChange={() => basculer(m)} />
                {infos(m).libelle}
              </label>
            ))}
          </div>
          {proposes.length < 4 && (
            <p className="mb-2 text-sm text-muted">
              Seuls {proposes.length} modèles vont jusqu’au {jourEcrit(fin)} : raccourcissez la période pour en comparer davantage.
            </p>
          )}
          {enAttente.length > 0 && <p className="mb-2 text-sm text-muted">Chargement : {enAttente.map((m) => infos(m).libelle).join(', ')}…</p>}
          {sansDonnee.length > 0 && <p className="mb-2 text-sm text-muted">Sans donnée pour cette période ou cette carte : {sansDonnee.map((m) => infos(m).libelle).join(', ')}.</p>}
          {affichesCompares.length >= 2 ? (
            <ComparaisonModeles
              theme={compare.theme}
              titre={compare.titre}
              sousTitre={`${nomZone.toUpperCase()} · ${plage}`}
              zone={zone}
              modeles={affichesCompares}
              logoId={logoId}
              nomFichier={`comparaison-modeles-${compare.id}-${prefixe}`}
            />
          ) : (
            enAttente.length === 0 && attente('Il faut au moins deux modèles avec des données pour comparer.')
          )}
        </Bloc>
      </div>

      <div className="mt-8">
        <Bloc titre={`${4 + themeDossier.cartes.length}. Ce qu’il faut retenir`}>
          {!complet && <p className="mb-2 text-sm text-muted">Le texte se complète à mesure que les cartes arrivent.</p>}
          <PlancheRetenir
            cle={[themeId, zone, date, debut, fin, principal, compares.join(','), modeleEurope].join('|')}
            points={points}
            sousTitre={`${nomZone} · ${periodeEcrite(debut, fin)}`}
            source={`Prévisions : ${infos(principal).libelle} ; pression et jet stream : ${NOM_MODELE[modeleEurope]}`}
            logoId={logoId}
            nomFichier={`a-retenir-${prefixe}`}
            donneesIA={donneesIA}
          />
        </Bloc>
      </div>
    </AffichageContexte.Provider>
  );
}

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h2 className="mb-2 text-lg font-bold">{titre}</h2>
      {children}
    </section>
  );
}
