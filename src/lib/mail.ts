import 'server-only';

/**
 * Mails du site via Resend (RESEND_API_KEY). Sans domaine vérifié (ACCES_ALERTE_DE), Resend n'écrit qu'au titulaire du compte :
 * les mails aux personnes inscrites ne partent donc que si ACCES_ALERTE_DE est défini.
 */
export const alertesParMail = () => !!(process.env.RESEND_API_KEY && process.env.ACCES_ALERTE_EMAIL);

async function envoyer(a: string, sujet: string, texte: string): Promise<boolean> {
  const cle = process.env.RESEND_API_KEY;
  if (!cle) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.ACCES_ALERTE_DE || 'Météo Outils <onboarding@resend.dev>', to: [a], subject: sujet, text: texte }),
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) console.error('Mail (Resend)', r.status, (await r.text().catch(() => '')).slice(0, 200));
    return r.ok;
  } catch (e) {
    console.error('Mail (Resend) : échec réseau', e);
    return false;
  }
}

/** Prévient l'administrateur : mail, et notification ntfy (sujet public : `bref`, sans lien ni adresse). Un échec ne bloque jamais la page. */
export async function prevenirAdmin(sujet: string, texte: string, bref = sujet): Promise<void> {
  const a = process.env.ACCES_ALERTE_EMAIL;
  const ntfy = process.env.ACCES_ALERTE_URL;
  if (!alertesParMail() && !ntfy) console.warn('Alerte : aucune alerte configurée (RESEND_API_KEY, ACCES_ALERTE_EMAIL ou ACCES_ALERTE_URL absents du .env)');
  await Promise.allSettled([
    a ? envoyer(a, sujet, texte) : null,
    ntfy ? fetch(ntfy, { method: 'POST', headers: { Title: 'Site outils', Tags: 'key' }, body: bref, signal: AbortSignal.timeout(4000) }) : null,
  ]);
}

/** Écrit à une personne inscrite ; false si le mail n'est pas parti. */
export const ecrireA = async (email: string, sujet: string, texte: string) => (process.env.ACCES_ALERTE_DE ? envoyer(email, sujet, texte) : false);
