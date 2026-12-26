"""Premier 40°C de chaque station de Météo-France (affiche « Le premier 40°C » de Studio Presse).

Lit toutes les maximales quotidiennes du dépôt climato, sur le serveur qui les héberge (lecture seule, environ 3 minutes).
À refaire chaque année en octobre, depuis la racine du dépôt :
  ssh <serveur des données> python3 - < scripts/premier-40.py > public/premier-40.json
Sortie : { fin, stations: [[id, nom, dép., lat, lon, alt, premier été, étés mesurés, [[année, jours à 40°C, plus forte valeur]…], date du premier]…] }.
"""
import collections, gzip, json, math, os, sys
from multiprocessing import Pool

B = '/var/www/donnees/climato/data/'
SEUIL = 40
ETES_MIN = 30


def lire(f):
    with gzip.open(f) as g:
        return json.load(g)


def station(s):
    etes, chauds = [], []
    for a in s['years']:
        try:
            jours = lire(f"{B}stations/{s['num_poste']}/{a}.json.gz").get('days', [])
        except FileNotFoundError:
            continue
        n = 0
        for j in jours:
            t = j.get('tx')
            if t is None:
                continue
            n += j['date'][5:7] in ('06', '07', '08')
            if 36.5 <= t < 47:
                chauds.append((j['date'], t))
        # Un été compte s'il lui manque moins de deux semaines.
        if n >= 78:
            etes.append(int(a))
    return s, etes, chauds


def km(a, b):
    return math.hypot((a['lat'] - b['lat']) * 111, (a['lon'] - b['lon']) * 77)


if __name__ == '__main__':
    os.nice(15)
    actives = [s for s in lire(B + 'stations.json.gz')['stations'] if s.get('active')]
    with Pool(3) as p:
        r = [x for x in p.imap_unordered(station, actives, 10) if x[1]]
    fin = max(e[-1] for _, e, _ in r)
    par_jour = collections.defaultdict(list)
    for s, _, c in r:
        for d, t in c:
            par_jour[d].append((s, t))
    # Une valeur est retenue si une autre station, à moins de 100 km, a eu presque aussi chaud le même jour (3°C de moins au plus).
    tri = {}
    for s, _, c in r:
        bons, suspects = [], []
        for d, t in c:
            if t >= SEUIL:
                ok = any(v is not s and u >= t - 3 and km(s, v) < 100 for v, u in par_jour[d])
                (bons if ok else suspects).append((d, t))
        tri[s['num_poste']] = (bons, suspects)
    annees40 = collections.defaultdict(list)
    for s, _, _ in r:
        for a in {int(d[:4]) for d, _ in tri[s['num_poste']][0]}:
            annees40[a].append(s)
    sortie, rejets = [], collections.Counter()
    for s, etes, _ in r:
        if len(etes) < ETES_MIN or etes[-1] < fin - 1:
            continue
        bons, suspects = tri[s['num_poste']]
        premier = min((d for d, _ in bons), default='')
        fin_doute = int(premier[:4]) if premier else fin + 1
        # Station douteuse : une valeur non confirmée une année d'avant la première, ou des valeurs non confirmées à répétition.
        if any(not premier or d[:4] < premier[:4] for d, _ in suspects) or len(suspects) >= 5:
            rejets['valeur non confirmée'] += 1
            print('non confirmée', s['nom'], s['departement'], suspects[:3], premier, file=sys.stderr)
            continue
        # Été sans mesure complète avant le premier 40°C, alors qu'une voisine a atteint 40°C : le vrai premier a pu passer inaperçu.
        mesures = set(etes)
        trou = [a for a in range(etes[0], fin_doute) if a not in mesures and any(v is not s and v['alti'] <= s['alti'] + 150 and km(s, v) < 40 for v in annees40[a])]
        if trou:
            rejets['été manquant'] += 1
            print('été manquant', s['nom'], s['departement'], trou[:3], premier, file=sys.stderr)
            continue
        ans = {}
        for d, t in bons:
            a = int(d[:4])
            n, m = ans.get(a, (0, 0))
            ans[a] = (n + 1, max(m, t))
        dep = s['departement']
        if dep == '20':
            dep = '2A' if s['lat'] < 42 or (s['lat'] < 42.3 and s['lon'] < 9.1) else '2B'
        sortie.append([s['num_poste'], s['nom'], dep, round(s['lat'], 3), round(s['lon'], 3), round(s['alti']), min(etes[0], fin_doute), len(etes), [[a, n, m] for a, (n, m) in sorted(ans.items())], premier])
    sortie.sort(key=lambda x: x[0])
    print(len(sortie), 'stations', dict(rejets), file=sys.stderr)
    json.dump({'fin': fin, 'stations': sortie}, sys.stdout, ensure_ascii=False, separators=(',', ':'))
