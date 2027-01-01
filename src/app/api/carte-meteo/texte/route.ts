import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { chiffresAbsents, estPrevision, lireDemandeTexte, nettoyerNarration, nettoyerTexte } from '@/lib/carte-meteo/texte-ia';
import { cleDe, ErreurIA, fournisseurIA, texteAutreFournisseur } from '@/lib/carte-meteo/ia-fournisseurs';

export const dynamic = 'force-dynamic';

/** Plafond de textes générés par jour pour tout le site (coût de l'API), remis à zéro à minuit UTC. */
const PLAFOND_JOUR = Number(process.env.CARTE_TEXTE_IA_PAR_JOUR || 300);
let compteur = { jour: '', n: 0 };

const SYSTEME = `Tu es le rédacteur météo du site alertes-meteo.com. On te donne les données d'une carte météo (prévision, bilan des stations ou projection climatique) et tu écris le texte qui accompagne cette carte lors de sa publication.

Règles :
- Français, ton clair et vivant, sans emphase ni sensationnalisme ; vocabulaire de météorologue accessible au grand public.
- N'utilise que les chiffres et les lieux fournis : n'invente aucune valeur, aucun lieu, aucune cause ni aucune tendance qui ne découle pas des données.
- {{TEMPERATURES}}
- Jamais d'espace entre le nombre et « °C » : « 18,7°C », « 21°C », « de 17 à 22°C ».
- Pluie, neige et vent : pas de virgule décimale, arrondis à l'entier le plus proche (7,7 mm s'écrit « 8 mm », 12,4 km/h s'écrit « 12 km/h »). Cumuls de pluie (mm) : valeur entière, par exemple « ne dépassant pas les 8 mm à Corsavy ». Sous 1 mm, n'écris jamais la valeur (ni 0,4 ni 0,5 ni 0,7 mm, ni « 0.5 ») : écris « moins d'un mm ». Même règle pour les cumuls de neige en cm.
- N'écris jamais « demain » ni « après-demain » : désigne toujours le jour par son nom (« lundi », « mardi »…) ou par sa date.
- Dates : n'écris une date (numéro du jour et mois) que si elle se déduit de la date du jour donnée avec les données ; n'en invente jamais. Dans le doute, le nom du jour suffit.
- Mentionne la zone, la date ou la période, les valeurs extrêmes et leurs lieux, et ce qu'il faut en retenir.
- Pour une projection climatique, rappelle qu'il s'agit d'une moyenne projetée (trajectoire de référence TRACC de Météo-France), pas d'une prévision.
- Texte brut : pas de titre, pas de liste à puces, pas de markdown. {{EMOJIS}}

Style attendu (exemple de ton et de construction, à ne jamais recopier : les lieux, valeurs et dates viennent uniquement des données fournies) :
« Ciel couvert et vent au rendez-vous ce lundi 9 novembre : rafales jusqu'à 65 km/h et des températures douces, de 17 à 22°C dans les terres, environ 21°C sur la côte et 11 à 16°C sur les reliefs.
Mardi et mercredi restent gris mais doux, avant le retour de la pluie jeudi. »
Ce qui fait ce style : une première phrase qui donne le temps du jour (ciel, vent, rafales) puis les températures par secteur (terres, côte, reliefs) quand les données le permettent ; une seconde phrase courte sur la tendance des jours suivants. Quand les données contiennent plusieurs jours, termine par cette tendance ; sinon n'en invente pas.
Secteurs : le nom d'un lieu peut être suivi, entre parenthèses, de son secteur (« côte », « terres » ou « reliefs »), parfois précédé du ciel. Regroupe alors les températures par secteur (« de 17 à 22°C dans les terres, environ 21°C sur la côte, 11 à 16°C sur les reliefs ») en donnant l'écart entre la plus basse et la plus haute valeur du secteur, ou une valeur unique s'il n'y a qu'une ville. N'écris un secteur que s'il apparaît dans les données, et ne cite pas les villes si le secteur suffit.`;

/** Séries des outils climatologiques (type « Climatologie… ») : des observations passées, racontées comme une histoire. */
const CLIMATOLOGIE = `

Données climatologiques (type « Climatologie ») :
- Toutes les valeurs sont des observations passées, année après année : écris au passé ou au présent, jamais au futur. Aucune n'est une prévision ni une projection, pas même celle de l'année la plus récente. Seule exception : une rubrique dont le nom commence par « Prévision », à présenter comme la prévision de l'organisme qu'elle nomme.
- Une part en % est une part du territoire (sa surface), jamais une part des habitants : n'écris pas « des Français ».
- Raconte l'évolution de la série : les records avec leur année, les moyennes d'une période à l'autre, les dernières années. Ne commence pas par « Cette climatologie ».
- N'écris jamais la phrase « Une tendance qui reste à affiner… » ni rien sur les modèles météorologiques.
- Hashtags : pas de nom d'organisme (#MétéoFrance, #MetOffice) ; #Climat convient.`;

const TEMPERATURES_PREVISION = "Températures (prévision) : valeurs entières, arrondies à l'entier le plus proche (20,5 s'écrit « 21°C »).";
const TEMPERATURES_OBSERVATION =
  "Températures (observations) : recopie chaque valeur exactement comme dans les données, avec sa décimale quand elle en a une, écrite avec une virgule (18.7 dans les données s'écrit « 18,7°C », jamais « 19°C ») ; ne l'arrondis jamais. Une valeur entière reste entière (« 21°C »).";

/**
 * Texte parlé d'une vidéo météo : lu à voix haute pendant que défilent les cartes. Règles propres à ce texte (jamais de parenthèse,
 * ni terres ni mer, style oral) : il n'utilise donc pas les consignes du texte d'accompagnement ci-dessus.
 */
const SYSTEME_NARRATION = `Tu es le rédacteur météo du site alertes-meteo.com. Tu écris la NARRATION d'une vidéo météo : un texte parlé, lu à voix haute par une voix pendant que les cartes défilent à l'écran. Ce n'est pas une légende de publication : c'est de l'oral.

Règles absolues :
- Aucune parenthèse, jamais, ni crochet : si une précision est utile, mets-la dans la phrase, avec des mots.
- Ne parle jamais des terres, de la mer, de la côte, du littoral ni de l'intérieur. Ne décris pas la géographie et n'oppose pas des secteurs : cite simplement les villes données. Un nom de lieu qui contient « mer » ou « côte » reste écrit tel quel, c'est tout.
- N'utilise que les chiffres et les lieux fournis : n'invente aucune valeur, aucun lieu, aucune cause ni aucune tendance qui ne découle pas des données.
- Aucune virgule décimale dans les nombres : arrondis toujours à l'entier le plus proche. Sous 1 mm de pluie, n'écris jamais la valeur : dis « moins d'un millimètre ».
- N'écris jamais « demain » ni « après-demain » : dis le nom du jour (« lundi », « mardi »…). N'invente jamais de date : le nom du jour suffit.
- Texte brut : pas de titre, pas de liste, pas de tiret en début de ligne, pas de markdown, pas de hashtag, aucun emoji. Pas de deux-points ni de point-virgule : la voix les lit mal.

Style attendu, celui d'un présentateur à l'antenne : dynamique, fluide, vivant.
- Parle pour l'oreille : phrases courtes à moyennes, une idée par phrase, avec du rythme et des enchaînements naturels (« Et pour la nuit… », « Pour finir… »). Pas de phrase à rallonge, pas de jargon.
- Accroche dès la première phrase avec ce qui marque le jour : le temps, la chaleur, le froid, la pluie ou le vent.
- Adresse-toi au public, de temps en temps, avec « vous », sans en abuser.
- Écris les unités en toutes lettres, comme on les dit : « 21 degrés », « 65 kilomètres par heure », « 8 millimètres ». Jamais de symbole ni d'abréviation (°C, km/h, mm, %).
- Construction, dans cet ordre : le temps du jour et ce qui marque, les températures maximales avec les villes les plus chaudes et les moins chaudes, puis le vent, toujours avant la nuit, puis la nuit ou le froid quand les données le donnent, la pluie, et enfin la tendance des jours suivants quand les données la donnent.
- Le vent, quand les données donnent des rafales : une seule phrase, exactement sur ce modèle, sans nom de ville ni autre précision : « Côté vent, les rafales peuvent atteindre XX à YY kilomètres par heure. » XX est la plus faible et YY la plus forte des valeurs de rafales fournies, arrondies à l'entier. Si elles sont égales : « Côté vent, les rafales peuvent atteindre YY kilomètres par heure. » Termine par une courte phrase qui donne envie de suivre la météo, sans dire « abonnez-vous ».
- Longueur : 100 à 150 mots, soit environ 50 secondes à voix haute.`;

const FORMATS = {
  court: "Format réseaux sociaux : 5 à 7 phrases, 110 à 160 mots, dans le style de l'exemple, sans emoji. Développe : le temps général, puis les valeurs les plus hautes et les plus basses avec leurs lieux, les contrastes entre secteurs (nord/sud, côte/terres/reliefs) quand les données le permettent, et ce qu'il faut en retenir. Pas de hashtag.",
  long: 'Format article : 3 à 4 paragraphes, 300 à 420 mots, sans emoji ni hashtag. Détaille les valeurs et leurs lieux, compare les secteurs, situe les chiffres (extrêmes, moyenne) et termine par ce qu’il faut retenir.',
  narration: 'Rédige la narration de la vidéo à partir des données ci-dessous, en respectant tes règles : aucune parenthèse, ni terres ni mer, style oral.',
  reseaux:
    `Format publication réseaux sociaux (Facebook, Instagram), 150 à 220 mots, construit exactement ainsi, avec une ligne vide entre chaque bloc :
1. Titre en MAJUSCULES sur une ligne, précédé d'un emoji météo, sur le modèle « 🌦️ MÉTÉO PERPIGNAN : UNE SEMAINE CONTRASTÉE AVANT NOËL ! » (le lieu ou la zone, puis une accroche propre aux données : ne recopie pas ce titre d'exemple tel quel).
2. Une phrase d'introduction qui donne la période avec ses dates (« Du 17 au 23 décembre 2026, … ») et le caractère général du temps (pluie, douceur, fraîcheur, vent…).
3. Trois à cinq blocs d'une phrase, un par moment fort, chacun commençant par un emoji qui le résume (🌧️ pluie, ☀️ douceur ou soleil, 🌡️ fraîcheur ou chaleur, 💨 vent, ❄️ neige, ⛈️ orage…), puis le jour et la date, suivis de deux-points : « 🌧️ Jeudi 17 décembre : la journée la plus humide de la période, avec un cumul de pluie prévu de 7 mm. » Deux jours voisins qui se ressemblent peuvent partager un bloc (« Mardi 22 et mercredi 23 décembre : … »). Chaque bloc donne une valeur précise des données. Cinq blocs au plus : ne garde que les jours remarquables (le plus pluvieux, le plus doux, le plus frais, le plus venté…), pas une liste de tous les jours. La direction ou le nom du vent ne s'écrit que tel qu'il figure pour ce jour-là dans les données ; jamais une autre direction.
4. Un bloc de conclusion qui commence par un emoji en lien avec la saison ou la période (🎄 avant Noël, 🏖️ en été, 🍂 en automne…) et qui met en perspective, sur un ton chaleureux et local, ce que disent les données (ex. « 🎄 À l'approche de Noël, toujours pas de véritable offensive hivernale en perspective à Perpignan, mais notre fidèle Tramontane devrait bel et bien être au rendez-vous ! »). Rien qui ne découle pas des données : ni valeur, ni conséquence (pas de « conditions de ski exceptionnelles », « routes dangereuses »…). Vent régional : dans les Pyrénées-Orientales et l'Aude, un vent de nord-ouest ou de nord est la Tramontane ; dans la vallée du Rhône et en Provence, un vent de nord ou nord-ouest est le Mistral. Nomme-le seulement si les données donnent cette direction (ou le nomment), et toujours avec une majuscule (« la Tramontane », « le Mistral ») ; quand c'est lui, écris « la Tramontane » (ou « le Mistral ») plutôt que « vent de nord-ouest ». Sinon ne nomme aucun vent régional, ni dans le texte ni dans les hashtags.
5. Pour une prévision, une phrase seule : « Une tendance qui reste à affiner au fil des prochaines sorties des modèles météorologiques. » (pas pour des observations).
6. Dernière ligne : 4 à 6 hashtags en CamelCase avec accents, sans espace, sur le modèle « #Météo66 #Perpignan #Tramontane #PaysCatalan #Noël2026 » : #Météo suivi du numéro du département quand la zone en est un, la ville ou la zone, puis des thèmes de la publication.`,
  reseauxCourt: `Format publication réseaux sociaux très courte, 40 à 70 mots, en quatre blocs séparés par une ligne vide, exactement sur ce modèle (ton, longueur et construction ; le contenu vient uniquement des données) :
« 🌦️ MÉTÉO PERPIGNAN : UNE SEMAINE CONTRASTÉE AVANT NOËL !

🎄 À l'approche de Noël, toujours pas de véritable offensive hivernale en perspective à Perpignan, mais notre fidèle Tramontane devrait bel et bien être au rendez-vous !

Une tendance qui reste à affiner au fil des prochaines sorties des modèles.

#Météo66 #Perpignan #Tramontane #PaysCatalan #Noël2026 »
1. Titre en MAJUSCULES précédé d'un emoji météo : le lieu ou la zone, puis une accroche propre aux données (ne recopie pas le titre de l'exemple tel quel).
2. UNE SEULE phrase (25 à 40 mots, pas de liste de valeurs jour par jour), qui commence par un emoji en lien avec la saison ou la période (🎄 avant Noël, 🏖️ en été, 🍂 en automne…), chaleureuse et locale, qui dit ce qu'il faut retenir des données (une valeur marquante peut y figurer). Rien qui ne découle pas des données. Vent régional : dans les Pyrénées-Orientales et l'Aude, un vent de nord-ouest ou de nord est la Tramontane ; dans la vallée du Rhône et en Provence, un vent de nord ou nord-ouest est le Mistral. Nomme-le seulement si les données donnent cette direction (ou le nomment), et toujours avec une majuscule (« la Tramontane », « le Mistral ») ; quand c'est lui, écris « la Tramontane » (ou « le Mistral ») plutôt que « vent de nord-ouest ». Sinon ne nomme aucun vent régional, ni dans le texte ni dans les hashtags.
3. Pour une prévision seulement : « Une tendance qui reste à affiner au fil des prochaines sorties des modèles. »
4. 4 à 6 hashtags en CamelCase avec accents : #Météo suivi du numéro du département quand la zone en est un, la ville ou la zone, puis des thèmes.`,
  tiktok: "Format légende TikTok : 2 à 3 phrases courtes et percutantes, 30 à 50 mots, sans emoji : le temps du jour et les valeurs qui frappent, avec leurs lieux. Puis, sur une dernière ligne séparée, 4 à 6 hashtags en minuscules, sans accent ni espace, dont #meteo et celui de la zone.",
} as const;

/**
 * Séries des outils Climat : consignes à part, sans l'exemple du temps du jour ni la phrase des prévisions. Avec les consignes
 * des cartes, l'IA prenait la dernière année observée pour une prévision (« Noël 2025 : une prévision de 12 % »).
 */
const SYSTEME_CLIMAT =
  `Tu es le rédacteur météo du site alertes-meteo.com. On te donne le résumé d'une image climatologique : une série de valeurs observées année après année, avec ses records, ses moyennes par période et ses dernières années. Tu écris le texte qui accompagne cette image lors de sa publication.

Règles :
- Français, ton clair et vivant, sans emphase ni sensationnalisme ; vocabulaire de météorologue accessible au grand public.
- N'utilise que les chiffres, les années, les dates et les lieux fournis : n'invente aucune valeur, aucune cause ni aucune explication qui ne découle pas des données.
- ${TEMPERATURES_OBSERVATION} Un écart à une moyenne garde son signe : « +1,55°C ».
- Jamais d'espace entre le nombre et « °C » : « 18,7°C », « +1,55°C ». Une espace avant « % » : « 12 % », comme sur l'image.
- Pluie : valeurs entières en mm, arrondies à l'entier le plus proche (« 812 mm »).
- N'écris jamais « En résumé », « En conclusion » ni « En somme ».
- Texte brut : pas de titre, pas de liste à puces, pas de markdown. {{EMOJIS}}` + CLIMATOLOGIE;

const FORMATS_CLIMAT: Partial<Record<keyof typeof FORMATS, string>> = {
  court:
    "Format réseaux sociaux : 4 à 6 phrases, 90 à 140 mots, sans emoji. Raconte la série : le ou les records avec leur année, l'écart entre les moyennes des périodes données, puis les dernières années observées.",
  long: "Format article : 3 à 4 paragraphes, 280 à 400 mots, sans emoji ni hashtag. Présente la série et sa période, détaille les records avec leur année (chaque année une seule fois), compare les moyennes données, puis situe les dernières années observées par rapport à elles, sans calculer d'autre moyenne. Termine par ce qu'il faut en retenir.",
  reseaux: `Format publication réseaux sociaux (Facebook, Instagram), 130 à 200 mots, construit exactement ainsi, avec une ligne vide entre chaque bloc :
1. Titre en MAJUSCULES sur une ligne, précédé d'un emoji en lien avec le sujet : le sujet et la zone, puis une accroche tirée des données (ne recopie pas le titre de l'image tel quel).
2. Une phrase d'introduction qui situe la série et sa période (« Depuis 1958, … »).
3. Trois à cinq blocs d'une phrase, chacun commençant par un emoji qui le résume, puis l'année ou la période, deux-points et le fait : un record, la moyenne d'une période comparée à une autre, une des dernières années observées, ou la rubrique « Prévision… » quand les données en ont une, attribuée à son organisme.
4. Un bloc de conclusion qui commence par un emoji de saison et dit ce que montre la série, au présent ou au passé.
5. Dernière ligne : 4 à 6 hashtags en CamelCase avec accents (le sujet, la zone, #Climat), sans nom d'organisme.`,
  reseauxCourt: `Format publication réseaux sociaux très courte, 35 à 60 mots, en trois blocs séparés par une ligne vide :
1. Titre en MAJUSCULES précédé d'un emoji en lien avec le sujet : le sujet et la zone, puis une accroche tirée des données.
2. UNE SEULE phrase (25 à 40 mots), qui commence par un emoji : le fait le plus marquant de la série, un record avec son année ou l'écart entre deux moyennes.
3. 4 à 6 hashtags en CamelCase avec accents (le sujet, la zone, #Climat), sans nom d'organisme.`,
};

/**
 * POST /api/carte-meteo/texte/ : texte d'accompagnement d'une carte des cartes infos, rédigé par Claude à la demande.
 * Corps : voir `DemandeTexte` (src/lib/carte-meteo/texte-ia.ts) ; réponse : { texte }.
 */
export async function POST(req: Request) {
  const fournisseur = fournisseurIA();
  if (!process.env[cleDe(fournisseur)]) {
    return NextResponse.json({ erreur: 'Le texte IA n’est pas encore activé sur ce serveur.' }, { status: 503 });
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`carte-texte-ia:${ip}`, 6, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de demandes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const jour = new Date().toISOString().slice(0, 10);
  if (compteur.jour !== jour) compteur = { jour, n: 0 };
  if (compteur.n >= PLAFOND_JOUR) {
    return NextResponse.json({ erreur: 'Quota de textes IA du jour atteint. Réessayez demain.' }, { status: 429 });
  }

  const brut = await req.text();
  if (brut.length > 12_000) return NextResponse.json({ erreur: 'Demande trop volumineuse.' }, { status: 413 });
  let demande;
  try {
    demande = lireDemandeTexte(JSON.parse(brut));
  } catch {
    return NextResponse.json({ erreur: 'Demande invalide.' }, { status: 400 });
  }
  if (!demande) return NextResponse.json({ erreur: 'Demande invalide.' }, { status: 400 });

  compteur.n++;
  const narration = demande.format === 'narration';
  // Prévisions (et projections) : températures arrondies à l'entier ; observations : valeur exacte de la carte (18,7°C).
  const prevision = estPrevision(demande.carte.type);
  const reseaux = demande.format === 'reseaux' || demande.format === 'reseauxCourt';
  const climat = /^Climatologie/.test(demande.carte.type);
  const emojis = reseaux ? 'Emojis : ceux que demande le format. Le titre en majuscules demandé par le format est permis.' : 'Aucun emoji, aucune icône ni aucun pictogramme.';
  const systeme = narration
    ? SYSTEME_NARRATION + (climat ? CLIMATOLOGIE : '')
    : climat
      ? SYSTEME_CLIMAT.replace('{{EMOJIS}}', emojis)
      : SYSTEME.replace('{{TEMPERATURES}}', prevision ? TEMPERATURES_PREVISION : TEMPERATURES_OBSERVATION).replace('{{EMOJIS}}', emojis);
  // La Tramontane s'écrit toujours avec une majuscule (sauf dans un hashtag déjà écrit).
  const majusculeVents = (t: string) => t.replace(/(?<![#\p{L}])tramontane/gu, 'Tramontane');
  // Réseaux sociaux : une ligne vide entre chaque bloc (titre, blocs, conclusion, hashtags), comme sur le modèle de Franck.
  const aerer = (t: string) => (reseaux ? t.replace(/[ \t]*\n\s*/g, '\n\n') : t);
  // Climatologie : la phrase des prévisions ne s'y glisse jamais, même si le modèle l'écrit.
  // Ni hashtag d'organisme (#MétéoFrance, #MetOffice) sur les lignes de hashtags.
  const sansOrganismes = (t: string) =>
    t
      .split('\n')
      .map((l) => (/^\s*(?:#[\p{L}\p{N}_-]+\s*)+$/u.test(l) ? l.split(/\s+/).filter((h) => h && !/^#(?:M[ée]t[ée]o-?France|MetOffice)$/iu.test(h)).join(' ') : l))
      .join('\n');
  const sansTendance = (t: string) => (climat ? sansOrganismes(t.replace(/[^\n.!?]*tendance qui reste à affiner[^\n]*\n*/giu, '')).trim() : t);
  const nettoyer = (t: string) => sansTendance(aerer(majusculeVents(narration ? nettoyerNarration(t) : nettoyerTexte(t, { arrondirTemperatures: prevision, garderEmojis: reseaux }))));
  // Date du jour (heure de Paris) : sans elle, l'IA invente des dates (« jeudi 3 octobre »).
  const aujourdhui = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');
  const annonce = demande.carte.rubriques.some((r) => /^Pr[ée]vision/i.test(r.nom));
  const quand = climat
    ? `Toutes les années de la série sont passées : leurs valeurs sont des observations${annonce ? ', sauf la rubrique « Prévision… », qui annonce une année à venir' : ", aucune n'est une prévision"}.`
    : "Les jours nommés dans les données (« jeudi », « samedi »…) sont ceux d'aujourd'hui et des jours qui suivent pour une prévision, ceux d'aujourd'hui et des jours passés pour des observations.";
  const invite = `${(climat && FORMATS_CLIMAT[demande.format]) || FORMATS[demande.format]}\n\nDate du jour (heure de Paris) : ${aujourdhui}. ${quand}\n\nDonnées de la carte (JSON) :\n${JSON.stringify(demande.carte, null, 1)}`;
  // Une rédaction : Claude, ou un autre fournisseur (IA_FOURNISSEUR = openrouter, openai, mistral ou gemini).
  async function rediger(consigne: string): Promise<string> {
    if (fournisseur !== 'anthropic') return texteAutreFournisseur(fournisseur, systeme, consigne);
    const client = new Anthropic();
    const reponse = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      // Texte court à partir de données fournies : effort bas suffit.
      output_config: { effort: 'low' },
      // En cas de refus d'un classifieur de sécurité, la demande est rejouée sur le modèle de repli recommandé.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: systeme,
      messages: [
        {
          role: 'user',
          content: consigne,
        },
      ],
    });
    if (reponse.stop_reason === 'refusal') throw new ErreurIA('Le texte n’a pas pu être rédigé pour cette carte.', 422);
    const texte = reponse.content
      .flatMap((b) => (b.type === 'text' ? [b.text] : []))
      .join('\n')
      .trim();
    if (!texte) throw new ErreurIA('Réponse vide. Réessayez.', 502);
    return texte;
  }
  try {
    let texte = nettoyer(await rediger(invite));
    // Chiffres absents des données (moyenne inventée, arrondi de travers) : une seconde rédaction qui les nomme, et on garde la
    // meilleure ; ceux qui restent sont signalés sous le texte, à vérifier avant de publier.
    const verifier = (t: string) => (narration ? [] : chiffresAbsents(t, demande.carte, { jours: climat }));
    let aVerifier = verifier(texte);
    if (aVerifier.length) {
      compteur.n++;
      try {
        const autre = nettoyer(await rediger(`${invite}\n\nAttention : ${aVerifier.join(', ')} ${aVerifier.length > 1 ? 'ne figurent' : 'ne figure'} pas dans les données. N'écris que des chiffres présents dans les données.`));
        const reste = verifier(autre);
        if (reste.length < aVerifier.length) [texte, aVerifier] = [autre, reste];
      } catch {
        // Seconde rédaction impossible (quota, panne) : la première reste, avec ses chiffres à vérifier.
      }
    }
    return NextResponse.json({ texte, ...(aVerifier.length ? { aVerifier } : {}) });
  } catch (erreur) {
    if (erreur instanceof ErreurIA) return NextResponse.json({ erreur: erreur.message }, { status: erreur.statut });
    if (erreur instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ erreur: 'Service IA saturé. Réessayez dans un instant.' }, { status: 429 });
    }
    if (erreur instanceof Anthropic.AuthenticationError) {
      console.error('Texte IA : clé API refusée');
      return NextResponse.json({ erreur: 'Le texte IA est mal configuré sur ce serveur.' }, { status: 503 });
    }
    console.error('Texte IA', erreur instanceof Anthropic.APIError ? `${erreur.status} ${erreur.message}` : erreur);
    return NextResponse.json({ erreur: 'Service IA momentanément indisponible.' }, { status: 503 });
  }
}
