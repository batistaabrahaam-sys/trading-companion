import numpy as np, bpy, math
from skimage.measure import marching_cubes
from scipy.ndimage import distance_transform_edt, map_coordinates
from PIL import Image, ImageDraw
# x right, f = towards the viewer, z up. Blender: y = -f
class G:
    def __init__(s,x=(-1.95,1.95),f=(-.9,2.2),z=(-1.95,2.05),h=.016):
        s.h=h; s.o=(x[0],f[0],z[0])
        ax=[np.arange(a,b,h,dtype=np.float32) for a,b in (x,f,z)]
        s.x,s.f,s.z=np.meshgrid(*ax,indexing='ij',sparse=True); s.shape=tuple(len(a) for a in ax); s.ax=ax
def smax(a,b,k=.03):
    h=np.maximum(k-np.abs(a-b),0)/k; return np.maximum(a,b)+h*h*k*.25
def smin(a,b,k=.03): return -smax(-a,-b,k)
def ell(g,r,c=(0,0,0),p=2.0):
    X,Y,Z=(np.abs(g.x-c[0])/r[0],np.abs(g.f-c[1])/r[1],np.abs(g.z-c[2])/r[2])
    k=(X**p+Y**p+Z**p)**(1/p); return (k-1)*min(r)
def chaikin(p,n=3,closed=True):
    p=np.array(p,float)
    for _ in range(n):
        q=np.roll(p,-1,0) if closed else p[1:]
        a=p if closed else p[:-1]
        r=np.empty((len(a)*2,2)); r[0::2]=a*.75+q*.25; r[1::2]=a*.25+q*.75
        if not closed: r=np.vstack([p[:1],r,p[-1:]])
        p=r
    return p
E=2.4;N=1200
def sd2(draw):
    im=Image.new('L',(N,N),0); d=ImageDraw.Draw(im); draw(d,lambda P:[((x+E)/(2*E)*N,(E-z)/(2*E)*N) for x,z in P])
    a=np.array(im)>127; s=(distance_transform_edt(~a)-distance_transform_edt(a))*(2*E/N); return s.astype(np.float32)
def on(g,s):
    u=(g.ax[0]+E)/(2*E)*N; v=(E-g.ax[2])/(2*E)*N; U,V=np.meshgrid(u,v,indexing='ij')
    return map_coordinates(s,[V,U],order=1,mode='nearest')[:,None,:].astype(np.float32)
def poly(g,P,smooth=2,mirror=False):
    P=chaikin(P,smooth) if smooth else np.array(P,float)
    def f(d,t):
        d.polygon(t(P),fill=255)
        if mirror: d.polygon(t([(-x,z) for x,z in P]),fill=255)
    return on(g,sd2(f))
def line(g,Ps,w,mirror=True,smooth=2):
    def f(d,t):
        for P in Ps:
            P=chaikin(P,smooth,False) if smooth else P
            for Q in ([P,[(-x,z) for x,z in P]] if mirror else [P]): d.line(t(Q),fill=255,width=3,joint='curve')
    return on(g,sd2(f))-w
def circ(g,r,c=(0,0)): return np.sqrt((g.x-c[0])**2+(g.z-c[1])**2)-r
def shell(S,a,b,m,k=.03): return smax(smax(S-b,a-S,k*.6),m,k)
def groove(d,S,b,ln,depth,k=.02): return smax(d,-smax(ln,(b-depth)-S,k*.5),k)
def mesh(g,d,name,mat,parent=None):
    d=np.broadcast_to(d,g.shape).astype(np.float32).copy()
    d[0]=d[-1]=1;d[:,0]=d[:,-1]=1;d[:,:,0]=d[:,:,-1]=1
    v,fc,_,_=marching_cubes(d,0); v=v*g.h+np.array(g.o)
    v=np.c_[v[:,0],-v[:,1],v[:,2]]
    me=bpy.data.meshes.new(name); me.from_pydata(v.tolist(),[],fc.tolist()); me.polygons.foreach_set('use_smooth',[True]*len(fc)); me.update()
    me.materials.append(mat); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o)
    # marching cubes leaves tiny steps: relax them
    m=o.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=6
    if parent: o.parent=parent
    return o
def mat(name,col,metal=0.,rough=.3,coat=0.,emit=None,es=0.,noise=0.,nscale=30.,ncol=None,brush=0.):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*col,1); b.inputs['Metallic'].default_value=metal; b.inputs['Roughness'].default_value=rough
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.03
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=es
    if noise or ncol:
        tc=nt.nodes.new('ShaderNodeTexCoord'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=nscale; n.inputs['Detail'].default_value=6
        nt.links.new(tc.outputs['Object'],n.inputs['Vector'])
        if noise:
            bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=noise; bp.inputs['Distance'].default_value=.02
            nt.links.new(n.outputs[0],bp.inputs['Height']); nt.links.new(bp.outputs[0],b.inputs['Normal'])
        if ncol:
            n2=nt.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=3.5; n2.inputs['Detail'].default_value=8; nt.links.new(tc.outputs['Object'],n2.inputs['Vector'])
            r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.68
            r.color_ramp.elements[0].color=(*ncol,1); r.color_ramp.elements[1].color=(*col,1); nt.links.new(n2.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Base Color'])
    return m
def studio(res=420,half=2.0,cz=0.0,samples=48,strength=1.0,persp=True):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=6
    sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=res; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
    sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=.35; sc.render.threads_mode='FIXED'; sc.render.threads=4
    W,H=1024,512; u=(np.arange(W)+.5)/W*2*np.pi-np.pi; v=(np.arange(H)+.5)/H*np.pi-np.pi/2; az,el=np.meshgrid(u,v)
    im=np.zeros((H,W,3),np.float32)+np.array([.05,.055,.065]); im+=np.clip(np.sin(el),0,1)[...,None]*np.array([.25,.28,.33])
    def box(a,e,wa,we,c,s=.05):
        global _
        da=np.abs((az-a+np.pi)%(2*np.pi)-np.pi); w=1/(1+np.exp((da-wa)/s))/(1+np.exp((np.abs(el-e)-we)/s)); return w[...,None]*np.array(c)
    # the viewer is at azimuth 0
    im+=box(-1.0,.35,.28,.6,(6,6.2,6.6))+box(1.15,.25,.16,.75,(4.2,4.4,5))+box(0,1.15,1.2,.16,(5,5,5.2))+box(0,-.95,1.0,.12,(.9,1.0,1.2))+box(.15,.1,.05,.5,(.9,.9,1))+box(-2.4,.2,.5,.5,(2,2,2.4))+box(2.4,.2,.5,.5,(2,2.2,2.8))
    # Blender: the centre of an equirectangular picture is +X; shift so that azimuth 0 is -Y, with +X to the right
    img=bpy.data.images.new('env',W,H,float_buffer=True); a=np.ones((H,W,4),np.float32); a[...,:3]=np.roll(im,-W//4,1)*strength; img.pixels.foreach_set(a.ravel())
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; n=w.node_tree.nodes.new('ShaderNodeTexEnvironment'); n.image=img; w.node_tree.links.new(n.outputs[0],w.node_tree.nodes['Background'].inputs[0])
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); bpy.context.collection.objects.link(co); sc.camera=co
    D=14; co.location=(0,-D,cz); co.rotation_euler=(math.pi/2,0,0); cam.type='PERSP'; cam.angle=2*math.atan(half/D)
def render(path): bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
