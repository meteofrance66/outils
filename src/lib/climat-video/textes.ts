import type { CarteTexte, FormatTexte, RubriqueTexte } from '@/lib/carte-meteo/texte-ia';
import { accord, aVilleMaj, texteValeur, type DonneesTheme, type Panneau } from '@/lib/temperatures/themes';
import { ecart, moisEnClair, nomMois, partielle as anneePartielle, type SerieMondiale } from '@/lib/temperature-mondiale/donnees';
import type { DonneesMonde } from '@/lib/temperature-mondiale/dessin';
import { aVille, dateDe, nombre, periode, type Vague, type VaguesDuLieu } from '@/lib/vagues/donnees';

/**
 * Textes des outils climatologiques : ce que montre l'image ou la vidéo, résumé en phrases (« Générer le texte », sans IA) et en données
 * pour le « Texte IA ». Tout vient des séries affichées : records, moyennes 1961-1990 et des dix dernières années, dernières années.
 */
export interface ResumeClimat {
  /** « Jours de gel à Perpignan » */
  titre: string;
  zone: string;
  /** « 1959-2026 (2026 jusqu’au 21/12) » */
  periode: string;
  source: string;
  /** Phrases complètes, dans l'ordre du texte. Le texte court garde les premières. */
  faits: string[];
  rubriques: RubriqueTexte[];
  hashtags: string[];
}

const COURT = 4;

/** Texte rédigé sans IA : titre, puis les faits (les premiers seulement en court), la source en long, les hashtags en court. */
export function texteClimat(r: ResumeClimat, format: FormatTexte): string {
  const entete = `${r.titre}, ${r.periode}.`;
  if (format === 'long') return [entete, r.faits.join(' '), `Source : ${r.source.replace(/\.$/, '')}.`].join('\n\n');
  return [entete, r.faits.slice(0, COURT).join(' '), r.hashtags.join(' ')].join('\n\n');
}

/** Données envoyées au « Texte IA ». Le type ne parle jamais de prévision : les températures y gardent leur décimale. */
export function carteClimat(r: ResumeClimat): CarteTexte | null {
  if (!r.rubriques.length) return null;
  return {
    type: 'Climatologie : série observée année après année',
    titre: r.titre,
    periode: r.periode,
    zone: r.zone,
    source: r.source,
    rubriques: r.rubriques.slice(0, 6),
  };
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Libellé écrit en majuscules sur l'image, remis en minuscules (« JOURS À 30°C » devient « jours à 30°C »). */
const minuscules = (t: string) =>
  t
    .toLowerCase()
    .replace(/°c\b/g, '°C')
    .replace(/met office/g, 'Met Office')
    .replace(/el niño/g, 'El Niño');
/** « Perpignan » devient « #Perpignan », « Saint-Laurent-de-Cerdans » devient « #SaintLaurentDeCerdans ». */
export const motDiese = (t: string) =>
  '#' +
  t
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(cap)
    .join('');
const moyenne = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
const finCourte = (fin: string) => `${fin.slice(8, 10)}/${fin.slice(5, 7)}`;

/** Une valeur d'un panneau avec son unité : « 58 jours », « 40,7°C », « +1,2°C », « 612 mm ». */
function valeurPanneau(p: Panneau, v: number) {
  const t = texteValeur(p, v);
  const u = p.degres ? '' : accord(v, p.unite);
  return u ? `${t} ${u}` : t;
}

const TAGS_THEMES: Record<string, string[]> = {
  gel: ['#Gel', '#Hiver'],
  nuits: ['#NuitsTropicales', '#Chaleur'],
  chaleur: ['#Chaleur', '#Été'],
  canicule: ['#Canicule', '#Été'],
  extremes: ['#Records', '#Températures'],
  rechauffement: ['#Réchauffement', '#Températures'],
  cumul: ['#Pluie'],
  fortes: ['#FortesPluies', '#Pluie'],
  record: ['#Pluie', '#Records'],
  sec: ['#Sécheresse'],
  sols: ['#Sécheresse', '#Sols'],
};

/** Gelées, canicules, pluies… d'une commune : une ou deux séries annuelles (DonneesTheme). */
export function resumeTheme(d: DonneesTheme, ville: { nom: string; dep: string }): ResumeClimat {
  const { annees } = d;
  const derniere = annees[annees.length - 1];
  const complete = d.partielle ? derniere - 1 : derniere;
  const recent: [number, number] = [complete - 9, complete];
  const ancien: [number, number] = [1961, 1990];
  // Titre de l'image sans ses marques de couleur, en minuscules, la ville gardant ses majuscules.
  const brut = d.titre.replace(/[[\]{}]/g, '').replace(aVilleMaj(ville.nom), '').replace(/\s+/g, ' ').trim();
  const titre = `${cap(minuscules(brut))} ${aVille(ville.nom)}`;
  const anneeEnClair = (a: number) => (d.partielle && a === derniere ? `${a} (jusqu’au ${finCourte(d.fin)})` : String(a));

  const faits: string[] = [];
  const rubriques: RubriqueTexte[] = [];
  d.panneaux.forEach((p, k) => {
    const nom = cap(minuscules(p.nom));
    const lignes = annees.map((a, i) => ({ a, v: p.valeurs[i], date: p.dates?.[i] ?? null })).filter((x): x is { a: number; v: number; date: string | null } => x.v !== null);
    if (!lignes.length) return;
    // Dernière année complète, et l'année en cours quand elle a commencé.
    const fin = lignes.filter((x) => x.a >= complete).map((x) => `${valeurPanneau(p, x.v)}${x.date ? ` le ${x.date}` : ' en'} ${anneeEnClair(x.a)}`);
    if (fin.length) faits.push(`${nom}${d.panneaux.length > 1 ? '' : ` (${p.precision})`} : ${fin.join(', ')}.`);

    const unite = p.degres ? (p.sens === 'ecart' ? '°C d’écart à la moyenne 1961-1990' : '°C') : p.unite[1];
    const decimales = p.degres ? 1 : (p.decimales ?? 0);
    const bas = p.sens === 'bas';
    const tri = [...lignes].sort((x, y) => (bas ? x.v - y.v : y.v - x.v));
    const valeurs = lignes.map((x) => x.v);
    rubriques.push({
      nom: `${nom}, années record`.slice(0, 60),
      unite,
      sens: bas ? 'plus basses' : 'plus hautes',
      ecart: p.sens === 'ecart',
      decimales,
      classement: tri.slice(0, 8).map((x) => ({ lieu: x.date ? `${x.date} ${x.a}` : anneeEnClair(x.a), valeur: x.v })),
      stats: { nombre: valeurs.length, min: Math.min(...valeurs), max: Math.max(...valeurs), moyenne: moyenne(valeurs)! },
    });
    rubriques.push({
      nom: `${nom}, dernières années`.slice(0, 60),
      unite,
      sens: bas ? 'plus basses' : 'plus hautes',
      ecart: p.sens === 'ecart',
      decimales,
      classement: lignes
        .slice(-6)
        .reverse()
        .map((x) => ({ lieu: anneeEnClair(x.a), valeur: x.v })),
    });
    if (k === 0 && p.sens !== 'ecart') {
      const sur = ([a, b]: [number, number]) => moyenne(lignes.filter((x) => x.a >= a && x.a <= b).map((x) => x.v));
      const periodes = [ancien, recent].flatMap((pp) => {
        const v = sur(pp);
        return v === null ? [] : [{ lieu: `moyenne ${pp[0]}-${pp[1]}`, valeur: v }];
      });
      if (periodes.length === 2) rubriques.push({ nom: `${nom}, moyenne par an`.slice(0, 60), unite, sens: bas ? 'plus basses' : 'plus hautes', decimales: 1, classement: periodes });
    }
  });
  if (d.bilan.length) faits.push(`${/^\d/.test(d.bilan[0]) ? 'Moyenne ' : ''}${d.bilan.join(' ; ')}.`);
  // « dont 0 à −5°C ou moins » ne dit rien : retiré.
  for (const f of d.fiches) faits.push(`${cap(minuscules(f.lignes[0]))} : ${f.lignes[1]}, ${f.lignes[2].replace(/, dont 0 [^,.]*/, '')}.`);
  return {
    titre,
    zone: `${ville.nom} (${ville.dep})`,
    periode: `${annees[0]}-${anneeEnClair(derniere)}`,
    source: d.sources[0] ?? '',
    faits,
    rubriques,
    hashtags: ['#Climat', motDiese(ville.nom), ...(/^\d/.test(ville.dep) ? [`#Météo${ville.dep}`] : []), ...(TAGS_THEMES[d.id] ?? [])].slice(0, 6),
  };
}

/** Vagues de chaleur et de froid d'une commune depuis 1958. */
export function resumeVagues(lieu: VaguesDuLieu, ville: { nom: string; dep: string }, index: { debut: string; fin: string }): ResumeClimat {
  const a0 = Number(index.debut.slice(0, 4));
  const derniere = Number(index.fin.slice(0, 4));
  const complete = index.fin.endsWith('-12-31') ? derniere : derniere - 1;
  const ancien: [number, number] = [1961, 1990];
  const recent: [number, number] = [complete - 9, complete];
  /** Jours de vague par an, en moyenne sur une période (années comprises). */
  const joursParAn = (froid: boolean, [a, b]: [number, number]) => {
    let n = 0;
    for (const v of lieu.vagues) {
      if (v.froid !== froid) continue;
      for (let j = 0; j < v.duree; j++) {
        const an = dateDe(v.jour + j).getUTCFullYear();
        if (an >= a && an <= b) n++;
      }
    }
    return n / (b - a + 1);
  };
  const jours = (n: number) => `${nombre(n)} ${n >= 2 ? 'jours' : 'jour'}`;
  const deg = (v: number) => `${nombre(v)}°C`;
  const severes = (froid: boolean) => lieu.vagues.filter((v) => v.froid === froid).sort((a, b) => b.severite - a.severite);
  const derniereDe = (froid: boolean) => lieu.vagues.filter((v) => v.froid === froid).sort((a, b) => b.jour - a.jour)[0] ?? null;
  const decrire = (v: Vague) => `${periode(v)}, ${v.duree} jours, jusqu’à ${deg(v.extreme)} en moyenne sur la journée`;
  const chaud = severes(false);
  const froid = severes(true);
  const faits: string[] = [];
  for (const [f, nom] of [
    [false, 'chaleur'],
    [true, 'froid'],
  ] as const) {
    const [x, y] = [joursParAn(f, ancien), joursParAn(f, recent)];
    faits.push(`Jours de vague de ${nom} : ${jours(x)} par an en ${ancien[0]}-${ancien[1]}, ${jours(y)} par an en ${recent[0]}-${recent[1]}.`);
  }
  if (chaud[0]) faits.push(`Vague de chaleur la plus sévère : ${decrire(chaud[0])}.`);
  if (froid[0]) faits.push(`Vague de froid la plus sévère : ${decrire(froid[0])}.`);
  const dc = derniereDe(false);
  const df = derniereDe(true);
  if (dc) faits.push(`Dernière vague de chaleur : ${decrire(dc)}.`);
  if (df) faits.push(`Dernière vague de froid : ${decrire(df)}.`);
  if (chaud.length > 1) faits.push(`Autres vagues de chaleur marquantes : ${chaud.slice(1, 3).map(periode).join(' ; ')}.`);

  const rubriques: RubriqueTexte[] = [];
  const lieuVague = (v: Vague) => `${periode(v)} (${v.duree} jours)`.slice(0, 60);
  if (chaud.length)
    rubriques.push({ nom: 'Vagues de chaleur les plus sévères', unite: '°C, moyenne du jour le plus chaud', sens: 'plus hautes', decimales: 1, classement: chaud.slice(0, 6).map((v) => ({ lieu: lieuVague(v), valeur: v.extreme })) });
  if (froid.length)
    rubriques.push({ nom: 'Vagues de froid les plus sévères', unite: '°C, moyenne du jour le plus froid', sens: 'plus basses', decimales: 1, classement: froid.slice(0, 6).map((v) => ({ lieu: lieuVague(v), valeur: v.extreme })) });
  rubriques.push({
    nom: 'Jours de vague par an, en moyenne',
    unite: 'jours',
    sens: 'plus hautes',
    decimales: 1,
    classement: [
      { lieu: `chaleur ${ancien[0]}-${ancien[1]}`, valeur: joursParAn(false, ancien) },
      { lieu: `chaleur ${recent[0]}-${recent[1]}`, valeur: joursParAn(false, recent) },
      { lieu: `froid ${ancien[0]}-${ancien[1]}`, valeur: joursParAn(true, ancien) },
      { lieu: `froid ${recent[0]}-${recent[1]}`, valeur: joursParAn(true, recent) },
    ],
  });
  const recentes = [dc, df].filter((v): v is Vague => !!v);
  if (recentes.length)
    rubriques.push({ nom: 'Dernières vagues', unite: '°C, moyenne du jour extrême', sens: 'plus hautes', decimales: 1, classement: recentes.map((v) => ({ lieu: `${v.froid ? 'froid' : 'chaleur'} ${lieuVague(v)}`.slice(0, 60), valeur: v.extreme })) });
  return {
    titre: `Vagues de chaleur et de froid ${aVille(ville.nom)}`,
    zone: `${ville.nom} (${ville.dep})`,
    periode: `${a0}-${derniere}${complete < derniere ? ` (${derniere} jusqu’au ${finCourte(index.fin)})` : ''}`,
    source: 'Météo-France, réanalyse SIM2 (Safran), grille de 8 km, Licence Ouverte. Vague : température moyenne de la journée au-dessus (ou en dessous) des seuils propres au lieu.',
    faits,
    rubriques,
    hashtags: ['#Climat', motDiese(ville.nom), ...(/^\d/.test(ville.dep) ? [`#Météo${ville.dep}`] : []), '#VagueDeChaleur', '#VagueDeFroid'],
  };
}

/** Température du globe depuis 1850 (HadCRUT5) et prévision du Met Office. */
export function resumeMonde(d: DonneesMonde): ResumeClimat {
  const s: SerieMondiale = d.serie;
  const n = s.annees.length;
  const enCours = anneePartielle(s);
  const completes = s.annees.slice(0, enCours ? n - 1 : n).map((annee, k) => ({ annee, v: s.valeurs[k] }));
  const faits: string[] = [];
  faits.push(...d.bilan.map((b) => `${b}.`));
  for (const f of d.fiches) faits.push(`${f.lignes[1]}${f.lignes[2] ? `, ${f.lignes[2]}` : ''} (${minuscules(f.lignes[0])}).`);
  if (enCours) faits.push(`${s.annees[n - 1]}, de janvier à ${nomMois(s.dernierMois)} : ${ecart(s.valeurs[n - 1])}.`);
  const rubriques: RubriqueTexte[] = [
    {
      nom: 'Années les plus chaudes depuis 1850',
      unite: '°C d’écart à la moyenne 1850-1900',
      sens: 'plus hautes',
      ecart: true,
      decimales: 2,
      classement: [...completes]
        .sort((a, b) => b.v - a.v)
        .slice(0, 8)
        .map((x) => ({ lieu: String(x.annee), valeur: x.v })),
    },
    {
      nom: 'Dernières années',
      unite: '°C d’écart à la moyenne 1850-1900',
      sens: 'plus hautes',
      ecart: true,
      decimales: 2,
      classement: s.annees
        .map((annee, k) => ({ lieu: enCours && k === n - 1 ? `${annee} (janvier à ${moisEnClair(s.dernierMois)})` : String(annee), valeur: s.valeurs[k] }))
        .slice(-6)
        .reverse(),
    },
  ];
  if (d.prevision) {
    const p = d.prevision;
    rubriques.push({
      nom: `Prévision du Met Office pour ${p.annee}`,
      unite: '°C d’écart à la moyenne 1850-1900',
      sens: 'plus hautes',
      ecart: true,
      decimales: 2,
      classement: [
        { lieu: 'valeur centrale', valeur: p.centrale },
        { lieu: 'fourchette basse', valeur: p.bas },
        { lieu: 'fourchette haute', valeur: p.haut },
      ],
    });
  }
  return {
    titre: 'Température moyenne du globe',
    zone: 'Monde',
    periode: `1850-${s.annees[n - 1]}${enCours ? ` (${s.annees[n - 1]} : de janvier à ${nomMois(s.dernierMois)})` : ''}`,
    source: d.sources.join(' '),
    faits,
    rubriques,
    hashtags: ['#Climat', '#RéchauffementClimatique', '#TempératureMondiale', ...(d.prevision ? [`#Climat${d.prevision.annee}`] : [])],
  };
}

/** Noëls blancs depuis 1958, en France ou dans une zone. `parts` : % du territoire, Noël après Noël. */
export function resumeNoel(o: {
  annees: number[];
  parts: { blanc: number; vingtAns: number; jamais: number }[];
  zone: { nom: string; lieu: string; de: string } | null;
}): ResumeClimat {
  const { annees, parts } = o;
  const de = o.zone?.de ?? 'du pays';
  const pc = (v: number) => `${nombre(v)} %`;
  const n = annees.length;
  const k = n - 1;
  const debut = annees[0];
  const fin = annees[k];
  const tri = annees.map((a, i) => ({ a, v: parts[i].blanc })).sort((x, y) => y.v - x.v || y.a - x.a);
  const sur = (a: number, b: number) => moyenne(annees.flatMap((x, i) => (x >= a && x <= b ? [parts[i].blanc] : [])));
  const recent: [number, number] = [fin - 9, fin];
  const [mAncien, mRecent] = [sur(1961, 1990), sur(...recent)];
  const faits = [
    `Noël ${fin} : ${pc(parts[k].blanc)} ${de} sous la neige.`,
    `Pas de Noël blanc depuis 20 ans ou plus : ${pc(parts[k].vingtAns)} ${de} ; jamais de neige à Noël depuis ${debut} : ${pc(parts[k].jamais)}.`,
    `Les Noëls les plus blancs : ${tri
      .slice(0, 3)
      .map((x) => `${x.a} (${pc(x.v)})`)
      .join(', ')}.`,
  ];
  if (mAncien !== null && mRecent !== null) faits.push(`En moyenne, ${pc(mAncien)} ${de} sous la neige à Noël en 1961-1990, ${pc(mRecent)} en ${recent[0]}-${recent[1]}.`);
  const rubriques: RubriqueTexte[] = [
    { nom: 'Noëls les plus blancs', unite: `% ${de} sous la neige le 25 décembre`, sens: 'plus hautes', decimales: 1, classement: tri.slice(0, 8).map((x) => ({ lieu: `Noël ${x.a}`, valeur: x.v })) },
    {
      nom: 'Derniers Noëls',
      unite: `% ${de} sous la neige le 25 décembre`,
      sens: 'plus hautes',
      decimales: 1,
      classement: annees
        .map((a, i) => ({ lieu: `Noël ${a}`, valeur: parts[i].blanc }))
        .slice(-6)
        .reverse(),
    },
    {
      nom: `Situation au Noël ${fin}`,
      unite: `% ${de}`,
      sens: 'plus hautes',
      decimales: 1,
      classement: [
        { lieu: 'sous la neige ce Noël', valeur: parts[k].blanc },
        { lieu: 'pas de Noël blanc depuis 20 ans ou plus', valeur: parts[k].vingtAns },
        { lieu: `jamais de neige à Noël depuis ${debut}`, valeur: parts[k].jamais },
      ],
    },
  ];
  if (mAncien !== null && mRecent !== null)
    rubriques.push({ nom: 'Part enneigée à Noël, en moyenne', unite: `% ${de}`, sens: 'plus hautes', decimales: 1, classement: [{ lieu: 'moyenne 1961-1990', valeur: mAncien }, { lieu: `moyenne ${recent[0]}-${recent[1]}`, valeur: mRecent }] });
  return {
    titre: `Neige à Noël ${o.zone?.lieu ?? 'en France'}`,
    zone: o.zone?.nom ?? 'France',
    periode: `${debut}-${fin}`,
    source: 'Météo-France, réanalyse SIM2 (Safran-Isba), grille de 8 km, Licence Ouverte. Noël blanc : au moins 1 cm au sol dans la journée du 25, ou chute d’environ 2 cm.',
    faits,
    rubriques,
    hashtags: ['#Noël', '#NoëlBlanc', '#Neige', o.zone ? motDiese(o.zone.nom) : '#France', '#Climat'],
  };
}

/** La neige au sol depuis 1958, en France ou dans une zone : surfaces en km², dates déjà écrites (« 7 janvier 1985 »). */
export function resumeNeige(o: {
  zone: { nom: string; lieu: string; de: string } | null;
  aire: number;
  debut: number;
  jour: { date: string; surface: number };
  record: { date: string; surface: number; fois: number };
  moyennes: { premiers: string; mp: number; derniers: string; md: number };
  parDecennie: number;
  episodes: { date: string; surface: number }[];
}): ResumeClimat {
  const de = o.zone?.de ?? 'du pays';
  const km = (v: number) => `${Math.round(v).toLocaleString('fr-FR')} km²`;
  const part = (v: number) => `${nombre(Math.min(100, (v / o.aire) * 100))} %`;
  const evolution = Math.round((o.moyennes.md / o.moyennes.mp - 1) * 100);
  const faits = [
    `Le ${o.jour.date} : ${km(o.jour.surface)} sous la neige, soit ${part(o.jour.surface)} ${de}.`,
    `Record : le ${o.record.date}, ${km(o.record.surface)} sous la neige, soit ${part(o.record.surface)} ${de}${o.record.fois > 1 ? ` (atteint ${o.record.fois} jours, le dernier à cette date)` : ''}.`,
    `Surface enneigée moyenne des hivers ${o.moyennes.premiers} : ${km(o.moyennes.mp)} par jour ; des hivers ${o.moyennes.derniers} : ${km(o.moyennes.md)}, soit ${evolution > 0 ? '+' : evolution < 0 ? '−' : ''}${Math.abs(evolution)} %.`,
    `Tendance depuis 1968 : ${o.parDecennie < 0 ? '−' : '+'}${nombre(Math.abs(o.parDecennie))} % par décennie.`,
  ];
  if (o.episodes.length > 1) faits.push(`Plus grands enneigements : ${o.episodes.slice(0, 4).map((e) => `${e.date} (${km(e.surface)})`).join(', ')}.`);
  const unite = `km² sous la neige (surface ${de} : ${km(o.aire)})`;
  const rubriques: RubriqueTexte[] = [
    { nom: 'Plus grands enneigements', unite, sens: 'plus hautes', decimales: 0, classement: o.episodes.slice(0, 8).map((e) => ({ lieu: e.date, valeur: e.surface })) },
    {
      nom: 'Surface enneigée moyenne par jour d’hiver',
      unite: 'km²',
      sens: 'plus hautes',
      decimales: 0,
      classement: [
        { lieu: `hivers ${o.moyennes.premiers}`, valeur: o.moyennes.mp },
        { lieu: `hivers ${o.moyennes.derniers}`, valeur: o.moyennes.md },
      ],
    },
    { nom: 'Tendance de l’enneigement depuis 1968', unite: '% par décennie', sens: 'plus hautes', decimales: 1, classement: [{ lieu: 'pente des moyennes d’hiver', valeur: o.parDecennie }] },
    { nom: 'Dernier jour connu', unite, sens: 'plus hautes', decimales: 0, classement: [{ lieu: o.jour.date, valeur: o.jour.surface }] },
  ];
  return {
    titre: `La neige ${o.zone?.lieu ?? 'en France'}`,
    zone: o.zone?.nom ?? 'France',
    periode: `depuis ${o.debut}`,
    source: 'Météo-France, réanalyse SIM2 (Safran-Isba), grille de 8 km, Licence Ouverte. Neige : au moins 1 cm au sol dans la journée, ou chute d’environ 2 cm.',
    faits,
    rubriques: rubriques.filter((r) => r.classement.length),
    hashtags: ['#Neige', '#Climat', o.zone ? motDiese(o.zone.nom) : '#France', '#Hiver'],
  };
}
