import gzip, json, numpy as np, datetime as D, os
N=9892; VIDE=-2147483648; O=1958
g=json.load(open('grille.json'))['points']
po=np.array([p[4] is not None and '66' in p[4] for p in g])
def lire(dossier,c):
    b=np.frombuffer(gzip.open(f'{dossier}/{c}.bin.gz').read(),dtype=np.uint8)
    n=len(b)//4; v=(b[:n].astype(np.int64)|(b[n:2*n].astype(np.int64)<<8)|(b[2*n:3*n].astype(np.int64)<<16)|(b[3*n:].astype(np.int64)<<24))
    v[v>=2**31]-=2**32
    return v.reshape(-1,N)
def jour(F,a,day):
    c=day.strftime('%m-%d'); r=a-O
    if c not in F or r>=len(F[c]): return None
    cur=F[c][r]
    if c=='01-01': prev=np.zeros(N,dtype=np.int64)
    else:
        pc=(day-D.timedelta(1)).strftime('%m-%d')
        if pc not in F: return None
        prev=F[pc][r]
    if (cur==VIDE).any() or (prev==VIDE).any(): return None
    return (cur-prev)/10.0
T={f[:5]:lire('t',f[:5]) for f in os.listdir('t')}
R={f[:5]:lire('rr',f[:5]) for f in os.listdir('rr')}
tt={}; pp={}
for a in range(1959,2027):
  day=D.date(a,1,1)
  while day.year==a:
    c=day.strftime('%m-%d')
    if not (c=='02-29' and a%4): 
      if '05-01'<=c<='09-30':
        t=jour(T,a,day)
        if t is not None: tt[str(day)]=[round(float(t.mean()),2),round(float(t[po].mean()),2)]
      r=jour(R,a,day)
      if r is not None:
        pp[str(day)]=[int((r>=100).sum()),int((r>=150).sum()),round(float(r.max()),1),round(float(r[po].mean()),1),round(float(r[po].max()),1),int(r.argmax())]
    day+=D.timedelta(1)
json.dump(tt,open('tete.json','w')); json.dump(pp,open('pluie.json','w'))
# Départements des carrés à 100 mm ou plus, les jours d'au moins 30 tels carrés (pour nommer les épisodes).
deps=[(p[4] or [None])[0] for p in g]
pd={}
for j,v in pp.items():
    if v[0]>=30:
        day=D.date.fromisoformat(j); r=jour(R,day.year,day); c={}
        for i in np.nonzero(r>=100)[0]:
            if deps[i]: c[deps[i]]=c.get(deps[i],0)+1
        pd[j]=c
json.dump(pd,open('pdeps.json','w'))
print(len(tt),len(pp),len(pd))
