import json,sys,numpy as np
d=json.load(open(sys.argv[1])); uk=json.load(open(sys.argv[2]))
pubs=[];seen=[]
for e in d['elements']:
    t=e.get('tags',{})
    if t.get('amenity') not in ('pub','bar','restaurant'): continue
    lat=e.get('lat') or e['center']['lat']; lon=e.get('lon') or e['center']['lon']
    pubs.append({'id':e['type'][0]+str(e['id']),'n':t.get('name','Wetherspoon').strip(),'c':(t.get('addr:city') or t.get('addr:town') or t.get('addr:village') or '').strip(),'p':t.get('addr:postcode','').strip(),'lat':round(lat,5),'lon':round(lon,5)})
K=np.cos(np.radians(54))*111.32; L=110.57
P=np.array([[p['lon']*K,p['lat']*L] for p in pubs])
# dedupe within 60 m
keep=[];
for i in range(len(P)):
    if any(np.hypot(*(P[i]-P[j]))<0.06 for j in keep): print('dup',pubs[i]['n']); continue
    keep.append(i)
pubs=[pubs[i] for i in keep]; P=P[keep]
step=1.5
xs=np.arange(-8.7*K,1.9*K,step); ys=np.arange(49.1*L,61*L,step)
X,Y=np.meshgrid(xs,ys); X=X.ravel(); Y=Y.ravel()
inside=np.zeros(len(X),bool)
for poly in uk['coordinates']:
    r=np.array(poly[0])*[K,L]
    x0,y0=r[:,0].min(),r[:,1].min(); x1,y1=r[:,0].max(),r[:,1].max()
    m=(X>=x0)&(X<=x1)&(Y>=y0)&(Y<=y1); idx=np.where(m)[0]
    if not len(idx): continue
    px,py=X[idx],Y[idx]; c=np.zeros(len(idx),bool)
    a=r; b=np.roll(r,-1,axis=0)
    for (ax,ay),(bx,by) in zip(a,b):
        cond=((ay>py)!=(by>py))
        xi=(bx-ax)*(py-ay)/((by-ay) or 1e-12)+ax
        c^=cond&(px<xi)
    inside[idx]|=c
X,Y=X[inside],Y[inside]
print('land km2',len(X)*step*step)
cnt=np.zeros(len(P))
for s in range(0,len(X),5000):
    dd=(X[s:s+5000,None]-P[None,:,0])**2+(Y[s:s+5000,None]-P[None,:,1])**2
    np.add.at(cnt,dd.argmin(1),1)
for p,c_ in zip(pubs,cnt): p['a']=int(round(c_*step*step))
pubs.sort(key=lambda p:-p['a'])
for p in pubs[:8]: print(p['a'],p['n'],p['c'])
print(len(pubs), sum(1 for p in pubs if not p['c']))
open(sys.argv[3],'w').write('[\n'+',\n'.join(json.dumps(p,ensure_ascii=False,separators=(',',':')) for p in pubs)+'\n]\n')
