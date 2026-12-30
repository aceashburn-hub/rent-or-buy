import csv,json,statistics as S,collections
D='/tmp/rvb/dl/'
CPI={2020:258.811,2021:270.970,2022:292.655,2023:304.702,2024:313.689}
def load(t,cols):
    out={}
    with open(D+t+'.dat') as f:
        h=f.readline().rstrip('\n').split('|');ix=[h.index(c) for c in cols]
        for l in f:
            if not l.startswith(('860Z200US','0500000US','0400000US','0100000US')):continue
            p=l.rstrip('\n').split('|')
            out[p[0]]=[float(p[i]) if p[i] not in('','.') and float(p[i])>=0 else None for i in ix]
    return out
val=load('b25077',['B25077_E001','B25077_M001'])
tax=load('b25103',['B25103_E001'])
r3=load('b25031',['B25031_E001','B25031_E005'])
ins=load('b25141',['B25141_E%03d'%i for i in range(2,28)])
# zip -> county -> metro
ctx={}
with open(D+'ct.txt',encoding='utf-8-sig',newline='') as f:
    rows=list(csv.reader(f,delimiter='|'))
print('ct',rows[0],rows[1])
for r in rows[1:]:
    if len(r)>7 and r[0]:ctx[r[6]]=r[0].zfill(2)+r[3].zfill(3)
best={}
def rel(fn,key,conv):
    with open(D+fn,encoding='utf-8-sig') as f:
        h=f.readline().rstrip('\n').split('|');a=h.index('GEOID_ZCTA5_20');b=h.index(key);c=h.index('AREALAND_PART')
        acc=collections.defaultdict(lambda:collections.Counter())
        for l in f:
            p=l.rstrip('\n').split('|')
            if p[a]:
                k=conv(p[b])
                if k:acc[p[a]][k]+=int(p[c] or 0)
    return acc
co=rel('rel.txt','GEOID_COUNTY_20',lambda x:x)
ct=rel('relcs.txt','GEOID_COUSUB_20',lambda x:ctx.get(x) if x[:2]=='09' else None)
county={z:c.most_common(1)[0][0] for z,c in co.items()}
for z,c in ct.items():
    if county.get(z,'')[:2]=='09':county[z]=c.most_common(1)[0][0]
print('ct example',county.get('06103'),county.get('06902'))
from openpyxl import load_workbook
met={}
for r in load_workbook(D+'metro.xlsx',read_only=True).active.iter_rows(min_row=4,values_only=True):
    if r[9]:met[r[9]+r[10]]=(r[3],r[4],r[0])
# FHFA factor: 2025 index over the average of 2020-24 indexes in 2024 dollars
hpi=collections.defaultdict(dict)
for r in csv.reader(open(D+'fhfa_ZIP5.csv')):
    if len(r)>3 and r[0].isdigit() and r[1].isdigit():
        try:hpi[r[0]][int(r[1])]=float(r[3])
        except ValueError:pass
fac={}
for z,h in hpi.items():
    if all(y in h for y in range(2020,2026)):fac[z]=h[2025]/S.mean(h[y]*CPI[2024]/CPI[y] for y in CPI)
mb=collections.defaultdict(list);z3=collections.defaultdict(list);cb=collections.defaultdict(list)
for z,f in fac.items():
    z3[z[:3]].append(f)
    if z in county:
        cb[county[z]].append(f)
        if county[z] in met:mb[met[county[z]][0]].append(f)
nat=S.median(fac.values());print('factors',len(fac),'median',nat,'min/max',min(fac.values()),max(fac.values()))
E_=[0,100,300,500,800,1000,1500,2000,2500,3000,3500,4000]
def med(b):
    # b: 12 brackets; the first (under $100) is mostly homes with no policy, so it is left out
    b=[0]+b[1:];n=sum(b)
    if n<50:return None
    c=0
    for i,x in enumerate(b):
        if c+x>=n/2:
            return 4000 if i==11 else round(E_[i]+(n/2-c)/x*(E_[i+1]-E_[i]))
        c+=x
def insm(k):
    b=ins.get(k)
    if not b or None in b:return None
    return med(b[1:13])
def rate(k):
    v=val.get(k,[None])[0];t=tax.get(k,[None])[0]
    if not v or not t or t<=199 or t>=10001 or v>2000000 or v<10000:return None
    return t/v if .001<=t/v<=.05 else None
hud=collections.defaultdict(list)
for r in load_workbook('/tmp/rvb/hud/safmr.xlsx',read_only=True).worksheets[0].iter_rows(min_row=2,values_only=True):
    if r[0] and r[12]:hud[str(r[0]).zfill(5)].append((r[1],float(r[12])))
def hrent(z,c):
    l=hud.get(z)
    if not l:return None
    cb=met.get(c,(0,0,'x'))[2]
    m=[x for a,x in l if a.startswith('METRO'+cb)] or [x for a,x in l]
    return S.median(m)
SZ=json.load(open('/tmp/rvb/size.json'))
DN={1:('New England','09 23 25 33 44 50'),2:('Middle Atlantic','34 36 42'),3:('East North Central','17 18 26 39 55'),4:('West North Central','19 20 27 29 31 38 46'),5:('South Atlantic','10 11 12 13 24 37 45 51 54'),6:('East South Central','01 21 28 47'),7:('West South Central','05 22 40 48'),8:('Mountain','04 08 16 30 32 35 49 56'),9:('Pacific','02 06 15 41 53')}
DV={f:(str(k),n) for k,(n,l) in DN.items() for f in l.split()}
MS={}
for k in SZ:
    a,b,g=k.split('|')
    if a in('n23','m23','m21') and b not in('99998','99999'):MS[{'17460':'17410'}.get(b,b)]=(a+'|'+b,'20'+a[1:])
used=set()
def size(c,g):
    m=met.get(c);cb=m[2] if m else None
    if cb in MS and SZ[MS[cb][0]+'|'+g][0]:used.add(cb);return round(SZ[MS[cb][0]+'|'+g][0],-1),'metro area, '+MS[cb][1]
    d=DV.get((c or '')[:2])
    if d and SZ['div|'+d[0]+'|'+g][0]:return round(SZ['div|'+d[0]+'|'+g][0],-1),d[1]+' region, 2023'
    return round(SZ['US||'+g][0],-1),'United States, 2023'
rows=[];st=collections.Counter()
for g in sorted(k for k in val if k.startswith('860')):
    z=g[-5:];v,m=val[g]
    if not v:st['no value']+=1;continue
    c=county.get(z);ck='0500000US'+(c or '');sk='0400000US'+(c or '')[:2]
    n=[];hr=hrent(z,c)
    if v>2000000:v=2000000;n.append('Census only says over $2 million')
    if m and m/v>.3:n.append('few homes surveyed, rough value')
    f=fac.get(z)
    if f is None:
        n.append('price growth from nearby zip codes')
        l=cb.get(c) or mb.get(met.get(c,[''])[0]) or z3.get(z[:3])
        f=S.median(l) if l else nat
        if not l:n[-1]='price growth is the US middle value'
    a,b=(r3.get(g) or [None,None])
    rr=b or a
    if not b and a:hr or n.append('rent is for all sizes')
    if rr and rr>=3501:rr=3500;hr or n.append('Census only says rent over $3,500')
    if not rr:
        rr=(r3.get(ck) or [None,None]);rr=rr[1] or rr[0] or r3[sk][1];hr or n.append('county rent')
        if rr and rr>=3501:rr=3500
    t=rate(g)
    tt=tax.get(g,[None])[0]
    if t is None and tt and tt>=10001 and 10001/v<=.05:
        t=max(10001/v,rate(ck) or 0);n.append('tax rate could be higher')
    if t is None:
        t=rate(ck) or rate(sk);n.append('county tax rate' if rate(ck) else 'state tax rate')
    i=insm(g)
    if i is None:i=insm(ck) or insm(sk);n.append('county insurance' if insm(ck) else 'state insurance')
    if i==4000:n.append('insurance is $4,000 or more')
    hs,h1=size(c,'own');rs,r1=size(c,'rent3' if hr or b or not a else 'rent')
    cb_=met.get(c)
    mt=cb_[0] if cb_ else 'Outside metro areas'
    for x in n:st[x]+=1
    rows.append([z,mt,v,round(f-1,4),hr,rr,round(t,5) if t else None,i,('; '.join(n)[0].upper()+'; '.join(n)[1:]) if n else '',hs,h1,rs,r1])
json.dump(rows,open('/tmp/rvb/zip.json','w'))
print(len(rows),st);print('missing',[sum(r[i] is None for r in rows) for i in (5,6,7)])
print('dc check',[r for r in rows if r[0] in('94110','10025','60614','78704','33139','06103','02139','98103','30309','85016','48201','90210')])
print('tax range',min(r[6] for r in rows if r[6]),max(r[6] for r in rows if r[6]), 'factor median',S.median(r[3] for r in rows))
print('metros',len({r[1] for r in rows}), 'US val',val['0100000US'],tax['0100000US'],r3['0100000US'],insm('0100000US'))

print('metros with own size',len(used),len(MS),set(MS)-used,collections.Counter(r[10] if 'metro' not in r[10] else 'metro' for r in rows))
print([ (r[0],r[9:]) for r in rows if r[0] in ('30309','44113','06103','99501','00601','59801')])
print({g:SZ['US||'+g] for g in ('own','rent3','rent')})

print('hud',len(hud),'multi',sum(len({x for _,x in v})>1 for v in hud.values()),'rows with hud',sum(r[4] is not None for r in rows),'median hud/census',S.median(r[4]/r[5] for r in rows if r[4]))
