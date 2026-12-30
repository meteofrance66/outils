"""Températures horaires des stations Météo-France sur une courte période (Rétrospective : ralenti heure par heure).

Source : données climatologiques de base horaires (data.gouv.fr, fichiers H_<dép>_<décennie>.csv.gz), heures en UTC.
Usage : python horaire_episode.py 1978123012 1979010118 sortie.json [dossier_cache]
Garde les heures où au moins 30 stations ont une température, et les stations mesurées à au moins 70 % de ces heures.
"""
import csv, gzip, io, json, os, sys, urllib.request

DEBUT, FIN, SORTIE = sys.argv[1], sys.argv[2], sys.argv[3]
CACHE = sys.argv[4] if len(sys.argv) > 4 else '.'
DEPS = [f'{d:02d}' for d in range(1, 96)] + ['2A', '2B']  # Corse : 20 jusqu'aux années 1970, puis 2A et 2B
an = int(DEBUT[:4]); decennie = f'{an // 10 * 10}-{an // 10 * 10 + 9}'
assert DEBUT[:3] == FIN[:3], 'une seule décennie'
URL = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR/H_{}_{}.csv.gz'

stations, heures = {}, {}
for dep in DEPS:
    f = os.path.join(CACHE, f'H_{dep}_{decennie}.csv.gz')
    if not os.path.exists(f):
        try:
            urllib.request.urlretrieve(URL.format(dep, decennie), f)
        except Exception as e:
            print('absent', dep, e); continue
    with gzip.open(f, 'rt', encoding='utf-8', errors='replace') as g:
        r = csv.reader(g, delimiter=';')
        tete = next(r); iT = tete.index('T'); iH = tete.index('AAAAMMJJHH')
        for l in r:
            h = l[iH]
            if h < DEBUT or h > FIN or not l[iT]: continue
            n = l[0]
            if n not in stations:
                stations[n] = {'nom': l[1], 'lat': float(l[2]), 'lon': float(l[3]), 'alti': int(float(l[4])) if l[4] else None, 't': {}}
            stations[n]['t'][h] = float(l[iT])
            heures[h] = heures.get(h, 0) + 1
    print(dep, len(stations), flush=True)

gardees = sorted(h for h, n in heures.items() if n >= 30)
liste = []
for num, s in sorted(stations.items()):
    v = [s['t'].get(h) for h in gardees]
    if sum(x is not None for x in v) >= 0.7 * len(gardees):
        liste.append({'num': num, 'nom': s['nom'], 'lat': s['lat'], 'lon': s['lon'], 'alti': s['alti'], 't': v})
json.dump({'source': 'Météo-France, données climatologiques de base horaires', 'heuresUtc': gardees, 'stations': liste}, open(SORTIE, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(gardees), 'heures', len(liste), 'stations')
