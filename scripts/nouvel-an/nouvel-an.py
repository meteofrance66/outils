#!/usr/bin/env python3
"""Temps du jour de l'An (1er janvier) depuis 1950, d'après les stations de Météo-France (affiche « Le Nouvel An le plus perturbé » de Studio Presse).

Sources : fichiers quotidiens de Météo-France (Licence Ouverte), BASE/QUOT : « RR-T-Vent » (pluie RR, rafale maximale FXI) et « autres paramètres »
(neige fraîche HNEIGEF). Seules les lignes du 1er janvier sont gardées, département par département (1,5 Go lus, rien n'est stocké en entier).

Pour chaque année, trois parts de stations (celles qui ont mesuré ce jour-là) :
  vent   rafale de 60 km/h ou plus (FXI, journée de 0 h à 24 h UTC)
  pluie  10 mm ou plus (RR, de 6 h UTC le 1er janvier à 6 h UTC le 2)
  neige  10 cm ou plus de neige fraîche, stations de 800 m et plus (HNEIGEF)
et, montrées à côté (ou comptées dans l'indice, au choix de l'affiche) :
  plaine   neige probable en plaine : stations sous 500 m avec 1 mm ou plus de précipitations (RR) et une maxi de 2°C ou moins (TX).
           La neige mesurée (HNEIGEF) ne sert qu'à la plus forte valeur : avant 2010, la plupart des stations n'écrivaient rien les
           jours sans neige, une part de stations enneigées serait faussée.
  verglas  risque : pluie de 0,5 mm ou plus (RR) et minimale de 0°C ou moins (TN, de 18 h UTC la veille à 18 h UTC) le même jour ;
           le verglas lui-même n'est pas mesuré
et la plus forte valeur de chaque élément, avec sa station. L'indice de perturbation est la moyenne des trois parts (src/lib/carte-meteo/nouvel-an.ts).

Usage : python3 nouvel-an.py <dossier de travail> <sortie .json> [--dernieres]
        --dernieres : ne lit que les fichiers récents de Météo-France (deux dernières années) et met à jour ces années dans <sortie .json>     (le dossier garde les extraits : une relance ne relit que ce qui manque)
"""
import csv, datetime, glob, json, os, subprocess, sys

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT'
AN = datetime.date.today().year
# La Corse est le « 20 » chez Météo-France.
DEPS = [f'{d:02d}' for d in range(1, 96) if d != 20] + ['20']
MONTAGNE = 800
PLAINE = 500


DERNIERES = '--dernieres' in sys.argv


def noms(dep, sorte, dossier):
    if DERNIERES:
        for a in (AN, AN - 1):
            n = f'Q_{dep}_latest-{a - 1}-{a}_{sorte}.csv.gz'
            if os.path.exists(os.path.join(dossier, n.replace('.csv.gz', '-0101.csv'))) or subprocess.run(['curl', '-fsI', '--retry', '5', '--retry-all-errors', '--retry-delay', '5', '-o', os.devnull, f'{MF}/{n}']).returncode == 0:
                return [n]
        raise SystemExit(f'fichier récent {sorte} introuvable pour le département {dep}')
    # Extraits déjà gardés dans le dossier de travail : pas de nouvelle lecture (une relance ne demande rien de plus au serveur).
    for a in (AN, AN - 1):
        n = [f'Q_{dep}_previous-1950-{a - 2}_{sorte}.csv.gz', f'Q_{dep}_latest-{a - 1}-{a}_{sorte}.csv.gz']
        if all(os.path.exists(os.path.join(dossier, x.replace('.csv.gz', '-0101.csv'))) for x in n):
            return n
    for a in (AN, AN - 1):
        n = [f'Q_{dep}_previous-1950-{a - 2}_{sorte}.csv.gz', f'Q_{dep}_latest-{a - 1}-{a}_{sorte}.csv.gz']
        if all(subprocess.run(['curl', '-fsI', '--retry', '5', '--retry-all-errors', '--retry-delay', '5', '-o', os.devnull, f'{MF}/{x}']).returncode == 0 for x in n):
            return n
    raise SystemExit(f'fichiers {sorte} introuvables pour le département {dep}')


def extraire(dossier, dep, sorte):
    """Lignes du 1er janvier d'un département (en-tête compris), gardées dans le dossier de travail."""
    sorties = []
    for n in noms(dep, sorte, dossier):
        chemin = os.path.join(dossier, n.replace('.csv.gz', '-0101.csv'))
        if not os.path.exists(chemin):
            r = subprocess.run(f"curl -fsSL --retry 8 --retry-all-errors --retry-delay 10 '{MF}/{n}' | gzip -dc | awk -F';' 'NR==1 || substr($6,5,4)==\"0101\"' > '{chemin}.tmp'", shell=True)
            if r.returncode:
                raise SystemExit(f'lecture impossible : {n}')
            os.replace(chemin + '.tmp', chemin)
        sorties.append(chemin)
    return sorties


def nombre(x):
    try:
        return float(x)
    except ValueError:
        return None


def main(dossier, sortie):
    os.makedirs(dossier, exist_ok=True)
    jours = {}
    for dep in DEPS:
        for sorte in ('RR-T-Vent', 'autres-parametres'):
            for chemin in extraire(dossier, dep, sorte):
                with open(chemin, encoding='utf-8') as f:
                    for r in csv.DictReader(f, delimiter=';'):
                        a = int(r['AAAAMMJJ'][:4])
                        s = jours.setdefault(a, {}).setdefault(r['NUM_POSTE'], {'nom': r['NOM_USUEL'], 'alt': nombre(r['ALTI']) or 0})
                        if sorte == 'RR-T-Vent':
                            if nombre(r['RR']) is not None:
                                s['rr'] = nombre(r['RR'])
                            if nombre(r['FXI']) is not None:
                                s['fx'] = nombre(r['FXI']) * 3.6
                            if nombre(r['TN']) is not None:
                                s['tn'] = nombre(r['TN'])
                            if nombre(r['TX']) is not None:
                                s['tx'] = nombre(r['TX'])
                        elif nombre(r['HNEIGEF']) is not None:
                            s['hn'] = nombre(r['HNEIGEF'])
    annees = []
    for a in sorted(jours):
        st = jours[a]

        def part(cle, seuil, filtre=lambda s: True):
            l = [s[cle] for s in st.values() if cle in s and filtre(s)]
            return (round(100 * sum(v >= seuil for v in l) / len(l), 1) if l else None), len(l)

        def plus_fort(cle, filtre=lambda s: True):
            m = max(((p, s) for p, s in st.items() if cle in s and filtre(s)), key=lambda x: x[1][cle], default=None)
            return [m[1]['nom'], m[0][:2], round(m[1][cle])] if m else None

        haut = lambda s: s['alt'] >= MONTAGNE
        bas = lambda s: s['alt'] < PLAINE
        (vent, nv), (pluie, npl), (neige, nn) = part('fx', 60), part('rr', 10), part('hn', 10, haut)
        for s in st.values():
            if 'rr' in s and 'tn' in s:
                s['vg'] = 1 if s['rr'] >= 0.5 and s['tn'] <= 0 else 0
            if 'rr' in s and 'tx' in s and s['alt'] < PLAINE:
                s['np'] = 1 if s['rr'] >= 1 and s['tx'] <= 2 else 0
        (plaine, npn) = part('np', 1)
        (verglas, nvg) = part('vg', 1)
        if nv < 50 or npl < 500:
            continue
        annees.append({'a': a, 'vent': vent, 'pluie': pluie, 'neige': neige, 'plaine': plaine, 'verglas': verglas, 'n': [nv, npl, nn, npn, nvg],
                       'fx': plus_fort('fx'), 'rr': plus_fort('rr'), 'hn': plus_fort('hn', haut), 'hp': plus_fort('hn', bas)})
    if DERNIERES:
        # Les années relues remplacent celles du fichier ; les autres restent.
        ancien = json.load(open(sortie, encoding='utf-8'))['annees']
        relues = {x['a'] for x in annees}
        annees = sorted([x for x in ancien if x['a'] not in relues] + annees, key=lambda x: x['a'])
    if len(annees) < 70:
        raise SystemExit(f'{len(annees)} années seulement')
    with open(sortie, 'w', encoding='utf-8') as g:
        json.dump({'maj': datetime.date.today().isoformat(), 'annees': annees}, g, ensure_ascii=False, separators=(',', ':'))
    print(len(annees), 'années, de', annees[0]['a'], 'à', annees[-1]['a'])


if __name__ == '__main__':
    main(*sys.argv[1:3])
