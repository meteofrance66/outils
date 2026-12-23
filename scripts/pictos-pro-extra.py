"""Pictos propres au jeu Alertes-meteo-Pro : gouttes et flèches blanches (SVG dessinés ici), panneaux de danger (PNG d'origine).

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


svg("goutte", "Goutte", goutte(32, 35, 1.9))
svg("gouttes-2", "Deux gouttes", goutte(20, 27, 1.35) + goutte(44, 41, 1.35))
svg("gouttes-3", "Trois gouttes", goutte(32, 19, 1.15) + goutte(16, 45, 1.15) + goutte(48, 45, 1.15))
FLECHE = '<path d="M32 4L48 25H38.5V59H25.5V25H16Z" fill="#ffffff" stroke="#000000" stroke-width="3.4" stroke-linejoin="miter"/>'
for i, d in enumerate(DIRECTIONS):
    svg(f"fleche-{d}", f"Flèche blanche {d.upper()}", f'<g transform="rotate({i * 45} 32 32)">{FLECHE}</g>')

if len(sys.argv) > 1:
    for source, nom in {"verglas": "glissante", "neige": "neige", "inondation": "inondation", "orages": "orages", "vent": "vent", "thermometre": "chaleur", "danger": "attention"}.items():
        shutil.copyfile(Path(sys.argv[1]) / f"{source}.png", SORTIE / f"danger-{nom}.png")
