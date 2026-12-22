#!/usr/bin/env python3
"""
Précipitations et sécheresses de chaque maille SIM2 (8 km), année par année, à partir des valeurs quotidiennes écrites par extraire.py :
précipitations (rr, pluie + neige, dixièmes de mm), indice d'humidité des sols (swi, millièmes) et évapotranspiration potentielle (etp,
dixièmes de mm).

Pour chaque année depuis 1959 (1958 commence en août), la dernière pouvant être incomplète :
  rr    cumul de l'année (dixièmes de mm)              etp   cumul de l'évapotranspiration potentielle (dixièmes de mm)
  j1    jours de pluie : 1 mm ou plus                   j20, j50, j100   jours de 20, 50 et 100 mm ou plus
  rx    jour le plus arrosé : [cumul, jour] (1 = 1er janvier)
  sec   plus longue suite de jours à moins de 1 mm, dans l'année : [durée, dernier jour]
  swi   humidité moyenne des sols (millièmes)
  ss    jours de sol sec : humidité sous le 1er décile des jours du même mois en 1991-2020 (un jour sur dix de la période de référence)
  ssl   plus longue suite de jours de sol sec, dans l'année
et, une fois pour toutes, ref : les douze déciles mensuels de la maille (millièmes).

Sorties dans SORTIE : index.json et m/<maille>.json
  {"rr": [...], "etp": [...], "j1": [...], "j20": [...], "j50": [...], "j100": [...], "rx": [[v, j], ...], "sec": [[n, j], ...],
   "swi": [...], "ss": [...], "ssl": [...], "ref": [12 valeurs]}      une valeur par année (null si elle manque)

Usage : precipitations.py DOSSIER GRILLE.json SORTIE [MAILLE ...]     (avec des mailles : affiche leurs indicateurs sans rien écrire)
"""
import array
import datetime as dt
import gzip
import json
import os
import sys
from multiprocessing import get_context

VIDE = -32768
PREMIERE = 1959
REFERENCE = (1991, 2020)

# Données partagées avec les processus de calcul (fixées avant leur création).
SOURCE = None
N = 0
DECILES = []  # pour chaque maille : 12 déciles mensuels de l'humidité des sols (millièmes), None sans données
MAILLES = []


def lire(nom, a):
    with gzip.open(os.path.join(SOURCE, f'{nom}-{a}.bin.gz')) as g:
        x = array.array('h')
        x.frombytes(g.read())
    assert len(x) % N == 0, (nom, a)
    return x


def mois_des_jours(a, n):
    return bytes((dt.date(a, 1, 1) + dt.timedelta(days=d)).month - 1 for d in range(n))


def deciles():
    """Premier décile de l'humidité des sols, par maille et par mois, sur tous les jours de la période de référence."""
    valeurs = [[array.array('h') for _ in range(12)] for _ in range(N)]
    for a in range(REFERENCE[0], REFERENCE[1] + 1):
        swi = lire('swi', a)
        n = len(swi) // N
        assert n == (dt.date(a + 1, 1, 1) - dt.date(a, 1, 1)).days, f'{a} incomplète'
        mois = mois_des_jours(a, n)
        bornes = [mois.index(k) for k in range(12)] + [n]
        for m in range(N):
            s = swi[m::N]
            for k in range(12):
                valeurs[m][k].extend(v for v in s[bornes[k]:bornes[k + 1]] if v != VIDE)
    sortie = []
    for m in range(N):
        d = []
        for k in range(12):
            v = sorted(valeurs[m][k])
            d.append(v[len(v) // 10] if len(v) >= 300 else None)
        sortie.append(d)
        valeurs[m] = None
    return sortie


def plus_longue(drapeaux):
    """Plus longue suite de jours vrais : (durée, dernier jour, 1 = 1er janvier)."""
    meilleure, fin, n = 0, 0, 0
    for d, x in enumerate(drapeaux):
        n = n + 1 if x else 0
        if n > meilleure:
            meilleure, fin = n, d + 1
    return meilleure, fin


CHAMPS = ('rr', 'etp', 'j1', 'j20', 'j50', 'j100', 'rx', 'sec', 'swi', 'ss', 'ssl')


def annee(a):
    """Indicateurs de toutes les mailles pour l'année `a`, un tuple par maille dans l'ordre de CHAMPS."""
    rr, swi, etp = lire('rr', a), lire('swi', a), lire('etp', a)
    n = len(rr) // N
    mois = mois_des_jours(a, n)
    sortie = []
    for m in MAILLES:
        sr, ss_, se = rr[m::N], swi[m::N], etp[m::N]
        vr = [v for v in sr if v != VIDE]
        if not vr:
            sortie.append((None,) * len(CHAMPS))
            continue
        haut = max(vr)
        vs = [v for v in ss_ if v != VIDE]
        ve = [v for v in se if v != VIDE]
        dec = DECILES[m]
        sec_sol = [v != VIDE and dec[mois[d]] is not None and v < dec[mois[d]] for d, v in enumerate(ss_)]
        sortie.append((
            sum(vr),
            sum(ve) if ve else None,
            sum(1 for v in vr if v >= 10),
            sum(1 for v in vr if v >= 200),
            sum(1 for v in vr if v >= 500),
            sum(1 for v in vr if v >= 1000),
            (haut, sr.index(haut) + 1),
            plus_longue([v != VIDE and v < 10 for v in sr]),
            round(sum(vs) / len(vs)) if vs else None,
            sum(sec_sol) if all(x is not None for x in dec) else None,
            plus_longue(sec_sol)[0] if all(x is not None for x in dec) else None,
        ))
    return a, n, sortie


def main():
    global SOURCE, N, DECILES, MAILLES
    SOURCE = sys.argv[1]
    grille = json.load(open(sys.argv[2]))
    sortie = sys.argv[3]
    demandees = [int(m) for m in sys.argv[4:]]
    N = len(grille['points'])
    MAILLES = demandees or list(range(N))
    annees = []
    a = PREMIERE
    while all(os.path.exists(os.path.join(SOURCE, f'{x}-{a}.bin.gz')) for x in ('rr', 'swi', 'etp')) and os.path.exists(os.path.join(SOURCE, f'jours-{a}.json')):
        annees.append(a)
        a += 1
    assert annees and annees[-1] >= REFERENCE[1], 'années de référence absentes'
    fin = json.load(open(os.path.join(SOURCE, f'jours-{annees[-1]}.json')))['fin']
    print('années', annees[0], 'à', annees[-1], 'fin', fin, flush=True)
    DECILES = deciles()
    print('déciles de référence calculés', flush=True)
    # « fork » : les processus héritent de SOURCE, N, DECILES et MAILLES.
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
        x = {k: [p[i] for p in par_an] for i, k in enumerate(CHAMPS)}
        x['ref'] = DECILES[m]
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
                   'reference': f'{REFERENCE[0]}-{REFERENCE[1]}'}, g, ensure_ascii=False)
    print('indicateurs écrits :', N, 'mailles', flush=True)


if __name__ == '__main__':
    main()
