"""Thèmes dont parlent en ce moment les sites et pages suivis par la « Veille météo 66 » de Hermes : seulement des nombres d'articles.

Aucun titre, texte ni nom de site n'est écrit dans le fichier : il sert à savoir quels sujets intéressent, pas à recopier.
Les fonctions de lecture sont celles de Hermes (veille_meteo_66.py, copié à côté).
"""
import json, os, re, subprocess, sys, time
from datetime import datetime, timezone

import veille_meteo_66 as V

MEMOIRE = "etat-veille.json"
ARTICLES_PAR_SITE = 10
THEMES = {
    "neige": r"neige|enneig|flocons?|stations? de ski|avalanche",
    "vent": r"vents?|tramontane|mistral|rafales?|tempetes?",
    "pluie": r"pluies?|pluvieu\w*|orages?|orageu\w*|averses?|inondations?|crues?|episode mediterraneen",
    "froid": r"froid|gel|gelees?|glacial\w*|verglas",
    "chaleur": r"chaleur|canicule|douceur|doux|chaud",
    "secheresse": r"secheresse|nappes?|barrages?|restrictions? d.eau",
    "feu": r"incendies?|feux? de foret",
    "mer": r"houle|vagues?|submersion|grandes? marees?",
    "records": r"records?",
    "soleil": r"soleil|ensoleill\w*|ciel bleu|brouillard|grisaille",
}


def config():
    """Sites suivis par Hermes : une adresse ajoutée depuis Telegram compte ici aussi."""
    try:
        brut = subprocess.run(["sudo", "-n", "cat", "/home/hermes/.hermes/veille-meteo-66.json"], capture_output=True, text=True, timeout=10, check=True).stdout
        d = json.loads(brut)
        return d["sites"], d["mots"]
    except Exception as e:
        print("liste de Hermes non lue :", type(e).__name__, file=sys.stderr)
        return V.ETAT_DEPART["sites"], V.ETAT_DEPART["mots"]


def themes(texte):
    simple = V.simplifier(texte)
    # Un mot cité une seule fois au détour d'un long article ne fait pas son sujet.
    seuil = 1 if len(simple) < 900 else 3
    return [t for t, motif in THEMES.items() if len(re.findall(rf"(?<![a-z0-9])(?:{motif})(?![a-z0-9])", simple)) >= seuil]


def main(sortie):
    sites, mots = config()
    try:
        memoire = json.load(open(MEMOIRE, encoding="utf-8"))
    except (OSError, ValueError):
        memoire = {}
    lus, neuf = 0, {}
    for site in sites:
        try:
            articles = V.articles_de(site)[:ARTICLES_PAR_SITE]
        except Exception:
            continue
        lus += 1
        for lien, titre, texte, date in articles:
            if lien not in memoire:
                try:
                    corps, quand = V.texte_article(lien, titre, texte, date)
                except Exception:
                    continue
                memoire[lien] = {"d": quand.timestamp() if quand else None, "t": themes(corps), "po": bool(V.chercher_mots(corps, mots))}
                if texte is None:
                    time.sleep(1)
            neuf[lien] = memoire[lien]
    if not lus:
        sys.exit("aucun site lu")
    json.dump(neuf, open(MEMOIRE, "w", encoding="utf-8"), ensure_ascii=False)
    limite = time.time() - V.AGE_MAX_HEURES * 3600
    recents = [a for a in neuf.values() if a["d"] and a["d"] >= limite]
    compte = lambda l: {t: n for t in THEMES if (n := sum(t in a["t"] for a in l))}
    json.dump({"maj": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "sites": lus, "articles": len(recents), "france": compte(recents), "po": compte([a for a in recents if a["po"]]), "articles_po": sum(a["po"] for a in recents)}, open(sortie, "w"))
    print(f"{lus}/{len(sites)} sites, {len(recents)} articles récents")


if __name__ == "__main__":
    main(sys.argv[1])
