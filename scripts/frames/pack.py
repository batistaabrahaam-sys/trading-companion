# joins the rendered steps of f/ into public/frames, and the flags into public/flags
import glob,os,sys; from PIL import Image
OUT=sys.argv[1]; ONLY=sys.argv[2:]
def load(n): return [Image.open(p).convert('RGBA') for p in sorted(glob.glob(f'f/{n}-*.png'))]
def clean(im): # colour under fully transparent pixels only makes the file bigger
    bg=Image.new('RGBA',im.size,(0,0,0,0)); return Image.composite(im,bg,im.getchannel('A').point(lambda v:255*(v>2)))
for id_,src,ms,still,q in (('fire','fire',50,3,50),('electric','electric',60,0,52),('neon','neon',160,0,68),('lights','lights',80,0,70),('wheel','wheel',45,0,74),('leaves','leaves',90,0,68),('water','water',75,0,70),('ice','icy',100,5,72),('newyear','ny',75,4,74)):
    if ONLY and id_ not in ONLY: continue
    fr=[clean(i) for i in load(src)][::2 if src=='neon' else 1]
    if not fr: print('missing',id_); continue
    k=fr[0].width*.84; mv=[f.resize((round(k),)*2,Image.LANCZOS) for f in fr]
    mv[0].save(f'{OUT}/frames/{id_}.webp',alpha_quality=80,save_all=True,append_images=mv[1:],duration=ms,loop=0,quality=q,method=4,background=(0,0,0,0)); fr[still].save(f'{OUT}/frames/{id_}-still.webp',quality=84,method=6)
for id_ in ('spartan','knight','moto','hero'):
    if ONLY and id_ not in ONLY: continue
    fr=load(id_)
    if len(fr)<10: print('missing',id_); continue
    s=fr[0].width; im=Image.new('RGBA',(s*10,s))
    for i,f in enumerate(fr): im.paste(clean(f),(s*i,0))
    im.save(f'{OUT}/frames/{id_}.webp',quality=82,method=6); fr[0].resize((240,240),Image.LANCZOS).save(f'{OUT}/frames/{id_}-still.webp',quality=84,method=6)
for a,b in (('penguin','penguin'),('chrome','ring')):
    if ONLY and b not in ONLY: continue
    for f in load(a)[:1]: clean(f).save(f'{OUT}/frames/{b}-still.webp',quality=88,method=6)
for id_ in ('snake','peak','shark'):
    if ONLY and id_ not in ONLY: continue
    for f in load(id_)[:1]: clean(f).save(f'{OUT}/frames/{id_}-still.webp',quality=88,method=6)
