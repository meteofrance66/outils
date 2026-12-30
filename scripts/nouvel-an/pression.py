"""
Indice « pression » de chaque 1er janvier depuis 1950 (même idée que les cartes de pression) :
  1. altitude du niveau 500 hPa (environ 5 500 m) sur la France : plus elle est basse, plus l'air d'altitude est froid et dépressionnaire ;
  2. vent à 500 hPa sur la France (courant-jet) ;
  3. resserrement des isobares au niveau de la mer (pente moyenne de la pression, hPa pour 100 km).
Chaque paramètre est ramené à la moyenne et à l'écart type des 1er janvier de la réanalyse (0 = jour de l'An moyen), puis l'indice
est la moyenne des trois. Mesures : réanalyse ERA5 (ECMWF/Copernicus, copie publique ARCO de Google), à 12 h UTC.
Prévision : modèle IFS de l'ECMWF (données ouvertes), même heure, mêmes calculs.

  python pression.py <sortie.json>                       tout recalculer (environ 30 Go lus chez Google, une demi-heure)
  python pression.py <sortie.json> --prevision-seule     ne refaire que la prévision (ECMWF), avec les mesures déjà dans <sortie.json>
  python pression.py <sortie.json> --analyse             en janvier : ajouter le 1er janvier de l'année, d'après l'analyse IFS (échéance 0 du passage
                                                         de 12 h UTC), marqué provisoire en attendant ERA5 (la copie de Google a environ trois mois de retard)
  (environnement avec numpy, zarr, fsspec, eccodes ; numpy et eccodes suffisent pour la prévision seule)
"""
import datetime as dt
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

ERA5 = "https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3"
# France métropolitaine (sans la Corse au sud) : latitudes 42 à 51,5°N, longitudes -5 à 8,5°E.
NORD, SUD, OUEST, EST = 51.5, 42.0, -5.0, 8.5
G = 9.80665
HEURE = 12


def boite(lat, lon):
    lon180 = np.where(lon > 180, lon - 360, lon)
    il = np.where((lat >= SUD) & (lat <= NORD))[0]
    jl = np.where((lon180 >= OUEST) & (lon180 <= EST))[0]
    return il, jl, lat[il], lon180[jl]


def pente(msl_hpa, lat, lon):
    """Pente moyenne de la pression au niveau de la mer, en hPa pour 100 km."""
    dy = np.gradient(msl_hpa, axis=0) / (np.gradient(lat)[:, None] * 111.2)
    dx = np.gradient(msl_hpa, axis=1) / (np.gradient(lon)[None, :] * 111.2 * np.cos(np.radians(lat))[:, None])
    return float(np.mean(np.hypot(dx, dy)) * 100)


def parametres(z500_m, u, v, msl_hpa, lat, lon):
    return {"z500": round(float(np.mean(z500_m)), 1), "vent500": round(float(np.mean(np.hypot(u, v))) * 3.6, 1), "isobares": round(pente(msl_hpa, lat, lon), 3)}


def era5(annees):
    import zarr

    g = zarr.open_consolidated(ERA5)
    niveaux = list(g["level"][:])
    k = niveaux.index(500)
    lat, lon = g["latitude"][:], g["longitude"][:]
    il, jl, la, lo = boite(lat, lon)
    sl = (slice(il.min(), il.max() + 1), slice(jl.min(), jl.max() + 1))
    # La boîte traverse le méridien 0 : on lit toute la bande de latitudes (un bloc = un champ entier), puis on garde les longitudes, d'ouest en est.
    ordre = jl[np.argsort(lo)]

    def lire(var, t, niveau=None):
        x = g[var][t, niveau, sl[0], :] if niveau is not None else g[var][t, sl[0], :]
        return x[:, ordre]

    lo_tries = np.sort(lo)

    def une(a):
        t = int((dt.datetime(a, 1, 1, HEURE) - dt.datetime(1900, 1, 1)).total_seconds() // 3600)
        z = lire("geopotential", t, k) / G
        u = lire("u_component_of_wind", t, k)
        v = lire("v_component_of_wind", t, k)
        p = lire("mean_sea_level_pressure", t) / 100
        if not np.isfinite(z).all() or not np.isfinite(p).all():
            return a, None
        print(a, flush=True)
        return a, parametres(z, u, v, p, la, lo_tries)

    with ThreadPoolExecutor(4) as ex:
        return dict(ex.map(une, annees))


def ifs(jour):
    """Prévision IFS (données ouvertes de l'ECMWF) pour le jour à 12 h UTC : dernier passage de 0 h ou 12 h qui va jusque-là."""
    import eccodes

    cible = dt.datetime.fromisoformat(jour).replace(hour=HEURE)
    maintenant = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    for retard in range(0, 72, 12):
        run = (maintenant - dt.timedelta(hours=retard + 7)).replace(minute=0, second=0, microsecond=0)
        run = run.replace(hour=0 if run.hour < 12 else 12)
        pas = int((cible - run).total_seconds() // 3600)
        if pas < 0 or pas > 240 or pas % (3 if pas <= 144 else 6):
            continue
        base = f"https://data.ecmwf.int/forecasts/{run:%Y%m%d}/{run:%H}z/ifs/0p25/oper/{run:%Y%m%d%H}0000-{pas}h-oper-fc"
        try:
            index = urllib.request.urlopen(base + ".index", timeout=60).read().decode().splitlines()
        except Exception:
            continue
        champs = {}
        for ligne in index:
            e = json.loads(ligne)
            cle = (e["param"], e.get("levelist"))
            if cle in {("gh", "500"), ("u", "500"), ("v", "500"), ("msl", None)}:
                req = urllib.request.Request(base + ".grib2", headers={"Range": f"bytes={e['_offset']}-{e['_offset'] + e['_length'] - 1}"})
                msg = eccodes.codes_new_from_message(urllib.request.urlopen(req, timeout=120).read())
                ni, nj = eccodes.codes_get(msg, "Ni"), eccodes.codes_get(msg, "Nj")
                valeurs = eccodes.codes_get_values(msg).reshape(nj, ni)
                la0, lo0 = eccodes.codes_get(msg, "latitudeOfFirstGridPointInDegrees"), eccodes.codes_get(msg, "longitudeOfFirstGridPointInDegrees")
                dlat, dlon = eccodes.codes_get(msg, "jDirectionIncrementInDegrees"), eccodes.codes_get(msg, "iDirectionIncrementInDegrees")
                eccodes.codes_release(msg)
                champs[cle[0]] = valeurs
                lat = la0 - dlat * np.arange(nj)
                lon = lo0 + dlon * np.arange(ni)
        if len(champs) < 4:
            continue
        lon180 = np.where(lon > 180, lon - 360, lon)
        ordre = np.argsort(lon180)
        il = np.where((lat >= SUD) & (lat <= NORD))[0]
        jl = ordre[(lon180[ordre] >= OUEST) & (lon180[ordre] <= EST)]
        cut = lambda x: x[np.ix_(il, jl)]
        r = parametres(cut(champs["gh"]), cut(champs["u"]), cut(champs["v"]), cut(champs["msl"]) / 100, lat[il], lon180[jl])
        return {**r, "passage": f"{run:%Y-%m-%dT%H}:00Z", "echeance": pas}
    return None


def main():
    sortie = sys.argv[1]
    aujourdhui = dt.date.today()
    prochain = f"{aujourdhui.year + 1}-01-01" if aujourdhui.month == 12 and aujourdhui.day >= 18 else (aujourdhui.isoformat() if aujourdhui.month == 1 and aujourdhui.day == 1 else None)
    cles = ["z500", "vent500", "isobares"]
    # Altitude du 500 hPa basse = plus perturbé : son écart compte à l'envers.
    sens = {"z500": -1, "vent500": 1, "isobares": 1}
    if "--analyse" in sys.argv:
        ancien = json.load(open(sortie, encoding="utf-8"))
        moy, et = ancien["moyennes"], ancien["ecartsTypes"]
        an = aujourdhui.year
        if aujourdhui.month != 1 or any(x["a"] == an for x in ancien["annees"]):
            print("rien à ajouter")
            return
        p = ifs(f"{an}-01-01")
        if not p or p["echeance"] != 0:
            print("analyse du 1er janvier pas encore disponible")
            return
        e = {c: sens[c] * (p[c] - moy[c]) / et[c] for c in cles}
        ancien["annees"].append({"a": an, **{c: p[c] for c in cles}, "ecarts": {c: round(x, 2) for c, x in e.items()}, "indice": round(sum(e.values()) / 3, 2), "provisoire": "analyse IFS"})
        ancien["maj"] = aujourdhui.isoformat()
        json.dump(ancien, open(sortie, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        print("ajouté", ancien["annees"][-1])
        return
    if "--prevision-seule" in sys.argv:
        ancien = json.load(open(sortie, encoding="utf-8"))
        moy, et = ancien["moyennes"], ancien["ecartsTypes"]
        annees = None
    else:
        dernier = aujourdhui.year
        mesures = era5(range(1950, dernier + 1))
        annees = {a: p for a, p in mesures.items() if p}
        moy = {c: float(np.mean([p[c] for p in annees.values()])) for c in cles}
        et = {c: float(np.std([p[c] for p in annees.values()])) for c in cles}

    def indice(p):
        e = {c: sens[c] * (p[c] - moy[c]) / et[c] for c in cles}
        return {**p, "ecarts": {c: round(x, 2) for c, x in e.items()}, "indice": round(sum(e.values()) / 3, 2)}

    prevision = ifs(prochain) if prochain else None
    if annees is None:
        ancien["maj"] = aujourdhui.isoformat()
        ancien["prevision"] = {"jour": prochain, **indice(prevision)} if prevision else ancien.get("prevision")
        json.dump(ancien, open(sortie, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        print("prévision", ancien["prevision"])
        return
    json.dump({
        "maj": aujourdhui.isoformat(),
        "heure": HEURE,
        "boite": [SUD, NORD, OUEST, EST],
        "moyennes": {c: round(moy[c], 3) for c in cles},
        "ecartsTypes": {c: round(et[c], 3) for c in cles},
        "annees": [{"a": a, **indice(p)} for a, p in sorted(annees.items())],
        "prevision": {"jour": prochain, **indice(prevision)} if prevision else None,
    }, open(sortie, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("fini", len(annees), "années ; prévision", bool(prevision))


if __name__ == "__main__":
    main()
