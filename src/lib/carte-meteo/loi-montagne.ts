/**
 * « Pneus hiver ou chaînes obligatoires » (loi montagne) : les communes où, du 1er novembre au 31 mars, une voiture doit avoir au moins
 * quatre pneus hiver ou deux chaînes à bord (décret n° 2020-1264 du 16 octobre 2020). Fichier public/geo/loi-montagne.json, refait par
 * scripts/loi-montagne/construire.py d'après la liste de la Sécurité routière, les arrêtés préfectoraux publiés depuis et le code
 * officiel géographique de l'INSEE.
 */
import { typographieFr } from './affiche-textes';
import type { CarteDepartements, LegendeCarte } from './carte-departements-dessin';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, milliers, type CaseClimat, type CasesClimat } from './fiche-climat';
import { dansLieu } from './liste';
import { versMonde } from './projection-france';

/** 1 : toute la commune ; 5 : une partie seulement (certaines routes). Codes du tableur de la Sécurité routière. */
export type TypeObligation = 1 | 5;

export interface FichierLoiMontagne {
  maj: string;
  sources: { liste: string; arretes: Record<string, string>; page: string; fusions: string; contours: string };
  /** Départements consultés (48). */
  consultes: number;
  /** Chaque département consulté : communes retenues, date du dernier arrêté (et son numéro quand il est plus récent que la liste). */
  departements: Record<string, { toute: number; partie: number; arrete: string; numero?: string }>;
  /** Nombre de communes de chaque département (INSEE, au 1er janvier 2026). */
  communesDep: Record<string, number>;
  communes: [code: string, nom: string, t: TypeObligation][];
  /** Zones de chaque département : anneaux en millièmes de degré [lon, lat], puis en écarts. */
  zones: { dep: string; t: TypeObligation; a: number[][] }[];
}

/** Zone en chemin du repère monde (un chemin par polygone, trous compris). */
export interface ZoneChemin {
  dep: string;
  t: TypeObligation;
  d: string;
}

export function cheminsZones(f: FichierLoiMontagne): ZoneChemin[] {
  return f.zones.map((z) => {
    let d = '';
    for (const code of z.a) {
      let [x, y] = [code[0], code[1]];
      for (let i = 0; i < code.length; i += 2) {
        if (i > 0) {
          x += code[i];
          y += code[i + 1];
        }
        const p = versMonde(y / 1000, x / 1000);
        d += `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
      }
      d += 'Z';
    }
    return { dep: z.dep, t: z.t, d };
  });
}

/** Hiver en cours ou qui vient : du 1er novembre au 31 mars (d'avril à octobre, celui de la fin de l'année). */
export function saisonHiver(jour = new Date()) {
  const debut = jour.getMonth() >= 3 ? jour.getFullYear() : jour.getFullYear() - 1;
  return { debut, fin: debut + 1 };
}

export interface DepartementLoiMontagne {
  dep: string;
  nom: string;
  toute: number;
  partie: number;
  total: number;
  /** Nombre de communes du département. */
  communes: number;
  arrete: string;
  numero?: string;
}

export interface BilanLoiMontagne {
  saison: { debut: number; fin: number };
  /** Nom de la zone (« Pyrénées-Orientales », « Occitanie ») ; null pour la France. */
  zone: string | null;
  /** « dans les Pyrénées-Orientales », « en Occitanie », « en France ». */
  dans: string;
  /** Départements de la zone (null : la France). */
  codes: string[] | null;
  /** La zone est un seul département. */
  unDepartement: boolean;
  toute: number;
  partie: number;
  total: number;
  /** Nombre de communes de la zone. */
  communesZone: number;
  /** Départements de la zone qui ont des communes, du plus grand nombre au plus petit. */
  departements: DepartementLoiMontagne[];
  /** Départements consultés de la zone, sans commune retenue. */
  sansCommune: DepartementLoiMontagne[];
  /** La France entière, pour rappel quand la zone n'a rien. */
  france: { total: number; departements: number; consultes: number };
  /** Communes de la zone, quand c'est un département : entières, puis en partie. */
  liste: { toute: string[]; partie: string[] } | null;
}

const METROPOLE = (dep: string) => !dep.startsWith('97');
const somme = <T,>(l: T[], f: (x: T) => number) => l.reduce((s, x) => s + f(x), 0);

export function bilanLoiMontagne(f: FichierLoiMontagne, codes: string[] | null, nomZone: string, lieu: string, jour = new Date()): BilanLoiMontagne {
  const dans = (dep: string) => (codes ? codes.includes(dep) : true);
  const deps: DepartementLoiMontagne[] = Object.entries(f.departements)
    .filter(([dep]) => dans(dep))
    .map(([dep, x]) => ({ dep, nom: DEPARTEMENTS_FR[dep] ?? dep, ...x, total: x.toute + x.partie, communes: f.communesDep[dep] ?? 0 }));
  const avec = deps.filter((d) => d.total > 0).sort((a, b) => b.total - a.total || a.nom.localeCompare(b.nom, 'fr'));
  const toutes = Object.values(f.departements);
  const unDepartement = !!codes && codes.length === 1;
  const communes = unDepartement ? f.communes.filter((c) => c[0].slice(0, 2) === codes![0]) : [];
  const trier = (t: TypeObligation) => communes.filter((c) => c[2] === t).map((c) => c[1]).sort((a, b) => a.localeCompare(b, 'fr'));
  return {
    saison: saisonHiver(jour),
    zone: codes ? nomZone : null,
    dans: codes ? dansLieu(lieu) : 'en France',
    codes,
    unDepartement,
    toute: somme(avec, (d) => d.toute),
    partie: somme(avec, (d) => d.partie),
    total: somme(avec, (d) => d.total),
    communesZone: codes ? somme(codes, (d) => f.communesDep[d] ?? 0) : somme(Object.entries(f.communesDep).filter(([d]) => METROPOLE(d)), ([, n]) => n),
    departements: avec,
    sansCommune: deps.filter((d) => d.total === 0),
    france: { total: somme(toutes, (d) => d.toute + d.partie), departements: toutes.filter((d) => d.toute + d.partie > 0).length, consultes: f.consultes },
    liste: unDepartement ? { toute: trier(1), partie: trier(5) } : null,
  };
}

/* ---------- Textes ---------- */

const communesDe = (n: number) => `${milliers(n)} commune${n > 1 ? 's' : ''}`;
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const periode = (b: BilanLoiMontagne) => `du 1er novembre ${b.saison.debut} au 31 mars ${b.saison.fin}`;
/** La règle pour une voiture (Sécurité routière) : au moins deux chaînes ou chaussettes à bord, ou au moins quatre pneus hiver 3PMSF. */
const REGLE = 'au moins 4 pneus hiver (3PMSF), ou 2 chaînes ou chaussettes à neige à bord';
/** Date d'un arrêté : « 5 octobre 2021 ». */
export const dateArrete = (iso: string) => dateRecord(iso);

export function titreLoiMontagne(b: BilanLoiMontagne): string {
  if (!b.zone) return typographieFr(`Loi montagne : pneus hiver ou chaînes obligatoires dans ${communesDe(b.total)}`);
  if (!b.total) return typographieFr(`${b.zone} : ni pneus hiver ni chaînes obligatoires`);
  return typographieFr(`${b.zone} : pneus hiver ou chaînes obligatoires dans ${communesDe(b.total)}`);
}

export function sousLoiMontagne(b: BilanLoiMontagne): string {
  const p = periode(b);
  if (!b.zone) return typographieFr(`${p.replace(/^d/, 'D')} : ${REGLE}, dans ${b.departements.length} départements de montagne.`);
  if (!b.total) {
    const d = b.unDepartement ? b.sansCommune[0] : undefined;
    const ailleurs = `${communesDe(b.france.total)} de ${b.france.departements} départements de montagne`;
    if (d) return typographieFr(`Arrêté du préfet du ${dateArrete(d.arrete)} : aucune commune retenue. La règle vaut dans ${ailleurs}.`);
    return typographieFr(`Aucune commune ${b.dans} : la règle vaut du 1er novembre au 31 mars dans ${ailleurs}.`);
  }
  const detail = b.partie ? ` ${maj(communesDe(b.toute))} en entier, ${b.partie} sur certaines routes seulement.` : '';
  return typographieFr(`${p.replace(/^d/, 'D')} : ${REGLE}.${detail}`);
}

export function sourceLoiMontagne(b: BilanLoiMontagne, f: FichierLoiMontagne): string {
  const recents = Object.entries(f.departements)
    .filter(([, d]) => d.numero)
    .sort(([, a], [, c]) => a.arrete.localeCompare(c.arrete))
    .map(([dep, d]) => `${DEPARTEMENTS_FR[dep] ?? dep}, ${dateArrete(d.arrete)}`);
  const dep = b.unDepartement ? f.departements[b.codes![0]] : undefined;
  const propre = dep ? ` Dans ce département : arrêté du ${dateArrete(dep.arrete)}.` : '';
  return typographieFr(`Source : Sécurité routière, liste des communes soumises à l'obligation d'équipements hivernaux (22 octobre 2022) et arrêtés préfectoraux publiés depuis (${recents.join(' ; ')}).${propre} Communes au 1er janvier 2026 (INSEE), contours IGN.`);
}

export const pastilleLoiMontagne = (b: BilanLoiMontagne) => `HIVER ${b.saison.debut}-${b.saison.fin}`;

export function casesLoiMontagne(b: BilanLoiMontagne): CasesClimat {
  const ton = 'gel' as const;
  const c = (nom: string, valeur: string, detail: string): CaseClimat => ({ nom, valeur, detail, ton });
  const premiere = c('Communes concernées', milliers(b.total), `sur ${milliers(b.communesZone)} ${b.zone ? (b.unDepartement ? 'dans le département' : 'de la zone') : 'en France'}`);
  const plus = b.departements[0];
  let cases: CaseClimat[];
  if (!b.zone) {
    cases = [premiere, c('Départements', String(b.departements.length), `sur ${b.france.consultes} consultés`), c('Le plus de communes', plus?.nom ?? '—', plus ? communesDe(plus.total) : '')];
  } else if (!b.total) {
    const d = b.unDepartement ? b.sansCommune[0] : undefined;
    cases = [premiere, c('En France', milliers(b.france.total), `communes, ${b.france.departements} départements`), d ? c('Arrêté du préfet', dateArrete(d.arrete), 'aucune commune retenue') : c('Massifs', 'Aucun', 'pas de commune de montagne concernée')];
  } else if (b.unDepartement) {
    const d = b.departements[0];
    cases = [premiere, c('Toute la commune', milliers(b.toute), b.partie ? `et ${b.partie} en partie seulement` : 'aucune en partie'), c('Arrêté du préfet', dateArrete(d.arrete), 'dernier arrêté publié')];
  } else {
    cases = [premiere, c('Départements', String(b.departements.length), `sur ${b.codes!.length} dans la zone`), c('Le plus de communes', plus.nom, communesDe(plus.total))];
  }
  return { annee: cases, jours: [], records: [] };
}

/** Bleu : toute la commune ; orange : une partie seulement. Plus clairs sur l'habillage sombre. */
export const COULEURS_LOI_MONTAGNE = { clair: { 1: '#1f5fbf', 5: '#f08c1a' }, sombre: { 1: '#5b9bf0', 5: '#f5a547' } } as const;
/** Les mêmes, pâlies, pour les départements voisins d'une zone choisie : ils restent lisibles sans compter dans la légende. */
const VOISINS = { clair: { 1: '#a9c0e6', 5: '#f6cc9c' }, sombre: { 1: '#3d5f95', 5: '#8f6a45' } } as const;

export function carteLoiMontagne(b: BilanLoiMontagne, zones: ZoneChemin[], sombre = false): CarteDepartements {
  const coul = COULEURS_LOI_MONTAGNE[sombre ? 'sombre' : 'clair'];
  // Zone choisie : les départements voisins plus pâles.
  const couleurs: Record<string, string> = {};
  if (b.codes) for (const dep of Object.keys(DEPARTEMENTS_FR)) if (!b.codes.includes(dep)) couleurs[dep] = sombre ? '#2c3b5e' : '#ebe8e2';
  const legende: LegendeCarte = {
    type: 'classes',
    titre: 'Pneus hiver ou chaînes obligatoires du 1er novembre au 31 mars',
    classes: [
      { couleur: coul[1], libelle: typographieFr(`Toute la commune : ${communesDe(b.toute)}`) },
      { couleur: coul[5], libelle: typographieFr(`Sur certaines routes seulement : ${communesDe(b.partie)}`) },
    ],
  };
  const pale = VOISINS[sombre ? 'sombre' : 'clair'];
  return { couleurs, legende, zones: zones.map((z) => ({ dep: z.dep, couleur: (b.codes && !b.codes.includes(z.dep) ? pale : coul)[z.t], d: z.d })) };
}

export function texteLoiMontagne(b: BilanLoiMontagne, source: string): string {
  const p = periode(b);
  const regle = '🚗 Une voiture doit y avoir au moins 4 pneus hiver marqués 3PMSF (la montagne à trois pics et le flocon), ou au moins 2 chaînes ou chaussettes à neige à bord, même quand il ne neige pas.';
  if (!b.zone) {
    const trois = b.departements.slice(0, 3).map((d) => `${d.nom} (${d.total})`).join(', ');
    return typographieFr([
      `⛓️ Loi montagne : pneus hiver ou chaînes obligatoires dans ${communesDe(b.total)}, ${p}.`,
      regle,
      `🗺️ ${maj(communesDe(b.toute))} en entier et ${b.partie} sur certaines routes seulement, dans ${b.departements.length} départements des Alpes, du Jura, des Vosges, du Massif central et des Pyrénées.`,
      `🏔️ Le plus de communes : ${trois}.`,
      '🪧 Des panneaux marquent l’entrée et la sortie de chaque zone.',
      source,
    ].join('\n\n'));
  }
  if (!b.total) {
    return typographieFr([`⛓️ ${b.zone} : ni pneus hiver ni chaînes obligatoires cet hiver.`, `🗺️ La loi montagne les impose ${p} dans ${communesDe(b.france.total)} de ${b.france.departements} départements, aucune ${b.dans}.`, source].join('\n\n'));
  }
  const lignes = [`⛓️ ${b.zone} : pneus hiver ou chaînes obligatoires dans ${communesDe(b.total)} sur ${milliers(b.communesZone)}, ${p}.`, regle];
  if (b.liste) {
    if (b.liste.toute.length <= 60) lignes.push(`📍 Toute la commune : ${b.liste.toute.join(', ')}.`);
    else lignes.push(`📍 ${maj(communesDe(b.toute))} en entier.`);
    if (b.liste.partie.length) lignes.push(`🛣️ Sur certaines routes seulement : ${b.liste.partie.join(', ')}.`);
  } else {
    lignes.push(`🏔️ ${b.departements.map((d) => `${d.nom} : ${d.total}`).join(' ; ')}.`);
  }
  lignes.push(source);
  return typographieFr(lignes.join('\n\n'));
}
