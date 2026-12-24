#!/usr/bin/env python3
"""
Sommes depuis le 1er janvier (Actu, « Du jamais vu depuis… ») : pluie et températures de chaque maille SIM2 de 8 km, additionnées jour après
jour dans chaque année, puis rangées par jour du calendrier, à partir des valeurs quotidiennes écrites par extraire.py. La somme d'une période
se lit alors pour toutes les années à la fois avec deux fichiers (le dernier jour moins la veille du premier), trois si elle passe le 1er janvier.

Sorties dans SORTIE :
  rr|t|tn|tx/MM-JJ.bin.gz  une ligne de 9892 valeurs (ordre de grille.json) par année depuis PREMIERE, jusqu'à la dernière qui a ce jour : somme
                           du 1er janvier (du 1er août en 1958) à ce jour compris, en dixièmes de mm ou de degré ; VIDE avant août 1958.
                           29 février d'une année ordinaire : la somme au 28 février.
                           Entiers 32 bits signés, rangés octet par octet (tous les octets faibles d'abord, puis les suivants, jusqu'aux
                           octets forts) : le fichier compressé est un tiers plus petit.
  gel|chaud/MM-JJ.bin.gz   même rangement : nombre de jours de gel (minimale de 0,5°C ou moins, voir COMPTES), et de jours de chaleur (maximale de 28,4°C ou plus, voir COMPTES)
  etp/MM-JJ.bin.gz         même rangement : évapotranspiration potentielle, en dixièmes de mm (carte « Pluie moins évaporation »)
  grille.json              pour chaque maille : [Lambert II étendu x, y (hm), latitude, longitude, [départements]]
  index.json               première année, premier et dernier jours, écrit en dernier

Usage : cumuls.py DOSSIER GRILLE.json DEPARTEMENTS.json SORTIE
        La première fois (ou pour un champ nouveau), toutes les années ; ensuite, seulement l'année en cours et la précédente (les fichiers inchangés restent en place).
"""
import array
import datetime as dt
import gzip
import json
import operator
import os
import sys
from multiprocessing import get_context

CHAMPS = ('rr', 't', 'tn', 'tx', 'gel', 'chaud', 'etp')
# Jours comptés : valeur quotidienne lue, et condition (dixièmes de °C).
# Gel : l'analyse (minimum des heures, moyenne de 8 km) est un peu plus douce que les minimales des stations. Comptées à 0°C, les gelées manquent
# à 18 % en plaine ; à 0,5°C, à 4 % (0 % en montagne) : 258 stations de 12 départements, 2025 et 2026.
# Chaleur (30°C ou plus) : l'analyse adoucit aussi les pics. Comptés à 30°C, il manque 25 à 40 % des jours ; à 28,4°C, de 0,91 à 1,11 fois le compte
# des stations de plaine (1976, 1995, 2003, 2015, 2022, 2025, 2026). À 35°C, l'écart change trop d'une année à l'autre : pas compté.
COMPTES = {'gel': ('tn', lambda v: v <= 5), 'chaud': ('tx', lambda v: v >= 284)}
VIDE16 = -32768
VIDE = -2147483648
PREMIERE = 1958
DEBUT = dt.date(1958, 8, 1)
CLES = [(dt.date(2020, 1, 1) + dt.timedelta(days=d)).strftime('%m-%d') for d in range(366)]

# Partagés avec les processus de calcul (fixés avant leur création).
N = 0
DOSSIER = ''
SORTIE = ''


def provisoire(champ, a):
    return os.path.join(SORTIE, f'provisoire-{champ}-{a}.bin')


def additionner(tache):
    """Écrit les sommes de chaque jour de l'année, sans compression ; rend le nombre de jours."""
    champ, a = tache
    source, compter = COMPTES.get(champ, (champ, None))
    with gzip.open(os.path.join(DOSSIER, f'{source}-{a}.bin.gz')) as g:
        x = array.array('h')
        x.frombytes(g.read())
    assert len(x) % N == 0, (champ, a)
    jours = len(x) // N
    avant = (DEBUT - dt.date(a, 1, 1)).days if a == DEBUT.year else 0
    somme = array.array('i', [0]) * N
    vide = (array.array('i', [VIDE]) * N).tobytes()
    with open(provisoire(champ, a), 'wb') as f:
        for d in range(jours):
            if d < avant:
                f.write(vide)
                continue
            jour = x[d * N:(d + 1) * N]
            assert min(jour) != VIDE16, f'{champ} {a}, jour {d + 1} : valeur absente'
            somme = array.array('i', map(operator.add, somme, map(compter, jour) if compter else jour))
            f.write(somme.tobytes())
    return champ, a, jours


def rang(a, cle):
    """Rang du jour dans l'année ; 29 février d'une année ordinaire : le 28."""
    m, j = int(cle[:2]), int(cle[3:])
    try:
        return (dt.date(a, m, j) - dt.date(a, 1, 1)).days
    except ValueError:
        return 58


def ranger(tache):
    """Écrit le fichier d'un jour du calendrier s'il change ; vrai s'il a été écrit."""
    champ, cle, annees = tache
    chemin = os.path.join(SORTIE, champ, f'{cle}.bin.gz')
    pas = 4 * N
    lignes = []
    avant = b''
    if os.path.exists(chemin):
        with gzip.open(chemin) as g:
            avant = g.read()
        # Des quatre plans d'octets aux entiers.
        k = len(avant) // 4
        x = bytearray(len(avant))
        for o in range(4):
            x[o::4] = avant[o * k:(o + 1) * k]
        lignes = [bytes(x[d:d + pas]) for d in range(0, len(x), pas)]
    for a, jours in annees:
        d = rang(a, cle)
        if d >= jours:
            continue
        with open(provisoire(champ, a), 'rb') as f:
            f.seek(d * pas)
            ligne = f.read(pas)
        assert len(ligne) == pas, (champ, a, cle)
        k = a - PREMIERE
        if k < len(lignes):
            lignes[k] = ligne
        else:
            assert k == len(lignes), f'{champ} {cle} : année absente avant {a}'
            lignes.append(ligne)
    x = b''.join(lignes)
    apres = b''.join(x[o::4] for o in range(4))
    if apres == avant:
        return False
    with open(chemin + '.tmp', 'wb') as f:
        f.write(gzip.compress(apres, 6, mtime=0))
    os.replace(chemin + '.tmp', chemin)
    return True


def main():
    global N, DOSSIER, SORTIE
    DOSSIER, grille, departements, SORTIE = sys.argv[1:5]
    points = json.load(open(grille))['points']
    deps = json.load(open(departements))
    N = len(points)
    assert len(deps) == N
    derniere = max(a for a in range(PREMIERE, dt.date.today().year + 1) if os.path.exists(os.path.join(DOSSIER, f'rr-{a}.bin.gz')))
    ecrits = 0
    fins = set()
    for champ in CHAMPS:
        os.makedirs(os.path.join(SORTIE, champ), exist_ok=True)
        # Champ complet : seules les deux dernières années peuvent changer.
        fait = sum(n.endswith('.bin.gz') for n in os.listdir(os.path.join(SORTIE, champ))) == len(CLES)
        annees = range(derniere - 1 if fait else PREMIERE, derniere + 1)
        # « fork » : les processus héritent des réglages.
        with get_context('fork').Pool(int(os.environ.get('PROCESSUS', '3'))) as pool:
            jours = sorted((a, j) for _, a, j in pool.imap_unordered(additionner, [(champ, a) for a in annees]))
            ecrits += sum(pool.imap_unordered(ranger, [(champ, cle, jours) for cle in CLES], chunksize=4))
        fins.add(dt.date(derniere, 1, 1) + dt.timedelta(days=jours[-1][1] - 1))
        for a in annees:
            os.remove(provisoire(champ, a))
        print(dt.datetime.now().strftime('%H:%M:%S'), champ, 'rangé', flush=True)
    assert len(fins) == 1, fins
    fin = fins.pop()
    json.dump({'points': [[*p, d] for p, d in zip(points, deps)]}, open(os.path.join(SORTIE, 'grille.json'), 'w'), separators=(',', ':'))
    json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'premiere': PREMIERE, 'debut': DEBUT.isoformat(), 'fin': fin.isoformat(), 'mailles': N},
              open(os.path.join(SORTIE, 'index.json'), 'w'))
    print('sommes depuis le 1er janvier :', ecrits, 'fichiers écrits, jusqu’au', fin, flush=True)


if __name__ == '__main__':
    main()
