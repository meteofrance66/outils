import type { CompositionTheme } from '@/lib/carte-meteo/themes-illustres';

/** Illustrations SVG de bordure. Aucun emoji, filtre ou ressource distante : export JPG autonome. */
function Fleur({ x, y, taille = 1, rose = false }: { x: number; y: number; taille?: number; rose?: boolean }) {
  return <g transform={`translate(${x} ${y}) scale(${taille})`}>
    {[0,72,144,216,288].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 4 C-23 -2 -22 -23 -8 -27 C3 -31 13 -19 10 -11 C9 -4 5 1 0 4Z" fill={rose ? '#d9a8aa' : '#f9eee4'} stroke={rose ? '#b77f87' : '#d8b8b2'} strokeWidth=".9"/>)}
    {[25,97,169,241,313].map((a) => <ellipse key={a} transform={`rotate(${a})`} cy="-7" rx="4.5" ry="9" fill={rose ? '#efc9c4' : '#fffaf0'}/>)}
    <circle r="4" fill="#b58a54"/>
    {[0,60,120,180,240,300].map(a=><circle key={a} cx={Math.cos(a*Math.PI/180)*7} cy={Math.sin(a*Math.PI/180)*7} r="1.3" fill="#b58a54"/>)}
  </g>;
}
function Rameau({ couleur = '#688470' }: { couleur?: string }) {
  return <g stroke={couleur} strokeWidth="1.2" strokeLinecap="round">
    <path d="M3 145 C13 91 40 34 68 0" fill="none"/>
    {[22,44,68,92,115].map((y,i)=><g key={y} transform={`translate(${62-y*.42} ${y}) rotate(${i%2 ? -12 : 7})`}>
      <path d="M0 0 C-12 -21 -34 -22 -29 -9 C-23 3 -8 6 0 0Z" fill={couleur} fillOpacity=".72"/>
      <path d="M0 0 C11 -24 31 -27 29 -15 C26 -3 12 3 0 0Z" fill={couleur} fillOpacity=".48"/>
      <path d="M-24 -12 L0 0 L23 -16" fill="none" stroke="#f5f0df" strokeOpacity=".6" strokeWidth=".6"/>
    </g>)}
  </g>;
}
function Erable({ x, y, angle, couleur, taille = 1 }: { x:number; y:number; angle:number; couleur:string; taille?:number }) {
  return <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${taille})`}>
    <path d="M0 31 L-6 14 L-29 17 L-24 8 L-40 -5 L-29 -8 L-31 -25 L-12 -17 L-14 -36 L-5 -32 L0 -49 L7 -32 L15 -36 L12 -17 L31 -25 L29 -8 L40 -5 L24 8 L29 17 L6 14Z" fill={couleur} stroke="#865638" strokeOpacity=".35"/>
    <path d="M0 45 V-35 M0 12 L-25 -9 M0 12 L25 -9 M0 -5 L-11 -24 M0 -5 L11 -24" fill="none" stroke="#fae4bf" strokeWidth="1" strokeOpacity=".7"/>
  </g>;
}
function Sapin({ x, y, taille = 1 }: { x:number; y:number; taille?:number }) {
  return <g transform={`translate(${x} ${y}) scale(${taille})`}>
    <path d="M0 -100 L18 -67 H9 L29 -39 H17 L41 -7 H-41 L-17 -39 H-29 L-9 -67 H-18Z" fill="#617f91"/>
    <path d="M0 -100 L18 -67 L-1 -73 L-18 -67Z M0 -69 L29 -39 L2 -47 L-29 -39Z M0 -43 L41 -7 L5 -18 L-41 -7Z" fill="#edf5f5"/>
    <path d="M-3 -8 H3 V6 H-3Z" fill="#6c7d84"/>
  </g>;
}

/** Dessin 180 × 170, bas gauche ; le contrepoint est limité à la bordure basse droite. */
export default function DecorThemeSoigne({ theme, largeur, hauteur }: { theme: CompositionTheme; largeur:number; hauteur:number }) {
  const s = Math.min(largeur/960, hauteur/720);
  const gauche = `translate(8 ${hauteur-177*s}) scale(${s})`;
  const droite = `translate(${largeur-76*s} ${hauteur-111*s}) scale(${s*.58})`;
  const couleurs = { 'fete-peres':'#bca371', 'fete-meres':'#ad7b79', printemps:'#7f9e85', ete:'#bb8c52', automne:'#a16c43', hiver:'#718fa6' };
  return <g pointerEvents="none" data-composition={theme}>
    <path d={`M18 127 V${hauteur-34} Q18 ${hauteur-18} 34 ${hauteur-18} H${largeur*.22} M${largeur-18} 127 V${hauteur-34} Q${largeur-18} ${hauteur-18} ${largeur-34} ${hauteur-18} H${largeur*.81}`} fill="none" stroke={couleurs[theme]} strokeWidth=".8" opacity=".4"/>
    {theme === 'fete-peres' && <>
      <g transform={gauche}>
        <path d="M12 146 V36 L60 8 H124 L153 36 V146Z" fill="#173249" stroke="#bca371" strokeWidth="1.2"/>
        <path d="M19 140 V40 L63 15 H121 L146 40 V140" fill="none" stroke="#bca371" strokeWidth=".5" opacity=".5"/>
        <path d="M43 40 L66 24 L86 43 L106 24 L129 40 L122 136 H50Z" fill="#eae4d7"/>
        <path d="M43 40 L63 57 L86 43 L108 57 L129 40 M66 24 L63 57 M106 24 L108 57" fill="none" stroke="#a8b2b1" strokeWidth="1.2"/>
        <path d="M77 46 H95 L90 62 L100 118 L86 132 L72 118 L82 62Z" fill="#28475c" stroke="#18354b"/>
        {[69,85,101,117].map(y=><path key={y} d={`M79 ${y} L94 ${y+6}`} stroke="#baa274" strokeWidth="2"/>)}
        <path d="M106 78 H117 V91 H106" fill="none" stroke="#a8b2b1"/>
        <path d="M107 79 L111 71 L116 79" fill="#bca371"/>
        <path d="M24 153 H142" stroke="#bca371" strokeWidth="1"/>
      </g>
      <g transform={droite} fill="none" stroke="#bca371" strokeWidth="1.2">
        <path d="M12 73 C-5 45 4 15 28 1 M65 73 C82 45 73 15 49 1"/>
        {[15,30,45,60].map(y=><g key={y}><path d={`M10 ${y} q-18 -15 -10 -20 q12 3 10 20 M66 ${y} q18 -15 10 -20 q-12 3 -10 20`}/></g>)}
        <path d="M25 35 C10 14 0 40 38 62 C76 40 65 14 51 35 Q38 16 25 35Z"/>
      </g>
    </>}
    {theme === 'fete-meres' && <>
      <g transform={gauche}>
        <g transform="translate(12 9) rotate(-17 40 120)"><Rameau couleur="#7b8b77"/></g>
        <g transform="translate(80 38) rotate(26 40 120) scale(.8)"><Rameau couleur="#a6ae91"/></g>
        <Fleur x={63} y={80} taille={1.23}/><Fleur x={107} y={109} taille={.94} rose/><Fleur x={94} y={48} taille={.7} rose/>
        <path d="M29 151 Q72 130 127 150 M58 144 Q86 178 98 144" fill="none" stroke="#b89776" strokeWidth="1.4"/>
      </g>
      <g transform={droite}><Rameau couleur="#9aab93"/><Fleur x={27} y={73} taille={.7}/></g>
    </>}
    {theme === 'printemps' && <>
      <g transform={gauche}>
        <path d="M9 160 Q34 119 54 68 Q66 37 108 11 M38 109 Q90 100 135 59 M54 70 Q23 46 18 21" fill="none" stroke="#72806a" strokeWidth="2"/>
        <path d="M41 100 Q4 83 21 79 Q36 79 41 100 M79 98 Q93 69 102 73 Q107 86 79 98 M76 36 Q49 12 55 6 Q72 7 76 36" fill="#91ae83"/>
        <Fleur x={30} y={55} taille={.58} rose/><Fleur x={60} y={71} taille={.72}/><Fleur x={101} y={19} taille={.54} rose/><Fleur x={113} y={77} taille={.58}/>
        <path d="M126 130 Q111 106 103 118 Q109 136 126 130 Q143 101 147 119 Q139 136 126 130" fill="#dbb3b0"/>
        <path d="M125 127 L128 138" stroke="#657d67" strokeWidth="1.4"/>
      </g>
      <g transform={droite}><Rameau couleur="#8baa81"/><Fleur x={44} y={22} taille={.57} rose/></g>
    </>}
    {theme === 'ete' && <>
      <g transform={gauche}>
        <circle cx="74" cy="65" r="32" fill="#dbad62"/>
        <circle cx="74" cy="65" r="41" fill="none" stroke="#bf9659" strokeWidth=".7"/>
        {[0,25,50,75,100,125,150,175].map(a=><path key={a} d="M74 14 V5" transform={`rotate(${a-90} 74 65)`} stroke="#bf9659" strokeWidth="1"/>)}
        <path d="M0 104 Q38 84 80 103 T165 104 V163 H0Z" fill="#b7d1d1"/>
        <path d="M0 123 Q40 106 83 122 T169 123 V163 H0Z" fill="#89b3ba"/>
        <path d="M0 144 Q40 125 86 142 T175 141 V163 H0Z" fill="#4e8794"/>
        <path d="M13 131 Q32 124 54 130 M94 117 Q113 123 135 117 M78 151 Q99 144 123 151" fill="none" stroke="#f6eedb" strokeWidth="1.3"/>
      </g>
      <g transform={droite} fill="none" stroke="#9b7a4e" strokeWidth="1.1"><path d="M34 79 C-35 42 -11 0 13 13 Q34 -13 54 13 C86 3 100 44 34 79Z" fill="#efe1c4"/>{[0,1,2,3,4].map(i=><path key={i} d={`M34 79 Q${-24+i*29} 25 ${4+i*15} 17`}/>)}</g>
    </>}
    {theme === 'automne' && <>
      <g transform={gauche}>
        <path d="M7 162 Q64 106 134 28 M40 130 L27 67 M86 78 L142 77" fill="none" stroke="#8e7654" strokeWidth="1.4"/>
        <Erable x={42} y={115} angle={-38} couleur="#a86c49" taille={.9}/>
        <Erable x={83} y={79} angle={17} couleur="#c29b59" taille={.83}/>
        <Erable x={125} y={39} angle={44} couleur="#bb7c54" taille={.65}/>
        <g transform="translate(122 137) rotate(25)"><ellipse rx="10" ry="15" fill="#b48c59"/><path d="M-12 -4 Q-10 -22 0 -21 Q11 -21 12 -4Z" fill="#7f6849"/><path d="M0 -20 L1 -28" stroke="#7f6849" strokeWidth="2"/></g>
      </g>
      <g transform={droite}><Erable x={30} y={54} angle={-28} couleur="#c29b59" taille={1.1}/></g>
    </>}
    {theme === 'hiver' && <>
      <g transform={gauche}>
        <path d="M0 133 L56 42 L104 111 L138 73 L175 143 V161 H0Z" fill="#b4c9d2"/>
        <path d="M56 42 L78 73 L64 69 L55 79 L45 70 L34 78Z M138 73 L151 96 L137 91 L128 97Z" fill="#f7faf9"/>
        <path d="M0 150 Q63 124 175 149 V165 H0Z" fill="#e9f1f3"/>
        <Sapin x={33} y={154} taille={.9}/><Sapin x={96} y={157} taille={.6}/><Sapin x={14} y={158} taille={.5}/>
        <path d="M111 153 Q142 143 163 151" fill="none" stroke="#91acbd" strokeWidth="1"/>
      </g>
      <g transform={droite} fill="none" stroke="#7594a8" strokeWidth="1.2">{[0,60,120,180,240,300].map(a=><path key={a} transform={`rotate(${a} 35 45)`} d="M35 45 V1 M35 16 L26 7 M35 16 L44 7 M35 29 L22 16 M35 29 L48 16"/>)}</g>
    </>}
  </g>;
}
