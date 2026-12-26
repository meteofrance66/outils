#!/usr/bin/env python3
"""Palmarès des températures par mois : les plus hautes maximales et les plus basses minimales mesurées en France, par département.

Relevés quotidiens de Météo-France (fichiers QUOT, depuis les débuts de chaque station), lus au vol sans être gardés. Une valeur marquée
douteuse (code 2) n'est pas reprise. Pour chaque département et chaque mois, les 60 premières valeurs, une par station et par jour, avec
la médiane des autres stations du département ce jour-là, qui sert ensuite à écarter les valeurs isolées.

Usage : python3 palmares.py <dossier de sortie> [archives]
« archives » relit tout (une fois par an) ; sinon seuls les deux derniers ans sont relus et ajoutés aux archives gardées.
"""
import datetime as dt, json, os, re, statistics, subprocess, sys, time, urllib.request
from multiprocessing import Pool

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/'
N = 60
# mois, sens, valeur, station, nom, latitude, longitude, altitude, jour : seulement les valeurs assez fortes pour concourir, puis tri.
AWK = r'''NR==1{for(i=1;i<=NF;i++)h[$i]=i;x=h["TX"];qx=h["QTX"];n=h["TN"];qn=h["QTN"];if(!x||!qx||!n||!qn)exit 3;next}
$x!="" && $qx!="2"{print "x;" $x ";" $1 ";" $2 ";" $3 ";" $4 ";" $5 ";" $6}
$n!="" && $qn!="2"{print "n;" $n ";" $1 ";" $2 ";" $3 ";" $4 ";" $5 ";" $6}'''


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
            sortie = {}
            par_mois = {}
            for (t, d), l in jours.items():
                l.sort(reverse=t == 'x')
                m = par_mois.setdefault((t, d[4:6]), [])
                vals = [v for v, _ in l]
                for i, (v, poste) in enumerate(l[:6]):
                    autres = vals[:i] + vals[i + 1:]
                    # Les stations proches en altitude (300 m) comptent seules quand il y en a assez.
                    a = stations[poste][3]
                    proches = [w for w, q in l if q != poste and abs(stations[q][3] - a) <= 300]
                    ref = proches if len(proches) >= 2 else autres
                    m.append((v, d, poste, round(statistics.median(ref), 1) if ref else None, len(ref)))
            for (t, mois), l in par_mois.items():
                l.sort(key=lambda e: (-e[0] if t == 'x' else e[0], e[1]))
                sortie.setdefault(t, {})[mois] = l[:N]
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
        r = {}
        for t in 'xn':
            r[t] = {}
            for dep in archives['deps']:
                l = [tuple(e) for e in archives['deps'][dep].get(t, {}).get(mois, [])] + [tuple(e) for e in vus.get(dep, {}).get(t, {}).get(mois, [])]
                l = list({(e[1], e[2]): e for e in l}.values())
                l.sort(key=lambda e: (-e[0] if t == 'x' else e[0], e[1]))
                r[t][dep] = l[:N]
        utiles = {e[2] for t in r.values() for l in t.values() for e in l}
        ecrire(f'{mois}.json', {'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'fin': f'{fin[:4]}-{fin[4:6]}-{fin[6:]}', 'stations': {p: stations[p] for p in sorted(utiles)}, 'x': r['x'], 'n': r['n']})
    print(len(stations), 'stations jusqu’au', fin, f'{len(manque)} département(s) manquant(s), en {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
