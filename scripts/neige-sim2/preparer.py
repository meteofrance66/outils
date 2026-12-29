#!/usr/bin/env python3
"""
Neige en France depuis 1958 : réduit la réanalyse SIM2 de Météo-France (Safran-Isba, maille 8 km, quotidienne,
data.gouv.fr, Licence Ouverte 2.0) à ce qu'affiche l'outil « La neige en France ».

Pour chaque jour :
  - les mailles « enneigées » : au moins 1 cm de neige au sol à un moment de la journée (plus grande valeur de HTEURNEIGEX, maximum du jour,
    et de HTEURNEIGE, moyenne du jour), un bit par maille. La moyenne seule manquait les neiges fondues dans la journée (Perpignan, 8 mars 2010 :
    3 cm au plus fort, 0,9 cm en moyenne). Au-dessus de 5 °C de moyenne, moins de 10 cm ne comptent pas : le modèle garde parfois une
    pellicule sous la pluie (plaine du Roussillon, 21 janvier 2020 : 8 °C, 50 mm de pluie, aucune chute de neige) ;
  - les mailles où il est tombé une vraie neige sans atteindre ce seuil au sol : au moins 2 mm d'eau tombés en neige (PRENEI, environ 2 cm)
    avec une température moyenne d'au plus 1,5 °C. Elles comptent pour la « dernière neige », pas pour la surface enneigée ;
  - la surface enneigée de la France : somme, sur les 9 892 mailles de 64 km², de la part de maille couverte (SNOW_FRAC, de 0 à 1).

Sorties dans DOSSIER (servi par nginx sur data.alertes-meteo.com/neige-sim2/) :
  grille.json            mailles dans l'ordre des bits : Lambert II étendu (hm), latitude, longitude
  neige-AAAA.bin.gz      pour chaque jour de l'année, ceil(9892/8) octets (bit i = maille i enneigée)
  chute-AAAA.bin.gz      même format : chutes sans 1 cm au sol
  hauteur-AAAA.bin.gz    pour chaque jour, un octet par maille : hauteur de neige au sol au plus fort de la journée (HTEURNEIGEX), seulement
                         pour les mailles enneigées ; 0 à 200 = cm, au-delà 200 + (cm - 200) / 10 (jusqu'à 750 cm)
  surface-AAAA.json      jours de l'année et surface enneigée de chaque jour (km²)
  index.json             toutes les années (reconstruit à partir des surface-AAAA.json) : plusieurs calculs peuvent tourner ensemble

Usage : preparer.py DOSSIER [ANNEE ...]   (sans année : toutes, de 1958 à l'année en cours, plus « latest »)
Une année déjà faite n'est refaite que si elle est demandée ou si c'est l'une des deux dernières.
Le fichier annuel de Météo-France n'est complété qu'une fois par mois : « latest » (les 60 derniers jours, chaque matin) bouche la fin de
l'année en cours, et celle de l'année précédente en janvier, quand l'année qui commence n'a pas encore de fichier.
Le site lit les jours bout à bout depuis le 1er janvier 1958 : une année avec un trou, ou qui s'arrête avant celle déjà en ligne, n'est pas
écrite (l'ancienne reste en place, les autres années sont faites quand même, et le script finit en erreur).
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
CHUTE_MM = 2.0  # neige tombée dans la journée, en mm d'eau
CHUTE_T_MAX = 1.5  # °C, température moyenne du jour
DOUX = 5.0  # °C : au-dessus, une couche de moins de MINCE_M est une pellicule du modèle, pas une vraie neige
MINCE_M = 0.10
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
        # Un fichier absent (l'année qui commence, en janvier) : le dire tout de suite, sans les reprises ci-dessous (dix minutes sur un 404).
        tete = subprocess.run(['curl', '-sI', '-o', '/dev/null', '-w', '%{http_code}', '--retry', '5', '--retry-delay', '10', BASE + fichier],
                              capture_output=True, text=True)
        if tete.stdout.strip() == '404':
            raise FileNotFoundError(fichier)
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


def octet_hauteur(m):
    """Hauteur en mètres → un octet : le centimètre jusqu'à 2 m, puis par 10 cm jusqu'à 7,50 m."""
    cm = round(m * 100)
    return max(1, cm) if cm <= 200 else min(255, 200 + round((cm - 200) / 10))


def traiter(fichier, index_pt, n):
    """Télécharge un fichier QUOT_SIM2 puis le lit ; renvoie {date: (bits, surface, bits des chutes)}. Le fichier est effacé après lecture."""
    jours = {}
    chemin = telecharger(fichier)
    with gzip.open(chemin, 'rt', encoding='utf-8', newline='') as texte:
        lecteur = csv.reader(texte, delimiter=';')
        tete = next(lecteur)
        ix, iy, idate = tete.index('LAMBX'), tete.index('LAMBY'), tete.index('DATE')
        ih, ix_max, ifr = tete.index('HTEURNEIGE'), tete.index('HTEURNEIGEX'), tete.index('SNOW_FRAC')
        ip, it = tete.index('PRENEI'), tete.index('T')
        for c in lecteur:
            d = c[idate]
            j = jours.get(d)
            if j is None:
                j = jours[d] = [bytearray((n + 7) // 8), 0.0, bytearray((n + 7) // 8), bytearray(n)]
            i = index_pt.get((c[ix], c[iy]))
            if i is None:
                continue
            h, hx, p = c[ih], c[ix_max], c[ip]
            sol = max(float(h) if h and h != '0.0' else 0.0, float(hx) if hx and hx != '0.0' else 0.0)
            if sol >= SEUIL_M and (float(h or 0) >= MINCE_M or not c[it] or float(c[it]) <= DOUX):
                j[0][i >> 3] |= 1 << (i & 7)
                j[3][i] = octet_hauteur(sol)
            elif p and p != '0.0' and float(p) >= CHUTE_MM and c[it] and float(c[it]) <= CHUTE_T_MAX:
                j[2][i >> 3] |= 1 << (i & 7)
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
    latest = None
    refus = []

    for a in annees:
        sortie = os.path.join(dossier, f'neige-{a}.bin.gz')
        if os.path.exists(sortie) and os.path.exists(os.path.join(dossier, f'hauteur-{a}.bin.gz')) and not demandees and a < annee_courante - 1:
            continue
        print('année', a, flush=True)
        try:
            jours = traiter(f'QUOT_SIM2_{a}.csv.gz', index_pt, n)
        except FileNotFoundError:
            # Normal début janvier pour l'année qui commence : « latest » en donne les premiers jours.
            print('  pas de fichier annuel', flush=True)
            jours = {}
        if a >= annee_courante - 1:
            if latest is None:
                latest = traiter('QUOT_SIM2_latest.csv.gz', index_pt, n)
            jours.update(latest)
        jours = {d: v for d, v in jours.items() if d.startswith(str(a))}
        if not jours:
            # Les 1er et 2 janvier, « latest » ne va pas encore jusqu'à l'année qui commence.
            print('  aucun jour', flush=True)
            if a != annee_courante:
                refus.append(f'{a} : aucun jour')
            continue
        debut = dt.date(a, 1, 1)
        fin = dt.datetime.strptime(max(jours), '%Y%m%d').date()
        dates = [(debut + dt.timedelta(days=k)).strftime('%Y%m%d') for k in range((fin - debut).days + 1)]
        # Pas de trou (sauf en 1958, qui commence le 1er août) ni de retour en arrière : sinon, l'année déjà en ligne reste en place.
        absents = [d for d in dates if d not in jours]
        chemin_annee = os.path.join(dossier, f'surface-{a}.json')
        motif = None
        if absents and a > 1958:
            motif = f'{len(absents)} jour(s) absent(s), dont le {absents[0][6:]}/{absents[0][4:6]}'
        elif os.path.exists(chemin_annee) and json.load(open(chemin_annee))['fin'] > fin.isoformat():
            motif = f"les données s'arrêtent le {fin:%d/%m}, avant celles déjà en ligne"
        if motif:
            print('  refusée :', motif, flush=True)
            refus.append(f'{a} : {motif}')
            continue
        vide = bytes((n + 7) // 8)
        octets = b''.join(jours[d][0] if d in jours else vide for d in dates)
        chutes = b''.join(jours[d][2] if d in jours else vide for d in dates)
        hauteurs = b''.join(jours[d][3] if d in jours else bytes(n) for d in dates)
        surfaces = [round(jours[d][1]) if d in jours else None for d in dates]
        trous = len(absents)
        for chemin, contenu in ((os.path.join(dossier, f'chute-{a}.bin.gz'), chutes), (os.path.join(dossier, f'hauteur-{a}.bin.gz'), hauteurs), (sortie, octets)):
            with gzip.open(chemin + '.tmp', 'wb', compresslevel=9) as g:
                g.write(contenu)
            os.replace(chemin + '.tmp', chemin)
        json.dump({'jours': len(surfaces), 'fin': fin.isoformat(), 'surface': surfaces, 'trous': trous}, open(chemin_annee + '.tmp', 'w'), separators=(',', ':'))
        os.replace(chemin_annee + '.tmp', chemin_annee)
        print('  jours', len(surfaces), 'trous', trous, 'max km2', max(s or 0 for s in surfaces), flush=True)
        # Index : seulement des années consécutives depuis 1958 (le site lit les jours bout à bout).
        index = {'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'seuil_cm': SEUIL_M * 100, 'mailles': n, 'octets_par_jour': (n + 7) // 8, 'annees': {}}
        b = 1958
        while os.path.exists(os.path.join(dossier, f'surface-{b}.json')) and os.path.exists(os.path.join(dossier, f'neige-{b}.bin.gz')):
            fiche = index['annees'][str(b)] = json.load(open(os.path.join(dossier, f'surface-{b}.json')))
            if fiche['fin'] != f'{b}-12-31':
                break  # après une année incomplète, les jours suivants seraient mal datés
            b += 1
        tmp = chemin_index + f'.{os.getpid()}.tmp'
        json.dump(index, open(tmp, 'w'), separators=(',', ':'))
        os.replace(tmp, chemin_index)

    if refus:
        sys.exit('années refusées, laissées telles quelles : ' + ' ; '.join(refus))


if __name__ == '__main__':
    main()
