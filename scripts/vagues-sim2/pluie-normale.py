#!/usr/bin/env python3
"""
Pluie par rapport à la normale (Actu, « Pluie / normale »), pour chaque maille SIM2 de 8 km, à partir des précipitations quotidiennes écrites
par extraire.py (rr, pluie + neige, dixièmes de mm).

La normale d'une période est la moyenne 1991-2020 des mêmes dates du calendrier : il suffit d'additionner la moyenne de chaque jour.
Sorties dans SORTIE (une ligne de 9892 valeurs par jour, dans l'ordre de grille.json, petit-boutiste) :
  normales.bin.gz   366 jours, du 1er janvier au 31 décembre (29 février compris, moyenne des années bissextiles) : centièmes de mm, 16 bits sans signe
  jours.bin.gz      les JOURS derniers jours : dixièmes de mm, 16 bits signés
  grille.json       pour chaque maille : [Lambert II étendu x, y (hm), latitude, longitude, [départements]]
  index.json        premier et dernier jours de jours.bin.gz, écrit en dernier

Usage : pluie-normale.py DOSSIER GRILLE.json DEPARTEMENTS.json SORTIE
"""
import array
import datetime as dt
import gzip
import json
import operator
import os
import sys

VIDE = -32768
REFERENCE = (1991, 2020)
JOURS = 400


def lignes(dossier, a, n):
    """Pluie de chaque jour de l'année : (date, valeurs des mailles)."""
    with gzip.open(os.path.join(dossier, f'rr-{a}.bin.gz')) as g:
        x = array.array('h')
        x.frombytes(g.read())
    assert len(x) % n == 0, a
    return [(dt.date(a, 1, 1) + dt.timedelta(days=d), x[d * n:(d + 1) * n]) for d in range(len(x) // n)]


def ecrire(chemin, octets):
    with gzip.open(chemin + '.tmp', 'wb', compresslevel=9) as g:
        g.write(octets)
    os.replace(chemin + '.tmp', chemin)


def normales(dossier, n):
    cles = [(dt.date(2020, 1, 1) + dt.timedelta(days=d)).strftime('%m-%d') for d in range(366)]
    sommes = {c: ([0] * n, 0) for c in cles}
    for a in range(REFERENCE[0], REFERENCE[1] + 1):
        annee = lignes(dossier, a, n)
        assert annee[-1][0] == dt.date(a, 12, 31), f'{a} incomplète'
        for jour, v in annee:
            assert min(v) >= 0, f'{jour} : valeur absente'
            s, k = sommes[jour.strftime('%m-%d')]
            sommes[jour.strftime('%m-%d')] = (list(map(operator.add, s, v)), k + 1)
    sortie = array.array('H')
    for c in cles:
        s, k = sommes[c]
        assert k in (7, 8, 30), (c, k)
        sortie.extend(round(x * 10 / k) for x in s)
    return sortie.tobytes()


def main():
    dossier, grille, departements, sortie = sys.argv[1:5]
    points = json.load(open(grille))['points']
    deps = json.load(open(departements))
    n = len(points)
    assert len(deps) == n
    os.makedirs(sortie, exist_ok=True)
    chemin = os.path.join(sortie, 'normales.bin.gz')
    # La période de référence ne change pas : un seul calcul.
    if not os.path.exists(chemin):
        ecrire(chemin, normales(dossier, n))
    courante = max(a for a in range(2020, dt.date.today().year + 1) if os.path.exists(os.path.join(dossier, f'rr-{a}.bin.gz')))
    jours = [j for a in range(courante - 1 - JOURS // 365, courante + 1) if os.path.exists(os.path.join(dossier, f'rr-{a}.bin.gz')) for j in lignes(dossier, a, n)][-JOURS:]
    assert all((b[0] - a[0]).days == 1 for a, b in zip(jours, jours[1:])), 'jours qui ne se suivent pas'
    assert all(min(v) >= 0 for _, v in jours), 'valeur absente'
    ecrire(os.path.join(sortie, 'jours.bin.gz'), b''.join(v.tobytes() for _, v in jours))
    json.dump({'points': [[*p, d] for p, d in zip(points, deps)]}, open(os.path.join(sortie, 'grille.json'), 'w'), separators=(',', ':'))
    json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'debut': jours[0][0].isoformat(), 'fin': jours[-1][0].isoformat(), 'mailles': n, 'reference': '%d-%d' % REFERENCE},
              open(os.path.join(sortie, 'index.json'), 'w'))
    print('pluie et normale écrites :', jours[0][0], jours[-1][0], flush=True)


if __name__ == '__main__':
    main()
