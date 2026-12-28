/** « 🔗 Lien du GIF » : le prochain GIF créé part sur le site au lieu d'être téléchargé. */
type Suite = (blob: Blob, nom: string) => void;
let attente: Suite | null = null;

/** Attend le prochain GIF (nul : il sera téléchargé, comme d'habitude). */
export const attendreGif = (suite: Suite | null) => {
  attente = suite;
};
/** Vrai si le fichier est un GIF demandé pour un lien : il ne faut pas le télécharger. */
export function gifAttendu(blob: Blob, nom: string): boolean {
  if (!attente || !/\.gif$/i.test(nom)) return false;
  const suite = attente;
  attente = null;
  suite(blob, nom);
  return true;
}

/** Sous la limite de 1 Mo par requête du serveur. */
const MORCEAU = 900_000;
/** Envoie le GIF par morceaux et rend son adresse complète. */
export async function envoyerGif(blob: Blob, nom: string, progres: (part: number) => void): Promise<string> {
  let code = '';
  for (let debut = 0; debut < blob.size; debut += MORCEAU) {
    const q = new URLSearchParams({ nom, total: String(blob.size), debut: String(debut), code });
    const r = await fetch(`/api/gif/?${q}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob.slice(debut, debut + MORCEAU) });
    const d: { code?: string; chemin?: string; erreur?: string } = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erreur ?? 'Le lien n’a pas pu être créé. Réessayez dans un instant.');
    code = d.code ?? '';
    progres(Math.min(1, (debut + MORCEAU) / blob.size));
    if (d.chemin) return new URL(d.chemin, location.origin).href;
  }
  throw new Error('Le lien n’a pas pu être créé. Réessayez dans un instant.');
}
