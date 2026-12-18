import { redirect } from 'next/navigation';

/** Ancienne page « Demander l'accès » : remplacée par la création de compte. */
export default function PageDemande() {
  redirect('/acces/inscription/');
}
