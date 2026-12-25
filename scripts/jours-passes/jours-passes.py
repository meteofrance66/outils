#!/usr/bin/env python3
"""
Relevés quotidiens de toutes les stations de France métropolitaine, rangés par mois au lieu de par station, pour la carte d'un jour passé.
Lit le dépôt climato (stations.json.gz, stations/<poste>/<année>.json.gz) et écrit dans SORTIE :
  <AAAA>-<MM>.json.gz : { stations: [poste…], tx|tn|rr|sol: [[une valeur en dixièmes ou null par jour] par station, ou null] }
  stations.json.gz    : { poste: [nom, département, lat, lon, altitude] }
  index.json          : { maj, fin, annees: { "1985": { tx|tn|rr|sol : nombre moyen de stations par jour } } }
Usage : jours-passes.py CLIMATO SORTIE [année de début] (sans année : l'année en cours et la précédente).
"""
import calendar, datetime as dt, gzip, json, os, sys
from multiprocessing import Pool

CLIMATO, SORTIE = sys.argv[1:3]
AUJ = dt.datetime.now(dt.timezone.utc).date()
DEBUT = int(sys.argv[3]) if len(sys.argv) > 3 else AUJ.year - 1
CHAMPS = {"tx": "tx", "tn": "tn", "rr": "rr", "sol": "insol_h"}
BORNES = {"tx": (-41, 47), "tn": (-42, 35), "rr": (0, 1000), "sol": (0, 17)}


def lire(chemin):
    with gzip.open(chemin, "rt", encoding="utf-8") as f:
        return json.load(f)


def ecrire(chemin, contenu, gz=True):
    """Écrit à côté puis remplace : un lecteur ne voit jamais un fichier incomplet."""
    texte = json.dumps(contenu, separators=(",", ":"), ensure_ascii=False).encode()
    with open(chemin + ".tmp", "wb") as f:
        f.write(gzip.compress(texte, 9, mtime=0) if gz else texte)
    os.replace(chemin + ".tmp", chemin)


def annee(travail):
    a, postes = travail
    mois = [{"stations": [], **{c: [] for c in CHAMPS}} for _ in range(12)]
    nombre = dict.fromkeys(CHAMPS, 0)
    maxi_par_jour, illisibles = {}, 0
    for p in postes:
        try:
            jours = lire(f"{CLIMATO}/stations/{p}/{a}.json.gz")["days"]
        except FileNotFoundError:
            continue
        except Exception:
            illisibles += 1
            continue
        lignes = [None] * 12
        for j in jours:
            m, q = int(j["date"][5:7]) - 1, int(j["date"][8:10]) - 1
            for c, source in CHAMPS.items():
                v = j.get(source)
                if v is None or not BORNES[c][0] <= v <= BORNES[c][1]:
                    continue
                if lignes[m] is None:
                    lignes[m] = {k: [None] * calendar.monthrange(a, m + 1)[1] for k in CHAMPS}
                lignes[m][c][q] = round(v * 10)
                nombre[c] += 1
                if c == "tx":
                    maxi_par_jour[j["date"]] = maxi_par_jour.get(j["date"], 0) + 1
        for m, l in enumerate(lignes):
            if l:
                mois[m]["stations"].append(p)
                for c in CHAMPS:
                    mois[m][c].append(l[c] if any(v is not None for v in l[c]) else None)
    for m, contenu in enumerate(mois):
        if contenu["stations"]:
            ecrire(f"{SORTIE}/{a}-{m + 1:02d}.json.gz", contenu)
    ecoules = (min(AUJ, dt.date(a, 12, 31)) - dt.date(a, 1, 1)).days + 1
    return a, {c: round(n / ecoules) for c, n in nombre.items()}, maxi_par_jour, illisibles


if __name__ == "__main__":
    os.makedirs(SORTIE, exist_ok=True)
    catalogue = [s for s in lire(f"{CLIMATO}/stations.json.gz")["stations"] if s["num_poste"][:2] < "96" and s.get("lat") is not None and s.get("lon") is not None]
    if len(catalogue) < 5000:
        sys.exit(f"catalogue incomplet : {len(catalogue)} stations")
    travaux = {}
    for s in catalogue:
        for a in s["years"]:
            if a >= DEBUT:
                travaux.setdefault(a, []).append(s["num_poste"])
    try:
        with open(f"{SORTIE}/index.json", encoding="utf-8") as f:
            index = json.load(f)
    except FileNotFoundError:
        index = {"annees": {}, "fin": ""}
    par_jour = {}
    with Pool(4) as pool:
        for a, nombre, maxi_par_jour, illisibles in pool.imap_unordered(annee, sorted(travaux.items(), reverse=True)):
            index["annees"][str(a)] = nombre
            par_jour.update(maxi_par_jour)
            if illisibles:
                print(a, illisibles, "fichiers illisibles", flush=True)
    # Dernier jour proposé : le dernier que la plupart des stations ont transmis (le tout dernier n'en a souvent qu'une centaine).
    assez = 0.6 * max(par_jour.values(), default=0)
    index["fin"] = max((d for d, n in par_jour.items() if n >= assez), default=index["fin"])
    index["annees"] = dict(sorted(index["annees"].items()))
    index["maj"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    ecrire(f"{SORTIE}/stations.json.gz", {s["num_poste"]: [s.get("nom"), s["num_poste"][:2], round(s["lat"], 4), round(s["lon"], 4), s.get("alti", s.get("alt"))] for s in catalogue})
    ecrire(f"{SORTIE}/index.json", index, gz=False)
    # Ligne lue par la surveillance de Mona : ne rien y ajouter.
    print(index["maj"], "jours-passes ok", flush=True)
