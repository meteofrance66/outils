#!/usr/bin/env python3
"""Énergie solaire prévue au sol et production d'une installation photovoltaïque type, commune par commune, sur quatre jours.

Rayonnement et température : ARPEGE 0,1° de Météo-France (paquet SP1, calcul de 0 h UTC), données ouvertes.
Production pour 1 kWc plein sud incliné à 30° : formules de Erbs (part directe et diffuse), panneau chauffé par le soleil, 14 % de pertes.
Usage : soleil_prevu.py sortie.json (ne fait rien si le calcul du jour y est déjà)
"""
import json
import os
import sys
import tempfile
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import numpy as np

BASE = "https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net/pnt"
COMMUNES = "/opt/arome-pi/config/communes-france.json"
TRANCHES = ["000H012H", "013H024H", "025H036H", "037H048H", "049H060H", "061H072H", "073H084H", "085H096H"]
JOURS = 4
PENTE = np.radians(30)
PERTES = 0.14


def adresse(run, tranche):
    r = run.strftime("%Y-%m-%dT%H:00:00Z")
    return f"{BASE}/{r}/arpege/01/SP1/arpege__01__SP1__{tranche}__{r}.grib2"


def ouvrir(url, methode="GET", delai=90):
    return urllib.request.urlopen(urllib.request.Request(url, method=methode, headers={"User-Agent": "meteo-carte"}), timeout=delai)


def soleil(t, lat, lon):
    """Cosinus de l'angle zénithal, et de l'angle d'incidence sur le panneau (plein sud, 30°) ; éclairement hors atmosphère."""
    n = t.timetuple().tm_yday + (t.hour + t.minute / 60) / 24
    g = 2 * np.pi * (n - 1) / 365.25
    dec = 0.006918 - 0.399912 * np.cos(g) + 0.070257 * np.sin(g) - 0.006758 * np.cos(2 * g) + 0.000907 * np.sin(2 * g) - 0.002697 * np.cos(3 * g) + 0.00148 * np.sin(3 * g)
    equation = 229.18 * (0.000075 + 0.001868 * np.cos(g) - 0.032077 * np.sin(g) - 0.014615 * np.cos(2 * g) - 0.040849 * np.sin(2 * g))
    h = np.radians((t.hour * 60 + t.minute + equation + 4 * lon) / 4 - 180)
    phi = np.radians(lat)
    zenith = np.sin(phi) * np.sin(dec) + np.cos(phi) * np.cos(dec) * np.cos(h)
    incidence = np.sin(phi - PENTE) * np.sin(dec) + np.cos(phi - PENTE) * np.cos(dec) * np.cos(h)
    return zenith, incidence, 1361 * (1 + 0.033 * np.cos(g))


def production(ghi, temp, t, lat, lon):
    """Puissance (W) d'une installation de 1 kWc : `ghi` en W/m² sur le plan horizontal, `temp` en °C, `t` au milieu de la période."""
    cz, ci, i0 = soleil(t, lat, lon)
    haut = cz > 0.03
    cz_ = np.maximum(cz, 0.03)
    kt = np.clip(ghi / (i0 * cz_), 0, 1)
    diffuse = np.where(kt <= 0.22, 1 - 0.09 * kt, np.where(kt <= 0.8, 0.9511 - 0.1604 * kt + 4.388 * kt**2 - 16.638 * kt**3 + 12.336 * kt**4, 0.165))
    dhi = np.where(haut, ghi * diffuse, ghi)
    direct = np.where(haut, np.minimum((ghi - dhi) / cz_, 1100), 0)
    ci = np.maximum(ci, 0)
    # Reflet sur le verre quand le soleil est rasant.
    verre = np.where(ci > 0.05, 1 - 0.05 * (1 / np.maximum(ci, 0.05) - 1), 0)
    recu = direct * ci * np.clip(verre, 0, 1) + dhi * (1 + np.cos(PENTE)) / 2 * 0.95 + ghi * 0.2 * (1 - np.cos(PENTE)) / 2
    cellule = temp + 0.028 * recu
    # Rendement un peu plus faible sous une lumière faible.
    faible = 1 + 0.03 * np.log(np.clip(recu, 20, 1000) / 1000)
    return recu * faible * (1 - 0.004 * (cellule - 25)) * (1 - PERTES)


def lire_tranche(url, voulus):
    """{échéance: rayonnement cumulé depuis le début du calcul (J/m²)} et {échéance: température (°C)} aux points `voulus(lat, lon)`."""
    import eccodes as e

    sortie = {"ssrd": {}, "2t": {}}
    with tempfile.NamedTemporaryFile(suffix=".grib2") as f:
        with ouvrir(url) as r:
            while bloc := r.read(1 << 20):
                f.write(bloc)
        f.flush()
        with open(f.name, "rb") as h:
            while (g := e.codes_grib_new_from_file(h)) is not None:
                nom = e.codes_get(g, "shortName")
                if nom in sortie:
                    ni, nj = e.codes_get(g, "Ni"), e.codes_get(g, "Nj")
                    champ = e.codes_get_values(g).reshape(nj, ni)
                    champ[champ == e.codes_get(g, "missingValue")] = np.nan
                    lat0, lon0 = (e.codes_get(g, k) for k in ("latitudeOfFirstGridPointInDegrees", "longitudeOfFirstGridPointInDegrees"))
                    pas = e.codes_get(g, "iDirectionIncrementInDegrees")
                    sens = 1 if e.codes_get(g, "jScansPositively") else -1
                    lon0 = lon0 - 360 if lon0 > 180 else lon0
                    lat, lon = voulus
                    y, x = (lat - lat0) * sens / pas, (lon - lon0) / pas
                    j, i = np.floor(y).astype(int), np.floor(x).astype(int)
                    fy, fx = y - j, x - i
                    v = champ[j, i] * (1 - fy) * (1 - fx) + champ[j + 1, i] * fy * (1 - fx) + champ[j, i + 1] * (1 - fy) * fx + champ[j + 1, i + 1] * fy * fx
                    sortie[nom][e.codes_get(g, "endStep")] = v if nom == "ssrd" else v - 273.15
                e.codes_release(g)
    return sortie


def champs(run, lat, lon, tranches=TRANCHES):
    cumul, temp = {0: np.zeros(len(lat))}, {}
    with ThreadPoolExecutor(3) as ex:
        for s in ex.map(lambda t: lire_tranche(adresse(run, t), (lat, lon)), tranches):
            cumul.update(s["ssrd"])
            temp.update(s["2t"])
    return cumul, temp


def journees(run, cumul, temp, lat, lon, nb):
    """Par jour : énergie au sol (kWh/m²) et production de 1 kWc (kWh)."""
    sol, elec = [], []
    for j in range(nb):
        heures = range(j * 24 + 1, j * 24 + 25)
        manque = [h for h in heures if h not in cumul or h not in temp]
        if manque or np.isnan(cumul[j * 24 + 24]).any():
            raise ValueError(f"échéances absentes ou vides, jour {j} : {manque[:5]}")
        sol.append((cumul[j * 24 + 24] - cumul[j * 24]) / 3.6e6)
        p = np.zeros(len(lat))
        for h in heures:
            ghi = np.maximum(cumul[h] - cumul[h - 1], 0) / 3600
            p += production(ghi, temp[h], run + timedelta(hours=h - 0.5), lat, lon) / 1000
        elec.append(p)
    return np.array(sol), np.array(elec)


def lieux():
    """Toutes les communes du 66 ; ailleurs, la plus peuplée de chaque carré d'environ 10 km."""
    carres, gardes = {}, []
    for insee, nom, dep, _, hab, lat, lon, _ in json.load(open(COMMUNES, encoding="utf-8"))["communes"]:
        if not (41 < lat < 51.5 and -5.5 < lon < 10):
            continue
        c = (nom, dep, round(lat, 3), round(lon, 3), hab)
        if dep == "66":
            gardes.append(c)
        else:
            k = (int(lat / 0.09), int((lon + 20) / 0.125), dep)
            if k not in carres or carres[k][4] < hab:
                carres[k] = c
    return gardes + list(carres.values())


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
                ouvrir(adresse(run, t), "HEAD", 20).close()
            break
        except Exception as e:
            print("pas encore publié", nom, e)
    else:
        sys.exit("aucun calcul complet")
    pts = lieux()
    lat, lon = np.array([p[2] for p in pts]), np.array([p[3] for p in pts])
    cumul, temp = champs(run, lat, lon)
    sol, elec = journees(run, cumul, temp, lat, lon, JOURS)
    if sol.max() > 10 or sol.max() < 0.3 or elec.max() > 9 or sol.min() < 0:
        sys.exit(f"valeurs invraisemblables : {sol.min()} à {sol.max()}, {elec.max()}")
    j = {
        "run": nom,
        "maj": maintenant.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "jours": [(run + timedelta(days=k)).strftime("%Y-%m-%d") for k in range(JOURS)],
        "points": [[*p, [round(float(x), 2) for x in sol[:, i]], [round(float(x), 2) for x in elec[:, i]]] for i, p in enumerate(pts)],
    }
    with open(sortie + ".tmp", "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(sortie + ".tmp", sortie)
    print(nom, len(pts), "lieux, sol", sol.mean(axis=1).round(2), "production 1 kWc", elec.mean(axis=1).round(2))


if __name__ == "__main__":
    principal(sys.argv[1])
