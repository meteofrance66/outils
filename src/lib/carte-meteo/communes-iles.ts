/**
 * Communes entièrement sur une île de la côte atlantique et de la Manche (codes INSEE). Leurs rafales, bien plus fortes qu'en terre
 * ferme (Belle-Île, Houat, Ouessant…), ne font plus la rafale du département sur la carte de France : elles sont données à part,
 * écrites « Loc. » (localement) à côté. La Corse n'est pas concernée ; Porquerolles ou le Frioul font partie d'une commune du continent.
 */
export const COMMUNES_ILES = new Set([
  // Finistère : Ouessant, Molène, Sein, Batz.
  '29155', '29084', '29083', '29082',
  // Côtes-d'Armor : Bréhat.
  '22016',
  // Morbihan : Groix, Belle-Île (Le Palais, Bangor, Sauzon, Locmaria), Houat, Hœdic, île aux Moines, île d'Arz.
  '56069', '56152', '56009', '56241', '56114', '56086', '56085', '56087', '56088',
  // Vendée : Yeu, Noirmoutier (Noirmoutier-en-l'Île, Barbâtre, L'Épine, La Guérinière).
  '85113', '85163', '85011', '85083', '85106',
  // Charente-Maritime : Ré, Oléron, Aix.
  '17019', '17051', '17121', '17161', '17207', '17286', '17297', '17318', '17369', '17360',
  '17093', '17140', '17485', '17323', '17337', '17385', '17411', '17486', '17004',
]);

/** Écart (km/h) à partir duquel la rafale des îles est écrite en plus de celle du département. */
export const ECART_RAFALE_ILES = 10;

/** « Loc. 115 » à ajouter à la rafale du département, ou rien si les îles n'en ont pas une nettement plus forte. Valeurs déjà arrondies. */
export const texteRafaleIles = (terre: number | null | undefined, iles: number | null | undefined): string | null =>
  iles != null && (terre == null || iles >= terre + ECART_RAFALE_ILES) ? `Loc. ${iles}` : null;
