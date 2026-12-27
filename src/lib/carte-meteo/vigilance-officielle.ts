import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';

/**
 * Vigilance officielle de Météo-France, lue telle quelle : on ne décide jamais d'une alerte. Le littoral (« 6610 ») est publié à part et
 * ne porte que les vagues-submersion : il est rangé avec son département.
 */
export interface Creneau { de: string; a: string; niveau: number }
export interface PhenomeneVigilance {
  id: string; nom: string; niveau: number;
  /** Premier créneau du niveau le plus fort ; `reprise` : ce niveau revient plus tard. */
  de: string; a: string; reprise: boolean;
  /** Tout le bulletin à partir de maintenant, vert compris. */
  creneaux: Creneau[];
}
export interface VigilanceDep { dep: string; niveau: number; phenomenes: PhenomeneVigilance[] }
export interface Vigilance { maj: string; /** Début (maintenant) et fin de ce que couvre le bulletin. */ debut: string; fin: string; deps: VigilanceDep[] }

const PHENOMENES: Record<string, string> = { 1: 'vent violent', 2: 'pluie-inondation', 3: 'orages', 4: 'crues', 5: 'neige-verglas', 6: 'canicule', 7: 'grand froid', 8: 'avalanches', 9: 'vagues-submersion' };
export const NIVEAUX_VIGILANCE = ['', 'verte', 'jaune', 'orange', 'rouge'];
const H = 3_600_000;
const departement = (id: string) => (DEPARTEMENTS_FR[id] ? id : /^..10$/.test(id) && DEPARTEMENTS_FR[id.slice(0, 2)] ? id.slice(0, 2) : null);

/** Départements en jaune ou plus. Refusé : un bulletin de plus de 16 heures, ou sans les Pyrénées-Orientales (absent ne veut pas dire vert). */
export function lireVigilance(brut: unknown, maintenant: number): Vigilance | null {
  type Item = { begin_time: string; end_time: string; color_id: number };
  type Domaine = { domain_id: string; phenomenon_items?: { phenomenon_id: string; phenomenon_max_color_id?: number; timelaps_items?: Item[] }[] };
  type Periode = { begin_validity_time?: string; end_validity_time?: string; timelaps?: { domain_ids?: Domaine[] } };
  const p = (brut as { carte?: { product?: { update_time?: string; periods?: Periode[] } } } | null)?.carte?.product;
  const maj = Date.parse(p?.update_time ?? '');
  if (!p?.periods?.length || !(maintenant - maj < 16 * H && maj - maintenant < H)) return null;
  if (!p.periods.some((x) => x.timelaps?.domain_ids?.some((d) => d.domain_id === '66'))) return null;
  const iso = (t: number) => new Date(t).toISOString();
  const deps = new Map<string, Map<string, Creneau[]>>();
  let fin = maintenant;
  for (const per of [...p.periods].sort((a, b) => (a.begin_validity_time ?? '').localeCompare(b.begin_validity_time ?? ''))) for (const d of per.timelaps?.domain_ids ?? []) {
    const dep = departement(d.domain_id);
    if (!dep) continue;
    const m = deps.get(dep) ?? new Map<string, Creneau[]>();
    deps.set(dep, m);
    for (const ph of d.phenomenon_items ?? []) {
      if (!PHENOMENES[ph.phenomenon_id]) continue;
      const items = ph.timelaps_items?.length ? ph.timelaps_items : [{ begin_time: per.begin_validity_time ?? '', end_time: per.end_validity_time ?? '', color_id: ph.phenomenon_max_color_id ?? 1 }];
      const l = m.get(ph.phenomenon_id) ?? [];
      m.set(ph.phenomenon_id, l);
      for (const t of [...items].sort((a, b) => Date.parse(a.begin_time) - Date.parse(b.begin_time))) {
        const [de, a, niveau] = [Math.max(maintenant, Date.parse(t.begin_time)), Date.parse(t.end_time), Number(t.color_id)];
        if (!(a > de)) continue;
        fin = Math.max(fin, a);
        const avant = l[l.length - 1];
        // Créneaux voisins de même couleur réunis.
        if (avant && avant.niveau === niveau && Date.parse(avant.a) === de) avant.a = iso(a);
        else l.push({ de: iso(de), a: iso(a), niveau });
      }
    }
  }
  return {
    maj: iso(maj), debut: iso(maintenant), fin: iso(fin),
    deps: [...deps].map(([dep, m]) => {
      const phenomenes = [...m].map(([id, creneaux]): PhenomeneVigilance => {
        const niveau = Math.max(1, ...creneaux.map((c) => c.niveau));
        const forts = creneaux.filter((c) => c.niveau === niveau);
        return { id, nom: PHENOMENES[id], niveau, de: forts[0]?.de ?? '', a: forts[0]?.a ?? '', reprise: forts.length > 1, creneaux };
      }).filter((x) => x.niveau >= 2).sort((a, b) => b.niveau - a.niveau || Date.parse(a.de) - Date.parse(b.de));
      return { dep, niveau: phenomenes[0]?.niveau ?? 1, phenomenes };
    }).filter((d) => d.niveau >= 2).sort((a, b) => b.niveau - a.niveau || a.dep.localeCompare(b.dep)),
  };
}

/* ---------- Heures en clair ---------- */
export function heureLocale(t: number) {
  const x = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(t)).map((p) => [p.type, p.value]));
  const [h, min] = [Number(x.hour), Number(x.minute)];
  const num = Number(x.day) === 1 ? '1er' : `${Number(x.day)}`;
  return { h, min, semaine: x.weekday, court: `${x.weekday} ${num}`, jour: `${x.weekday} ${num} ${x.month}`, heure: !h && !min ? 'minuit' : `${h}h${min ? String(min).padStart(2, '0') : ''}` };
}
/** « Dimanche 27 décembre, de 10h à 16h ». Au bord du bulletin, « au moins » : la suite n'est pas connue. */
export function quandVigilance(x: Pick<PhenomeneVigilance, 'de' | 'a' | 'reprise'>, v: Pick<Vigilance, 'debut' | 'fin'>): string {
  const [d, f] = [Date.parse(x.de), Date.parse(x.a)];
  const [a, z, jz] = [heureLocale(d), heureLocale(f), heureLocale(f - 60_000)]; // minuit appartient à la journée qui finit
  const enCours = d <= Date.parse(v.debut);
  const fz = `${z.heure}${f >= Date.parse(v.fin) ? ' au moins' : ''}`;
  const s = a.jour === jz.jour
    ? `${a.jour}, ${enCours ? `jusqu’à ${fz}` : `de ${a.heure} à ${fz}`}`
    : enCours ? `jusqu’au ${jz.jour}, ${fz}` : `du ${a.court}, ${a.heure}, au ${jz.jour}, ${fz}`;
  return s.charAt(0).toUpperCase() + s.slice(1) + (x.reprise ? ', puis à nouveau' : '');
}

/* ---------- Affiches d'alerte du 66 ---------- */
export type DessinVigilance = 'vent' | 'pluie' | 'neige';
interface Modele { dessin: DessinVigilance; titre: string; emoji: string; conseils: Record<2 | 3 | 4, string[]> }
const MODELES: Record<string, Modele> = {
  1: { dessin: 'vent', titre: 'Vent violent', emoji: '💨', conseils: {
    2: ['Rangez ou attachez ce qui peut s’envoler', 'Prudence sur la route et en montagne', 'Attention aux chutes de branches'],
    3: ['Limitez vos déplacements', 'Rangez ou attachez ce qui peut s’envoler', 'Évitez les forêts et le bord de mer'],
    4: ['Restez chez vous', 'Ne prenez pas la route', 'Ne touchez jamais un fil électrique tombé'] } },
  2: { dessin: 'pluie', titre: 'Pluie-inondation', emoji: '🌧️', conseils: {
    2: ['Ne franchissez pas un passage à gué inondé', 'Éloignez-vous des cours d’eau', 'Renseignez-vous avant de prendre la route'],
    3: ['Reportez vos déplacements', 'Ne traversez jamais une route inondée', 'Ne descendez pas dans les sous-sols'],
    4: ['Restez chez vous, à l’étage si l’eau monte', 'Ne prenez pas la route', 'Ne descendez pas dans les sous-sols'] } },
  5: { dessin: 'neige', titre: 'Neige-verglas', emoji: '❄️', conseils: {
    2: ['Vérifiez l’état des routes avant de partir', 'Prévoyez vos équipements d’hiver', 'Attention aux trottoirs glissants'],
    3: ['Reportez vos déplacements', 'Équipements d’hiver indispensables', 'Prévoyez eau, couverture et téléphone chargé'],
    4: ['Restez chez vous', 'Ne prenez pas la route', 'Prenez des nouvelles des personnes seules'] } },
};
export interface AfficheVigilance {
  id: string; dessin: DessinVigilance; niveau: 2 | 3 | 4; titre: string; quand: string; conseils: string[];
  /** Les autres dangers en cours, pour ne jamais en cacher un. */
  aussi: string;
  bulletin: string; creneaux: Creneau[]; debut: string; fin: string;
  texte: string; court: string;
}
const ensemble = (m: string[]) => (m.length > 1 ? `${m.slice(0, -1).join(', ')} et ${m[m.length - 1]}` : m[0]);
export interface Vigilance66 { niveau: number; bulletin: string; affiches: AfficheVigilance[]; /** Phénomènes en jaune ou plus sans affiche dédiée. */ autres: { nom: string; niveau: number; quand: string }[] }

/** Tout ce qu'il faut pour les affiches du 66 ; aucune affiche quand aucun des trois phénomènes n'est en jaune ou plus. */
export function vigilance66(v: Vigilance): Vigilance66 {
  const d = v.deps.find((x) => x.dep === '66');
  const m = heureLocale(Date.parse(v.maj));
  const bulletin = typographieFr(`Bulletin du ${m.jour}, ${m.heure}`);
  const l = d?.phenomenes ?? [];
  const affiches = l.flatMap((x): AfficheVigilance[] => {
    const mo = MODELES[x.id];
    if (!mo) return [];
    const niveau = x.niveau as 2 | 3 | 4;
    const quand = typographieFr(quandVigilance(x, v));
    // Rangés par couleur : « pluie-inondation (orange), avalanches et crues (jaune) ».
    const aussi = [4, 3, 2].flatMap((n) => { const m2 = l.filter((y) => y !== x && y.niveau === n).map((y) => y.nom); return m2.length ? [`${ensemble(m2)} (${NIVEAUX_VIGILANCE[n]})`] : []; }).join(', ');
    const tete = `${mo.emoji} Vigilance ${NIVEAUX_VIGILANCE[niveau]} ${x.nom} dans les Pyrénées-Orientales`;
    return [{
      id: x.id, dessin: mo.dessin, niveau, titre: mo.titre, quand, conseils: mo.conseils[niveau].map(typographieFr), aussi, bulletin, creneaux: x.creneaux, debut: v.debut, fin: v.fin,
      texte: typographieFr([tete, '', `⏰ ${quand}`, '', ...mo.conseils[niveau].map((c) => `👉 ${c}`), ...(aussi ? ['', `Aussi en vigilance : ${aussi}.`] : []), '', 'Suivez l’évolution sur vigilance.meteofrance.fr et les consignes de la préfecture.', 'En cas d’urgence : 112.', '', `Source : Météo-France. ${bulletin}.`, '', '#MétéoPaysCatalan #PyrénéesOrientales'].join('\n')),
      court: typographieFr([tete, quand, `${mo.conseils[niveau][0]}.`, 'À suivre sur vigilance.meteofrance.fr'].join('\n')),
    }];
  });
  return { niveau: d?.niveau ?? 1, bulletin, affiches, autres: l.filter((x) => !MODELES[x.id]).map((x) => ({ nom: x.nom, niveau: x.niveau, quand: typographieFr(quandVigilance(x, v)) })) };
}
