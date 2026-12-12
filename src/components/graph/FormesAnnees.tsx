import { POLICE } from '@/components/nuits-tropicales/Cadre';

/**
 * Autres formes des classements d'années (les barres verticales sont dans Graph.tsx) : barres horizontales et tableau des 10 années,
 * évolution de toutes les années en barres d'écart ou en courbe, et « rayures » (une bande de couleur par année).
 */
export type FormeAnnees = 'barres' | 'horizontales' | 'tableau' | 'ecarts' | 'courbe' | 'rayures';

export const FORMES_ANNEES: { id: FormeAnnees; libelle: string; toutes: boolean }[] = [
  { id: 'barres', libelle: '📊 Barres verticales (top 10)', toutes: false },
  { id: 'horizontales', libelle: '📶 Barres horizontales (top 10)', toutes: false },
  { id: 'tableau', libelle: '📋 Tableau (top 10)', toutes: false },
  { id: 'ecarts', libelle: '📉 Toutes les années : écart à la normale', toutes: true },
  { id: 'courbe', libelle: '📈 Toutes les années : courbe', toutes: true },
  { id: 'rayures', libelle: '🌈 Toutes les années : rayures', toutes: true },
];

export interface AnneeValeur {
  a: number;
  v: number;
  /** Rang dans le classement (1 = l'année la plus marquée). */
  rang: number;
  estimee: boolean;
}

interface Props {
  forme: Exclude<FormeAnnees, 'barres'>;
  /** Toutes les années classées, dans l'ordre du temps. */
  annees: AnneeValeur[];
  normale: number | null;
  /** Température (vrai) ou pluie. */
  temperature: boolean;
  /** Couleur du classement affiché (barres et lignes du top 10). */
  accent: string;
  l: number;
  h: number;
}

const MAGENTA = '#c026d3';
const ENCRE = '#1e293b';
const GRIS = '#64748b';

const nombre = (v: number, d: number) => v.toFixed(d).replace('.', ',').replace('-', '−');

function melange(a: string, b: string, k: number) {
  const c = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * Math.max(0, Math.min(1, k)))).join(',')})`;
}

export default function TraceFormeAnnees({ forme, annees, normale, temperature, accent, l, h }: Props) {
  if (!annees.length) return <text x={l / 2} y={h / 2} textAnchor="middle" fontSize={18} fill="#475569">Pas assez d’années complètes pour cette zone.</text>;
  const d = temperature ? 1 : 0;
  const unite = temperature ? '°C' : 'mm';
  const ref = normale ?? annees.reduce((s, x) => s + x.v, 0) / annees.length;
  const ecart = (v: number) => `${v - ref > 0 ? '+' : ''}${nombre(v - ref, d)}`;
  /** Au-dessus et au-dessous de la normale : rouge et bleu (température), bleu-vert et brun (pluie). */
  const [dessus, dessous] = temperature ? ['#b91c1c', '#1d4ed8'] : ['#0b6e7a', '#a0521a'];
  const ampleur = Math.max(...annees.map((x) => Math.abs(x.v - ref))) || 1;
  const top = annees.filter((x) => x.rang <= 10).sort((p, q) => p.rang - q.rang);

  if (forme === 'horizontales') {
    const ligne = h / top.length;
    const vals = top.map((x) => x.v);
    const mini = Math.min(...vals);
    const etendue = Math.max(...vals) - mini || 1;
    // La 1re année a toujours la barre la plus longue (années froides ou sèches : valeur la plus basse).
    const croissant = top[0].v >= top[top.length - 1].v;
    const x0 = 150;
    const longueur = (v: number) => (l - x0 - 8) * (0.45 + 0.55 * (croissant ? (v - mini) / etendue : 1 - (v - mini) / etendue));
    const taille = Math.min(26, ligne * 0.56);
    return (
      <g fontFamily={POLICE}>
        {top.map((x, i) => {
          const y = i * ligne;
          const lb = longueur(x.v);
          return (
            <g key={x.a}>
              <text x={34} y={y + ligne / 2 + taille * 0.35} textAnchor="end" fontSize={taille * 0.8} fontWeight={700} fill={GRIS}>{x.rang}</text>
              <text x={x0 - 12} y={y + ligne / 2 + taille * 0.35} textAnchor="end" fontSize={taille} fontWeight={800} fill={x.estimee ? MAGENTA : ENCRE}>{x.a}{x.estimee ? '*' : ''}</text>
              <rect x={x0} y={y + ligne * 0.12} width={lb} height={ligne * 0.76} rx={4} fill={x.estimee ? MAGENTA : accent} opacity={x.estimee ? 1 : 1 - (i / top.length) * 0.45} />
              <text x={x0 + lb - 12} y={y + ligne / 2 + taille * 0.35} textAnchor="end" fontSize={taille} fontWeight={800} fill="#ffffff">{nombre(x.v, d)} {unite}</text>
            </g>
          );
        })}
      </g>
    );
  }

  if (forme === 'tableau') {
    const ligne = h / (top.length + 1);
    const taille = Math.min(26, ligne * 0.56);
    const colonnes = [l * 0.1, l * 0.35, l * 0.66, l * 0.93];
    const base = (i: number) => i * ligne + ligne / 2 + taille * 0.35;
    return (
      <g fontFamily={POLICE}>
        <rect width={l} height={ligne} rx={6} fill="#0b2e59" />
        {['Rang', 'Année', temperature ? 'Température' : 'Pluie', 'Écart normale'].map((t, i) => (
          <text key={t} x={colonnes[i]} y={base(0)} textAnchor={i === 3 ? 'end' : 'middle'} fontSize={taille * 0.78} fontWeight={800} fill="#ffffff">{t}</text>
        ))}
        {top.map((x, i) => {
          const y = base(i + 1);
          const couleur = x.estimee ? MAGENTA : ENCRE;
          return (
            <g key={x.a} fontSize={taille} fontWeight={800}>
              <rect y={(i + 1) * ligne} width={l} height={ligne} fill={i % 2 ? '#ffffff' : '#f1f5f9'} />
              <text x={colonnes[0]} y={y} textAnchor="middle" fill={accent}>{x.rang}</text>
              <text x={colonnes[1]} y={y} textAnchor="middle" fill={couleur}>{x.a}{x.estimee ? '*' : ''}</text>
              <text x={colonnes[2]} y={y} textAnchor="middle" fill={couleur}>{nombre(x.v, d)} {unite}</text>
              <text x={colonnes[3]} y={y} textAnchor="end" fill={x.v >= ref ? dessus : dessous}>{ecart(x.v)} {unite}</text>
            </g>
          );
        })}
      </g>
    );
  }

  const premiere = annees[0].a;
  const derniere = annees[annees.length - 1].a;
  const nb = derniere - premiere + 1;
  const pas = nb > 80 ? 20 : 10;
  const reperes = Array.from({ length: nb }, (_, i) => premiere + i).filter((a) => a % pas === 0);

  if (forme === 'rayures') {
    const lb = l / nb;
    const bas = h - 30;
    return (
      <g fontFamily={POLICE}>
        {annees.map((x) => {
          const k = Math.abs(x.v - ref) / ampleur;
          return (
            <rect key={x.a} x={(x.a - premiere) * lb} y={0} width={lb + 0.6} height={bas} fill={melange('#f8fafc', x.v >= ref ? (temperature ? '#8f0b12' : '#064e5b') : temperature ? '#0b2a6b' : '#7c3f12', Math.pow(k, 0.7))}>
              <title>{`${x.a}${x.estimee ? ' (estimée)' : ''} : ${nombre(x.v, d)}${unite.startsWith("°") ? "" : " "}${unite} (${ecart(x.v)})`}</title>
            </rect>
          );
        })}
        {reperes.map((a) => (
          <text key={a} x={(a - premiere + 0.5) * lb} y={h - 6} textAnchor={a === premiere ? 'start' : 'middle'} fontSize={16} fontWeight={700} fill={ENCRE}>{a}</text>
        ))}
      </g>
    );
  }

  // Évolution : barres d'écart à la normale ou courbe des valeurs.
  const x0 = 56;
  const large = l - x0 - 6;
  const col = large / nb;
  const cx = (a: number) => x0 + (a - premiere + 0.5) * col;
  const haut = 34;
  const bas = h - 28;
  const enEcart = forme === 'ecarts';
  const vals = annees.map((x) => (enEcart ? x.v - ref : x.v));
  const brutMin = Math.min(...vals, enEcart ? 0 : ref);
  const brutMax = Math.max(...vals, enEcart ? 0 : ref);
  const marge = (brutMax - brutMin) * 0.08 || 1;
  const mini = brutMin - marge;
  const maxi = brutMax + marge;
  const cy = (v: number) => bas - ((v - mini) / (maxi - mini)) * (bas - haut);
  const brut = (maxi - mini) / 5;
  const ordre = 10 ** Math.floor(Math.log10(brut));
  const graduation = ([1, 2, 5, 10].find((m) => m * ordre >= brut) ?? 10) * ordre;
  const lignes: number[] = [];
  for (let v = Math.ceil(mini / graduation) * graduation; v <= maxi; v += graduation) lignes.push(v);
  // Moyenne glissante sur les 10 années précédentes (au moins 8 présentes).
  const glissante = annees.flatMap((x) => {
    const fenetre = annees.filter((y) => y.a > x.a - 10 && y.a <= x.a);
    if (fenetre.length < 8) return [];
    const m = fenetre.reduce((s, y) => s + y.v, 0) / fenetre.length;
    return [`${cx(x.a)},${cy(enEcart ? m - ref : m)}`];
  });
  const record = top[0];
  const recente = annees[annees.length - 1];
  const marques = recente.a === record.a ? [record] : [record, recente];
  return (
    <g fontFamily={POLICE}>
      {lignes.map((v) => (
        <g key={v}>
          <line x1={x0} x2={l - 6} y1={cy(v)} y2={cy(v)} stroke="#e2e8f0" />
          <text x={x0 - 8} y={cy(v) + 5} textAnchor="end" fontSize={14} fill={GRIS}>{enEcart && v > 0 ? '+' : ''}{nombre(v, graduation < 1 ? 1 : 0)}</text>
        </g>
      ))}
      <line x1={x0} x2={l - 6} y1={cy(enEcart ? 0 : ref)} y2={cy(enEcart ? 0 : ref)} stroke={ENCRE} strokeWidth={1.6} strokeDasharray={enEcart ? undefined : '6 4'} />
      {enEcart
        ? annees.map((x) => (
            <rect key={x.a} x={cx(x.a) - col * 0.42} y={Math.min(cy(0), cy(x.v - ref))} width={col * 0.84} height={Math.max(1, Math.abs(cy(x.v - ref) - cy(0)))} fill={x.estimee ? MAGENTA : x.v >= ref ? dessus : dessous}>
              <title>{`${x.a}${x.estimee ? ' (estimée)' : ''} : ${nombre(x.v, d)}${unite.startsWith("°") ? "" : " "}${unite} (${ecart(x.v)})`}</title>
            </rect>
          ))
        : (
          <>
            <polyline points={annees.map((x) => `${cx(x.a)},${cy(x.v)}`).join(' ')} fill="none" stroke="#94a3b8" strokeWidth={1.6} />
            {annees.map((x) => (
              <circle key={x.a} cx={cx(x.a)} cy={cy(x.v)} r={x.rang <= 10 ? 4.6 : 2.6} fill={x.estimee ? MAGENTA : x.v >= ref ? dessus : dessous}>
                <title>{`${x.a}${x.estimee ? ' (estimée)' : ''} : ${nombre(x.v, d)}${unite.startsWith("°") ? "" : " "}${unite} (${ecart(x.v)})`}</title>
              </circle>
            ))}
          </>
        )}
      <polyline points={glissante.join(' ')} fill="none" stroke="#f59e0b" strokeWidth={3} strokeLinejoin="round" />
      {marques.map((x) => {
        const y = cy(enEcart ? x.v - ref : x.v);
        const enBas = enEcart && x.v < ref;
        return (
          <text key={x.a} x={Math.min(cx(x.a), l - 70)} y={enBas ? y + 18 : y - 9} textAnchor="middle" fontSize={15} fontWeight={800} fill={x.estimee ? MAGENTA : ENCRE}>
            {x.a}{x.estimee ? '*' : ''} : {nombre(x.v, d)} {unite}
          </text>
        );
      })}
      {reperes.map((a) => (
        <text key={a} x={cx(a)} y={h - 6} textAnchor="middle" fontSize={15} fontWeight={700} fill={ENCRE}>{a}</text>
      ))}
      <text x={x0} y={16} fontSize={14} fontWeight={700} fill={GRIS}>
        {enEcart ? `Écart à la normale (${unite})` : `${unite} · pointillés : normale ${nombre(ref, d)}`} · trait orange : moyenne sur 10 ans
      </text>
    </g>
  );
}
