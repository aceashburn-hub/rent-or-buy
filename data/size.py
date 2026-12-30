import subprocess,csv,io,collections,json
D='/tmp/rvb/ahs/'
cols=['OMB13CBSA','DIVISION','TENURE','BEDROOMS','UNITSIZE','WEIGHT','BLD','INTSTATUS']
E=[0,500,750,1000,1500,2000,2500,3000,4000]
def med(c,mn=50):
    n=sum(x[0] for x in c.values())
    if n<mn:return None,n
    t=sum(x[1] for x in c.values());a=0
    for k in range(1,10):
        x=c.get(k,[0,0])[1]
        if a+x>=t/2:return (4000 if k==9 else round(E[k-1]+(t/2-a)/x*(E[k]-E[k-1]))),n
        a+=x
acc=collections.defaultdict(lambda:collections.defaultdict(lambda:[0,0.]))
for src in('n23','m23','m21'):
    p=subprocess.Popen(['unzip','-p',D+src+'.zip','household.csv'],stdout=subprocess.PIPE)
    f=csv.reader(io.TextIOWrapper(p.stdout));h=next(f);ix=[h.index(c) if c in h else None for c in cols]
    for r in f:
        cb,dv,tn,bd,us,w,bl,st=[r[i].strip("'") if i is not None else '' for i in ix]
        if tn not in('1','2') or not us.lstrip('-').isdigit() or int(us)<1:continue
        w=float(w);us=int(us);ks=[(src,cb)]
        if src=='n23':ks+=[('US',''),('div',dv)]
        for k in ks:
            for g in ([ 'own','own3' if int(bd)==3 else None] if tn=='1' else ['rent','rent3' if int(bd)==3 else None]):
                if g:q=acc[k+(g,)][us];q[0]+=1;q[1]+=w
out={}
for k in sorted(acc):out['|'.join(k)]=med(acc[k]);pass
json.dump(out,open('/tmp/rvb/size.json','w'))
