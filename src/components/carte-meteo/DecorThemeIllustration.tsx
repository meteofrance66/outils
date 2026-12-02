import DecorThemeSoigne from './DecorThemeSoigne';
import type { DefThemeCarte } from '@/lib/carte-meteo/themes-carte';

type Illustration = 'cravate' | 'bouquet' | 'feuille' | 'neige' | 'soleil' | 'vagues' | 'montagne' | 'etoiles' | 'musique' | 'sport' | 'coeur' | 'cadeau' | 'branche';

/** Dessins vectoriels : aucun chargement d'image ou police emoji pour ces motifs. */
function Dessin({ genre, accent, clair }: { genre: Illustration; accent: string; clair: string }) {
  const trait = { stroke: accent, strokeWidth: 2.3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (genre) {
    case 'cravate':
      return <g {...trait}>
        <path d="M-38 -36 L-13 -48 L0 -35 L13 -48 L38 -36 L30 43 H-30Z" fill={clair} />
        <path d="M-13 -48 L-23 -25 L0 -35 L23 -25 L13 -48 M0 -35 V38" fill="none" />
        <path d="M-8 -31 H8 L5 -16 L12 25 L0 39 L-12 25 L-5 -16Z" fill={accent} stroke={clair} />
        <path d="M-6 -4 L6 3 M-9 10 L9 19" stroke={clair} />
        <path d="M24 4 C14 -6 12 6 24 15 C36 6 34 -6 24 4" fill={accent} stroke="none" />
      </g>;
    case 'bouquet':
      return <g {...trait}>
        <path d="M-29 4 L-9 48 H9 L29 4 L0 16Z" fill={clair} />
        <path d="M0 35 L-21 -23 M0 35 V-34 M0 35 L23 -22" fill="none" />
        {[[-22,-23],[0,-36],[23,-22]].map(([x,y],i)=><g key={i} transform={`translate(${x} ${y})`}>
          {[0,72,144,216,288].map(a=><ellipse key={a} cy="-8" rx="7" ry="10" transform={`rotate(${a})`} fill={i===1?accent:clair} />)}
          <circle r="4.5" fill={i===1?clair:accent} stroke="none" />
        </g>)}
        <path d="M-5 14 Q-40 3 -27 -6 Q-9 -7 -5 14 M7 9 Q39 -6 29 -13 Q10 -9 7 9" fill={accent} />
        <path d="M0 32 C-30 9 -29 43 0 32 C29 9 30 43 0 32 M0 32 L-10 49 M0 32 L12 47" fill="none" />
      </g>;
    case 'feuille':
      return <g {...trait}><path d="M0 43 C-48 10 -36 -30 25 -48 C40 -2 29 31 0 43Z" fill={clair}/><path d="M-9 52 L21 -38 M3 16 L-21 -1 M9 -4 L-13 -19 M4 17 L27 3 M12 -7 L30 -21" fill="none"/></g>;
    case 'neige':
      return <g {...trait} fill="none">{[0,60,120,180,240,300].map(a=><g key={a} transform={`rotate(${a})`}><path d="M0 0 V-48 M0 -21 L-12 -33 M0 -21 L12 -33 M0 -36 L-7 -43 M0 -36 L7 -43"/></g>)}<circle r="8" fill={clair}/></g>;
    case 'soleil':
      return <g {...trait}>{Array.from({length:12},(_,i)=><path key={i} d="M0 -35 V-47" transform={`rotate(${i*30})`}/>)}<circle r="26" fill={clair}/><circle r="19" fill={accent} opacity=".3" stroke="none"/></g>;
    case 'vagues':
      return <g {...trait} fill="none">{[-22,0,22].map(y=><path key={y} d={`M-52 ${y} Q-26 ${y-24} 0 ${y} T52 ${y}`}/>)}<path d="M-18 -35 L4 -57 L4 -35Z" fill={clair}/></g>;
    case 'montagne':
      return <g {...trait}><path d="M-55 36 L-20 -40 L5 7 L26 -25 L57 36Z" fill={clair}/><path d="M-32 -14 L-20 -40 L-7 -15 L-18 -21Z M15 -8 L26 -25 L37 -6 L27 -12Z" fill={accent}/><path d="M-50 44 H52" fill="none"/></g>;
    case 'etoiles':
      return <g {...trait}><path d="M-6 -47 L3 -15 L35 -6 L3 3 L-6 35 L-15 3 L-47 -6 L-15 -15Z" fill={clair}/><path d="M37 12 L42 26 L56 31 L42 36 L37 50 L32 36 L18 31 L32 26Z" fill={accent}/></g>;
    case 'musique':
      return <g {...trait} fill={accent}><path d="M-18 22 V-36 L33 -47 V11" fill="none" strokeWidth="6"/><path d="M-18 -25 L33 -36 V-47 L-18 -36Z"/><ellipse cx="-28" cy="25" rx="15" ry="10" transform="rotate(-20 -28 25)"/><ellipse cx="23" cy="15" rx="15" ry="10" transform="rotate(-20 23 15)"/></g>;
    case 'sport':
      return <g {...trait}><path d="M-25 -38 H25 V-5 Q25 20 0 25 Q-25 20 -25 -5Z" fill={clair}/><path d="M-25 -27 H-43 Q-46 4 -22 7 M25 -27 H43 Q46 4 22 7 M0 25 V43 M-21 44 H21" fill="none"/><path d="M0 -25 L5 -13 L18 -12 L8 -3 L11 10 L0 3 L-11 10 L-8 -3 L-18 -12 L-5 -13Z" fill={accent} stroke="none"/></g>;
    case 'coeur':
      return <g {...trait}><path d="M0 40 C-76 -6 -35 -68 0 -28 C35 -68 76 -6 0 40Z" fill={clair}/><path d="M-28 -24 Q-40 -13 -24 3" fill="none"/></g>;
    case 'cadeau':
      return <g {...trait}><rect x="-34" y="-12" width="68" height="52" rx="3" fill={clair}/><rect x="-39" y="-24" width="78" height="15" rx="3" fill={clair}/><path d="M-6 -24 H6 V40 H-6Z" fill={accent}/><path d="M0 -24 C-48 -25 -28 -65 0 -24 C48 -25 28 -65 0 -24" fill="none"/></g>;
    default:
      return <g {...trait}><path d="M-29 48 Q-8 0 28 -47" fill="none"/>{[-25,-5,15,35].map((y,i)=><g key={y} transform={`translate(${-y*.5} ${y})`}><path d="M0 0 Q-34 -30 -27 -6 Q-18 7 0 0" fill={i%2?accent:clair}/><path d="M0 0 Q33 -20 24 -1 Q12 10 0 0" fill={i%2?clair:accent}/></g>)}</g>;
  }
}

function illustration(t: DefThemeCarte): Illustration {
  if (t.id === 'fete-peres') return 'cravate';
  if (/meres|printemps|mars|avril|mai|femmes|mariage|fleur|jardin|lavande|tournesol/.test(t.id)) return 'bouquet';
  if (/automne|septembre|octobre|vendange|vigne/.test(t.id)) return 'feuille';
  if (/hiver|janvier|fevrier|decembre|neig|froid|banquise|ski/.test(t.id)) return 'neige';
  if (/musique|annees-80/.test(t.id)) return 'musique';
  if (/valentin|romantique|naissance/.test(t.id)) return 'coeur';
  if (/etoil|nuit|espace|aurore|lune|magie|reveillon|nouvel-an|lumieres|juillet/.test(t.id)) return 'etoiles';
  if (/montagne|pyrenees|savoie|randonnee|auvergne/.test(t.id)) return 'montagne';
  if (/mer|plage|surf|voile|bretagne|corse|azur|vacances|dauphin|camargue/.test(t.id)) return 'vagues';
  if (t.categorie === 'Sports') return 'sport';
  if (/ete|juin|aout|soleil|canicule|desert/.test(t.id)) return 'soleil';
  if (t.categorie === 'Fêtes et événements') return 'cadeau';
  if (t.categorie === 'Ambiances') return 'etoiles';
  return 'branche';
}

/** Composition de bordure : le centre géographique est libre, quelle que soit la zone cadrée. */
export default function DecorThemeIllustration({ theme, largeur, hauteur }: { theme: DefThemeCarte; largeur: number; hauteur: number }) {
  if (theme.composition) return <DecorThemeSoigne theme={theme.composition} largeur={largeur} hauteur={hauteur} />;
  const p = theme.palette;
  const genre = illustration(theme);
  const s = Math.min(largeur / 960, hauteur / 720);
  // Deux illustrations de tailles différentes, dans les seules marges basses.
  const y = hauteur - 72 * s;
  return <g pointerEvents="none">
    <path d={`M14 120 V${hauteur-54} Q14 ${hauteur-16} 52 ${hauteur-16} H${largeur*.22}`} fill="none" stroke={p.titreBord} strokeWidth="1.2" opacity=".35"/>
    <path d={`M${largeur-14} 120 V${hauteur-54} Q${largeur-14} ${hauteur-16} ${largeur-52} ${hauteur-16} H${largeur*.78}`} fill="none" stroke={p.titreBord} strokeWidth="1.2" opacity=".35"/>
    <g transform={`translate(${68*s} ${y}) scale(${s})`}>
      <circle r="59" fill={p.hors} fillOpacity=".88"/>
      <circle r="57" fill="none" stroke={p.titreBord} strokeOpacity=".35"/>
      <Dessin genre={genre} accent={p.date} clair={p.terre}/>
    </g>
    <g transform={`translate(${largeur-50*s} ${hauteur-68*s}) scale(${s*.65}) rotate(-12)`} opacity=".7">
      <Dessin genre={genre === 'cravate' ? 'coeur' : genre === 'bouquet' ? 'branche' : genre} accent={p.date} clair={p.terre}/>
    </g>
    {/* Un seul emblème de rappel pour conserver l'identité des variantes sans semis sur les données. */}
    {!['cravate','bouquet','feuille','neige','soleil'].includes(genre) && <text x={68*s} y={hauteur-153*s} textAnchor="middle" fontSize={23*s} fontFamily="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif">{theme.motifs[0]}</text>}
  </g>;
}
