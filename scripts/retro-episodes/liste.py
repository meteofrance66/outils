"""Épisodes de froid, de neige, de chaleur et de pluie repérés dans SIM2 (voir lisez-moi de scripts/retro-episodes)."""
import json, sys, datetime as D
T = json.load(open('tmoy.json')); NG = json.load(open('neige.json'))
TE = json.load(open('tete.json')); P = json.load(open('pluie.json')); PD = json.load(open('pdeps.json'))
DEP = json.load(open('departements.json', encoding='utf-8'))
EXIST = json.load(open('existants.json'))  # [[zone,type,du,au]]
MOIS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre']
d = D.date.fromisoformat
def froid(k, seuil, pic, mini):
    jours = sorted(T); E = []; cur = []
    for j in jours:
        if T[j][k] <= seuil:
            if cur and (d(j) - d(cur[-1])).days > 2: E.append(cur); cur = []
            cur.append(j)
    if cur: E.append(cur)
    out = []
    for e in E:
        n = (d(e[-1]) - d(e[0])).days + 1
        m = min((T[j][k], j) for j in e)
        if m[0] <= pic and n >= mini: out.append((e[0], e[-1], m[1]))
    return out
def neige(k, bas, pic):
    jours = sorted(NG); E = []; cur = []
    for j in jours:
        v = NG[j][k]
        if v is not None and v >= bas:
            if cur and (d(j) - d(cur[-1])).days > 1: E.append(cur); cur = []
            cur.append(j)
    if cur: E.append(cur)
    out = []
    for e in E:
        m = max((NG[j][k], j) for j in e)
        # La veille du premier jour : la chute de neige.
        if m[0] >= pic: out.append((str(d(e[0]) - D.timedelta(1)), e[-1], m[1]))
    return out
def haut(src, k, seuil, pic, mini, trou):
    """Jours à `seuil` ou plus (trous de `trou` - 1 jours admis), au moins `mini` jours, un jour à `pic` ou plus."""
    E = []; cur = []
    for j in sorted(src):
        if src[j][k] >= seuil:
            if cur and (d(j) - d(cur[-1])).days > trou: E.append(cur); cur = []
            cur.append(j)
    if cur: E.append(cur)
    out = []
    for e in E:
        m = max((src[j][k], j) for j in e)
        if m[0] >= pic and (d(e[-1]) - d(e[0])).days + 1 >= mini: out.append((e[0], e[-1], m[1]))
    return out
def departement(du, au):
    """Département qui a le plus de carrés à 100 mm ou plus pendant l'épisode."""
    c = {}
    for j, v in PD.items():
        if du <= j <= au:
            for k, n in v.items(): c[k] = c.get(k, 0) + n
    return DEP[max(c, key=c.get)] if c else None
def chevauche(z, t, du, au): return any(x[0] == z and x[1] == t and x[2] <= au and du <= x[3] for x in EXIST)
res = []
for zone, typ, liste, nom in [
    ('france', 'froid', froid(0, 0, -4.5, 5), 'la vague de froid'),
    ('france', 'neige', neige(0, 150000, 300000), 'la neige'),
    ('po', 'froid', froid(1, 0, -4.5, 4), 'le froid'),
    ('po', 'neige', neige(2, 60, 75), 'la neige'),
    ('france', 'chaleur', haut(TE, 0, 23, 25, 3, 2), 'la canicule'),
    ('france', 'pluie', haut(P, 0, 30, 100, 1, 1), 'les pluies'),
    ('po', 'chaleur', haut(TE, 1, 23.5, 25, 3, 2), 'la canicule'),
    ('po', 'pluie', haut(P, 3, 40, 70, 1, 1), 'les pluies'),
]:
    ok = [(du, au, p) for du, au, p in liste if not chevauche(zone, typ, du, au)]
    cle = lambda p: p[:7]
    for du, au, p in ok:
        mois = f'{MOIS[int(p[5:7]) - 1]} {p[:4]}'
        if sum(1 for x in ok if cle(x[2]) == cle(p)) > 1:
            j = int(p[8:]); mois = ('début ' if j <= 10 else 'mi-' if j <= 20 else 'fin ') + mois
        nm = f"{nom} {'d’' if mois[0] in 'aeiouo' else 'de la ' if mois.startswith('mi-') else 'de '}{mois}"
        if zone == 'france' and typ == 'pluie': nm += f' ({departement(du, au)})'
        res.append({'id': f"{'po-' if zone == 'po' else ''}{typ}-{du}", 'nom': nm, 'type': typ, 'du': du, 'au': au, 'zone': zone})
json.dump(res, open(sys.argv[1], 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
print(len(res))
for r in res: print(r['zone'], r['type'], r['du'], r['au'], r['nom'])
