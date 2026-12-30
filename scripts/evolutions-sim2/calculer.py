#!/usr/bin/env python3
"""Évolutions SIM2, maille par maille (8 km), pour deux affiches du Studio Presse.
  Gelées : par hiver (1er juillet - 30 juin), jour de la première et de la dernière gelée (minimale <= 0°C), comptés depuis le 1er juillet
           (-1 : pas de gelée cet hiver-là).
  Pluies extrêmes : par année civile, plus forte pluie d'un jour (dixièmes de mm) et nombre de jours de 50 mm ou plus.
À lancer sur le VPS3.1 (lecture seule de /opt/vagues-sim2/temp, écrit /tmp/evolutions-sim2.json), puis preparer.py sur le PC.
Usage : python3 calculer.py"""
import array, gzip, json, sys
D = '/opt/vagues-sim2/temp'
pts = json.load(open('/opt/vagues-sim2/grille.json'))['points']
N = len(pts)
VIDE = -32768


def lire(k, a):
    try:
        b = gzip.open(f'{D}/{k}-{a}.bin.gz').read()
    except FileNotFoundError:
        return None, 0
    x = array.array('h')
    x.frombytes(b)
    if sys.byteorder != 'little':
        x.byteswap()
    return x, len(x) // N


bissextile = lambda a: a % 4 == 0 and (a % 100 != 0 or a % 400 == 0)
gel = {}     # hiver -> [premier[N], dernier[N], jours lus]
pluie = {}   # année -> [rx1[N], n50[N], jours lus]
for a in range(1958, 2027):
    x, nj = lire('tn', a)
    if x is not None:
        juil = 181 + (1 if bissextile(a) else 0)
        for d in range(nj):
            h = a if d >= juil else a - 1
            if h < 1958:
                continue
            # rang depuis le 1er juillet de l'hiver h
            r = d - juil if d >= juil else d + (365 + (1 if bissextile(a - 1) else 0)) - (181 + (1 if bissextile(a - 1) else 0))
            c = gel.setdefault(h, [array.array('h', [-1] * N), array.array('h', [-1] * N), 0])
            c[2] += 1
            premier, dernier = c[0], c[1]
            ligne = x[d * N:(d + 1) * N]
            for i, v in enumerate(ligne):
                if v != VIDE and v <= 0:
                    if premier[i] < 0:
                        premier[i] = r
                    dernier[i] = r
    y, nj = lire('rr', a)
    if y is not None:
        c = pluie.setdefault(a, [array.array('h', [0] * N), array.array('h', [0] * N), nj])
        rx, n50 = c[0], c[1]
        for d in range(nj):
            ligne = y[d * N:(d + 1) * N]
            for i, v in enumerate(ligne):
                if v != VIDE:
                    if v > rx[i]:
                        rx[i] = v
                    if v >= 500:
                        n50[i] += 1
    print(a, file=sys.stderr, flush=True)

json.dump({
    'points': [[p[2], p[3]] for p in pts],
    'gel': {str(h): {'premier': list(c[0]), 'dernier': list(c[1]), 'jours': c[2]} for h, c in sorted(gel.items())},
    'pluie': {str(a): {'rx': list(c[0]), 'n50': list(c[1]), 'jours': c[2]} for a, c in sorted(pluie.items())},
}, open('/tmp/evolutions-sim2.json', 'w'), separators=(',', ':'))
print('fini', file=sys.stderr)
