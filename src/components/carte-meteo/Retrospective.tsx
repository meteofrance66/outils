'use client';

import { useEffect, useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche, champFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { lire } from './ChoixStation';
import { useTerres } from './FondStyle';
import { DEBUT_RETRO, EPISODES_CELEBRES, faitsRetro, JOURS_MAX_RETRO, sourceRetro, sousRetro, texteRetro, titreRetro, TYPES_RETRO, ZONES_RETRO, type DonneesRetro, type EpisodeCelebre, type TypeRetro, type ZoneRetro } from '@/lib/carte-meteo/retro';
import { donneesArchive } from '@/lib/carte-meteo/retro-archives';
import { dessinateurRetro, dureeRetro } from '@/lib/carte-meteo/retro-dessin';
import TableauRetro from './TableauRetro';
import { chargerRelief, type Relief } from '@/lib/carte-meteo/video-neige';

/** « 9 janv. 1960 ». */
const dateCourte = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ');

/** Relief des cartes de neige (le plus fin d'abord), chargé une fois. */
export const RELIEFS: Record<ZoneRetro, string[]> = { france: ['relief-pyrenees', 'relief-alpes', 'relief-france'], occitanie: ['relief-pyrenees', 'relief-france'], sud: ['relief-pyrenees', 'relief-alpes', 'relief-france'], mediterranee: ['relief-pyrenees', 'relief-alpes', 'relief-france'], po: ['relief-pyrenees', 'relief-france'] };
const reliefsLus = new Map<string, Promise<Relief>>();
export const lireRelief = (nom: string) => reliefsLus.get(nom) ?? reliefsLus.set(nom, chargerRelief(nom).catch((e) => (reliefsLus.delete(nom), Promise.reject(e)))).get(nom)!;

/** Épisode à ouvrir, demandé ailleurs (Studio Presse, « Anniversaires météo ») : lu à l'ouverture de la carte, ou aussitôt si elle est ouverte. */
let demande: string | null = null;
export function demanderEpisode(id: string) {
  demande = id;
  window.dispatchEvent(new CustomEvent('retro-episode', { detail: id }));
}

/** Rétrospective météo : un épisode célèbre ou des dates au choix, en France, en Occitanie ou dans les Pyrénées-Orientales (JPG, MP4, GIF). */
export default function Retrospective({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const premier = EPISODES_CELEBRES.find((e) => e.id === demande) ?? EPISODES_CELEBRES.find((e) => e.id === 'froid-1997')!;
  const [type, setType] = useState<TypeRetro>(premier.type);
  const [zone, setZone] = useState<ZoneRetro>(premier.zone);
  const [du, setDu] = useState(premier.du);
  const [au, setAu] = useState(premier.au);
  const [donnees, setDonnees] = useState<Record<string, DonneesRetro>>({});
  const [erreur, setErreur] = useState('');
  useEffect(() => {
    demande = null;
    const choisir = (ev: Event) => {
      const e = EPISODES_CELEBRES.find((x) => x.id === (ev as CustomEvent<string>).detail);
      if (!e) return;
      demande = null;
      setType(e.type);
      setDu(e.du);
      setAu(e.au);
      setZone(e.zone);
    };
    window.addEventListener('retro-episode', choisir);
    return () => window.removeEventListener('retro-episode', choisir);
  }, []);
  const aujourdhui = useMemo(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), []);
  const jours = (Date.parse(au) - Date.parse(du)) / 86_400_000 + 1;
  const valide = du >= DEBUT_RETRO && au <= aujourdhui && jours >= 1 && jours <= JOURS_MAX_RETRO;
  const cle = `${type}|${du}|${au}|${zone}`;
  const celebre = EPISODES_CELEBRES.find((e) => e.type === type && e.du === du && e.au === au && e.zone === zone) ?? null;
  // Épisode d'après une carte Météo-France « Pluies extrêmes » : tout est dans le site, sans appel au serveur.
  const archive = useMemo(() => (celebre?.archive ? donneesArchive(celebre.archive) : null), [celebre]);
  useEffect(() => {
    if (archive || !valide || donnees[cle]) return;
    let actif = true;
    setErreur('');
    lire<DonneesRetro>(`/api/retro/?type=${type}&du=${du}&au=${au}&zone=${zone}`).then(
      (d) => actif && setDonnees((x) => ({ ...x, [cle]: d })),
      (e: Error) => actif && setErreur(e.message || 'Données de l’épisode momentanément indisponibles.')
    );
    return () => {
      actif = false;
    };
  }, [archive, valide, cle, donnees, type, du, au, zone]);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const d = archive ?? (valide ? (donnees[cle] ?? null) : null);
  // Neige jour par jour : dessinée sur le relief, une fois le relief chargé (sans lui, en carrés).
  const avecRelief = d?.type === 'neige' && !!d.neigeH;
  const [reliefs, setReliefs] = useState<{ zone: ZoneRetro; r: Relief[] | null } | null>(null);
  useEffect(() => {
    if (!avecRelief || !d || reliefs?.zone === d.zone) return;
    let actif = true;
    const z = d.zone;
    Promise.all(RELIEFS[z].map(lireRelief)).then(
      (r) => actif && setReliefs({ zone: z, r }),
      () => actif && setReliefs({ zone: z, r: null })
    );
    return () => {
      actif = false;
    };
  }, [avecRelief, d, reliefs]);
  const reliefPret = !avecRelief || reliefs?.zone === d?.zone;
  const faits = useMemo(() => (d ? faitsRetro(d) : null), [d]);
  const dessiner = useMemo(
    () => (d && reliefPret && contours.length && terres.anneaux.length ? dessinateurRetro(d, { france: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE, reliefs: avecRelief ? (reliefs?.r ?? undefined) : undefined }) : null),
    [d, reliefPret, avecRelief, reliefs, contours, terres]
  );
  const titre = titreRetro(type, du, celebre?.nom ?? null, aujourdhui);

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={dureeRetro(d)}
      aJour={!!dessiner}
      titre={titre}
      sous={d && faits ? sousRetro(d, faits) : ''}
      source={d ? sourceRetro(d) : ''}
      nom={`retro ${type} ${du} ${zone}`}
      logoId={logoId}
      miniature={miniature}
      erreur={archive ? '' : !valide ? `Dates depuis le 1er janvier 1959, ${JOURS_MAX_RETRO} jours au plus.` : erreur}
      texte={d && faits ? texteRetro(d, faits, titre) : ''}
      reglages={
        <div className="flex w-full flex-col gap-2">
          {ZONES_RETRO.map(([zc, nomZone]) => (
            <section key={zc} aria-label={`Épisodes célèbres : ${nomZone}`} className="w-full rounded-lg border border-border/60 p-2">
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{nomZone}</p>
              <div className="flex flex-col gap-1.5">
                {TYPES_RETRO.map(([tc, nomType]) => {
                  const tous = EPISODES_CELEBRES.filter((e) => e.zone === zc && e.type === tc).sort((a, b) => a.du.localeCompare(b.du));
                  const liste = tous.filter((e) => !e.repere);
                  const reperes = tous.filter((e) => e.repere);
                  if (!tous.length) return null;
                  const choisir = (e: EpisodeCelebre) => {
                    setType(e.type);
                    setDu(e.du);
                    setAu(e.au);
                    setZone(e.zone);
                  };
                  return (
                    <div key={tc} role="group" aria-label={`${nomZone}, ${nomType}`} className="flex items-start gap-1.5">
                      <span className="w-24 shrink-0 pt-1.5 text-xs font-semibold text-muted">{nomType}</span>
                      <div className="flex flex-wrap gap-1.5">
                      {liste.map((e) => (
                        <button
                          key={e.id}
                          type="button"
                          className={boutonFiche(celebre?.id === e.id)}
                          aria-pressed={celebre?.id === e.id}
                          onClick={() => choisir(e)}
                        >
                          {e.nom.charAt(0).toUpperCase() + e.nom.slice(1)}
                        </button>
                      ))}
                      {reperes.length > 0 && (
                        <select
                          aria-label={`${nomZone}, ${nomType} : tous les épisodes`}
                          className={`${champFiche} max-w-full`}
                          value={celebre?.repere && celebre.zone === zc && celebre.type === tc ? celebre.id : ''}
                          onChange={(ev) => {
                            const e = reperes.find((x) => x.id === ev.target.value);
                            if (e) choisir(e);
                          }}
                        >
                          <option value="">{`Tous les épisodes (${reperes.length})…`}</option>
                          {reperes.map((e) => (
                            <option key={e.id} value={e.id}>{`${e.nom.charAt(0).toUpperCase() + e.nom.slice(1)} (${dateCourte(e.du)} au ${dateCourte(e.au)})`}</option>
                          ))}
                        </select>
                      )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          <p className="mt-1 text-xs font-bold text-muted">Ou un épisode au choix :</p>
          <div role="group" aria-label="Zone" className="flex w-full flex-wrap gap-1.5">
            {ZONES_RETRO.map(([z, nom]) => (
              <button key={z} type="button" className={boutonFiche(zone === z)} aria-pressed={zone === z} onClick={() => setZone(z)}>
                {nom}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Type" className="flex w-full flex-wrap gap-1.5">
            {TYPES_RETRO.map(([t, nom]) => (
              <button key={t} type="button" className={boutonFiche(type === t)} aria-pressed={type === t} onClick={() => setType(t)}>
                {nom}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              Du
              <input type="date" className={champFiche} min={DEBUT_RETRO} max={aujourdhui} value={du} onChange={(e) => e.target.value && setDu(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5">
              au
              <input type="date" className={champFiche} min={DEBUT_RETRO} max={aujourdhui} value={au} onChange={(e) => e.target.value && setAu(e.target.value)} />
            </label>
          </div>
        </div>
      }
    >
      {d && faits && <TableauRetro d={d} faits={faits} />}
      <p className="max-w-3xl text-sm text-muted">
        Un épisode du passé, au choix parmi les épisodes célèbres ou à vos dates (depuis 1959, {JOURS_MAX_RETRO} jours au plus). Carte : réanalyse SIM2 de Météo-France, carrés de 8 km ; pour le froid et la chaleur, écart à la normale 1991-2020 des minimales ou des maximales moyennes de la période ; pour la pluie, cumul tombé ; pour la neige, hauteur au sol jour par jour (l’animation la montre s’accumuler puis fondre), puis au plus fort de l’épisode. Valeurs écrites : relevés quotidiens des stations de Météo-France (les plus fortes, puis celles des grandes villes ; sans les sommets au-dessus de 1 000 m, sauf dans les Pyrénées-Orientales). Les quatre cases sont calculées à partir de ces relevés. Pluies des Pyrénées-Orientales (1915 à 2020) : relevés des cartes Météo-France « Pluies extrêmes » (pluiesextremes.meteo.fr), carte refaite en interpolant les couleurs entre eux, et cumul jour par jour dans l’animation. Le premier chargement d’un épisode peut prendre une vingtaine de secondes.
      </p>
    </AfficheFiche>
  );
}
