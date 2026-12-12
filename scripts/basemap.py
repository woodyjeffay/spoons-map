# Build base.json: towns, rivers, lakes, major roads and the England/Scotland/Wales borders.
# usage: basemap.py <natural-earth dir> <geonames cities15000.txt> <uk.json> <out>
import json,sys,math,os,collections
ne,gn,ukf,out=sys.argv[1:5]
uk=json.load(open(ukf))['coordinates']
def load(n): return json.load(open(os.path.join(ne,n+'.geojson')))['features']
def pip(x,y,r):
    c=False
    for i in range(len(r)):
        ax,ay=r[i-1];bx,by=r[i]
        if (ay>y)!=(by>y) and x<(bx-ax)*(y-ay)/(by-ay)+ax: c=not c
    return c
boxes=[(min(p[0] for p in poly[0]),min(p[1] for p in poly[0]),max(p[0] for p in poly[0]),max(p[1] for p in poly[0]),poly[0]) for poly in uk]
def onland(x,y,pad=0):
    return any(a-pad<=x<=c+pad and b-pad<=y<=d+pad and pip(x,y,r) for a,b,c,d,r in boxes)
def dp(pts,eps):
    if len(pts)<3: return pts
    keep=[False]*len(pts);keep[0]=keep[-1]=True;st=[(0,len(pts)-1)]
    while st:
        a,b=st.pop();ax,ay=pts[a];bx,by=pts[b];dx,dy=bx-ax,by-ay;L=math.hypot(dx,dy) or 1e-12;mi,md=-1,0
        for i in range(a+1,b):
            d=abs(dy*(pts[i][0]-ax)-dx*(pts[i][1]-ay))/L
            if d>md: mi,md=i,d
        if md>eps: keep[mi]=True;st+=[(a,mi),(mi,b)]
    return [p for p,k in zip(pts,keep) if k]
R=lambda line:[[round(x,3),round(y,3)] for x,y in line]
def lines(g):
    return g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]
def mostly_on_land(line):
    s=line[::max(1,len(line)//6)]; return sum(onland(x,y,0.02) for x,y in s)*2>len(s)
rivers=[]
for f in load('ne_10m_rivers_lake_centerlines')+load('ne_10m_rivers_europe'):
    for l in lines(f['geometry']):
        if -8.7<l[0][0]<1.9 and 49.8<l[0][1]<61 and mostly_on_land(l): rivers.append(R(dp(l,0.004)))
roads=[]
for f in load('ne_10m_roads'):
    p=f['properties']
    if p['type'] not in ('Major Highway','Secondary Highway'): continue
    for l in lines(f['geometry']):
        if -8.7<l[0][0]<1.9 and 49.8<l[0][1]<61 and mostly_on_land(l): roads.append(R(dp(l,0.004)))
lakes=[]
for f in load('ne_10m_lakes')+load('ne_10m_lakes_europe'):
    g=f['geometry'];ps=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    for p in ps:
        x,y=p[0][0]
        if -8.7<x<1.9 and 49.8<y<61 and onland(x,y,0.05): lakes.append([R(dp(p[0],0.003))])
# internal borders = segments shared by two map units
seg=collections.Counter();units=[]
for f in load('ne_10m_admin_0_map_units'):
    if f['properties']['ADM0_A3']!='GBR': continue
    g=f['geometry'];ps=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    for p in ps:
        r=[(round(x,5),round(y,5)) for x,y in p[0]]
        for i in range(len(r)-1): seg[frozenset((r[i],r[i+1]))]+=1
        units.append(r)
borders=[]
for r in units:
    cur=[]
    for i in range(len(r)-1):
        if seg[frozenset((r[i],r[i+1]))]>1:
            if not cur: cur=[r[i]]
            cur.append(r[i+1])
        elif cur: borders.append(cur);cur=[]
    if cur: borders.append(cur)
# each shared border appears twice (once per unit): keep one copy
uniq={};[uniq.setdefault(frozenset(map(tuple,b)),b) for b in borders]
borders=[R(dp(b,0.003)) for b in uniq.values() if len(b)>1]
places=[]
for line in open(gn,encoding='utf-8'):
    c=line.rstrip('\n').split('\t')
    if c[8] not in ('GB','IM','JE','GG') or c[7]=='PPLX': continue
    places.append([c[1],round(float(c[5]),3),round(float(c[4]),3),int(c[14] or 0)])
# drop London's districts so the capital gets one label
places=[p for p in places if p[0]=='London' or math.hypot((p[1]+0.128)*0.62,p[2]-51.507)>0.16]
places.sort(key=lambda p:-p[3])
print('rivers',len(rivers),'roads',len(roads),'lakes',len(lakes),'borders',len(borders),'places',len(places))
json.dump({'places':places,'rivers':rivers,'roads':roads,'lakes':lakes,'borders':borders},open(out,'w'),separators=(',',':'),ensure_ascii=False)
