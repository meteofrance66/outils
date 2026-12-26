"""Date habituelle de la première gelée (0°C ou moins) de chaque station, pour l'affiche « Première gelée » de Studio Presse.

Hivers 1991-1992 à 2020-2021, du 1er août au 30 juin, relevés quotidiens du dépôt climato (lecture seule sur le serveur, environ 1 minute).
La période 1991-2020 ne change pas : à relancer seulement pour prendre de nouvelles stations, depuis la racine du dépôt :
  ssh <serveur des données> python3 - < scripts/premieres-gelees.py > src/lib/carte-meteo/premieres-gelees.json
Sortie : { id: [rang médian, rang le plus précoce, hivers mesurés, hivers sans gel] } ; rang = jours depuis le 1er août ; médian nul si l'hiver
habituel n'a pas de gel.
"""
import datetime, gzip, json, os, sys
from multiprocessing import Pool

B = '/var/www/donnees/climato/data/'
HIVERS_MIN = 20
J = datetime.date.fromisoformat


def lire(f):
    with gzip.open(f) as g:
        return json.load(g)


def station(s):
    tn = {}
    for a in range(1991, 2022):
        try:
            jours = lire(f"{B}stations/{s['num_poste']}/{a}.json.gz").get('days', [])
        except FileNotFoundError:
            continue
        for j in jours:
            if j.get('tn') is not None and -45 < j['tn'] < 45:
                tn[j['date']] = j['tn']
    rangs, sans = [], 0
    for a in range(1991, 2021):
        depart = datetime.date(a, 8, 1)
        trous, premier = 0, None
        for r in range(333):
            t = tn.get((depart + datetime.timedelta(r)).isoformat())
            if t is None:
                # D'octobre à avril (rangs 61 à 272), un jour sans mesure peut cacher un gel.
                trous += 61 <= r <= 272
            elif t <= 0:
                premier = r
                break
            if trous > 3:
                break
        if trous > 3:
            continue
        rangs.append(999 if premier is None else premier)
        sans += premier is None
    if len(rangs) < HIVERS_MIN:
        return None
    rangs.sort()
    n = len(rangs)
    med = rangs[n // 2] if n % 2 else (rangs[n // 2 - 1] + rangs[n // 2]) / 2
    return s['num_poste'], [None if med > 332 else int(med + 0.5), None if rangs[0] > 332 else rangs[0], n, sans]


if __name__ == '__main__':
    os.nice(15)
    actives = [s for s in lire(B + 'stations.json.gz')['stations'] if s.get('active')]
    with Pool(3) as p:
        r = dict(x for x in p.imap_unordered(station, actives, 10) if x)
    print(len(r), 'stations', file=sys.stderr)
    json.dump(dict(sorted(r.items())), sys.stdout, separators=(',', ':'))
