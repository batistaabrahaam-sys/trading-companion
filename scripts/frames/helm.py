import sys,time; from lib3 import *
which=sys.argv[1]; frames=[float(a) for a in sys.argv[2].split(',')]; out=sys.argv[3]; res=int(sys.argv[4]); sp=int(sys.argv[5]); h=float(sys.argv[6]) if len(sys.argv)>6 else .016
reset(); t0=time.time(); g=G(h=h); hinge=bpy.data.objects.new('hinge',None); bpy.context.collection.objects.link(hinge); hz=.1; hinge.location=(0,0,hz)
class P: # door parts hang from the hinge
    pass
def door(d,n,m):
    o=mesh(g,d,n,m); o.parent=hinge; o.matrix_parent_inverse=hinge.matrix_world.inverted() if False else __import__('mathutils').Matrix.Translation((0,0,-hz)); return o
cut=-.25-g.f      # only the front half exists: through the opening one sees the photo
R=1.0
black=mat('black',(.001,.001,.001),0,1.); black.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=0
if which=='knight':
    steel=mat('steel',(.62,.64,.68),1,.2,noise=.05,nscale=9,ncol=(.40,.42,.46)); gold=mat('gold',(.95,.62,.22),1,.2,noise=.04,nscale=40)
    S=ell(g,(1.32,1.42,1.62),(0,0,-.02),2.25)
    comb=.13*np.exp(-(g.x/.07)**2)*(1/(1+np.exp(-(g.z-.7)/.08))); B=S-comb
    low=poly(g,[(-1.32,.2),(-1.34,1.9),(1.34,1.9),(1.32,.2),(1.12,-1.0),(.72,-1.66),(0,-1.82),(-.72,-1.66),(-1.12,-1.0)],2)
    body=smax(shell(B,-.13,0,low,.04),-circ(g,R),.04); body=smax(body,cut,.02)
    for ln,w in ((line(g,[[(.32,1.75),(.42,1.25),(.75,1.02)],[(1.02,.9),(1.4,.7)]],.018),.05),): body=groove(body,B,0,ln,w)
    mesh(g,body,'body',steel)
    mesh(g,smax(shell(B,-.02,.035,np.abs(circ(g,1.075))-.055,.03),cut,.02),'rim',gold)
    mesh(g,smax(shell(B,-.02,.04,np.abs(low+.07)-.055,.03),cut,.02),'edge',gold)
    # visor with a snout
    bul=.34*np.exp(-(g.x/.42)**2-((g.z+.32)/.55)**2)+.10*np.exp(-(g.x/.05)**2)*np.exp(-((g.z+.1)/.75)**2)
    D=S-bul; sh=[(-1.3,.50),(-.95,.80),(-.4,1.0),(0,1.12),(.4,1.0),(.95,.80),(1.3,.50),(1.24,-.15),(1.06,-.72),(.60,-1.16),(0,-1.40),(-.60,-1.16),(-1.06,-.72),(-1.24,-.15)]
    m=poly(g,sh,2); d=smax(shell(D,.05,.13,m,.035),cut,.02)
    slit=poly(g,[(.13,.24),(.55,.34),(1.0,.36),(1.0,.23),(.55,.19),(.13,.10)],1,True); d=smax(d,-slit,.03)
    brow=line(g,[[(.02,.52),(.5,.60),(1.12,.48)]],.0)
    holes=None
    for r,(z,n0) in enumerate(((-.22,4),(-.42,4),(-.62,3),(-.82,2))):
        for i in range(n0):
            for s in (-1,1):
                c=circ(g,.036,(s*(.22+i*.15+(.07 if r%2 else 0)),z-.02*i)); holes=c if holes is None else np.minimum(holes,c)
    d=smax(d,-holes,.02); door(d,'visor',steel)
    door(smax(shell(D,.11,.185,np.abs(m+.05)-.05,.03),cut,.02),'trim',gold); door(smax(shell(D,.11,.19,brow-.035,.03),cut,.02),'brow',gold)
    door(smax(shell(D,.02,.055,np.minimum(slit,holes)-.05,.01),cut,.02),'dark',black)
    for s in (-1,1): mesh(g,ell(g,(.17,.17,.17),(s*1.33,.12,.1)),'bolt',gold)
elif which=='spartan':
    br=mat('bronze',(.80,.46,.19),1,.24,noise=.10,nscale=7,ncol=(.42,.21,.085)); gd=mat('gold',(1.,.72,.30),1,.17); red=mat('red',(.62,.002,.004),0,.6)
    S=ell(g,(1.30,1.40,1.66),(0,0,-.06),2.2); low=poly(g,[(-1.3,.2),(-1.32,1.9),(1.32,1.9),(1.3,.2),(1.22,-.9),(1.34,-1.72),(.75,-1.86),(0,-1.70),(-.75,-1.86),(-1.34,-1.72),(-1.22,-.9)],2)
    fl=.10*np.clip((-g.z-1.1)/.5,0,1)**2; B=S-fl
    body=smax(smax(shell(B,-.13,0,low,.04),-circ(g,R),.04),cut,.02); body=groove(body,B,0,line(g,[[(0,1.42),(.55,1.32),(1.3,.62)],[(1.18,.5),(1.12,-.4),(1.2,-1.5)]],.02),.05); mesh(g,body,'body',br)
    mesh(g,smax(shell(B,-.02,.04,np.abs(low+.07)-.05,.03),cut,.02),'edge',gd); mesh(g,smax(shell(B,-.02,.03,np.abs(circ(g,1.07))-.05,.03),cut,.02),'rim',gd)
    # crest from ear to ear, made of tufts
    rr=np.sqrt(g.x**2+(g.z-.05)**2); th=np.arctan2(g.x,g.z-.05); tuft=.030*np.cos(th*46)+.012*np.cos(th*131+rr*9)
    lim=np.abs(th)-1.12; cr=smax(smax(np.abs(rr-1.66)-.20-tuft*.5,lim,.05),np.abs(g.f-.0)-.13-tuft*(.4+.6*(rr-1.4)/.4),.05); mesh(g,cr,'crest',red)
    mesh(g,smax(smax(np.abs(rr-1.47)-.045,lim-.03,.03),np.abs(g.f)-.19,.03),'holder',gd)
    bul=.14*np.exp(-(g.x/.55)**2-((g.z+.3)/.7)**2)+.20*np.exp(-(g.x/.13)**2)*np.exp(-((g.z+.02)/.42)**2); D=S-bul
    m=poly(g,[(-1.18,.55),(-.75,.95),(0,1.1),(.75,.95),(1.18,.55),(1.2,-.3),(1.06,-1.0),(.62,-1.42),(.16,-1.5),(0,-1.42),(-.16,-1.5),(-.62,-1.42),(-1.06,-1.0),(-1.2,-.3)],2)
    eye=poly(g,[(.15,.02),(.20,.13),(.58,.27),(.98,.40),(.98,.24),(.84,.06),(.5,-.04),(.22,-.06)],1,True); mouth=poly(g,[(-.07,-.42),(.07,-.42),(.11,-1.0),(.17,-1.75),(-.17,-1.75),(-.11,-1.0)],1)
    hole=np.minimum(eye,mouth); d=smax(smax(shell(D,.05,.13,m,.035),-hole,.035),cut,.02)
    d=groove(d,D,.13,line(g,[[(.5,-.35),(.72,-.7),(.6,-1.15)],[(.62,-.3),(.86,-.66),(.76,-1.05)]],.014),.04); door(d,'mask',br)
    door(smax(shell(D,.11,.175,np.abs(eye-.045)-.028,.025),cut,.02),'eyes',gd); door(smax(shell(D,.11,.17,smax(np.abs(m+.04)-.035,-(mouth-.02),.02),.03),cut,.02),'trim',gd)
    door(smax(shell(D,.11,.19,line(g,[[(0,.78),(.14,.6),(0,.42)],[(.1,.62),(.45,.72),(.95,.52)]],.028),.03),cut,.02),'orn',gd)
    door(smax(shell(D,.0,.045,smax(hole-.05,m+.02,.01),.01),cut,.02),'dark',black)
    for s in (-1,1): mesh(g,ell(g,(.13,.13,.13),(s*1.34,.12,.1)),'bolt',gd)
elif which=='moto':
    pb=mat('paint',(.012,.013,.016),.2,.16,1.); rd=mat('redp',(.62,.012,.02),.35,.2,1.); wh=mat('white',(.75,.77,.8),.1,.2,1.); gl=mat('glass',(.02,.06,.16),1,.05,1.); rub=mat('rub',(.01,.01,.01),0,.5); al=mat('al',(.7,.72,.75),1,.25)
    S=ell(g,(1.40,1.52,1.56),(0,0,.0),2.35); low=poly(g,[(-1.4,.2),(-1.42,1.9),(1.42,1.9),(1.4,.2),(1.3,-.8),(1.02,-1.5),(.5,-1.62),(-.5,-1.62),(-1.02,-1.5),(-1.3,-.8)],2)
    body=smax(smax(shell(S,-.16,0,low,.05),-circ(g,R),.04),cut,.02); mesh(g,body,'body',pb)
    st=poly(g,[(.10,1.8),(.34,1.8),(.62,1.16),(1.3,.62),(1.6,.3),(1.6,.62),(.86,1.36)],1,True); mesh(g,smax(smax(shell(S,-.03,.012,smax(st,-circ(g,1.07),.01),.012),low+.02,.01),cut,.02),'s1',rd)
    st=poly(g,[(-.02,1.8),(.05,1.8),(.37,1.16),(1.09,.54),(1.6,.18),(1.6,.08),(1.06,.45),(.30,1.09)],0,True); mesh(g,smax(smax(shell(S,-.03,.012,smax(st,-circ(g,1.07),.01),.012),low+.02,.01),cut,.02),'s2',wh)
    vent=poly(g,[(-.17,1.24),(.17,1.24),(.12,1.36),(-.12,1.36)],1); mesh(g,smax(shell(S,-.02,.05,vent-.03,.03),-smax(vent+.01,.02-S,.01),.02),'vent',rub)
    mesh(g,smax(shell(S,-.12,.02,np.abs(low+.03)-.045,.03),cut,.02),'rub',rub); mesh(g,smax(shell(S,-.12,.015,np.abs(circ(g,1.03))-.035,.02),cut,.02),'rub2',rub)
    bul=.12*np.exp(-(g.x/.8)**2-((g.z+.95)/.35)**2); D=S-bul
    chin=poly(g,[(-1.52,-.05),(-1.2,-.3),(-.6,-.42),(0,-.46),(.6,-.42),(1.2,-.3),(1.52,-.05),(1.42,-.75),(1.1,-1.18),(.55,-1.36),(0,-1.4),(-.55,-1.36),(-1.1,-1.18),(-1.42,-.75)],2)
    v1=poly(g,[(.16,-.72),(.52,-.68),(.46,-.92),(.18,-.98)],1,True); v2=poly(g,[(.62,-.62),(1.02,-.48),(.92,-.72),(.6,-.88)],1,True); c0=poly(g,[(-.10,-.7),(.10,-.7),(.12,-1.02),(0,-1.08),(-.12,-1.02)],1); vv=np.minimum(np.minimum(v1,v2),c0)
    door(smax(smax(shell(D,.03,.13,chin,.045),-vv,.03),cut,.02),'chin',pb); door(smax(shell(D,.0,.07,vv-.05,.01),cut,.02),'mesh',rub)
    door(smax(shell(D,.10,.142,smax(poly(g,[(.2,-1.6),(.75,-.98),(1.6,-.42),(1.6,-.62),(.95,-1.16),(.42,-1.6)],1,True),chin+.03,.01),.012),cut,.02),'s3',rd)
    vis=poly(g,[(-1.5,.0),(-1.44,.45),(-1.05,.82),(-.5,.98),(0,1.02),(.5,.98),(1.05,.82),(1.44,.45),(1.5,.0),(1.2,-.32),(.6,-.44),(0,-.48),(-.6,-.44),(-1.2,-.32)],2)
    door(smax(shell(S,.05,.105,vis+.03,.03),cut,.02),'visor',gl); door(smax(shell(S,.03,.12,np.abs(vis)-.022,.02),cut,.02),'vtrim',rub)
    for s in (-1,1): mesh(g,ell(g,(.12,.2,.2),(s*1.48,.22,.1)),'bolt',al)
elif which=='hero':
    rd=mat('red',(.50,.008,.014),.75,.2,1.); gd=mat('gold',(.95,.46,.10),1,.2,.4); dk=mat('gun',(.12,.13,.15),1,.3); gw=mat('glow',(.6,.95,1),0,.3,0,(.30,.80,1),3.2)
    S=ell(g,(1.26,1.38,1.60),(0,0,-.04),2.5); low=poly(g,[(-1.24,.2),(-1.3,1.3),(-.7,1.9),(.7,1.9),(1.3,1.3),(1.24,.2),(1.2,-.75),(.92,-1.4),(.5,-1.72),(-.5,-1.72),(-.92,-1.4),(-1.2,-.75)],1)
    body=smax(smax(shell(S,-.14,0,low,.04),-circ(g,R),.04),cut,.02)
    ln=line(g,[[(.30,1.9),(.36,1.36),(.62,1.0)],[(1.02,.75),(1.5,1.0)],[(1.05,-.5),(1.5,-.62)],[(.55,-1.15),(.62,-1.7)]],.016,smooth=0); body=groove(body,S,0,ln,.05); mesh(g,body,'body',rd)
    mesh(g,smax(shell(S,-.02,.05,poly(g,[(-.17,1.9),(.17,1.9),(.11,1.12),(-.11,1.12)],0),.03),cut,.02),'ridge',gd)
    mesh(g,smax(shell(S,-.1,.012,np.abs(circ(g,1.04))-.045,.02),cut,.02),'rim',dk)
    for s in (-1,1):
        e=lambda r,x0,x1,: smax(np.sqrt((g.f-.22)**2+(g.z-.1)**2)-r,np.abs(s*g.x-(x0+x1)/2)-(x1-x0)/2,.04)
        mesh(g,e(.36,1.12,1.36),'ear',rd); mesh(g,e(.27,1.2,1.42),'ear2',gd); mesh(g,e(.15,1.2,1.45),'ear3',dk)
    bul=.09*np.exp(-(g.x/.45)**2-((g.z+.85)/.4)**2)+.05*np.exp(-(g.x/.16)**2)*np.exp(-((g.z+.1)/.4)**2); D=S-bul
    m=poly(g,[(-1.0,.62),(-.62,1.04),(-.22,1.12),(0,1.10),(.22,1.12),(.62,1.04),(1.0,.62),(1.12,.1),(1.02,-.5),(.78,-.78),(.62,-1.24),(.3,-1.42),(-.3,-1.42),(-.62,-1.24),(-.78,-.78),(-1.02,-.5),(-1.12,.1)],1)
    eye=poly(g,[(.20,.10),(.86,.30),(.92,.18),(.74,.04),(.28,-.04)],0,True)
    d=smax(smax(shell(D,.04,.12,m,.03),-eye,.03),cut,.02); d=groove(d,D,.12,line(g,[[(.12,-.12),(.2,-.5),(.62,-.72),(.78,-.78)],[(0,-.98),(.36,-.92),(.56,-1.2)],[(.62,1.04),(.7,.6),(1.06,.42)]],.013,smooth=0),.06,.015); door(d,'plate',gd)
    door(smax(shell(D,.0,.075,eye-.04,.01),cut,.02),'eyes',gw)
    door(smax(shell(D,.11,.16,poly(g,[(.0,.70),(.16,.44),(0,.18),(-.16,.44)],0),.02),cut,.02),'gem',rd)
print('meshes',round(time.time()-t0)); studio(res,*((2.24,.22) if which=='knight' else (2.05,.1)),sp)
for i,a in enumerate(frames):
    hinge.rotation_euler=(-math.radians(a),0,0); q=1+.05*min(1,a/25); hinge.scale=(q,q,q); render(f'{out}{i:02d}.png')
print('done',round(time.time()-t0))
