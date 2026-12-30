import numpy as np; from PIL import Image, ImageFilter
h=Image.open('../../public/iglu/head.webp').convert('RGBA'); bb=h.getchannel('A').point(lambda v:255*(v>20)).getbbox(); print(bb)
k=(bb[2]-bb[0])/(440-62); C=(bb[0]+(280-62)*k, bb[1]+(229-98)*k); R=106*k; print(k,C,R)
a=np.asarray(h).astype(float)/255; H,W=a.shape[:2]; y,x=np.mgrid[0:H,0:W]; d=np.hypot(x-C[0],y-C[1])
rgb=a[...,:3].copy(); al=a[...,3]*np.clip(d-R*1.0,0,1)
# a rounded lip around the opening, lit from the top left like the rest of the head
w=.085*R; u=(d-R)/w; ang=np.arctan2(y-C[1],x-C[0]); m=np.clip((1-u)*w/2,0,1)*(u>0); n=(2*u-1); lz=np.sqrt(np.clip(1-n**2,0,1)); nx,ny=n*np.cos(ang),n*np.sin(ang)
l=np.clip(nx*-.45+ny*-.65+lz*.62,0,1); c=.20+.62*l+.55*np.clip(l,0,1)**14-.10*np.exp(-((n-.3)/.25)**2); c=np.clip(c,0,1)
lip=np.dstack([c*.97,c*.985,c]); rgb=rgb*(1-m[...,None])+lip*m[...,None]
sh=np.exp(-np.clip(u-1,0,None)*1.6)*(u>1)*.45; rgb*=1-sh[...,None]
al=np.where(u>0,np.maximum(al,m*1.0),np.clip(1+(d-R),0,1)*m); al=np.where(d<R-1,0,np.maximum(al,0))
S=2*max(C[0]-bb[0],bb[2]-C[0],0); cx=(bb[0]+bb[2])/2; cy=(bb[1]+bb[3])/2; side=int(max(bb[2]-bb[0],bb[3]-bb[1])*1.03)
im=Image.fromarray((np.dstack([rgb,al])*255).clip(0,255).astype(np.uint8),'RGBA').crop((int(cx-side/2),int(cy-side/2),int(cx-side/2)+side,int(cy-side/2)+side)).resize((480,480),Image.LANCZOS); im.save('f/penguin-00.png')
print('half',side/2/R,'x',(cx-C[0])/R,'y',-(cy-C[1])/R)
