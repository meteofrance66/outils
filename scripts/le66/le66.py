#!/usr/bin/env python3
"""Historique des stations Météo-France des Pyrénées-Orientales pour « Le 66 en chiffres » (outils) : relevés de chaque jour sur 400 jours,
vent heure par heure sur dix jours, plus fortes valeurs de chaque mois depuis 1950.

Sources : fichiers quotidiens et horaires publiés chaque matin par Météo-France. Les archives (14 Mo) sont lues une fois puis gardées.
Les jours que le fichier quotidien n'a pas encore sont calculés d'après les relevés horaires, de minuit à minuit (heure de Paris) : statut « provisoire ».
Une valeur que Météo-France marque douteuse (code 2) n'est jamais reprise. Une valeur absente vaut null, jamais zéro.

Usage : python3 le66.py <dossier de travail> <fichier de sortie, .json>
"""
import collections, csv, datetime as dt, gzip, io, json, os, sys, urllib.error, urllib.request
from zoneinfo import ZoneInfo

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE'
PARIS = ZoneInfo('Europe/Paris')
AUJ = dt.datetime.now(PARIS).date()
JOURS, HEURES, TOP = 400, 240, 8
SEUILS = (50, 70, 90, 100, 120, 140)
# Colonne, code qualité, multiplicateur (km/h pour le vent), bornes plausibles.
VAR = {'tx': ('TX', 1, -35, 47), 'tn': ('TN', 1, -42, 35), 'rr': ('RR', 1, 0, 1000), 'raf': ('FXI', 3.6, 0, 320)}
# Records suivis : plus forte maximale, plus basse minimale, minimale la plus douce, plus forte rafale, plus forte pluie.
RECORDS = {'tx': ('tx', -1), 'tn': ('tn', 1), 'doux': ('tn', -1), 'raf': ('raf', -1), 'rr': ('rr', -1)}


def telecharger(nom):
    with urllib.request.urlopen(f'{MF}/{nom}', timeout=120) as r:
        return r.read()


def existe(nom):
    try:
        urllib.request.urlopen(urllib.request.Request(f'{MF}/{nom}', method='HEAD'), timeout=30).close()
        return True
    except urllib.error.HTTPError:
        return False


def lignes(octets):
    return csv.DictReader(io.TextIOWrapper(gzip.GzipFile(fileobj=io.BytesIO(octets)), encoding='utf-8'), delimiter=';')


def valeur(r, c):
    col, mult, bas, haut = VAR[c]
    brut = r.get(col)
    if not brut or r.get('Q' + col) == '2':
        return None
    v = round(float(brut) * mult, 1)
    return v if bas <= v <= haut else None


def main():
    os.nice(10)
    travail, sortie = sys.argv[1:3]
    os.makedirs(travail, exist_ok=True)
    # En janvier, Météo-France décale les années dans le nom des fichiers.
    a = next((a for a in (AUJ.year, AUJ.year - 1) if existe(f'QUOT/Q_66_latest-{a - 1}-{a}_RR-T-Vent.csv.gz')), None)
    if a is None:
        raise SystemExit('fichiers quotidiens introuvables')
    ancien = f'Q_66_previous-1950-{a - 2}_RR-T-Vent.csv.gz'
    garde = f'{travail}/{ancien}'
    if not os.path.exists(garde):
        contenu = telecharger(f'QUOT/{ancien}')
        with open(garde + '.tmp', 'wb') as f:
            f.write(contenu)
        os.replace(garde + '.tmp', garde)
        for vieux in os.listdir(travail):
            if vieux.startswith('Q_66_previous') and vieux != ancien:
                os.remove(f'{travail}/{vieux}')
    with open(garde, 'rb') as f:
        archives = f.read()
    recent = telecharger(f'QUOT/Q_66_latest-{a - 1}-{a}_RR-T-Vent.csv.gz')
    horaire = telecharger(f'HOR/H_66_latest-{a - 1}-{a}.csv.gz')

    info, jour, qual = {}, collections.defaultdict(dict), {}
    for octets in (archives, recent):
        for r in lignes(octets):
            p, d = r['NUM_POSTE'], r['AAAAMMJJ']
            d = f'{d[:4]}-{d[4:6]}-{d[6:]}'
            v = {c: valeur(r, c) for c in VAR}
            if all(x is None for x in v.values()):
                continue
            if r.get('DXI') and v['raf'] is not None:
                v['dir'] = round(float(r['DXI'])) % 360
            jour[p][d] = v
            for c in VAR:
                qual[p, d, c] = r.get('Q' + VAR[c][0])
            info[p] = [r['NOM_USUEL'].strip(), round(float(r['LAT']), 4), round(float(r['LON']), 4), round(float(r['ALTI'] or 0))]
    # Le dernier jour du fichier quotidien n'a souvent qu'une station ou deux.
    combien = collections.Counter(d for j in jour.values() for d in j)
    fin_quot = max(d for d, n in combien.items() if n >= 15)

    # Relevés horaires : vent de chaque heure, et journées que le fichier quotidien n'a pas encore.
    debut = AUJ - dt.timedelta(days=JOURS)
    heures = collections.defaultdict(dict)
    for r in lignes(horaire):
        d = r['AAAAMMJJHH']
        if d[:8] < (debut - dt.timedelta(days=2)).strftime('%Y%m%d'):
            continue
        t = dt.datetime(int(d[:4]), int(d[4:6]), int(d[6:8]), int(d[8:]), tzinfo=dt.timezone.utc)
        h = {}
        for c, col, mult in (('tx', 'TX', 1), ('tn', 'TN', 1), ('t', 'T', 1), ('rr', 'RR1', 1), ('raf', 'FXI', 3.6), ('dir', 'DXI', 1)):
            if r.get(col) and r.get('Q' + col) != '2':
                h[c] = round(float(r[col]) * mult, 1)
        if h:
            heures[r['NUM_POSTE']][t] = h
    fin_hor = max(max(h) for h in heures.values())
    # Une heure relevée à 14 h couvre 13 h à 14 h : elle appartient au jour de son début.
    du_jour = lambda t: (t - dt.timedelta(minutes=30)).astimezone(PARIS).date().isoformat()
    provisoires = set()
    au_dessus = collections.defaultdict(dict)
    for p, hs in heures.items():
        par_jour = collections.defaultdict(list)
        for t, h in hs.items():
            par_jour[du_jour(t)].append(h)
        for d, l in par_jour.items():
            raf = [h['raf'] for h in l if h.get('raf') is not None and h['raf'] < 320]
            if len(raf) >= 21:
                au_dessus[p][d] = [sum(v >= s for v in raf) for s in SEUILS]
            fini = dt.datetime.combine(dt.date.fromisoformat(d) + dt.timedelta(days=1), dt.time(), PARIS)
            if d <= fin_quot or fini > fin_hor or p not in info or len(jour[p].get(d, {})) > 3:
                continue
            v = {}
            for c, choix, cle in (('tx', max, 'tx'), ('tn', min, 'tn'), ('raf', max, 'raf')):
                # Les stations de haute montagne ne publient que la température de l'heure pile.
                x = [h.get(cle, h.get('t') if c != 'raf' else None) for h in l]
                x = [y for y in x if y is not None and VAR[c][2] <= y <= VAR[c][3]]
                if len(x) >= 22:
                    v[c] = choix(x)
            pluie = [h['rr'] for h in l if h.get('rr') is not None]
            if len(pluie) >= 22:
                v['rr'] = round(sum(pluie), 1)
            if v.get('raf') is not None:
                v['dir'] = next((round(h['dir']) % 360 for h in l if h.get('raf') == v['raf'] and h.get('dir') is not None), None)
            if v:
                jour[p][d] = v
                provisoires.add((p, d))
                for c in VAR:
                    qual[p, d, c] = None
    fin = max(max(j) for j in jour.values())
    dates = [(debut + dt.timedelta(days=i)).isoformat() for i in range((dt.date.fromisoformat(fin) - debut).days + 1)]
    limite = (AUJ - dt.timedelta(days=30)).isoformat()
    actives = [p for p in jour if sum(1 for d in jour[p] if d >= limite) >= 10]

    h0 = fin_hor - dt.timedelta(hours=HEURES - 1)
    stations = {}
    for p in sorted(actives):
        j = jour[p]
        s = {'nom': info[p][0], 'lat': info[p][1], 'lon': info[p][2], 'alt': info[p][3]}
        for c in (*VAR, 'dir'):
            s[c] = [j.get(d, {}).get(c) for d in dates]
        # 1 : contrôlée par Météo-France ; 0 : pas encore.
        s['ok'] = {c: ''.join('1' if qual.get((p, d, c)) in ('0', '1') else '0' for d in dates) for c in VAR}
        if any(v is not None for v in s['raf']):
            s['heures'] = [au_dessus[p].get(d) for d in dates]
            s['h'] = [[x.get('raf'), x.get('dir')] if (x := heures[p].get(h0 + dt.timedelta(hours=i))) and x.get('raf') is not None else None for i in range(HEURES)]
        rec = {}
        for nom, (c, sens) in RECORDS.items():
            tout = [(v[c], d) for d, v in j.items() if v.get(c) is not None and (p, d) not in provisoires]
            an = collections.Counter(d[:4] for _, d in tout)
            pleines = [x for x, n in an.items() if n >= 300]
            if len(pleines) < 10:
                continue
            meilleurs = lambda l: [[v, d] for v, d in sorted(l, key=lambda x: (sens * x[0], x[1]))[:TOP] if c != 'rr' or v > 0]
            # Premier relevé de la série, et nombre d'années presque complètes.
            rec[nom] = {'depuis': int(min(pleines)), 'annees': len(pleines), 'tous': meilleurs(tout), 'mois': [meilleurs([x for x in tout if int(x[1][5:7]) == m]) for m in range(1, 13)]}
        s['records'] = rec
        stations[p] = s
    if len(stations) < 15:
        raise SystemExit(f'{len(stations)} stations seulement')
    contenu = {'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'fin': fin, 'controle': fin_quot, 'debut': dates[0], 'seuils': SEUILS, 'heure0': h0.isoformat(), 'stations': stations}
    with open(sortie + '.tmp', 'w', encoding='utf8') as f:
        json.dump(contenu, f, ensure_ascii=False, separators=(',', ':'))
    os.chmod(sortie + '.tmp', 0o644)
    os.replace(sortie + '.tmp', sortie)
    print(contenu['maj'], len(stations), 'stations, contrôlé au', fin_quot, 'complet au', fin, 'heures au', fin_hor.isoformat())


if __name__ == '__main__':
    main()
