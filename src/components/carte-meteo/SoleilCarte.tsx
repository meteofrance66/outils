'use client';

import { useMemo, useState } from 'react';
import AfficheFiche, { boutonFiche } from './AfficheFiche';
import { BOITE_FRANCE, FICHIERS_CONTOURS, useContours } from './CarteMeteo';
import { useTerres } from './FondStyle';
import { calculerSoleilCarte, MODES_SOLEIL_CARTE, periodeSoleil, sourceSoleilCarte, sousSoleilCarte, texteSoleilCarte, titreSoleilCarte, type ModeSoleilCarte } from '@/lib/carte-meteo/soleil-carte';
import { dessinateurSoleilCarte, DUREE_SOLEIL_CARTE } from '@/lib/carte-meteo/soleil-carte-dessin';

const aujourdhuiParis = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** « Le soleil sur la carte » : lever le plus tardif, jour le plus court, coucher aux changements d'heure, par département (JPG, MP4, GIF). */
export default function SoleilCarte({ logoId, miniature }: { logoId: string; miniature?: boolean }) {
  const [mode, setMode] = useState<ModeSoleilCarte>('lever-tardif');
  const [annee, setAnnee] = useState<number | null>(null);
  const contours = useContours(FICHIERS_CONTOURS.departements);
  const terres = useTerres(true);
  const aujourdhui = useMemo(aujourdhuiParis, []);
  const auto = useMemo(() => periodeSoleil(mode, aujourdhui).annee, [mode, aujourdhui]);
  const an = annee ?? auto;
  const c = useMemo(() => calculerSoleilCarte(mode, aujourdhui, an), [mode, aujourdhui, an]);
  const dessiner = useMemo(() => {
    if (!contours.length || !terres.anneaux.length) return null;
    return dessinateurSoleilCarte(c, { departements: contours, terres: terres.anneaux.map((a) => a.d), frontieres: terres.frontieres.map((a) => a.d), boite: BOITE_FRANCE });
  }, [c, contours, terres]);
  const annees = [auto - 1, auto, auto + 1, auto + 2];

  return (
    <AfficheFiche
      dessiner={dessiner}
      duree={DUREE_SOLEIL_CARTE}
      aJour={!!dessiner}
      titre={titreSoleilCarte(c)}
      sous={sousSoleilCarte(c)}
      source={sourceSoleilCarte()}
      nom={`soleil carte ${mode} ${c.jour}`}
      logoId={logoId}
      miniature={miniature}
      erreur=""
      texte={texteSoleilCarte(c)}
      reglages={
        <div className="flex flex-col gap-2 text-sm">
          <div role="group" aria-label="Carte" className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">La carte :</span>
            {MODES_SOLEIL_CARTE.map((m) => (
              <button key={m.id} type="button" className={boutonFiche(mode === m.id)} aria-pressed={mode === m.id} onClick={() => (setMode(m.id), setAnnee(null))}>
                {m.libelle}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Année" className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">{mode === 'lever-tardif' ? 'L’hiver :' : 'L’année :'}</span>
            {annees.map((a) => (
              <button key={a} type="button" className={boutonFiche(an === a)} aria-pressed={an === a} onClick={() => setAnnee(a)}>
                {mode === 'lever-tardif' ? `${a}-${a + 1}` : a}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <p className="max-w-3xl text-sm text-muted">
        Quatre cartes de France calculées au centre de chaque département et dans vingt villes : le matin où le soleil se lève le plus tard (il varie du nord au sud), la durée du jour au solstice d’hiver, et l’heure du coucher le dimanche du passage à l’heure d’hiver ou d’été, comparée à la veille. Horizon dégagé, au niveau de la mer : en montagne, le relief avance le coucher et retarde le lever.
      </p>
    </AfficheFiche>
  );
}
