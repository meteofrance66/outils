#!/usr/bin/env python3
"""Hauteur des vagues prévue de Cerbère au Grau-du-Roi, sur trois jours.

Modèle de vagues côtier WW3-MARP de Météo-France (vent ARPEGE), calcul de 0 h UTC : maillage de quelques centaines de mètres à la côte.
Vérifié avec les bouées CANDHIS (Cerema) de Leucate, Sète et l'Espiguette, du 20 au 27 décembre 2026 : 9 à 15 cm d'écart moyen le jour même et
un jour avant, 13 à 17 cm deux jours avant ; mesures jusqu'à 1,5 m seulement.
Usage : vagues_prevues.py sortie.json (ne fait rien si le calcul du jour y est déjà)
"""
import base64
import json
import math
import os
import sys
import tempfile
import urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import netCDF4
import numpy as np

HOTE = "https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net"
UA = {"User-Agent": "meteo-carte"}
PARIS = ZoneInfo("Europe/Paris")
JOURS = 3
# Nom, département, latitude, longitude du bord de mer.
LIEUX = [
    ("Cerbère", "66", 42.443, 3.17), ("Banyuls-sur-Mer", "66", 42.482, 3.133), ("Port-Vendres", "66", 42.522, 3.115), ("Collioure", "66", 42.528, 3.088),
    ("Argelès-sur-Mer", "66", 42.553, 3.049), ("Saint-Cyprien", "66", 42.62, 3.04), ("Canet-en-Roussillon", "66", 42.7, 3.038), ("Sainte-Marie-la-Mer", "66", 42.73, 3.039),
    ("Le Barcarès", "66", 42.79, 3.04), ("Leucate", "11", 42.91, 3.055), ("Port-la-Nouvelle", "11", 43.015, 3.067), ("Gruissan", "11", 43.095, 3.115),
    ("Narbonne-Plage", "11", 43.16, 3.17), ("Valras-Plage", "34", 43.243, 3.293), ("Le Cap d’Agde", "34", 43.272, 3.515), ("Marseillan-Plage", "34", 43.315, 3.555),
    ("Sète", "34", 43.39, 3.69), ("Frontignan", "34", 43.427, 3.785), ("Palavas-les-Flots", "34", 43.525, 3.93), ("La Grande-Motte", "34", 43.555, 4.08),
    ("Le Grau-du-Roi", "30", 43.533, 4.13),
]
# Carte des couleurs : sud, nord, ouest, est ; lignes à écart régulier dans la projection de la carte (Mercator).
SUD, NORD, OUEST, EST, LARGEUR = 41.9, 43.7, 2.95, 5.75, 280


def chemin(run):
    r = run.strftime("%Y-%m-%dT%H:00:00Z")
    return f"{HOTE}/pnt/{r}/vague-surcote/WW3-MARP/001/SP1/vague-surcote-WW3-MARP__001__SP1__000H999H__{r}.nc"


def mercator(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def points_au_large(la, lo, tri, sec):
    """Pour chaque lieu, le point du maillage le plus proche parmi ceux qui sont à 1 ou 2 km de la côte et toujours en eau."""
    a = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [0, 2]]]), 1)
    cotes, n = np.unique(a, axis=0, return_counts=True)
    bord = np.unique(cotes[n == 1])
    sortie = []
    for nom, _, x, y in LIEUX:
        k = 111.2 * math.cos(math.radians(x))
        d = np.hypot((la - x) * 111.2, (lo - y) * k)
        proches = np.where((d < 5) & ~sec)[0]
        b = bord[np.hypot((la[bord] - x) * 111.2, (lo[bord] - y) * k) < 9]
        cote = np.array([np.hypot((la[i] - la[b]) * 111.2, (lo[i] - lo[b]) * k).min() for i in proches])
        bons = proches[(cote >= 1) & (cote <= 2)]
        if not len(bons):
            raise ValueError(f"pas de point en mer devant {nom}")
        sortie.append(int(bons[d[bons].argmin()]))
    return sortie


def grille(la, lo, tri, sec, champs):
    """Valeurs interpolées dans chaque triangle : un octet par point, 0 = sans valeur, sinon hauteur × 20 + 1."""
    n, s = mercator(NORD), mercator(SUD)
    pas = (EST - OUEST) / LARGEUR
    hauteur = round((n - s) / math.radians(pas))
    x = (lo - OUEST) / pas - 0.5
    y = (n - np.log(np.tan(np.pi / 4 + np.radians(la) / 2))) / (n - s) * hauteur - 0.5
    sorties = np.full((len(champs), hauteur, LARGEUR), np.nan)
    tx, ty = x[tri], y[tri]
    garder = ~sec[tri].any(1) & (tx.max(1) > 0) & (tx.min(1) < LARGEUR) & (ty.max(1) > 0) & (ty.min(1) < hauteur)
    for t, px, py in zip(tri[garder], tx[garder], ty[garder]):
        det = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
        if abs(det) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(max(0, math.ceil(px.min())), min(LARGEUR - 1, math.floor(px.max())) + 1), np.arange(max(0, math.ceil(py.min())), min(hauteur - 1, math.floor(py.max())) + 1))
        if not X.size:
            continue
        a = ((py[1] - py[2]) * (X - px[2]) + (px[2] - px[1]) * (Y - py[2])) / det
        b = ((py[2] - py[0]) * (X - px[2]) + (px[0] - px[2]) * (Y - py[2])) / det
        c = 1 - a - b
        dans = (a >= -1e-6) & (b >= -1e-6) & (c >= -1e-6)
        for k, f in enumerate(champs):
            sorties[k, Y[dans], X[dans]] = (a * f[t[0]] + b * f[t[1]] + c * f[t[2]])[dans]
    # La mer déborde un peu sous la terre, dessinée par-dessus ; pas en Espagne, où la carte n'a pas de côte précise.
    france = np.arange(hauteur)[:, None] < (n - mercator(42.43)) / (n - s) * hauteur
    for g in sorties:
        for _ in range(3):
            p = np.pad(g, 1, constant_values=np.nan)
            v = np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
            nb = (~np.isnan(v)).sum(0)
            trou = np.isnan(g) & (nb > 0) & france
            g[trou] = np.nansum(v, 0)[trou] / nb[trou]
    octets = np.where(np.isnan(sorties), 0, np.clip(np.round(np.nan_to_num(sorties) * 20) + 1, 1, 255)).astype(np.uint8)
    return {"largeur": LARGEUR, "hauteur": hauteur, "ouest": OUEST, "est": EST, "nord": NORD, "sud": SUD, "octets": [base64.b64encode(o.tobytes()).decode() for o in octets]}


def calculer(fichier, run):
    d = netCDF4.Dataset(fichier)
    lire = lambda nom, l=slice(None): np.ma.filled(d[nom][l], np.nan)
    la, lo = lire("latitude"), lire("longitude")
    tri = np.asarray(d["tri"][:], dtype=int)
    tri = tri - tri.min()
    if len(la) < 50000 or tri.max() != len(la) - 1 or not d["dir"].long_name.startswith("wave mean direction"):
        raise ValueError("maillage inattendu")
    heures = [(datetime(1990, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=round(t * 86400 / 60) * 60)).astimezone(PARIS) for t in np.asarray(d["time"][:], dtype=float)]
    jours = [(run + timedelta(days=k)).strftime("%Y-%m-%d") for k in range(JOURS)]
    hs, tp, di = lire("hs"), lire("ptp"), lire("dir")
    sec = np.isnan(hs).any(0)
    points = points_au_large(la, lo, tri, sec)
    champs, par_lieu = [], [[] for _ in LIEUX]
    for j in jours:
        ks = [k for k, h in enumerate(heures) if h.strftime("%Y-%m-%d") == j]
        hh = [heures[k].hour for k in ks]
        if len(ks) < 8 or hh[0] > 2 or hh[-1] < 21 or max(b - a for a, b in zip(hh, hh[1:])) > 3:
            raise ValueError(f"échéances absentes : {j} {hh}")
        champs.append(hs[ks].max(0))
        for i, p in enumerate(points):
            s = hs[ks, p]
            m = int(s.argmax())
            tranche = lambda a, b: round(float(max(v for v, h in zip(s, hh) if a <= h <= b)), 2)
            par_lieu[i].append([round(float(s[m]), 2), hh[m], round(float(di[ks[m], p])) % 360, round(float(tp[ks[m], p]), 1), tranche(6, 12), tranche(12, 18), tranche(18, 23)])
    valeurs = np.array(par_lieu, dtype=float)
    if np.isnan(valeurs).any() or valeurs[:, :, 0].min() < 0 or valeurs[:, :, 0].max() > 15:
        raise ValueError("valeurs invraisemblables")
    return {"jours": jours, "lieux": [[*l, p] for l, p in zip(LIEUX, par_lieu)], "grille": grille(la, lo, tri, sec, champs)}


def principal(sortie):
    maintenant = datetime.now(timezone.utc)
    ancien = None
    if os.path.exists(sortie):
        with open(sortie, encoding="utf-8") as f:
            ancien = json.load(f)["run"]
    for recul in (0, 1):
        run = maintenant.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=recul)
        nom = run.strftime("%Y-%m-%dT%H:%M:%SZ")
        if ancien and ancien >= nom:
            print("déjà à jour", ancien)
            return
        try:
            r = urllib.request.urlopen(urllib.request.Request(chemin(run), headers=UA), timeout=60)
            break
        except Exception as e:
            print("pas encore publié", nom, e)
    else:
        sys.exit("aucun calcul")
    with r, tempfile.NamedTemporaryFile(suffix=".nc", dir=".") as f:
        attendu, recu = int(r.headers["Content-Length"]), 0
        while bloc := r.read(1 << 20):
            f.write(bloc)
            recu += len(bloc)
        f.flush()
        if recu != attendu:
            sys.exit("fichier incomplet")
        j = {"run": nom, "maj": maintenant.strftime("%Y-%m-%dT%H:%M:%SZ"), **calculer(f.name, run)}
    with open(sortie + ".tmp", "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(sortie + ".tmp", sortie)
    for l in j["lieux"]:
        print(l[0], l[4])


if __name__ == "__main__":
    principal(sys.argv[1])
