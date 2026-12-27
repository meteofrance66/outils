"""Autoroutes et voies express de métropole, en tronçons d'environ 4 km avec leur direction (affiche « Vent de travers sur les autoroutes »).

Tracé : OpenStreetMap (licence ODbL), par Overpass, enregistré dans r.json (highway=motorway avec ref, area FR) et t.json (highway=trunk, oneway=yes, avec ref).
Une seule des deux chaussées est gardée. Usage, dans le dossier de ces deux fichiers : python autoroutes.py <dossier du site>  (écrit public/autoroutes.json)
Puis relancer scripts/routes-66.py, qui ajoute la D66 (ancienne N116) et la D914.
Tronçon : [route, département, direction (degrés, 0 à 179), latitude, longitude, commune proche, tracé en millièmes de degré (écarts)]
"""
import sys
import json,math,collections as C,re
W=[]
for f in('r.json','t.json'):
  for e in json.load(open(f,encoding='utf8'))['elements']:
    t=e.get('tags',{});g=e.get('geometry') or []
    if len(g)<2 or not(41<g[0]['lat']<51.3 and -5.5<g[0]['lon']<9.8):continue
    refs=[x.strip().replace(' ','') for x in t.get('ref','').split(';')]
    ref=next((x for x in refs if re.fullmatch(r'[ANT]\d+[A-Z]?',x)),None)
    if ref:W.append((ref,[(p['lat'],p['lon']) for p in g],e['nodes'][0],e['nodes'][-1]))
print(len(W),C.Counter(w[0][0] for w in W))
km=lambda a,b:math.hypot((a[0]-b[0])*111.2,(a[1]-b[1])*111.2*math.cos(math.radians((a[0]+b[0])/2)))
par=C.defaultdict(list)
for w in W:par[w[0]].append(w)
G=json.load(open(sys.argv[1]+'/public/geo/departements.geojson',encoding='utf8'))
V=json.load(open(sys.argv[1]+'/public/geo/communes.json',encoding='utf8'))
P=[]
for f in G['features']:
  g=f['geometry'];ps=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
  for p in ps:
    r=p[0];P.append((f['properties']['code'],r,min(x for x,_ in r),max(x for x,_ in r),min(y for _,y in r),max(y for _,y in r)))
def dep(la,lo):
  for c,r,a,b,d,e in P:
    if a<=lo<=b and d<=la<=e:
      k=False;j=len(r)-1
      for i in range(len(r)):
        (xi,yi),(xj,yj)=r[i],r[j]
        if(yi>la)!=(yj>la) and lo<(xj-xi)*(la-yi)/(yj-yi)+xi:k=not k
        j=i
      if k:return c
def ville(dp,p):
  # Communes classées par population : une des plus connues à moins de 12 km, sinon la plus proche.
  l=V[dp];g=[v for v in l[:max(12,len(l)//8)] if km(p,(v[1],v[2]))<12]
  return min(g or l,key=lambda v:km(p,(v[1],v[2])))[0]
PAS=4
S=[];L=C.Counter()
for ref,ws in par.items():
  suite=C.defaultdict(list);ent=C.Counter()
  for i,w in enumerate(ws):suite[w[2]].append(i)
  fins={w[3] for w in ws};vus=set();ch=[]
  for i in sorted(range(len(ws)),key=lambda i:ws[i][2] in fins):
    if i in vus:continue
    l=[];k=i
    while k is not None and k not in vus:
      vus.add(k);l+=ws[k][1][1 if l else 0:];k=next((x for x in suite[ws[k][3]] if x not in vus),None)
    ch.append(l)
  lon=lambda l:sum(km(a,b) for a,b in zip(l,l[1:]))
  ch=sorted(ch,key=lon,reverse=True)
  garde=C.defaultdict(list)  # points gardes par case
  proche=lambda p:any(km(p,q)<0.35 for dx in(-1,0,1) for dy in(-1,0,1) for q in garde[(int(p[0]*100)+dx,int(p[1]*100)+dy)])
  tot=0;loc=[]
  for l in ch:
    # points tous les 200 m
    d=[l[0]];r=0
    for a,b in zip(l,l[1:]):
      n=km(a,b)
      while n>0 and r+n>=0.2:
        t=(0.2-r)/n;a=(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);d.append(a);n=km(a,b);r=0
      r+=n
    libre=[not proche(p) for p in d]
    morceaux=[];cur=[]
    for p,o in zip(d,libre):
      if o:cur.append(p)
      else:
        if len(cur)>5:morceaux.append(cur)
        cur=[]
    if len(cur)>5:morceaux.append(cur)
    for m in morceaux:
      for p in m:garde[(int(p[0]*100),int(p[1]*100))].append(p)
      n=max(1,round(len(m)*0.2/PAS));e=len(m)/n
      for i in range(n):
        s=m[round(i*e):min(len(m),round((i+1)*e)+1)]
        if len(s)>3:loc.append(s);tot+=len(s)*0.2-.2
  if tot<(5 if ref[0]=='A' else 15):continue
  for s in loc:
    a,b=s[0],s[-1];m=s[len(s)//2]
    br=math.degrees(math.atan2((b[1]-a[1])*math.cos(math.radians(m[0])),b[0]-a[0]))%180
    pts=s[::4]+([s[-1]] if (len(s)-1)%4 else [])
    dp=dep(*m)
    if dp:S.append([ref,dp,round(br),round(m[0],3),round(m[1],3),ville(dp,m),[v for p in pts for v in(round(p[0]*1000),round(p[1]*1000))]]);L[ref]+=len(s)*.2-.2
print(len(S),round(sum(L.values())),'km',[(r,round(k)) for r,k in L.most_common(40)])
print('A9',L['A9'],[s[:6] for s in S if s[1]=='66'])
print(C.Counter(s[1] for s in S if s[1] in('2A','2B','22','29','56')),{r:round(k) for r,k in L.items() if r[0]=='T'})
for s in S:
  c=s[6]
  s[6]=c[:2]+[c[i]-c[i-2] for i in range(2,len(c))]
t=json.dumps(S,ensure_ascii=False,separators=(',',':'));open(sys.argv[1]+'/public/autoroutes.json','w',encoding='utf8').write(t)
import gzip;print(len(t),len(gzip.compress(t.encode())))
