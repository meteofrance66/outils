import type { Metadata } from 'next';
import TableauDeBord from '@/components/studio/TableauDeBord';

export const metadata: Metadata = {
  title: 'Tableau de bord : vos sujets météo du jour',
  description: 'Les sujets météo du jour, les chiffres, ce qui arrive et ce jour dans l’histoire, pour la France, une région ou un département, avec tous les outils du Studio.',
  alternates: { canonical: '/outils/' },
};

/** Tableau de bord du Studio. L'ancienne liste de tous les outils est à /outils/tous/. */
export default function Page() {
  return <TableauDeBord />;
}
