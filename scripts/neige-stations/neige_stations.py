#!/usr/bin/env python3
"""Neige mesurée dans les stations de ski, comparée aux hivers passés à la même date.

Source : réseau nivo-météorologique de Météo-France (observateurs des stations), publié chaque matin sur data.gouv.fr, archives comprises (Licence ouverte).
Un relevé est écarté s'il baisse ou monte d'un coup de façon invraisemblable ; un poste sans relevé récent n'est pas montré.
Usage : neige_stations.py sortie.json
"""
import csv
import gzip
import io
import json
import math
import os
import statistics
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

BASE = "https://meteofrance.s3.sbg.io.cloud.ovh.net/data/OBS/NIVOSE/nivo_%d.csv.gz"
UA = {"User-Agent": "meteo-carte"}
# Moyenne : quinze hivers, dix au moins, à trois jours près, au même endroit (60 m d'altitude près).
HIVERS, HIVERS_MIN, AUTOUR, ALTITUDE = 15, 10, 3, 60
# Un relevé reste montré trois jours.
FRAICHEUR = 3
# Hors des domaines skiables : villages et postes de vallée.
SANS_SKI = {"74286400", "38289401", "09290400", "31508400", "74056400", "05064403", "66067400"}
NOMS = {
    "38253403": "Les 2 Alpes", "73257403": "Val Thorens", "04226400": "Le Sauze", "05139404": "SuperDévoluy", "74080404": "La Clusaz", "74136403": "Le Grand-Bornand", "74063405": "Châtel",
    "38191400": "L’Alpe d’Huez", "38191408": "L’Alpe d’Huez", "38264400": "L’Alpe du Grand Serre", "38020400": "Auris-en-Oisans", "38006400": "Le Collet d’Allevard", "38002408": "Prapoutel-Les 7 Laux",
    "38186400": "Gresse-en-Vercors", "38527400": "Vaujany", "38548400": "Villard-de-Lans", "38567407": "Chamrousse", "64040400": "La Pierre-Saint-Martin", "64316400": "Iraty", "65017400": "Piau-Engaly",
    "65138402": "Cauterets", "65188400": "Gavarnie", "65388406": "Saint-Lary", "65481400": "Barèges", "66147402": "Porté-Puymorens", "66188402": "Cambre d’Aze", "66188401": "Saint-Pierre-dels-Forcats",
    "66082400": "Formiguères", "66082403": "Formiguères", "66124402": "Font-Romeu", "66004401": "Les Angles", "73004400": "Les Aillons-Margériaz", "73015400": "Méribel", "73034400": "Arêches",
    "73047401": "Bonneval-sur-Arc", "73123402": "La Giettaz", "73144404": "Val Cenis", "73157400": "Valfréjus", "73176400": "La Rosière", "73232400": "Sainte-Foy-Tarentaise", "73235400": "Saint-François-Longchamp",
    "73304404": "Val d’Isère", "74014402": "Les Carroz", "74056416": "Argentière-Lognan", "74056417": "La Flégère", "74056418": "Le Tour-Balme", "74085406": "Les Contamines", "09023400": "Ascou-Pailhères",
    "09029400": "Guzet", "09032403": "Ax-Saquet", "09070400": "Beille", "09206400": "Monts d’Olmes", "31042400": "Superbagnères", "31085400": "Le Mourtis", "31221400": "Les Agudes", "04006400": "La Foux d’Allos",
    "04019404": "Pra Loup", "04073400": "Le Sauze", "05001400": "Abriès", "05026400": "Ceillac", "05079400": "Serre Chevalier-Le Monêtier", "05096405": "Orcières", "05098402": "Les Orres", "05110400": "Puy-Saint-Vincent",
    "05114402": "Réallon", "05119402": "Risoul", "05133400": "Serre Chevalier-Chantemerle", "05177402": "Vars", "06073405": "Isola 2000", "06094400": "Valberg", "06120400": "Auron",
}

CORRIGES = {
    "val thorens": "Val Thorens", "les 2 alpes (toura ne)": "Les 2 Alpes", "les 2 alpes jandri": "Les 2 Alpes", "super devoluy": "SuperDévoluy", "pra loup": "Pra Loup", "la grave - la meije": "La Grave",
    "montgenevre": "Montgenèvre", "mijanes": "Mijanès", "vergio": "Vergio", "le tour nivo": "Le Tour", "lans en vercors": "Lans-en-Vercors", "ghisoni-capaghjolu": "Ghisoni",
}


def lire(annee, frais):
    f = f"archives/{annee}.csv.gz"
    if frais or not os.path.exists(f) or time.time() - os.path.getmtime(f) > 60 * 86400:
        try:
            d = urllib.request.urlopen(urllib.request.Request(BASE % annee, headers=UA), timeout=60).read()
            gzip.decompress(d)
            with open(f + ".tmp", "wb") as s:
                s.write(d)
            os.replace(f + ".tmp", f)
        except Exception as e:
            if frais or not os.path.exists(f):
                raise
            print("copie du disque", annee, e)
    with open(f, "rb") as s:
        t = gzip.decompress(s.read()).decode("utf-8-sig", "replace")
    return csv.DictReader(io.StringIO(t), delimiter=";" if ";" in t[:200] else ",")


def nombre(x):
    try:
        return float(x)
    except ValueError:
        return None


def releves(annees, recentes):
    """Un relevé par poste et par jour (le premier de la journée, le matin) : hauteur, neige fraîche (cm)."""
    postes = defaultdict(dict)
    fiches = {}
    sans_numero = []
    for a in annees:
        for r in lire(a, a in recentes):
            h, alt = nombre(r["ht_neige"]), nombre(r["Altitude"])
            if h is None or alt is None or not 0 <= h <= 8:
                continue
            numero = r["geo_id_wigos"].split("-0-")[-1].strip()
            if not numero:
                sans_numero.append((r, h, alt))
                continue
            i = numero.zfill(8)
            quand = r["validity_time"]
            ancien = postes[i].get(quand[:10])
            if ancien and ancien[0] <= quand:
                continue
            f = nombre(r["ssfrai"])
            postes[i][quand[:10]] = (quand, round(h * 100), None if f is None or f < 0 else round(f * 100), alt)
            if i not in fiches or quand > fiches[i][0]:
                fiches[i] = (quand, r["name"].strip(), float(r["lat"]), float(r["lon"]), round(alt))
    # Relevés sans numéro : rattachés au poste connu le plus proche (1,5 km et 60 m d'altitude au plus), sinon poste à part.
    connus = dict(fiches)
    for r, h, alt in sans_numero:
        lat, lon, quand, f = float(r["lat"]), float(r["lon"]), r["validity_time"], nombre(r["ssfrai"])
        d = lambda x: math.hypot((x[2] - lat) * 111.2, (x[3] - lon) * 79)
        proches = [i for i, x in connus.items() if d(x) <= 1.5 and abs(x[4] - alt) <= ALTITUDE]
        i = min(proches, key=lambda i: d(connus[i])) if proches else min(connus, key=lambda i: d(connus[i]))[:2] + f"x{lat:.3f},{lon:.3f}"
        ancien = postes[i].get(quand[:10])
        if not ancien or quand < ancien[0]:
            postes[i][quand[:10]] = (quand, round(h * 100), None if f is None or f < 0 else round(f * 100), alt)
        if i not in fiches or quand > fiches[i][0]:
            fiches[i] = (quand, r["name"].strip(), lat, lon, round(alt))
    return postes, fiches


def autour(p, jour, alt):
    l = [v[1] for k in range(-AUTOUR, AUTOUR + 1) if (v := p.get(str(jour + timedelta(k)))) and abs(v[3] - alt) <= ALTITUDE]
    return statistics.mean(l) if l else None


def douteux(p, jour):
    """Saut invraisemblable entre deux relevés voisins de la semaine : on ne sait pas lequel est faux."""
    js = sorted(j for j in p if str(jour - timedelta(5)) <= j <= str(jour))
    for a, b in zip(js, js[1:]):
        ecart, n = p[b][1] - p[a][1], (date.fromisoformat(b) - date.fromisoformat(a)).days
        if ecart <= -35 * n or ecart >= 70 * n:
            return True
    return False


def principal(sortie):
    os.makedirs("archives", exist_ok=True)
    cette = datetime.now(timezone.utc).year
    recentes = {cette} if date.today().month > 1 else {cette - 1}
    annees = list(range(cette - HIVERS, cette + 1))
    try:
        postes, fiches = releves(annees, recentes | {cette})
    except urllib.error.HTTPError:
        # Tout début janvier : le fichier de l'année n'existe pas encore.
        postes, fiches = releves(annees[:-1], {cette - 1})
    par_jour = defaultdict(int)
    for p in postes.values():
        for j in p:
            par_jour[j] += 1
    jour = date.fromisoformat(max(j for j, n in par_jour.items() if n >= 3))
    meme = lambda a: date(a, jour.month, min(jour.day, 28) if jour.month == 2 else jour.day)
    liste, ecartes, attente = [], [], []
    for i, p in sorted(postes.items()):
        if i in SANS_SKI:
            continue
        _, brut, lat, lon, alt = fiches[i]
        nom = NOMS.get(i) or brut.replace("_NIVO2", "").replace("_NIVO", "").replace("-NIVO", "").strip(" _")
        nom = CORRIGES.get(nom.lower(), nom.title() if nom.isupper() else nom)
        dep = "2B" if i.startswith("20") else i[:2]
        dernier = max(p)
        saison = date(jour.year if jour.month >= 8 else jour.year - 1, 8, 1)
        if dernier < str(jour - timedelta(FRAICHEUR)):
            # Poste actif l'hiver dernier, muet depuis l'automne.
            if str(saison - timedelta(365)) <= dernier < str(saison):
                attente.append([nom, dep, alt])
            continue
        if douteux(p, date.fromisoformat(dernier)):
            ecartes.append([nom, dep, alt])
            continue
        _, h, f, a = p[dernier]
        ans = [x for y in range(jour.year - HIVERS, jour.year) if (x := autour(p, meme(y), a)) is not None]
        avant = autour(p, meme(jour.year - 1), a)
        semaine = next((h - p[j][1] for k in (7, 6, 8) if (j := str(date.fromisoformat(dernier) - timedelta(k))) in p), None)
        liste.append([nom, dep, round(lat, 3), round(lon, 3), alt, h, dernier, f, round(statistics.mean(ans)) if len(ans) >= HIVERS_MIN else None, None if avant is None else round(avant), semaine])
    j = {"maj": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "jour": str(jour), "moyenne": [jour.year - HIVERS, jour.year - 1], "postes": liste, "ecartes": ecartes, "attente": attente}
    with open(sortie + ".tmp", "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(sortie + ".tmp", sortie)
    print(jour, len(liste), "postes, écartés", ecartes, "en attente", len(attente))


if __name__ == "__main__":
    principal(sys.argv[1])
