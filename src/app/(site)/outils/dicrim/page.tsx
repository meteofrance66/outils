import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import Dicrim from '@/components/dicrim/Dicrim';
import { SITE_URL } from '@/lib/config';
import { MENTION_DICRIM } from '@/lib/dicrim/dicrim';

export const metadata: Metadata = {
  title: 'Risques majeurs : l’information communale est-elle renseignée ? (DICRIM, base GASPAR)',
  description:
    'Commune par commune, ce que la base nationale GASPAR (Géorisques) enregistre du DICRIM, le document d’information communal sur les risques majeurs : année de publication, date absente ou à vérifier, ou aucune information. Carte, tableau, CSV et export JPG.',
  alternates: { canonical: '/outils/dicrim/' },
};

export default function PageDicrim() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Risques majeurs : l’information communale est-elle renseignée ?',
          url: `${SITE_URL}/outils/dicrim/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: 'Renseignement du DICRIM dans la base nationale GASPAR, commune par commune, pour les communes avec un risque recensé.',
        }}
      />
      <h1 className="text-3xl font-extrabold">Risques majeurs : l’information communale est-elle renseignée ?</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Le DICRIM, document d’information communal sur les risques majeurs, présente aux habitants les risques de leur commune et les consignes à suivre. Cette carte montre, commune par commune, ce que la base
        nationale GASPAR en enregistre : une année de publication, une date absente ou à vérifier, ou rien du tout. Elle ne dit pas si le document existe ni si une obligation est respectée.
      </p>

      <div className="mt-6">
        <Dicrim />
      </div>

      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Sources</strong> : base nationale GASPAR (gestion assistée des procédures administratives relatives aux risques), publiée par Géorisques sur data.gouv.fr. Deux fichiers de l’archive
            sont utilisés : <code>dicrim_gaspar</code> (une ligne par DICRIM enregistré) et <code>ddrm_risq_gaspar</code> (risques recensés pour chaque commune dans le dossier départemental sur les risques
            majeurs, ou DDRM). La date d’extraction est celle du nom des fichiers.
          </li>
          <li>
            <strong>Champs réellement disponibles</strong> : le fichier DICRIM ne contient que le code et le nom de la commune et une date de publication (<code>dat_publi_dicrim</code>). Il n’a ni lien vers
            le document, ni champ indiquant que le document existe. La documentation officielle des champs n’est pas publiée : leur sens a été déduit des valeurs elles-mêmes.
          </li>
          <li>
            <strong>Dates</strong> : presque toutes tombent un 1er janvier ou un 31 décembre. Seule l’année est donc exploitable ; l’interface publique de Géorisques ne diffuse d’ailleurs qu’une « année de
            publication ». Une date est valide si son année est comprise entre 1980 et l’année d’extraction.
          </li>
          <li>
            <strong>Valeurs particulières</strong> : certaines lignes ont une date vide, d’autres la valeur 1900-01-01 (avec une heure 00:09:21). Cette même valeur apparaît dans d’autres fichiers de la base :
            c’est une valeur par défaut, ni une vraie date, ni la preuve d’un document fictif. Ces communes sont classées « date absente ou à vérifier ». Quand une commune a plusieurs lignes, l’année retenue
            est la plus récente des valeurs exploitables, et toutes les valeurs brutes restent visibles dans le détail et le CSV.
          </li>
          <li>
            <strong>Périmètre étudié</strong> : les communes pour lesquelles au moins un risque des catégories choisies est recensé dans le DDRM de l’extraction. Par défaut, les risques naturels : inondation,
            mouvement de terrain, séisme, avalanche, éruption volcanique, feu de forêt et phénomènes atmosphériques. Le radon, les risques technologiques et miniers peuvent être ajoutés. « Aucun risque
            recensé » veut dire absent de l’extraction : ni absence de risque réel, ni absence d’obligation.
          </li>
          <li>
            <strong>Données indisponibles</strong> : deux départements, la Drôme et le Puy-de-Dôme, n’ont aucun risque recensé dans l’extraction utilisée. Il est impossible d’y distinguer les communes
            exposées des autres : elles sont hachurées en gris et exclues des pourcentages.
          </li>
          <li>
            <strong>Communes</strong> : référentiel du Code officiel géographique 2026 (Insee) en métropole, contours Etalab 2026. Les anciens codes de la base sont rattachés aux communes actuelles en suivant
            les fusions et changements de code de l’Insee ; les risques des anciennes communes sont réunis, et une information DICRIM enregistrée sous un ancien code est signalée. Chaque commune apparaît une
            seule fois. Les lignes d’outre-mer sont écartées, la carte couvrant la métropole.
          </li>
          <li>
            <strong>Pourcentages</strong> : ils portent toujours sur le périmètre étudié de la zone affichée, dont l’effectif est indiqué à côté. Les catégories s’excluent l’une l’autre et leur total est
            vérifié à chaque calcul.
          </li>
        </ul>
        <h2>Vérification complémentaire, hors base nationale</h2>
        <p>
          Le 12 décembre 2026, l’adresse officielle du DICRIM de Lesquin (Nord, code 59343) sur Géorisques renvoyait un document PDF, alors que la commune n’a aucune ligne dans le fichier DICRIM de la base
          GASPAR. Le contenu de ce document n’a pas été examiné. Cet exemple montre seulement qu’un document peut être accessible ailleurs sans figurer dans la base. Il ne modifie pas le classement de la
          carte, qui repose uniquement sur la base nationale.
        </p>
        <h2>Limites à connaître</h2>
        <ul>
          <li>{MENTION_DICRIM}</li>
          <li>La base est alimentée par les services de l’État ; ses mises à jour peuvent avoir du retard sur les communes.</li>
          <li>Aucune conclusion juridique ne peut être tirée de cette carte sans examen des textes applicables et de la situation de chaque commune.</li>
          <li>Le DDRM recense les risques connus du département à sa date de rédaction ; il peut ne pas refléter l’état actuel des connaissances.</li>
        </ul>
        <p className="mt-4 text-xs text-muted">
          Sources : Géorisques, base GASPAR (ministère de la Transition écologique), Licence Ouverte Etalab 2.0 ; Insee, Code officiel géographique 2026 ; contours communaux Etalab (IGN Admin Express).
          Traitement : Alertes Météo.
        </p>
      </section>
    </>
  );
}
