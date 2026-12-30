#!/usr/bin/env python3
"""public/jours-sans-degel.json à partir de hivers-gel.json (hivers.py) et de departements.json (/opt/vagues-sim2) : moyennes 1961-1990 et
1996-2025 par maille, et chaque hiver par département. Usage : python3 preparer.py (dans le dossier des deux fichiers), puis copier le résultat dans public/."""
import json
h=json.load(open('hivers-gel.json')); deps=json.load(open('departements.json'))
pts=h['points']; N=len(pts)
H=sorted(int(k) for k in h['hivers'] if int(k)<=2025)  # hivers complets : 1958-59 à 2025-26
def moy(k,a,b,i): return sum(h['hivers'][str(x)][k][i] for x in range(a,b+1))/(b-a+1)
cell=[[round(moy('tx',1961,1990,i)*10),round(moy('tx',1996,2025,i)*10),round(moy('tn',1961,1990,i)*10),round(moy('tn',1996,2025,i)*10)] for i in range(N)]
pardep={}
for i,ds in enumerate(deps):
    for d in ds: pardep.setdefault(d,[]).append(i)
dep={d:{'n':len(ix),'sd':[round(10*sum(h['hivers'][str(a)]['tx'][i] for i in ix)/len(ix)) for a in H],'gel':[round(10*sum(h['hivers'][str(a)]['tn'][i] for i in ix)/len(ix)) for a in H]} for d,ix in sorted(pardep.items())}
out={'source':'Météo-France, réanalyse SIM2 (Safran, mailles de 8 km)','premier':H[0],'dernier':H[-1],'lat':[p[0] for p in pts],'lon':[p[1] for p in pts],'dep':[ds[0] if ds else '' for ds in deps],'mailles':cell,'departements':dep}
json.dump(out,open('jours-sans-degel.json','w'),separators=(',',':'))
import os;print(os.path.getsize('jours-sans-degel.json')//1024,'Ko',H[0],H[-1],len(dep))
# contrôle Grand Est
GE=['08','10','51','52','54','55','57','67','68','88']
ix=[i for i,ds in enumerate(deps) if any(d in GE for d in ds)]
a=sum(cell[i][0] for i in ix)/len(ix)/10;b=sum(cell[i][1] for i in ix)/len(ix)/10
print('Grand Est',round(a,1),round(b,1),round(100*(b-a)/a))
w={x:sum(h['hivers'][str(x)]['tx'][i] for i in ix)/len(ix) for x in H}
print('record',max(w,key=w.get),round(max(w.values()),1),'dernier',round(w[2025],1))
