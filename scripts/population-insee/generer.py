#!/usr/bin/env python3
"""Projections de population Insee Omphale 2026 (scénario central, publiées en novembre 2026) → public/population-2070.json.

Source : https://www.insee.fr/fr/statistiques/9166468 (Structure_CE.xlsx), Licence Ouverte.
Population en milliers, année par année de 2023 à 2070, pour chaque département (outre-mer compris), plus l'âge moyen 2023 et 2070.
Usage : generer.py [Structure_CE.xlsx]   (sans argument, le fichier est téléchargé)
"""
import json, os, re, sys, tempfile, urllib.request, zipfile, xml.etree.ElementTree as ET

URL = 'https://www.insee.fr/fr/statistiques/fichier/9166468/Structure_CE.xlsx'
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
REL = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'


def feuilles(chemin):
    """Lit un classeur xlsx avec la seule bibliothèque standard : {onglet: [ {colonne: valeur} ]}."""
    z = zipfile.ZipFile(chemin)
    chaines = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS):
            chaines.append(''.join(t.text or '' for t in si.iter('{%s}t' % NS['m'])))
    classeur = ET.fromstring(z.read('xl/workbook.xml'))
    cibles = {r.get('Id'): r.get('Target') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    sortie = {}
    for f in classeur.find('m:sheets', NS):
        t = cibles[f.get(REL)].lstrip('/')
        t = t if t.startswith('xl/') else 'xl/' + t
        lignes = []
        for rang in ET.fromstring(z.read(t)).iter('{%s}row' % NS['m']):
            l = {}
            for c in rang.findall('m:c', NS):
                v = c.find('m:v', NS)
                if v is None:
                    continue
                l[re.match(r'[A-Z]+', c.get('r')).group()] = chaines[int(v.text)] if c.get('t') == 's' else v.text
            lignes.append(l)
        sortie[f.get('name')] = lignes
    return sortie


def tableau(lignes):
    """Lignes de données sous l'en-tête (première ligne dont la colonne A vaut DEP)."""
    i = next(k for k, l in enumerate(lignes) if l.get('A') == 'DEP')
    entete = lignes[i]
    return [{entete[c]: v for c, v in l.items() if c in entete} for l in lignes[i + 1:] if l.get('A')]


def main():
    chemin = sys.argv[1] if len(sys.argv) > 1 else None
    if not chemin:
        chemin = os.path.join(tempfile.mkdtemp(), 'Structure_CE.xlsx')
        urllib.request.urlretrieve(URL, chemin)
    f = feuilles(chemin)
    pop = tableau(f['Population_DEP'])
    ages = {l['DEP']: l for l in tableau(f['Structure_Age_DEP'])}
    annees = list(range(2023, 2071))
    deps = {}
    for l in pop:
        code = l['DEP']
        valeurs = [int(round(float(l[f'POP_{a}']))) for a in annees]
        a = ages.get(code, {})
        deps[code] = {'nom': l['LIB_DEP'], 'pop': valeurs, 'age': [float(a['AGE_MOYEN_2023']), float(a['AGE_MOYEN_2070'])] if a else None}
    if len(deps) < 100:
        sys.exit(f'{len(deps)} départements seulement : fichier inattendu')
    sortie = {
        'source': 'Insee, Omphale 2026, scénario central (novembre 2026)',
        'adresse': 'https://www.insee.fr/fr/statistiques/9166468',
        'unite': 'milliers d’habitants',
        'debut': annees[0],
        'departements': deps,
    }
    racine = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'population-2070.json')
    with open(racine, 'w', encoding='utf-8') as s:
        json.dump(sortie, s, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(deps)} départements : {os.path.normpath(racine)}')


if __name__ == '__main__':
    main()
