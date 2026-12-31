import Link from 'next/link';
import { SITE_NAME } from '@/lib/config';
import ThemeToggle from './ThemeToggle';

/** En-tête simple des pages hors coquille (page 404) : le menu des outils est dans la coquille du site (CoquilleStudio). */
export function Header() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 text-[15px] font-extrabold">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-sm text-white">☁</span>
          {SITE_NAME}
        </Link>
        <Link href="/outils/tous/" className="ml-auto text-sm font-semibold hover:underline">Tous les outils</Link>
        <ThemeToggle />
      </div>
    </header>
  );
}

export function Footer() {
  const release = process.env.NEXT_PUBLIC_RELEASE;
  const dateBuild = process.env.NEXT_PUBLIC_BUILD_DATE;
  const dateVersion = dateBuild ? new Date(dateBuild) : null;
  const dateValide = dateVersion && Number.isFinite(dateVersion.getTime());
  const dateTexte = dateValide ? new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(dateVersion) : null;
  return (
    <footer className="mt-16 bg-anthracite text-sm text-gray-300">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <p className="max-w-3xl">
          Les résultats de ce site sont des estimations informatives. Ils ne constituent ni une expertise, ni un conseil juridique ou médical, ni une
          décision d’assureur, ni un dispositif de sécurité officiel. En cas de danger, suivez la vigilance Météo-France et les consignes des autorités.
        </p>
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/confidentialite/" className="underline">Confidentialité et cookies</Link>
          <Link href="/attestation-meteo/" className="underline">Attestation météo</Link>
          <span>© {new Date().getFullYear()} {SITE_NAME}</span>
          <span title={release ? `Version publiée : ${release} — date de construction` : undefined}>
            Version {release ? release.slice(0, 7) : 'locale'}
            {dateTexte && <> · <time dateTime={dateBuild}>{dateTexte}</time> (heure de Paris)</>}
          </span>
        </p>
      </div>
    </footer>
  );
}
