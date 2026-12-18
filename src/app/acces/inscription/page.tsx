import Link from 'next/link';
import { MOT_DE_PASSE_MIN } from '@/lib/comptes';
import { carteAcces } from '../styles';
import Formulaire from './Formulaire';

export const dynamic = 'force-dynamic';

export default function PageInscription() {
  return (
    <div className={carteAcces}>
      <h1 className="text-center text-2xl font-extrabold tracking-wide">Créer un compte</h1>
      <Formulaire minimum={MOT_DE_PASSE_MIN} />
      <p className="mt-7 border-t border-white/15 pt-5 text-center text-sm text-white/80">
        <Link href="/acces/" className="underline">
          ← J&apos;ai déjà un compte
        </Link>
      </p>
    </div>
  );
}
