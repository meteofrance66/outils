#!/usr/bin/env python3
"""
Neige en France depuis 1958 : réduit la réanalyse SIM2 de Météo-France (Safran-Isba, maille 8 km, quotidienne,
data.gouv.fr, Licence Ouverte 2.0) à ce qu'affiche l'outil « La neige en France ».

Pour chaque jour :
  - les mailles « enneigées » : épaisseur moyenne du manteau (HTEURNEIGE) d'au moins 1 cm, un bit par maille ;
  - la surface enneigée de la France : somme, sur les 9 892 mailles de 64 km², de la part de maille couverte (SNOW_FRAC, de 0 à 1).

Sorties dans DOSSIER (servi par nginx sur data.alertes-meteo.com/neige-sim2/) :
  grille.json            mailles dans l'ordre des bits : Lambert II étendu (hm), latitude, longitude
  neige-AAAA.bin.gz      pour chaque jour de l'année, ceil(9892/8) octets (bit i = maille i enneigée)
  surface-AAAA.json      jours de l'année et surface enneigée de chaque jour (km²)
  index.json             toutes les années (reconstruit à partir des surface-AAAA.json) : plusieurs calculs peuvent tourner ensemble

Usage : preparer.py DOSSIER [ANNEE ...]   (sans année : toutes, de 1958 à l'année en cours, plus « latest »)
Une année déjà faite n'est refaite que si elle est demandée ou si c'est l'une des deux dernières.
"""
import csv
import datetime as dt
import gzip
import subprocess
import json
import os
import sys
import urllib.request

BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/REF_CC/SIM/'
SEUIL_M = 0.01  # 1 cm de neige au sol
AIRE_KM2 = 64.0


def lire_grille(dossier):
    chemin = os.path.join(dossier, 'grille.json')
    if os.path.exists(chemin):
        return json.load(open(chemin))
    with urllib.request.urlopen(BASE + 'coordonnees_grille_safran_lambert-2-etendu.csv', timeout=120) as r:
        lignes = r.read().decode('utf-8').strip().splitlines()[1:]
    pts = []
    for l in lignes:
        x, y, lat, lon = l.split(';')
        pts.append([int(x), int(y), round(float(lat.replace(',', '.')), 4), round(float(lon.replace(',', '.')), 4)])
    json.dump({'source': 'Météo-France, grille Safran (Lambert II étendu, hm)', 'points': pts}, open(chemin, 'w'), separators=(',', ':'))
    return json.load(open(chemin))


CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cache')


def telecharger(fichier):
    """curl avec reprises : le serveur de Météo-France cale parfois de longues minutes en plein fichier."""
    os.makedirs(CACHE, exist_ok=True)
    chemin = os.path.join(CACHE, fichier)
    if fichier.endswith('latest.csv.gz') and os.path.exists(chemin):
        os.remove(chemin)
    if not os.path.exists(chemin):
        r = subprocess.run(['curl', '-fsSL', '--retry', '30', '--retry-all-errors', '--retry-delay', '20', '--speed-limit', '20000', '--speed-time', '120',
                            '-C', '-', '-o', chemin + '.part', BASE + fichier])
        if r.returncode == 22 and not os.path.exists(chemin + '.part'):
            raise FileNotFoundError(fichier)
        if r.returncode != 0:
            # Reprise jusqu'au bout : un arrêt pour lenteur (code 28) ou une coupure se poursuit là où il s'était arrêté.
            for _ in range(20):
                r = subprocess.run(['curl', '-fsSL', '--retry', '30', '--retry-all-errors', '--retry-delay', '20', '--speed-limit', '20000', '--speed-time', '120',
                                    '-C', '-', '-o', chemin + '.part', BASE + fichier])
                if r.returncode in (0, 33):
                    break
            else:
                raise RuntimeError(f'téléchargement impossible : {fichier}')
        os.replace(chemin + '.part', chemin)
    return chemin


def traiter(fichier, index_pt, n):
    """Télécharge un fichier QUOT_SIM2 puis le lit ; renvoie {date: (bits, surface)}. Le fichier est effacé après lecture."""
    jours = {}
    chemin = telecharger(fichier)
    with gzip.open(chemin, 'rt', encoding='utf-8', newline='') as texte:
        lecteur = csv.reader(texte, delimiter=';')
        tete = next(lecteur)
        ix, iy, idate = tete.index('LAMBX'), tete.index('LAMBY'), tete.index('DATE')
        ih, ifr = tete.index('HTEURNEIGE'), tete.index('SNOW_FRAC')
        for c in lecteur:
            d = c[idate]
            j = jours.get(d)
            if j is None:
                j = jours[d] = [bytearray((n + 7) // 8), 0.0]
            i = index_pt.get((c[ix], c[iy]))
            if i is None:
                continue
            h = c[ih]
            if h and h != '0.0' and float(h) >= SEUIL_M:
                j[0][i >> 3] |= 1 << (i & 7)
            f = c[ifr]
            if f and f != '0.0':
                j[1] += float(f) * AIRE_KM2  # SNOW_FRAC : fraction de 0 à 1
    os.remove(chemin)
    return jours


def main():
    dossier = sys.argv[1]
    os.makedirs(dossier, exist_ok=True)
    grille = lire_grille(dossier)['points']
    n = len(grille)
    index_pt = {(str(p[0]), str(p[1])): i for i, p in enumerate(grille)}
    annee_courante = dt.date.today().year
    demandees = [int(a) for a in sys.argv[2:]]
    annees = demandees or list(range(1958, annee_courante + 1))
    chemin_index = os.path.join(dossier, 'index.json')

    for a in annees:
        sortie = os.path.join(dossier, f'neige-{a}.bin.gz')
        if os.path.exists(sortie) and not demandees and a < annee_courante - 1:
            continue
        print('année', a, flush=True)
        try:
            jours = traiter(f'QUOT_SIM2_{a}.csv.gz', index_pt, n)
        except FileNotFoundError:
            print('  absente', flush=True)
            continue
        # L'année en cours : compléter par le fichier « latest » (60 derniers jours, mis à jour chaque jour).
        if a == annee_courante:
            try:
                for d, v in traiter('QUOT_SIM2_latest.csv.gz', index_pt, n).items():
                    if d.startswith(str(a)):
                        jours[d] = v
            except Exception as e:  # noqa: BLE001
                print('  latest indisponible', e, flush=True)
        dates = sorted(jours)
        # Jours consécutifs depuis le 1er janvier : un trou éventuel est comblé par un jour vide (rare, signalé).
        debut = dt.date(a, 1, 1)
        fin = dt.datetime.strptime(dates[-1], '%Y%m%d').date()
        octets = bytearray()
        surfaces = []
        d = debut
        trous = 0
        while d <= fin:
            k = d.strftime('%Y%m%d')
            if k in jours:
                octets += jours[k][0]
                surfaces.append(round(jours[k][1]))
            else:
                octets += bytearray((n + 7) // 8)
                surfaces.append(None)
                trous += 1
            d += dt.timedelta(days=1)
        with gzip.open(sortie + '.tmp', 'wb', compresslevel=9) as g:
            g.write(octets)
        os.replace(sortie + '.tmp', sortie)
        chemin_annee = os.path.join(dossier, f'surface-{a}.json')
        json.dump({'jours': len(surfaces), 'fin': fin.isoformat(), 'surface': surfaces, 'trous': trous}, open(chemin_annee + '.tmp', 'w'), separators=(',', ':'))
        os.replace(chemin_annee + '.tmp', chemin_annee)
        print('  jours', len(surfaces), 'trous', trous, 'max km2', max(s or 0 for s in surfaces), flush=True)
        # Index : seulement des années consécutives depuis 1958 (le site lit les jours bout à bout).
        index = {'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'seuil_cm': SEUIL_M * 100, 'mailles': n, 'octets_par_jour': (n + 7) // 8, 'annees': {}}
        b = 1958
        while os.path.exists(os.path.join(dossier, f'surface-{b}.json')) and os.path.exists(os.path.join(dossier, f'neige-{b}.bin.gz')):
            index['annees'][str(b)] = json.load(open(os.path.join(dossier, f'surface-{b}.json')))
            b += 1
        tmp = chemin_index + f'.{os.getpid()}.tmp'
        json.dump(index, open(tmp, 'w'), separators=(',', ':'))
        os.replace(tmp, chemin_index)


if __name__ == '__main__':
    main()
