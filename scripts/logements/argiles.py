#!/usr/bin/env python3
"""
Part de chaque maille SIM (8 km) exposée au retrait-gonflement des argiles, d'après la carte officielle du BRGM (Géorisques, service WMS, couche
ALEARG, en vigueur depuis le 1er juillet 2026). À relancer seulement si le BRGM publie une nouvelle carte.

Usage : argiles.py GRILLE.json SORTIE.json      SORTIE : {"forte": [% par maille], "moyenne": [% par maille]}
"""
import io
import json
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

WMS = "https://geoservices.brgm.fr/risques?"
# Lambert II étendu, comme la grille SIM ; un pixel fait 100 m, une image couvre 16 x 16 mailles.
PIXEL, TUILE = 100, 128000
# Bas des mailles : 5 000 m au-dessus d'un multiple de 8 000.
DECALAGE = 5000


def tuile(x0, y0):
    q = urllib.parse.urlencode({"service": "WMS", "version": "1.1.1", "request": "GetMap", "layers": "ALEARG", "styles": "", "srs": "EPSG:27572",
                                "bbox": f"{x0},{y0},{x0 + TUILE},{y0 + TUILE}", "width": TUILE // PIXEL, "height": TUILE // PIXEL, "format": "image/png", "transparent": "true"})
    for essai in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(WMS + q, headers={"User-Agent": "meteo-carte"}), timeout=90) as r:
                image = Image.open(io.BytesIO(r.read())).convert("RGBA")
            return np.asarray(image).astype(int)
        except Exception as e:
            if essai == 3:
                raise
            print("nouvel essai", x0, y0, e, flush=True)
            time.sleep(5)


def main():
    points = json.load(open(sys.argv[1]))["points"]
    par_tuile = {}
    for i, p in enumerate(points):
        x, y = p[0] * 100, p[1] * 100
        x0, y0 = ((x - 4000) // TUILE) * TUILE, ((y - 4000 - DECALAGE) // TUILE) * TUILE + DECALAGE
        par_tuile.setdefault((x0, y0), []).append((i, x, y))
    forte, moyenne = [0] * len(points), [0] * len(points)

    def traiter(cle):
        a = tuile(*cle)
        r, v, b, o = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
        peint = (o > 60) & (r > 200)
        f, m = peint & (v < 82), peint & (v >= 82) & (v < 208) & (b < 100)
        for i, x, y in par_tuile[cle]:
            c0, l0 = (x - 4000 - cle[0]) // PIXEL, (cle[1] + TUILE - y - 4000) // PIXEL
            zone = (slice(max(0, l0), l0 + 80), slice(c0, c0 + 80))
            assert f[zone].shape == (80, 80), (x, y)
            forte[i], moyenne[i] = round(100 * float(f[zone].mean())), round(100 * float(m[zone].mean()))

    with ThreadPoolExecutor(3) as pool:
        list(pool.map(traiter, par_tuile))
    json.dump({"forte": forte, "moyenne": moyenne}, open(sys.argv[2], "w"), separators=(",", ":"))
    n = len(points)
    print(len(par_tuile), "images ; forte", round(sum(forte) / n, 1), "% ; moyenne", round(sum(moyenne) / n, 1), "%")


if __name__ == "__main__":
    main()
