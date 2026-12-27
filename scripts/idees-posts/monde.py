"""Extrêmes de température et de vent dans le monde sur 24 heures, d'après les relevés des aérodromes (METAR, diffusés par la NOAA).

Lancé toutes les heures : chaque passage ajoute les derniers relevés à etat-monde.json. Une valeur n'est retenue que si la station a
assez de relevés, si un autre relevé la confirme et si les stations voisines ne la contredisent pas (capteurs en panne).
"""
import csv, gzip, io, json, math, os, statistics, sys, time, urllib.request
from datetime import datetime, timezone

RELEVES = "https://aviationweather.gov/data/cache/metars.cache.csv.gz"
STATIONS = "https://aviationweather.gov/data/cache/stations.cache.json.gz"
ETAT, LISTE = "etat-monde.json", "stations.json"
FENETRE = 24 * 3600
# Grandes villes : code de l'aéroport, nom, pays (code ISO).
VILLES = [("LFPG", "Paris", "FR"), ("LFMP", "Perpignan", "FR"), ("EGLL", "Londres", "GB"), ("LEMD", "Madrid", "ES"), ("LEBL", "Barcelone", "ES"), ("LIRF", "Rome", "IT"), ("LPPT", "Lisbonne", "PT"),
          ("EDDB", "Berlin", "DE"), ("ENGM", "Oslo", "NO"), ("EFHK", "Helsinki", "FI"), ("BIRK", "Reykjavik", "IS"), ("UUEE", "Moscou", "RU"), ("LTFM", "Istanbul", "TR"), ("LGAV", "Athènes", "GR"),
          ("GMMN", "Casablanca", "MA"), ("DAAG", "Alger", "DZ"), ("HECA", "Le Caire", "EG"), ("GOBD", "Dakar", "SN"), ("FACT", "Le Cap", "ZA"), ("HKJK", "Nairobi", "KE"), ("OMDB", "Dubaï", "AE"),
          ("VIDP", "New Delhi", "IN"), ("VTBS", "Bangkok", "TH"), ("WSSS", "Singapour", "SG"), ("ZBAA", "Pékin", "CN"), ("RJTT", "Tokyo", "JP"), ("RKSI", "Séoul", "KR"), ("YSSY", "Sydney", "AU"),
          ("NZAA", "Auckland", "NZ"), ("KJFK", "New York", "US"), ("CYUL", "Montréal", "CA"), ("KLAX", "Los Angeles", "US"), ("KMIA", "Miami", "US"), ("PANC", "Anchorage", "US"), ("MMMX", "Mexico", "MX"),
          ("SBGL", "Rio de Janeiro", "BR"), ("SAEZ", "Buenos Aires", "AR"), ("SCEL", "Santiago", "CL"), ("SPJC", "Lima", "PE"), ("UEEE", "Iakoutsk", "RU")]


def lire(url):
    req = urllib.request.Request(url, headers={"User-Agent": "releves-monde/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return gzip.decompress(r.read())


def distance(a, b):
    p, q = math.radians(a["lat"]), math.radians(b["lat"])
    x = math.sin((q - p) / 2) ** 2 + math.cos(p) * math.cos(q) * math.sin(math.radians(b["lon"] - a["lon"]) / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(x)))


def stations():
    if not os.path.exists(LISTE) or time.time() - os.path.getmtime(LISTE) > 7 * 86400:
        try:
            brut = json.loads(lire(STATIONS))
            propre = {s["icaoId"]: [s.get("site") or s["icaoId"], s.get("country") or "", s.get("elev")] for s in brut if s.get("icaoId")}
            if len(propre) > 4000:
                json.dump(propre, open(LISTE, "w", encoding="utf-8"), ensure_ascii=False)
        except Exception as e:
            print("liste des stations non relue :", e, file=sys.stderr)
    return json.load(open(LISTE, encoding="utf-8"))


def nombre(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def ajouter(etat, texte, maintenant):
    lignes = texte.splitlines()
    debut = next(i for i, l in enumerate(lignes) if l.startswith("raw_text,"))
    n = 0
    for r in csv.DictReader(io.StringIO("\n".join(lignes[debut:]))):
        try:
            t = int(datetime.fromisoformat(r["observation_time"].replace("Z", "+00:00")).timestamp())
        except (ValueError, KeyError):
            continue
        lat, lon, temp = nombre(r["latitude"]), nombre(r["longitude"]), nombre(r["temp_c"])
        if lat is None or lon is None or temp is None or not maintenant - FENETRE <= t <= maintenant + 900:
            continue
        ff, raf = nombre(r["wind_speed_kt"]), nombre(r["wind_gust_kt"])
        s = etat.setdefault(r["station_id"], {"lat": lat, "lon": lon, "r": []})
        if all(x[0] != t for x in s["r"]):
            s["r"].append([t, temp, ff, raf])
            n += 1
    for k in list(etat):
        etat[k]["r"] = sorted(x for x in etat[k]["r"] if x[0] >= maintenant - FENETRE)
        if not etat[k]["r"]:
            del etat[k]
    return n


def confirmees(etat, noms):
    """Stations au relevé plausible : assez de mesures, extrêmes confirmés par un second relevé, voisines d'accord."""
    sortie = {}
    for k, s in etat.items():
        r = s["r"]
        if len(r) < 3 or r[-1][0] - r[0][0] < 2 * 3600 - 600:
            continue
        ts = sorted(x[1] for x in r)
        if ts[0] < -90 or ts[-1] > 56 or any(abs(b[1] - a[1]) > 14 and b[0] - a[0] < 5400 for a, b in zip(r, r[1:])):
            continue
        # L'extrême doit être approché par un autre relevé, à 4 degrés près.
        if ts[1] - ts[0] > 4 or ts[-1] - ts[-2] > 4:
            continue
        sortie[k] = {"id": k, "lat": s["lat"], "lon": s["lon"], "r": r, "tx": ts[-1], "tn": ts[0], "h": len({x[0] // 3600 for x in r}), "alt": (noms.get(k) or ["", "", None])[2]}
    return sortie


def contredite(s, toutes, cle):
    """Vrai si les voisines les plus proches, ramenées à la même altitude, disent tout autre chose."""
    proches = sorted(((distance(s, v), v) for v in toutes.values() if v is not s and abs(v["lat"] - s["lat"]) < 12), key=lambda x: x[0])[:4]
    proches = [(d, v) for d, v in proches if d < 2000]
    if len(proches) < 2:
        return True
    alt = s["alt"] or 0
    ref = statistics.median(v[cle] + 0.0065 * ((v["alt"] or 0) - alt) for _, v in proches)
    # En hiver, une cuvette froide peut s'écarter nettement de ses voisines : tolérance plus large vers le froid.
    marge = 18 if cle == "tn" else 12
    if proches[1][0] > 250:
        # Station isolée (Sibérie, déserts) : les voisines lointaines ne tranchent pas, mais il faut une longue série de relevés.
        if s["h"] < 12:
            return True
        marge += 14 if cle == "tn" else 6
    return abs(s[cle] - ref) > marge + min(6, proches[0][0] / 100)


def fiche(s, noms, v, i):
    n = noms.get(s["id"]) or [s["id"], "", None]
    rel = next(x for x in s["r"] if x[i] == v)
    return {"id": s["id"], "nom": n[0], "pays": n[1], "lat": s["lat"], "lon": s["lon"], "alt": n[2], "v": v, "le": datetime.fromtimestamp(rel[0], timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "releves": len(s["r"])}


def classement(bonnes, noms, cle, sens, n=10):
    l = []
    for s in sorted(bonnes.values(), key=lambda s: sens * s[cle]):
        # L'Antarctique, sans habitants, gagnerait presque toujours le froid.
        if s["lat"] < -60 or not (noms.get(s["id"]) or ["", ""])[1] or contredite(s, bonnes, cle):
            continue
        x = fiche(s, noms, s[cle], 1)
        # Deux lieux au plus par pays : le classement fait le tour du monde.
        if sum(y["pays"] == x["pays"] for y in l) < 2:
            l.append(x)
        if len(l) == n:
            break
    return l


def vents(bonnes, noms, n=10):
    l = []
    for s in bonnes.values():
        r = [x for x in s["r"] if x[3]]
        if not r or s["lat"] < -60 or (s["alt"] or 0) > 1500:
            continue
        m = max(r, key=lambda x: x[3])
        # Une rafale isolée, sans vent moyen ni autre rafale approchante, est une erreur de capteur ou de saisie.
        if m[3] > 160 or not m[2] or m[2] < 0.4 * m[3] or not any(x is not m and x[3] >= 0.6 * m[3] for x in r):
            continue
        l.append({**fiche(s, noms, m[3], 3), "v": round(m[3] * 1.852)})
    l.sort(key=lambda x: -x["v"])
    return [x for i, x in enumerate(l) if sum(y["pays"] == x["pays"] for y in l[:i]) < 2][:n]


def main(sortie):
    maintenant = int(time.time())
    noms = stations()
    try:
        etat = json.load(open(ETAT))
    except (OSError, ValueError):
        etat = {}
    texte = lire(RELEVES).decode("utf-8", "replace")
    ajoutes = ajouter(etat, texte, maintenant)
    json.dump(etat, open(ETAT + ".tmp", "w"), separators=(",", ":"))
    os.replace(ETAT + ".tmp", ETAT)
    bonnes = confirmees(etat, noms)
    # Heures couvertes par une station ordinaire : c'est ce qui permet de parler de « 24 heures ».
    couverture = statistics.median(s["h"] for s in bonnes.values()) if bonnes else 0
    villes = []
    for code, nom, pays in VILLES:
        s = bonnes.get(code)
        if s and maintenant - s["r"][-1][0] < 3 * 3600:
            villes.append({"id": code, "nom": nom, "pays": pays, "t": s["r"][-1][1], "tx": s["tx"], "tn": s["tn"], "heures": s["h"]})
    d = {"maj": datetime.fromtimestamp(maintenant, timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "heures": min(24, round(couverture)), "stations": len(bonnes), "source": "Aérodromes du monde (METAR), NOAA",
         "chaud": classement(bonnes, noms, "tx", -1), "froid": classement(bonnes, noms, "tn", 1), "vent": vents(bonnes, noms), "villes": villes}
    if len(etat) < 2500:
        sys.exit(f"trop peu de stations : {len(etat)}")
    json.dump(d, open(sortie, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"{ajoutes} relevés ajoutés, {len(bonnes)} stations confirmées, {d['heures']} h")


if __name__ == "__main__":
    main(sys.argv[1])
