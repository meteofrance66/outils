"""Risque de tempête en France sur 3, 5, 7 et 10 jours, d'après les 50 simulations d'ensemble du CEP (ECMWF, données ouvertes CC-BY-4.0).

Risque = part des simulations où la rafale maximale atteint le seuil au moins une fois sur la période. Jours UTC, à partir du premier jour complet
du calcul (0 h : le jour même ; 12 h : le jour suivant). Maille 0,25° : le relief et les caps exposés y sont lissés."""
import json, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import eccodes as ec
import numpy as np
import requests

SOURCES = ("https://storage.googleapis.com/ecmwf-open-data", "https://data.ecmwf.int/forecasts")
SEUILS, JOURS, PERIODES, MEMBRES_MIN = (80, 100, 120), 10, (3, 5, 7, 10), 40
NORD, SUD, OUEST, EST, PAS = 51.75, 41.0, -6.0, 10.25, 0.25
I = np.rint((90 - np.arange(NORD, SUD - 0.1, -PAS)) / PAS).astype(int)
LONS = np.arange(OUEST, EST + 0.1, PAS)
S = requests.Session()


def debut(run):
    return (24 - run.hour) % 24


def echeances(run):
    """Fin de chaque tranche de rafale maximale : toutes les 3 h jusqu'à 144 h, puis toutes les 6 h."""
    d, f = debut(run), debut(run) + 24 * JOURS
    return [h for h in [*range(3, 145, 3), *range(150, f + 1, 6)] if d < h <= f]


def adresse(base, run, h):
    return f"{base}/{run:%Y%m%d}/{run:%H}z/ifs/0p25/enfo/{run:%Y%m%d%H}0000-{h}h-enfo-ef"


def lire(url, attendu=None, **k):
    for essai in range(5):
        try:
            r = S.get(url, timeout=60, **k)
            if r.status_code == 404:
                return None
            if r.status_code in (200, 206) and (attendu is None or len(r.content) == attendu):
                return r.content
            erreur = f"HTTP {r.status_code}, {len(r.content)} octets"
        except requests.RequestException as e:
            erreur = type(e).__name__
        time.sleep(2 * (essai + 1))
    raise RuntimeError(f"{url[-45:]} : {erreur}")


def index(base, run, h):
    t = lire(adresse(base, run, h) + ".index")
    return [m for m in map(json.loads, filter(str.strip, t.decode().splitlines())) if m["param"] in ("10fg", "10fg3", "10fg6")] if t else []


def dernier_run(maintenant):
    t = maintenant.replace(hour=12 if maintenant.hour >= 12 else 0, minute=0, second=0, microsecond=0)
    for i in range(4):
        run = t - timedelta(hours=12 * i)
        for base in SOURCES:
            try:
                if len(index(base, run, echeances(run)[-1])) >= MEMBRES_MIN:
                    return base, run
            except RuntimeError as e:
                print(e, file=sys.stderr)
    raise RuntimeError("aucun calcul complet")


def decoder(message, run, h):
    g = ec.codes_new_from_message(message)
    try:
        if ec.codes_get(g, "shortName") not in ("10fg", "10fg3", "10fg6", "max_i10fg", "i10fg") or (ec.codes_get(g, "Ni"), ec.codes_get(g, "Nj")) != (1440, 721) or ec.codes_get(g, "latitudeOfFirstGridPointInDegrees") != 90:
            raise RuntimeError("grille ou paramètre inattendu : " + ec.codes_get(g, "shortName"))
        if ec.codes_get(g, "dataDate") != int(f"{run:%Y%m%d}") or ec.codes_get(g, "endStep") != h or ec.codes_get(g, "units") != "m s**-1":
            raise RuntimeError("date, échéance ou unité inattendue")
        lon0 = float(ec.codes_get(g, "longitudeOfFirstGridPointInDegrees"))
        v = ec.codes_get_values(g).reshape(721, 1440)
    finally:
        ec.codes_release(g)
    v = v[np.ix_(I, np.rint((LONS - lon0) / PAS).astype(int) % 1440)] * 3.6
    if not np.isfinite(v).all() or v.min() < 0 or v.max() > 350:
        raise RuntimeError("rafale impossible")
    return v


def resumer(rafales):
    """rafales [membre, jour, lat, lon] en km/h."""
    pct = lambda x: np.rint(100 * x.mean(axis=0)).astype(int).ravel().tolist()
    periodes = []
    for n in PERIODES:
        m = rafales[:, :n].max(axis=1)
        q = lambda p: np.rint(np.percentile(m, p, axis=0)).astype(int).ravel().tolist()
        periodes.append({"jours": n, "risque": [pct(m >= s) for s in SEUILS], "mediane": q(50), "haute": q(90)})
    return periodes, [[pct(rafales[:, d] >= s) for s in SEUILS] for d in range(rafales.shape[1])]


def construire(base, run):
    d0, maxima = debut(run), {}
    with ThreadPoolExecutor(6) as pool:
        for h in echeances(run):
            ms = index(base, run, h)
            if len(ms) < MEMBRES_MIN:
                raise RuntimeError(f"échéance {h} h : {len(ms)} simulations")
            url = adresse(base, run, h) + ".grib2"
            prises = pool.map(lambda m: (m.get("number", "0"), lire(url, m["_length"], headers={"Range": f"bytes={m['_offset']}-{m['_offset'] + m['_length'] - 1}"})), ms)
            jour = (h - d0 - 1) // 24
            for n, c in prises:  # ecCodes : décodage à la suite
                if c:
                    a = maxima.setdefault(n, [None] * JOURS)
                    v = decoder(c, run, h)
                    a[jour] = v if a[jour] is None else np.maximum(a[jour], v)
                    a.append(h)
    nb = len(echeances(run))
    bons = [a[:JOURS] for a in maxima.values() if len(a) == JOURS + nb]
    if len(bons) < MEMBRES_MIN:
        raise RuntimeError(f"seulement {len(bons)} simulations complètes")
    r = np.array(bons)
    periodes, jours = resumer(r)
    j0 = run + timedelta(hours=d0)
    dates = [(j0 + timedelta(days=k)).strftime("%Y-%m-%d") for k in range(JOURS)]
    print("rafale maximale par jour, médiane des simulations :", dict(zip(dates, np.median(r.max(axis=(2, 3)), axis=0).round().tolist())))
    return {"version": 1, "run": f"{run:%Y-%m-%dT%H:00:00Z}", "fin": dates[-1], "genere": f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ}", "membres": len(bons), "seuils": SEUILS, "dates": dates,
            "grille": {"nord": NORD, "ouest": OUEST, "pas": PAS, "lignes": len(I), "colonnes": len(LONS)}, "periodes": periodes, "jours": jours}


if __name__ == "__main__":
    if sys.argv[1] == "essai":
        x = np.zeros((4, 10, 1, 1)); x[0, 0] = 100; x[1, 4] = 130; x[2, 9] = 85
        p, j = resumer(x)
        assert [q["risque"] for q in p] == [[[25], [25], [0]], [[50], [50], [25]], [[50], [50], [25]], [[75], [50], [25]]] and j[4] == [[25], [25], [25]]
        for hh in (0, 12):
            e = echeances(datetime(2026, 12, 26, hh)); d = (24 - hh) % 24
            assert e[0] == d + 3 and e[-1] == d + 240 and {(h - d - 1) // 24 for h in e} == set(range(10)), e
        print("ok"); sys.exit()
    sortie = sys.argv[1]
    base, run = dernier_run(datetime.now(timezone.utc))
    try:
        if json.load(open(sortie))["run"] == f"{run:%Y-%m-%dT%H:00:00Z}":
            print("déjà à jour", run); sys.exit()
    except (OSError, ValueError, KeyError):
        pass
    print("calcul du", run, base)
    d = construire(base, run)
    with open(sortie, "w") as f:
        json.dump(d, f, separators=(",", ":"))
