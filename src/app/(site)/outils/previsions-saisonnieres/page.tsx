import type { Metadata } from 'next';
import PrevisionsSaisonnieres from '@/components/saisonnier/PrevisionsSaisonnieres';
import CartesFrance from '@/components/saisonnier/CartesFrance';
import BarresEcarts, { type SourceMois, type ZoneEcarts } from '@/components/saisonnier/BarresEcarts';
import { chargerC3S, moisCourantParis, type SaisonnierC3S } from '@/lib/saisonnier/c3s';
import { chargerSaisonnier, type EcartZone, type Echeance, type Saisonnier } from '@/lib/saisonnier/cfsv2';
import { chargerFrance, type SaisonnierFrance } from '@/lib/saisonnier/france';
import { chargerNasa, type SaisonnierNasa } from '@/lib/saisonnier/nasa';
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

/** Graphique « 3 mois » d'après Copernicus C3S : un bouton par modèle (Météo-France, CEP, moyenne), à partir du mois en cours. */
function sourcesC3S(c3s: SaisonnierC3S | null, moisCourant: string): SourceMois[] {
  if (!c3s) return [];
  const run = new Date(`${c3s.init}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');
  return c3s.modeles
    .map((m): SourceMois => {
      const mois = m.mensuel.filter((x) => x.mois >= moisCourant);
      const colonnes = (z: 'france' | 'occitanie' | 'po') => mois.map((x) => ({ cle: `${m.id}-${x.mois}`, titre: x.mois, mois: x.mois, t: x[z].t2m, p: x[z].pluiePct }));
      const moyenne = m.id === 'moyenne';
      const version = m.id === 'ecmwf' ? 'SEAS5' : m.systeme ? `System ${m.systeme}` : '';
      return {
        id: m.id,
        nom: moyenne ? 'Moyenne Météo-France + CEP' : m.nom,
        legende: moyenne ? 'moyenne Météo-France et CEP' : `modèle ${m.nom}`,
        pied: `Copernicus C3S : ${moyenne ? 'moyenne Météo-France et CEP' : `${m.nom}${version ? ` ${version}` : ''}`}, run du ${run}, normale 1993-2016`,
        zones: { france: colonnes('france'), occitanie: colonnes('occitanie'), 'pyrenees-orientales': colonnes('po') },
      };
    })
    .filter((s) => s.zones.france.length >= 3);
}

/** Graphique « 3 mois » d'après la NASA. */
function sourceNasa(nasa: SaisonnierNasa | null): SourceMois[] {
  if (!nasa || nasa.mois.length < 3) return [];
  const colonnes = (z: 'france' | 'occitanie' | 'po') => nasa.mois.map((x) => ({ cle: `nasa-${x.mois}`, titre: x.mois, mois: x.mois, t: x[z].t2m, p: x[z].pluiePct }));
  return [{ id: 'nasa', nom: 'NASA S2S-3', legende: 'modèle NASA GEOS-S2S-3', pied: `NASA GEOS-S2S-3, ${nasa.publication}, normale 2001-2020`, zones: { france: colonnes('france'), occitanie: colonnes('occitanie'), 'pyrenees-orientales': colonnes('po') } }];
}

export default async function PagePrevisionsSaisonnieres() {
  const [donnees, traces, franceBrute, tracesFr, masque, masqueOcc, c3s, nasa] = await Promise.all([chargerSaisonnier(), tracesOccitanie(), chargerFrance(), tracesFrance().catch(() => []), masqueFrance().catch(() => null), masqueOccitanie().catch(() => null), chargerC3S(), chargerNasa()]);
  const france = franceBrute ? await etiquettesFrance(franceBrute).catch(() => franceBrute) : null;
  const franceNasa = nasa ? await etiquettesFrance(nasa.france).catch(() => nasa.france) : null;
  const zones = zonesEcarts(france, donnees);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Prévisions saisonnières : graphiques, cartes et tableau</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Plus chaud ou plus frais, plus sec ou plus humide que d’habitude en France, en Occitanie et dans les Pyrénées-Orientales : la tendance du modèle saisonnier CFSv2, semaine par semaine puis mois par mois, mise à jour chaque jour. Le modèle de la NASA, mis à jour chaque mois, est proposé pour la comparaison. C’est une tendance, pas une prévision jour par jour.
      </p>
      {zones.length ? (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Graphique des écarts : 3 mois, 4 à 8 semaines</h2>
          <BarresEcarts zones={zones} init={france?.init ?? donnees?.init ?? ''} sourcesMois={[...sourcesC3S(c3s, moisCourantParis()), ...sourceNasa(nasa)]} />
        </section>
      ) : null}
      {france ? (
        <section className="mt-10">
          <h2 className="text-xl font-bold">France métropolitaine : cartes</h2>
          <CartesFrance donnees={france} nasa={nasa && franceNasa ? { donnees: franceNasa, publication: nasa.publication } : null} traces={tracesFr} masque={masque} avecSemaines />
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
