"""Plus fortes rafales de chaque station de Météo-France depuis 1950 (affiche « Les tempêtes depuis 1950 » de Studio Presse).

Sources : fichiers quotidiens de Météo-France (rafale maximale du jour). Les archives (1 Go, un quart d'heure) sont lues une fois et résumées dans le
dossier de travail ; ensuite, chaque matin, seulement les deux dernières années. En janvier, Météo-France renomme ses archives : elles sont relues.
Protection : une rafale ne compte que si une autre station à moins de 100 km en a mesuré les trois quarts, le même jour, la veille ou le lendemain.
Usage : python3 tempetes.py <dossier de travail> <fichier de sortie, .json>
"""
import collections, datetime, gzip, json, math, os, subprocess, sys, time, urllib.request
from multiprocessing import Pool

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT'
AN = datetime.date.today().year
JOURS_AN, ANNEES_MIN = 300, 20
# R : jours avec 79 km/h ou plus (m/s) ; A : jours mesurés par année ; S : la station.
AWK = r'''NR==1{for(i=1;i<=NF;i++)h[$i]=i;f=h["FXI"];q=h["QFXI"];x=h["DXI"];next} $f!=""{a=$1";"substr($6,1,4);n[a]++;s[$1]=$1";"$2";"d";"$3";"$4";"$5;if($f>=22)print "R;"$1";"$6";"$f";"$q";"$x} END{for(k in n)print "A;"k";"n[k];for(k in s)print "S;"s[k]}'''


def existe(nom):
    try:
        urllib.request.urlopen(urllib.request.Request(f'{MF}/{nom}', method='HEAD'), timeout=30).close()
        return True
    except urllib.error.HTTPError:
        return False


def noms(dep):
    for a in (AN, AN - 1):
        n = f'Q_{dep}_previous-1950-{a - 2}_RR-T-Vent.csv.gz', f'Q_{dep}_latest-{a - 1}-{a}_RR-T-Vent.csv.gz'
        if existe(n[1]) and existe(n[0]):
            return n
    raise RuntimeError(f'fichiers introuvables : {dep}')


def resume(nom, dep):
    for essai in range(3):
        r = subprocess.run(['bash', '-c', 'set -o pipefail; curl -sf --retry 3 --max-time 600 "$1" | gunzip | awk -F";" -v d="$2" "$3"', '_', f'{MF}/{nom}', dep, AWK], capture_output=True, text=True, errors='replace')
        # Vide : aucune station de vent (Hauts-de-Seine).
        if r.returncode == 0:
            return r.stdout
        time.sleep(5 * (essai + 1))
    raise RuntimeError(f'lecture impossible : {nom}')


def lire(dep):
    ancien, recent = noms(dep)
    garde = f'{sys.argv[1]}/{ancien[:-7]}.txt.gz'
    if not os.path.exists(garde):
        t = resume(ancien, dep)
        with gzip.open(garde + '.tmp', 'wt', encoding='utf8') as f:
            f.write(t)
        os.replace(garde + '.tmp', garde)
        for vieux in os.listdir(sys.argv[1]):
            if vieux.startswith(f'Q_{dep}_') and vieux != os.path.basename(garde):
                os.remove(f'{sys.argv[1]}/{vieux}')
    with gzip.open(garde, 'rt', encoding='utf8') as f:
        return f.read() + resume(recent, dep)


def main():
    os.nice(15)
    debut = time.time()
    os.makedirs(sys.argv[1], exist_ok=True)
    S, A, R = {}, collections.defaultdict(dict), collections.defaultdict(dict)
    with Pool(4) as p:
        for t in p.imap(lire, [f'{i:02d}' for i in range(1, 96)]):
            for l in t.split('\n'):
                c = l.split(';')
                if c[0] == 'S':
                    S[c[1]] = c[2], c[3], float(c[4]), float(c[5]), float(c[6] or 0)
                elif c[0] == 'A':
                    A[c[1]][int(c[2])] = int(c[3])
                # Qualité 2 : valeur douteuse.
                elif c[0] == 'R' and c[4] != '2':
                    R[c[1]][datetime.date(int(c[2][:4]), int(c[2][4:6]), int(c[2][6:])).toordinal()] = float(c[3])
    fin = max(max(j) for j in R.values() if j)
    sortie = []
    for p, (nom, dep, lat, lon, alt) in S.items():
        annees = sorted(a for a, n in A[p].items() if n >= JOURS_AN)
        if len(annees) < ANNEES_MIN or A[p].get(AN, 0) + A[p].get(AN - 1, 0) < JOURS_AN:
            continue
        proches = [R[q] for q, s in S.items() if q != p and abs(s[2] - lat) < 0.91 and math.hypot((s[2] - lat) * 111, (s[3] - lon) * 77) < 100]
        top = []
        for o, v in sorted(R[p].items(), key=lambda x: (-x[1], -x[0])):
            # Trois tempêtes différentes : à plus de deux jours l'une de l'autre.
            if any(abs(o - t) <= 2 for t, _ in top) or not any(r.get(o + k, 0) >= 0.75 * v for r in proches for k in (-1, 0, 1)):
                continue
            top.append((o, v))
            if len(top) == 3:
                break
        if top:
            sortie.append([p, nom, dep, round(lat, 3), round(lon, 3), round(alt), annees[0], [[datetime.date.fromordinal(o).isoformat(), round(v * 3.6)] for o, v in top]])
    if len(sortie) < 400:
        raise SystemExit(f'{len(sortie)} stations seulement')
    tmp = sys.argv[2] + '.tmp'
    with open(tmp, 'w', encoding='utf8') as g:
        json.dump({'fin': datetime.date.fromordinal(fin).isoformat(), 'maj': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'stations': sorted(sortie)}, g, ensure_ascii=False, separators=(',', ':'))
    os.chmod(tmp, 0o644)
    os.replace(tmp, sys.argv[2])
    print(len(sortie), 'stations au', datetime.date.fromordinal(fin).isoformat(), f'en {time.time() - debut:.0f} s')


if __name__ == '__main__':
    main()
