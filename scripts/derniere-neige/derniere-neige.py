"""Dernière neige au sol de chaque station de Météo-France (affiche « La dernière neige » de Studio Presse).

Sources : fichiers quotidiens « autres paramètres » de Météo-France (hauteur de neige), et dépôt climato local (températures, pluie).
Un capteur automatique signale souvent 1 cm sans neige : un jour ne compte que si le temps le permet et si un autre signe le confirme.
L'historique (depuis 1950) est lu une fois et gardé dans le dossier de travail ; ensuite, chaque nuit, seulement les deux dernières années.
Usage : python3 derniere-neige.py <dossier de travail> <fichier de sortie, .json> [--journal]
"""
import collections, datetime, functools, gzip, json, math, os, pickle, sys, time, urllib.request
from multiprocessing import Pool

MF = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/synchro_ftp/BASE/QUOT'
CLIMATO = '/var/www/donnees/climato/data/stations'
ORD = lambda s: datetime.date(int(s[:4]), int(s[4:6]), int(s[6:8])).toordinal()
ISO = lambda o: datetime.date.fromordinal(o).isoformat()
AN = datetime.date.today().year


def charger(nom):
    for essai in range(4):
        try:
            with urllib.request.urlopen(f'{MF}/{nom}', timeout=90) as r:
                return gzip.decompress(r.read()).decode('utf8', 'replace')
        except Exception:
            if essai == 3:
                raise
            time.sleep(3 * (essai + 1))


def noms(dep):
    # En janvier, Météo-France renomme ses fichiers l'un après l'autre : deux jeux de noms possibles.
    for a in (AN, AN - 1):
        n = [f'Q_{dep}_previous-1950-{a - 2}_autres-parametres.csv.gz', f'Q_{dep}_latest-{a - 1}-{a}_autres-parametres.csv.gz']
        try:
            for x in n:
                urllib.request.urlopen(urllib.request.Request(f'{MF}/{x}', method='HEAD'), timeout=30).close()
            return n
        except Exception:
            continue
    raise RuntimeError(f'fichiers introuvables : {dep}')


def lire_fichier(nom, dep):
    """{ id: { infos, mesures: set(jours), neige: {jour: cm}, signes: set(jours où il a neigé), sol: set(jours blancs) } }"""
    s = {}
    lignes = charger(nom).split('\n')
    h = lignes[0].strip().split(';')
    i = [h.index(x) for x in ('NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'NEIGETOTX', 'QNEIGETOTX', 'NEIGETOT06', 'QNEIGETOT06', 'NEIG', 'SOLNEIGE')]
    utiles = i[6], i[8], i[10], i[11]
    for l in lignes[1:]:
        c = l.split(';')
        if len(c) < len(h) - 1 or not any(c[k] for k in utiles):
            continue
        p, n, la, lo, al, j, x, qx, y, qy, ng, so = (c[k].strip() for k in i)
        # Qualité 2 : valeur douteuse.
        v = [float(a) for a, q in ((x, qx), (y, qy)) if a and q != '2']
        if not v and ng != '1' and so != '1':
            continue
        o = ORD(j)
        d = s.setdefault(p, {'id': p, 'mesures': set(), 'neige': {}, 'signes': set(), 'sol': set()})
        d.update(nom=n, dep=dep, lat=float(la), lon=float(lo), alt=float(al or 0))
        if v:
            d['mesures'].add(o)
            if max(v) >= 1:
                d['neige'][o] = round(max(v))
        if ng == '1':
            d['signes'].add(o)
        if so == '1':
            d['sol'].add(o)
    return s


def lire(dep):
    ancien, recent = noms(dep)
    garde = f'{sys.argv[1]}/{ancien[:-7]}.pickle'
    if os.path.exists(garde):
        with open(garde, 'rb') as f:
            s = pickle.load(f)
    else:
        s = lire_fichier(ancien, dep)
        with open(garde + '.tmp', 'wb') as f:
            pickle.dump(s, f, protocol=5)
        os.replace(garde + '.tmp', garde)
        # Fichier de l'an dernier, remplacé.
        for vieux in os.listdir(sys.argv[1]):
            if vieux.startswith(f'Q_{dep}_') and vieux != os.path.basename(garde):
                os.remove(f'{sys.argv[1]}/{vieux}')
    for p, d in lire_fichier(recent, dep).items():
        if p in s:
            for k in ('mesures', 'neige', 'signes', 'sol'):
                s[p][k] |= d[k]
            s[p].update({k: d[k] for k in ('nom', 'lat', 'lon', 'alt')})
        else:
            s[p] = d
    return [d for d in s.values() if d['mesures']]


@functools.lru_cache(maxsize=2500)
def temps_annee(poste, an):
    try:
        with gzip.open(f'{CLIMATO}/{poste}/{an}.json.gz') as g:
            return {d['date']: (d.get('tn'), d.get('tx'), d.get('rr')) for d in json.load(g).get('days', [])}
    except FileNotFoundError:
        return {}


def temps(poste, o):
    j = ISO(o)
    return temps_annee(poste, j[:4]).get(j) or (None, None, None)


def km(a, b):
    return math.hypot((a['lat'] - b['lat']) * 111, (a['lon'] - b['lon']) * 77)


def confirme(s, o, voisines):
    """Assez froid, de quoi neiger, et un autre signe : neige observée, sol blanc noté, ou neige chez une voisine pas beaucoup plus haute."""
    t = [temps(s['id'], o + k) for k in (-2, -1, 0)]
    tn = [x[0] for x in t[1:] if x[0] is not None]
    if not tn or min(tn) > 1.5 or (t[2][1] or 0) > 10:
        return False
    pluie = [x[2] for x in t if x[2] is not None]
    if o - 1 not in s['neige'] and pluie and sum(pluie) < 0.2:
        return False
    if any(o + k in s['signes'] or o + k in s['sol'] for k in (-1, 0)):
        return True
    return any(v['neige'].get(o + k, 0) >= 1 for v in voisines for k in (-1, 0, 1))


def episode(s, o):
    cm, pic = 0, o
    while o and (o in s['neige'] or o - 1 in s['neige']):
        if s['neige'].get(o, 0) >= cm:
            cm, pic = s['neige'][o], o
        o -= 1
    return cm, pic


def main():
    os.nice(15)
    debut = time.time()
    os.makedirs(sys.argv[1], exist_ok=True)
    with Pool(3) as p:
        toutes = [d for l in p.imap_unordered(lire, [f'{i:02d}' for i in range(1, 96)]) for d in l]
    print(f'lecture {time.time() - debut:.0f} s', file=sys.stderr)
    fin = max(max(d['mesures']) for d in toutes)
    # Dernier hiver entier (1er décembre au 28 février) : la station doit avoir mesuré presque tous les jours, et mesurer encore.
    f = datetime.date.fromordinal(fin)
    h = f.year if f.month >= 3 else f.year - 1
    debut_h, fin_h = datetime.date(h - 1, 12, 1).toordinal(), datetime.date(h, 2, 28).toordinal()
    sortie, rejets = [], collections.Counter()
    for s in toutes:
        m = s['mesures']
        if fin - max(m) > 12 or sum(debut_h <= o <= fin_h for o in m) < 75:
            continue
        proches = [v for v in toutes if v is not s and abs(v['lat'] - s['lat']) < 0.8 and km(s, v) < 70 and v['alt'] <= s['alt'] + 250]
        jours = sorted(s['neige'], reverse=True)
        ecartes, dernier = [], None
        for o in jours:
            if confirme(s, o, proches):
                dernier = o
                break
            ecartes.append(o)
        # Beaucoup de jours écartés et rien de récent : on ne sait plus distinguer la vraie neige des faux signaux.
        if len(ecartes) >= 15 and (not dernier or fin - dernier > 400):
            rejets['capteur'] += 1
            print('capteur', s['nom'], s['dep'], ISO(dernier) if dernier else '-', len(ecartes), file=sys.stderr)
            continue
        # Depuis cette date, il faut au moins 9 jours d'hiver sur 10 avec une mesure.
        hiver = [o for o in range((dernier or min(m)) + 1, max(m) + 1) if ISO(o)[5:7] in ('12', '01', '02')]
        if hiver and sum(o in m for o in hiver) < 0.9 * len(hiver):
            rejets['trous'] += 1
            print('trous', s['nom'], s['dep'], ISO(dernier) if dernier else '-', sum(o in m for o in hiver), len(hiver), file=sys.stderr)
            continue
        # Après cette date, un jour sans mesure où la station a noté un sol blanc, ou où une voisine avait de la neige : on ne peut pas savoir.
        depart = (dernier if dernier else min(m)) + 1
        tout_pres = [v for v in proches if km(s, v) < 40 and v['alt'] <= s['alt'] + 100]
        faux = set(ecartes)
        candidats = sorted({(o, '') for o in s['sol'] if o >= depart and o not in m} | {(o, v['id']) for v in tout_pres for o, cm in v['neige'].items() if o >= depart and cm >= 2 and o not in m and o not in faux and (o - 1 in v['neige'] or o + 1 in v['neige'])}, reverse=True)
        doute = next((x for x in candidats if not x[1] or (temps(x[1], x[0])[0] is not None and temps(x[1], x[0])[0] <= 1.5)), None)
        if doute:
            rejets['doute'] += 1
            print('doute', s['nom'], s['dep'], ISO(dernier) if dernier else '-', ISO(doute[0]), doute[1], len(candidats), file=sys.stderr)
            continue
        # L'épisode entier : on remonte tant que la neige tient ; sa plus grande hauteur et le jour où elle a été mesurée.
        cm, pic = episode(s, dernier)
        # Dernière neige de 10 cm ou plus.
        gros = next((o for o in jours if dernier and o <= dernier and s['neige'][o] >= 10 and confirme(s, o, proches)), None)
        gros_cm, gros_pic = episode(s, gros)
        sortie.append([s['id'], s['nom'], s['dep'], round(s['lat'], 3), round(s['lon'], 3), round(s['alt']), ISO(dernier) if dernier else None, cm, ISO(gros_pic) if gros else None, gros_cm, ISO(min(m))])
        if '--journal' in sys.argv:
            print('ok', s['nom'], s['dep'], round(s['alt']), sortie[-1][6:], 'écartés', len(ecartes), [ISO(x) for x in ecartes[:3]], file=sys.stderr)
    if len(sortie) < 150:
        raise SystemExit(f'{len(sortie)} stations seulement')
    sortie.sort()
    donnees = json.dumps({'fin': ISO(fin), 'maj': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'stations': sortie}, ensure_ascii=False, separators=(',', ':')).encode()
    if sys.argv[2] == '-':
        sys.stdout.buffer.write(donnees)
    else:
        tmp = sys.argv[2] + '.tmp'
        with open(tmp, 'wb') as g:
            g.write(donnees)
        os.chmod(tmp, 0o644)
        os.replace(tmp, sys.argv[2])
    print(len(sortie), 'stations', dict(rejets), 'au', ISO(fin), f'en {time.time() - debut:.0f} s', file=sys.stderr)


if __name__ == '__main__':
    main()
