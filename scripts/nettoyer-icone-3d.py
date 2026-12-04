"""Nettoie une icône PNG/WebP « 3D » pour l'accroche vidéo.

python scripts/nettoyer-icone-3d.py <entrée> <sortie.png>
- supprime les pixels parasites presque transparents (franges laissées par le détourage) ;
- rend le corps pleinement opaque ;
- recadre, centre dans un carré (l'icône occupe 92 % du côté) et réduit en 1024 × 1024.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

entree, sortie = sys.argv[1], sys.argv[2]
COTE = 1024
REMPLISSAGE = 0.92

im = Image.open(entree).convert('RGBA')
px = np.array(im).astype(np.float32)
a = px[..., 3]

# Formes réelles : pixels nettement opaques, en morceaux assez grands (le corps, les gouttes, les flocons…).
plein = a >= 128
etiquettes, n = ndimage.label(plein, structure=np.ones((3, 3)))
tailles = ndimage.sum(plein, etiquettes, range(1, n + 1))
seuil = plein.size * 0.0012
garder = np.isin(etiquettes, 1 + np.flatnonzero(tailles >= seuil))
# Un peu de marge autour des formes gardées pour conserver l'anticrénelage des bords.
zone = ndimage.binary_dilation(garder, iterations=3)

# Opacité : 0 sous 30, pleine au-dessus de 235, progressive entre les deux ; rien hors des formes gardées.
alpha = np.clip((a - 30) / (235 - 30), 0, 1) * 255
alpha[~zone] = 0
px[..., 3] = alpha

net = Image.fromarray(px.round().astype(np.uint8), 'RGBA')
boite = net.getbbox()
net = net.crop(boite)
w, h = net.size
cote = int(round(max(w, h) / REMPLISSAGE))
carre = Image.new('RGBA', (cote, cote), (0, 0, 0, 0))
carre.paste(net, ((cote - w) // 2, (cote - h) // 2))
carre = carre.resize((COTE, COTE), Image.LANCZOS)
carre.save(sortie, optimize=True)
print(f'{entree} -> {sortie} : {n} morceaux, {int((tailles >= seuil).sum())} gardés, cadre {w}x{h}')
