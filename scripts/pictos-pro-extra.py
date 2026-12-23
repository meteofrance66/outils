"""Pictos propres au jeu Alertes-meteo-Pro : gouttes, petits flocons et flèches blanches (SVG dessinés ici), panneaux de danger (PNG d'origine).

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

if len(sys.argv) > 1:
    for source, nom in {"verglas": "glissante", "neige": "neige", "inondation": "inondation", "orages": "orages", "vent": "vent", "thermometre": "chaleur", "danger": "attention"}.items():
        shutil.copyfile(Path(sys.argv[1]) / f"{source}.png", SORTIE / f"danger-{nom}.png")
