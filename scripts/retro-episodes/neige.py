import gzip,json,numpy as np,datetime as D
ix=json.load(open('neige-index.json')); o=ix['octets_par_jour']; N=ix['mailles']
g=json.load(open('grille.json'))['points']
po=np.array([p[4] is not None and '66' in p[4] for p in g])
out={}
for a in range(1959,2027):
    b=np.frombuffer(gzip.open(f'n/{a}.bin.gz').read(),dtype=np.uint8)
    J=ix['annees'][str(a)]['jours']
    for k in range(J):
        bits=np.unpackbits(b[k*o:(k+1)*o],bitorder='little')[:N].astype(bool)
        d=str(D.date(a,1,1)+D.timedelta(k))
        out[d]=[ix['annees'][str(a)]['surface'][k], int(bits.sum()), int(bits[po].sum())]
json.dump(out,open('neige.json','w'))
for d in ['1985-01-15','2010-03-08','2010-03-09','1986-02-10','2026-01-06']: print(d,out.get(d))
