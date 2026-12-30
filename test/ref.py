# independent model, simulated without reference to the workbook formulas
def ref(H,price=450000,rent=2400,ins=2400,hoa=100,joint=True,sell=True,down=.2,rate=.0721,term=30,cc=.03,pts=0,bmove=0,pmi=.01,ptax=.011,maint=.005,big=.005,items=None,util=0,one=0,oney=5,sc=.06,dep=1,rins=20,rup=0,ren=0,park=0,mvn=0,mvc=0,inv=.053,mrg=.22,itx=None,share=1,inc=150000,osalt=5000,oded=0,infl=.025,app=.03,rg=.03,ig=.05,hg=.04):
    itx=mrg if itx is None else itx
    loan=price*(1-down);n=term*12;r=rate/12
    pay=loan/n if r==0 else loan*r*(1+r)**n/((1+r)**n-1)
    k=(1+inv*(1-itx))**(1/12)
    a=price*(down+cc)+loan*pts+bmove-rent*dep-rup;b=0.;bal=loan
    for y in range(H):
        f=(1+infl)**y;yr=2027+y
        sched=[];bb=bal
        for _ in range(12):
            i=bb*r;p=min(bb,pay-i);sched.append((bb,i,p));bb=bb-p
        cap={2027:40804,2028:41212,2029:41624}.get(yr,10000);th={2027:510050,2028:515151,2029:520302}.get(yr)
        if th and inc>th:cap=max(10000,cap-.3*(inc-th))
        T=price*(1+app)**y*ptax
        ded=sum(s[1] for s in sched)*min(1,750000/max(1,bal))+min(cap,T+osalt*f)+oded*f
        save=max(0,ded-(33200 if joint else 16600)*f)*mrg
        for m,(o,i,p) in enumerate(sched):
            own=i+p+T/12+ins*(1+ig)**y/12+hoa*(1+hg)**y+price*maint*f/12+util*f-save/12
            if down<.2 and o>.8*price:own+=loan*pmi/12
            if items is None:own+=price*big*f/12
            elif m==11:own+=f*sum(c for c,s,e in items if y+1==s or (e and y+1>s and (y+1-s)%e==0))
            if m==11 and y+1==oney:own+=one*f
            rc=rent*(1+rg)**y+(rins+park)*f
            if m==0 and y:rc+=ren*f+(mvc*f if mvn and y%mvn==0 else 0)
            a*=k;b*=k;d=own-rc
            if d>0:a+=d*share
            else:b-=d*share
        bal=bb
    v=price*(1+app)**H
    s=v*sc if sell else 0
    t=.15*max(0,v-s-price-(500000 if joint else 250000)) if sell else 0
    return v-bal-s-t+b, a+rent*dep
