#!/usr/bin/env python3
"""Production éolienne prévue, parc par parc, sur quatre jours.

Vent à 100 m : ARPEGE 0,1° de Météo-France (paquet HP1, calcul de 0 h UTC) ; seul ce champ est lu dans chaque fichier, soit quelques Mo sur 700.
Parcs : registre national des installations de production d'électricité (ODRE), puissance par commune.
Courbe vent → puissance réglée sur la production réelle de RTE (éCO2mix régional) du 13 au 26 décembre 2026 : 7 % d'écart moyen heure par heure en France.
Usage : eolien_prevu.py sortie.json (ne fait rien si le calcul du jour y est déjà)
"""
import http.client
import json
import os
import struct
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import numpy as np

HOTE = "meteofrance-pnt.s3.rbx.io.cloud.ovh.net"
UA = {"User-Agent": "meteo-carte"}
COMMUNES = "/opt/arome-pi/config/communes-france.json"
REGISTRE = (
    "https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/registre-national-installation-production-stockage-electricite-agrege/exports/json?where="
    + urllib.parse.quote('filiere="Eolien" and regime="En service"')
    + "&select=commune,codeinseecommune,codeinseecommuneimplantation,puismaxinstallee"
)
PARCS = "parcs.json"
TRANCHES = ["000H012H", "013H024H", "025H036H", "037H048H", "049H060H", "061H072H", "073H084H", "085H096H"]
JOURS = 4
# Part de la puissance installée fournie au plus par l'ensemble des parcs (arrêts, sillages), vent (m/s) à mi-puissance, étalement.
MAXI, MILIEU, ETALE = 0.756, 8.72, 1.64


def chemin(run, tranche):
    r = run.strftime("%Y-%m-%dT%H:00:00Z")
    return f"/pnt/{r}/arpege/01/HP1/arpege__01__HP1__{tranche}__{r}.grib2"


def part(v):
    """Part de la puissance installée (0 à 0,76) selon le vent à 100 m (m/s)."""
    zero = 1 / (1 + np.exp(MILIEU / ETALE))
    return MAXI * np.clip((1 / (1 + np.exp(-(v - MILIEU) / ETALE)) - zero) / (1 - zero), 0, 1)


def vent(run, tranche, lat, lon):
    """{échéance: vent à 100 m (m/s) aux points}, sans télécharger le fichier entier : les messages se suivent, chacun donne sa longueur."""
    import eccodes as e

    c = http.client.HTTPSConnection(HOTE, timeout=30)

    def lire(a, b):
        c.request("GET", chemin(run, tranche), headers={**UA, "Range": f"bytes={a}-{b}"})
        r = c.getresponse()
        d = r.read()
        if r.status != 206:
            raise OSError(f"HTTP {r.status} : {tranche}")
        return d

    p, trouves, sortie = 0, [], {}
    for _ in range(400):
        h = lire(p, p + 179)
        if h[:4] != b"GRIB":
            raise ValueError(f"message illisible : {tranche}")
        n = struct.unpack(">Q", h[8:16])[0]
        i = 16
        while h[i + 4] != 4:
            i += struct.unpack(">I", h[i : i + 4])[0]
        niveau = struct.unpack(">I", h[i + 24 : i + 28])[0] / 10 ** h[i + 23]
        if (h[i + 9], h[i + 10], round(niveau)) == (2, 1, 100):
            trouves.append((p, n))
        elif trouves:
            break
        p += n
    if not trouves:
        raise ValueError(f"vent à 100 m absent : {tranche}")
    debut = trouves[0][0]
    d = lire(debut, trouves[-1][0] + trouves[-1][1] - 1)
    c.close()
    for a, n in trouves:
        g = e.codes_new_from_message(d[a - debut : a - debut + n])
        if e.codes_get(g, "shortName") != "ws" or e.codes_get(g, "level") != 100 or e.codes_get(g, "typeOfLevel") != "heightAboveGround":
            raise ValueError("champ inattendu")
        ni, nj = e.codes_get(g, "Ni"), e.codes_get(g, "Nj")
        champ = e.codes_get_values(g).reshape(nj, ni)
        lat0, lon0 = e.codes_get(g, "latitudeOfFirstGridPointInDegrees"), e.codes_get(g, "longitudeOfFirstGridPointInDegrees")
        lon0 = lon0 - 360 if lon0 > 180 else lon0
        pas = e.codes_get(g, "iDirectionIncrementInDegrees")
        sens = 1 if e.codes_get(g, "jScansPositively") else -1
        y, x = (lat - lat0) * sens / pas, (lon - lon0) / pas
        j, i = np.floor(y).astype(int), np.floor(x).astype(int)
        fy, fx = y - j, x - i
        sortie[e.codes_get(g, "endStep")] = champ[j, i] * (1 - fy) * (1 - fx) + champ[j + 1, i] * fy * (1 - fx) + champ[j, i + 1] * (1 - fy) * fx + champ[j + 1, i + 1] * fy * fx
        e.codes_release(g)
    return sortie


def parts_du_jour(series, jour):
    """Part moyenne de la puissance sur les 24 heures du jour ; les échéances de trois en trois heures sont reliées."""
    hs = sorted(series)
    debut, fin = jour * 24, jour * 24 + 24
    if hs[0] > debut or hs[-1] < fin or max(b - a for a, b in zip(hs, hs[1:])) > 3:
        raise ValueError(f"échéances absentes, jour {jour}")
    total = 0
    for h in range(debut, fin):
        # Vent au milieu de l'heure.
        a = max(x for x in hs if x <= h)
        b = min(x for x in hs if x >= h + 1)
        k = (h + 0.5 - a) / (b - a)
        total = total + part(series[a] * (1 - k) + series[b] * k)
    return total / 24


def lire_parcs(communes):
    """[commune, département, latitude, longitude, MW], une ligne par commune ; la copie du disque sert si le registre ne répond pas."""
    try:
        r = json.load(urllib.request.urlopen(urllib.request.Request(REGISTRE, headers=UA), timeout=60))
        par_insee = {c[0]: c for c in communes}
        parcs = {}
        for x in r:
            c = par_insee.get(x["codeinseecommuneimplantation"] or "") or par_insee.get(x["codeinseecommune"] or "")
            if c and x["puismaxinstallee"]:
                parcs.setdefault(c[0], [c[1], c[2], round(c[5], 3), round(c[6], 3), 0])[4] += x["puismaxinstallee"] / 1000
        parcs = list(parcs.values())
        if sum(p[4] for p in parcs) < 20000:
            raise ValueError("registre incomplet")
        with open(PARCS, "w", encoding="utf-8") as f:
            json.dump(parcs, f, ensure_ascii=False)
        return parcs
    except Exception as e:
        print("registre des parcs :", e, "; copie du disque")
        with open(PARCS, encoding="utf-8") as f:
            return json.load(f)


def principal(sortie):
    maintenant = datetime.now(timezone.utc)
    ancien = None
    if os.path.exists(sortie):
        with open(sortie, encoding="utf-8") as f:
            ancien = json.load(f)["run"]
    for recul in (0, 1):
        run = maintenant.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=recul)
        nom = run.strftime("%Y-%m-%dT%H:00:00Z")
        if ancien and ancien >= nom:
            print("déjà à jour", ancien)
            return
        try:
            for t in TRANCHES:
                urllib.request.urlopen(urllib.request.Request("https://" + HOTE + chemin(run, t), method="HEAD", headers=UA), timeout=20).close()
            break
        except Exception as e:
            print("pas encore publié", nom, e)
    else:
        sys.exit("aucun calcul complet")
    with open(COMMUNES, encoding="utf-8") as f:
        communes = [c for c in json.load(f)["communes"] if 41 < c[5] < 51.5 and -5.5 < c[6] < 10]
    parcs = lire_parcs(communes)
    # Fond de la carte : un point tous les 10 km environ.
    fond = {}
    for c in communes:
        fond.setdefault((int(c[5] / 0.09), int((c[6] + 20) / 0.125), c[2]), [c[2], round(c[5], 2), round(c[6], 2)])
    fond = list(fond.values())
    lat, lon = np.array([p[2] for p in parcs] + [p[1] for p in fond]), np.array([p[3] for p in parcs] + [p[2] for p in fond])
    series = {}
    with ThreadPoolExecutor(4) as ex:
        for s in ex.map(lambda t: vent(run, t, lat, lon), TRANCHES):
            series.update(s)
    parts = np.array([parts_du_jour(series, j) for j in range(JOURS)])
    if np.isnan(parts).any() or parts.min() < 0 or parts.max() > 0.8:
        sys.exit("valeurs invraisemblables")
    pct = np.round(parts * 100, 1)
    n = len(parcs)
    j = {
        "run": nom,
        "maj": maintenant.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "jours": [(run + timedelta(days=k)).strftime("%Y-%m-%d") for k in range(JOURS)],
        "parcs": [[*p[:4], round(p[4], 1), pct[:, i].tolist()] for i, p in enumerate(parcs)],
        "fond": [[*p, np.round(pct[:, n + i]).astype(int).tolist()] for i, p in enumerate(fond)],
    }
    with open(sortie + ".tmp", "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(sortie + ".tmp", sortie)
    mw = np.array([p[4] for p in parcs])
    print(nom, n, "communes,", round(mw.sum()), "MW, GWh par jour :", (parts[:, :n] @ mw * 24 / 1000).round())


if __name__ == "__main__":
    principal(sys.argv[1])
