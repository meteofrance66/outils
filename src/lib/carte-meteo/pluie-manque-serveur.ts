import 'server-only';
import { stationsClimat } from './fiche-climat-serveur';
import { calculerManque, type ManquePluie, type PeriodePluie } from './pluie-manque';
import { relevesStation } from './releves-jour-serveur';

export async function manquePluie(id: string, periode: PeriodePluie, annee: number | null): Promise<ManquePluie | null> {
  const s = (await stationsClimat()).find((x) => x[0] === id);
  return s ? calculerManque({ id, nom: s[1], dep: s[2], alt: s[3] }, (await relevesStation(id)).rr, periode, annee) : null;
}
