import { Header, Footer } from '@/components/SiteChrome';
import MenuLateral from '@/components/MenuLateral';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Aller au contenu</a>
      <Header />
      {/* Menu à gauche : collé au bord gauche (comme le logo et les menus du haut), 230 px jusqu'à 1700 px d'écran puis plus large jusqu'à 440 px ; le contenu prend le reste. */}
      <div className="mx-auto max-w-[1700px] px-4 py-5 xl:grid xl:max-w-none xl:grid-cols-[clamp(230px,calc(100vw_-_1470px),440px)_minmax(0,1fr)] xl:items-start xl:gap-6">
        <MenuLateral />
        <main id="contenu" className="min-w-0">{children}</main>
      </div>
      <Footer />
    </>
  );
}
