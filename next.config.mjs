import { withSentryConfig } from '@sentry/nextjs/config';

/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  // Site privé : aucune indexation, aucune copie en cache chez les moteurs.
  { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive, nosnippet' },
];
// Next.js a besoin de scripts/styles inline ; à durcir avec des nonces si besoin.
const csp = (frameAncestors) =>
  [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://sibforms.com",
    "style-src 'self' 'unsafe-inline' https://sibforms.com",
    "font-src 'self' data: https://assets.brevo.com",
    "img-src 'self' data: https://sibforms.com https://assets.brevo.com https://data.geopf.fr https://gibs.earthdata.nasa.gov https://tile.openstreetmap.org https://tile.opentopomap.org https://server.arcgisonline.com https://data.alertes-meteo.com",
    "connect-src 'self' http://127.0.0.1:5123 https://*.sibforms.com https://sibforms.com https://data.geopf.fr https://gibs.earthdata.nasa.gov https://tile.openstreetmap.org https://tile.opentopomap.org https://server.arcgisonline.com https://alertes-meteo.com https://data.alertes-meteo.com https://*.ingest.sentry.io https://*.ingest.de.sentry.io https://*.ingest.us.sentry.io",
    // Lecteurs audio et vidéo : fichiers du site et sons générés dans le navigateur (voix de synthèse, aperçu), adresses blob:.
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://*.sibforms.com",
    `frame-ancestors ${frameAncestors}`,
  ].join('; ');

const nextConfig = {
  // Figé dans le build : ne pas afficher l'heure de consultation comme date de version.
  env: {
    NEXT_PUBLIC_BUILD_DATE: process.env.NEXT_PUBLIC_BUILD_DATE || new Date().toISOString(),
  },
  output: 'standalone',
  trailingSlash: true,
  poweredByHeader: false,
  reactStrictMode: true,
  async rewrites() {
    // Page statique privée (protégée par le middleware) : /prompts-meteo/ sert public/prompts-meteo/index.html.
    return [{ source: '/prompts-meteo/', destination: '/prompts-meteo/index.html' }];
  },
  async redirects() {
    return [
      { source: '/outils/carte-meteo/video-weekend', destination: '/outils/carte-meteo/video/', permanent: true },
      // Le Studio Presse est en entier sur la page des outils depuis le 31/12/2026 ; « ?carte=… » est gardé.
      { source: '/outils/studio-presse', destination: '/outils/', permanent: false },
    ];
  },
  async headers() {
    // EMBED_ALLOWED_ORIGINS : liste d'origines autorisées à intégrer /embed (défaut : toutes).
    const embedAncestors = process.env.EMBED_ALLOWED_ORIGINS?.trim() || '*';
    return [
      {
        source: '/((?!embed).*)',
        headers: [
          ...securityHeaders,
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: csp("'none'") },
        ],
      },
      {
        // Fonds de carte, pictos, flèches de vent et logos de la carte météo : rarement modifiés, inutile de les revalider à chaque visite.
        source: '/:dossier(geo|pictos|pictos-meteocons|pictos-alertes|pictos-alertes-pro|vent|logos|climat)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' }],
      },
      {
        source: '/embed/:path*',
        headers: [...securityHeaders, { key: 'Content-Security-Policy', value: csp(embedAncestors) }],
      },
    ];
  },
};
// Sentry : envoi des erreurs seulement (pas de téléversement de sources, pas de télémétrie du plugin).
export default withSentryConfig(nextConfig, {
  silent: true,
  telemetry: false,
  sourcemaps: { disable: true },
  disableLogger: true,
  automaticVercelMonitors: false,
});
