import pymupdf, sys, glob, os, json, re
dossier = sys.argv[1]
out = {}
for f in sorted(glob.glob(os.path.join(dossier, '*zoom*.pdf')) + glob.glob(os.path.join(dossier, '*tableau_rr.pdf'))):
    doc = pymupdf.open(f)
    p = doc[0]
    mots = [(round(w[0],1), round(w[1],1), round(w[2],1), round(w[3],1), w[4]) for w in p.get_text('words')]
    out[os.path.basename(f)] = {'taille': [p.rect.width, p.rect.height], 'mots': mots, 'pages': len(doc)}
json.dump(out, open(sys.argv[2], 'w', encoding='utf8'), ensure_ascii=False)
print(len(out))
