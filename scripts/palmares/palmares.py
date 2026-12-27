#!/usr/bin/env python3
"""Palmarès des températures par mois : les plus hautes maximales et les plus basses minimales mesurées en France, par département.

Relevés quotidiens de Météo-France (fichiers QUOT, depuis les débuts de chaque station), lus au vol sans être gardés. Une valeur marquée
douteuse (code 2) n'est pas reprise. Pour chaque département, mois, altitude au plus (ALTS) et année de départ (DEBUTS) : les N premières
valeurs (x, n) et le record de chacune des S premières stations (xs, ns), avec la médiane des autres stations du département ce jour-là, qui
sert ensuite à écarter les valeurs isolées. Sans ces tranches, un palmarès « sans la montagne » ou « depuis 2000 » serait vide ou incomplet.
Fichiers : MM.json (toutes les stations, toutes les années) et MM-altitude-année.json pour les autres réglages.

Usage : python3 palmares.py <dossier de sortie> [archives]
« archives » relit tout (une fois par an) ; sinon seuls les deux derniers ans sont relus et ajoutés aux archives gardées.
"""
import datetime as dt, json, os, re, statistics, subprocess, sys, time, urllib.request
from multiprocessing import Pool

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/'
N, S = 60, 30
# Au-dessus de 2 200 m, ce sont des sommets et non des lieux habités.
ALTS = (2200, 1500, 800, 300)
DEBUTS = (0, 1950, 1980, 2000, 2010)
# mois, sens, valeur, station, nom, latitude, longitude, altitude, jour : seulement les valeurs assez fortes pour concourir, puis tri.
AWK = r'''NR==1{for(i=1;i<=NF;i++)h[$i]=i;x=h["TX"];qx=h["QTX"];n=h["TN"];qn=h["QTN"];if(!x||!qx||!n||!qn)exit 3;next}
$x!="" && $qx!="2"{print "x;" $x ";" $1 ";" $2 ";" $3 ";" $4 ";" $5 ";" $6}
$n!="" && $qn!="2"{print "n;" $n ";" $1 ";" $2 ";" $3 ";" $4 ";" $5 ";" $6}'''


def ordre(t):
    return lambda e: (-e[0] if t == 'x' else e[0], e[1])


def sure(e, t, alt):
    """Écart accepté avec la médiane des autres stations, comme dans src/lib/carte-meteo/palmares.ts."""
    return e[3] is not None and e[4] >= 2 and abs(e[0] - e[3]) <= (6 if t == 'x' else 18 if alt > 800 else 10)


def couper(l, t, stations, alt, debut):
    """Les N premières valeurs et le record de chacune des S premières stations, pour une altitude au plus et une année de départ ; `l` est triée."""
    l = [e for e in l if stations[e[2]][3] <= alt and int(e[1][:4]) >= debut]
    records, vues = [], set()
    for e in l:
        if e[2] not in vues and sure(e, t, stations[e[2]][3]):
            vues.add(e[2])
            records.append(e)
    return l[:N], records[:S]


def liste(dep):
    with urllib.request.urlopen(f'{MF}?list-type=2&prefix=data/synchro_ftp/BASE/QUOT/Q_{dep:02d}_', timeout=60) as r:
        return [k for k in re.findall(r'<Key>([^<]+)', r.read().decode()) if k.endswith('_RR-T-Vent.csv.gz')]


def lire(travail):
    dep, tout = travail
    for essai in range(3):
        try:
            cles = [k for k in liste(dep) if tout == ('latest' not in k)]
            if not cles:
                raise RuntimeError('aucun fichier')
            stations, jours, debuts, fin = {}, {}, {}, ''
            for cle in cles:
                p = subprocess.Popen(['bash', '-c', 'set -o pipefail; curl -sf --retry 3 --speed-limit 1000 --speed-time 30 --max-time 600 "$1" | gunzip | LC_ALL=C awk -F";" "$2"', '_', MF + cle, AWK], stdout=subprocess.PIPE, text=True)
                for l in p.stdout:
                    t, v, poste, nom, lat, lon, alt, d = l.rstrip('\n').split(';')
                    v = float(v)
                    if not (-45 <= v <= 47):
                        continue
                    stations[poste] = (nom.strip(), float(lat), float(lon), int(float(alt or 0)))
                    jours.setdefault((t, d), []).append((v, poste))
                    if d > fin:
                        fin = d
                if p.wait():
                    raise RuntimeError(cle)
            sortie, par_mois, par_station = {}, {}, {}
            for (t, d), l in jours.items():
                l.sort(reverse=t == 'x')
                m = par_mois.setdefault((t, d[4:6]), [])
                gardes = set()
                for alt in ALTS:
                    gardes.update([(v, q) for v, q in l if stations[q][3] <= alt][:6])
                m.extend((v, d, q) for v, q in gardes)
                for v, q in l:
                    par_station.setdefault((t, d[4:6], q), []).append((v, d, q))

            def situer(e, t):
                # Les stations proches en altitude (300 m) comptent seules quand il y en a assez.
                v, d, poste = e
                a = stations[poste][3]
                autres = [(w, q) for w, q in jours[t, d] if q != poste]
                proches = [w for w, q in autres if abs(stations[q][3] - a) <= 300]
                ref = proches if len(proches) >= 2 else [w for w, _ in autres]
                return (v, d, poste, round(statistics.median(ref), 1) if ref else None, len(ref))

            choix = {}
            for (t, mois), l in par_mois.items():
                l.sort(key=ordre(t))
                for alt in ALTS:
                    for debut in DEBUTS:
                        n = 0
                        for e in l:
                            if stations[e[2]][3] <= alt and int(e[1][:4]) >= debut:
                                choix.setdefault((t, mois), {})[e[1], e[2]] = e
                                n += 1
                                if n == N:
                                    break
            for (t, mois, poste), l in par_station.items():
                l.sort(key=ordre(t))
                for debut in DEBUTS:
                    essais = 0
                    for e in l:
                        if int(e[1][:4]) < debut:
                            continue
                        choix.setdefault((t, mois), {})[e[1], e[2]] = e
                        essais += 1
                        if essais == 8 or sure(situer(e, t), t, stations[poste][3]):
                            break
            for (t, mois), m in choix.items():
                sortie.setdefault(t, {})[mois] = sorted((situer(e, t) for e in m.values()), key=ordre(t))
            gardees = {e[2] for s in sortie.values() for l in s.values() for e in l}
            return dep, sortie, {p: stations[p] for p in gardees}, fin
        except Exception as e:
            err = e
            time.sleep(5 * (essai + 1))
    print(f'département {dep:02d} illisible : {err}', file=sys.stderr)
    return dep, None, None, ''


def main():
    os.nice(15)
    t0 = time.time()
    dossier, tout = sys.argv[1], sys.argv[2:] == ['archives']
    os.makedirs(dossier, exist_ok=True)
    garde = os.path.join(dossier, 'archives.json')
    archives = {} if tout else json.load(open(garde, encoding='utf8'))
    vus, stations, fin, manque = {}, {} if tout else dict(archives['stations']), '', []
    with Pool(3, maxtasksperchild=4) as p:
        for dep, s, st, f in p.imap_unordered(lire, [(d, tout) for d in range(1, 96)]):
            if s is None:
                manque.append(dep)
                continue
            vus[f'{dep:02d}'] = s
            stations.update(st)
            fin = max(fin, f)
            if tout:
                print(dep, f, f'{time.time() - t0:.0f} s', flush=True)
    if len(manque) > (0 if tout else 5):
        raise SystemExit(f'départements illisibles : {manque}')

    def ecrire(nom, contenu):
        tmp = os.path.join(dossier, nom + '.tmp')
        with open(tmp, 'w', encoding='utf8') as g:
            json.dump(contenu, g, separators=(',', ':'), ensure_ascii=False)
        os.chmod(tmp, 0o644)
        os.replace(tmp, os.path.join(dossier, nom))

    if tout:
        ecrire('archives.json', {'fin': fin, 'stations': stations, 'deps': vus})
        print('archives :', len(stations), 'stations', f'{time.time() - t0:.0f} s')
        return
    for mois in [f'{m:02d}' for m in range(1, 13)]:
        tous = {}
        for t in 'xn':
            for dep in archives['deps']:
                l = [tuple(e) for e in archives['deps'][dep].get(t, {}).get(mois, [])] + [tuple(e) for e in vus.get(dep, {}).get(t, {}).get(mois, [])]
                tous[t, dep] = sorted({(e[1], e[2]): e for e in l}.values(), key=ordre(t))
        for alt in ALTS:
            for debut in DEBUTS:
                r = {'x': {}, 'n': {}, 'xs': {}, 'ns': {}}
                for (t, dep), l in tous.items():
                    r[t][dep], r[t + 's'][dep] = couper(l, t, stations, alt, debut)
                utiles = {e[2] for q in r.values() for l in q.values() for e in l}
                nom = f'{mois}.json' if alt == ALTS[0] and not debut else f'{mois}-{alt}-{debut}.json'
                ecrire(nom, {'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'fin': f'{fin[:4]}-{fin[4:6]}-{fin[6:]}', 'stations': {p: stations[p] for p in sorted(utiles)}, **r})
    print(len(stations), 'stations jusqu’au', fin, f'{len(manque)} département(s) manquant(s), en {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
