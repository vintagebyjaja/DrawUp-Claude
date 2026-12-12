import sys
from PIL import Image
O='/home/user/render/out/'; D='/home/user/drawup-claude/public/drawup-motion-v34/'
CARDS={'plan':('/home/user/render/plan.png',.42,.5),'line':('line-hero',.45,.55),'line2':('line-hero',.70,.55),
 'clay':('clay-hero',.52,.55),'site':('clay-aerial',.55,.5),'render':('render-hero',.55,.55),'facade':('render-detail',.5,.5),
 'street':('render-street',.5,.55),'lobby':('render-lobby',.5,.5),'night':('night-hero',.45,.55),'night2':('night-hero',.72,.55),
 'aerial':('render-aerial',.55,.5)}
for k,(src,cx,cy) in CARDS.items():
    import os; f=src if src.startswith('/') else O+src+'.png'
    if not os.path.exists(f): print('skip',k); continue
    im=Image.open(f).convert('RGB')
    W,H=im.size; h=int(H*.89); w=int(h*308/440)
    x0=max(0,min(W-w,int(W*cx-w/2))); y0=max(0,min(H-h,int(H*cy-h/2)))
    im.crop((x0,y0,x0+w,y0+h)).resize((308,440),Image.LANCZOS).save(D+k+'.webp',quality=80,method=6)
for k in ['line','clay','render','night']:
    src={'line':'line-hero','clay':'clay-hero','render':'render-hero','night':'night-hero'}[k]
    Image.open(O+src+'.png').convert('RGB').save(D+'stage-'+k+'.webp',quality=80 if k!='line' else 84,method=6)
print('ok')
