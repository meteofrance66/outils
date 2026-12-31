#!/usr/bin/env python3
"""Hauteur et direction des vagues prévues autour de la France (Manche, Atlantique, Méditerranée), pour l'animation des vagues d'outils.

Source : MFWAM 0,025° de Météo-France (données publiques, Licence Ouverte), prévision horaire à 48 h, quatre fois par jour.
On garde une image toutes les 3 heures (plus la première heure), en grille de 0,05° pour la hauteur et de 0,2° pour la direction :
  index.json   : description (domaine, pas, échéances, nom du fichier des grilles) ;
  grilles-<run>.bin : pour chaque échéance, la hauteur (octets, 0,1 m ; 255 = terre) puis la direction d'où viennent les vagues
                      (octets, 0 à 249 pour 0 à 360° ; 255 = terre).
Usage : vagues_france.py <dossier de sortie>   (ne refait rien si la dernière prévision complète est déjà publiée)
"""
import json, os, sys, time, urllib.request
from datetime import datetime, timedelta, timezone

import eccodes
import numpy as np

HOTE = "https://meteofrance-pnt.s3.rbx.io.cloud.ovh.net"
ECHEANCES = [1] + list(range(3, 49, 3))
PAS_H, PAS_D = 2, 8  # 0,025° × 2 = 0,05° ; × 8 = 0,2°


def adresse(run, h):
    r = run.strftime("%Y-%m-%dT%H:%M:%SZ")
    return f"{HOTE}/pnt/{r}/vague-surcote/MFWAM/0025/SP1/vague-surcote-MFWAM__0025__SP1__{h:03d}H__{r}.grib2"


def existe(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=20) as r:
            return r.status == 200
    except Exception:
        return False


def dernier_run():
    """Dernière prévision dont la 48e heure est publiée (on remonte jusqu'à 24 h)."""
    maintenant = datetime.now(timezone.utc)
    base = maintenant.replace(hour=maintenant.hour // 6 * 6, minute=0, second=0, microsecond=0)
    for k in range(5):
        run = base - timedelta(hours=6 * k)
        if existe(adresse(run, 48)):
            return run
    return None


def lire(url):
    for essai in range(3):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                return r.read()
        except Exception:
            if essai == 2:
                raise
            time.sleep(10)


def champs(octets):
    """swh et mwd de l'échéance, en tableaux (nord en haut), terre en NaN ; et le domaine."""
    sortie, domaine = {}, None
    message = octets
    position = 0
    while position < len(message):
        debut = message.find(b"GRIB", position)
        if debut < 0:
            break
        longueur = int.from_bytes(message[debut + 8:debut + 16], "big")
        g = eccodes.codes_new_from_message(message[debut:debut + longueur])
        position = debut + longueur
        try:
            nom = eccodes.codes_get(g, "shortName")
            if nom in ("swh", "mwd") and nom not in sortie:
                ni, nj = eccodes.codes_get(g, "Ni"), eccodes.codes_get(g, "Nj")
                v = eccodes.codes_get_values(g).reshape(nj, ni)
                manque = eccodes.codes_get(g, "missingValue")
                v = np.where((v == manque) | (v > 1e10), np.nan, v)
                if eccodes.codes_get(g, "jScansPositively"):
                    v = v[::-1]
                sortie[nom] = v
                lon0 = eccodes.codes_get(g, "longitudeOfFirstGridPointInDegrees")
                lon1 = eccodes.codes_get(g, "longitudeOfLastGridPointInDegrees")
                lat_n = max(eccodes.codes_get(g, "latitudeOfFirstGridPointInDegrees"), eccodes.codes_get(g, "latitudeOfLastGridPointInDegrees"))
                lat_s = min(eccodes.codes_get(g, "latitudeOfFirstGridPointInDegrees"), eccodes.codes_get(g, "latitudeOfLastGridPointInDegrees"))
                domaine = ((lon0 + 180) % 360 - 180, (lon1 + 180) % 360 - 180, lat_n, lat_s, ni, nj)
        finally:
            eccodes.codes_release(g)
    if "swh" not in sortie or "mwd" not in sortie:
        raise RuntimeError("swh ou mwd absent du fichier")
    return sortie, domaine


def principal(dossier):
    run = dernier_run()
    if run is None:
        sys.exit("aucune prévision complète")
    nom_run = run.strftime("%Y%m%dT%HZ")
    index = os.path.join(dossier, "index.json")
    try:
        if json.load(open(index, encoding="utf-8")).get("run") == run.strftime("%Y-%m-%dT%H:%MZ"):
            print("déjà publié :", nom_run)
            return
    except (OSError, ValueError):
        pass
    morceaux, echeances, domaine, hmax = [], [], None, []
    for h in ECHEANCES:
        c, domaine = champs(lire(adresse(run, h)))
        swh = c["swh"][::PAS_H, ::PAS_H]
        mwd = c["mwd"][::PAS_D, ::PAS_D]
        hmax.append(round(float(np.nanmax(swh)), 1))
        q = np.where(np.isnan(swh), 255, np.clip(np.round(swh * 10), 0, 250)).astype(np.uint8)
        d = np.where(np.isnan(mwd), 255, np.round((mwd % 360) / 360 * 250) % 250).astype(np.uint8)
        morceaux.append(q.tobytes() + d.tobytes())
        echeances.append((run + timedelta(hours=h)).strftime("%Y-%m-%dT%H:%MZ"))
    ouest, est, nord, sud, ni, nj = domaine
    largeur, hauteur = len(range(0, ni, PAS_H)), len(range(0, nj, PAS_H))
    largeur_d, hauteur_d = len(range(0, ni, PAS_D)), len(range(0, nj, PAS_D))
    fichier = f"grilles-{nom_run}.bin"
    os.makedirs(dossier, exist_ok=True)
    tmp = os.path.join(dossier, fichier + ".tmp")
    with open(tmp, "wb") as f:
        f.write(b"".join(morceaux))
    os.replace(tmp, os.path.join(dossier, fichier))
    pas = (est - ouest) / (ni - 1)
    desc = {
        "run": run.strftime("%Y-%m-%dT%H:%MZ"), "source": "MFWAM 0,025° de Météo-France", "fichier": fichier,
        "ouest": ouest, "est": est, "nord": nord, "sud": sud,
        "hauteur": {"pas": pas * PAS_H, "largeur": largeur, "hauteur": hauteur, "unite": 0.1},
        "direction": {"pas": pas * PAS_D, "largeur": largeur_d, "hauteur": hauteur_d, "pleinTour": 250},
        "echeances": echeances, "maximum": hmax,
    }
    tmp = index + ".tmp"
    json.dump(desc, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    os.replace(tmp, index)
    # Anciennes grilles retirées (la précédente reste le temps que les pages ouvertes la lisent).
    for n in sorted(x for x in os.listdir(dossier) if x.startswith("grilles-") and x.endswith(".bin") and x != fichier)[:-1]:
        os.remove(os.path.join(dossier, n))
    print(f"publié : {nom_run}, {len(echeances)} échéances, {largeur}×{hauteur}, maxi {max(hmax)} m")


if __name__ == "__main__":
    principal(sys.argv[1])
