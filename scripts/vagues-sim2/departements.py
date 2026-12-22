#!/usr/bin/env python3
"""
Départements de chaque maille SIM2, pour les seuils de canicule : ceux des communes dont c'est la maille la plus proche (comme sur le site,
qui prend la maille la plus proche de la commune choisie), dans l'ordre du nombre de communes. Une maille sans commune prend le département
de la commune la plus proche de son centre.

Usage : departements.py COMMUNES.json GRILLE.json SORTIE.json      (COMMUNES : public/geo/communes.json du site)
Sortie : liste, dans l'ordre de la grille, des départements de chaque maille, par exemple ["66"] ou ["11", "66"].
"""
import json
import math
import sys
from collections import Counter

PAS = 0.2  # degrés : cases de recherche


def cases(points):
    """Index des points par case de PAS degrés."""
    idx = {}
    for i, (lat, lon) in enumerate(points):
        idx.setdefault((math.floor(lat / PAS), math.floor(lon / PAS)), []).append(i)
    return idx


def plus_proche(idx, points, lat, lon):
    """Point le plus proche (même mesure que mailleProche sur le site), en élargissant la recherche si besoin."""
    c = math.cos(math.radians(lat))
    a, b = math.floor(lat / PAS), math.floor(lon / PAS)
    for r in range(1, 30):
        meilleur, d_min = None, math.inf
        for da in range(-r, r + 1):
            for db in range(-r, r + 1):
                for i in idx.get((a + da, b + db), ()):
                    d = (points[i][0] - lat) ** 2 + ((points[i][1] - lon) * c) ** 2
                    if d < d_min:
                        meilleur, d_min = i, d
        # Résultat sûr dès qu'il est plus près que le bord de la zone fouillée.
        if meilleur is not None and math.sqrt(d_min) <= (r - 0.5) * PAS * c:
            return meilleur
    raise RuntimeError(f'aucun point près de {lat}, {lon}')


def main():
    communes = json.load(open(sys.argv[1], encoding='utf-8'))
    mailles = [(p[2], p[3]) for p in json.load(open(sys.argv[2]))['points']]
    liste = [(dep, c[1], c[2]) for dep, l in communes.items() for c in l]
    idx_m = cases(mailles)
    par_maille = [Counter() for _ in mailles]
    for dep, lat, lon in liste:
        par_maille[plus_proche(idx_m, mailles, lat, lon)][dep] += 1
    idx_c = cases([(lat, lon) for _, lat, lon in liste])
    pts_c = [(lat, lon) for _, lat, lon in liste]
    sortie, vides, plusieurs = [], 0, 0
    for i, (lat, lon) in enumerate(mailles):
        if par_maille[i]:
            deps = [d for d, _ in par_maille[i].most_common()]
            plusieurs += len(deps) > 1
        else:
            deps = [liste[plus_proche(idx_c, pts_c, lat, lon)][0]]
            vides += 1
        sortie.append(deps)
    json.dump(sortie, open(sys.argv[3], 'w'), separators=(',', ':'))
    print(len(sortie), 'mailles,', vides, 'sans commune,', plusieurs, 'sur plusieurs départements')


if __name__ == '__main__':
    main()
