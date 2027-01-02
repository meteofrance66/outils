#!/usr/bin/env python3
"""
Vigilances rouges de Météo-France par département depuis la création de la vigilance (1er octobre 2001), crues à part : le fichier
src/data/vigilances-rouges.json que lit la carte « Vigilances rouges par département » du Studio.

Deux sources officielles :
  - les archives publiques de la vigilance (vigilance-public.meteo.fr, en http seulement), du 1er octobre 2001 au 3 avril 2023 : la
    couleur maximale de chaque jour (tableaux mensuels), puis, pour chaque jour rouge, le fichier du jour (cartes et bulletins). Les
    départements en rouge sont lus dans les bulletins nationaux de suivi (« VIGILANCE ROUGE POUR : Gard et Hérault. ») ;
  - la vigilance archivée sur data.gouv.fr (Licence Ouverte), depuis le 28 novembre 2022 : toutes les cartes CDP_CARTE_EXTERNE.json,
    phénomène par phénomène, pour aujourd'hui et pour demain.
Les archives servent jusqu'au 27 novembre 2022, data.gouv.fr ensuite. Les crues (Vigicrues) ne sont pas comptées, comme dans les
bilans de Météo-France.

Un épisode, dans les archives : une suite de bulletins nationaux avec du rouge ; un bulletin sans rouge, ou plus d'un jour sans
bulletin, y met fin. Depuis 2022 : des jours rouges qui se suivent pour un même phénomène. Le fichier garde les épisodes des archives,
puis les jours rouges des cartes : le site refait les épisodes à partir des jours, et ajoute les cartes publiées depuis ce fichier.
Le script vérifie que ses décomptes sont ceux que publie Météo-France (« La vigilance météorologique : 20 ans d'évolutions continues »,
bilans annuels de la vigilance) : 46 épisodes au 31 décembre 2024, dont 26 pour pluie-inondation, 8 pour vent, 6 pour canicule,
3 pour neige-verglas, 2 pour avalanches et 1 pour orages ; de 2001 à 2025, dix épisodes dans le Gard et dans l'Hérault, six en
Gironde, et vingt départements jamais en rouge. Sinon il finit en erreur sans rien écrire.

Usage : python -I construire.py CACHE SORTIE
  CACHE   dossier des téléchargements, gardés : une nouvelle exécution ne lit que les cartes publiées depuis
  SORTIE  src/data/vigilances-rouges.json
"""
import concurrent.futures as cf
import datetime as dt
import io
import json
import pathlib
import re
import sys
import time
import unicodedata
import urllib.request
import zipfile
from collections import Counter
from zoneinfo import ZoneInfo

sys.stdout.reconfigure(encoding='utf-8')
sys.stderr.reconfigure(encoding='utf-8')

ARCHIVES = 'http://vigilance-public.meteo.fr/'
GOUV = 'https://meteofrance.s3.sbg.io.cloud.ovh.net/data/vigilance'
DEBUT_GOUV = '2022-11-28'
PARIS = ZoneInfo('Europe/Paris')
AGENT = {'User-Agent': 'Mozilla/5.0'}
DEPARTEMENTS_TS = pathlib.Path(__file__).resolve().parents[2] / 'src' / 'lib' / 'carte-meteo' / 'departements-fr.ts'


def lire(url, entetes=None, delai=120):
    """Corps de la réponse ; trois nouveaux essais espacés avant d'abandonner."""
    for essai in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={**AGENT, **(entetes or {})}), timeout=delai).read()
        except Exception as e:
            if essai == 3:
                raise RuntimeError(f'{url} : {e}') from e
            time.sleep(2 + 3 * essai)


# ---------- Départements ----------

NOMS = {m.group(1): m.group(2) or m.group(3) for m in re.finditer(r"""["'](\w\w)["']:\s*(?:"([^"]+)"|'([^']+)')""", DEPARTEMENTS_TS.read_text(encoding='utf8'))}
NOMS.pop('99', None)   # l'Andorre, rattachée aux bulletins, n'est pas un département
assert len(NOMS) == 96, len(NOMS)


def norm(s):
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z]+', ' ', s).strip()


PAR_NOM = sorted(((norm(n), c) for c, n in NOMS.items()), key=lambda x: -len(x[0]))
INCONNUS = set()


def codes(liste):
    """« Aisne, Paris et petite couronne, Essonne et Val-d'Oise » → codes des départements."""
    # La liste s'arrête où commence la phrase suivante (« … Charente-Maritime Début d'évènement prévu … Jura (39) »).
    liste = re.split(r'\s(?:D[ée]but|Fin|[ÉE]v[èée]nement|Ph[ée]nom[èe]ne|Maintien|Qualification|Faits)\b', liste)[0]
    out = []
    if re.search(r'(?i)paris et petite couronne', liste):
        out += ['75', '92', '93', '94']
        liste = re.sub(r'(?i)paris et petite couronne', ',', liste)
    # Virgules et « et » séparent les noms (les noms composés ont des traits d'union).
    for m in re.split(r',|\set\s', liste):
        m = norm(m)
        if not m:
            continue
        for n, c in PAR_NOM:
            if m == n or m.startswith(n + ' '):
                out.append(c)
                break
        else:
            INCONNUS.add(m)
    return sorted(set(out))


# ---------- 1. Archives publiques (2001-2022) ----------

# Jours d'avant les bulletins « VIGILANCE ROUGE POUR » : départements lus sur les cartes du jour (un seul état rouge chacun).
CARTES_DU_JOUR = {'2002-09-09': ['30'], '2003-12-03': ['34'], '2005-09-06': ['30', '34']}
# Un seul épisode pour Météo-France : rouge du Gard et de l'Hérault le 6 septembre 2022 de 16h00 à 19h00, puis du Gard le 7 septembre
# de 2h00 à 6h00 (bilan 2022 de la vigilance : quatre épisodes rouges dans l'année).
FUSIONS = {'2022-09-07': '2022-09-06'}
# Phénomène de chaque épisode (premier jour), d'après ses bulletins et les bilans annuels de Météo-France.
PHENOMENES = {
    '2002-09-09': 'pluie-inondation', '2003-12-03': 'pluie-inondation', '2005-09-06': 'pluie-inondation',
    '2009-01-23': 'vent', '2010-02-27': 'vent', '2010-09-07': 'pluie-inondation',
    '2013-01-15': 'avalanches', '2013-03-12': 'neige-verglas',
    '2014-09-29': 'pluie-inondation', '2014-10-10': 'pluie-inondation', '2014-10-11': 'pluie-inondation', '2014-11-29': 'pluie-inondation',
    '2016-10-13': 'pluie-inondation', '2016-11-24': 'pluie-inondation',
    '2017-01-12': 'vent', '2017-02-03': 'vent',
    '2018-01-08': 'avalanches', '2018-02-28': 'neige-verglas', '2018-10-15': 'pluie-inondation', '2018-10-29': 'vent', '2018-12-09': 'vent',
    '2019-06-27': 'canicule', '2019-07-24': 'canicule', '2019-11-23': 'pluie-inondation', '2019-12-01': 'pluie-inondation',
    '2020-05-10': 'pluie-inondation', '2020-08-07': 'canicule', '2020-09-19': 'pluie-inondation', '2020-10-01': 'vent', '2020-10-02': 'pluie-inondation',
    '2021-02-11': 'neige-verglas', '2021-09-14': 'pluie-inondation', '2021-10-02': 'pluie-inondation', '2021-10-04': 'pluie-inondation',
    '2022-01-09': 'pluie-inondation', '2022-06-16': 'canicule', '2022-07-17': 'canicule', '2022-09-06': 'pluie-inondation',
}
MOIS = {m: i + 1 for i, m in enumerate(['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'])}


def jours_rouges_archives(cache):
    """Jours dont la couleur maximale est rouge (crues comprises), du 1er octobre 2001 au 27 novembre 2022."""
    d = cache / 'calendrier'
    d.mkdir(parents=True, exist_ok=True)
    jours, (a, m) = [], (2001, 10)
    while (a, m) <= (2022, 11):
        f = d / f'{a}-{m:02d}.json'
        if not (f.exists() and f.stat().st_size > 50):
            corps = lire(f'{ARCHIVES}tableaux_mensuels.php?start_date={a}-{m:02d}', delai=60)
            json.loads(corps)
            f.write_bytes(corps)
            time.sleep(0.4)
        jours += [v['date'] for v in json.loads(f.read_text(encoding='utf8', errors='replace')).values() if v.get('couleur') == 4]
        a, m = (a + 1, 1) if m == 12 else (a, m + 1)
    return sorted(j for j in jours if j < DEBUT_GOUV)


def fichier_du_jour(cache, jour):
    """Cartes et bulletins du jour ; le lien est lu sur la page du jour (la base change avec les versions de la vigilance)."""
    d = cache / 'jours'
    d.mkdir(parents=True, exist_ok=True)
    f = d / f'{jour}.zip'
    if not (f.exists() and f.stat().st_size > 1000):
        page = lire(f'{ARCHIVES}vigilanceDate.php?dateVigi={jour}', delai=60).decode('utf8', 'replace')
        corps = lire(ARCHIVES + re.search(r"telechargement\.php\?[^'\"]+", page).group(0).replace('&amp;', '&'))
        zipfile.ZipFile(io.BytesIO(corps)).testzip()
        f.write_bytes(corps)
        time.sleep(0.5)
    return zipfile.ZipFile(f)


def texte(b):
    try:
        return b.decode('utf8')
    except UnicodeDecodeError:
        return b.decode('cp1252')


def emission(s, defaut):
    """Heure d'émission écrite dans le bulletin : le nom du fichier se trompe parfois de jour (fin de Klaus, 25 janvier 2009 à 0h17)."""
    m = re.search(r'(?i)[ée]mis\s+(?:le\s*)?:?\s*(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+(\d{1,2})(?:er)?\s+(\S+)\s+(\d{4})\s+[àa]\s+(\d{1,2})\s*h\s*(\d{2})', s)
    if not m or norm(m.group(2)) not in MOIS:
        return defaut
    return f'{m.group(3)}-{MOIS[norm(m.group(2))]:02d}-{int(m.group(1)):02d}T{int(m.group(4)):02d}:{m.group(5)}'


def episodes_archives(cache):
    sequence = []   # (heure d'émission, départements en rouge)
    for j in jours_rouges_archives(cache):
        if j in CARTES_DU_JOUR:
            sequence.append((f'{j}T12:00', frozenset(CARTES_DU_JOUR[j])))
            continue
        z = fichier_du_jour(cache, j)
        for n in sorted(x for x in z.namelist() if x.endswith('_CNP.xml')):
            s = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', texte(z.read(n))))
            rouges = set()
            for m in re.finditer(r'VIGILANCE ROUGE POUR ?: ?([^.]+)\.', s):
                rouges.update(codes(m.group(1)))
            sequence.append((emission(s, f"{j}T{n[11:16].replace('_', ':')}"), frozenset(rouges)))
    if INCONNUS:
        raise SystemExit(f'Noms de départements non reconnus dans les bulletins : {sorted(INCONNUS)}')
    sequence.sort()
    suites, cours, avant = [], None, None
    for e in sequence + [None]:
        coupure = e is not None and avant is not None and dt.datetime.fromisoformat(e[0]) - dt.datetime.fromisoformat(avant) > dt.timedelta(hours=24)
        if e is not None:
            avant = e[0]
        if coupure and cours:
            suites.append(cours)
            cours = None
        if e is None or not e[1]:
            if cours:
                suites.append(cours)
            cours = None
            continue
        if cours is None:
            cours = {'debut': e[0], 'fin': e[0], 'deps': set(e[1])}
        else:
            cours['fin'] = e[0]
            cours['deps'] |= e[1]
    fusion = []
    for s in suites:
        if fusion and FUSIONS.get(s['debut'][:10]) == fusion[-1]['debut'][:10]:
            fusion[-1]['fin'] = s['fin']
            fusion[-1]['deps'] |= s['deps']
        else:
            fusion.append(s)
    episodes = []
    for s in fusion:
        j = s['debut'][:10]
        if j not in PHENOMENES:
            raise SystemExit(f'Phénomène inconnu pour l’épisode du {s["debut"]} : {sorted(s["deps"])}')
        episodes.append({'debut': j, 'fin': s['fin'][:10], 'phenomene': PHENOMENES[j], 'departements': sorted(s['deps'])})
    return episodes


# ---------- 2. data.gouv.fr (depuis le 28 novembre 2022) ----------

PH = {'1': 'vent', '2': 'pluie-inondation', '3': 'orages', '5': 'neige-verglas', '6': 'canicule', '7': 'grand-froid', '8': 'avalanches', '9': 'vagues-submersion'}


def jour_paris(t):
    return dt.datetime.fromisoformat(t.replace('Z', '+00:00')).astimezone(PARIS).date().isoformat()


def jours_rouges_cartes(cache):
    """Dernière carte lue (« AAAA/MM/JJ/HHMMSS ») et jours rouges de chaque phénomène, d'après toutes les cartes archivées."""
    arbre = json.loads(lire(f'{GOUV}/vigilance-hexagone-tree.json'))
    cartes = sorted(f'{a}/{m}/{j}/{h}' for a, v in arbre.items() for m, w in v.items() for j, x in w.items() for h, f in x.items() if 'CDP_CARTE_EXTERNE.json' in f)
    # Couleur maximale de chaque carte, lue dans ses 600 premiers octets.
    f_entetes = cache / 'couleurs-cartes.json'
    couleurs = json.loads(f_entetes.read_text(encoding='utf8')) if f_entetes.exists() else {}

    def couleur(c):
        debut = lire(f'{GOUV}/metropole/{c}/CDP_CARTE_EXTERNE.json', {'Range': 'bytes=0-599'}, 60).decode('utf8', 'replace')
        m = re.search(r'"global_max_color_id":\s*"?(\d)', debut)
        if not m:
            raise RuntimeError(f'{c} : couleur maximale introuvable')
        return c, int(m.group(1))
    with cf.ThreadPoolExecutor(6) as ex:
        for c, v in ex.map(couleur, [c for c in cartes if c not in couleurs]):
            couleurs[c] = v
    f_entetes.write_text(json.dumps(couleurs), encoding='utf8')
    d = cache / 'cartes-rouges'
    d.mkdir(parents=True, exist_ok=True)

    def prendre(c):
        f = d / (c.replace('/', '-') + '.json')
        if not (f.exists() and f.stat().st_size > 1000):
            corps = lire(f'{GOUV}/metropole/{c}/CDP_CARTE_EXTERNE.json')
            json.loads(corps)
            f.write_bytes(corps)
        return f
    with cf.ThreadPoolExecutor(4) as ex:
        fichiers = list(ex.map(prendre, [c for c in cartes if couleurs[c] == 4]))
    jours, vues = {}, set()
    for f in fichiers:
        p = json.loads(f.read_text(encoding='utf8'))['product']
        # Des cartes sont aussi rangées sous une autre date (copies du 23 novembre 2023) : seule compte l'heure écrite dans la carte.
        if p['update_time'] in vues:
            continue
        vues.add(p['update_time'])
        for per in p['periods']:
            jour = jour_paris(per['begin_validity_time'])
            for dom in per['timelaps']['domain_ids']:
                for ph in dom.get('phenomenon_items', []):
                    if int(ph.get('phenomenon_max_color_id', 0)) == 4 and str(ph['phenomenon_id']) in PH and dom['domain_id'] in NOMS:
                        jours.setdefault((PH[str(ph['phenomenon_id'])], jour), set()).add(dom['domain_id'])
    return cartes[-1], [{'jour': j, 'phenomene': p, 'departements': sorted(v)} for (p, j), v in sorted(jours.items(), key=lambda x: (x[0][1], x[0][0]))]


def episodes_des_jours(jours):
    """Jours rouges qui se suivent pour un même phénomène : un épisode (même règle que le site)."""
    out = []
    for ph in sorted({x['phenomene'] for x in jours}):
        cours = None
        for x in sorted((x for x in jours if x['phenomene'] == ph), key=lambda x: x['jour']):
            if cours and dt.date.fromisoformat(x['jour']) - dt.date.fromisoformat(cours['fin']) <= dt.timedelta(days=1):
                cours['fin'] = x['jour']
                cours['departements'] = sorted(set(cours['departements']) | set(x['departements']))
            else:
                cours = {'debut': x['jour'], 'fin': x['jour'], 'phenomene': ph, 'departements': list(x['departements'])}
                out.append(cours)
    return out


# ---------- 3. Contrôles et fichier ----------

def controler(episodes):
    erreurs = []
    fin2024 = [e for e in episodes if e['debut'] <= '2024-12-31']
    par_ph = Counter(e['phenomene'] for e in fin2024)
    attendu = {'pluie-inondation': 26, 'vent': 8, 'canicule': 6, 'neige-verglas': 3, 'avalanches': 2, 'orages': 1}
    if len(fin2024) != 46 or dict(par_ph) != attendu:
        erreurs.append(f'au 31 décembre 2024 : {len(fin2024)} épisodes {dict(par_ph)}, attendu 46 {attendu}')
    par_dep = Counter(d for e in episodes if e['debut'] <= '2025-12-31' for d in e['departements'])
    for dep, n in (('30', 10), ('34', 10), ('33', 6)):
        if par_dep[dep] != n:
            erreurs.append(f'{NOMS[dep]} de 2001 à 2025 : {par_dep[dep]} épisodes, attendu {n}')
    jamais = sum(1 for c in NOMS if c not in par_dep)
    if jamais != 20:
        erreurs.append(f'{jamais} départements jamais en rouge de 2001 à 2025, attendu 20')
    for an, n in (('2022', 4), ('2023', 6), ('2024', 2), ('2025', 2)):
        k = sum(1 for e in episodes if e['debut'][:4] == an)
        if k != n:
            erreurs.append(f'{an} : {k} épisodes, attendu {n} (bilan annuel)')
    return erreurs


def main():
    cache, sortie = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    cache.mkdir(parents=True, exist_ok=True)
    archives = episodes_archives(cache)
    jusqua, jours = jours_rouges_cartes(cache)
    tous = archives + episodes_des_jours(jours)
    erreurs = controler(tous)
    if erreurs:
        raise SystemExit('Décomptes différents de ceux de Météo-France, rien n’est écrit :\n  ' + '\n  '.join(erreurs))
    donnees = {
        'archives': {'du': '2001-10-01', 'au': '2022-11-27', 'episodes': archives},
        'cartes': {'depuis': DEBUT_GOUV, 'jusqua': jusqua, 'jours': jours},
    }
    corps = json.dumps(donnees, ensure_ascii=False, separators=(',', ':'))
    # Une ligne par épisode ou par jour : les changements restent lisibles dans git.
    corps = corps.replace('},{', '},\n{').replace('"episodes":[{', '"episodes":[\n{').replace('"jours":[{', '"jours":[\n{')
    with open(sortie, 'w', encoding='utf8', newline='\n') as f:   # fins de ligne Unix, même sous Windows
        f.write(corps + '\n')
    print(f'{len(archives)} épisodes dans les archives, {len(jours)} jours rouges sur les cartes jusqu’à {jusqua} ; {len(tous)} épisodes en tout.')
    print('Par phénomène :', dict(Counter(e['phenomene'] for e in tous)))


if __name__ == '__main__':
    main()
