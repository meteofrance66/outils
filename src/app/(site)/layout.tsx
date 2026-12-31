import { Footer } from '@/components/SiteChrome';
import CoquilleStudio from '@/components/studio/CoquilleStudio';
import { SITE_NAME } from '@/lib/config';
import type { Entree } from '@/lib/studio/catalogue';
import { toolRegistry } from '@/lib/tools/registry';

/** Les calculateurs du registre, pour la recherche (Ctrl K). Lus côté serveur : leurs moteurs ne partent pas dans le navigateur. */
const CALCULATEURS: Entree[] = toolRegistry.map((t) => ({
  href: `${t.path}/`,
  libelle: `${t.icon} ${t.name}`,
  famille: 'calculateurs',
  rubrique: 'Calculateur',
  mots: [t.shortDescription, ...t.keywords].join(' '),
  menu: false,
}));

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <CoquilleStudio nomSite={SITE_NAME} calculateurs={CALCULATEURS} pied={<Footer />}>
      {children}
    </CoquilleStudio>
  );
}
