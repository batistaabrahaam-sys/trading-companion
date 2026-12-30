"""Draws the materials of the Studio desk (public/station/*-hd.webp). Needs numpy, scipy and Pillow. Run from the project folder."""
import numpy as np, sys
from PIL import Image, ImageFilter, ImageDraw
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
OUT='public/station/'
def noise(h,w,sy,sx,seed,wrap=False):
    r=np.random.default_rng(seed);ny,nx=max(2,round(h/sy)),max(2,round(w/sx));a=r.random((ny,nx)).astype('float32')
    p=3;a=np.pad(a,p,mode='wrap' if wrap else 'reflect');im=Image.fromarray(a).resize((round(w*(nx+2*p)/nx),round(h*(ny+2*p)/ny)),Image.BICUBIC)
    oy,ox=round(h*p/ny),round(w*p/nx);return np.asarray(im)[oy:oy+h,ox:ox+w]
def save(a,name,q):
    a=np.clip(a,0,1);im=Image.fromarray((a*255+.5).astype('uint8'));im.save(OUT+name+'.webp',quality=q,method=6);import os;print(name,im.size,os.path.getsize(OUT+name+'.webp')//1024,'KB')
def leather(N=2048,cells=9500):
    r=np.random.default_rng(5)
    # relaxed random points: pebbles of similar size, as in full grain leather
    p=r.random((cells,2))*N
    for _ in range(3):
        g=r.random((cells*14,2))*N;_,i=cKDTree(p,boxsize=N).query(g);s=np.zeros_like(p);c=np.bincount(i,minlength=cells)[:,None]
        d=(g-p[i]+N/2)%N-N/2;np.add.at(s,i,d);p=(p+s/np.maximum(c,1)*.8)%N
    y,x=np.mgrid[0:N,0:N].astype('float32')
    # bend the grid a little so that the creases are not straight
    wx=(noise(N,N,46,46,1,True)-.5)*16+(noise(N,N,15,15,2,True)-.5)*5;wy=(noise(N,N,46,46,3,True)-.5)*16+(noise(N,N,15,15,4,True)-.5)*5
    q=np.stack([(x+wx)%N,(y+wy)%N],-1).reshape(-1,2);d,i=cKDTree(p,boxsize=N).query(q,k=2)
    e=((d[:,1]-d[:,0])).reshape(N,N);one=i[:,0].reshape(N,N)
    depth=.55+.45*noise(N,N,260,260,6,True)
    crease=np.exp(-(e/2.6)**1.35)           # narrow valley between pebbles
    dome=1-np.exp(-e/7.5)                   # each pebble is round
    tone=r.random(cells)[one]
    hgt=dome*4.0*depth-crease*1.5+(noise(N,N,5,5,7,True)-.5)*1.1+(noise(N,N,2.4,2.4,8,True)-.5)*.55+(tone-.5)*1.2
    hgt=gaussian_filter(hgt,.75,mode='wrap')
    gy=(np.roll(hgt,-1,0)-np.roll(hgt,1,0))/2;gx=(np.roll(hgt,-1,1)-np.roll(hgt,1,1))/2
    n=np.stack([-gx,-gy,np.full_like(gx,1.55)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    L=np.array([-.45,-.55,.70]);L/=np.linalg.norm(L);H=L+np.array([0,0,1]);H/=np.linalg.norm(H)
    dif=np.clip(n@L,0,1);spec=np.clip(n@H,0,1)**20
    ao=1-crease*.33*depth
    v=(.30+.58*dif)*ao*(.965+.07*tone)*(.95+.10*noise(N,N,420,420,9,True))+spec*.27
    v=v/np.percentile(v,99.5)*.99
    c=np.stack([v,v**1.04,v**1.09],-1);save(c,'leather-hd',84)
def wood(W=3840,H=2400):
    r=np.random.default_rng(21);out=np.zeros((H,W,3),'float32');edges=[0]
    while edges[-1]<H-250:edges.append(edges[-1]+int(r.integers(430,520)))
    edges[-1]=H;k=0
    for a,b in zip(edges,edges[1:]):
        h=b-a;k+=1;y,x=np.mgrid[0:h,0:W].astype('float32')
        # a plank is a slice of a trunk: the distance to its heart draws the grain
        cy=h*(.5+r.uniform(-.9,.9));tilt=r.uniform(-.05,.05);dep=90+r.uniform(0,160)+(x-W*r.uniform(.2,.8))*r.uniform(.03,.10)*r.choice([-1,1])
        yy=y-cy+tilt*x+(noise(h,W,260,900,k*10+1)-.5)*190+(noise(h,W,70,420,k*10+2)-.5)*38+(noise(h,W,14,160,k*10+3)-.5)*7
        rad=np.sqrt(yy**2+dep**2)
        sp=21+5*np.sin(rad/170+k);ph=rad/sp;fr=ph-np.floor(ph)
        late=np.clip((fr-.35)/.55,0,1)**2.2*np.clip((1-fr)/.10,0,1)      # slow darkening, sharp end
        yearly=.6+.4*np.sin(np.floor(ph)*12.9898)
        fib=(noise(h,W,1.6,120,k*10+4)-.5)*.5+(noise(h,W,3.4,260,k*10+5)-.5)*.5
        fine=np.random.default_rng(k).random((h,W)).astype('float32');fine=gaussian_filter(fine,(0.5,9))-.5
        po=np.random.default_rng(900+k).random((h,W)).astype('float32')>.9972;po=gaussian_filter(po.astype('float32'),(.55,8.5));po=np.clip(po*42,0,1)*(.35+.65*(1-late))
        v=.90+r.uniform(-.05,.05)-late*.25*yearly-fib*.20-fine*.42-po*.23-(noise(h,W,300,700,k*10+6)-.5)*.10
        fig=(noise(h,W,120,46,k*10+7)-.5)*.035;v+=fig
        dark=np.clip(late*.5+po*.5,0,1);c=np.stack([v,v*(1-.030*dark)-.004,v*(1-.075*dark)-.012],-1)
        s=np.ones(h,'float32');n=np.arange(h);s*=1-.72*np.exp(-n/1.7);s*=1-.62*np.exp(-(h-1-n)/1.9);s*=1-.10*np.exp(-n/9)-.12*np.exp(-(h-1-n)/10);s+=.05*np.exp(-((n-5)/2.0)**2)
        out[a:b]=c*s[:,None,None]
    save(out,'wood-hd',82)
def marble(W=3840,H=2400):
    r=np.random.default_rng(12);S=1
    def crack(p,q,rough,lev):
        pts=[np.array(p,float),np.array(q,float)]
        for _ in range(lev):
            o=[pts[0]]
            for a,b in zip(pts,pts[1:]):
                d=b-a;m=(a+b)/2+np.array([-d[1],d[0]])*r.normal(0,rough);o+= [m,b]
            pts=o;rough*=.93
        return np.array(pts)
    thin=Image.new('F',(W,H),0);wide=Image.new('F',(W,H),0)
    def draw(pts,w,alpha):
        n=len(pts);dt,dw=ImageDraw.Draw(thin),ImageDraw.Draw(wide);ph=r.uniform(0,9)
        for i in range(n-1):
            t=.35+.65*abs(np.sin(i/n*7+ph));a,b=tuple(pts[i]),tuple(pts[i+1]);dt.line([a,b],fill=float(alpha*t),width=max(1,round(w*t)));dw.line([a,b],fill=float(alpha*t),width=max(2,round(w*9*t)))
    def vein(p,q,w,al,dep=0):
        pts=crack(p,q,.13 if dep else .09,10 if not dep else 9);draw(pts,w,al)
        if dep<2:
            for _ in range(r.integers(3,7) if not dep else r.integers(1,3)):
                i=r.integers(len(pts)//8,len(pts)*7//8);ang=np.arctan2(q[1]-p[1],q[0]-p[0])+r.choice([-1,1])*r.uniform(.35,1.0);l=r.uniform(240,900)/(dep+1);s=pts[i];vein(s,s+np.array([np.cos(ang),np.sin(ang)])*l,w*.5,al*.72,dep+1)
    for y0,w,al in((-250,6,.62),(650,8,.72),(1500,5,.55),(2300,7,.62)):vein((-100,y0+r.uniform(-80,80)+800),(W+100,y0-r.uniform(300,900)+300),w,al)
    for _ in range(9):
        p=np.array([r.uniform(0,W),r.uniform(0,H)]);a=r.uniform(-.9,-.1);vein(p,p+np.array([np.cos(a),np.sin(a)])*r.uniform(500,1400),1.6,.32,1)
    t=(gaussian_filter(np.asarray(thin),.75)+gaussian_filter(np.asarray(thin),2.6)*.55)*(.45+.95*noise(H,W,26,34,8));wd=gaussian_filter(np.asarray(wide),16)*.6+gaussian_filter(np.asarray(wide),52)*.75
    cl=(noise(H,W,520,820,1)-.5)*.085+(noise(H,W,190,300,2)-.5)*.045+(noise(H,W,60,90,3)-.5)*.018+(noise(H,W,9,13,6)-.5)*.014
    grain=(np.random.default_rng(3).random((H,W)).astype('float32')-.5);grain=gaussian_filter(grain,.6)*.05
    sm=wd*(.6+.8*noise(H,W,130,200,5))
    v=.965+cl+grain-np.clip(t,0,1)*.42-np.clip(sm,0,1)*.20
    c=np.stack([v,v*1.0+np.clip(sm,0,1)*.004,v+np.clip(sm,0,1)*.014+.004],-1);save(c,'marble-hd',90)
def matte(N=1024):
    r=np.random.default_rng(3);a=r.random((N,N)).astype('float32')-.5;g=gaussian_filter(a,.8,mode='wrap')*.10+gaussian_filter(a,2.2,mode='wrap')*.16
    v=.935+g+(noise(N,N,180,180,4,True)-.5)*.03;save(np.stack([v]*3,-1),'matte-hd',84)
for f in sys.argv[1:] or ('leather','wood','marble','matte'):globals()[f]()
