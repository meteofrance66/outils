'use client';

import { useEffect, useRef, useState } from 'react';
import { decoderAudio } from '@/lib/carte-meteo/studio-medias';
import { fichiersGardes, garderFichier, oublierFichier } from '@/lib/carte-meteo/studio-medias-stockage';
import type { MusiqueChoisie } from '@/lib/carte-meteo/video-musique';

/** Préfixe « son: » : le studio vidéo, qui partage ce stockage, ignore les rôles de son qu'il ne connaît pas. */
const CLE = 'son:actu-musique';
const CLE_VOLUME = 'actu-musique-volume';
const selectBarre = 'rounded-lg border border-border bg-surface p-1.5 text-sm';

/** Morceaux fournis avec le site (instrumentaux et sons de la nature, 40 secondes à une minute), proposés en un clic. */
export const MUSIQUES_FOURNIES = [
  { nom: 'Traîneau sur les toits', fichier: '/musiques/noel/01-traineau-sur-les-toits.mp3' },
  { nom: 'Valse des flocons', fichier: '/musiques/noel/02-valse-des-flocons.mp3' },
  { nom: 'Noël en Cerdagne', fichier: '/musiques/noel/03-noel-en-cerdagne.mp3' },
  { nom: 'Les lumières du marché', fichier: '/musiques/noel/04-les-lumieres-du-marche.mp3' },
  { nom: 'Minuit au Canigou', fichier: '/musiques/noel/05-minuit-au-canigou.mp3' },
  { nom: 'La fanfare des lutins', fichier: '/musiques/noel/06-la-fanfare-des-lutins.mp3' },
  { nom: 'Noël électro-pop', fichier: '/musiques/noel/07-noel-electro-pop.mp3' },
  { nom: 'Christmas dance', fichier: '/musiques/noel/08-christmas-dance.mp3' },
  { nom: 'Noël féerique', fichier: '/musiques/noel/09-noel-feerique.mp3' },
  { nom: 'Christmas house', fichier: '/musiques/noel/10-christmas-house.mp3' },
  { nom: 'Noël pop moderne', fichier: '/musiques/noel/11-noel-pop-moderne.mp3' },
  { nom: 'Minuit électrique', fichier: '/musiques/nouvel-an/12-minuit-electrique.mp3' },
  { nom: 'Explosion de minuit', fichier: '/musiques/nouvel-an/13-explosion-de-minuit.mp3' },
  { nom: 'Feux sur le Canigou', fichier: '/musiques/nouvel-an/14-feux-sur-le-canigou.mp3' },
  { nom: 'Réveillon house', fichier: '/musiques/nouvel-an/15-reveillon-house.mp3' },
  { nom: 'Premier matin', fichier: '/musiques/nouvel-an/16-premier-matin.mp3' },
  { nom: 'Sardana de la Cerdanya', fichier: '/musiques/cerdagne/17-sardana-de-la-cerdanya.mp3' },
  { nom: 'Vals de Puigcerdà', fichier: '/musiques/cerdagne/18-vals-de-puigcerda.mp3' },
  { nom: 'Rumba de Llívia', fichier: '/musiques/cerdagne/19-rumba-de-llivia.mp3' },
  { nom: 'Alba al Carlit', fichier: '/musiques/cerdagne/20-alba-al-carlit.mp3' },
  { nom: 'Festa major a Sallagosa', fichier: '/musiques/cerdagne/21-festa-major-a-sallagosa.mp3' },
  { nom: 'Tramuntana', fichier: '/musiques/cerdagne/22-tramuntana.mp3' },
  { nom: 'Sol de Llívia', fichier: '/musiques/cerdagne/23-sol-de-llivia.mp3' },
  { nom: 'Neu al Carlit', fichier: '/musiques/cerdagne/24-neu-al-carlit.mp3' },
  { nom: 'Serra del Cadí', fichier: '/musiques/cerdagne/25-serra-del-cadi.mp3' },
  { nom: 'Foc i Or', fichier: '/musiques/cerdagne/26-foc-i-or.mp3' },
  { nom: 'La Vall', fichier: '/musiques/cerdagne/27-la-vall.mp3' },
  { nom: 'Puigcerdà de nit', fichier: '/musiques/cerdagne/28-puigcerda-de-nit.mp3' },
  { nom: 'Ritme del Segre', fichier: '/musiques/cerdagne/29-ritme-del-segre.mp3' },
  { nom: 'Tempesta', fichier: '/musiques/cerdagne/30-tempesta.mp3' },
  { nom: 'Festa a la plana', fichier: '/musiques/cerdagne/31-festa-a-la-plana.mp3' },
  { nom: 'Pluie fine', fichier: '/musiques/nature/01-pluie-fine.mp3' },
  { nom: 'Averse intense', fichier: '/musiques/nature/02-averse-intense.mp3' },
  { nom: 'Orage en montagne', fichier: '/musiques/nature/03-orage-en-montagne.mp3' },
  { nom: 'Tramontane', fichier: '/musiques/nature/04-tramontane.mp3' },
  { nom: 'Vagues méditerranéennes', fichier: '/musiques/nature/05-vagues-mediterraneennes.mp3' },
  { nom: 'Ruisseau pyrénéen', fichier: '/musiques/nature/06-ruisseau-pyreneen.mp3' },
  { nom: 'Oiseaux à l’aube', fichier: '/musiques/nature/07-oiseaux-a-laube.mp3' },
  { nom: 'Forêt de pins', fichier: '/musiques/nature/08-foret-de-pins.mp3' },
  { nom: 'Grillons du soir', fichier: '/musiques/nature/09-grillons-du-soir.mp3' },
  { nom: 'Feu de bois', fichier: '/musiques/nature/10-feu-de-bois.mp3' },
  { nom: 'Velours', fichier: '/musiques/boucles/32-velours.mp3' },
  { nom: 'Néon', fichier: '/musiques/boucles/33-neon.mp3' },
  { nom: 'Circuit', fichier: '/musiques/boucles/34-circuit.mp3' },
  { nom: 'Flocons', fichier: '/musiques/boucles/35-flocons.mp3' },
  { nom: 'Matin', fichier: '/musiques/boucles/36-matin.mp3' },
  { nom: 'Ombre', fichier: '/musiques/boucles/37-ombre.mp3' },
  { nom: 'Été', fichier: '/musiques/boucles/38-ete.mp3' },
];

const GROUPES = [
  { titre: 'Noël', pictogramme: '🎄', dossier: '/musiques/noel/' },
  { titre: 'Nouvel An', pictogramme: '🎆', dossier: '/musiques/nouvel-an/' },
  { titre: 'Cerdagne et Pays catalan', pictogramme: '⛰️', dossier: '/musiques/cerdagne/' },
  { titre: 'Boucles modernes', pictogramme: '🎧', dossier: '/musiques/boucles/' },
  { titre: 'Sons de la nature', pictogramme: '🌧️', dossier: '/musiques/nature/' },
];

interface Son {
  nom: string;
  buffer: AudioBuffer;
  url: string;
}

/**
 * Musique des vidéos de la page Actu : un fichier de l'utilisateur, gardé dans son navigateur d'une visite à l'autre et d'une vidéo à
 * l'autre (rien n'est envoyé au serveur).
 */
export function useMusique() {
  const [son, setSon] = useState<Son | null>(null);
  const [volume, setVolume] = useState(0.6);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  /** Numéro du dernier choix : un décodage plus ancien, fini après, est ignoré. */
  const tour = useRef(0);
  /** Dernier chargement lancé, son résultat et le volume, lus par l'export : une vidéo créée trop vite attend sa musique au lieu d'être muette. */
  const enCours = useRef<Promise<void>>(Promise.resolve());
  const pret = useRef<{ buffer: AudioBuffer | null; erreur: string | null }>({ buffer: null, erreur: null });
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  /** `obtenir` rend le fichier à décoder, ou null s'il n'y en a pas. */
  function charger(obtenir: () => Promise<File | null>, garder: boolean) {
    const n = ++tour.current;
    setErreur(null);
    setChargement(true);
    enCours.current = (async () => {
      try {
        const fichier = await obtenir();
        const buffer = fichier && (await decoderAudio(fichier));
        if (n !== tour.current) return;
        pret.current = { buffer, erreur: null };
        if (!fichier || !buffer) return;
        setSon({ nom: fichier.name, buffer, url: URL.createObjectURL(fichier) });
        if (garder) void garderFichier(CLE, fichier);
      } catch (e) {
        if (n !== tour.current) return;
        pret.current = { buffer: null, erreur: (e as Error).message };
        setSon(null);
        setErreur((e as Error).message);
      } finally {
        if (n === tour.current) setChargement(false);
      }
    })();
  }

  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(CLE_VOLUME) ?? NaN);
      if (v >= 0 && v <= 1) setVolume(v);
    } catch {}
    charger(async () => (await fichiersGardes().catch(() => [])).find((f) => f.nom === CLE)?.fichier ?? null, false);
  }, []);
  useEffect(() => {
    const url = son?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [son?.url]);

  const musique: MusiqueChoisie | null = son ? { buffer: son.buffer, volume } : null;
  return {
    musique,
    son,
    volume,
    chargement,
    erreur,
    /** Musique à mettre dans la vidéo, une fois son chargement fini (null : aucune choisie). Refuse de continuer si elle n'a pas pu être lue. */
    prete: async (): Promise<MusiqueChoisie | null> => {
      let attendu;
      do {
        attendu = enCours.current;
        await attendu;
      } while (attendu !== enCours.current);
      const { buffer, erreur: e } = pret.current;
      if (e) throw new Error(`La musique n’a pas pu être lue : choisissez-en une autre ou retirez-la. (${e})`);
      return buffer ? { buffer, volume: volumeRef.current } : null;
    },
    choisir: (fichier: File) => charger(async () => fichier, true),
    /** Un des morceaux fournis : téléchargé puis gardé comme un fichier choisi. */
    choisirFourni: (m: (typeof MUSIQUES_FOURNIES)[number]) =>
      charger(async () => {
        const r = await fetch(m.fichier).catch(() => null);
        if (!r?.ok) throw new Error('Morceau indisponible.');
        return new File([await r.blob()], `${m.nom}.mp3`, { type: 'audio/mpeg' });
      }, true),
    retirer: () => {
      tour.current++;
      enCours.current = Promise.resolve();
      pret.current = { buffer: null, erreur: null };
      setSon(null);
      setChargement(false);
      setErreur(null);
      void oublierFichier(CLE);
    },
    changerVolume: (v: number) => {
      setVolume(v);
      try {
        localStorage.setItem(CLE_VOLUME, String(v));
      } catch {}
    },
  };
}

/** Bloc « Musique » : choix du fichier, écoute et volume. */
export default function ChoixMusique({ etat }: { etat: ReturnType<typeof useMusique> }) {
  const { son, volume, chargement, erreur } = etat;
  const lecteur = useRef<HTMLAudioElement>(null);
  // Morceau demandé dans le menu : affiché tout de suite, pendant que le précédent joue encore et que le nouveau se charge.
  const [demande, setDemande] = useState<string | null>(null);
  useEffect(() => {
    if (lecteur.current) lecteur.current.volume = volume;
  }, [volume, son?.url]);
  const fourni = MUSIQUES_FOURNIES.find((m) => son?.nom === `${m.nom}.mp3`);
  const valeur = chargement && demande !== null ? demande : fourni ? fourni.fichier : son ? 'perso' : '';
  return (
    <fieldset className="w-full">
      <legend className="mb-1 text-sm font-medium">🎵 Musique de la vidéo (facultatif)</legend>
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Musique proposée"
          value={valeur}
          onChange={(e) => {
            const v = e.target.value;
            const m = MUSIQUES_FOURNIES.find((x) => x.fichier === v);
            if (m) {
              setDemande(v);
              etat.choisirFourni(m);
            } else if (!v) {
              setDemande(null);
              etat.retirer();
            }
          }}
          className={selectBarre}
        >
          <option value="">Aucune musique</option>
          {son && !fourni && <option value="perso">Votre fichier : {son.nom}</option>}
          {GROUPES.map((g) => (
            <optgroup key={g.titre} label={`${g.pictogramme} ${g.titre}`}>
              {MUSIQUES_FOURNIES.filter((m) => m.fichier.startsWith(g.dossier)).map((m) => (
                <option key={m.fichier} value={m.fichier}>
                  {m.nom}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-sm font-semibold focus-within:border-[#e00020] hover:border-[#e00020]">
          Choisir un fichier audio
          <input
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={(e) => {
              const fichier = e.target.files?.[0];
              e.target.value = '';
              if (!fichier) return;
              setDemande(null);
              etat.choisir(fichier);
            }}
          />
        </label>
        {chargement && <span className="text-sm text-muted">Lecture du fichier…</span>}
        {!chargement && !son && <strong className="text-sm text-danger">Aucune musique choisie : la vidéo sera sans musique.</strong>}
        {!chargement && son && <strong className="text-sm text-green-700 dark:text-green-400">✓ Sur toute la vidéo</strong>}
        {son && (
          <>
            <span className="max-w-56 truncate text-sm" title={son.nom}>
              {son.nom}
            </span>
            <audio ref={lecteur} src={son.url} controls className="h-9 max-w-full" />
            <label className="flex items-center gap-2 text-sm">
              Volume dans la vidéo
              <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => etat.changerVolume(Number(e.target.value))} />
              <span className="w-10 tabular-nums">{Math.round(volume * 100)} %</span>
            </label>
            <button type="button" onClick={etat.retirer} className="text-sm text-muted underline">
              Retirer
            </button>
          </>
        )}
      </div>
      <p className="mt-1 text-xs text-muted">
        Ajoutée à la vidéo MP4 (pas au GIF ni au JPG), du début à la fin : un morceau plus court que la vidéo est rejoué, sans coupure. Votre fichier
        reste dans ce navigateur ; les morceaux et sons du menu sont fournis avec le site. Choisissez un morceau dont vous avez les droits : Facebook et TikTok peuvent couper le son d’un titre protégé.
      </p>
      {erreur && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {erreur}
        </p>
      )}
    </fieldset>
  );
}
