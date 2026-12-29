import gzip, json, re, unicodedata, math, sys
mots_pdf = json.load(open('mots.json', encoding='utf8'))
stations = [s for s in json.load(gzip.open('stations.json.gz'))['stations'] if s['departement'] in ('66', '11', '09')]

def norm(t):
    t = unicodedata.normalize('NFD', t.replace('−', '-').replace('’', "'")).encode('ascii', 'ignore').decode().upper()
    t = re.sub(r'\bSTE?\b', lambda m: 'SAINTE' if m.group(0) == 'STE' else 'SAINT', t)
    return re.sub(r'[^A-Z]', '', t)

def groupes(mots):
    """Noms (mots non numériques voisins sur une ligne) et valeurs (nombres) d'une carte, dans le cadre de la carte."""
    dans = [m for m in mots if 190 < m[1] < 600 and 14 < m[0] < 570]
    noms, vals = [], []
    for m in sorted(dans, key=lambda m: (round(m[1]), m[0])):
        if re.fullmatch(r'\d+(\.\d+)?', m[4]) and m[3] - m[1] < 12:
            vals.append(m)
        elif m[4] not in ('PERPIGNAN', 'Aiguat', 'sur', 'le', 'Roussillon', 'Catastrophe', 'de', 'des', 'Corbieres', 'Corbières') and not (m[4] == '66'):
            if noms and abs(noms[-1][1] - m[1]) < 1 and -1 <= m[0] - noms[-1][2] < 3:
                a = noms[-1]
                noms[-1] = [a[0], a[1], m[2], m[3], a[4] + ' ' + m[4]]
            else:
                noms.append(list(m))
    return noms, vals

def paires(noms, vals):
    """Chaque valeur, avec le nom écrit juste au-dessus (s'il y en a un)."""
    res = []
    for v in vals:
        cx = (v[0] + v[2]) / 2
        nom = None
        for n in noms:
            if -3 <= v[1] - n[3] <= 4 and n[0] - 4 <= cx <= n[2] + 4:
                nom = n[4]
        if nom is not None:
            nom = re.sub(r'\*\d?', '', nom).strip() or None
        if nom == 'fictif':
            continue
        res.append({'nom': nom, 'mm': round(float(v[4])), 'x': cx, 'y': v[1] - 0.5})
    return res

if __name__ == '__main__':
    f = sys.argv[1]
    noms, vals = groupes(mots_pdf[f]['mots'])
    for p in paires(noms, vals):
        cands = [s['nom'] for s in stations if p['nom'] and norm(s['nom']).startswith(norm(p['nom']))]
        print(p['nom'], p['mm'], round(p['x']), round(p['y']), cands[:6])
