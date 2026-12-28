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

/** Une fois en base64, sous la limite de 1 Mo par requête du serveur. */
const MORCEAU = 690_000;
/**
 * Morceau en texte (base64) avec son empreinte. Des octets bruts arrivaient abîmés depuis certains navigateurs (28 décembre 2026 : « Ce fichier
 * n'est pas un GIF » pour un GIF pourtant bon).
 */
export async function corpsMorceau(octets: Uint8Array<ArrayBuffer>): Promise<string> {
  let binaire = '';
  for (let i = 0; i < octets.length; i += 32_768) binaire += String.fromCharCode(...octets.subarray(i, i + 32_768));
  const empreinte = [...new Uint8Array(await crypto.subtle.digest('SHA-256', octets))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return JSON.stringify({ octets: btoa(binaire), empreinte });
}
/** Envoie le GIF par morceaux et rend son adresse complète. */
export async function envoyerGif(blob: Blob, nom: string, progres: (part: number) => void): Promise<string> {
  const octets = new Uint8Array(await blob.arrayBuffer());
  let code = '';
  for (let debut = 0; debut < blob.size; debut += MORCEAU) {
    const q = new URLSearchParams({ nom, total: String(blob.size), debut: String(debut), code });
    const r = await fetch(`/api/gif/?${q}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: await corpsMorceau(octets.slice(debut, debut + MORCEAU)) });
    const d: { code?: string; chemin?: string; erreur?: string } = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erreur ?? 'Le lien n’a pas pu être créé. Réessayez dans un instant.');
    code = d.code ?? '';
    progres(Math.min(1, (debut + MORCEAU) / blob.size));
    if (d.chemin) return new URL(d.chemin, location.origin).href;
  }
  throw new Error('Le lien n’a pas pu être créé. Réessayez dans un instant.');
}
