#!/usr/bin/env python3
"""Jours sans dégel (TX <= 0) et jours de gel (TN <= 0) par hiver (1er juillet - 30 juin), maille par maille de SIM2.
À lancer sur le VPS3.1 (lecture seule de /opt/vagues-sim2/temp, écrit /tmp/hivers-gel.json), puis preparer.py sur le PC.
Usage : python3 hivers.py"""
import array, gzip, json, sys
D='/opt/vagues-sim2/temp'
pts=json.load(open('/opt/vagues-sim2/grille.json'))['points']; N=len(pts)
VIDE=-32768
def lire(k,a):
    try: b=gzip.open(f'{D}/{k}-{a}.bin.gz').read()
    except FileNotFoundError: return None,0
    x=array.array('h'); x.frombytes(b)
    if sys.byteorder!='little': x.byteswap()
    return x,len(x)//N
hivers={}
for a in range(1958,2027):
    for k in ('tx','tn'):
        x,nj=lire(k,a)
        if x is None: continue
        # jour 0 = 1er janvier ; 1er juillet = jour 181 (182 si bissextile)
        juil=181+(1 if (a%4==0 and (a%100!=0 or a%400==0)) else 0)
        for d in range(nj):
            h=a if d>=juil else a-1   # hiver « h-(h+1) »
            if a==1958 and d<juil: continue
            c=hivers.setdefault((h,k),[array.array('H',[0]*N),0])
            c[1]+=1 if True else 0
            row=x[d*N:(d+1)*N]
            cnt=c[0]
            for i,v in enumerate(row):
                if v!=VIDE and v<=0: cnt[i]+=1
        # nombre de jours par hiver
    print(a,file=sys.stderr)
# jours comptés par hiver
out={'points':[[p[2],p[3]] for p in pts],'hivers':{}}
for (h,k),(cnt,_) in sorted(hivers.items()):
    out['hivers'].setdefault(str(h),{})[k]=list(cnt)
json.dump(out,open('/tmp/hivers-gel.json','w'),separators=(',',':'))
