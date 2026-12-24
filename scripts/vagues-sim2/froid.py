#!/usr/bin/env python3
"""
Heures de froid (Actu, Studio Presse) : heures à moins de 7,2°C mesurées sous abri par les stations de Météo-France, du 1er octobre au 31 mars,
chaque hiver depuis 2010-2011. Comptées heure par heure dans les fichiers horaires publics (BASE/HOR) : l'estimation d'après la grille SIM se
trompe de 23 % dans la plaine du Roussillon.

Sorties dans SORTIE :
  saisons/DEP-AAAA.json  un hiver (AAAA : année de son 1er octobre) d'un département, gardé une fois terminé
  heures.bin.gz          octets : pour chaque station, chaque hiver depuis PREMIERE et chaque jour du 1er octobre au 31 mars (183, 29 février compris) :
                         heures à moins de 7,2°C (jour de 0 h à 23 h UTC, ramenées à 24 h s'il manque une ou deux mesures) ; 255 : absent
  index.json             date du calcul, premier hiver, dernier jour, stations [numéro, nom, latitude, longitude, altitude, département], écrit en dernier

Usage : froid.py SORTIE [DEP …]
        La première fois, tous les hivers (environ 10 Go lus au fil de l'eau, rien n'est gardé) ; ensuite, seulement l'hiver en cours, et rien d'avril à septembre.
"""
import base64
import datetime as dt
import gzip
import json
import os
import sys
import time
import urllib.error
import urllib.request
from multiprocessing import Pool

BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR'
SEUIL = 7.2
PREMIERE = 2010
ABSENT = 255
MOIS = ('10', '11', '12', '01', '02', '03')
# Rang de chaque jour du calendrier, 29 février compris (hiver 2019-2020).
JOURS = [(dt.date(2019, 10, 1) + dt.timedelta(days=d)).strftime('%m%d') for d in range(183)]
RANG = {j: i for i, j in enumerate(JOURS)}
DEPARTEMENTS = [f'{d:02d}' for d in range(1, 96)]
SORTIE = ''


def chemin(dep, saison):
    return os.path.join(SORTIE, 'saisons', f'{dep}-{saison}.json')


def lire(dep, periode, saisons):
    """Heures de froid de chaque station et de chaque hiver demandé dans un fichier ; nul s'il n'existe pas."""
    for essai in range(4):
        try:
            stations = {}
            with urllib.request.urlopen(f'{BASE}/H_{dep}_{periode}.csv.gz', timeout=60) as r, gzip.open(r, 'rt', encoding='utf-8') as g:
                noms = g.readline().strip().split(';')
                assert noms[:6] == ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJHH'], noms[:6]
                it = noms.index('T')
                assert noms[it + 1] == 'QT'
                for ligne in g:
                    c = ligne.split(';', it + 2)
                    d = c[5]
                    if d[4:6] not in MOIS or not c[it] or c[it + 1].strip() == '2':
                        continue
                    a = int(d[:4]) - (d[4:6] < '10')
                    if a not in saisons:
                        continue
                    s = stations.get(c[0])
                    if s is None:
                        s = stations[c[0]] = {'infos': None, 'h': {}}
                    s['infos'] = (d, c[1], float(c[2]), float(c[3]), int(c[4]))
                    n = s['h'].get(a)
                    if n is None:
                        n = s['h'][a] = [bytearray(183), bytearray(183)]
                    k = RANG[d[4:8]]
                    n[0][k] += 1
                    n[1][k] += float(c[it]) < SEUIL
            return stations
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            erreur = e
        except (OSError, EOFError) as e:
            erreur = e
        time.sleep(5 * (essai + 1))
    raise RuntimeError(f'{dep} {periode} : {erreur}')


def departement(tache):
    """Écrit les hivers demandés d'un département."""
    dep, saisons = tache
    an = dt.datetime.now(dt.timezone.utc).year
    toutes = {}
    # Le fichier récent porte les deux dernières années ; son nom change en janvier, parfois quelques jours plus tard.
    recent = None
    for a in (an, an - 1):
        recent = lire(dep, f'latest-{a - 1}-{a}', saisons)
        if recent is not None:
            break
    if recent is None:
        raise RuntimeError(f'{dep} : fichier récent introuvable')
    fichiers = [recent]
    if min(saisons) < a - 1:
        fichiers.append(lire(dep, f'previous-2020-{a - 2}', saisons))
    if min(saisons) < 2020:
        fichiers.append(lire(dep, '2010-2019', saisons))
    for stations in fichiers:
        for num, s in (stations or {}).items():
            t = toutes.setdefault(num, {'infos': s['infos'], 'h': {}})
            t['infos'] = max(t['infos'], s['infos'])
            for saison, (n, f) in s['h'].items():
                m = t['h'].setdefault(saison, [bytearray(183), bytearray(183)])
                for k in range(183):
                    m[0][k] += n[k]
                    m[1][k] += f[k]
    for saison in saisons:
        x = {}
        for num, s in toutes.items():
            if saison in s['h']:
                n, f = s['h'][saison]
                jours = bytes(min(24, round(f[k] * 24 / n[k])) if n[k] >= 22 else ABSENT for k in range(183))
                x[num] = [*s['infos'][1:], base64.b64encode(jours).decode()]
        with open(chemin(dep, saison) + '.tmp', 'w', encoding='utf-8') as g:
            json.dump(x, g, ensure_ascii=False, separators=(',', ':'))
        os.replace(chemin(dep, saison) + '.tmp', chemin(dep, saison))
    return dep


def main():
    global SORTIE
    SORTIE = sys.argv[1]
    deps = sys.argv[2:] or DEPARTEMENTS
    os.makedirs(os.path.join(SORTIE, 'saisons'), exist_ok=True)
    hier = dt.datetime.now(dt.timezone.utc).date() - dt.timedelta(days=1)
    encours = hier.year - (hier.month < 10)
    # Terminé : plus rien ne bouge après le 15 avril.
    fini = hier > dt.date(encours + 1, 4, 15)
    taches = []
    for dep in deps:
        s = {a for a in range(PREMIERE, encours + 1) if not os.path.exists(chemin(dep, a)) or (a == encours and not fini)}
        if s:
            taches.append((dep, s))
    if not taches:
        print('heures de froid : hiver terminé, rien à refaire')
        return
    with Pool(int(os.environ.get('PROCESSUS', '3')), initializer=regler, initargs=(SORTIE,)) as pool:
        for i, dep in enumerate(pool.imap_unordered(departement, taches), 1):
            print(dt.datetime.now().strftime('%H:%M:%S'), dep, f'{i}/{len(taches)}', flush=True)

    saisons = list(range(PREMIERE, encours + 1))
    stations = {}
    for dep in deps:
        for rang, a in enumerate(saisons):
            for num, (nom, lat, lon, alt, jours) in json.load(open(chemin(dep, a), encoding='utf-8')).items():
                s = stations.setdefault(num, {'x': None, 'h': [bytes([ABSENT]) * 183 for _ in saisons]})
                s['x'] = [num, nom, lat, lon, alt, dep]
                s['h'][rang] = base64.b64decode(jours)
    # Stations de l'hiver en cours seulement.
    garde = [s for _, s in sorted(stations.items()) if any(v != ABSENT for v in s['h'][-1])]
    # Dernier jour connu de la moitié des stations au moins.
    assert len(garde) >= (1000 if len(deps) > 90 else 5), len(garde)
    connus = [k for k in range(183) if sum(s['h'][-1][k] != ABSENT for s in garde) * 2 >= len(garde)]
    fin = JOURS[connus[-1]]
    fin = f'{encours if fin >= "1001" else encours + 1}-{fin[:2]}-{fin[2:]}'
    with open(os.path.join(SORTIE, 'heures.bin.gz'), 'wb') as g:
        g.write(gzip.compress(b''.join(h for s in garde for h in s['h']), 9, mtime=0))
    json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'premiere': PREMIERE, 'saisons': len(saisons), 'fin': fin, 'stations': [s['x'] for s in garde]},
              open(os.path.join(SORTIE, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('heures de froid :', len(garde), 'stations, jusqu’au', fin, flush=True)


def regler(sortie):
    global SORTIE
    SORTIE = sortie


if __name__ == '__main__':
    main()
