import json, math, re, difflib
import numpy as np
from extraire import mots_pdf, stations, norm, groupes, paires

def merc(lat): return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))

def candidats(nom, annee):
    if not nom: return []
    n = norm(nom)
    c = [s for s in stations if norm(s['nom']).startswith(n)]
    if not c:
        c = [s for s in stations if difflib.SequenceMatcher(None, norm(s['nom'])[:len(n) + 2], n).ratio() > 0.85]
    avec = [s for s in c if annee in (s.get('years') or [])]
    return avec or c

def ajuster(pts):
    """pts : [(x, y, lon, lat)] → lon = a x + b ; merc(lat) = c y + d."""
    X = np.array([[p[0], 1] for p in pts]); Y = np.array([[p[1], 1] for p in pts])
    a = np.linalg.lstsq(X, np.array([p[2] for p in pts]), rcond=None)[0]
    c = np.linalg.lstsq(Y, np.array([merc(p[3]) for p in pts]), rcond=None)[0]
    return a, c

def vers(t, x, y):
    a, c = t
    lon = a[0] * x + a[1]
    m = c[0] * y + c[1]
    return lon, math.degrees(2 * math.atan(math.exp(m)) - math.pi / 2)

COMMUN = (np.array([0.00281, 1.592]), np.array([-4.94e-05, 0.8446]))

def km(lon1, lat1, lon2, lat2): return math.hypot((lon1 - lon2) * math.cos(math.radians(lat1)), lat1 - lat2) * 111

def traiter(f, annee, t0=None):
    noms, vals = groupes(mots_pdf[f]['mots'])
    ps = paires(noms, vals)
    for p in ps: p['c'] = candidats(p['nom'], annee)
    # Départ : la transformation commune, sinon les noms à un seul lieu.
    t = t0
    if t is None and len([p for p in ps if p['c']]) >= 6:
        pts = [(p['x'], p['y'], np.mean([s['lon'] for s in p['c']]), np.mean([s['lat'] for s in p['c']])) for p in ps if p['c'] and max(km(s['lon'], s['lat'], p['c'][0]['lon'], p['c'][0]['lat']) for s in p['c']) < 5]
        t = ajuster(pts)
    if t is None:
        t = COMMUN
    for _ in range(3):
        pts = []
        for p in ps:
            lon, lat = vers(t, p['x'], p['y'])
            p['s'] = min(p['c'], key=lambda s: km(s['lon'], s['lat'], lon, lat)) if p['c'] else None
            if p['s'] and km(p['s']['lon'], p['s']['lat'], lon, lat) < 8: pts.append((p['x'], p['y'], p['s']['lon'], p['s']['lat']))
        if len(pts) >= 6: t = ajuster(pts)
    return ps, t
