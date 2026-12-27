"""Ajoute à public/autoroutes.json deux routes des Pyrénées-Orientales : la D66 (ancienne N116, Perpignan - Bourg-Madame) et la D914 (Perpignan - Cerbère).

Tracé : OpenStreetMap (licence ODbL), par Overpass. À relancer après chaque scripts/autoroutes.py, qui refait le fichier sans elles.
Usage, à la racine du site : python scripts/routes-66.py
"""
import collections
import heapq
import json
import math
import urllib.parse
import urllib.request

FICHIER = 'public/autoroutes.json'
PAS = 4
# Route : départ, arrivée, communes nommées sur la carte (Perpignan est déjà nommée sur l'A9).
ROUTES = {
    'D66': ((42.692, 2.868), (42.434, 1.944), ['Le Soler', 'Millas', 'Ille-sur-Têt', 'Vinça', 'Prades', 'Villefranche-de-Conflent', 'Olette', 'Fontpédrouse', 'Mont-Louis', 'Saillagouse', 'Bourg-Madame']),
    'D914': ((42.668, 2.893), (42.436, 3.172), ['Cabestany', 'Elne', 'Argelès-sur-Mer', 'Collioure', 'Port-Vendres', 'Banyuls-sur-Mer', 'Cerbère']),
}
REQUETE = '[out:json][timeout:50];(way["highway"~"^(trunk|primary|secondary)$"](42.40,1.90,42.72,3.20););out geom;'


def km(a, b):
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * math.cos(math.radians((a[0] + b[0]) / 2)))


def chemin(voies, ref, debut, fin):
    """Le plus court chemin en suivant la route numérotée ; les ronds-points et raccords sans numéro coûtent plus cher."""
    g = collections.defaultdict(list)
    sur = set()
    for v in voies:
        refs = [x.strip().replace(' ', '') for x in v['tags'].get('ref', '').split(';')]
        poids = 1 if ref in refs else 6
        p = [(x['lat'], x['lon']) for x in v['geometry']]
        if poids == 1:
            sur.update(p)
        for a, b in zip(p, p[1:]):
            g[a].append((b, km(a, b) * poids))
            g[b].append((a, km(a, b) * poids))
    d, f = (min(sur, key=lambda p: km(p, x)) for x in (debut, fin))
    dist, avant, tas = {d: 0}, {}, [(0, d)]
    while tas:
        c, a = heapq.heappop(tas)
        if a == f:
            break
        if c > dist[a]:
            continue
        for b, k in g[a]:
            if c + k < dist.get(b, 1e9):
                dist[b], avant[b] = c + k, a
                heapq.heappush(tas, (c + k, b))
    l = [f]
    while l[-1] != d:
        l.append(avant[l[-1]])
    l.reverse()
    hors = sum(km(a, b) for a, b in zip(l, l[1:]) if a not in sur or b not in sur)
    print(ref, round(sum(km(a, b) for a, b in zip(l, l[1:])), 1), 'km, dont', round(hors, 1), 'sans numéro')
    return l


def principal():
    r = urllib.request.Request('https://overpass-api.de/api/interpreter', data=urllib.parse.urlencode({'data': REQUETE}).encode(), headers={'User-Agent': 'meteo-carte'})
    voies = json.load(urllib.request.urlopen(r, timeout=60))['elements']
    with open('public/geo/communes.json', encoding='utf8') as f:
        communes = {c[0]: (c[1], c[2]) for c in json.load(f)['66']}
    with open(FICHIER, encoding='utf8') as f:
        troncons = [t for t in json.load(f) if t[0] not in ROUTES]
    for ref, (debut, fin, noms) in ROUTES.items():
        l = chemin(voies, ref, debut, fin)
        # Un point tous les 200 m, puis des tronçons d'environ 4 km.
        pts, reste = [l[0]], 0
        for a, b in zip(l, l[1:]):
            n = km(a, b)
            while n > 0 and reste + n >= 0.2:
                t = (0.2 - reste) / n
                a = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                pts.append(a)
                n, reste = km(a, b), 0
            reste += n
        nb = round(len(pts) * 0.2 / PAS)
        e = len(pts) / nb
        for i in range(nb):
            s = pts[round(i * e):min(len(pts), round((i + 1) * e) + 1)]
            a, b, m = s[0], s[-1], s[len(s) // 2]
            sens = round(math.degrees(math.atan2((b[1] - a[1]) * math.cos(math.radians(m[0])), b[0] - a[0])) % 180)
            trace = [v for p in s[::2] + ([b] if (len(s) - 1) % 2 else []) for v in (round(p[0] * 1000), round(p[1] * 1000))]
            nom = min(noms, key=lambda n: km(m, communes[n]))
            troncons.append([ref, '66', sens, round(m[0], 3), round(m[1], 3), nom, trace[:2] + [trace[k] - trace[k - 2] for k in range(2, len(trace))]])
            print(' ', nom, sens, round(m[0], 3), round(m[1], 3), round(km(m, communes[nom]), 1), 'km')
    with open(FICHIER, 'w', encoding='utf8') as f:
        json.dump(troncons, f, ensure_ascii=False, separators=(',', ':'))
    print(len(troncons), 'tronçons')


principal()
