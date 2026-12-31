'use client';

import { useEffect, useRef, useState } from 'react';
import { useLogoCommun } from '@/components/studio/modeles-client';
import { normaliser } from '@/components/carte-meteo/CarteMeteo';
import { chargerCommunes } from '@/components/carte-meteo/ChoixVilles';
import { useLogo } from '@/components/climat-video/commun';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { telechargerBlob } from '@/lib/carte-meteo/video-mp4';
import { chargerPolices } from '@/lib/climat-video/habillage';
import { dessiner2100, FORMATS_2100 } from '@/lib/climat-2100/dessin';
import { charger2100, PERIODES_2100, texteEcart2100, texteValeur2100, THEMES_2100, trouverCommune, valeurs2100, type Commune2100, type Theme2100 } from '@/lib/climat-2100/donnees';
import { aVille } from '@/lib/vagues/donnees';

interface Ville {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
}
const PERPIGNAN: Ville = { nom: 'Perpignan', dep: '66', lat: 42.6986, lon: 2.8956 };
const RACCOURCIS: [string, string][] = [['Perpignan', '66'], ['Paris', '75'], ['Marseille', '13'], ['Lyon', '69'], ['Toulouse', '31'], ['Bordeaux', '33'], ['Nantes', '44'], ['Lille', '59'], ['Strasbourg', '67']];

/** Climat d'une commune de 1976-2005 à 2100 (chaleur, pluie, sécheresse et feux), en image à publier. */
export default function Climat2100() {
  const [villes, setVilles] = useState<Ville[]>([]);
  const [ville, setVille] = useState(PERPIGNAN);
  const [recherche, setRecherche] = useState('');
  const [commune, setCommune] = useState<{ ville: Ville; donnees: Commune2100 } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [themeId, setThemeId] = useState<Theme2100>('chaleur');
  const [formatId, setFormatId] = useState<string>('portrait');
  const [logoId, setLogoId] = useLogoCommun();
  const [polices, setPolices] = useState(false);
  const logo = useLogo(logoId);
  const toile = useRef<HTMLCanvasElement>(null);
  const theme = THEMES_2100.find((t) => t.id === themeId)!;
  const format = FORMATS_2100.find((f) => f.id === formatId)!;
  const pret = commune?.ville === ville ? commune.donnees : null;

  useEffect(() => {
    void chargerPolices().then(() => setPolices(true));
    chargerCommunes().then(
      (c) => setVilles(Object.entries(c).flatMap(([dep, l]) => l.map(([nom, lat, lon]) => ({ nom, dep, lat, lon })))),
      () => setErreur('La liste des communes n’a pas pu être chargée.'),
    );
  }, []);
  useEffect(() => {
    let actif = true;
    charger2100(ville.dep).then(
      (f) => {
        if (!actif) return;
        const donnees = trouverCommune(f, ville.nom, ville.lat, ville.lon);
        setErreur(donnees ? null : 'Pas de projection pour cette commune.');
        if (donnees) setCommune({ ville, donnees });
      },
      (e: Error) => actif && setErreur(e.message),
    );
    return () => {
      actif = false;
    };
  }, [ville]);
  useEffect(() => {
    const c = toile.current;
    if (!c || !pret || !polices) return;
    c.width = format.L;
    c.height = format.H;
    dessiner2100(c.getContext('2d')!, format, pret, themeId, logo, 'www.alertes-meteo.com');
  }, [pret, polices, format, themeId, logo]);

  async function exporter() {
    const blob = await new Promise<Blob | null>((r) => toile.current!.toBlob(r, 'image/jpeg', 0.95));
    if (blob) telechargerBlob(blob, `climat-2100-${themeId}-${normaliser(ville.nom).replace(/[^a-z0-9]+/g, '-')}-${format.id}.jpg`);
  }

  const champ = 'rounded-lg border border-border bg-surface p-1.5 text-sm';
  const pastille = (actif: boolean) => `rounded-full border px-3 py-1 text-[13px] font-semibold ${actif ? 'border-brand bg-brand text-white' : 'border-border bg-bg hover:border-brand'}`;
  const cherche = normaliser(recherche.trim());
  const trouvees = cherche.length < 2 ? [] : villes.filter((v) => normaliser(v.nom).startsWith(cherche)).slice(0, 10);
  const choisir = (v: Ville) => {
    setVille(v);
    setRecherche('');
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm font-medium">Thème</span>
          {THEMES_2100.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.id === themeId} onClick={() => setThemeId(t.id)} className={pastille(t.id === themeId)}>
              {t.emoji} {t.nom}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm font-medium">Commune</span>
          {RACCOURCIS.map(([nom, dep]) => {
            const v = dep === '66' ? PERPIGNAN : villes.find((x) => x.nom === nom && x.dep === dep);
            if (!v) return null;
            const actif = ville.nom === nom && ville.dep === dep;
            return (
              <button key={nom} type="button" aria-pressed={actif} onClick={() => choisir(v)} className={pastille(actif)}>
                {nom}
              </button>
            );
          })}
          <div className="relative">
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Autre commune…" aria-label="Chercher une commune" className={champ} />
            {trouvees.length > 0 && (
              <ul className="absolute z-10 mt-1 w-72 rounded-lg border border-border bg-surface p-1 shadow-lg">
                {trouvees.map((v) => (
                  <li key={`${v.dep}-${v.nom}-${v.lat}`}>
                    <button type="button" onClick={() => choisir(v)} className="w-full rounded px-2 py-1 text-left text-sm hover:bg-bg">
                      {v.nom} ({v.dep})
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <strong className="ml-2 text-sm">
            {ville.nom} ({ville.dep})
          </strong>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {FORMATS_2100.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === formatId} onClick={() => setFormatId(f.id)} className={pastille(f.id === formatId)}>
              {f.nom}
            </button>
          ))}
          <label className="ml-2 flex items-center gap-2 text-sm font-medium">
            Logo
            <select value={logoId} onChange={(e) => setLogoId(e.target.value)} className={champ}>
              {LOGOS_PRESETS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nom}
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={!pret || !polices} onClick={exporter} className="ml-2 rounded-lg bg-brand px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
            Exporter en JPG
          </button>
        </div>
      </div>
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      <canvas ref={toile} hidden={!pret} role="img" aria-label={`${theme.nom} ${aVille(ville.nom)} de 1976-2005 à 2100`} style={{ width: format.L > 1080 ? 900 : 540, maxWidth: '100%', height: 'auto', margin: '0 auto', borderRadius: 10 }} />
      {pret && (
        <div className="overflow-x-auto">
          <table className="w-full max-w-3xl text-sm">
            <caption className="pb-2 text-left font-bold">
              {theme.nom} {aVille(ville.nom)}
            </caption>
            <thead>
              <tr className="border-b border-border text-left">
                <th className="py-1 pr-3">Indicateur</th>
                {PERIODES_2100.map((p) => (
                  <th key={p} className="py-1 pr-3">
                    {p}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {theme.indicateurs.map((i) => {
                const v = valeurs2100(pret, i.champ);
                return (
                  <tr key={i.champ} className="border-b border-border">
                    <td className="py-1 pr-3">{i.nom}</td>
                    {v.map((x, k) => (
                      <td key={PERIODES_2100[k]} className="py-1 pr-3">
                        <strong>{texteValeur2100(i, x)}</strong>
                        {k > 0 && <span className="text-muted"> ({texteEcart2100(i, v[0], x)})</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
