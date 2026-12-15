import cv2, numpy as np, json, sys
# uso: rect_cat.py spec.json outdir
spec=json.load(open(sys.argv[1])); out=sys.argv[2]
imgs={}
for name,s in spec.items():
    src=s['src']
    if src not in imgs: imgs[src]=cv2.imread(src)
    im=imgs[src]
    q=np.array(s['quad'],dtype=np.float32)  # TL,TR,BR,BL
    wt=np.linalg.norm(q[1]-q[0]); wb=np.linalg.norm(q[2]-q[3]); hl=np.linalg.norm(q[3]-q[0]); hr=np.linalg.norm(q[2]-q[1])
    W=(wt+wb)/2; H=(hl+hr)/2
    k=min(1.0, s.get('max',2048)/max(W,H))
    W=int(round(W*k)); H=int(round(H*k))
    M=cv2.getPerspectiveTransform(q,np.array([[0,0],[W,0],[W,H],[0,H]],dtype=np.float32))
    warp=cv2.warpPerspective(im,M,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    if 'poly' in s:  # polígono de silueta en píxeles de la foto -> alfa
        mask=np.zeros(im.shape[:2],np.uint8); cv2.fillPoly(mask,[np.array(s['poly'],np.int32)],255)
        m=cv2.warpPerspective(mask,M,(W,H),flags=cv2.INTER_LINEAR)
        m=cv2.erode(m,np.ones((3,3),np.uint8)); m=cv2.GaussianBlur(m,(3,3),0)
        warp=cv2.cvtColor(warp,cv2.COLOR_BGR2BGRA); warp[:,:,3]=m
    cv2.imwrite(f'{out}/{name}.png',warp)
    print(name,W,H)
