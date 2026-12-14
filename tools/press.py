"""Two-plate halftone like the Formicaio plates: green toner at 15deg for light, red plate at 75deg for red."""
import sys, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

GREEN=(130,193,67); RED=(196,52,48); GROUND=(5,5,4)

def plate(cov, angle, pitch, scale, draw, color, offset=(0,0), gain=1.0):
    H,W=cov.shape
    a=math.radians(angle); ca,sa=math.cos(a),math.sin(a)
    R=math.hypot(W,H)/2+pitch; cx,cy=W/2,H/2
    n=int(R/pitch)+1
    for j in range(-n,n+1):
        for i in range(-n,n+1):
            u,v=i*pitch,j*pitch
            x=cx+u*ca-v*sa; y=cy+u*sa+v*ca
            if not (-pitch<x<W+pitch and -pitch<y<H+pitch): continue
            xi=min(W-1,max(0,int(x))); yi=min(H-1,max(0,int(y)))
            c=cov[yi,xi]*gain
            if c<0.04: continue
            c=min(c,1.0)
            r=pitch*0.5*math.sqrt(c)*1.12
            X,Y=(x+offset[0])*scale,(y+offset[1])*scale; rr=r*scale
            draw.ellipse([X-rr,Y-rr,X+rr,Y+rr],fill=color)

def press(src, dst, W=None, pitch=6.0, ss=2, alpha_keep=False, lum_gain=1.0, red_gain=0.9, gamma=1.35):
    im=Image.open(src).convert('RGBA')
    if W:
        h=round(im.height*W/im.width); im=im.resize((W,h),Image.LANCZOS)
    W,H=im.size
    rgb=np.asarray(im.convert('RGB')).astype(np.float32)/255
    alpha=np.asarray(im.getchannel('A')).astype(np.float32)/255
    # blur to the size of a cell: a dot reads a patch, not a pixel
    blur=Image.fromarray((rgb*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(pitch*0.45))
    b=np.asarray(blur).astype(np.float32)/255
    ab=np.asarray(Image.fromarray((alpha*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(pitch*0.45))).astype(np.float32)/255
    lum=0.2126*b[...,0]+0.7152*b[...,1]+0.0722*b[...,2]
    lo,hi=np.percentile(lum[ab>0.5] if (ab>0.5).any() else lum,[2,98])
    lum=np.clip((lum-lo)/max(hi-lo,1e-3),0,1)**gamma
    red=np.clip((b[...,0]-np.maximum(b[...,1],b[...,2])-0.08)*2.4,0,1)*np.clip(0.35+lum*1.5,0,1)
    green_cov=lum*(1-red*0.9)*ab*lum_gain
    red_cov=red*ab*red_gain
    mode='RGBA' if alpha_keep else 'RGB'
    canvas=Image.new(mode,(W*ss,H*ss),(0,0,0,0) if alpha_keep else GROUND)
    d=ImageDraw.Draw(canvas)
    plate(red_cov,75,pitch,ss,d,RED+((255,) if alpha_keep else ()))
    plate(green_cov,15,pitch,ss,d,GREEN+((255,) if alpha_keep else ()))
    out=canvas.resize((W,H),Image.LANCZOS)
    if not alpha_keep:
        # a little paper grain, as in the plates
        g=(np.random.default_rng(7).normal(0,1.5,(H,W,1))).astype(np.float32)
        out=Image.fromarray(np.clip(np.asarray(out).astype(np.float32)+g,0,255).astype(np.uint8))
    out.save(dst, **({'quality':78,'optimize':True,'progressive':True} if dst.endswith('.jpg') else {'optimize':True}))
    print(dst, out.size)

if __name__=='__main__':
    U='/mnt/user-data/uploads/formicaio_definitive/'
    O=sys.argv[1]
    for k,f in [('00','.old_slide-dialogo0.jpeg'),('01','.old_slide-dialogo0.png'),('02','.old_slide-dialogo1.png'),('03','.old_slide-dialogo2.png'),('04','.old_slide-dialogo3.png'),('05','.old_slide-dialogo4.png'),('06','.old_slide-dialogo5.png'),('07','.old_slide-dialogo6.png')]:
        press(U+f, f'{O}/slide-{k}.jpg', W=1920, pitch=6.5)
        press(U+f, f'{O}/slide-{k}-s.jpg', W=1080, pitch=4.5)
    press(U+'asset/css/png/ant_left.png', f'{O}/ant-left.png', W=900, pitch=5.5, alpha_keep=True, gamma=0.7, lum_gain=1.3)
    press(U+'asset/css/png/ant_right.png', f'{O}/ant-right.png', W=900, pitch=5.5, alpha_keep=True, gamma=0.7, lum_gain=1.3)
    press(U+'asset/css/png/formiche-fighe.png', f'{O}/formiche.png', W=1000, pitch=5.5, alpha_keep=False, gamma=0.8)
