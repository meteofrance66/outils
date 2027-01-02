#!/usr/bin/env python3
"""
Communes où les pneus hiver ou les chaînes sont obligatoires du 1er novembre au 31 mars (loi montagne, décret n° 2020-1264 du
16 octobre 2020) : le fichier public/geo/loi-montagne.json que lit la carte « Pneus hiver ou chaînes obligatoires » du Studio.

Sources officielles :
  - Sécurité routière, liste des communes soumises à l'obligation d'équipements hivernaux (tableur du 22 octobre 2022) : 4 173
    communes de 34 départements, avec toute la commune (1) ou une partie seulement (5), et le bilan des 48 départements consultés ;
  - les arrêtés préfectoraux publiés depuis sur la page « Équipements hivernaux : départements et communes » de la Sécurité routière.
    Ils remplacent le tableur pour leur département : Vaucluse (arrêté du 17 octobre 2022) et Isère (arrêté n° 38-2026-01-12-00005
    du 7 janvier 2026). Ce sont des scans : leurs listes sont recopiées plus bas, telles qu'elles sont écrites ;
  - INSEE, code officiel géographique au 1er janvier 2026 (événements sur les communes) : les communes fusionnées depuis ;
  - API Découpage administratif de l'État (geo.api.gouv.fr, contours IGN Admin Express) : contours des communes et des anciennes
    communes devenues déléguées.

Une commune fusionnée depuis la liste garde sa zone : le contour de l'ancienne commune (commune déléguée) quand il existe. Sinon la
commune d'aujourd'hui compte en entier si toutes ses anciennes communes étaient sur la liste, et « une partie de la commune » si
seules certaines l'étaient. Les communes de chaque département sont réunies en zones (toute la commune, une partie), simplifiées à une
centaine de mètres près.

Le script vérifie ses décomptes (tableur : 4 173 lignes, 4 017 communes entières, 156 en partie, 34 départements ; arrêtés : toutes les
communes recopiées retrouvées). Sinon il finit en erreur sans rien écrire.

Usage : python -I construire.py CACHE SORTIE
  CACHE   dossier des téléchargements, gardés d'une exécution à l'autre
  SORTIE  public/geo/loi-montagne.json
"""
import csv
import difflib
import datetime as dt
import json
import pathlib
import re
import sys
import unicodedata
import urllib.request
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict

from shapely.geometry import MultiPolygon, Polygon, mapping, shape
from shapely.ops import unary_union

sys.stdout.reconfigure(encoding='utf-8')
sys.stderr.reconfigure(encoding='utf-8')

SR = 'https://www.securite-routiere.gouv.fr/sites/default/files'
TABLEUR = f'{SR}/2022-10/221022_liste_communes_equipements_hivernaux.xlsx'
PAGE_SR = 'https://www.securite-routiere.gouv.fr/equipements-hivernaux-departements-et-communes'
COG = 'https://www.insee.fr/fr/statistiques/fichier/8740222'
MOUVEMENTS = f'{COG}/v_mvt_commune_2026.csv'
GEO = 'https://geo.api.gouv.fr'
AGENT = {'User-Agent': 'Mozilla/5.0'}
# Tolérance de la simplification des zones (degrés) : ~100 m.
TOLERANCE = 0.0012

# Erreur du tableur : le code postal d'Angoustrine-Villeneuve-des-Escaldes à la place de son code INSEE.
CODES_CORRIGES = {'66760': '66005'}

# Arrêtés publiés après le tableur, recopiés des scans (les noms tels qu'écrits dans l'arrêté).
ARRETES = {
    '38': {
        'arrete': 'arrêté n° 38-2026-01-12-00005 du 7 janvier 2026',
        'date': '2026-01-07',
        'fichier': f'{SR}/2026-03/2026_ap_pneuhiver_038.pdf',
        'toute': """Les Adrets, Allemond, Allevard, Ambel, Auris, Avignonet, Beaufin, Besse-en-Oisans, Bilieu, Le Bourg-d'Oisans, Chamrousse,
            Chantepérier, La Chapelle-du-Bard, Charavines, Château-Bernard, Châtelus, Chichilianne, Chirens, Cholonge, Choranche,
            Clavans-en-Haut-Oisans, Clelles, Saint-Martin-de-la-Cluze, Cognet, La Combe-de-Lancey, Cornillon-en-Trièves, Corps,
            Corrençon-en-Vercors, Les Côtes-de-Corps, Engins, Entraigues, Entre-deux-Guiers, Le Haut-Bréda, Le Freney-d'Oisans, La Garde,
            Gresse-en-Vercors, Huez, Hurtières, Laffrey, Lalley, Lans-en-Vercors, Laval-en-Belledonne, Lavaldens, Lavars, Livet-et-Gavet,
            Malleval-en-Vercors, Marcieu, Massieu, Mayres-Savel, Autrans-Méaudre en Vercors, Mens, Merlas, Miribel-Lanchâtre,
            Miribel-les-Échelles, Mizoën, Monestier-d'Ambel, Monestier-de-Clermont, Le Monestier-du-Percy, Montaud, Les Deux Alpes,
            Monteynard, Montferrat, Mont-Saint-Martin, La Morte, La Motte-d'Aveillans, La Motte-Saint-Martin, Le Moutaret, La Mure,
            Nantes-en-ratier, Notre-Dame-de-Commiers, Notre-Dame-de-Mésage, Notre-Dame-de-Vaulx, Oris-en-Rattier, Ornon, Oulles,
            Oz-en-Oisans, Pellafol, Percy, Pierre-Châtel, Ponsonnas, Prébois, Presles, Proveysieux, Prunières, Quaix-en-Chartreuse,
            Quet-en-Beaumont, Rencurel, Revel, Roissard, Sainte-Agnès, Saint-Andéol, Saint-Arey, Saint-Aupre,
            Saint-Barthélemy-de-Séchilienne, Saint-Baudille-et-Pipet, Saint-Bueil, Saint-Christophe-en-Oisans,
            Saint-Christophe-sur-Guiers, Saint-Étienne-de-Crossey, Saint-Geoire-en-Valdaine, Saint-Guillaume, Plateau-des-Petites-Roches,
            Saint-Honoré, Saint-Jean-de-Vaulx, Saint-Jean-d'Hérans, Saint-Jean-le-Vieux, Saint-Joseph-de-Rivière, La Sure en Chartreuse,
            Saint-Laurent-du-Pont, Saint-Laurent-en-Beaumont, Sainte-Luce, Sainte-Marie-du-Mont, Saint-Martin-de-Clelles,
            Saint-Maurice-en-Trièves, Saint-Michel-en-Beaumont, Saint-Michel-les-Portes, Saint-Mury-Monteymond, Saint-Nicolas-de-Macherin,
            Saint-Nizier-du-Moucherotte, Saint-Paul-lès-Monestier, Crêts en Belledonne, Saint-Pierre-de-Chartreuse,
            Saint-Pierre-de-Méaroz, Saint-Pierre-de-Mésage, Saint-Pierre-d'Entremont, Châtel-en-Trièves, Saint-Sulpice-des-Rivoires,
            Saint-Théoffrey, La Salette-Fallavaux, La Salle-en-Beaumont, Le Sappey-en-Chartreuse, Sarcenas, Séchilienne, Siévoz, Sinard,
            Sousville, Susville, Theys, Treffort, Tréminis, Valbonnais, La Valette, Valjouffrey, Vaujany, Velanne, Villard-de-Lans,
            Villard-Notre-Dame, Villard-Reculas, Villard-Reymond, Villard-Saint-Christophe, Voissant""",
        # « À celles-ci, s'ajoutent les communes suivantes sur les axes définis » (« Saint-Gervais et Rovon » : les deux communes).
        'partie': """Champ-sur-Drac, Corenc, Fontanil-Cornillon, La Buisse, Le Gua, Saint-Egrève, Saint-Georges de Commiers,
            Saint-Martin-d'Uriage, Vaulnaveys-le-Haut, Veurey-Voroize, Voreppe, Cognin-les-Gorges, Saint-Gervais, Rovon, Bernin,
            La Flachère, Chapareillan, Villard-Bonnot, Domène, Claix, Varces-Allières-et-Risset""",
    },
    '84': {
        'arrete': 'arrêté du 17 octobre 2022',
        'date': '2022-10-17',
        'fichier': f'{SR}/2022-11/84_ap.pdf',
        'toute': 'AUREL, LAGARDE D’APT, MONIEUX, SAINT-CHRISTOL, SAINT-TRINIT, SAULT',
        # Article 2 : seuls l'axe principal d'accès au Mont-Ventoux, la RD 974 et les voies de la station du Mont Serein.
        'partie': 'BEAUMONT-DU-VENTOUX, BEDOIN, MALAUCENE',
    },
}
# Noms de l'arrêté de l'Isère écrits autrement dans le code officiel géographique.
NOMS_ISERE = {'besse en oisans': 'besse', 'oz en oisans': 'oz', 'percy': 'le percy', 'le monestier du percy': 'monestier du percy'}


def telecharger(url: str, chemin: pathlib.Path) -> pathlib.Path:
    if not chemin.exists():
        chemin.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=120) as r:
            chemin.write_bytes(r.read())
    return chemin


def json_de(url: str, chemin: pathlib.Path):
    return json.loads(telecharger(url, chemin).read_text(encoding='utf-8'))


def cle(nom: str) -> str:
    """Nom sans accents, sans ponctuation ni article collé : « Saint-Georges de Commiers » = « SAINT GEORGES DE COMMIERS »."""
    s = unicodedata.normalize('NFD', nom.replace('’', "'").replace('œ', 'oe').replace('Œ', 'OE')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


# ---------- Tableur de la Sécurité routière (xlsx lu sans bibliothèque) ----------

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}


def feuilles_xlsx(chemin: pathlib.Path) -> dict[str, list[list[str | None]]]:
    z = zipfile.ZipFile(chemin)
    partages = [''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS)]
    liens = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    sortie = {}
    for f in ET.fromstring(z.read('xl/workbook.xml')).find('m:sheets', NS):
        cible = liens[f.get('{%s}id' % NS['r'])].lstrip('/')
        lignes = []
        for row in ET.fromstring(z.read(cible if cible.startswith('xl/') else 'xl/' + cible)).iter('{%s}row' % NS['m']):
            vals = {}
            for c in row.findall('m:c', NS):
                v = c.find('m:v', NS)
                col = sum((ord(ch) - 64) * 26 ** i for i, ch in enumerate(reversed(re.match(r'[A-Z]+', c.get('r')).group(0)))) - 1
                vals[col] = partages[int(v.text)] if c.get('t') == 's' and v is not None else (v.text if v is not None else None)
            if vals:
                lignes.append([vals.get(i) for i in range(max(vals) + 1)])
        sortie[f.get('name')] = lignes
    return sortie


def dates_bilan(cellules: list) -> list[str]:
    """Dates d'arrêté d'une ligne du bilan : nombre de jours (Excel) ou « 05/07/21 + 20/09/21 », « 04/10/2021\n10/10/2022 »."""
    dates = []
    for c in cellules:
        if not c:
            continue
        if re.fullmatch(r'\d{5}(\.0)?', c):
            dates.append((dt.date(1899, 12, 30) + dt.timedelta(days=int(float(c)))).isoformat())
            continue
        for j, m, a in re.findall(r'(\d{1,2})/(\d{1,2})/(\d{2,4})', c):
            dates.append(dt.date(int(a) + (2000 if len(a) == 2 else 0), int(m), int(j)).isoformat())
    return sorted(dates)


def liste_tableur(cache: pathlib.Path) -> tuple[dict[str, int], dict[str, list[str]]]:
    f = feuilles_xlsx(telecharger(TABLEUR, cache / 'liste-communes-2022.xlsx'))
    lignes = [l for l in f['liste communes'][1:] if l and l[1]]
    types = Counter(l[2] for l in lignes)
    deps = {l[1][:2] for l in lignes}
    if len(lignes) != 4173 or types != Counter({'1': 4017, '5': 156}) or len(deps) != 34:
        sys.exit(f'Tableur inattendu : {len(lignes)} lignes, {dict(types)}, {len(deps)} départements (attendu 4 173, 4 017 + 156, 34).')
    communes = {}
    for nom, code, t, *_ in lignes:
        code = CODES_CORRIGES.get(code, code)
        if code in communes:
            sys.exit(f'Code en double dans le tableur : {code} {nom}')
        communes[code] = int(t)
    # Bilan : les départements consultés, avec ou sans communes, et la date de leur(s) arrêté(s).
    bilan = {}
    for l in f['bilan par massif'][1:]:
        if l and len(l) > 2 and l[1] and l[2] and l[2].lower().startswith('oui'):
            bilan[l[1].strip()] = dates_bilan(l[2:4])
    return communes, bilan


def departements_insee(cache: pathlib.Path) -> tuple[dict[str, str], Counter]:
    """Nom → code des départements, et nombre de communes de chaque département (INSEE, au 1er janvier 2026)."""
    noms = {}
    with open(telecharger(f'{COG}/v_departement_2026.csv', cache / 'v_departement_2026.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            noms[cle(r['LIBELLE'])] = r['DEP']
    nb = Counter()
    with open(telecharger(f'{COG}/v_commune_2026.csv', cache / 'v_commune_2026.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['TYPECOM'] == 'COM' and r['DEP']:
                nb[r['DEP']] += 1
    return noms, nb


# ---------- Géographie : communes d'aujourd'hui, anciennes communes, fusions ----------

def communes_actuelles(cache: pathlib.Path, dep: str):
    return json_de(f'{GEO}/departements/{dep}/communes?format=geojson&geometry=contour&fields=code,nom', cache / 'contours' / f'{dep}.json')['features']


def deleguees(cache: pathlib.Path, dep: str):
    return json_de(f'{GEO}/communes_associees_deleguees?codeDepartement={dep}&format=geojson&geometry=contour', cache / 'contours' / f'deleguees-{dep}.json')['features']


def fusions_depuis(cache: pathlib.Path, depuis: str) -> dict[str, str]:
    """Ancienne commune → commune d'aujourd'hui, pour les fusions à partir de `depuis` (AAAA-MM-JJ), en suivant les fusions successives."""
    vers = {}
    with open(telecharger(MOUVEMENTS, cache / 'v_mvt_commune_2026.csv'), encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r['DATE_EFF'] >= depuis and r['TYPECOM_AV'] == 'COM' and r['TYPECOM_AP'] == 'COM' and r['COM_AV'] != r['COM_AP'] and r['MOD'] in {'31', '32', '33', '34'}:
                vers[r['COM_AV']] = r['COM_AP']
    def suivre(c):
        vus = set()
        while c in vers and c not in vus:
            vus.add(c)
            c = vers[c]
        return c
    return {c: suivre(c) for c in vers}


# ---------- Construction ----------

def zones(geoms: list) -> list:
    """Réunit des contours, simplifie, et rend des anneaux [lon, lat] en millièmes de degré, codés en écarts."""
    if not geoms:
        return []
    g = unary_union([x.buffer(0) for x in geoms]).simplify(TOLERANCE, preserve_topology=True)
    polys = [g] if isinstance(g, Polygon) else list(g.geoms) if isinstance(g, MultiPolygon) else [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon)]
    sortie = []
    for p in polys:
        if p.area < 1e-7:
            continue
        anneaux = []
        for anneau in [p.exterior, *p.interiors]:
            pts = [(round(x * 1000), round(y * 1000)) for x, y in anneau.coords]
            propres = [pts[0]] + [q for a, q in zip(pts, pts[1:]) if q != a]
            if len(propres) < 4:
                continue
            code = [propres[0][0], propres[0][1]]
            for a, q in zip(propres, propres[1:]):
                code += [q[0] - a[0], q[1] - a[1]]
            anneaux.append(code)
        if anneaux:
            sortie.append(anneaux)
    return sortie


def main():
    cache, sortie = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    cache.mkdir(parents=True, exist_ok=True)
    liste, bilan = liste_tableur(cache)
    noms_dep, nb_communes = departements_insee(cache)
    arretes_dep = {}
    for nom, dates in bilan.items():
        code = noms_dep.get(cle(nom))
        if not code or not dates:
            sys.exit(f'Bilan : département « {nom} » sans code ou sans date ({dates}).')
        arretes_dep[code] = dates[-1]
    if len(arretes_dep) != 48:
        sys.exit(f'Bilan : {len(arretes_dep)} départements consultés au lieu de 48.')
    # Les communes sans code d'aujourd'hui : fusions depuis 2021 (les arrêtés datent de 2021 et 2022).
    fusions = fusions_depuis(cache, '2021-01-01')
    deps = sorted({c[:2] for c in liste})

    actuelles: dict[str, dict] = {}
    anciennes: dict[str, dict] = {}
    for d in deps:
        for f in communes_actuelles(cache, d):
            actuelles[f['properties']['code']] = f
        for f in deleguees(cache, d):
            anciennes[f['properties']['code']] = f

    # Arrêtés plus récents que le tableur : ils remplacent sa liste pour leur département.
    par_nom = defaultdict(list)
    for code, f in actuelles.items():
        par_nom[(code[:2], cle(f['properties']['nom']))].append(code)
    sources_dep = {}
    for dep, a in ARRETES.items():
        for code in [c for c in liste if c[:2] == dep]:
            del liste[code]
        manquants = []
        for t, champ in ((1, 'toute'), (5, 'partie')):
            noms = [n.strip() for n in a[champ].split(',') if n.strip()]
            for nom in noms:
                k = cle(nom)
                k = NOMS_ISERE.get(k, k) if dep == '38' else k
                codes = par_nom.get((dep, k), [])
                if len(codes) != 1:
                    proches = difflib.get_close_matches(k, [n for (d, n) in par_nom if d == dep], 3, 0.6)
                    manquants.append(f'« {nom} » ({codes or "absent"} ; proches : {proches})')
                    continue
                if codes[0] in liste:
                    sys.exit(f'{dep} : « {nom} » recopiée deux fois.')
                liste[codes[0]] = t
        if manquants:
            sys.exit(f'{dep} : noms introuvables ou ambigus dans les communes d\'aujourd\'hui :\n  ' + '\n  '.join(manquants))
        sources_dep[dep] = f"{a['arrete']} ({a['fichier']})"
        print(f"{dep} : {sum(1 for c, t in liste.items() if c[:2] == dep and t == 1)} communes entières, {sum(1 for c, t in liste.items() if c[:2] == dep and t == 5)} en partie ({a['arrete']})")

    # Chaque commune de la liste : son contour (commune d'aujourd'hui, ou ancienne commune) et son type.
    morceaux: dict[str, dict[int, list]] = defaultdict(lambda: defaultdict(list))
    communes_sortie: dict[str, list] = {}
    absorbees = defaultdict(list)
    for ancienne, nouvelle in fusions.items():
        absorbees[nouvelle].append(ancienne)
    traitees = set()
    for code, t in sorted(liste.items()):
        nouvelle = code if code in actuelles else fusions.get(code)
        if nouvelle not in actuelles:
            sys.exit(f'Commune {code} introuvable, ni aujourd\'hui ni dans les fusions.')
        if nouvelle in traitees:
            continue
        traitees.add(nouvelle)
        # Toutes les anciennes communes réunies depuis dans la commune d'aujourd'hui, et celles de la liste.
        parties = sorted({nouvelle, *absorbees.get(nouvelle, [])})
        listees = {p: liste[p] for p in parties if p in liste}
        dep = nouvelle[:2]
        nom = actuelles[nouvelle]['properties']['nom']
        if len(parties) == 1 or (len(listees) == len(parties) and len(set(listees.values())) == 1):
            tt = next(iter(listees.values()))
            morceaux[dep][tt].append(shape(actuelles[nouvelle]['geometry']))
            communes_sortie[nouvelle] = [nouvelle, nom, tt]
            continue
        # Fusion partielle : le contour de chaque ancienne commune listée, s'il existe ; sinon la commune compte « en partie ».
        if all(p in anciennes for p in listees):
            for p, tt in listees.items():
                morceaux[dep][tt].append(shape(anciennes[p]['geometry']))
            tt = 1 if len(listees) == len(parties) and all(v == 1 for v in listees.values()) else 5
        else:
            morceaux[dep][5].append(shape(actuelles[nouvelle]['geometry']))
            tt = 5
        communes_sortie[nouvelle] = [nouvelle, nom, tt]
        detail = ', '.join(p if p in liste else f'{p} (hors liste)' for p in parties)
        print(f"  fusion : {nouvelle} {nom} ← {detail} → {'toute la commune' if tt == 1 else 'une partie'}")

    zones_sortie = []
    departements = {}
    for dep in sorted(morceaux):
        entieres = morceaux[dep][1]
        zone1 = unary_union([g.buffer(0) for g in entieres]) if entieres else None
        partielles = [g.buffer(0) for g in morceaux[dep][5]]
        # Une partie de la commune : hors des zones entières (Poligny autour de Vaux-sur-Poligny).
        zone5 = unary_union(partielles).difference(zone1) if partielles and zone1 is not None else unary_union(partielles) if partielles else None
        for t, z in ((1, zone1), (5, zone5)):
            if z is not None and not z.is_empty:
                for anneaux in zones([z]):
                    zones_sortie.append({'dep': dep, 't': t, 'a': anneaux})
        n = Counter(v[2] for v in communes_sortie.values() if v[0][:2] == dep)
        departements[dep] = {'toute': n[1], 'partie': n[5]}
    # Tous les départements consultés (les 14 sans commune retenue compris) : date du dernier arrêté, nombre de communes (INSEE).
    for dep, date in arretes_dep.items():
        departements.setdefault(dep, {'toute': 0, 'partie': 0})
        departements[dep]['arrete'] = ARRETES[dep]['date'] if dep in ARRETES else date
        if dep in ARRETES:
            departements[dep]['numero'] = ARRETES[dep]['arrete']
    if set(departements) - set(arretes_dep):
        sys.exit(f'Communes dans des départements absents du bilan : {sorted(set(departements) - set(arretes_dep))}')

    total = Counter(v[2] for v in communes_sortie.values())
    resultat = {
        'maj': dt.date.today().isoformat(),
        'sources': {
            'liste': f'Sécurité routière, liste des communes soumises à l’obligation d’équipements hivernaux (22 octobre 2022) : {TABLEUR}',
            'arretes': {d: s for d, s in sources_dep.items()},
            'page': PAGE_SR,
            'fusions': f'INSEE, code officiel géographique au 1er janvier 2026 : {MOUVEMENTS}',
            'contours': 'API Découpage administratif (geo.api.gouv.fr), contours IGN Admin Express',
        },
        'consultes': len(bilan),
        'departements': dict(sorted(departements.items())),
        # Nombre de communes de chaque département (INSEE, 1er janvier 2026), pour « 48 communes sur 226 ».
        'communesDep': dict(sorted(nb_communes.items())),
        'communes': sorted(communes_sortie.values()),
        'zones': zones_sortie,
    }
    texte = json.dumps(resultat, ensure_ascii=False, separators=(',', ':'))
    with open(sortie, 'w', encoding='utf8', newline='\n') as f:  # fins de ligne Unix, même sous Windows
        f.write(texte)
    avec = sum(1 for d in departements.values() if d['toute'] + d['partie'])
    print(f"{len(communes_sortie)} communes d'aujourd'hui ({total[1]} entières, {total[5]} en partie), {avec} départements sur {len(departements)} consultés, "
          f"{len(zones_sortie)} zones, {sum(len(r) // 2 for z in zones_sortie for r in z['a'])} points, {len(texte) / 1e6:.2f} Mo → {sortie}")


if __name__ == '__main__':
    main()
