import cv2, numpy as np, os, sys
ROOT='public/assets'
os.makedirs(ROOT+'/catedral',exist_ok=True); os.makedirs(ROOT+'/facades',exist_ok=True)
OUT='tools/catedral/out'
def save(img,path,q=88):
    cv2.imwrite(path,img,[cv2.IMWRITE_WEBP_QUALITY,q]); print(path,img.shape[1],img.shape[0],os.path.getsize(path)//1024,'KB')
def up(img,maxside=2048,f=2.0):
    h,w=img.shape[:2]; k=min(f,maxside/max(w,h))
    if k<=1: return img
    r=cv2.resize(img,(int(w*k),int(h*k)),interpolation=cv2.INTER_LANCZOS4)
    blur=cv2.GaussianBlur(r,(0,0),1.2)
    return cv2.addWeighted(r,1.35,blur,-0.35,0)
# --- caras de las torres ---
for n in ['Ef_top','Ei_top','Ef_shaft','Ei_shaft','Ef_base','Ei_base','Wf_top','Wo_top','Wf_shaft','Wo_shaft']:
    im=cv2.imread(f'{OUT}/{n}.png')
    W_=im.shape[1]
    # recortes para quitar píxeles de cielo en los bordes silueta de cada recorte
    cut={'Wo_top':(0,0.07),'Wo_shaft':(0,0.06),'Ei_top':(0,0.05),'Ei_shaft':(0,0.05),'Ef_top':(0.04,0),'Ef_shaft':(0.04,0)}.get(n)
    if cut: im=im[:,int(W_*cut[0]):int(W_*(1-cut[1]))]
    save(up(im),f'{ROOT}/catedral/{n}.webp')
# --- fachada central con silueta (polígono en coordenadas del rectificado) ---
im=cv2.imread(f'{OUT}/C_all.png'); H,W=im.shape[:2]
poly=[(0,H),(0,762),(30,752),(60,738),(95,722),(112,705),(122,680),(123,640),(118,600),(108,585),(104,560),(101,520),(95,497),(110,484),(138,455),(138,388),(148,376),(150,345),(155,322),(160,300),(158,238),(155,212),(180,210),(183,238),(181,300),(190,322),(195,345),(197,378),(200,395),(205,408),(250,373),(250,345),(262,300),(285,230),(300,170),(310,150),(312,52),(400,50),(404,100),(415,130),(412,150),(425,200),(442,250),(466,300),(490,336),(505,330),(530,332),(545,334),(548,318),(554,300),(559,290),(559,215),(553,205),(556,184),(580,184),(583,205),(575,215),(575,290),(588,305),(592,330),(597,340),(W,H)]
mask=np.zeros((H,W),np.uint8); cv2.fillPoly(mask,[np.array(poly,np.int32)],255)
mask=cv2.erode(mask,np.ones((3,3),np.uint8)); mask=cv2.GaussianBlur(mask,(3,3),0)
bgra=cv2.cvtColor(im,cv2.COLOR_BGR2BGRA); bgra[:,:,3]=mask
r=up(bgra[:,:,:3]); m=cv2.resize(mask,(r.shape[1],r.shape[0]),interpolation=cv2.INTER_LINEAR)
out=cv2.cvtColor(r,cv2.COLOR_BGR2BGRA); out[:,:,3]=m
save(out,f'{ROOT}/facades/302935722.webp',90)
# --- teselas (a partir de parches de las fotos) ---
def tileable(p,size):
    p=cv2.resize(p,(size,size),interpolation=cv2.INTER_CUBIC).astype(np.float32)
    n=size; ax=np.sin(np.linspace(0,np.pi,n))**2; w=np.outer(ax,ax)[:,:,None]
    rolled=np.roll(p,(n//2,n//2),(0,1))
    return np.clip(p*w+rolled*(1-w),0,255).astype(np.uint8)
wf=cv2.imread(f'{OUT}/Wf_top.png')
brick=wf[30:113,224:307]            # ladrillo liso, a la derecha del reloj
bt=tileable(brick,256)
hsv=cv2.cvtColor(bt,cv2.COLOR_BGR2HSV).astype(np.float32); hsv[:,:,1]=np.clip(hsv[:,:,1]*1.55,0,255); hsv[:,:,2]=np.clip((hsv[:,:,2]-110)*1.25+120,0,255)
save(cv2.cvtColor(hsv.astype(np.uint8),cv2.COLOR_HSV2BGR),f'{ROOT}/catedral/tile_brick.webp',90)
P='images/catedral3.jpg'
src=cv2.imread(P)
# teja (techo vecino): filas con pendiente -0.24 y columnas inclinadas -0.33 -> se endereza con una afín
crop=src[1880:2040,2290:2456]
A=np.array([[1,0.62,-60],[0,1,0]],np.float32)   # filas horizontales; columnas inclinadas 32° -> cizalla
flat=cv2.warpAffine(crop,A,(220,170),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
cv2.imwrite('out/cat/roof_flat.png',flat)
roof=flat[30:130,50:150]
save(tileable(roof,256),f'{ROOT}/catedral/tile_roof.webp',90)
dome=src[645:705,490:550]           # cúpula: moteado de terracota envejecida y musgo
dt=tileable(dome,256).astype(np.float32)
dt=np.clip(dt*1.9+25,0,255); dt=dt*0.62+np.array([96,112,168],np.float32)*0.38   # más claro y cálido: malva/terracota envejecido (BGR)
save(np.clip(dt,0,255).astype(np.uint8),f'{ROOT}/catedral/tile_dome.webp',90)
