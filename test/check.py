# Compares the page's math with ref.py, a separate model written without looking at it.
import json,random,subprocess,glob,os,tempfile
from ref import ref
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CASES=os.path.join(tempfile.mkdtemp(),'cases.json')
random.seed(4);G={'low':dict(infl=.02,app=.02,rg=.02,ig=.04,hg=.03),'mid':dict(infl=.025,app=.03,rg=.03,ig=.05,hg=.04),'high':dict(infl=.03,app=.04,rg=.04,ig=.06,hg=.05)}
Z=[r for f in sorted(glob.glob(ROOT+'/site/zips/*.json')) for r in json.load(open(f))]
cs=[]
for z in random.sample(Z,400):
    q=dict(price=z[2],rent=z[3],ptax=z[5],ins=z[6]);cs.append((q,random.choice(list(G)),{}))
u=random.uniform
for z in random.sample(Z,400):
    q=dict(price=z[2],rent=z[3],ptax=z[5],ins=z[6],down=random.choice([0,.05,.1,.2,.5,1]),rate=random.choice([0,u(.02,.1)]),term=random.choice([10,15,30]),cc=u(0,.05),pts=u(0,.02),bmove=u(0,9000),pmi=u(0,.02),hoa=u(0,900),maint=u(0,.02),big=u(0,.02),util=u(0,400),sc=u(0,.08),dep=random.choice([0,1,2]),rins=u(0,40),rup=u(0,3000),ren=u(0,300),park=u(0,200),inv=u(-.02,.1),mrg=u(0,.4),single=random.choice([0,1]),inc=u(5e4,9e5),osalt=u(0,4e4),oded=u(0,2e4))
    cs.append((q,random.choice(list(G)),dict(app=u(-.03,.08),rg=u(-.01,.07))))
json.dump(cs,open(CASES,'w'));o=json.loads(subprocess.run(['node',ROOT+'/test/dump.mjs',CASES],capture_output=True,text=True,check=True).stdout)
e=0
for (q,g,ov),ys in zip(cs,o):
    a={**q};s=a.pop('single',0)
    for h in (3,5,7,10,20):
        x,y=ref(h,joint=not s,**{'hoa':0,**a},**{**G[g],**ov});e=max(e,abs(x-ys[h-1]['buy']),abs(y-ys[h-1]['rent']))
print(len(cs)*5,'results, largest gap $%.6f'%e)

if e>0.01:print('FAIL the two models differ')
else:print('ok models agree')
