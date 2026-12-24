"""Pictos propres au jeu Alertes-meteo-Pro : gouttes, petits flocons et flèches blanches (SVG dessinés ici), panneaux de danger (PNG d'origine, et SVG pour ceux qui manquaient).

Usage : python scripts/pictos-pro-extra.py [dossier des panneaux PNG]
Sans dossier, seuls les SVG sont réécrits.
"""
import shutil
import sys
from pathlib import Path

SORTIE = Path("public/pictos-alertes-pro")
GOUTTE = "M0 -13C3.6 -6.6 8 -2.6 8 3.6A8 8 0 0 1 -8 3.6C-8 -2.6 -3.6 -6.6 0 -13Z"
DIRECTIONS = ["n", "ne", "e", "se", "s", "so", "o", "no"]


def svg(nom, label, corps):
    (SORTIE / f"{nom}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="{label}">{corps}</svg>\n',
        encoding="utf-8",
    )


def goutte(x, y, e):
    return (
        f'<g transform="translate({x} {y}) scale({e})"><path d="{GOUTTE}" fill="#c9e9ff" stroke="#3f86c4" stroke-width="{1.6 / e:.2f}" stroke-linejoin="round"/>'
        '<path d="M-4.4 4.2A4.6 4.6 0 0 0 -1 8" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/></g>'
    )


def petit(corps, e=0.6):
    """Dessin réduit au centre du cadre : ces pictos doivent rester discrets à côté des nuages et des soleils."""
    return f'<g transform="translate({32 - 32 * e:.1f} {32 - 32 * e:.1f}) scale({e})">{corps}</g>'


svg("goutte", "Goutte", petit(goutte(32, 35, 1.9)))
svg("gouttes-2", "Deux gouttes", petit(goutte(20, 27, 1.35) + goutte(44, 41, 1.35)))
svg("gouttes-3", "Trois gouttes", petit(goutte(32, 19, 1.15) + goutte(16, 45, 1.15) + goutte(48, 45, 1.15)))


def flocon(x, y, r):
    """Petit flocon blanc à six branches ; liseré bleu fin pour rester lisible sur un fond clair."""
    d = "".join(f"M{-r * c:.2f} {-r * s:.2f}L{r * c:.2f} {r * s:.2f}" for c, s in ((0.259, 0.966), (0.966, 0.259), (0.707, -0.707)))
    trait = f'<path d="{d}" fill="none" stroke-linecap="round" transform="translate({x} {y})"'
    return f'{trait} stroke="#3f86c4" stroke-width="{r * 0.36 + 2.4:.2f}"/>{trait} stroke="#ffffff" stroke-width="{r * 0.36:.2f}"/>'


svg("flocon", "Petit flocon", petit(flocon(32, 32, 20)))
svg("flocons-2", "Deux petits flocons", petit(flocon(19, 22, 12.5) + flocon(45, 42, 12.5)))
svg("flocons-3", "Trois petits flocons", petit(flocon(32, 17, 11) + flocon(16, 45, 11) + flocon(48, 45, 11)))
FLECHE = '<path d="M32 4L48 25H38.5V59H25.5V25H16Z" fill="#ffffff" stroke="#000000" stroke-width="3.4" stroke-linejoin="miter"/>'
for i, d in enumerate(DIRECTIONS):
    svg(f"fleche-{d}", f"Flèche blanche {d.upper()}", f'<g transform="rotate({i * 45} 32 32)">{FLECHE}</g>')

# Panneaux de danger dessinés ici, au format et dans le style des panneaux d'origine (285 × 272, triangle blanc et rouge, étiquette dessous).
NUAGE = '<path d="M104 146a17 17 0 0 1 3-33.700a25 25 0 0 1 47-6.500a20.500 20.500 0 0 1 21 40.200Z"/>'
THERMO = '<path d="M{x} 108a8.500 8.500 0 0 1 17 0v52a16 16 0 1 1 -17 0Z" fill="#fff" stroke="#000" stroke-width="5"/><circle cx="{c}" cy="173" r="9.500" fill="{f}"/><path d="M{c} {h}V170" stroke="{f}" stroke-width="7" stroke-linecap="round"/>'


def thermo(x, couleur, haut):
    return THERMO.replace("{x}", str(x)).replace("{c}", str(x + 8.5)).replace("{f}", couleur).replace("{h}", str(haut))


def etoile(x, y, r, e=5):
    """Flocon noir à six branches avec barbules."""
    b = f"M0 0V{-r}M{-r * 0.3:.1f} {-r * 0.92:.1f}L0 {-r * 0.62:.1f}L{r * 0.3:.1f} {-r * 0.92:.1f}"
    return f'<g transform="translate({x} {y})" fill="none" stroke="#000" stroke-width="{e}">' + "".join(f'<path d="{b}" transform="rotate({k * 60})"/>' for k in range(6)) + "</g>"


def ronds(points, r):
    return "".join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x, y in points)


def traits(d, e=8):
    return f'<path d="{d}" fill="none" stroke="#000" stroke-width="{e}" stroke-linecap="round" stroke-linejoin="round"/>'


def reduit(corps, e=0.86):
    return f'<g transform="translate({138 - 138 * e:.1f} {164 - 158 * e:.1f}) scale({e})">{corps}</g>'


VAGUES = "q9 -9 18 0t18 0t18 0t18 0t18 0"
VOITURE = '<path d="M108 141L115 119Q117 113 123 113H153Q159 113 161 119L168 141Q173 143 173 149V167H165V173H153V167H123V173H111V167H103V149Q103 143 108 141ZM116 139H160L155 122Q154 120 152 120H124Q122 120 121 122ZM114 156A5 5 0 1 0 114 146A5 5 0 0 0 114 156ZM162 156A5 5 0 1 0 162 146A5 5 0 0 0 162 156Z" fill-rule="evenodd"/>'
PANNEAUX = {
    # Voiture dont le bas se perd dans des nappes de brouillard.
    "brouillard": ("BROUILLARD", f'<g transform="translate(0 -8)">{VOITURE}</g>' + '<path d="M70 158H206V206H70Z" fill="#fff"/>' + traits("M92 160H128M141 160H186M84 175H150M163 175H194M80 190H112M125 190H196", 7)),
    "verglas": ("VERGLAS", etoile(138, 129, 34, 6) + traits("M88 178H188M100 191H124M138 191H178", 6)),
    "pluie": ("FORTES PLUIES", reduit(NUAGE + traits("M108 158L100 180M126 158L112 194M144 158L130 194M162 158L148 194M178 158L170 180", 6))),
    "grele": ("GRÊLE", reduit(NUAGE + ronds([(106, 164), (128, 164), (150, 164), (172, 164), (95, 185), (117, 185), (139, 185), (161, 185), (183, 185)], 6.5))),
    "crue": ("CRUE", '<path d="M138 94L182 130H171V160H105V130H94ZM129 134V148H147V134Z" fill-rule="evenodd"/>' + '<path d="M80 160H196V200H80Z" fill="#fff"/>' + traits(f"M93 166{VAGUES}M84 181q9 -9 18 0t18 0t18 0t18 0t18 0t18 0", 7)),
    "vagues": ("VAGUES", '<path d="M82 196C82 150 104 112 144 108C166 106 182 120 182 138C174 128 160 128 154 137C146 149 156 168 194 176V196Z"/>' + '<path d="M102 184C108 158 120 138 138 128M124 184C124 168 128 158 134 150" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'),
    "avalanche": ("AVALANCHE", '<path d="M72 200L142 94L156 116L144 126L150 140L134 150L140 164L122 172L126 184L108 200Z"/>' + ronds([(160, 138), (172, 164)], 9) + ronds([(152, 162), (184, 186)], 7) + ronds([(142, 184), (162, 188)], 9.5) + ronds([(170, 146)], 4)),
    "eboulement": ("ÉBOULEMENT", '<path d="M76 200V150L92 146L98 130L114 128L122 108L138 104V122L130 134L134 148L120 158L124 176L110 184V200Z"/><path d="M152 118L164 114L172 124L166 136L153 133ZM160 150L176 146L184 160L174 172L158 166ZM132 180L146 172L158 182L154 198H134Z"/><path d="M170 184L182 180L192 190L188 199H172Z"/>'),
    "tornade": ("TORNADE", traits("M110 116H166M106 129H172M114 142H168M122 155H160M128 168H154M133 181H148M137 193H142", 8)),
    "feux": ("FEUX DE FORÊT", '<path d="M140 92C146 114 178 128 178 162C178 184 161 199 138 199C115 199 98 184 98 163C98 148 106 139 112 130C115 139 119 143 124 145C122 124 128 106 140 92Z"/><path d="M140 146C143 158 156 163 156 177C156 187 148 193 138 193C128 193 120 187 120 177C120 169 125 165 128 160C130 164 132 166 135 167C134 159 136 152 140 146Z" fill="#fff"/>'),
    "canicule": ("CANICULE", thermo(108, "#cc0000", 108) + '<circle cx="160" cy="146" r="13"/>' + traits("M160 122V117M160 170V175M184 146H179M177 129L174 132M177 163L174 160", 5)),
    "froid": ("GRAND FROID", thermo(108, "#1d63c4", 150) + etoile(161, 150, 23, 5)),
    "arbre": ("CHUTE D’ARBRES", '<g transform="translate(-9 0) rotate(38 122 192) translate(17 27) scale(.86)"><path d="M117 194V170H127V194Z"/><path d="M122 92L142 122H133L150 147H139L156 174H88L105 147H94L111 122H102Z"/></g>' + traits("M84 198H192", 6)),
}
for nom, (texte, dessin) in PANNEAUX.items():
    ecrit = len(texte) * 13.2
    large = max(96, ecrit + 24)
    triangle = '<path d="M138 {a}L{g} {b}H{d}Z" fill="{c}" stroke="{c}" stroke-width="{e}" stroke-linejoin="round"/>'
    fond = triangle.format(a=43, g=42, d=234, b=209, c="#fff", e=44) + f'<rect x="{138 - large / 2:.1f}" y="215" width="{large:.1f}" height="40" rx="10" fill="#fff"/>'
    (SORTIE / f"danger-{nom}.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 285 272" width="285" height="272" role="img" aria-label="Danger : {texte.lower()}">'
        '<defs><filter id="o" filterUnits="userSpaceOnUse" x="0" y="0" width="285" height="272"><feDropShadow dx="3" dy="4" stdDeviation="4" flood-color="#000" flood-opacity=".42"/></filter></defs>'
        f'<g filter="url(#o)">{fond}</g>'
        + triangle.format(a=55, g=53.5, d=222.5, b=204, c="#cc0000", e=34)
        + triangle.format(a=55, g=53.5, d=222.5, b=204, c="#fff", e=16)
        + dessin
        + f'<text x="138" y="245" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="17.5" textLength="{ecrit:.1f}" fill="#000">{texte}</text></svg>\n',
        encoding="utf-8",
    )

if len(sys.argv) > 1:
    for source, nom in {"verglas": "glissante", "neige": "neige", "inondation": "inondation", "orages": "orages", "vent": "vent", "thermometre": "chaleur", "danger": "attention"}.items():
        shutil.copyfile(Path(sys.argv[1]) / f"{source}.png", SORTIE / f"danger-{nom}.png")
