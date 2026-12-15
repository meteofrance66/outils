/**
 * Voix de synthèse proposées dans les outils vidéo. ElevenLabs : clé ElevenLabs du serveur d'abord, puis crédit OpenRouter.
 * Les voix Azure (denise, henri…) restent acceptées par la route mais ne sont plus proposées (abonnement Azure suspendu).
 */
export const VOIX_CHOIX = [
  ['el-liam', 'Liam (homme, jeune, dynamique)'],
  ['el-daniel', 'Daniel (homme, présentateur)'],
  ['el-brian', 'Brian (homme, grave)'],
  ['el-jessica', 'Jessica (femme, jeune, dynamique)'],
  ['el-sarah', 'Sarah (femme)'],
  ['el-matilda', 'Matilda (femme, posée)'],
] as const;
/** Service de voix Chatterbox lancé sur le PC de l'utilisateur (carte graphique) : la page l'appelle directement, sans passer par le serveur. */
export const VOIX_PC_URL = 'http://127.0.0.1:5123/voix';
export const PREFIXE_VOIX_PC = 'pc:';
