/**
 * Styles communs des outils : boutons, pastilles, champs et blocs. Le rouge est la variable du thème (`brand`), plus lumineux en mode sombre.
 * Pour les affiches exportées, garder les couleurs écrites en dur : elles ne doivent pas changer avec le thème de la page.
 */
const base = 'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60';

export const bouton = {
  /** Action principale : créer, exporter. */
  principal: `${base} bg-brand px-3 py-1.5 text-sm text-white hover:opacity-90`,
  /** Action secondaire : copier, fermer, ouvrir ailleurs. */
  secondaire: `${base} border border-border bg-bg px-3 py-1.5 text-sm hover:border-brand`,
  /** Lien d'action dans un texte ou un en-tête de bloc. */
  lien: 'text-sm font-semibold text-brand hover:underline',
  /** Bouton carré d'une barre d'outils (icône seule, avec aria-label). */
  icone: `${base} h-9 w-9 border border-border bg-surface hover:border-brand`,
} as const;

/** Pastille de choix (thème, format, jour…), active ou non. */
export const pastille = (actif: boolean) =>
  `rounded-full border px-3 py-1 text-[13px] font-semibold transition-colors ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-bg hover:border-brand'}`;

/** Champ de saisie ou liste déroulante. */
export const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm focus:border-brand focus:outline-none';

/** Bloc de page (section avec titre). */
export const bloc = 'rounded-2xl border border-border bg-surface p-4 sm:p-5';
