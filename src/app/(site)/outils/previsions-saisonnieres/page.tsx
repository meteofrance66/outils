import type { Metadata } from 'next';
import PrevisionsSaisonnieres from '@/components/saisonnier/PrevisionsSaisonnieres';
import NeufMoisFrance from '@/components/saisonnier/NeufMoisFrance';
import BarresEcarts, { type ZoneEcarts } from '@/components/saisonnier/BarresEcarts';
import { chargerSaisonnier, type EcartZone, type Echeance, type Saisonnier } from '@/lib/saisonnier/cfsv2';
import { chargerFrance, type SaisonnierFrance } from '@/lib/saisonnier/france';
import { etiquettesFrance, masqueFrance, tracesFrance } from '@/lib/saisonnier/geo-france';
import { masqueOccitanie, tracesOccitanie } from '@/lib/saisonnier/geo-occitanie';

// Le fichier CFSv2 est reconstruit une fois par jour : la page se régénère toutes les heures.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Prévisions saisonnières France et Occitanie : graphiques, cartes et tableau à 8 semaines et 9 mois',
  description:
    'Graphiques en barres (3 mois, 4 à 8 semaines), cartes de France à courbes et cartes de l’Occitanie : écarts de température et de pluie à la normale, semaine par semaine sur 8 semaines et mois par mois sur 9 mois, d’après le modèle saisonnier CFSv2. Export en JPG.',
  alternates: { canonical: '/outils/previsions-saisonnieres/' },
};

/** Colonnes du graphique en barres : France (fichier France) puis Occitanie et Pyrénées-Orientales (fichier Occitanie). */
function zonesEcarts(france: SaisonnierFrance | null, occitanie: Saisonnier | null): ZoneEcarts[] {
  const zones: ZoneEcarts[] = [];
  if (france)
    zones.push({
      id: 'france',
      nom: 'France',
      semaines: france.hebdo.map((e) => ({ cle: e.cle, titre: e.titre, sousTitre: e.sousTitre, debut: e.debut, fin: e.fin, t: e.t2m, p: e.pluiePct })),
      mois: france.mensuel.map((e) => ({ cle: e.cle, titre: e.titre, mois: e.cle, t: e.t2m, p: e.pluiePct })),
    });
  if (occitanie) {
    const zone = (id: string, nom: string, z: (e: Echeance) => EcartZone): ZoneEcarts => ({
      id,
      nom,
      semaines: occitanie.hebdo.map((e) => ({ cle: e.cle, titre: e.titre, sousTitre: e.sousTitre, debut: e.debut, fin: e.fin, t: z(e).t2m.anomalie, p: z(e).pluie.anomalie_pct })),
      mois: occitanie.mensuel.map((e) => ({ cle: e.cle, titre: e.titre, mois: e.cle, t: z(e).t2m.anomalie, p: z(e).pluie.anomalie_pct })),
    });
    zones.push(zone('occitanie', 'Occitanie', (e) => e.occitanie), zone('pyrenees-orientales', 'Pyrénées-Orientales', (e) => e.po));
  }
  return zones;
}

export default async function PagePrevisionsSaisonnieres() {
  const [donnees, traces, franceBrute, tracesFr, masque, masqueOcc] = await Promise.all([chargerSaisonnier(), tracesOccitanie(), chargerFrance(), tracesFrance().catch(() => []), masqueFrance().catch(() => null), masqueOccitanie().catch(() => null)]);
  const france = franceBrute ? await etiquettesFrance(franceBrute).catch(() => franceBrute) : null;
  const zones = zonesEcarts(france, donnees);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Prévisions saisonnières : graphiques, cartes et tableau</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Plus chaud ou plus frais, plus sec ou plus humide que d’habitude en France, en Occitanie et dans les Pyrénées-Orientales : la tendance du modèle saisonnier CFSv2, semaine par semaine puis mois par mois. Mis à jour chaque jour. C’est une tendance, pas une prévision jour par jour.
      </p>
      {zones.length ? (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Graphique des écarts : 3 mois, 4 à 8 semaines</h2>
          <BarresEcarts zones={zones} init={france?.init ?? donnees?.init ?? ''} />
        </section>
      ) : null}
      {france ? (
        <section className="mt-10">
          <h2 className="text-xl font-bold">France métropolitaine : cartes</h2>
          <NeufMoisFrance donnees={france} traces={tracesFr} masque={masque} avecSemaines />
        </section>
      ) : null}
      {donnees ? <h2 className="mt-10 text-xl font-bold">Occitanie et Pyrénées-Orientales : cartes et tableau</h2> : null}
      {donnees ? (
        <PrevisionsSaisonnieres donnees={donnees} traces={traces} masque={masqueOcc} />
      ) : (
        <p className="mt-6">Les prévisions saisonnières ne sont pas disponibles pour le moment. Réessayez plus tard.</p>
      )}
    </>
  );
}
