import 'server-only';
import { dernierReleveSix, getRecords, getSix, getSnapshot } from '@/lib/obs/store';
import { grandesMarees } from '@/lib/marees/jours';
import { ANNEES_SERIE_LONGUE, porteePrincipale } from '@/lib/records-temperature/logique';
import { chargerJour, chargerMenaces } from '@/lib/records-temperature/source';
import type { Evenement, JourRecords } from '@/lib/records-temperature/types';
import { normaleDuJour } from './ecart-normale';
import { extremesDeLaVeille } from './obs-ecart';
import { debutTemperatures, recordsDuJour } from './obs-bilans';
import { jourParis } from './obs-pictos';
import { temperaturesObservees, type ReponseTemperature } from './obs-temperature';
import { depuisDernierGel } from './dernier-gel-serveur';
import { depuisDernierePluie } from './sans-pluie-serveur';
import { soleilPresse } from './soleil-week-end-serveur';
import { verglasPresse } from './verglas-serveur';
import { mesuresAberrantes } from './valeurs-aberrantes';
import { variation24h } from './obs-variation';
import { veilleObservee } from './obs-veille';
import { pluieTotale } from './pluie-periode';
import type { DonneesPresse, JourRecordsPresse, StationPresse } from './studio-presse';

/** Écart (°C) aux stations voisines au-delà duquel un record est tenu pour faux : les vrais s'en écartent de 7°C au plus. */
const ECART_RECORD = 10;

/**
 * Records battus (ou probables) d'un jour, sur les stations qui ont au moins 30 ans de températures. L'année d'ouverture du poste ne suffit
 * pas : beaucoup n'ont mesuré que la pluie pendant des décennies, et leur « record » de température n'a que quelques années.
 * Un record seulement égalé n'est pas compté, ni la valeur d'un capteur en panne, très loin de celles des stations voisines (`mesures`).
 */
async function alleger(j: JourRecords, mesures?: { maxi: ReponseTemperature | null; mini: ReponseTemperature | null }): Promise<JourRecordsPresse> {
  const fausses = new Set<Evenement>();
  for (const chaud of [true, false]) {
    const l = j.evenements.filter((e) => (e.famille === 'heat') === chaud);
    const ids = new Set(l.map((e) => e.id));
    const voisines = (mesures?.[chaud ? 'maxi' : 'mini']?.stations ?? []).filter((s) => !ids.has(s.id));
    if (voisines.length) for (const i of mesuresAberrantes([...l.map((e) => ({ lat: e.lat, lon: e.lon, alt: e.alt, v: e.valeur })), ...voisines], ECART_RECORD).keys()) if (i < l.length) fausses.add(l[i]);
  }
  const debut = await debutTemperatures(j.date.slice(5, 7));
  const annee = Number(j.date.slice(0, 4));
  return {
    date: j.date,
    records: j.evenements.flatMap((e) => {
      const portee = porteePrincipale(e);
      const ref = portee && e.records[portee];
      if (fausses.has(e)) return [];
      if (!portee || !ref || annee - (debut.get(e.id) ?? annee) < ANNEES_SERIE_LONGUE) return [];
      if (e.famille === 'cold' ? e.valeur >= ref.value : e.valeur <= ref.value) return [];
      return [{ nom: e.nom, dep: e.dep, lat: e.lat, lon: e.lon, ...(e.principal ? {} : { secondaire: true }), famille: e.famille, portee, valeur: e.valeur, avant: ref.value, le: ref.date }];
    }),
  };
}

let garde: { cle: string; donnees: Promise<DonneesPresse | null> } | null = null;
/** Dernier tableau de bord réussi, et l'heure (ms) de son calcul. */
let dernier: { donnees: DonneesPresse; le: number } | null = null;
/** Assez récent pour être servi tout de suite, pendant que le suivant se calcule. */
const RECENT = 20 * 60_000;
/** Servi seulement si le nouveau calcul échoue. */
const SECOURS = 3 * 3_600_000;
/** Une source plus lente que cela laisse sa rubrique vide, sans faire attendre toute la page. */
const ATTENTE_SOURCE = 20_000;

const dernierSi = (ageMax: number) => (dernier && Date.now() - dernier.le < ageMax ? dernier.donnees : null);

/**
 * Toutes les valeurs du tableau de bord, pour la France entière ; refait quand les relevés changent, au plus toutes les 5 minutes.
 * Le calcul prend plusieurs secondes : le tableau de bord précédent, s'il est récent, est servi sans attendre.
 */
export async function donneesPresse(): Promise<DonneesPresse | null> {
  const snap = await getSnapshot();
  const cle = `${snap.updatedAt}|${dernierReleveSix()}|${Math.floor(Date.now() / 300_000)}`;
  if (garde?.cle !== cle) {
    const debut = Date.now();
    const nouvelle: NonNullable<typeof garde> = {
      cle,
      donnees: calculer(snap).catch((e: Error) => {
        console.error('[studio-presse] calcul', e);
        return null;
      }),
    };
    garde = nouvelle;
    void nouvelle.donnees.then((d) => {
      const duree = Date.now() - debut;
      if (duree > 10_000) console.warn(`[studio-presse] calcul lent : ${Math.round(duree / 1000)} s`);
      if (d) {
        if (!dernier || debut >= dernier.le) dernier = { donnees: d, le: debut };
      } else if (garde === nouvelle) garde = null;
    });
  }
  const enCours = garde!.donnees;
  return dernierSi(RECENT) ?? (await enCours) ?? dernierSi(SECOURS);
}

async function calculer(snap: Awaited<ReturnType<typeof getSnapshot>>): Promise<DonneesPresse | null> {
  const six = getSix();
  const direct = temperaturesObservees(snap, six, 'direct', 0);
  if (!direct) return null;
  const pluieHier = veilleObservee(snap, six, 'pluie');
  const { maxi: maxiHier, mini: miniHier } = extremesDeLaVeille(snap, six);
  const jour = direct.jour;
  const hier = maxiHier?.jour ?? pluieHier?.jour ?? jour;
  /** Une source en panne laisse sa rubrique vide, sans faire tomber la page. */
  const tenter = async <T,>(nom: string, p: Promise<T>): Promise<T | null> => {
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    const limite = new Promise<never>((_, refuser) => {
      minuteur = setTimeout(() => refuser(new Error(`plus de ${ATTENTE_SOURCE / 1000} s`)), ATTENTE_SOURCE);
    });
    try {
      return await Promise.race([p, limite]);
    } catch (e) {
      console.error('[studio-presse]', nom, e instanceof Error ? e.message : e);
      return null;
    } finally {
      clearTimeout(minuteur);
    }
  };
  const [cumul, normales, records, recordsHier, menaces, rjx, rjn, gel, sec, verglas, soleil] = await Promise.all([
    tenter('pluie', pluieTotale(snap, '30j')),
    tenter('normales', getRecords()),
    tenter('records', chargerJour()),
    tenter('records de la veille', chargerJour(hier)),
    tenter('records menacés', chargerMenaces()),
    tenter('records du jour', recordsDuJour(snap, 'maxi', jour.slice(5))),
    tenter('records du jour', recordsDuJour(snap, 'mini', jour.slice(5))),
    tenter('dernier gel', depuisDernierGel(snap, six)),
    tenter('dernière pluie', depuisDernierePluie(snap)),
    tenter('verglas', verglasPresse()),
    tenter('soleil du week-end', soleilPresse()),
  ]);
  const stations = new Map<string, StationPresse>();
  const poser = <C extends keyof StationPresse>(r: ReponseTemperature | null, champ: C, valeur: (x: ReponseTemperature['stations'][number]) => StationPresse[C]) => {
    for (const x of r?.stations ?? []) {
      let s = stations.get(x.id);
      if (!s) stations.set(x.id, (s = { nom: x.nom, dep: x.dep, lat: x.lat, lon: x.lon, alt: x.alt }));
      s[champ] = valeur(x);
    }
  };
  poser(direct, 't', (x) => x.v);
  const variation = variation24h(snap, six);
  poser(variation, 'dt', (x) => x.v);
  const maxiJour = temperaturesObservees(snap, six, 'maxi', 0, '6-6');
  const miniJour = temperaturesObservees(snap, six, 'mini', 0);
  poser(maxiJour, 'tx', (x) => x.v);
  poser(miniJour, 'tn', (x) => x.v);
  poser(veilleObservee(snap, six, 'rafales', 0), 'raf', (x) => x.v);
  poser(veilleObservee(snap, six, 'pluie', 0), 'rr', (x) => x.v);
  poser(maxiHier, 'txh', (x) => x.v);
  poser(miniHier, 'tnh', (x) => x.v);
  poser(veilleObservee(snap, six, 'rafales'), 'rafh', (x) => x.v);
  poser(pluieHier, 'rrh', (x) => x.v);
  poser(veilleObservee(snap, six, 'soleil'), 'solh', (x) => x.v);
  poser(cumul, 'r30', (x) => x.v);
  poser(sec, 'sec', (x) => x.v);
  poser(sec, 'secm', (x) => x.moment);
  poser(gel, 'gel', (x) => x.v);
  poser(gel, 'gelm', (x) => x.moment);
  poser(rjx, 'rjx', (x) => [x.v, x.moment ?? '']);
  poser(rjn, 'rjn', (x) => [x.v, x.moment ?? '']);
  for (const [id, s] of stations) {
    const [tx, tn] = (['tx', 'tn'] as const).map((c) => normaleDuJour(normales?.[id]?.normals, hier, c));
    if (tx != null && tn != null) [s.ntx, s.ntn] = [tx, tn];
  }
  const jours = [records, recordsHier].filter((j): j is JourRecords => !!j && (j.date === jour || j.date === hier));
  const aujourdhui = jourParis(Date.now());
  /** Mesures du même jour, pour écarter les capteurs en panne ; les jours prévus n'en ont pas. */
  const mesuresDu = (date: string) => (date === hier ? { maxi: maxiHier, mini: miniHier } : date === jour ? { maxi: maxiJour, mini: miniJour } : undefined);
  const lister = (l: JourRecords[]) => tenter('séries longues', Promise.all(l.map((j) => alleger(j, mesuresDu(j.date))))).then((x) => x ?? []);
  const [battus, prevus] = await Promise.all([lister([...new Map(jours.map((j) => [j.date, j])).values()]), lister((menaces?.jours ?? []).filter((j) => j.date > jour))]);
  return {
    jusqua: direct.jusqua,
    variation: variation?.variation,
    sansGel: gel?.sansGel,
    verglas: verglas ?? undefined,
    soleil: soleil ?? undefined,
    jour,
    hier,
    finPluie: cumul?.cumul?.au ?? hier,
    stations: [...stations.values()],
    records: battus,
    menaces: prevus,
    marees: grandesMarees(aujourdhui, 60).slice(0, 2).map(({ pic, coef }) => ({ pic, coef })),
  };
}
