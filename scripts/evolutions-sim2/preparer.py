#!/usr/bin/env python3
"""public/gelees-evolution.json et public/pluies-extremes-evolution.json à partir de evolutions-sim2.json (calculer.py) et de
departements.json (/opt/vagues-sim2). Périodes comparées : 1961-1990 et 1996-2025.
Usage : python3 preparer.py <dossier des deux fichiers> <dossier public>"""
import json, os, statistics, sys

src, dst = sys.argv[1], sys.argv[2]
e = json.load(open(os.path.join(src, 'evolutions-sim2.json')))
deps = json.load(open(os.path.join(src, 'departements.json')))
pts = e['points']
N = len(pts)
P1, P2 = (1961, 1990), (1996, 2025)
pardep = {}
for i, ds in enumerate(deps):
    for d in ds:
        pardep.setdefault(d, []).append(i)
base = {'source': 'Météo-France, réanalyse SIM2 (Safran, mailles de 8 km)', 'lat': [p[0] for p in pts], 'lon': [p[1] for p in pts], 'dep': [ds[0] if ds else '' for ds in deps]}

# ---- Gelées : hivers complets (365 jours lus au moins).
H = sorted(int(h) for h, c in e['gel'].items() if c['jours'] >= 365)


def mediane_gel(cle, a, b, i):
    """Médiane du jour (depuis le 1er juillet) sur les hivers a..b qui ont gelé ; nulle si moins d'un hiver sur deux a gelé."""
    v = [e['gel'][str(h)][cle][i] for h in range(a, b + 1) if str(h) in e['gel']]
    g = [x for x in v if x >= 0]
    return round(statistics.median(g)) if len(g) * 2 >= len(v) and g else None


mailles = [[mediane_gel('premier', *P1, i), mediane_gel('premier', *P2, i), mediane_gel('dernier', *P1, i), mediane_gel('dernier', *P2, i)] for i in range(N)]


def moyenne_dep(cle, h, ix):
    v = [e['gel'][str(h)][cle][i] for i in ix if e['gel'][str(h)][cle][i] >= 0]
    # Moins d'une maille sur deux a gelé : pas de date pour le département cet hiver-là.
    return round(sum(v) / len(v)) if len(v) * 2 >= len(ix) else None


gel_dep = {d: {'n': len(ix), 'premier': [moyenne_dep('premier', h, ix) for h in H], 'dernier': [moyenne_dep('dernier', h, ix) for h in H]} for d, ix in sorted(pardep.items())}
json.dump({**base, 'premier': H[0], 'dernier': H[-1], 'mailles': mailles, 'departements': gel_dep}, open(os.path.join(dst, 'gelees-evolution.json'), 'w'), separators=(',', ':'))

# ---- Pluies extrêmes : années complètes.
A = sorted(int(a) for a, c in e['pluie'].items() if c['jours'] >= 365)


def moy(cle, a, b, i):
    return sum(e['pluie'][str(x)][cle][i] for x in range(a, b + 1)) / (b - a + 1)


# Plus forte pluie d'un jour (moyenne des années, mm ×10 → mm ×10) et jours de 50 mm (par an, ×100).
pm = [[round(moy('rx', *P1, i)), round(moy('rx', *P2, i)), round(100 * moy('n50', *P1, i)), round(100 * moy('n50', *P2, i))] for i in range(N)]
pluie_dep = {d: {
    'n': len(ix),
    # Par année : plus forte pluie d'un jour du département (mm ×10) et jours de 50 mm par maille (×100).
    'rx': [max(e['pluie'][str(a)]['rx'][i] for i in ix) for a in A],
    'n50': [round(100 * sum(e['pluie'][str(a)]['n50'][i] for i in ix) / len(ix)) for a in A],
} for d, ix in sorted(pardep.items())}
json.dump({**base, 'premier': A[0], 'dernier': A[-1], 'mailles': pm, 'departements': pluie_dep}, open(os.path.join(dst, 'pluies-extremes-evolution.json'), 'w'), separators=(',', ':'))

for f in ('gelees-evolution.json', 'pluies-extremes-evolution.json'):
    print(f, os.path.getsize(os.path.join(dst, f)) // 1024, 'Ko')
print('hivers', H[0], H[-1], 'années', A[0], A[-1])
# Contrôles France entière
ok = [m for m in mailles if all(x is not None for x in m)]
print('France, mailles qui gèlent', len(ok), 'premier', round(sum(m[0] for m in ok) / len(ok)), '→', round(sum(m[1] for m in ok) / len(ok)), 'dernier', round(sum(m[2] for m in ok) / len(ok)), '→', round(sum(m[3] for m in ok) / len(ok)))
print('France, jours de 50 mm par maille et par an', round(sum(m[2] for m in pm) / N / 100, 3), '→', round(sum(m[3] for m in pm) / N / 100, 3), '; plus forte pluie d’un jour', round(sum(m[0] for m in pm) / N / 10, 1), '→', round(sum(m[1] for m in pm) / N / 10, 1))
ix = pardep['66']
print('66 jours de 50 mm', round(sum(pm[i][2] for i in ix) / len(ix) / 100, 2), '→', round(sum(pm[i][3] for i in ix) / len(ix) / 100, 2))
