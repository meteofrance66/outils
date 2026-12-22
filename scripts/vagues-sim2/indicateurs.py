#!/usr/bin/env python3
"""
Gelées, nuits tropicales, fortes chaleurs, canicules et températures extrêmes de chaque maille SIM2 (8 km), année par année, à partir des
températures quotidiennes écrites par extraire.py : moyenne (t), minimale (tn) et maximale (tx) de la journée, en dixièmes de °C (Safran :
minimum et maximum des températures horaires).

Pour chaque année depuis 1959 (1958 commence en août), la dernière pouvant être incomplète :
  gel   jours de gel : minimale de 0°C ou moins          gel5  dont minimale de −5°C ou moins
  sd    jours sans dégel : maximale de 0°C ou moins
  nt    nuits tropicales : minimale de 20°C ou plus
  c30   jours de forte chaleur : maximale de 30°C ou plus  c35   dont 35°C ou plus
  tx    plus haute maximale de l'année et son jour (1 = 1er janvier)     tn  plus basse minimale et son jour
  tm    moyenne de l'année (dixièmes de °C)
Canicule, avec les seuils d'alerte de chaque département de la maille (seuils-canicule.json, départements de departements.json) : un jour
est en canicule s'il fait partie d'au moins trois jours de suite dont la moyenne des minimales atteint le seuil IBMn et celle des maximales
le seuil IBMx. Une entrée par couple de seuils : départements, seuils, jours de canicule de chaque année, et épisodes
[premier jour depuis le 1/1/1958, durée, plus haute IBMx, plus haute IBMn] (dixièmes de °C).

Sorties dans SORTIE : index.json et m/<maille>.json
  {"gel": [...], "gel5": [...], "sd": [...], "nt": [...], "c30": [...], "c35": [...], "tx": [[v, j], ...], "tn": [[v, j], ...], "tm": [...],
   "can": [{"d": ["75", "94"], "s": [21, 31], "j": [...], "e": [[...], ...]}]}      une valeur par année (null si elle manque)

Usage : indicateurs.py DOSSIER_TEMPERATURES GRILLE.json DEPARTEMENTS.json SEUILS.json SORTIE [MAILLE ...]
        (avec des mailles : affiche leurs indicateurs sans rien écrire)
"""
import array
import datetime as dt
import gzip
import json
import os
import sys
from multiprocessing import get_context

VIDE = -32768
ORIGINE = dt.date(1958, 1, 1)
PREMIERE = 1959

# Données partagées avec les processus de calcul (fixées par preparer avant leur création).
SOURCE = None
N = 0
COUPLES = []  # pour chaque maille : liste de (IBMn, IBMx) en °C
MAILLES = []  # mailles calculées : toutes, ou celles demandées pour un essai


def lire(nom, a):
    with gzip.open(os.path.join(SOURCE, f'{nom}-{a}.bin.gz')) as g:
        x = array.array('h')
        x.frombytes(g.read())
    assert len(x) % N == 0, (nom, a)
    return x


def canicule(sn, sx, ibmn, ibmx, j0):
    """Jours de canicule de l'année et épisodes, pour un couple de seuils (°C). `j0` : 1er janvier, en jours depuis le 1/1/1958."""
    # Sommes sur trois jours, en dixièmes : le seuil (°C) devient 3 × 10 × seuil.
    s_n, s_x = 30 * ibmn, 30 * ibmx
    marque = bytearray(len(sx))
    fenetres = []
    for d in range(len(sx) - 2):
        x3 = sx[d] + sx[d + 1] + sx[d + 2]
        if x3 < s_x:
            continue
        n3 = sn[d] + sn[d + 1] + sn[d + 2]
        if n3 < s_n:
            continue
        marque[d] = marque[d + 1] = marque[d + 2] = 1
        fenetres.append((d, x3, n3))
    if not fenetres:
        return 0, []
    episodes = []
    d = 0
    while d < len(marque):
        if not marque[d]:
            d += 1
            continue
        f = d
        while f < len(marque) and marque[f]:
            f += 1
        dedans = [w for w in fenetres if d <= w[0] and w[0] + 2 < f]
        episodes.append([j0 + d, f - d, round(max(w[1] for w in dedans) / 3), round(max(w[2] for w in dedans) / 3)])
        d = f
    return sum(marque), episodes


CHAMPS = ('gel', 'gel5', 'sd', 'nt', 'c30', 'c35', 'tx', 'tn', 'tm', 'can')


def annee(a):
    """Indicateurs de toutes les mailles pour l'année `a`, un tuple par maille dans l'ordre de CHAMPS (moins de mémoire qu'un dict)."""
    t, tn, tx = lire('t', a), lire('tn', a), lire('tx', a)
    j0 = (dt.date(a, 1, 1) - ORIGINE).days
    sortie = []
    for m in MAILLES:
        sn, sx, st = tn[m::N], tx[m::N], t[m::N]
        vn = [v for v in sn if v != VIDE]
        vx = [v for v in sx if v != VIDE]
        vt = [v for v in st if v != VIDE]
        haut = max(vx) if vx else None
        bas = min(vn) if vn else None
        sortie.append((
            sum(1 for v in vn if v <= 0),
            sum(1 for v in vn if v <= -50),
            sum(1 for v in vx if v <= 0),
            sum(1 for v in vn if v >= 200),
            sum(1 for v in vx if v >= 300),
            sum(1 for v in vx if v >= 350),
            None if haut is None else (haut, sx.index(haut) + 1),
            None if bas is None else (bas, sn.index(bas) + 1),
            round(sum(vt) / len(vt)) if vt else None,
            tuple(canicule(sn, sx, ibmn, ibmx, j0) for ibmn, ibmx in COUPLES[m]),
        ))
    return a, len(t) // N, sortie


def main():
    global SOURCE, N, COUPLES, MAILLES
    SOURCE = sys.argv[1]
    grille = json.load(open(sys.argv[2]))
    deps = json.load(open(sys.argv[3]))
    seuils = json.load(open(sys.argv[4], encoding='utf-8'))
    sortie = sys.argv[5]
    demandees = [int(m) for m in sys.argv[6:]]
    N = len(grille['points'])
    assert len(deps) == N
    # Couples de seuils de chaque maille, avec leurs départements (deux départements aux mêmes seuils partagent le calcul).
    groupes = []
    for liste in deps:
        g = {}
        for d in liste:
            g.setdefault(tuple(seuils['seuils'][d][:2]), []).append(d)
        groupes.append(g)
    COUPLES = [list(g) for g in groupes]
    MAILLES = demandees or list(range(N))
    annees = []
    a = PREMIERE
    while os.path.exists(os.path.join(SOURCE, f'jours-{a}.json')):
        annees.append(a)
        a += 1
    fin = json.load(open(os.path.join(SOURCE, f'jours-{annees[-1]}.json')))['fin']
    print('années', annees[0], 'à', annees[-1], 'fin', fin, flush=True)
    # « fork » : les processus héritent de SOURCE, N et COUPLES.
    with get_context('fork').Pool(int(os.environ.get('PROCESSUS', '4'))) as pool:
        resultats = sorted(pool.imap_unordered(annee, annees), key=lambda r: r[0])
    for (a, jours, _), b in zip(resultats, annees):
        assert a == b
        complete = jours == (dt.date(a + 1, 1, 1) - dt.date(a, 1, 1)).days
        assert complete or a == annees[-1], f'{a} : {jours} jours'
    if not demandees:
        os.makedirs(os.path.join(sortie, 'm'), exist_ok=True)
    for k_m, m in enumerate(MAILLES):
        par_an = [r[2][k_m] for r in resultats]
        x = {k: [p[i] for p in par_an] for i, k in enumerate(CHAMPS[:-1])}
        x['can'] = [
            {'d': groupes[m][c], 's': list(c), 'j': [p[-1][k][0] for p in par_an], 'e': [e for p in par_an for e in p[-1][k][1]]}
            for k, c in enumerate(COUPLES[m])
        ]
        if demandees:
            print('maille', m, grille['points'][m], json.dumps(x, separators=(',', ':')))
            continue
        chemin = os.path.join(sortie, 'm', f'{m}.json')
        with open(chemin + '.tmp', 'w') as g:
            json.dump(x, g, separators=(',', ':'))
        os.replace(chemin + '.tmp', chemin)
    if demandees:
        return
    with open(os.path.join(sortie, 'grille.json'), 'w') as g:
        json.dump(grille, g, separators=(',', ':'))
    with open(os.path.join(sortie, 'index.json'), 'w') as g:
        json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'debut': f'{PREMIERE}-01-01', 'fin': fin, 'mailles': N,
                   'seuils_canicule': seuils['source']}, g, ensure_ascii=False)
    print('indicateurs écrits :', N, 'mailles', flush=True)


if __name__ == '__main__':
    main()
