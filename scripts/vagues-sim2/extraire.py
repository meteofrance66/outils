#!/usr/bin/env python3
"""
Valeurs quotidiennes de la réanalyse SIM2 de Météo-France (Safran-Isba, maille 8 km, Licence Ouverte 2.0), réduites à ce qui sert aux vagues
de chaleur et de froid, aux indicateurs de températures, aux précipitations et aux sécheresses. Lit QUOT_SIM2_AAAA.csv.gz et écrit, par année,
dans DOSSIER, pour chaque jour depuis le 1er janvier, une valeur par maille (ordre de grille.json), entier 16 bits petit-boutiste, -32768 si absente :
  t-AAAA.bin.gz, tn-AAAA.bin.gz, tx-AAAA.bin.gz   température moyenne, minimale et maximale, en dixièmes de degré
  rr-AAAA.bin.gz                                  précipitations (pluie PRELIQ + neige PRENEI), en dixièmes de mm
  swi-AAAA.bin.gz                                 indice d'humidité des sols SWI, en millièmes
  etp-AAAA.bin.gz                                 évapotranspiration potentielle ETP, en dixièmes de mm
  jours-AAAA.json                                 nombre de jours, dernier jour, valeurs manquantes
Le fichier de Météo-France est effacé dès qu'il est lu.

Usage : extraire.py DOSSIER GRILLE.json ANNEE [ANNEE ...]     (une année dont tous les fichiers existent est sautée, sauf l'année en cours
                                                              et la précédente)
Le fichier annuel n'est complété qu'une fois par mois : « latest » (les 60 derniers jours, chaque matin) bouche la fin, début janvier compris.
"""
import array
import csv
import datetime as dt
import gzip
import json
import os
import subprocess
import sys

BASE = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/REF_CC/SIM/'
VIDE = -32768
# Nom, colonnes additionnées, facteur vers l'entier stocké.
CHAMPS = (('t', ('T',), 10), ('tn', ('TINF_H',), 10), ('tx', ('TSUP_H',), 10), ('rr', ('PRELIQ', 'PRENEI'), 10), ('swi', ('SWI',), 1000),
          ('etp', ('ETP',), 10))


def telecharger(fichier, cache):
    chemin = os.path.join(cache, f'{os.getpid()}-{fichier}')
    for _ in range(25):
        r = subprocess.run(['curl', '-fsSL', '--retry', '10', '--retry-all-errors', '--retry-delay', '15', '--speed-limit', '20000', '--speed-time', '90',
                            '-C', '-', '-o', chemin, BASE + fichier])
        if r.returncode == 0:
            return chemin
        if r.returncode == 22:
            raise FileNotFoundError(fichier)
    raise RuntimeError(f'téléchargement impossible : {fichier} (curl {r.returncode})')


def lire(fichier, cache, index_pt, n, jours):
    chemin = telecharger(fichier, cache)
    try:
        with gzip.open(chemin, 'rt', encoding='utf-8', newline='') as texte:
            lecteur = csv.reader(texte, delimiter=';')
            tete = next(lecteur)
            ix, iy, idate = tete.index('LAMBX'), tete.index('LAMBY'), tete.index('DATE')
            cols = [([tete.index(c) for c in colonnes], f) for _, colonnes, f in CHAMPS]
            for c in lecteur:
                i = index_pt.get((c[ix], c[iy]))
                if i is None:
                    continue
                j = jours.get(c[idate])
                if j is None:
                    j = jours[c[idate]] = [array.array('h', [VIDE]) * n for _ in cols]
                for k, (qs, f) in enumerate(cols):
                    vs = [c[q] for q in qs]
                    if all(vs):
                        j[k][i] = round(sum(map(float, vs)) * f)
    finally:
        os.remove(chemin)


def main():
    dossier, grille = sys.argv[1], json.load(open(sys.argv[2]))['points']
    cache = os.path.join(dossier, 'cache')
    os.makedirs(cache, exist_ok=True)
    n = len(grille)
    index_pt = {(str(p[0]), str(p[1])): i for i, p in enumerate(grille)}
    courante = dt.date.today().year
    latest = None
    for a in map(int, sys.argv[3:]):
        fiche = os.path.join(dossier, f'jours-{a}.json')
        if a < courante - 1 and all(os.path.exists(x) for x in [fiche] + [os.path.join(dossier, f'{nom}-{a}.bin.gz') for nom, _, _ in CHAMPS]):
            continue
        jours = {}
        try:
            lire(f'QUOT_SIM2_{a}.csv.gz', cache, index_pt, n, jours)
        except FileNotFoundError:
            # Début janvier : l'année qui commence n'a pas encore son fichier.
            if a != courante:
                raise
        if a >= courante - 1:
            if latest is None:
                latest = {}
                lire('QUOT_SIM2_latest.csv.gz', cache, index_pt, n, latest)
            jours.update({d: v for d, v in latest.items() if d.startswith(str(a))})
        if not jours:
            print(a, 'pas encore de jour', flush=True)
            continue
        fin = dt.datetime.strptime(max(jours), '%Y%m%d').date()
        vide = array.array('h', [VIDE]) * n
        dates = [dt.date(a, 1, 1) + dt.timedelta(days=k) for k in range((fin - dt.date(a, 1, 1)).days + 1)]
        # Jamais de trou ni de retour en arrière : l'année déjà faite reste en place.
        if a > 1958:
            absents = [d for d in dates if d.strftime('%Y%m%d') not in jours]
            if absents:
                raise RuntimeError(f'{a} : {len(absents)} jours absents, dont {absents[0]}')
        if os.path.exists(fiche) and json.load(open(fiche))['fin'] > fin.isoformat():
            raise RuntimeError(f'{a} : fichier plus court que celui déjà traité')
        manquants = 0
        for k, (nom, _, _) in enumerate(CHAMPS):
            chemin = os.path.join(dossier, f'{nom}-{a}.bin.gz')
            with gzip.open(chemin + '.tmp', 'wb', compresslevel=6) as g:
                for d in dates:
                    j = jours.get(d.strftime('%Y%m%d'))
                    ligne = j[k] if j else vide
                    if k == 0:
                        manquants += ligne.count(VIDE)
                    g.write(ligne.tobytes())
            os.replace(chemin + '.tmp', chemin)
        json.dump({'jours': len(dates), 'premier': min(jours), 'fin': fin.isoformat(), 'manquants': manquants}, open(fiche + '.tmp', 'w'))
        os.replace(fiche + '.tmp', fiche)
        print(dt.datetime.now().strftime('%H:%M:%S'), a, len(dates), 'jours, manquants', manquants, flush=True)


if __name__ == '__main__':
    main()
