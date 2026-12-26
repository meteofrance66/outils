"""Extrêmes de l'année de chaque station de Météo-France (affiche « Le bilan de l'année » de Studio Presse).

Source : fichiers quotidiens de Météo-France (deux dernières années), relus en entier chaque matin. En janvier et février, l'année racontée est la
précédente ; ensuite, l'année en cours depuis le 1er janvier.
Protection contre les faux records : valeur douteuse pour Météo-France (qualité 2) écartée, et une station voisine doit confirmer.
  - maxi : deux stations à moins de 75 km, ramenées à la même altitude, à moins de 3°C en dessous le même jour ;
  - mini : une station à moins de 75 km, au plus 8°C au-dessus le même jour ;
  - pluie en un jour : une station à moins de 50 km avec 40 % de la pluie, à un jour près ;
  - rafale : une station à moins de 100 km avec les trois quarts de la force, à un jour près.
Usage : python3 bilan_annee.py <fichier de sortie, .json>
"""
import collections, datetime, json, math, os, subprocess, sys, time, urllib.error, urllib.request
from multiprocessing import Pool

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT'
JOUR = datetime.date.today()
AN = JOUR.year - (JOUR.month <= 2)
AWK = r'''NR==1{for(i=1;i<=NF;i++)h[$i]=i;next} substr($6,1,4)==a{print $1";"$2";"$3";"$4";"$5";"$6";"$h["RR"]";"$h["QRR"]";"$h["TN"]";"$h["QTN"]";"$h["TX"]";"$h["QTX"]";"$h["FXI"]";"$h["QFXI"]}'''
RR, TN, TX, FX = range(4)


def nom(dep):
    for a in (JOUR.year, JOUR.year - 1):
        n = f'Q_{dep}_latest-{a - 1}-{a}_RR-T-Vent.csv.gz'
        try:
            urllib.request.urlopen(urllib.request.Request(f'{MF}/{n}', method='HEAD'), timeout=30).close()
            return n
        except urllib.error.HTTPError:
            pass
    raise RuntimeError(f'fichier introuvable : {dep}')


def lire(dep):
    n = nom(dep)
    for essai in range(3):
        r = subprocess.run(['bash', '-c', 'set -o pipefail; curl -sf --retry 3 --max-time 300 "$1" | gunzip | awk -F";" -v a="$2" "$3"', '_', f'{MF}/{n}', str(AN), AWK], capture_output=True, text=True, errors='replace')
        if r.returncode == 0:
            stations = {}
            for l in r.stdout.split('\n'):
                c = l.split(';')
                if len(c) < 14:
                    continue
                s = stations.setdefault(c[0], ((c[1], dep, float(c[2]), float(c[3]), float(c[4] or 0)), [{}, {}, {}, {}]))
                o = datetime.date(int(c[5][:4]), int(c[5][4:6]), int(c[5][6:])).toordinal()
                for k in range(4):
                    if c[6 + 2 * k] and c[7 + 2 * k] != '2':
                        s[1][k][o] = float(c[6 + 2 * k])
            return stations
        time.sleep(5 * (essai + 1))
    raise RuntimeError(f'lecture impossible : {n}')


def confirme(k, o, v, alt, voisines, M, S):
    if k == TX:
        return sum(1 for q, d in voisines if d < 75 and o in M[q][TX] and M[q][TX][o] + 0.0065 * (S[q][4] - alt) >= v - 3) >= 2
    if k == TN:
        return any(d < 75 and M[q][TN].get(o, 99) <= v + 8 for q, d in voisines)
    loin, part = (50, 0.4) if k == RR else (100, 0.75)
    return any(d < loin and M[q][k].get(o + j, 0) >= part * v for q, d in voisines for j in (-1, 0, 1))


def main():
    os.nice(15)
    debut = time.time()
    S, M = {}, {}
    with Pool(4) as p:
        for t in p.imap(lire, [f'{i:02d}' for i in range(1, 96)]):
            for q, (s, m) in t.items():
                S[q], M[q] = s, m
    # Dernier jour publié par au moins la moitié des stations.
    jours = collections.Counter(max(m[TX]) for m in M.values() if m[TX])
    reste, fin = sum(jours.values()) / 2, max(jours)
    while (reste := reste - jours.pop(fin)) > 0:
        fin = max(jours)
    total = fin - datetime.date(AN, 1, 1).toordinal() + 1
    casiers = collections.defaultdict(list)
    for q, s in S.items():
        casiers[int(s[2] // 1), int(s[3] // 1.5)].append(q)
    sortie, ecartes = [], []
    for q, (n, dep, lat, lon, alt) in S.items():
        a, b = int(lat // 1), int(lon // 1.5)
        voisines = [(r, d) for i in (-1, 0, 1) for j in (-1, 0, 1) for r in casiers.get((a + i, b + j), []) if r != q and (d := math.hypot((S[r][2] - lat) * 111.2, (S[r][3] - lon) * 111.2 * math.cos(math.radians(lat)))) < 100]
        extremes = []
        for k in (TX, TN, RR, FX):
            trouve = None
            for o, v in sorted(M[q][k].items(), key=lambda x: (x[1] if k == TN else -x[1], x[0])):
                if o > fin or (k == RR and v <= 0):
                    continue
                if confirme(k, o, v, alt, voisines, M, S):
                    trouve = [round(v * 3.6) if k == FX else v, datetime.date.fromordinal(o).isoformat()]
                    break
                ecartes.append((k, v, n, dep, datetime.date.fromordinal(o).isoformat()))
            extremes.append(trouve)
        if not any(extremes):
            continue
        # Année suivie à 95 % au moins : les totaux et les jours comptés ont un sens.
        plein = lambda k: sum(1 for o in M[q][k] if o <= fin) >= 0.95 * total
        t = plein(TX) and plein(TN)
        sortie.append([q, n, dep, round(lat, 3), round(lon, 3), round(alt), *extremes, round(sum(M[q][RR].values())) if plein(RR) else None, sum(1 for v in M[q][TN].values() if v <= 0) if t else None, sum(1 for v in M[q][TX].values() if v >= 30) if t else None])
    if len(sortie) < 1000 or sum(1 for s in sortie if s[6]) < 800:
        raise SystemExit(f'{len(sortie)} stations seulement')
    tmp = sys.argv[1] + '.tmp'
    with open(tmp, 'w', encoding='utf8') as g:
        json.dump({'annee': AN, 'fin': datetime.date.fromordinal(fin).isoformat(), 'maj': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'stations': sorted(sortie)}, g, ensure_ascii=False, separators=(',', ':'))
    os.chmod(tmp, 0o644)
    os.replace(tmp, sys.argv[1])
    for k, nk in ((TX, 'maxi'), (TN, 'mini'), (RR, 'pluie'), (FX, 'rafale')):
        print(nk, 'écartés :', sorted((x[1:] for x in ecartes if x[0] == k), key=lambda x: x[0] if k == TN else -x[0])[:6])
    print(len(sortie), 'stations au', datetime.date.fromordinal(fin).isoformat(), f'en {time.time() - debut:.0f} s')


if __name__ == '__main__':
    main()
