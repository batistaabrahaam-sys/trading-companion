# rings around the photo (radius 1): wheel, leaves, ice, water, gold, chrome
import sys,time; from lib3 import *
from mathutils import Matrix,Vector,Euler; import random
which=sys.argv[1]; n=int(sys.argv[2]); out=sys.argv[3]; res=int(sys.argv[4]); sp=int(sys.argv[5]); only=sys.argv[6] if len(sys.argv)>6 else None
reset(); random.seed(7); rng=np.random.default_rng(7); C=bpy.context.collection; TAU=2*math.pi
def torus(R,r,m,flat=1.,seg=256):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=seg,minor_segments=48,rotation=(math.pi/2,0,0)); o=bpy.context.object; o.scale=(1,1,flat); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons)); return o
def grid(h=.018,f=(-.5,.6),e=1.6): return G((-e,e),f,(-e,e),h)
def pol(g): return np.sqrt(g.x**2+g.z**2),np.arctan2(g.x,g.z)
def glassy(nm,edge,mid,a0,rough,em,es):
    m=mat(nm,mid,0,rough,1.); nt=m.node_tree; b=nt.nodes['Principled BSDF']; lw=nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value=.45
    r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(*mid,1); r.color_ramp.elements[1].color=(*edge,1); r.color_ramp.elements[1].position=.75; nt.links.new(lw.outputs['Facing'],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    q=nt.nodes.new('ShaderNodeMapRange'); q.inputs['From Max'].default_value=.6; q.inputs['To Min'].default_value=a0; nt.links.new(lw.outputs['Facing'],q.inputs['Value']); nt.links.new(q.outputs[0],b.inputs['Alpha'])
    b.inputs['Emission Color'].default_value=(*em,1); b.inputs['Emission Strength'].default_value=es; b.inputs['Specular IOR Level'].default_value=1.; return m
upd=lambda i:None
half=1.6
if which=='wheel':
    half=1.62; g=grid(.013); r,t=pol(g); al=mat('al',(.70,.72,.76),1,.2,.3); dk=mat('dk',(.03,.032,.036),.8,.3,.5); rub=mat('rub',(.016,.016,.017),0,.55); red=mat('red',(.62,.01,.015),.1,.25,1.); disc=mat('disc',(.45,.46,.48),1,.3)
    spin=bpy.data.objects.new('spin',None); C.objects.link(spin)
    def add(d,nm,m,sp_=True):
        o=mesh(g,d,nm,m)
        if sp_: o.parent=spin
        return o
    N=60; tread=.02*smax(np.cos(t*N+np.abs(g.f)*14)*1.,-.4+0*r,.1)
    ty=np.sqrt(np.maximum(np.abs(r-1.445)-.045,0)**2+np.maximum(np.abs(g.f)-.13,0)**2)-.075; ty=ty+np.where(r>1.5,.018*(np.cos(t*N)>.55),0)
    for q in (1.405,1.47): ty=smax(ty,-(np.abs(r-q)-.006),.012)
    add(ty,'tyre',rub)
    # letters on the side of the tyre: five marks, so that it repeats every fifth of a turn
    K=5; tt=(t+TAU/(2*K))%(TAU/K)-TAU/(2*K); add(smax(smax(np.abs(r-1.44)-.020,np.abs(np.abs(tt)-.16)-.09,.01),np.abs(g.f-.2)-.012,.01),'mark',mat('w',(.8,.8,.82),0,.4))
    add(np.sqrt((np.maximum(np.abs(r-1.325)-.02,0))**2+(np.maximum(np.abs(g.f-.12)-.06,0))**2)-.018,'lip',al)
    # double spokes that go from the lip to the photo
    w=np.minimum(np.abs(tt-.17+.10*(1.32-r)),np.abs(tt+.17-.10*(1.32-r)))*r-.052; add(smax(smax(w,np.abs(g.f-.04-.25*(1.32-r))-.05,.03),np.abs(r-1.16)-.175,.02),'spokes',al)
    add(np.sqrt(np.maximum(np.abs(r-1.02)-.03,0)**2+(g.f-.10)**2)-.03,'inner',dk)
    bt=(tt); add(np.sqrt(((np.abs(tt))*1.325)**2+(r-1.325)**2+(g.f-.205)**2)-.020,'bolts',al)
    dd=smax(smax(np.abs(r-1.13)-.13,np.abs(g.f+.08)-.02,.01),-(np.sqrt(((((t*25/TAU)%1)-.5)*TAU/25*1.13)**2+(r-1.13-.03*np.sin(t*25))**2)-.022),.008); add(dd,'disc',disc)
    add(smax(smax(np.abs(r-1.15)-.12,np.abs(t-2.2)-.34,.03),np.abs(g.f+.02)-.05,.03),'caliper',red,False)
    add(smax(np.abs(r-1.16)-.17,np.abs(g.f+.2)-.02,.01),'back',dk,False)
    upd=lambda i: setattr(spin,'rotation_euler',(0,TAU/5*i/n,0))
elif which=='leaves':
    half=1.66; bark=mat('bark',(.10,.045,.018),0,.7,noise=.6,nscale=18)
    g=grid(.016,(-.35,.35)); r,t=pol(g); d=None
    for k,(a,ph) in enumerate(((.055,0),(.055,2.1),(.045,4.2))):
        q=np.sqrt((r-1.13-a*np.cos(5*t+ph))**2+(g.f-a*np.sin(5*t+ph))**2)-(.042-.006*k); d=q if d is None else smin(d,q,.02)
    mesh(g,d,'vine',bark)
    def leafmat(c1,c2):
        m=mat('leaf',c1,0,.38,.25); nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Subsurface Weight'].default_value=.15
        uv=nt.nodes.new('ShaderNodeVertexColor'); uv.layer_name='c'; r_=nt.nodes.new('ShaderNodeValToRGB'); r_.color_ramp.elements[0].color=(*c1,1); r_.color_ramp.elements[1].color=(*c2,1); nt.links.new(uv.outputs[0],r_.inputs[0]); nt.links.new(r_.outputs[0],b.inputs['Base Color']); return m
    ms=[leafmat(*c) for c in (((.018,.13,.012),(.22,.48,.05)),((.03,.20,.02),(.42,.62,.08)),((.012,.09,.02),(.10,.34,.06)),((.20,.17,.01),(.75,.55,.06)),((.25,.05,.008),(.85,.26,.03)))]
    def leaf(m):
        a=np.linspace(0,1,26); b=np.linspace(-1,1,17); V=[];col=[];F=[]
        for u in a:
            wd=.30*(math.sin(math.pi*min(1,u**.72)))**1.15*(1-.25*u)+.002
            for v in b:
                vein=.018*math.cos((u-.35*abs(v))*52)*(1-abs(v))*wd/.3; ed=1+.05*math.sin(u*70)*(abs(v)>.95)
                V.append((v*wd*ed, .16*abs(v)**1.4*wd/.3*.6-.22*u*u+vein*.5, u)); col.append(min(1,max(0,.35*abs(v)+.25*u+.9*max(0,1-abs(v)*9)+.25*max(0,math.cos((u-.35*abs(v))*52)-.75)*4*.5)))
        W=len(b)
        for i in range(len(a)-1):
            for j in range(W-1): F.append((i*W+j,i*W+j+1,(i+1)*W+j+1,(i+1)*W+j))
        me=bpy.data.meshes.new('l'); me.from_pydata(V,[],F); ca=me.color_attributes.new('c','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',np.array([(c,c,c,1) for c in col],np.float32).ravel()); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.materials.append(m); so=bpy.data.objects.new('l',me); s=so.modifiers.new('t','SOLIDIFY'); s.thickness=.012; C.objects.link(so); return so
    L=[]
    for k in range(96):
        a=TAU*k/96+random.uniform(-.05,.05); o=leaf(ms[random.choices(range(5),(5,5,5,1.4,1.0))[0]]); o.rotation_mode='QUATERNION'
        s=random.uniform(.34,.50); tilt=random.choice((-1,1))*random.uniform(.5,1.25); L.append((o,a,s,tilt,random.uniform(-.75,-.1),random.uniform(1.08,1.20),random.uniform(.03,.17),random.uniform(0,TAU),random.choice((1,1,2)),random.uniform(-.5,.5)))
    def upd(i):
        p=TAU*i/n
        for o,a,s,tilt,lean,R_,dep,ph,fq,tw in L:
            gust=.16*math.sin(p-a)+.09*math.sin(fq*p*2+ph)
            rot=Euler((0,a+tilt+gust,0)).to_quaternion()@Euler((lean*1.0+.22*math.sin(fq*p+ph),0,0)).to_quaternion()@Euler((0,0,tw+.3*math.sin(p*fq+ph+1))).to_quaternion()
            o.rotation_quaternion=rot; o.location=(R_*math.sin(a),-dep,R_*math.cos(a)); o.scale=(s*1.05,s,s)
elif which=='ice':
    half=1.7; ice=glassy('ice',(.72,.93,1.),(.04,.30,.72),.62,.05,(.03,.30,.75),.35)
    fro=mat('fro',(.35,.68,.95),0,.35,.6,noise=.9,nscale=14)
    g=grid(.016,(-.3,.35)); r,t=pol(g); mesh(g,np.sqrt((r-1.09)**2+g.f**2)-.085-.018*np.cos(9*t+1)-.014*np.cos(23*t)-.01*np.cos(41*t+g.f*20),'ring',fro)
    def crystal(L_,w,k=6):
        V=[(w*math.cos(TAU*j/k)*random.uniform(.85,1.1),w*math.sin(TAU*j/k)*.8,-.12) for j in range(k)]+[(w*.86*math.cos(TAU*j/k),w*.7*math.sin(TAU*j/k),L_*random.uniform(.62,.76)) for j in range(k)]+[(random.uniform(-.2,.2)*w,0,L_)]
        F=[(j,(j+1)%k,k+(j+1)%k,k+j) for j in range(k)]+[(k+j,k+(j+1)%k,2*k) for j in range(k)]
        me=bpy.data.meshes.new('x'); me.from_pydata(V,[],F); me.materials.append(ice); o=bpy.data.objects.new('x',me); bv=o.modifiers.new('b','BEVEL'); bv.width=.006; bv.segments=2; C.objects.link(o); return o
    for k in range(92):
        a=TAU*k/92+random.uniform(-.04,.04); big=.5+.5*math.cos(a*4+.6)*math.cos(a*3); l=random.uniform(.16,.30)+.26*max(0,big)*random.random(); o=crystal(l,random.uniform(.035,.07)+.04*l); o.rotation_mode='QUATERNION'
        o.rotation_quaternion=Euler((0,a+random.uniform(-.45,.45),0)).to_quaternion()@Euler((random.uniform(-.1,.75),0,0)).to_quaternion(); o.location=(1.1*math.sin(a),-random.uniform(-.04,.06),1.1*math.cos(a))
elif which=='water':
    half=1.6; wa=glassy('water',(.45,.85,1.),(.004,.12,.42),.60,.02,(.0,.16,.42),.3)
    g=grid(.017,(-.4,.4)); r,t=pol(g); cur=[None]; dr=[(random.uniform(0,TAU),random.uniform(1.28,1.46),random.uniform(.022,.05),random.randint(0,99)/99,random.choice((1,1,2))) for _ in range(26)]
    def upd(i):
        if cur[0]: bpy.data.objects.remove(cur[0])
        p=TAU*i/n; rad=.115+.030*np.cos(4*t-p)+.022*np.cos(7*t+p+1)+.014*np.cos(13*t-2*p); c=1.13+.030*np.cos(3*t+p)+.022*np.cos(8*t-p+2)
        d=np.sqrt((r-c)**2+(g.f*.9-.05*np.cos(5*t-p))**2)-rad+.012*np.cos(17*t-2*p+g.f*16)
        for a,rr,s,ph,fq in dr:
            u=(i/n+ph)%1; R_=1.2+(rr-1.14)*4*u*(1-u); a2=a+.55*(u-.5); x,z=R_*math.sin(a2),R_*math.cos(a2)
            sl=(slice(max(0,int((x-.2-g.o[0])/g.h)),int((x+.2-g.o[0])/g.h)),slice(None),slice(max(0,int((z-.2-g.o[2])/g.h)),int((z+.2-g.o[2])/g.h)))
            q=np.sqrt((g.x[sl[0]]-x)**2+g.f**2+(g.z[:,:,sl[2]]-z)**2)-s*(1-.5*abs(2*u-1)); d[sl]=smin(d[sl],q,.09)
        cur[0]=mesh(g,d,'w',wa)
elif which in('gold','chrome'):
    half=1.5; go=mat('gold',(1.,.66,.24),1,.13) if which=='gold' else mat('cr',(.86,.88,.92),1,.08); dk=mat('dk',(.012,.013,.03),.3,.12,1.)
    g=grid(.013,(-.3,.4),1.5); r,t=pol(g)
    if which=='gold':
        mesh(g,np.sqrt((r-1.05)**2+(g.f-.02)**2)-.045,'a',go); mesh(g,np.sqrt((r-1.27)**2+(g.f-.02)**2)-.05,'b',go); mesh(g,smax(np.abs(r-1.16)-.09,np.abs(g.f+.02)-.04,.02),'c',dk)
        K=28; tt=((t/TAU*K)%1-.5)*TAU/K*1.16; dm=mat('dia',(1,1,1),0,.0); b=dm.node_tree.nodes['Principled BSDF']; b.inputs['Metallic'].default_value=.75; b.inputs['Base Color'].default_value=(.95,.97,1,1)
        # stones all around, except behind the number
        for k in range(K):
            a=TAU*(k+.5)/K
            if abs(((a-math.pi+math.pi)%TAU)-math.pi)<.62: continue
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=5,radius=.056,location=(1.16*math.sin(a),-.05,1.16*math.cos(a)),rotation=(math.pi/2,a,0)); bpy.context.object.data.materials.append(dm)
        cu=bpy.data.curves.new('t','FONT'); cu.body='2027'; cu.size=.56; cu.extrude=.05; cu.bevel_depth=.014; cu.bevel_resolution=4; cu.align_x='CENTER'; cu.align_y='CENTER'
        import glob; f=[p for p in sys.argv if p.endswith('.ttf')]; cu.font=bpy.data.fonts.load(f[0]) if f else cu.font
        o=bpy.data.objects.new('t',cu); o.rotation_euler=(math.pi/2,0,0); o.location=(0,-.27,-1.17); cu.materials.append(mat('num',(1.,.70,.28),1,.28,0,(1,.55,.12),.55)); C.objects.link(o)
        mesh(g,smax(np.sqrt(np.maximum(np.abs(g.x)-.52,0)**2+(g.z+1.17)**2)-.25,np.abs(g.f-.12)-.05,.05),'pl',dk); q=np.abs(np.sqrt(np.maximum(np.abs(g.x)-.52,0)**2+(g.z+1.17)**2)-.25); mesh(g,np.sqrt(q**2+(g.f-.15)**2)-.026,'pb',go)
    else:
        mesh(g,np.sqrt((r-1.10)**2*.6+(g.f)**2)-.062,'a',go); mesh(g,np.sqrt((r-1.03)**2+(g.f-.05)**2)-.018,'b',go)
studio(res,half,0,sp)

for i in (range(n) if only is None else [int(x) for x in only.split(',')]): upd(i); render(f'{out}{i:02d}.png')
