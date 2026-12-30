# still frames around the photo (radius 1): snake, peak (snowy mountain), shark (open mouth)
import sys,random; from lib3 import *
from mathutils import Matrix,Vector
which=sys.argv[1]; out=sys.argv[2]; res=int(sys.argv[3]); sp=int(sys.argv[4])
reset(); random.seed(5); rng=np.random.default_rng(5); C=bpy.context.collection; TAU=2*math.pi
def painted(nm,rough=.35,coat=.3,metal=0.,spec=.5,sss=0.):
    """a material that takes its colour from the vertices"""
    m=mat(nm,(1,1,1),metal,rough,coat); nt=m.node_tree; b=nt.nodes['Principled BSDF']; c=nt.nodes.new('ShaderNodeVertexColor'); c.layer_name='c'
    nt.links.new(c.outputs[0],b.inputs['Base Color']); b.inputs['Specular IOR Level'].default_value=spec
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.08,.03,.02)
    return m
def paint(o,col):
    me=o.data; a=me.color_attributes.new('c','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype(np.float32).ravel()); return o
def verts(o): v=np.empty(len(o.data.vertices)*3,np.float32); o.data.vertices.foreach_get('co',v); v=v.reshape(-1,3); return v[:,0],-v[:,1],v[:,2]
def quads(V,nu,nv,m,col=None,wrap=True):
    i,j=np.meshgrid(np.arange(nu-1),np.arange(nv if wrap else nv-1),indexing='ij'); j2=(j+1)%nv; F=np.stack([i*nv+j,i*nv+j2,(i+1)*nv+j2,(i+1)*nv+j],-1).reshape(-1,4)
    me=bpy.data.meshes.new('q'); me.from_pydata(V.reshape(-1,3).tolist(),[],F.tolist()); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.update(); me.materials.append(m)
    o=bpy.data.objects.new('q',me); C.objects.link(o); return paint(o,col.reshape(-1,3)) if col is not None else o
def ball(r,c,m,s=(1,1,1),rot=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=r,location=(c[0],-c[1],c[2])); o=bpy.context.object; o.scale=s
    if rot: o.rotation_euler=rot
    o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); return o
def mix(a,b,k): k=np.clip(k,0,1)[...,None]; return np.array(a)*(1-k)+np.array(b)*k
def noise(n,oct=5,seed=1,base=4):
    """tileable-ish value noise on a grid of n points a side, as a sampler of (u,v) in 0..1"""
    r=np.random.default_rng(seed); L=[(r.random((base*2**k+2,)*2),base*2**k) for k in range(oct)]
    def f(u,v,ridged=False):
        s=0;w=1;t=0;amp=1
        for g_,m in L:
            q=map_coordinates(g_,[np.clip(u,0,1)*m,np.clip(v,0,1)*m],order=3,mode='nearest'); q=np.clip(q,0,1)
            if ridged: q=(1-np.abs(2*q-1))**2; s=s+q*amp*w; w=np.clip(q*1.7,0,1)
            else: s=s+q*amp
            t+=amp; amp*=.5
        return s/t
    return f
half=1.6; cz=0
if which=='snake':
    half=1.62; K=3.5; T0,T1=-.35,2*TAU-.62; turn=math.radians(118)
    def path(a):
        end=np.clip((a-(T1-.75))/.75,0,1); end=end*end*(3-2*end); R=1.15+.085*np.cos(K*a); f=.02+.10*np.sin(K*a)
        R=R*(1-end)+(1.17+.05*end)*end; f=f*(1-end)+.30*end; t=a+turn; return np.stack([R*np.sin(t),f,R*np.cos(t)],-1)
    n,m_=5200,112; a=np.linspace(T0,T1,n); P=path(a); T=np.gradient(P,axis=0); ds=np.linalg.norm(T,axis=1); s=np.cumsum(ds); L=s[-1]; T/=ds[:,None]
    O=P*np.array([1,0,1]); O/=np.linalg.norm(O,axis=1)[:,None]; N=np.cross(T,O); N/=np.linalg.norm(N,axis=1)[:,None]; N*=np.sign(N[:,1])[:,None]; B=np.cross(N,T); B*=np.sign((B*O).sum(1))[:,None]   # N looks at the viewer, B away from the photo
    left=L-s; w=np.interp(s,[0,.5,1.6,3.2,L-1.3,L-.8,L-.6],[.006,.028,.068,.100,.102,.084,.078])
    # the head: narrow neck, wide jaw, blunt snout
    hw=np.interp(left,[0,.015,.05,.13,.27,.41,.52,.64,.78],[.0,.060,.098,.130,.178,.212,.186,.100,.082]); hh=np.interp(left,[0,.015,.06,.16,.29,.42,.54,.66,.78],[0,.040,.066,.088,.116,.122,.108,.086,.080])
    k=np.clip((.78-left)/.16,0,1); W=w*(1-k)+hw*k; H=w*(1-k)+hh*k
    ph=np.linspace(0,TAU,m_,endpoint=False); cb,cn=np.cos(ph),np.sin(ph); S_,PH=np.meshgrid(s,ph,indexing='ij'); body=1-k[:,None]
    # scales: diamonds laid in rows, each a little raised at the tip
    ring_=28; row=S_/.040; col_=PH/TAU*ring_; u=(row+col_)/2; v=(row-col_)/2; fu,fv=u%1-.5,v%1-.5; e=np.maximum(np.abs(fu),np.abs(fv)); scale=(1-np.clip((e-.30)/.2,0,1)**2)*.75+.25*(fu+fv+1)/2
    th=np.clip(W/.07,0,1)[:,None]; disp=.0085*scale*th*(body*.85+.15)
    # brows and the line of the mouth
    lf=left[:,None]; brow=.026*np.exp(-((lf-.235)/.08)**2)*np.exp(-((np.abs(np.cos(PH))-.72)/.18)**2)*(np.sin(PH)>0); mouth=.012*np.exp(-((np.sin(PH)-.02)/.10)**2)*(lf<.44)
    r_=disp+brow-mouth; X=P[:,None]+B[:,None]*((W[:,None]+r_)*cb)[...,None]+N[:,None]*((H[:,None]+r_)*cn)[...,None]
    back=np.sin(PH); dm=np.abs(((S_/.34)%1)-.5)*2; pat=dm*1.0+np.abs(PH-TAU/4)/.95; pat=np.where(back>-.2,pat,9)
    g1,g2=(.004,.10,.030),(.012,.27,.065); c=mix(g1,g2,scale); c=mix(c,(.006,.035,.018),1-np.clip((np.abs(pat-1.0)-.10)/.06,0,1)); c=mix(c,(.78,.42,.03),np.clip((.86-pat)/.08,0,1)*(.55+.45*scale)); c=mix(c,(.70,.66,.30),np.clip((-back-.30)/.25,0,1)); c=c*(.35+.65*np.clip((.5-e)/.12,0,1))[...,None]
    hd=k[:,None]*np.clip((.52-lf)/.10,0,1); hc=mix((.006,.13,.035),(.018,.32,.075),np.clip(np.sin(PH),0,1)); hc=mix(hc,(.75,.60,.16),np.clip((-np.sin(PH)-.05)/.2,0,1)); hc=mix(hc,(.005,.03,.014),np.exp(-((np.abs(np.cos(PH))-.80)/.10)**2)*(lf>.26)*(np.sin(PH)>0)*.95); hc=mix(hc,(.004,.02,.01),np.exp(-((np.sin(PH)-.02)/.05)**2)*(lf<.44)*.9)
    c=c*(1-hd[...,None])+hc*hd[...,None]
    quads(np.stack([X[...,0],-X[...,1],X[...,2]],-1),n,m_,painted('skin',.27,.6),c)
    i=np.argmin(np.abs(left-.22)); bl=lambda q: Vector((q[0],-q[1],q[2]))
    amber=mat('eye',(.95,.42,.01),0,.05,1.,(1,.3,.0),.15); bk=mat('bk',(.002,.002,.002),0,.05,1.)
    for sd in (-1,1):
        q=P[i]+B[i]*sd*.112+N[i]*.070; o=ball(.045,q,amber); d=(B[i]*sd*.55+N[i]*.85); d/=np.linalg.norm(d); p=ball(.045,q+d*.013,bk); fw=bl(T[i]); up=bl(d); side=fw.cross(up); M=Matrix((side*.40,fw*.86,up*.9)).transposed().to_4x4(); M.translation=bl(q+d*.013); p.matrix_world=M
        j=np.argmin(np.abs(left-.028)); ball(.011,P[j]+B[j]*sd*.040+N[j]*.048,bk)
    # forked tongue
    e_=P[-1]; t_=T[-1]; cu=bpy.data.curves.new('t','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0095; cu.materials.append(mat('ton',(.75,.01,.04),0,.3,.6))
    for sd in (-1,1):
        q=[e_-t_*.03-N[-1]*.005,e_+t_*.07+N[-1]*.02,e_+t_*.15+N[-1]*.02+B[-1]*sd*.012,e_+t_*.23+N[-1]*.0+B[-1]*(sd*.055+.01)]; z=cu.splines.new('NURBS'); z.points.add(3); z.use_endpoint_u=True; z.order_u=3
        for pt,x,ra in zip(z.points,q,(1,1,.8,.25)): pt.co=(x[0],-x[1],x[2],1); pt.radius=ra
    C.objects.link(bpy.data.objects.new('t',cu))
elif which=='peak':
    half=1.80; cz=.18; nz=noise(0,6,3,5); n2=noise(0,5,8,6); snow=painted('m',.62,.0,0,.35,.0)
    # the range behind the photo: a heightfield that faces the viewer
    nx,ny=900,620; x=np.linspace(-1.62,1.62,nx); y=np.linspace(0,1.5,ny); Xg,Yg=np.meshgrid(x,y,indexing='ij'); H=np.full_like(Xg,-9.)
    rid=nz((Xg+1.7)/3.4,Yg/3.4,True); fine=n2((Xg+1.7)/3.4*1.0,Yg/3.4*1.0,True)
    for px,py,ph_,sl in ((.10,.62,1.92,1.42),(-.62,.52,1.42,1.15),(.76,.50,1.36,1.2),(-1.05,.40,.98,1.2),(1.10,.40,.90,1.25),(-.28,.80,1.62,1.5),(.46,.86,1.56,1.5)):
        dx,dy=Xg-px,Yg-py; an=np.arctan2(dy,dx); d=np.hypot(dx,dy*1.05); d=d*(1+.10*np.cos(an*3+px*9)+.07*np.cos(an*7+px*5)); H=np.maximum(H,ph_-sl*d**.92+.0*d)
    H=H+(rid-.45)*.42+(fine-.45)*.13; gx,gy=np.gradient(H,x,y); slope=np.hypot(gx,gy); 
    cv=np.gradient(gx,x,axis=0)+np.gradient(gy,y,axis=1); lim=np.interp(H,[-.2,.5,1.2,1.8],[1.7,2.2,2.9,3.4])+(fine-.5)*1.8; k=np.clip((lim-slope)/.25,0,1)
    c=mix(mix((.030,.038,.055),(.12,.13,.16),fine*1.3-.2),(.86,.91,1.),k); H=H+k*.018-2.6*np.maximum(np.abs(Xg)-.98,0)**1.15; keep=(np.hypot(Xg,H)>1.0)&(np.abs(Xg)<1.42)&(H>-.45)
    V=np.stack([Xg,Yg+.10,H],-1); o=quads(V,nx,ny,snow,c,False); bm=__import__('bmesh').new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); kp=keep.ravel(); __import__('bmesh').ops.delete(bm,geom=[v for v in bm.verts if not kp[v.index]],context='VERTS'); bm.to_mesh(o.data); bm.free()
    # only what stays outside the photo and inside a soft outline is seen: the rest is behind the ring
    g=G((-1.75,1.75),(-.35,.55),(-1.75,1.1),.0125); r=np.sqrt(g.x**2+g.z**2); t=np.arctan2(g.x,-g.z)
    U=(np.broadcast_to(g.x,g.shape)+1.8)/3.6; Vv=(np.broadcast_to(g.z,g.shape)+1.8)/3.6; F_=np.broadcast_to(g.f,g.shape); lump=nz(U,Vv,True)[...]; lf_=n2(np.clip(U+F_*.35,0,1),np.clip(Vv+F_*.35,0,1),True)
    wdt=.050+.10*np.clip(np.cos(t)+.75,0,1)+.12*np.clip(np.cos(t),0,1); mid=.98+wdt; rock=np.sqrt(np.maximum(np.abs(r-mid)/wdt,0)**2+((g.f-.05)/(.13+.13*np.clip(np.cos(t),0,1)))**2)-1; rock=rock*wdt*.8+(lf_-.5)*-.085+(lump-.5)*-.05
    rock=smax(rock,1.0-r,.02); ro=mesh(g,rock,'rock',snow); X_,F2,Z_=verts(ro); ro.data.update(); nrm=np.empty(len(ro.data.vertices)*3,np.float32); ro.data.vertices.foreach_get('normal',nrm); nrm=-nrm.reshape(-1,3)
    q=n2((X_+1.8)/3.6,(Z_+1.8)/3.6,True); k=np.clip((nrm[:,2]*.8-nrm[:,1]*.75-.34+(.50-q)*1.3)/.18,0,1); paint(ro,mix(mix((.028,.036,.052),(.13,.14,.17),q*1.3-.2),(.86,.91,1.),k))
    # pines with snow
    gr=painted('pine',.6,0,0,.3)
    def pine(px,pf,pz,h_):
        nu,nv=90,72; u=np.linspace(0,1,nu); v=np.linspace(0,TAU,nv,endpoint=False); Ug,Vg=np.meshgrid(u,v,indexing='ij'); ti=5; fr=(Ug*ti)%1; ph0=random.random()*6
        rad=(1-Ug)*.30*(1.12-.62*fr)*(1+.16*np.cos(Vg*9+np.floor(Ug*ti)*2+ph0)*(1-fr)); z=Ug*h_-.06*h_*(1-fr)*np.abs(np.cos(Vg*4.5+ph0))
        c=mix((.006,.055,.035),(.012,.10,.055),fr); c=mix(c,(.88,.93,1.),np.clip((fr-.30+.22*np.cos(Vg*9+ph0)+.18*np.cos(Vg))/.15,0,1)*.96); quads(np.stack([px+rad*h_*np.cos(Vg),-pf-rad*h_*np.sin(Vg),pz+z],-1),nu,nv,gr,c)
    for a,rr,h_,f in ((-.98,1.24,.40,.24),(-.78,1.30,.50,.30),(-.60,1.36,.38,.36),(-1.17,1.22,.28,.2),(.74,1.29,.42,.30),(.92,1.27,.54,.26),(1.10,1.23,.36,.22),(.56,1.37,.32,.36),(-.42,1.40,.24,.38),(.38,1.41,.22,.38)): pine(rr*math.sin(a),f,-rr*math.cos(a)-.06,h_)
elif which=='shark':
    half=1.80; cz=.20; g=G((-1.75,1.75),(-.7,1.25),(-1.75,2.05),.0135); X,F_,Z=g.x,g.f,g.z; r=np.sqrt(X**2+Z**2)
    skin=painted('skin',.34,.35); gum=mat('gum',(.50,.035,.045),0,.22,.8,noise=.25,nscale=16,ncol=(.30,.012,.02)); gum.node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value=.2
    ivory=mat('tooth',(.90,.88,.80),0,.16,.7); bk=mat('bk',(.003,.003,.004),0,.06,1.)
    cut=-.42-F_
    S=ell(g,(1.52,1.02,1.80),(0,-.30,.06),2.1); S=S-.34*np.exp(-(X/.46)**2-((Z-1.36)/.34)**2)-.10*np.exp(-((np.abs(X)-.98)/.22)**2-((Z-.98)/.20)**2)-.12*np.exp(-(X/.8)**2-((Z+1.25)/.2)**2)
    side=[(.34,1.83),(.66,1.60),(1.02,1.27),(1.31,.86),(1.43,.35),(1.42,-.20),(1.25,-.76),(.90,-1.20),(.45,-1.42)]
    out_=poly(g,[(0,1.92)]+side+[(0,-1.47)]+[(-x,z) for x,z in side[::-1]],2)
    op=np.sqrt((X/1.13)**2+((Z-.01)/1.13)**2)-1; body=smax(smax(smax(S,out_,.30),-op,.10),cut,.02)
    for i in range(4): body=smax(body,-(np.maximum(np.abs(np.abs(X)-(1.385-.075*i)+.18*(Z+.22)**2)-.011,np.abs(Z+.22)-.30+.03*i)+.0*F_),.02) if False else groove(body,S,0,np.maximum(np.abs(np.abs(X)-(1.375-.06*i)+.22*(Z+.18)**2)-.010,np.abs(Z+.18)-.24+.02*i),.07,.02)
    for s in (-1,1): body=smax(body,-(np.sqrt((X-s*.25)**2+((Z-1.30)*1.8+s*(X-s*.25)*.7)**2+((F_-.92)*.5)**2)-.050),.03)
    o=mesh(g,body,'skin',skin)
    fin=poly(g,[(1.15,-.30),(1.45,-.42),(1.74,-.98),(1.70,-1.12),(1.42,-1.00),(1.00,-.98)],1,True); o2=mesh(g,smax(np.abs(F_+.30)-.075,fin,.10),'fin',skin)
    nz=noise(0,5,4,14); 
    for ob in (o,o2):
        x_,f_,z_=verts(ob); q=nz((x_+1.8)/3.8,(z_+1.8)/3.9); edge=z_-(.10+.10*np.cos(x_*5))+(q-.5)*.34; c=mix((.74,.77,.80),(.040,.075,.115),np.clip((edge+.10)/.20,0,1))
        c=mix(c,(.66,.70,.73),np.clip((1.30-.16*np.abs(x_)-z_)/.10,0,1)*np.clip((.80-np.abs(x_))/.25,0,1)*(z_>.6)); c=c*(.72+.56*q)[:,None]
        if ob is o2: c=mix((.040,.075,.115),(.35,.40,.45),np.clip((-1.0-z_+(q-.5)*.3)/.1,0,1))*(.72+.56*q)[:,None]
        paint(ob,c)
    # gums and lips
    lump=.014*np.cos(np.arctan2(X,Z)*26); mesh(g,np.sqrt((r-1.075)**2+((F_-.06)*.62)**2)-.088-lump,'gum',gum)
    def tooth(a,R_,f,L_,w_,lean,curve=0):
        """a flat triangle with saw edges that points at the middle of the mouth"""
        nu,nv=40,28; u=np.linspace(0,1,nu); v=np.linspace(0,TAU,nv,endpoint=False); U,Vv=np.meshgrid(u,v,indexing='ij'); wd=w_*(1-U)**.80*(1+.05*np.cos(U*90)*(np.abs(np.cos(Vv))>.9))+.002; th=.34*w_*(1-U)**.7+.002
        lx=wd*np.cos(Vv)+curve*U**1.6*L_; ly=th*np.sin(Vv)*(1+.4*(np.sin(Vv)>0)); q=-U*L_; ca,sa=math.cos(a),math.sin(a); cl,sl=math.cos(lean),math.sin(lean); rr=R_+q*cl-ly*sl; ff=f-q*sl+ly*cl
        quads(np.stack([rr*sa+lx*ca,-ff,rr*ca-lx*sa],-1),nu,nv,ivory)
    N=24
    for row in (0,1):
        for i in range(N):
            a=TAU*(i+.5+.5*row)/N+random.uniform(-.02,.02); up=.5+.5*math.cos(a); L_=(.215+.10*up*(.5+.5*abs(math.cos(a*2)))-.05*row)*random.uniform(.92,1.08); L_*=.72 if abs(math.cos(a))<.28 else 1
            tooth(a,1.075,.13-.13*row,L_,.108*(.9 if row else 1),.30+.10*row,random.uniform(-.1,.1))
    for s in (-1,1):
        ball(.105,(s*.99,.36,1.00),bk); ball(.020,(s*.99-.03,.462,1.04),mat('gl',(1,1,1),0,.1,0,(1,1,1),2.))
studio(res,half,cz,sp); render(out)
