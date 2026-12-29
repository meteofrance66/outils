import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, gzip, re, datetime as dt, urllib.request, os
from ajuster import *
MOIS = {'JANVIER':1,'FEVRIER':2,'FÉVRIER':2,'MARS':3,'AVRIL':4,'MAI':5,'JUIN':6,'JUILLET':7,'AOUT':8,'AOÛT':8,'SEPTEMBRE':9,'OCTOBRE':10,'NOVEMBRE':11,'DECEMBRE':12,'DÉCEMBRE':12}
os.makedirs('cache', exist_ok=True)
def jours_station(num, annee):
    c = f'cache/{num}-{annee}.json'
    if not os.path.exists(c):
        try:
            with urllib.request.urlopen(f'https://data.alertes-meteo.com/climato/data/stations/{num}/{annee}.json.gz', timeout=60) as r:
                j = json.loads(gzip.decompress(r.read()))
        except Exception:
            j = {'days': []}
        json.dump(j, open(c, 'w'))
    return {d['date']: d.get('rr') for d in json.load(open(c))['days']}

def entete(mots):
    t = ' '.join(m[4] for m in mots if 100 < m[1] < 140)
    m = re.search(r'du (\d+)(?:er)? (\w+) (\d{4}) à 6 h UTC au (\d+)(?:er)? (\w+)', t)
    a = int(m.group(3))
    du = dt.date(a, MOIS[m.group(2)], int(m.group(1)))
    au = dt.date(a + (1 if MOIS[m.group(5)] < du.month else 0), MOIS[m.group(5)], int(m.group(4)))
    titre = ' '.join(x[4] for x in mots if 140 < x[1] < 260 and x[0] > 150 and not re.fullmatch(r'\d+', x[4]) and x[4] != 'PERPIGNAN' and x[3] - x[1] < 20 and x[1] < 240)
    edite = next((x[4] for x in mots if re.fullmatch(r'\d\d/\d\d/\d{4}', x[4])), None)
    return du, au, edite, ' '.join(x[4] for x in mots if x[4] in ('Aiguat','sur','le','Roussillon','Catastrophe','de','des','Rennes−les−Bains','Corbières') and 140 < x[1] < 240)

def episode(f):
    mots = mots_pdf[f]['mots']
    du, au, edite, nom_mf = entete(mots)
    dates = [(du + dt.timedelta(days=k)).isoformat() for k in range((au - du).days)]
    ps, t = traiter(f, du.year)
    points = []
    for p in ps:
        lon, lat = vers(t, p['x'], p['y'])
        s = p['s'] if p['s'] and km(p['s']['lon'], p['s']['lat'], lon, lat) < 3 else None
        if s: lon, lat = s['lon'], s['lat']
        jours = None
        if s and len(dates) > 1:
            j = {}
            for a in sorted({int(d[:4]) for d in dates}): j.update(jours_station(s['num_poste'], a))
            v = [j.get(d) for d in dates]
            if all(isinstance(x, (int, float)) for x in v) and sum(v) > 0:
                # Même forme que les relevés du jour, ramenée au cumul de la carte.
                jours = [round(x * p['mm'] / sum(v), 1) for x in v]
        points.append({'nom': p['nom'], 'station': s['nom'] if s else None, 'num': s['num_poste'] if s else None, 'lat': round(lat, 4), 'lon': round(lon, 4), 'mm': p['mm'], 'jours': jours})
    return {'fichier': f, 'du': du.isoformat(), 'au': au.isoformat(), 'dates': dates, 'edite': edite, 'nom_mf': nom_mf, 'points': points}

if __name__ == '__main__':
    tout = [episode(f) for f in sorted(mots_pdf) if 'dep66' in f]
    json.dump(tout, open('episodes.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    for e in tout:
        n = sum(1 for p in e['points'] if p['jours'])
        print(e['fichier'][:24], e['du'], e['au'], len(e['dates']), 'j', e['edite'], e['nom_mf'], 'points', len(e['points']), 'avec jours', n)
