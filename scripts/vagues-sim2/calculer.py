#!/usr/bin/env python3
"""
Vagues de chaleur et de froid de chaque maille SIM2 (8 km), à partir des températures moyennes quotidiennes écrites par extraire.py.

Méthode adaptée d'Ouzeau, Soubeyroux et al. (Climate Services, 2016), avec les seuils du lieu : centiles de la température moyenne
quotidienne de tous les jours de 1976 à 2005.
  Chaleur : la vague commence au premier jour au-dessus du seuil de début (97,5 %) et finit quand la température repasse sous ce seuil trois
  jours de suite, ou un seul jour sous le seuil de fin (95 %). Elle est retenue si elle dure au moins trois jours et si un jour au moins
  atteint le seuil de pic (99,5 %).
  Froid : même règle, à l'envers (2,5 %, 5 % et 0,5 %).
  Sévérité : somme, sur les jours de la vague, des écarts au seuil de début (°C·jours), les jours repassés en deçà comptant zéro.

Sorties dans SORTIE : index.json, grille.json et m/<maille>.json
  { "c": [fin, début, pic], "f": [fin, début, pic], "v": [[0 chaleur | 1 froid, premier jour depuis le 1/1/1958, durée, extrême, sévérité], ...] }
  (seuils et extrême en dixièmes de °C, sévérité en dixièmes de °C·jour)

Usage : calculer.py DOSSIER_TEMPERATURES GRILLE.json SORTIE [MAILLE ...]   (avec des mailles : affiche leurs vagues sans rien écrire)
"""
import array
import datetime as dt
import gzip
import json
import os
import sys

VIDE = -32768
ORIGINE = dt.date(1958, 1, 1)
REF = (1976, 2005)


def centile(tri, p):
    """Interpolation linéaire entre les deux rangs voisins."""
    r = (len(tri) - 1) * p / 100
    a = int(r)
    b = min(a + 1, len(tri) - 1)
    return tri[a] + (tri[b] - tri[a]) * (r - a)


def vagues(t, debut, fin, pic, signe):
    """Vagues d'une série ; `signe` -1 pour le froid (la série et les seuils sont alors retournés)."""
    s, e, p = signe * debut, signe * fin, signe * pic
    sortie = []
    i, n = 0, len(t)
    while i < n:
        v = t[i]
        if v == VIDE or signe * v < s:
            i += 1
            continue
        a = dernier = i
        haut, somme, sous = signe * v, signe * v - s, 0
        j = i + 1
        while j < n:
            v = t[j]
            if v == VIDE:
                break
            v *= signe
            if v >= s:
                dernier, sous = j, 0
                haut = max(haut, v)
                somme += v - s
            else:
                sous += 1
                if v < e or sous == 3:
                    break
            j += 1
        if dernier - a >= 2 and haut >= p:
            sortie.append((a, dernier - a + 1, signe * haut, round(somme)))
        i = max(j, dernier + 1)
    return sortie


def main():
    source, grille, sortie = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
    demandees = [int(m) for m in sys.argv[4:]]
    n = len(grille['points'])
    annees = []
    a = 1958
    while os.path.exists(os.path.join(source, f'jours-{a}.json')):
        with gzip.open(os.path.join(source, f't-{a}.bin.gz')) as g:
            x = array.array('h')
            x.frombytes(g.read())
        assert len(x) % n == 0, a
        if os.path.exists(os.path.join(source, f'jours-{a + 1}.json')):
            attendus = (dt.date(a + 1, 1, 1) - dt.date(a, 1, 1)).days
            assert len(x) // n == attendus, f'{a} : {len(x) // n} jours'
        annees.append((a, x))
        a += 1
    jours = sum(len(x) for _, x in annees) // n
    fin = ORIGINE + dt.timedelta(days=jours - 1)
    premier = json.load(open(os.path.join(source, 'jours-1958.json')))['premier']
    print('de', premier, 'à', fin, jours, 'jours', flush=True)
    if not demandees:
        os.makedirs(os.path.join(sortie, 'm'), exist_ok=True)
    total = [0, 0]
    for m in demandees or range(n):
        t = array.array('h')
        ref = []
        for a, x in annees:
            s = x[m::n]
            t.extend(s)
            if REF[0] <= a <= REF[1]:
                ref.extend(v for v in s if v != VIDE)
        ref.sort()
        chaud = [centile(ref, p) for p in (95, 97.5, 99.5)]
        froid = [centile(ref, p) for p in (5, 2.5, 0.5)]
        liste = [(0, *v) for v in vagues(t, chaud[1], chaud[0], chaud[2], 1)] + [(1, *v) for v in vagues(t, froid[1], froid[0], froid[2], -1)]
        liste.sort(key=lambda v: v[1])
        for v in liste:
            total[v[0]] += 1
        if demandees:
            print('maille', m, grille['points'][m], 'chaud', chaud, 'froid', froid, 'vagues', sum(1 for v in liste if not v[0]), sum(1 for v in liste if v[0]))
            for v in sorted(liste, key=lambda v: -v[4])[:14]:
                d = ORIGINE + dt.timedelta(days=v[1])
                print('  ', 'froid ' if v[0] else 'chaud ', d, d + dt.timedelta(days=v[2] - 1), v[2], 'j', v[3] / 10, '°C', v[4] / 10, '°C.j')
            continue
        chemin = os.path.join(sortie, 'm', f'{m}.json')
        with open(chemin + '.tmp', 'w') as g:
            json.dump({'c': [round(q) for q in chaud], 'f': [round(q) for q in froid], 'v': liste}, g, separators=(',', ':'))
        os.replace(chemin + '.tmp', chemin)
    if demandees:
        return
    with open(os.path.join(sortie, 'grille.json'), 'w') as g:
        json.dump(grille, g, separators=(',', ':'))
    with open(os.path.join(sortie, 'index.json'), 'w') as g:
        json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'debut': f'{premier[:4]}-{premier[4:6]}-{premier[6:]}', 'fin': fin.isoformat(), 'mailles': n,
                   'reference': list(REF), 'chaleur': total[0], 'froid': total[1]}, g)
    print('vagues de chaleur', total[0], 'de froid', total[1])


if __name__ == '__main__':
    main()
