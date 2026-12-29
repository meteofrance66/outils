import 'server-only';
import { lireNeigeSemaine, type FichierNeigeSemaine } from './neige-semaine';

const BASE = process.env.NEIGE_PROBA_URL ?? 'https://gitlab.com/alertes-meteo-group/cfsv2/-/raw/data';
/** Seconde adresse du même fichier (API GitLab), quand la première refuse de répondre au serveur du site. */
const SECOURS = 'https://gitlab.com/api/v4/projects/alertes-meteo-group%2Fcfsv2/repository/files/neige-periodes.json/raw?ref=data';

/** Probabilité de neige sur toutes les périodes de plusieurs jours (neige-periodes.json) ; null si le fichier manque ou est périmé. */
export async function neigeSemaine(): Promise<FichierNeigeSemaine | null> {
  const aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const echecs: string[] = [];
  for (const url of [`${BASE}/neige-periodes.json`, SECOURS]) {
    try {
      const res = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(20_000) });
      const f = res.ok ? lireNeigeSemaine(await res.json(), aujourdhui) : null;
      if (f) return f;
      echecs.push(res.ok ? 'contenu illisible ou périmé' : `HTTP ${res.status}`);
    } catch (e) {
      echecs.push(e instanceof Error ? e.message : 'erreur réseau');
    }
  }
  console.error(`Neige de la semaine : ${echecs.join(' ; ')}`);
  return null;
}
