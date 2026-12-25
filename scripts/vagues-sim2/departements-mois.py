#!/usr/bin/env python3
"""
Bilan d'un département (Actu, Studio Presse) : pluie, température et humidité des sols moyennes de chaque département, mois par mois depuis 1959,
d'après les fichiers de cumuls.py et de sols.py. Une maille à cheval sur plusieurs départements compte dans chacun, comme sur les cartes ; celles
qui sont entièrement à l'étranger ne comptent pas.

Sortie : SORTIE (JSON), écrit d'un bloc :
  maj, premiere (1959), fin (dernier jour)
  deps: {"66": {rr, t, swi, rrA, tA, swiA}}
    rr, t, swi   une ligne de 12 valeurs par année : pluie du mois (dixièmes de mm), somme des températures moyennes de chaque jour (dixièmes de °C),
                 indice d'humidité des sols au dernier jour du mois (millièmes) ; nul pour un mois à venir ou en cours
    rrA, tA, swiA  par année : les mêmes, du 1er janvier au jour du calendrier de `fin` (sols : ce jour-là)

Usage : departements-mois.py CUMULS SOLS HORS.json SORTIE      (HORS : src/lib/carte-meteo/mailles-hors-france.json du site)
"""
import array
import calendar
import datetime as dt
import gzip
import json
import os
import sys

PREMIERE = 1959
VIDE16 = -32768


def lire32(chemin):
    """Entiers de 32 bits rangés octet par octet (cumuls.py)."""
    with gzip.open(chemin) as g:
        b = g.read()
    k = len(b) // 4
    x = bytearray(len(b))
    for o in range(4):
        x[o::4] = b[o * k:(o + 1) * k]
    v = array.array('i')
    v.frombytes(bytes(x))
    return v


def lire16(chemin):
    with gzip.open(chemin) as g:
        v = array.array('h')
        v.frombytes(g.read())
    return v


def main():
    cumuls, sols, hors, sortie = sys.argv[1:5]
    ix = json.load(open(os.path.join(cumuls, 'index.json')))
    assert json.load(open(os.path.join(sols, 'index.json')))['fin'] == ix['fin'], 'sols et cumuls : derniers jours différents'
    n, fin = ix['mailles'], dt.date.fromisoformat(ix['fin'])
    ailleurs = {int(y): set(xs) for y, xs in json.load(open(hors)).items()}
    parts = {}
    for i, (x, y, _, _, deps) in enumerate(json.load(open(os.path.join(cumuls, 'grille.json')))['points']):
        if x not in ailleurs.get(y, ()):
            for d in deps:
                parts.setdefault(d, []).append(i)
    annees = range(PREMIERE, fin.year + 1)

    def moyennes(v, origine):
        """{département: moyenne de chaque année, nulle si elle n'a pas ce jour}."""
        r = {}
        for d, l in parts.items():
            r[d] = []
            for a in annees:
                k = (a - origine) * n
                r[d].append(sum(v[k + i] for i in l) / len(l) if k + n <= len(v) and v[k] != VIDE16 else None)
        return r

    fin29 = '02-28' if (fin.month, fin.day) == (2, 29) else fin.strftime('%m-%d')
    cles = {m: f'{m:02d}-{29 if m == 2 else calendar.monthrange(2021, m)[1]}' for m in range(1, 13)}
    res = {d: {} for d in parts}
    for champ in ('rr', 't'):
        bouts = [moyennes(lire32(os.path.join(cumuls, champ, f'{cles[m]}.bin.gz')), ix['premiere']) for m in range(1, 13)]
        date = moyennes(lire32(os.path.join(cumuls, champ, f'{fin.strftime("%m-%d")}.bin.gz')), ix['premiere'])
        for d in parts:
            lignes = []
            for k, a in enumerate(annees):
                c = [0] + [bouts[m][d][k] for m in range(12)]
                # Le 29 février n'a pas de ligne tant que l'année en cours n'y est pas ; un mois en cours n'en a pas non plus.
                lignes.append([None if c[m + 1] is None or c[m] is None else round(c[m + 1] - c[m]) for m in range(12)])
            res[d][champ] = lignes
            res[d][champ + 'A'] = [None if v is None else round(v) for v in date[d]]
    # Sols : pas de ligne le 29 février des années ordinaires, le 28 sert.
    bouts = []
    for m in range(1, 13):
        b = moyennes(lire16(os.path.join(sols, 'j', f'{cles[m]}.bin.gz')), PREMIERE)
        if m == 2:
            b28 = moyennes(lire16(os.path.join(sols, 'j', '02-28.bin.gz')), PREMIERE)
            b = {d: [b[d][k] if calendar.isleap(a) else b28[d][k] for k, a in enumerate(annees)] for d in parts}
        bouts.append(b)
    date = moyennes(lire16(os.path.join(sols, 'j', f'{fin29}.bin.gz')), PREMIERE)
    for d in parts:
        res[d]['swi'] = [[None if b[d][k] is None else round(b[d][k]) for b in bouts] for k in range(len(annees))]
        res[d]['swiA'] = [None if v is None else round(v) for v in date[d]]

    assert len(res) == 96, len(res)
    for d, r in res.items():
        for a, l in zip(annees, r['rr']):
            attendus = 12 if a < fin.year else fin.month - (0 if fin.day == calendar.monthrange(fin.year, fin.month)[1] else 1)
            assert sum(v is not None for v in l) == attendus, (d, a, l)
        assert None not in r['rrA'] and None not in r['tA'], d
    with open(sortie + '.tmp', 'w') as f:
        json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'premiere': PREMIERE, 'fin': fin.isoformat(), 'deps': dict(sorted(res.items()))}, f, separators=(',', ':'))
    os.replace(sortie + '.tmp', sortie)
    print('mois par département :', len(res), 'départements, jusqu’au', fin, flush=True)


if __name__ == '__main__':
    main()
