'use client';

import { useEffect, useRef, useState } from 'react';
import { decoderAudio } from '@/lib/carte-meteo/studio-medias';
import { fichiersGardes, garderFichier, oublierFichier } from '@/lib/carte-meteo/studio-medias-stockage';
import type { MusiqueChoisie } from '@/lib/carte-meteo/video-musique';

/** Préfixe « son: » : le studio vidéo, qui partage ce stockage, ignore les rôles de son qu'il ne connaît pas. */
const CLE = 'son:actu-musique';
const CLE_VOLUME = 'actu-musique-volume';

/** Morceaux fournis avec le site (instrumentaux de Noël et du Nouvel An, une minute chacun), proposés en un clic. */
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
];

const FETES = [
  { titre: 'Noël', pictogramme: '🎄', dossier: '/musiques/noel/' },
  { titre: 'Nouvel An', pictogramme: '🎆', dossier: '/musiques/nouvel-an/' },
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

  async function charger(fichier: File, garder: boolean) {
    const n = ++tour.current;
    setErreur(null);
    setChargement(true);
    try {
      const buffer = await decoderAudio(fichier);
      if (n !== tour.current) return;
      setSon({ nom: fichier.name, buffer, url: URL.createObjectURL(fichier) });
      if (garder) void garderFichier(CLE, fichier);
    } catch (e) {
      if (n === tour.current) setErreur((e as Error).message);
    } finally {
      if (n === tour.current) setChargement(false);
    }
  }

  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(CLE_VOLUME) ?? NaN);
      if (v >= 0 && v <= 1) setVolume(v);
    } catch {}
    const n = tour.current;
    void fichiersGardes().then((liste) => {
      if (n !== tour.current) return; // un fichier a été choisi entre-temps
      const garde = liste.find((f) => f.nom === CLE);
      if (garde) void charger(garde.fichier, false);
      else setChargement(false);
    });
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
    choisir: (fichier: File) => void charger(fichier, true),
    /** Un des morceaux fournis : téléchargé puis gardé comme un fichier choisi. */
    choisirFourni: async (m: (typeof MUSIQUES_FOURNIES)[number]) => {
      setErreur(null);
      setChargement(true);
      try {
        const r = await fetch(m.fichier);
        if (!r.ok) throw new Error('Morceau indisponible.');
        void charger(new File([await r.blob()], `${m.nom}.mp3`, { type: 'audio/mpeg' }), true);
      } catch (e) {
        setErreur((e as Error).message);
        setChargement(false);
      }
    },
    retirer: () => {
      tour.current++;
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
  useEffect(() => {
    if (lecteur.current) lecteur.current.volume = volume;
  }, [volume, son?.url]);
  return (
    <fieldset className="w-full">
      <legend className="mb-1 text-sm font-medium">🎵 Musique de la vidéo (facultatif)</legend>
      {FETES.map((f) => (
        <div key={f.titre} className="mb-2 flex flex-wrap items-center gap-1.5" role="group" aria-label={`Musiques : ${f.titre}`}>
          <span className="mr-1 text-sm">{f.pictogramme} {f.titre} :</span>
          {MUSIQUES_FOURNIES.filter((m) => m.fichier.startsWith(f.dossier)).map((m) => {
            const actif = son?.nom === `${m.nom}.mp3`;
            return (
              <button key={m.fichier} type="button" aria-pressed={actif} onClick={() => void etat.choisirFourni(m)} className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${actif ? 'border-[#e00020] bg-[#e00020] text-white' : 'border-border bg-bg hover:border-[#e00020]'}`}>
                {m.nom}
              </button>
            );
          })}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <label className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-sm font-semibold focus-within:border-[#e00020] hover:border-[#e00020]">
          {son ? 'Changer de musique' : 'Choisir un fichier audio'}
          <input
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={(e) => {
              const fichier = e.target.files?.[0];
              e.target.value = '';
              if (fichier) etat.choisir(fichier);
            }}
          />
        </label>
        {chargement && <span className="text-sm text-muted">Lecture du fichier…</span>}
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
        reste dans ce navigateur ; les morceaux de Noël et du Nouvel An sont fournis avec le site. Choisissez un morceau dont vous avez les droits : Facebook et TikTok peuvent couper le son d’un titre protégé.
      </p>
      {erreur && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {erreur}
        </p>
      )}
    </fieldset>
  );
}
