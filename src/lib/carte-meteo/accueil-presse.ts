import { typographieFr } from './affiche-textes';
import type { Sujet } from './studio-presse';

/** Accueil du Studio Presse : les trois meilleurs sujets du jour, sur trois rubriques et trois cartes différentes quand c'est possible. */
export function troisSujets(sujets: Sujet[]): Sujet[] {
  const tries = [...sujets].sort((a, b) => b.note - a.note);
  const choisis: Sujet[] = [];
  for (const s of tries) if (choisis.length < 3 && choisis.every((c) => c.rubrique !== s.rubrique && (!s.carte || c.carte !== s.carte))) choisis.push(s);
  for (const s of tries) if (choisis.length < 3 && !choisis.includes(s)) choisis.push(s);
  return choisis.sort((a, b) => b.note - a.note);
}
export const salut = (heure: number) => (heure >= 18 || heure < 4 ? 'Bonsoir' : 'Bonjour');
/** Les trois sujets en un seul texte, prêt à coller dans un message. */
export const texteAccueil = (jour: string, zone: string, sujets: Sujet[]) =>
  typographieFr([`Vos sujets météo du ${jour}, ${zone}`, ...sujets.map((s, i) => `${i + 1}. ${s.titre}\n${s.texte}`)].join('\n\n'));
