'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ajusterVue, unirBoites, versEcran, versMonde, type Zone } from '@/lib/carte-meteo/projection-france';
import { placerSansChevauchement, type Rect } from '@/lib/carte-meteo/placement';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { THEMES_CLIMAT, palierDe, texteInfo, type ThemeClimat } from '@/lib/carte-meteo/cartes-info';
import { CLIMAT_REGIONS, type Horizon } from '@/lib/carte-meteo/climat-tracc';
import { REGION_PAR_DEPARTEMENT } from '@/lib/carte-meteo/regions-fr';
import { statsDe } from '@/lib/carte-meteo/texte-ia';
import { useFormatExport } from './FormatExport';
import CarteRendu, { HAUTEUR_CARTE, LARGEUR_CARTE } from './CarteRendu';
import { BOITE_FRANCE, FICHIERS_CONTOURS, normaliser, useContours, useFleuves } from './CarteMeteo';
import { useTexteIA } from './TexteIA';
import TexteSurCarte from './TexteSurCarte';

interface Props {
  horizon: Horizon;
  /** Régions à montrer, avec le centre de leur cartouche. */
  regions: { nom: string; lat: number; lon: number }[];
  /** Nom de la zone (« France métropolitaine », « Occitanie »…). */
  nomZone: string;
  logoId: string;
  nomFichier: string;
}

const NOP = () => {};
const AUCUN = new Set<string>();
const theme = (id: string): ThemeClimat => THEMES_CLIMAT.find((t) => t.id === id)!;
/** Les quatre indicateurs du cartouche, dans l'ordre de lecture ; le premier donne la teinte de la région. */
const INDICATEURS = [
  { theme: theme('rechauffement'), icone: '🌡️', libelle: 'Réchauffement annuel*', suffixe: '' },
  { theme: theme('jours35'), icone: '🔥', libelle: 'Jours par an à 35°C ou plus', suffixe: ' j' },
  { theme: theme('nuits'), icone: '🌙', libelle: 'Nuits par an à plus de 20°C', suffixe: '' },
  { theme: theme('pluie-ete'), icone: '🌧️', libelle: 'Évolution de la pluie d’été*', suffixe: ' %' },
];
const MARGE = 20;
const LARGEUR_ENCADRE = 256;
/** Nuits chaudes données par un multiplicateur (Occitanie) : « ×5 ». */
const foisDe = (region: string, t: ThemeClimat, horizon: Horizon) => (t.regional === 'nuitsChaudes' ? CLIMAT_REGIONS[region]?.nuitsFois?.[horizon] ?? null : null);
const valeurDe = (region: string, t: ThemeClimat, horizon: Horizon) => CLIMAT_REGIONS[region]?.[t.regional!]?.[horizon] ?? null;

/**
 * « La France en 2050 » (ou 2100) : sur une seule image, chaque région teintée selon son réchauffement, avec un cartouche de
 * quatre chiffres (réchauffement, jours à 35°C, nuits chaudes, pluie de l'été). Fiches régionales Météo-France (climat-tracc.ts).
 */
export default function CarteClimatSynthese({ horizon, regions, nomZone, logoId, nomFichier }: Props) {
  const fleuves = useFleuves(false);
  const carteRef = useRef<HTMLDivElement>(null);
  const emplacementTexte = useRef<HTMLDivElement>(null);
  const colonneRef = useRef<HTMLDivElement>(null);
  const [facteur, setFacteur] = useState(1);
  const [enExport, setEnExport] = useState(false);
  const [erreurExport, setErreurExport] = useState<string | null>(null);
  const formatExport = useFormatExport('origine');
  const seule = regions.length === 1;
  const largeur = LARGEUR_CARTE;

  useEffect(() => {
    const colonne = colonneRef.current;
    if (!colonne) return;
    const observateur = new ResizeObserver(() => setFacteur(Math.min(1, colonne.clientWidth / largeur)));
    observateur.observe(colonne);
    return () => observateur.disconnect();
  }, [largeur]);

  const contoursDep = useContours(FICHIERS_CONTOURS.departements);
  const cleRegions = regions.map((r) => r.nom).join('|');
  const departements = useMemo(() => {
    const noms = new Set(cleRegions.split('|'));
    return contoursDep.filter((c) => noms.has(REGION_PAR_DEPARTEMENT[c.code]));
  }, [contoursDep, cleRegions]);
  const selection = useMemo(() => new Set(departements.map((c) => c.code)), [departements]);
  const remplissages = useMemo(() => {
    const t = INDICATEURS[0].theme;
    return Object.fromEntries(
      departements.flatMap((c) => {
        const v = valeurDe(REGION_PAR_DEPARTEMENT[c.code], t, horizon);
        return v == null ? [] : [[c.code, palierDe(t.paliers, v).fond]];
      })
    );
  }, [departements, horizon]);
  const vue = useMemo(() => {
    const cadre: Zone = { gauche: MARGE + LARGEUR_ENCADRE + 12, haut: 84, droite: largeur - MARGE, bas: HAUTEUR_CARTE - 30 };
    return ajusterVue(unirBoites(departements.map((c) => c.boite)) ?? BOITE_FRANCE, cadre, seule ? 0.05 : 0.01);
  }, [departements, largeur, seule]);

  const logo = LOGOS_PRESETS.find((l) => l.id === logoId);
  const logoUrl = logo?.fichier || null;
  const hauteurLogo = logoUrl ? 83 : 0;

  // Légende à gauche, sous le logo : sens des pictogrammes, puis teintes présentes sur la carte.
  const manquante = regions.some((r) => INDICATEURS.some((i) => valeurDe(r.nom, i.theme, horizon) == null && foisDe(r.nom, i.theme, horizon) == null));
  const fois = regions.map((r) => foisDe(r.nom, INDICATEURS[2].theme, horizon)).find((f) => f != null) ?? null;
  const paliers = INDICATEURS[0].theme.paliers.filter((p) => Object.values(remplissages).includes(p.fond));
  const yLecture = logoUrl ? 21 + hauteurLogo + 16 : 96;
  const hLecture = 40 + INDICATEURS.length * 24 + 20 + (fois ? 20 : 0) + (manquante ? 20 : 0);
  const yTeintes = yLecture + hLecture + 14;

  const taille = seule ? 34 : 15;
  const cartouches = useMemo(() => {
    if (contoursDep.length === 0) return [];
    const demiL = 4.5 * taille;
    const demiH = 2.05 * taille;
    const elements = regions.map((r) => {
      const centre = versEcran(versMonde(r.lat, r.lon), vue);
      // Corse : cartouche posé en mer, à l'ouest, pour laisser voir l'île.
      const x = r.nom === 'Corse' && regions.length > 1 ? centre.x - 100 : centre.x;
      const y = centre.y;
      return { code: r.nom, x, y, gauche: demiL, droite: demiL, haut: demiH, bas: demiH, priorite: 0 };
    });
    const obstacles: Rect[] = [
      { x: MARGE, y: 0, w: LARGEUR_ENCADRE, h: HAUTEUR_CARTE },
      { x: largeur / 2 - 330, y: 6, w: 660, h: 70 },
      { x: largeur / 2 - 150, y: HAUTEUR_CARTE - 30, w: 300, h: 30 },
    ];
    const positions = placerSansChevauchement(elements, obstacles, { largeur, hauteur: HAUTEUR_CARTE }, 40);
    return elements.filter((e) => positions.has(e.code)).map((e) => ({ nom: e.code, ...positions.get(e.code)! }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleRegions, vue, contoursDep.length, largeur, taille]);

  const titre = seule ? `${nomZone.toUpperCase()} EN ${horizon}` : `LA FRANCE EN ${horizon}`;
  const sousTitre = `SI LA FRANCE SE RÉCHAUFFE DE ${horizon === 2050 ? '2,7' : '4'}°C DEPUIS L’ÈRE PRÉINDUSTRIELLE (TRACC)`;
  const contexte = 'Projection climatique : fiches régionales Météo-France (trajectoire TRACC), référence 1976-2005';
  const texteIA = useTexteIA(
    () => ({
      type: `Synthèse du climat futur — ${contexte}`,
      titre,
      periode: `Horizon ${horizon}`,
      zone: nomZone,
      source: contexte,
      rubriques: INDICATEURS.map(({ theme: t, libelle }) => {
        const liste = regions
          .flatMap((r) => {
            const valeur = valeurDe(r.nom, t, horizon);
            return valeur == null ? [] : [{ lieu: r.nom, valeur }];
          })
          .sort((a, b) => (t.ordre === 'desc' ? b.valeur - a.valeur : a.valeur - b.valeur));
        return {
          nom: libelle.replace('*', ''),
          unite: t.unite === '°' ? '°C' : t.unite === 'j' ? 'jours' : t.unite,
          sens: (t.ordre === 'desc' ? 'plus hautes' : 'plus basses') as 'plus hautes' | 'plus basses',
          classement: liste.slice(0, 5),
          stats: liste.length > 0 ? statsDe(liste.map((l) => l.valeur)) : undefined,
        };
      }).filter((r) => r.classement.length > 0),
    }),
    { x: 0, largeur: 0 },
    true
  );

  async function exporter() {
    if (!carteRef.current) return;
    setErreurExport(null);
    setEnExport(true);
    try {
      await formatExport.exporter(carteRef.current, normaliser(nomFichier).replace(/ /g, '-'), largeur, HAUTEUR_CARTE);
    } catch (e) {
      console.error('Export de la synthèse climat', e);
      setErreurExport("L'export a échoué (fond de carte injoignable ?). Réessayez dans un instant.");
    } finally {
      setEnExport(false);
    }
  }

  return (
    <div className="min-w-0" ref={colonneRef}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-bold">Réchauffement, fortes chaleurs, nuits chaudes, pluie de l’été</p>
        <div className="flex gap-2">
          {texteIA.bouton}
          <TexteSurCarte cible={carteRef} donnees={texteIA.construire} enLigne emplacement={emplacementTexte} />
          <button type="button" onClick={exporter} disabled={enExport || contoursDep.length === 0} className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-60">
            {enExport ? 'Export…' : 'Exporter en JPG'}
          </button>
        </div>
      </div>
      {formatExport.selecteur}
      <div ref={emplacementTexte} />
      {erreurExport && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {erreurExport}
        </p>
      )}
      {formatExport.apercu(
        <CarteRendu
          carteRef={carteRef}
          facteur={facteur}
          largeur={largeur}
          fleuves={fleuves}
          afficherRelief
          reliefVisible={0.12}
          vue={vue}
          departements={departements}
          regions={null}
          selection={selection}
          remplissages={remplissages}
          marqueurs={[]}
          echelleMarqueurs={1}
          afficherNoms={false}
          titre={titre}
          sousTitre={sousTitre}
          logoUrl={logoUrl}
          logoFondBlanc={logo?.fondBlanc !== false}
          hauteurLogo={hauteurLogo || undefined}
          pied="www.alertes-meteo.com"
          moyennes={[]}
          paletteOuvertePour={null}
          pictosSelectionnes={AUCUN}
          onBasculerPalette={NOP}
          onModifier={NOP}
        >
          {cartouches.map(({ nom, x, y }) => (
            <div key={nom} className="cclimat" style={{ left: x, top: y, fontSize: taille }}>
              <div className="cclimat-nom" style={nom.length > 20 ? { fontSize: '0.62em', lineHeight: 1.4 } : undefined}>{nom}</div>
              <div className="cclimat-valeurs">
                {INDICATEURS.map(({ theme: t, icone, suffixe }) => {
                  const v = valeurDe(nom, t, horizon);
                  const f = foisDe(nom, t, horizon);
                  return (
                    <span key={t.id}>
                      <i>{icone}</i>
                      {v == null ? (f ? `×${f}` : '–') : `${texteInfo(t, v)}${suffixe}`}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="cinfo-encadre" style={{ left: MARGE, top: yLecture, width: LARGEUR_ENCADRE, height: hLecture }}>
            <div className="cinfo-encadre-titre">En {horizon}, par région</div>
            <ul>
              {INDICATEURS.map(({ theme: t, icone, libelle }) => (
                <li key={t.id} style={{ height: 24 }}>
                  <span style={{ width: 22, textAlign: 'center' }}>{icone}</span>
                  {libelle}
                </li>
              ))}
              <li style={{ color: '#cbd5e1', fontSize: 12 }}>* par rapport à 1976-2005</li>
              {fois && <li style={{ color: '#cbd5e1', fontSize: 12 }}>×{fois} : {fois} fois plus qu’en 1976-2005</li>}
              {manquante && <li style={{ color: '#cbd5e1', fontSize: 12 }}>– : non publié par Météo-France</li>}
            </ul>
          </div>
          <div className="cinfo-encadre" style={{ left: MARGE, top: yTeintes, width: LARGEUR_ENCADRE }}>
            <div className="cinfo-encadre-titre">Réchauffement annuel</div>
            <ul>
              {paliers.map((p) => (
                <li key={p.libelle}>
                  <i style={{ background: p.fond }} />
                  {p.libelle}
                </li>
              ))}
            </ul>
          </div>
          <div className="cinfo-mention">Source : Météo-France, fiches « Quel climat futur ? »</div>
        </CarteRendu>
      )}
      {texteIA.panneau}
    </div>
  );
}
