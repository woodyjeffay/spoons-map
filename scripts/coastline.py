import json,sys,math
ne=json.load(open(sys.argv[1]))
def dp(pts,eps):
    if len(pts)<3: return pts
    keep=[False]*len(pts); keep[0]=keep[-1]=True; st=[(0,len(pts)-1)]
    while st:
        a,b=st.pop(); ax,ay=pts[a]; bx,by=pts[b]; dx,dy=bx-ax,by-ay; L=math.hypot(dx,dy) or 1e-12
        mi,md=-1,0
        for i in range(a+1,b):
            px,py=pts[i]; d=abs(dy*(px-ax)-dx*(py-ay))/L
            if d>md: mi,md=i,d
        if md>eps: keep[mi]=True; st+=[(a,mi),(mi,b)]
    return [p for p,k in zip(pts,keep) if k]
def area(r):
    return abs(sum(r[i][0]*r[i+1][1]-r[i+1][0]*r[i][1] for i in range(len(r)-1)))/2
polys=[]
for f in ne['features']:
    if f['properties']['ADM0_A3'] in ('GBR','IMN','JEY','GGY'):
        g=f['geometry']; ps=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
        for p in ps:
            outer=p[0]
            if area(outer)<0.0015: continue
            far=max(range(len(outer)),key=lambda i:(outer[i][0]-outer[0][0])**2+(outer[i][1]-outer[0][1])**2)
            r=dp(outer[:far+1],0.006)[:-1]+dp(outer[far:],0.006)
            if len(r)>=4: polys.append([[[round(x,3),round(y,3)] for x,y in r]])
print('polys',len(polys),'pts',sum(len(p[0]) for p in polys))
json.dump({"type":"MultiPolygon","coordinates":polys},open(sys.argv[2],"w"),separators=(',',':'))
