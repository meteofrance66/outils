"""Durée de l'été et de l'hiver de chaque station, hier et aujourd'hui, pour l'affiche « La durée des étés et des hivers » de Studio Presse.

Température moyenne de chaque jour de l'année (moyenne du minimum et du maximum), sur 1961-1990 et sur les 30 dernières années, lissée.
Été : les jours aussi chauds que les trois mois les plus chauds de 1961-1990. Hiver : aussi froids que ses trois mois les plus froids.
Sortie, par station : premier et dernier jour (rang depuis le 1er janvier, 0 à 364) de l'été d'avant, d'aujourd'hui, de l'hiver d'avant, d'aujourd'hui
(nul si plus aucune période n'est aussi froide).
Protections : au moins 24 années mesurées par période ; une station dont le réchauffement s'écarte trop de celui de ses voisines
(déplacement, changement d'abri) est écartée.
Une fois par an, en janvier, depuis la racine du dépôt (lecture seule sur le serveur, environ 1 minute) :
  ssh <serveur des données> python3 - 2026 < scripts/duree-saisons.py > public/duree-saisons.json
"""
import datetime, gzip, json, math, os, statistics, sys
from multiprocessing import Pool

B = '/var/www/donnees/climato/data/'
FIN = int(sys.argv[1])
PERIODES = [(1961, 1990), (FIN - 29, FIN)]
ANNEES_MIN = 24
HARMONIQUES = 4
RANG = {(datetime.date(2001, 1, 1) + datetime.timedelta(i)).isoformat()[5:]: i for i in range(365)}


def lire(f):
    with gzip.open(f) as g:
        return json.load(g)


def courbe(poste, debut, fin):
    """Température moyenne lissée de chaque jour de l'année, ou rien si trop d'années manquent."""
    somme, n = [0.0] * 365, [0] * 365
    for a in range(debut, fin + 1):
        try:
            jours = lire(f'{B}stations/{poste}/{a}.json.gz').get('days', [])
        except FileNotFoundError:
            jours = []
        for j in jours:
            r = RANG.get(j['date'][5:])
            x, m = j.get('tx'), j.get('tn')
            if r is not None and x is not None and m is not None and -45 < m <= x < 50:
                somme[r] += (x + m) / 2
                n[r] += 1
        # Trop d'années déjà perdues : inutile de continuer.
        if a - debut + 1 - max(n) > fin - debut + 1 - ANNEES_MIN:
            return None
    if min(n) < ANNEES_MIN - 1:
        return None
    v = [s / k for s, k in zip(somme, n)]
    moy = sum(v) / 365
    c = [moy] * 365
    for h in range(1, HARMONIQUES + 1):
        w = [2 * math.pi * h * i / 365 for i in range(365)]
        a = sum(x * math.cos(t) for x, t in zip(v, w)) * 2 / 365
        b = sum(x * math.sin(t) for x, t in zip(v, w)) * 2 / 365
        c = [y + a * math.cos(t) + b * math.sin(t) for y, t in zip(c, w)]
    return c


def saison(c, seuil, sens, milieu):
    """Jours d'affilée autour du milieu de la saison où la courbe reste au-delà du seuil : (premier rang, dernier rang, nombre)."""
    dedans = lambda i: sens * (c[i % 365] - seuil) >= 0
    centre = max(range(milieu - 45, milieu + 46), key=lambda i: sens * c[i % 365])
    if not dedans(centre):
        return None
    a = b = centre
    while b - a < 364 and dedans(a - 1):
        a -= 1
    while b - a < 364 and dedans(b + 1):
        b += 1
    return a % 365, b % 365, b - a + 1


def station(s):
    avant = courbe(s['num_poste'], *PERIODES[0])
    apres = avant and courbe(s['num_poste'], *PERIODES[1])
    if not apres:
        return None
    t = sorted(avant)
    chaud, froid = (t[273] + t[274]) / 2, (t[89] + t[90]) / 2
    r = [saison(avant, chaud, 1, 200), saison(apres, chaud, 1, 200), saison(avant, froid, -1, 380), saison(apres, froid, -1, 380)]
    return s, r, sum(apres) / 365 - sum(avant) / 365, [chaud, froid]


if __name__ == '__main__':
    os.nice(15)
    actives = [s for s in lire(B + 'stations.json.gz')['stations'] if s.get('active')]
    with Pool(4) as p:
        l = [x for x in p.imap_unordered(station, actives, 5) if x]
    sortie = []
    for s, r, dt, seuils in l:
        d = sorted((math.hypot((v['lat'] - s['lat']) * 111, (v['lon'] - s['lon']) * 77), w) for v, _, w, _ in l if v is not s)[:8]
        med = statistics.median(w for _, w in d)
        doute = abs(dt - med) > 0.45 or r[0] is None or r[1] is None or r[2] is None
        if doute:
            print('écartée', s['nom'], s['departement'], round(dt, 2), 'voisines', round(med, 2), file=sys.stderr)
            continue
        sortie.append([s['num_poste'], s['nom'], s['departement'], round(s['lat'], 3), round(s['lon'], 3), round(s['alti'])] + [list(x[:2]) if x else None for x in r])
    print(len(l), 'stations suivies,', len(sortie), 'gardées', file=sys.stderr)
    json.dump({'fin': FIN, 'stations': sorted(sortie)}, sys.stdout, ensure_ascii=False, separators=(',', ':'))
