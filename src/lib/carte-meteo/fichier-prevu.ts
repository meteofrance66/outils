import 'server-only';

const VALIDITE = 20 * 60_000;
/** Fichier préparé sur le serveur de données : relu toutes les 20 minutes, une seule lecture à la fois ; la dernière copie sert si le serveur ne répond pas. */
export function fichierPrevu<T>(adresse: string, nom: string): () => Promise<T> {
  let garde: { a: number; f: T } | null = null;
  let lecture: Promise<T> | null = null;
  return async () => {
    if (!garde || Date.now() - garde.a > VALIDITE) {
      lecture ??= fetch(adresse, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
        .then(async (r) => {
          if (!r.ok) throw new Error(`${nom} : HTTP ${r.status}`);
          return (await r.json()) as T;
        })
        .then((f) => (garde = { a: Date.now(), f }).f)
        .finally(() => {
          lecture = null;
        });
      await lecture.catch((e) => {
        if (!garde) throw e;
        console.error(nom, e);
        garde.a = Date.now() - VALIDITE + 5 * 60_000;
      });
    }
    return garde!.f;
  };
}
