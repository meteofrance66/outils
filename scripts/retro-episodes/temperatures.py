import gzip, json, numpy as np, datetime as D
N=9892; VIDE=-2147483648; O=1958
g=json.load(open('grille.json'))['points']
po=np.array([p[4] is not None and '66' in p[4] for p in g])
def lire(c):
    b=np.frombuffer(gzip.open(f't/{c}.bin.gz').read(),dtype=np.uint8)
    n=len(b)//4; v=(b[:n].astype(np.int64)|(b[n:2*n].astype(np.int64)<<8)|(b[2*n:3*n].astype(np.int64)<<16)|(b[3*n:].astype(np.int64)<<24))
    v=v.astype(np.int64); v[v>=2**31]-=2**32
    return v.reshape(-1,N)
F={}
import os
for f in os.listdir('t'): F[f[:5]]=lire(f[:5])
res={}
for a in range(1959,2027):
  for m,d in [(x,y) for x in (11,12,1,2,3) for y in range(1,32)]:
    try: day=D.date(a,m,d)
    except: continue
    c=day.strftime('%m-%d'); r=a-O
    if c not in F or r>=len(F[c]): continue
    cur=F[c][r]
    if c=='01-01': prev=np.zeros(N)
    else:
        pc=(day-D.timedelta(1)).strftime('%m-%d')
        if pc=='02-28' and c=='03-01' and (a%4==0): pc='02-29'
        prev=F[pc][r]
    if (cur==VIDE).any() or (np.asarray(prev)==VIDE).any(): continue
    t=(cur-prev)/10.0
    res[str(day)]=[round(float(t.mean()),2),round(float(t[po].mean()),2)]
json.dump(res,open('tmoy.json','w'))
print(len(res), po.sum())
for k in ['1985-01-16','1987-01-12','2012-02-05','1963-01-20','2021-02-11','2026-02-01']: print(k,res.get(k))
