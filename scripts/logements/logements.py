#!/usr/bin/env python3
"""
Cartes « Fissures des maisons » et « Surchauffe des logements » (Studio Presse) : estimations calculées, maille par maille (SIM, 8 km), à partir des
valeurs quotidiennes de Météo-France préparées par /opt/vagues-sim2.

Fissures : humidité du sol (SWI) moyenne de juillet à septembre de chaque année, et des 90 derniers jours, comparée aux mêmes dates de toutes les
années depuis 1959 (la reconnaissance de catastrophe naturelle compare elle aussi des moyennes de trois mois à l'historique).
Surchauffe : moyenne glissante de la température dehors (norme EN 16798-1, poids 0,8), en dixièmes de degré. Un logement sans climatisation suit
cette moyenne, plus la chaleur du soleil, des appareils et des habitants.

Sorties dans SORTIE :
  fissures/AAAA.json, fissures/recent.json   {"du", "au", "v": humidité (millièmes), "r": autres années au moins aussi sèches, "n": autres années}
  chaleur/AAAA.json                          {"au", "a": jours à 22°C ou plus de moyenne glissante, "b": à 24°C ou plus}
  chaleur/normale.json                       mêmes nombres, moyenne 1991-2020, en dixièmes de jour
  chaleur/prevision.json                     {"run", "jours", "m": [moyenne glissante de chaque maille] par jour}
  grille.json, argiles.json, index.json (écrit en dernier)

Usage : logements.py TEMP GRILLE_SOLS.json ARGILES.json SORTIE
"""
import datetime as dt
import gzip
import http.client
import json
import os
import shutil
import struct
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

VIDE = -32768
PREMIERE = 1959
POIDS = 0.8
SEUILS = (220, 240)
HOTE = "meteofrance-pnt.s3.rbx.io.cloud.ovh.net"
TRANCHES = ["000H012H", "013H024H", "025H036H", "037H048H", "049H060H", "061H072H", "073H084H", "085H096H"]


def lire(temp, nom, a, n):
    with gzip.open(os.path.join(temp, f"{nom}-{a}.bin.gz")) as g:
        v = np.frombuffer(g.read(), "<i2")
    assert len(v) % n == 0, (nom, a)
    return v.reshape(-1, n)


def ecrire(chemin, contenu):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin + ".tmp", "w") as f:
        json.dump(contenu, f, separators=(",", ":"))
    os.replace(chemin + ".tmp", chemin)


def rangs(moyennes):
    """Pour chaque année et chaque maille, le nombre d'autres années au moins aussi sèches."""
    m = np.stack(moyennes)
    return [((m <= ligne).sum(axis=0) - 1).tolist() for ligne in m]


def fissures(temp, n, annees, fin, sortie):
    swi = {a: lire(temp, "swi", a, n) for a in annees}
    jour = lambda d: (d - dt.date(d.year, 1, 1)).days
    ete = {}
    for a in annees:
        i, j = jour(dt.date(a, 7, 1)), jour(dt.date(a, 9, 30)) + 1
        if len(swi[a]) >= j:
            ete[a] = np.round(swi[a][i:j].mean(axis=0)).astype(int)
            assert (swi[a][i:j] != VIDE).all(), a
    for a, r in zip(ete, rangs(list(ete.values()))):
        ecrire(f"{sortie}/fissures/{a}.json", {"du": f"{a}-07-01", "au": f"{a}-09-30", "v": ete[a].tolist(), "r": r, "n": len(ete) - 1})
    # 90 derniers jours, aux mêmes dates chaque année ; ils peuvent commencer l'année d'avant.
    recents = []
    for a in annees[1:]:
        f = dt.date(a, 3, 1) - dt.timedelta(days=1) if (fin.month, fin.day) == (2, 29) else dt.date(a, fin.month, fin.day)
        k = jour(f) + 1
        lignes = swi[a][max(0, k - 90):k]
        if k < 90:
            lignes = np.concatenate([swi[a - 1][len(swi[a - 1]) - (90 - k):], lignes])
        assert len(lignes) == 90 and (lignes != VIDE).all(), a
        recents.append(np.round(lignes.mean(axis=0)).astype(int))
    ecrire(f"{sortie}/fissures/recent.json", {"du": (fin - dt.timedelta(days=89)).isoformat(), "au": fin.isoformat(), "v": recents[-1].tolist(), "r": rangs(recents)[-1], "n": len(recents) - 1})
    return max(ete)


def glisser(temp, n, annees):
    """Moyenne glissante de chaque jour : {année: (jours à 22°C, jours à 24°C)}, et l'état du dernier jour."""
    etat, compte = None, {}
    for a in annees:
        t = lire(temp, "t", a, n).astype(np.float32)
        assert (t != VIDE).all(), a
        c = np.zeros((2, n), int)
        for ligne in t:
            etat = ligne.copy() if etat is None else POIDS * etat + (1 - POIDS) * ligne
            for k, s in enumerate(SEUILS):
                c[k] += etat >= s
        compte[a] = c
    return compte, etat


def temperature(run, tranche, lat, lon):
    """{échéance: température à 2 m (°C) aux points} d'ARPEGE 0,1° : seuls les messages utiles sont lus."""
    import eccodes as e

    r = run.strftime("%Y-%m-%dT%H:00:00Z")
    adresse = f"/pnt/{r}/arpege/01/SP1/arpege__01__SP1__{tranche}__{r}.grib2"
    c = http.client.HTTPSConnection(HOTE, timeout=30)

    def morceau(a, b):
        c.request("GET", adresse, headers={"User-Agent": "meteo-carte", "Range": f"bytes={a}-{b}"})
        rep = c.getresponse()
        d = rep.read()
        if rep.status != 206:
            raise OSError(f"HTTP {rep.status} : {tranche}")
        return d, int(rep.headers["Content-Range"].split("/")[1])

    p, total, sortie = 0, 1, {}
    while p < total:
        h, total = morceau(p, p + 179)
        if h[:4] != b"GRIB":
            raise ValueError(f"message illisible : {tranche}")
        taille = struct.unpack(">Q", h[8:16])[0]
        i = 16
        while h[i + 4] != 4:
            i += struct.unpack(">I", h[i : i + 4])[0]
        niveau = struct.unpack(">I", h[i + 24 : i + 28])[0] / 10 ** h[i + 23]
        if (h[6], h[i + 9], h[i + 10], round(niveau)) == (0, 0, 0, 2):
            g = e.codes_new_from_message(morceau(p, p + taille - 1)[0])
            if e.codes_get(g, "shortName") == "2t":
                ni, nj = e.codes_get(g, "Ni"), e.codes_get(g, "Nj")
                champ = e.codes_get_values(g).reshape(nj, ni) - 273.15
                lat0, lon0 = e.codes_get(g, "latitudeOfFirstGridPointInDegrees"), e.codes_get(g, "longitudeOfFirstGridPointInDegrees")
                lon0 = lon0 - 360 if lon0 > 180 else lon0
                pas = e.codes_get(g, "iDirectionIncrementInDegrees")
                sens = 1 if e.codes_get(g, "jScansPositively") else -1
                y, x = np.round((lat - lat0) * sens / pas).astype(int), np.round((lon - lon0) / pas).astype(int)
                sortie[e.codes_get(g, "endStep")] = champ[y, x]
            e.codes_release(g)
        p += taille
    c.close()
    if not sortie:
        raise ValueError(f"température absente : {tranche}")
    return sortie


def prevision(etat, fin, points, sortie):
    lat, lon = np.array([p[2] for p in points]), np.array([p[3] for p in points])
    minuit = dt.datetime.now(dt.timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    for run in (minuit, minuit - dt.timedelta(days=1)):
        try:
            with ThreadPoolExecutor(4) as pool:
                series = {k: v for d in pool.map(lambda t: temperature(run, t, lat, lon), TRANCHES) for k, v in d.items()}
            break
        except OSError as e:
            print("calcul absent :", run.isoformat(), e, flush=True)
    else:
        raise RuntimeError("aucun calcul ARPEGE")
    hs = sorted(series)
    moyennes = []
    for j in range(4):
        dans = [h for h in hs if j * 24 <= h < j * 24 + 24]
        if len(dans) < 8 or max(b - a for a, b in zip(dans, dans[1:])) > 3:
            raise ValueError(f"échéances absentes, jour {j}")
        moyennes.append(10 * np.mean([series[h] for h in dans], axis=0))
    ecart = (run.date() - fin).days - 1
    if not 0 <= ecart <= 5:
        raise ValueError(f"observations trop anciennes : {fin}")
    # Entre la dernière observation et le début du calcul (un ou deux jours) : la température du premier jour prévu.
    for _ in range(ecart):
        etat = POIDS * etat + (1 - POIDS) * moyennes[0]
    m = []
    for t in moyennes:
        etat = POIDS * etat + (1 - POIDS) * t
        m.append(np.round(etat).astype(int).tolist())
    ecrire(f"{sortie}/chaleur/prevision.json", {"run": run.isoformat(), "jours": [(run.date() + dt.timedelta(days=j)).isoformat() for j in range(4)], "m": m})


def main():
    temp, grille, argiles, sortie = sys.argv[1:5]
    points = json.load(open(grille))["points"]
    n = len(points)
    assert len(json.load(open(argiles))["forte"]) == n
    derniere = max(a for a in range(PREMIERE, dt.date.today().year + 1) if os.path.exists(f"{temp}/swi-{a}.bin.gz"))
    annees = list(range(PREMIERE, derniere + 1))
    fin = dt.date.fromisoformat(json.load(open(f"{temp}/jours-{derniere}.json"))["fin"])
    ete = fissures(temp, n, annees, fin, sortie)
    compte, etat = glisser(temp, n, annees)
    for a, c in compte.items():
        ecrire(f"{sortie}/chaleur/{a}.json", {"au": fin.isoformat() if a == derniere else f"{a}-12-31", "a": c[0].tolist(), "b": c[1].tolist()})
    ref = np.mean([compte[a] for a in range(1991, 2021)], axis=0)
    ecrire(f"{sortie}/chaleur/normale.json", {k: np.round(10 * ref[i]).astype(int).tolist() for i, k in enumerate("ab")})
    prevu = True
    try:
        prevision(etat, fin, points, sortie)
    except Exception as e:
        # Les cartes par année restent bonnes ; le site écarte une prévision trop ancienne.
        prevu = False
        print("prévision :", e, flush=True)
    shutil.copyfile(grille, f"{sortie}/grille.json")
    shutil.copyfile(argiles, f"{sortie}/argiles.json")
    ecrire(f"{sortie}/index.json", {"maj": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "premiere": PREMIERE, "debut": f"{PREMIERE}-01-01", "fin": fin.isoformat(), "mailles": n, "ete": ete})
    print("logements : jusqu’au", fin, "; dernier été", ete, "; prévision", "ok" if prevu else "absente", flush=True)
    if not prevu:
        sys.exit(3)


if __name__ == "__main__":
    main()
