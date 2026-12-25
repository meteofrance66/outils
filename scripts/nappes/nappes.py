#!/usr/bin/env python3
"""
Niveau des nappes (Actu, Studio Presse) : niveau moyen de chaque dizaine de jours (du 1er au 10, du 11 au 20, du 21 à la fin du mois) des
piézomètres de métropole encore ouverts et suivis depuis 15 ans ou plus, d'après la banque nationale ADES (BRGM), lue par l'API Hub'Eau.
Même pas de temps et mêmes règles que la page « Niveau des nappes » d'app.alertes-meteo.com (5 jours mesurés au moins par dizaine).

La première fois, tout l'historique de chaque point (20 minutes environ) ; ensuite, chaque nuit, les 100 derniers jours de tous les points et
l'historique complet des 80 points relus il y a le plus longtemps (les mesures sont corrigées après coup).

Sorties dans SORTIE :
  niveaux.bin.gz  entiers 32 bits signés, en cm au-dessus du niveau de la mer, VIDE sans mesure : par point (ordre de index.json), puis par année
                  depuis PREMIERE, puis par dizaine de jours (0 à 35) ; rangés octet par octet (tous les octets faibles d'abord…)
  index.json      points, années, dernière dizaine de jours connue de la plupart des points ; écrit en dernier

Usage : nappes.py DOSSIER SORTIE
"""
import array
import concurrent.futures as cf
import datetime as dt
import gzip
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

API = 'https://hubeau.eaufrance.fr/api/v1/niveaux_nappes/'
VIDE = -2147483648
PREMIERE = 1970
ANNEES_MIN = 15
JOURS_MIN = 5
RECENTS = 100
RELUS = 80
# Trop vieux pour la carte : point fermé ou en panne.
RETARD = 45
# Part des points qui doivent connaître une dizaine de jours pour qu'elle soit proposée.
PART = 0.6


def lire(adresse):
    for essai in range(4):
        try:
            with urllib.request.urlopen(API + adresse, timeout=90) as r:
                return json.load(r)
        except Exception:
            if essai == 3:
                raise
            time.sleep(5 * (essai + 1))


def pages(adresse):
    sortie, page = [], 1
    while True:
        j = lire(f'{adresse}&page={page}')
        sortie += j['data']
        if not j.get('next') or not j['data']:
            return sortie
        page += 1


def dizaine(date):
    j = int(date[8:10])
    return (int(date[5:7]) - 1) * 3 + (0 if j <= 10 else 1 if j <= 20 else 2)


def bornes(annee, k):
    m = k // 3 + 1
    fin_mois = (dt.date(annee + m // 12, m % 12 + 1, 1) - dt.timedelta(1)).day
    return dt.date(annee, m, k % 3 * 10 + 1), dt.date(annee, m, (10, 20, fin_mois)[k % 3])


def moyennes(mesures):
    """{(année, dizaine): cm} des mesures quotidiennes ; les mesures jugées fausses ou douteuses sont écartées."""
    jours = {}
    for x in mesures:
        v = x.get('niveau_nappe_eau')
        if v is None or (x.get('qualification') or '').lower().startswith('incorrect') or (x.get('qualification') or '').lower().startswith('incertain'):
            continue
        jours[x['date_mesure'][:10]] = v
    s = {}
    for d, v in jours.items():
        s.setdefault((int(d[:4]), dizaine(d)), []).append(v)
    return {c: round(100 * sum(l) / len(l)) for c, l in s.items() if len(l) >= JOURS_MIN}


CHAMPS = 'code_bss,date_mesure,niveau_nappe_eau,qualification'


def historique(code):
    adresse = f'chroniques?code_bss={urllib.parse.quote(code, safe="")}&size=20000&fields={CHAMPS}'
    j = lire(adresse)
    l = j['data']
    # L'API ne donne pas plus de 20 000 lignes par demande : au-delà, par périodes.
    if j['count'] > len(l):
        l = [x for du, au in (('1900-01-01', '1989-12-31'), ('1990-01-01', '2014-12-31'), ('2015-01-01', '2100-01-01')) for x in lire(f'{adresse}&date_debut_mesure={du}&date_fin_mesure={au}')['data']]
        assert len(l) >= 0.99 * j['count'], f'{code} : {len(l)} mesures sur {j["count"]}'
    m = moyennes(l)
    return {f'{a}-{k}': v for (a, k), v in m.items()}


def main():
    dossier, sortie = sys.argv[1:3]
    os.makedirs(os.path.join(dossier, 'points'), exist_ok=True)
    os.makedirs(sortie, exist_ok=True)
    auj = dt.date.today()
    limite = (auj - dt.timedelta(RETARD)).isoformat()
    ancien = f'{auj.year - ANNEES_MIN}-12-31'
    vus = {}
    for s in pages(f'stations?date_recherche={limite}&size=1000&format=json'):
        dep = str(s['code_departement'])
        if len(dep) == 2 and s['date_debut_mesure'] <= ancien and s['date_fin_mesure'] >= limite and s.get('geometry'):
            vus[s['code_bss']] = s
    codes = sorted(vus)
    print(dt.datetime.now().strftime('%H:%M:%S'), len(codes), 'points', flush=True)
    assert len(codes) > 1200, 'liste des points incomplète'
    chemin = lambda c: os.path.join(dossier, 'points', re.sub(r'[^A-Za-z0-9-]', '_', c) + '.json')

    def relire(c):
        try:
            h = historique(c)
        except Exception as e:
            print('  historique', c, e, flush=True)
            return 0
        with open(chemin(c) + '.tmp', 'w') as f:
            json.dump(h, f)
        os.replace(chemin(c) + '.tmp', chemin(c))
        return 1

    absents = [c for c in codes if not os.path.exists(chemin(c))]
    vieux = sorted((c for c in codes if os.path.exists(chemin(c))), key=lambda c: os.path.getmtime(chemin(c)))[:RELUS]
    with cf.ThreadPoolExecutor(4) as p:
        print(dt.datetime.now().strftime('%H:%M:%S'), sum(p.map(relire, absents + vieux)), 'historiques lus sur', len(absents) + len(vieux), flush=True)

    # Derniers jours de tous les points ; la première dizaine peut être coupée : écartée.
    debut = auj - dt.timedelta(RECENTS)

    def recents(lot):
        q = urllib.parse.quote(','.join(lot), safe=',')
        par = {}
        for x in pages(f'chroniques?code_bss={q}&date_debut_mesure={debut}&size=20000&fields={CHAMPS}'):
            par.setdefault(x['code_bss'], []).append(x)
        return {c: (moyennes(l), max(x['date_mesure'][:10] for x in l if x.get('niveau_nappe_eau') is not None)) for c, l in par.items() if any(x.get('niveau_nappe_eau') is not None for x in l)}

    frais = {}
    with cf.ThreadPoolExecutor(3) as p:
        for r in p.map(recents, [codes[i:i + 40] for i in range(0, len(codes), 40)]):
            frais.update(r)
    print(dt.datetime.now().strftime('%H:%M:%S'), len(frais), 'points récents', flush=True)

    nb = auj.year - PREMIERE + 1
    points, lignes, par_dizaine = [], [], {}
    for c in codes:
        if not os.path.exists(chemin(c)) or c not in frais:
            continue
        recent, dernier = frais[c]
        v = {tuple(map(int, k.split('-'))): x for k, x in json.load(open(chemin(c))).items()}
        for (a, k), x in recent.items():
            d, f = bornes(a, k)
            if d >= debut:
                v[a, k] = x
        # Une dizaine mesurée en partie seulement (données en route) attend le lendemain.
        v = {(a, k): x for (a, k), x in v.items() if a >= PREMIERE and bornes(a, k)[1].isoformat() <= dernier}
        if len({a for a, _ in v}) < ANNEES_MIN:
            continue
        l = array.array('i', [VIDE]) * (nb * 36)
        for (a, k), x in v.items():
            l[(a - PREMIERE) * 36 + k] = x
            if a >= auj.year - 1:
                par_dizaine[a, k] = par_dizaine.get((a, k), 0) + 1
        s = vus[c]
        lon, lat = s['geometry']['coordinates'][:2]
        prof = s.get('profondeur_investigation')
        points.append([c, s['nom_commune'], str(s['code_departement']), round(lat, 4), round(lon, 4), s.get('altitude_station') and round(float(s['altitude_station'])), prof and round(prof), (s.get('noms_masse_eau_edl') or [''])[0] or '', min(a for a, _ in v)])
        lignes.append(l)
    assert len(points) > 1200, len(points)
    derniere = max(d for d, n in par_dizaine.items() if n >= PART * len(points))
    octets = b''.join(l.tobytes() for l in lignes)
    with open(os.path.join(sortie, 'niveaux.bin.gz.tmp'), 'wb') as f:
        f.write(gzip.compress(b''.join(octets[o::4] for o in range(4)), 6, mtime=0))
    os.replace(os.path.join(sortie, 'niveaux.bin.gz.tmp'), os.path.join(sortie, 'niveaux.bin.gz'))
    with open(os.path.join(sortie, 'index.json.tmp'), 'w', encoding='utf-8') as f:
        json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'premiere': PREMIERE, 'annees': nb, 'derniere': list(derniere), 'points': points}, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(os.path.join(sortie, 'index.json.tmp'), os.path.join(sortie, 'index.json'))
    print(dt.datetime.now().strftime('%H:%M:%S'), len(points), 'points écrits, dernière dizaine', derniere, par_dizaine[derniere], flush=True)


if __name__ == '__main__':
    main()
