import sys, os, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extraire import norm
E = json.load(open('episodes.json', encoding='utf8'))
NOMS = [  # préfixe du nom écrit sur la carte (normalisé) → nom affiché
 ('LAROQUEDESALBERES', 'Laroque-des-Albères'),
 ('REYNES', 'Reynès'),
 ('ELNE', 'Elne'),
 ('RIASIRACH', 'Ria-Sirach'),
 ('CASTELNOU', 'Castelnou'),
 ('CAMPOUSSY', 'Campoussy'),
 ('SAINTFELIUDAMONT', 'Saint-Féliu-d’Amont'),
 ('BESSEDEDES', 'Bessède-de-Sault'),
 ('MERIAL', 'Mérial'),
 ('PRATSDEMOLLOLAPRESTE', 'Prats-de-Mollo-la-Preste'), ('AMELIE', 'Amélie-les-Bains'), ('ARGELES', 'Argelès-sur-Mer'), ('ARLES', 'Arles-sur-Tech'),
 ('ASCOU', 'Ascou'), ('BAILLESTAVY', 'Baillestavy'), ('BANYULS', 'Banyuls-sur-Mer'), ('BELCAIRE', 'Belcaire'), ('BELESTA', 'Bélesta'),
 ('BOULEDAMONT', 'Boule-d’Amont'), ('BOURGMADAME', 'Bourg-Madame'), ('BROUILLA', 'Brouilla'), ('BUGARACH', 'Bugarach'), ('CAIXAS', 'Caixas'),
 ('CANET', 'Canet-en-Roussillon'), ('CANOHES', 'Canohès'), ('CARCANIE', 'Carcanières'), ('CASSAGNES', 'Cassagnes'), ('CATLLAR', 'Catllar'),
 ('CAUDIES', 'Caudiès-de-Fenouillèdes'), ('CERBE', 'Cerbère'), ('CERET', 'Céret'), ('CODALET', 'Codalet'), ('CORBERE', 'Corbère-les-Cabanes'),
 ('CORSAVY', 'Corsavy'), ('CUCUGNAN', 'Cucugnan'), ('DORRES', 'Dorres'), ('ESPEZEL', 'Espezel'), ('ESTAGEL', 'Estagel'), ('EUS', 'Eus'),
 ('FILLOLS', 'Fillols'), ('FITOU', 'Fitou'), ('FORMIGUE', 'Formiguères'), ('FOURTOU', 'Fourtou'), ('GINCLA', 'Gincla'), ('GRANES', 'Granès'),
 ('ILLESUR', 'Ille-sur-Têt'), ('JOUCOU', 'Joucou'), ('LABASTIDE', 'La Bastide'), ('LAMANERE', 'Lamanère'), ('LATOURB', 'Latour-Bas-Elne'),
 ('LATOURDEF', 'Latour-de-France'), ('LALLAU', 'La Llau'), ('LEBARCARES', 'Le Barcarès'), ('LEBOULO', 'Le Boulou'), ('LEPERTH', 'Le Perthus'),
 ('LETECH', 'Le Tech'), ('LESCORTALETS', 'Les Cortalets'), ('LLAURO', 'Llauro'), ('MAURY', 'Maury'), ('MERENS', 'Mérens-les-Vals'), ('MILLAS', 'Millas'),
 ('MONTAURIOL', 'Montauriol'), ('MONTFERRER', 'Montferrer'), ('MONTFERR', 'Montferrier'), ('MONTLOUIS', 'Mont-Louis'), ('MOSSET', 'Mosset'),
 ('NEOULOS', 'Pic Néoulous'), ('ODEILLO', 'Odeillo'), ('OLETTE', 'Olette'), ('OPOUL', 'Opoul-Périllos'), ('ORLU', 'Orlu'), ('PASSA', 'Passa'),
 ('PERILLOS', 'Périllos'), ('PERPIGNAN', 'Perpignan'), ('PORTEP', 'Porté-Puymorens'), ('PORTVENDRE', 'Port-Vendres'), ('PRADES', 'Prades'),
 ('PRATSDEMOLLO', 'Prats-de-Mollo'), ('PY', 'Py'), ('RAILLEU', 'Railleu'), ('RIVESALTES', 'Rivesaltes'), ('RODES', 'Rodès'),
 ('ROQUEFORTDES', 'Roquefort-de-Sault'), ('ROUFFIAC', 'Rouffiac-des-Corbières'), ('SAINTLAURENT', 'Saint-Laurent-de-Cerdans'),
 ('SAINTPA', 'Saint-Paul-de-Fenouillet'), ('SALSES', 'Salses-le-Château'), ('SANSA', 'Sansa'), ('SAUTO', 'Sauto'), ('SERDINYA', 'Serdinya'),
 ('SERRALON', 'Serralongue'), ('SOURNIA', 'Sournia'), ('SAINTELEOCADIE', 'Sainte-Léocadie'), ('SAINTLO', 'Saint-Louis-et-Parahou'),
 ('SAINTMA', 'Saint-Marsal'), ('TARGASSO', 'Targassonne'), ('TAULIS', 'Taulis'), ('TAURINYA', 'Taurinya'), ('TAUTAVEL', 'Tautavel'),
 ('THUIR', 'Thuir'), ('TORREILLES', 'Torreilles'), ('TRESSERRE', 'Tresserre'), ('TROUILLAS', 'Trouillas'), ('TUCHAN', 'Tuchan'),
 ('VALCEBOLLERE', 'Valcebollère'), ('VALMANYA', 'Valmanya'), ('VALMY', 'Valmy'), ('VERNET', 'Vernet-les-Bains'), ('VILLEFRANCHE', 'Villefranche-de-Conflent'),
 ('VILLELONGUE', 'Villelongue-dels-Monts'), ('VILLENEUVE', 'Villeneuve'), ('VINCA', 'Vinça'), ('VINGRAU', 'Vingrau'), ('VIVES', 'Vivès'),
 ('LHOSPITALET', 'L’Hospitalet-près-l’Andorre'),
]
def affiche(n):
    if not n: return None
    k = norm(n)
    if k.startswith('MONTESCOT'): return None  # deux noms collés : on ne sait pas lequel porte la valeur
    for p, nom in NOMS:
        if k.startswith(p): return nom
    raise SystemExit(f'nom inconnu : {n}')

INFOS = {
 1915: ('pe-1915', 'les pluies d’octobre 1915'), 1940: ('pe-1940', 'l’Aïguat d’octobre 1940'), 1959: ('pe-1959', 'les pluies d’octobre 1959'),
 1961: ('pe-1961', 'les pluies de novembre 1961'), 1982: ('pe-1982', 'les pluies de novembre 1982'), 1986: ('pe-1986', 'les pluies d’octobre 1986'),
 1987: ('pe-1987', 'les pluies d’octobre 1987'), 1992: ('pe-1992', 'les pluies du 26 septembre 1992'), 1999: ('pe-1999', 'les pluies de novembre 1999'),
 2002: ('pe-2002', 'l’orage du 24 août 2002'), 2003: ('pe-2003', 'les pluies d’octobre 2003'), 2008: ('pe-2008', 'les pluies de décembre 2008'),
 2010: ('pe-2010', 'les pluies d’octobre 2010'), 2014: ('pe-2014', 'les pluies de fin novembre 2014'), 2020: ('pe-2020', 'la tempête Gloria'),
}
# Aïguat : les cartes de chaque jour donnent les pluies jour par jour.
jours40 = {}
for x in E:
    if x['fichier'].startswith('1940_10_') and '_1J_' in x['fichier']:
        for p in x['points']:
            cle = p['num'] or affiche(p['nom'])
            jours40.setdefault(cle, {})[x['du']] = p['mm']

G = json.load(open('C:/Users/franc/Downloads/github/outils/public/geo/departements.geojson', encoding='utf8'))
po = next(f for f in G['features'] if str(f['properties'].get('code')) == '66')['geometry']
anneaux = [r for poly in (po['coordinates'] if po['type'] == 'MultiPolygon' else [po['coordinates']]) for r in poly[:1]]
def dans66(lat, lon):
    d = False
    for r in anneaux:
        for i in range(len(r)):
            (x1, y1), (x2, y2) = r[i - 1], r[i]
            if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1: d = not d
    return d

sortie = []
for x in E:
    f = x['fichier']
    if '_1J_' in f and f.startswith('1940'):
        continue
    a = int(f[:4])
    ident, nom = INFOS[a]
    pts = []
    for p in x['points']:
        q = {'n': affiche(p['nom']), 'la': p['la'] if 'la' in p else p['lat'], 'lo': p['lon'], 'mm': p['mm']}
        if a == 1940:
            j = jours40.get(p['num'] or affiche(p['nom']))
            if j:
                q['j'] = [j.get(d) for d in x['dates']]  # null : jour absent des cartes du jour
        elif p['jours']:
            q['j'] = p['jours']
        if not dans66(q['la'], q['lo']):
            q['hors'] = 1  # hors du département : sert au dessin des couleurs, sans étiquette
        pts.append(q)
    sortie.append({'id': ident, 'nom': nom, 'titreMF': x['nom_mf'].replace('−', '-') or None, 'dates': x['dates'], 'edite': x['edite'], 'points': pts})
json.dump({'source': 'Météo-France, Pluies extrêmes en France métropolitaine (pluiesextremes.meteo.fr), cartes « Cumuls pluviométriques » des Pyrénées-Orientales', 'episodes': sortie}, open(sys.argv[1], 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
for e in sortie:
    print(e['id'], e['dates'][0], len(e['dates']), 'j', len(e['points']), 'pts', 'avec jours', sum(1 for p in e['points'] if 'j' in p), 'hors', sum(1 for p in e['points'] if 'hors' in p), 'max66 nommé', max(((p['mm'], p['n']) for p in e['points'] if p['n'] and 'hors' not in p), default=None), 'max66', max((p['mm'] for p in e['points'] if 'hors' not in p), default=None))
