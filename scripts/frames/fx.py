import numpy as np,sys,colorsys; from scipy.ndimage import gaussian_filter as gf, map_coordinates as mc; from PIL import Image
rng=np.random.default_rng(5); TAU=2*np.pi
def axes(N,half):
    a=((np.arange(N)+.5)/N*2-1)*half; x,z=np.meshgrid(a,-a); return x,z,np.hypot(x,z),np.arctan2(x,z)
def save(name,i,rgb,a=None):
    """glow: premultiplied light with its own alpha"""
    rgb=np.clip(rgb,0,None); 
    if a is None: a=np.clip(rgb.max(-1),0,1)
    c=np.clip(rgb/np.maximum(a,1e-4)[...,None],0,1); Image.fromarray((np.dstack([c,np.clip(a,0,1)])*255+.5).astype(np.uint8),'RGBA').save(f'f/{name}-{i:02d}.png')
def down(im,k): h,w=im.shape[:2]; return im.reshape(h//k,k,w//k,k,*im.shape[2:]).mean((1,3))
def tone(x): return 1-np.exp(-x)
def noise3(nt,nh,ntm,seed):
    """smooth noise that repeats on its three sides: around the ring, outwards and in time"""
    g=np.random.default_rng(seed).random((nt,nh,ntm))
    def f(a,b,c): 
        a=a%1*nt;b=b%1*nh;c=c%1*ntm; o=0
        ia,ib,ic=np.floor(a).astype(int),np.floor(b).astype(int),np.floor(c).astype(int); fa,fb,fc=(q-np.floor(q) for q in (a,b,c)); fa,fb,fc=(q*q*q*(q*(q*6-15)+10) for q in (fa,fb,fc))
        for i in(0,1):
            for j in(0,1):
                for k in(0,1): o=o+g[(ia+i)%nt,(ib+j)%nh,(ic+k)%ntm]*(fa if i else 1-fa)*(fb if j else 1-fb)*(fc if k else 1-fc)
        return o
    return f
def fire():
    N=800;H=1.72;x,z,r,t=axes(N,H);n=30; A=noise3(21,2,3,1);B=noise3(43,3,4,2);C=noise3(80,6,5,3);D=noise3(9,2,3,4);W=noise3(16,4,4,5)
    h=r-1.0; hp=np.maximum(h,0); up=np.cos(t); P=1.0
    for i in range(n):
        q=i/n; tt=(t+np.sin(t)*hp*.95)/TAU # the tips of the sides bend upwards
        w=(W(tt,hp/P*1.0-q,np.full_like(t,q))-.5)*.10*np.clip(hp*4,0,1.6); tt=tt+w*.35
        s=np.sqrt(hp+.02); no=A(tt,s*1.0-q,np.full_like(t,q))*.50+B(tt+.3,s*1.25-q,np.full_like(t,q))*.32+C(tt,s*1.6-2*q,np.full_like(t,q))*.18
        L=(.27+.17*up+.10*np.clip(up,0,1))*(.45+1.15*D(t/TAU,np.zeros_like(t)+q,np.full_like(t,q)))
        v=1.10-hp/L*1.05+(no-.5)*2.5*np.clip(hp*9+.15,0,1.15); E=np.clip(v,0,1.35); E=E*np.clip((r-.965)/.05,0,1); E=E*E*(3-2*np.minimum(E,1))*.95
        E=E*np.clip((H-np.maximum(abs(x),abs(z)))/.15,0,1); g=gf(E,16)
        rgb=np.dstack([E*3.0,E**1.9*1.55,E**4.2*.85])+g[...,None]*np.array([.75,.18,.02]); a=np.clip(E*1.9+g*.6,0,1); c=tone(rgb*1.2)*1.05
        rn=np.random.default_rng(8)
        for k in range(26): # sparks
            a0=rn.uniform(-2.2,2.2);p=rn.random();u=(q+p)%1;R=1.15+.5*u;px=R*np.sin(a0*(1-.25*u))+.03*np.sin(TAU*(u*2+p));pz=R*np.cos(a0*(1-.25*u))+.1*u; sp=np.exp(-(((x-px)**2+(z-pz)**2)/rn.uniform(.007,.013)**2))*np.sin(np.pi*u)**.6; c=np.maximum(c,sp[...,None]*np.array([1.,.72,.25])); a=np.maximum(a,sp)
        save('fire',i,down(c,2),down(np.maximum(a,np.clip(c.max(-1),0,1)),2))
def arcs(N,H,amp,seed,width,x,z,r,t,R0=1.09):
    g=np.random.default_rng(seed); n=512; f=np.zeros(n); 
    for o in range(1,8):
        k=2**o*3//2; p=g.uniform(-1,1,k); f+=np.interp(np.arange(n)/n*k,np.arange(k+1),np.r_[p,p[0]])/1.62**o
    rad=R0+amp*f; ra=np.interp((t/TAU%1)*n,np.arange(n+1),np.r_[rad,rad[0]]); sl=np.gradient(np.r_[rad,rad[0]])*n/TAU; s=np.interp((t/TAU%1)*n,np.arange(n+1),np.r_[sl[:n],sl[0]]); return np.abs(r-ra)/np.sqrt(1+s**2)
def electric():
    N=800;H=1.6;x,z,r,t=axes(N,H);n=20
    for i in range(n):
        core=np.zeros((N,N)); key=i//2
        for j in range(4):
            g=np.random.default_rng(900+key*10+j); d=arcs(N,H,.10+.045*j,100*key+j,0,x,z,r,t); env=np.clip(.5+.8*np.cos(t*g.integers(1,4)+g.uniform(0,TAU)),0,1) if j else 1; w=(.011,.007,.006,.005)[j]; core+=np.exp(-(d/w)**2)*env*(1,.9,.8,.7)[j]*(.75 if i%2 else 1.1)
        g=np.random.default_rng(40+key)
        for b in range(5): # branches that shoot out
            a=g.uniform(0,TAU);L=g.uniform(.18,.36);m=9;pts=[(1.12,a)]; 
            for q in range(m): pts.append((pts[-1][0]+L/m,pts[-1][1]+g.uniform(-.07,.07)))
            for (r0,a0),(r1,a1) in zip(pts,pts[1:]):
                p0=np.array([r0*np.sin(a0),r0*np.cos(a0)]);p1=np.array([r1*np.sin(a1),r1*np.cos(a1)]);D=p1-p0;s=np.clip(((x-p0[0])*D[0]+(z-p0[1])*D[1])/(D@D),0,1);core=np.maximum(core,np.exp(-(np.hypot(x-p0[0]-s*D[0],z-p0[1]-s*D[1])/(.007*(1.25-(r0-1.1)/L*.8)))**2)*(1 if i%2==0 else .5))
        ring=np.exp(-((r-1.045)/.016)**2)*.55
        gl=gf(core,5)*1.5+gf(core,16)*2.4+gf(core,38)*2.2; fl=.85+.15*np.cos(i*2.4)
        rgb=(core+ring*.5)[...,None]*np.array([1.5,1.8,2.2])+(gl*fl)[...,None]*np.array([.16,.42,1.25])+gf(ring,10)[...,None]*np.array([.1,.4,1.2]); rgb*=np.clip((H-np.maximum(abs(x),abs(z)))/.1,0,1)[...,None]; save('electric',i,down(tone(rgb),2))
def neon():
    N=800;H=1.5;x,z,r,t=axes(N,H);n=30
    A=np.array([1.,.10,.62]);B=np.array([.10,.72,1.]);C=np.array([.55,.22,1.])
    for i in range(n):
        p=TAU*i/n; m=(.5+.5*np.cos(t-p))[...,None]; q=(.5+.5*np.cos(2*t+p+1))[...,None]*.45; col=(A*m+B*(1-m))*(1-q)+C*q
        fl=1.0 if i not in (11,12,15) else (.45,.8,.6)[(11,12,15).index(i)]
        t1=np.exp(-((r-1.10)/.030)**4); t2=np.exp(-((r-1.215)/.013)**4)
        body=np.exp(-((r-1.10)/.046)**6); g1=gf(t1,6)*.8+gf(t1,18)*1.1+gf(t1,46)*1.3; col2=col[:,::-1]; g2=gf(t2,6)*.9+gf(t2,18)*1.2
        rgb=(t1*1.6*fl)[...,None]*(col*.55+.55)+(body*.55*fl)[...,None]*col+(g1*fl)[...,None]*col*1.05+(t2*1.5)[...,None]*(col2*.7+.35)+g2[...,None]*col2*.8
        # clips that hold the tube
        clip=np.zeros_like(r)
        for k in range(6): a=TAU*(k+.5)/6; clip=np.maximum(clip,np.clip(1.5-np.maximum(np.abs((x*np.sin(a)+z*np.cos(a))-1.13)/.10,np.abs(x*np.cos(a)-z*np.sin(a))/.016)*1.0,0,1)>.5)
        clip=gf(clip.astype(float),.8); rgb=tone(rgb*1.25)*np.clip((H-np.maximum(abs(x),abs(z)))/.1,0,1)[...,None]; al=np.maximum(rgb.max(-1),clip); rgb=rgb*(1-clip[...,None])+clip[...,None]*(rgb*.35+np.array([.12,.13,.16])); save('neon',i,down(rgb,2),down(al,2))
def lights():
    N=800;H=1.5;x,z,r,t=axes(N,H);n=24;K=24
    base=np.clip((.105-np.abs(r-1.13))/.008,0,1); sh=np.sqrt(np.clip(1-((r-1.13)/.105)**2,0,1)); nx=(r-1.13)/.105; lit=.5+.5*np.cos(t+.7)*nx
    metal=(np.array([.10,.11,.14])*(.6+2.0*sh)[...,None]+(np.exp(-((nx-.72*np.cos(t+.7)*1.0)/.13)**2)*.42)[...,None]*np.array([.8,.88,1.]))
    HU=[0,.09,.15,.34,.50,.60,.76,.90]
    for i in range(n):
        L=np.zeros((N,N,3));core=np.zeros((N,N,3));cov=np.zeros((N,N))
        for k in range(K):
            a=TAU*k/K; d=np.hypot(x-1.13*np.sin(a),z-1.13*np.cos(a)); c=np.array(colorsys.hsv_to_rgb(HU[k%8],.93,1)); w=(i/n*3-k/8)%1; b=.34+.95*np.exp(-((min(w,1-w))/.20)**2)
            disc=np.clip((.056-d)/.007,0,1); core+=(disc*(.45+.75*np.exp(-(d/.032)**2))*b)[...,None]*(c*.8+.34*b); cov=np.maximum(cov,disc); L+=(np.exp(-(d/.085)**2)*.55*b+np.exp(-d/.10)*.42*b)[...,None]*c
            hi=np.exp(-(np.hypot(x-1.13*np.sin(a)+.017,z-1.13*np.cos(a)-.019)/.012)**2); core+=(hi*.7*disc)[...,None]
        rgb=metal*base[...,None]*(1-cov[...,None])+core*cov[...,None]+L*(1-cov[...,None]*.6); rgb=np.clip(rgb,0,1); al=np.maximum(base,np.clip(tone(L).max(-1)*1.1,0,1)); rgb=np.where(base[...,None]>.5,rgb,tone(L)*1.1); save('lights',i,down(rgb,2),down(al,2))
def star(x,z,cx,cz,s,I):
    dx,dz=x-cx,z-cz; d=np.hypot(dx,dz); return I*(np.exp(-(d/(s*.16))**2)*1.5+np.exp(-np.abs(dx)/(s*.42)-np.abs(dz)/(s*.022))+np.exp(-np.abs(dz)/(s*.42)-np.abs(dx)/(s*.022))+.35*np.exp(-(d/(s*.42))**2))
def over(base,rgb):
    b=np.asarray(base).astype(float)/255; a=np.clip(rgb.max(-1),0,1); A=a+b[...,3]*(1-a); c=(np.minimum(rgb,1)+b[...,:3]*(b[...,3]*(1-a))[...,None])/np.maximum(A,1e-4)[...,None]; return Image.fromarray((np.clip(np.dstack([c,A]),0,1)*255+.5).astype(np.uint8),'RGBA')
def ice2():
    b=Image.open('f/ice-00.png').convert('RGBA');N=b.width;H=1.7;x,z,r,t=axes(N,H);n=24;g=np.random.default_rng(3);S=[(g.uniform(0,TAU),g.uniform(1.12,1.5),g.uniform(.10,.24),g.random()) for _ in range(16)];Fl=[(g.uniform(0,TAU),g.uniform(1.2,1.6),g.uniform(.008,.017),g.random()) for _ in range(34)]
    for i in range(n):
        L=np.zeros((N,N))
        for a,R,s,p in S:
            u=(i/n+p)%1; I=max(0,np.sin(np.pi*u*2.6)) if u<.385 else 0
            if I: L+=star(x,z,R*np.sin(a),R*np.cos(a),s,I)
        for a,R,s,p in Fl:
            u=(i/n+p)%1; cx=R*np.sin(a)+.05*np.sin(TAU*u);cz=R*np.cos(a)+.12-.28*u
            if cx*cx+cz*cz>1.1: L+=np.exp(-(np.hypot(x-cx,z-cz)/s)**2)*np.sin(np.pi*u)*.9
        over(b,tone(L[...,None]*np.array([1.5,1.8,2.1]))).save(f'f/icy-{i:02d}.png')
def newyear():
    b=Image.open('f/gold-00.png').convert('RGBA');H=1.5;S0=1.78;N=round(b.width*S0/H/2)*2;c=Image.new('RGBA',(N,N));o=(N-b.width)//2;c.paste(b,(o,o));x,z,r,t=axes(N,S0);n=36;g=np.random.default_rng(12)
    cols=[(1,.74,.28),(1,.35,.45),(.45,.75,1),(1,.9,.6),(.65,1,.6),(.85,.5,1)]
    B=[(a,R,k/7,cols[k%6],g.uniform(0,TAU)) for k,(a,R) in enumerate(((-.75,1.38),(.8,1.36),(0.05,1.42),(-1.55,1.40),(1.62,1.40),(-2.2,1.42),(2.25,1.40)))]; T=[(g.uniform(-2.5,2.5),g.choice((1.05,1.27)),g.uniform(.10,.2),g.random()) for _ in range(14)]
    for i in range(n):
        L=np.zeros((N,N,3))
        for a,R,p,co,ph in B:
            u=(i/n+p)%1
            if u>.55: continue
            v=u/.55; cx,cz=R*np.sin(a),R*np.cos(a); e=1-(1-v)**2.6; fade=(1-v)**1.1
            for k in range(18):
                q=ph+TAU*k/18; Lg=.34*(1 if k%2 else .72)
                for s in range(7):
                    es=max(0,e-s*.045*(1-v)-s*.012); px=cx+np.sin(q)*Lg*es; pz=cz+np.cos(q)*Lg*es-.10*v*v; L+=(np.exp(-(((x-px)**2+(z-pz)**2)/(.0105*(1-.09*s))**2))*fade*(1-s/8)*1.5)[...,None]*(np.array(co)*.8+.25*(s==0))
            L+=(np.exp(-(np.hypot(x-cx,z-cz)/.16)**2)*max(0,1-v*2.5)*.8)[...,None]*np.array(co)
        for a,R,s,p in T:
            u=(i/n*2+p)%1
            if u<.3: L+=star(x,z,R*np.sin(a),R*np.cos(a),s,np.sin(np.pi*u/.3))[...,None]*np.array([1.4,1.25,1.])
        over(c,tone(L*1.4)*np.clip((S0-np.maximum(abs(x),abs(z)))/.08,0,1)[...,None]).save(f'f/ny-{i:02d}.png')
for k in sys.argv[1:]: globals()[k]()
