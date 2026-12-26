#!/usr/bin/env python3
"""Rafales officielles de Météo-France, heure par heure sur cinq jours, pour toutes les stations de métropole (cartes et classements d'outils).

Le flux en direct donne une rafale moyennée, environ un dixième plus faible que la rafale maximale (FXI) des fichiers horaires publiés chaque
matin. Ces fichiers contiennent deux ans de relevés (1 Go en tout) : ils sont lus au vol, sans être gardés.
Une valeur que Météo-France marque douteuse (code 2) n'est pas reprise.

Usage : python3 rafales.py <fichier de sortie, .json>
"""
import datetime as dt, json, os, subprocess, sys, time, urllib.error, urllib.request
from multiprocessing.pool import ThreadPool

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/HOR'
HEURES = 120
AN = dt.datetime.now(dt.timezone.utc).year
AWK = r'''NR==1{for(i=1;i<=NF;i++)h[$i]=i;f=h["FXI"];q=h["QFXI"];if(!f||!q)exit 3;next} $6>=d && $f!="" && $q!="2"{print $1";"$6";"$f}'''


def existe(nom):
    try:
        urllib.request.urlopen(urllib.request.Request(f'{MF}/{nom}', method='HEAD'), timeout=30).close()
        return True
    except urllib.error.HTTPError:
        return False


def lire(travail):
    dep, an, debut = travail
    for essai in range(3):
        r = subprocess.run(['bash', '-c', 'set -o pipefail; curl -sf --retry 3 --max-time 300 "$1" | gunzip | LC_ALL=C awk -F";" -v d="$2" "$3"', '_', f'{MF}/H_{dep:02d}_latest-{an - 1}-{an}.csv.gz', debut, AWK], capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout
        time.sleep(5 * (essai + 1))
    print(f'département {dep:02d} illisible', file=sys.stderr)
    return None


def main():
    os.nice(15)
    t0 = time.time()
    # En janvier, Météo-France décale les années dans le nom des fichiers.
    an = next((a for a in (AN, AN - 1) if existe(f'H_66_latest-{a - 1}-{a}.csv.gz')), None)
    if an is None:
        raise SystemExit('fichiers horaires introuvables')
    maintenant = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    debut = maintenant - dt.timedelta(hours=HEURES - 1)
    stations, manque = {}, 0
    with ThreadPool(4) as p:
        for texte in p.imap_unordered(lire, [(d, an, debut.strftime('%Y%m%d%H')) for d in range(1, 96)]):
            if texte is None:
                manque += 1
                continue
            for l in texte.splitlines():
                poste, d, v = l.split(';')
                v = round(float(v) * 3.6, 1)
                i = int((dt.datetime(int(d[:4]), int(d[4:6]), int(d[6:8]), int(d[8:]), tzinfo=dt.timezone.utc) - debut).total_seconds() // 3600)
                if 0 <= v <= 320 and 0 <= i < HEURES:
                    stations.setdefault(poste, [None] * HEURES)[i] = v
    if manque > 5 or len(stations) < 700:
        raise SystemExit(f'{len(stations)} stations, {manque} départements illisibles')
    dernier = max(i for s in stations.values() for i, v in enumerate(s) if v is not None)
    fin = debut + dt.timedelta(hours=dernier)
    contenu = {'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'fin': fin.isoformat(), 'debut': debut.isoformat(), 'stations': {p: s[:dernier + 1] for p, s in sorted(stations.items())}}
    tmp = sys.argv[1] + '.tmp'
    with open(tmp, 'w', encoding='utf8') as f:
        json.dump(contenu, f, separators=(',', ':'))
    os.chmod(tmp, 0o644)
    os.replace(tmp, sys.argv[1])
    print(len(stations), 'stations jusqu’à', fin.isoformat(), f'{manque} département(s) manquant(s), en {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
