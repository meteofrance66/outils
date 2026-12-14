import { Header, Footer } from '@/components/SiteChrome';
import MenuLateral from '@/components/MenuLateral';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Aller au contenu</a>
      <Header />
      {/* Menu à gauche : il prend toute la place libre à gauche du contenu (largeur inchangée, 1414 px au plus), sans dépasser 440 px (collé au contenu sur les très grands écrans). */}
      <div className="mx-auto max-w-[1700px] px-4 py-5 xl:grid xl:max-w-none xl:grid-cols-[minmax(230px,1fr)_minmax(0,1414px)] xl:items-start xl:gap-6">
        <MenuLateral />
        <main id="contenu" className="min-w-0">{children}</main>
      </div>
      <Footer />
    </>
  );
}
