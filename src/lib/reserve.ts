/**
 * Réserve en mémoire avec un plafond : au-delà de `max`, ce qui n'a pas servi depuis le plus longtemps est oublié (et relu à la demande).
 * À prendre à la place d'une simple Map dès que les clés dépendent de la demande (date, modèle, zone) : sans plafond, la mémoire du
 * serveur monte à chaque carte ouverte et ne redescend jamais (mesuré le 27 décembre 2026 : 313 Mo → 609 Mo en une visite de tout le site).
 */
export class Reserve<K, V> extends Map<K, V> {
  constructor(private readonly max: number) {
    super();
  }

  override get(cle: K): V | undefined {
    const valeur = super.get(cle);
    if (valeur !== undefined) {
      // Remis en dernier : c'est le plus récemment utilisé.
      super.delete(cle);
      super.set(cle, valeur);
    }
    return valeur;
  }

  override set(cle: K, valeur: V): this {
    super.delete(cle);
    super.set(cle, valeur);
    while (this.size > this.max) super.delete(this.keys().next().value as K);
    return this;
  }
}
