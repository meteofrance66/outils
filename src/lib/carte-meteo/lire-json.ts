/**
 * Réponse JSON compressée par notre serveur : le navigateur la décompresse d'habitude, sauf si l'en-tête « Content-Encoding » s'est perdu en route.
 * On regarde donc les deux premiers octets (signature gzip) au lieu de se fier aux en-têtes. Rejette si le contenu est illisible.
 */
export async function lireJson<T>(r: Response): Promise<T> {
  const octets = new Uint8Array(await r.arrayBuffer());
  if (octets[0] !== 0x1f || octets[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(octets)) as T;
  return (await new Response(new Blob([octets]).stream().pipeThrough(new DecompressionStream('gzip'))).json()) as T;
}
