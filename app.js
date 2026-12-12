// Spoons territory: map, visits and leaderboard.
{
const UK_KM2=242306, LS='spoons.visited.v1', LB='spoons.lb.v1', SITE='https://spoons-map.vercel.app';
const $=id=>document.getElementById(id);
const fmt=n=>Math.round(n).toLocaleString('en-GB');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const probe=document.createElement('i');probe.hidden=true;document.body.append(probe);
const css=v=>{probe.style.color=`var(${v})`;return getComputedStyle(probe).color};
let pubs=[],byId=new Map(),visited=new Map(),sel=null,map,layers=new Map(),dots=new Map(),db=null,uid=null;
const pending=new Set();
let viewing=null,lbMe=null,lbOn=false,syncT=0,imported=null;

// The site moved from GitHub Pages to Vercel. Browser storage belongs to one address, so the old
// address forwards its visits in the link's #hash (never sent to any server) and the new one saves them.
const moving=location.hostname.endsWith('github.io');
if(moving){
 let ids=[];try{ids=Object.keys(JSON.parse(localStorage.getItem(LS)||'{}')).filter(k=>/^[nwr]\d+$/.test(k))}catch(e){}
 location.replace(SITE+'/'+(ids.length?'#import='+ids.join('.'):''));
}else if(location.hash.startsWith('#import=')){
 imported=location.hash.slice(8).split('.').filter(k=>/^[nwr]\d+$/.test(k)).slice(0,2000);
 history.replaceState(null,'',location.pathname+location.search);
}
try{lbMe=JSON.parse(localStorage.getItem(LB)||'null')}catch(e){}
const saveMe=()=>{try{localStorage.setItem(LB,JSON.stringify(lbMe))}catch(e){}};

function loadLocal(){try{const a=JSON.parse(localStorage.getItem(LS)||'{}');for(const k in a)visited.set(k,a[k])}catch(e){}}
function saveLocal(){try{localStorage.setItem(LS,JSON.stringify(Object.fromEntries(visited)))}catch(e){}}

const UK=[[49.85,-8.7],[60.9,1.8]];
const dark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches};

async function main(){
 loadLocal();
 map=L.map('map',{zoomSnap:.25,zoomDelta:.5,wheelPxPerZoomLevel:90,minZoom:5,maxZoom:18,maxBounds:[[47.5,-14],[62.5,5]],maxBoundsViscosity:.8,zoomControl:false,preferCanvas:false});
 map.fitBounds(UK);
 map.createPane('labels').classList.add('labels');map.getPane('labels').style.zIndex=450;
 map.createPane("dots").style.zIndex=440;

 // free basemap: OpenStreetMap's standard tiles, toned down by CSS to suit the page
 const base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
 const retheme=()=>{document.documentElement.classList.toggle('night',dark());restyleAll()};
 retheme();
 matchMedia('(prefers-color-scheme: dark)').addEventListener('change',retheme);
 new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 let ok=0,bad=0,fell=false;
 base.on('tileload',()=>ok++);
 base.on('tileerror',()=>{if(++bad>=3&&!ok&&!fell){fell=true;map.removeLayer(base);fallback()}});

 // controls
 const Ctl=L.Control.extend({onAdd(){
  const d=L.DomUtil.create('div','leaflet-bar');
  const b=(label,html,fn)=>{const x=L.DomUtil.create('button','',d);x.type='button';x.title=label;x.setAttribute('aria-label',label);x.innerHTML=html;L.DomEvent.on(x,'click',e=>{L.DomEvent.stop(e);fn()});return x};
  b('Zoom in','+',()=>map.zoomIn());
  b('Zoom out','−',()=>map.zoomOut());
  b('Whole UK','<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',()=>map.flyToBounds(UK,{duration:.8}));
  if('geolocation' in navigator)b('Nearest pub to me','<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',nearMe);
  L.DomEvent.disableClickPropagation(d);return d}});
 new Ctl({position:'topleft'}).addTo(map);
 L.control.scale({imperial:true,metric:true,position:'bottomleft'}).addTo(map);

 const [pj,cells]=await Promise.all([fetch('pubs.json').then(r=>r.json()),fetch('cells.json').then(r=>r.json())]);
 pubs=pj;pubs.forEach(p=>byId.set(p.id,p));
 const cellR=L.svg({padding:.5});
 for(const p of pubs){
  const ll=(cells[p.id]||[]).map(poly=>poly.map(ring=>ring.map(([x,y])=>[y,x])));
  if(!ll.length)continue;
  const lay=L.polygon(ll,{renderer:cellR,...cellStyle(p)}).addTo(map);
  lay.bindTooltip(()=>`<b>${esc(p.n)}</b>${esc(p.c?p.c+' · ':'')}${fmt(p.a)} km²${visited.has(p.id)?' · claimed':''}`,{sticky:true,direction:'top',offset:[0,-8]});
  lay.on('click',()=>select(p,false));
  lay.on('mouseover',()=>{lay.setStyle({fillOpacity:cellStyle(p).fillOpacity+.15})});
  lay.on('mouseout',()=>lay.setStyle(cellStyle(p)));
  layers.set(p.id,lay);
  const d=L.circleMarker([p.lat,p.lon],{pane:'dots',interactive:false,...dotStyle(p)}).addTo(map);
  dots.set(p.id,d);
 }
 map.on('zoomend',()=>{for(const p of pubs)dots.get(p.id)?.setStyle(dotStyle(p))});
 $('status').textContent='';
 if(imported?.length){
  let k=0;const t=Date.now();
  for(const id of imported)if(byId.has(id)&&!visited.has(id)){visited.set(id,t);pending.add(id);k++}
  if(k){saveLocal();restyleAll();note(`Welcome to the new address. Your ${k} visit${k>1?'s':''} came with you.`,8000)}
 }
 loadBoard();
 render();
 connectDb();
}

const note=(t,ms)=>{$('status').textContent=t;if(ms)setTimeout(()=>{if($('status').textContent===t)$('status').textContent=''},ms)};
const owned=id=>viewing?viewing.set.has(id):visited.has(id);
function cellStyle(p){
 const on=owned(p.id),s=p===sel,c=css(viewing?'--rival':'--claim');
 return{color:s?css('--hi'):c,weight:s?3.5:on?1.2:.9,opacity:s?1:on?.9:.55,fillColor:c,fillOpacity:on?(fellBack?.75:.38):0,fill:true};
}
function dotStyle(p){
 const z=map.getZoom(),on=owned(p.id);
 return{radius:z<6.5?1.5:z<8?2.5:z<10?3.5:z<13?5:6,weight:z<9?0:1.5,color:css('--land'),fillColor:on?css('--land'):css(viewing?'--rival':'--claim'),fillOpacity:on?1:.85,stroke:z>=9||on};
}
function restyleAll(){for(const p of pubs){layers.get(p.id)?.setStyle(cellStyle(p));dots.get(p.id)?.setStyle(dotStyle(p))}}
function restyle(p){if(!p)return;layers.get(p.id)?.setStyle(cellStyle(p));dots.get(p.id)?.setStyle(dotStyle(p))}

// Backup map when tiles cannot load (the Claude page blocks outside images)
let fellBack=false;
async function fallback(){
 fellBack=true;
 $('map').style.background=css('--sea');
 const [uk,base]=await Promise.all([fetch('uk.json').then(r=>r.json()),fetch('base.json').then(r=>r.json()).catch(()=>null)]);
 map.createPane('ground').style.zIndex=200;
 L.geoJSON(uk,{pane:'ground',interactive:false,style:{stroke:false,fillColor:css('--land'),fillOpacity:1}}).addTo(map);
 if(base){
  const line=(c,style)=>L.geoJSON({type:'MultiLineString',coordinates:c},{pane:'ground',interactive:false,style}).addTo(map);
  line(base.roads,{color:css('--road'),weight:1.5,opacity:1});
  line(base.rivers,{color:css('--water'),weight:1.3,opacity:1});
  L.geoJSON({type:'MultiPolygon',coordinates:base.lakes},{pane:'ground',interactive:false,style:{color:css('--water'),weight:.6,fillColor:css('--sea'),fillOpacity:1}}).addTo(map);
  line(base.borders,{color:css('--muted'),weight:1.4,dashArray:'5 4',opacity:1});
  const towns=base.places.map(([n,lon,lat,pop])=>({pop,m:L.marker([lat,lon],{pane:'labels',interactive:false,keyboard:false,icon:L.divIcon({className:'',html:`<div class="town${pop>=250000?' big':''}">${esc(n)}</div>`,iconSize:[0,0]})}),n}));
  const declutter=()=>{
   const kept=[],b=map.getBounds().pad(.1),z=map.getZoom();
   for(const t of towns){
    const ll=t.m.getLatLng();let show=false;
    if(b.contains(ll)&&kept.length<40+z*25){
     const pt=map.latLngToContainerPoint(ll),f=t.pop>=250000?14:12,w=t.n.length*f*.55+8,h=f+6;
     show=!kept.some(k=>Math.abs(k.x-pt.x)*2<k.w+w&&Math.abs(k.y-pt.y)*2<k.h+h);
     if(show)kept.push({x:pt.x,y:pt.y,w,h});
    }
    if(show&&!map.hasLayer(t.m))t.m.addTo(map);else if(!show&&map.hasLayer(t.m))map.removeLayer(t.m);
   }
  };
  map.on('zoomend moveend',declutter);declutter();
 }
 restyleAll();
 $('status').textContent='Simple map shown: detailed map tiles can\'t load here. Open spoons-map.vercel.app for full detail.';
 setTimeout(()=>$('status').textContent='',9000);
}

function select(p,fly){
 const prev=sel;sel=p;restyle(prev);restyle(p);layers.get(p.id)?.bringToFront();
 $('card').hidden=false;
 $('cN').textContent=p.n;
 $('cM').textContent=[p.c,p.p,`${fmt(p.a)} km² of territory`].filter(Boolean).join(' · ');
 if(fly)show(p);
 render();
}
function show(p){
 const lay=layers.get(p.id);
 if(lay)map.flyToBounds(lay.getBounds(),{padding:[30,30],maxZoom:14,duration:.9});
 else map.flyTo([p.lat,p.lon],13);
}
function nearMe(){
 $('status').textContent='Finding you…';
 navigator.geolocation.getCurrentPosition(pos=>{
  const {latitude:la,longitude:lo}=pos.coords,R=Math.PI/180;
  let best=null,bd=1e9;
  for(const p of pubs){const d=((p.lat-la)**2)+((p.lon-lo)*Math.cos(la*R))**2;if(d<bd){bd=d;best=p}}
  $('status').textContent='';
  if(best){select(best,false);map.flyTo([la,lo],14,{duration:.9})}
 },()=>{$('status').textContent='Location isn\'t available here.';setTimeout(()=>$('status').textContent='',4000)},{timeout:10000});
}

function toggle(p){
 if(visited.has(p.id)){visited.delete(p.id);db&&db.doc(`data/users/${uid}/${p.id}`).delete().catch(dbErr)}
 else{const t=Date.now();visited.set(p.id,t);db&&db.doc(`data/users/${uid}/${p.id}`).set({t}).catch(dbErr)}
 if(!db)pending.add(p.id);
 saveLocal();restyle(p);render();
 if(lbMe?.id){clearTimeout(syncT);syncT=setTimeout(()=>submit(true),2500)}
}
function dbErr(e){$('saveNote').textContent='Could not save to your account just now; kept in this browser.'}

function li(p,right){
 const l=document.createElement('li');l.tabIndex=0;
 const a=document.createElement('span');a.className='nm';a.textContent=p.n+(p.c?', '+p.c:'');
 const s=document.createElement('small');s.textContent=right;
 l.append(a,s);
 const go=()=>select(p,true);l.onclick=go;l.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
 return l;
}
const empty=t=>Object.assign(document.createElement('div'),{className:'empty',textContent:t});

function render(){
 const on=pubs.filter(p=>visited.has(p.id));
 const area=on.reduce((s,p)=>s+p.a,0);
 $('sN').textContent=on.length;$('sNof').textContent=`of ${pubs.length} visited`;
 $('sA').textContent=fmt(area);
 const pc=area/UK_KM2*100;$('sP').textContent=(pc<10&&pc>0?pc.toFixed(1):Math.round(pc))+'%';
 $('bar').style.width=Math.min(100,pc)+'%';
 if(sel){const v=visited.has(sel.id);$('cT').textContent=v?'Unclaim (not visited)':'Mark as visited';$('cT').className=v?'ghost':''}
 const mine=on.sort((a,b)=>(visited.get(b.id)||0)-(visited.get(a.id)||0));
 $('mine').replaceChildren(...(mine.length?mine.map(p=>li(p,fmt(p.a)+' km²')):[empty('Nothing claimed yet. Click a territory on the map or search for your local.')]));
 $('big').replaceChildren(...pubs.filter(p=>!visited.has(p.id)).slice(0,6).map(p=>li(p,fmt(p.a)+' km²')));
}

// ---- Leaderboard ----
async function api(path,opts){
 const r=await fetch('/api/'+path,opts);
 let j=null;try{j=await r.json()}catch(e){}
 if(!r.ok)throw new Error(j?.error||'Something went wrong. Try again.');
 return j;
}
async function loadBoard(fresh){
 try{
  const j=await api('leaderboard'+(fresh?'?fresh='+Date.now():''));
  lbOn=true;$('lbBox').hidden=false;$('lbOff').hidden=true;
  $('lbCount').textContent=j.total?`${j.total} ${j.total===1?'player':'players'}`:'';
  $('lb').replaceChildren(...(j.rows.length?j.rows.map(r=>{
   const l=document.createElement('li');l.tabIndex=0;if(r.id===lbMe?.id)l.className='me';
   const a=document.createElement('span');a.className='nm';
   const k=document.createElement('b');k.className='rk';k.textContent=r.rank;
   a.append(k,document.createTextNode(r.name));
   const s=document.createElement('small');s.textContent=`${r.n} pub${r.n===1?'':'s'} · ${fmt(r.km2)} km²`;
   l.append(a,s);
   const go=()=>viewEntry(r.id);l.onclick=go;l.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
   return l;
  }):[empty('Nobody yet. Be the first.')]));
  renderMe();
 }catch(e){$('lbBox').hidden=true;$('lbOff').hidden=false}
}
function renderMe(){
 $('lbName').value||=lbMe?.name||'';
 $('lbGo').textContent=lbMe?.id?'Update my entry':'Submit my territory';
 if(lbMe?.rank&&!$('lbMsg').dataset.err)$('lbMsg').textContent=`You're #${lbMe.rank} of ${lbMe.total}. Your entry updates as you mark more pubs.`;
}
async function submit(quiet){
 const name=$('lbName').value.trim()||lbMe?.name||'';
 if(!name){$('lbMsg').textContent='Pick a name first.';$('lbName').focus();return}
 if(!visited.size){if(!quiet)$('lbMsg').textContent='Mark at least one pub as visited first.';return}
 $('lbGo').disabled=true;delete $('lbMsg').dataset.err;
 try{
  const j=await api('submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,visits:[...visited.keys()],...(lbMe?.id?{id:lbMe.id,token:lbMe.token}:{})})});
  lbMe={id:j.id,token:j.token||lbMe?.token,name:j.name,rank:j.rank,total:j.total};saveMe();
  $('lbMsg').textContent='';renderMe();loadBoard(true);
 }catch(e){$('lbMsg').textContent=e.message;$('lbMsg').dataset.err=1}
 finally{$('lbGo').disabled=false}
}
async function viewEntry(id){
 try{
  const j=await api('entry?id='+encodeURIComponent(id));
  viewing={...j,set:new Set(j.visits)};
  $('vT').textContent=`${j.name}'s territory: #${j.rank} · ${j.n} pub${j.n===1?'':'s'} · ${fmt(j.km2)} km²`;
  $('viewing').hidden=false;restyleAll();
  const b=L.latLngBounds([]);for(const v of j.visits){const lay=layers.get(v);if(lay)b.extend(lay.getBounds())}
  if(b.isValid())map.flyToBounds(b,{padding:[30,30],maxZoom:12,duration:.9});
 }catch(e){note(e.message,4000)}
}
$('vBack').onclick=()=>{viewing=null;$('viewing').hidden=true;restyleAll()};
$('lbForm').onsubmit=e=>{e.preventDefault();submit(false)};

$('cT').onclick=()=>sel&&toggle(sel);
$('cZ').onclick=()=>sel&&show(sel);
$('q').oninput=()=>{
 const q=$('q').value.trim().toLowerCase();
 if(!q){$('res').replaceChildren();return}
 const hits=pubs.filter(p=>(p.n+' '+p.c+' '+p.p).toLowerCase().includes(q)).slice(0,8);
 $('res').replaceChildren(...(hits.length?hits.map(p=>li(p,visited.has(p.id)?'claimed':fmt(p.a)+' km²')):[empty('No pub matches that.')]));
};

async function connectDb(){
 try{
  const [d,u]=await Promise.all([window.claude?.use?.('db'),window.claude?.use?.('user')]);
  if(!d||!u)return;
  const id=await u.id();if(!id)return;
  db=d;uid=id;
  db.collection(`data/users/${uid}`).onSnapshot(snap=>{
   if(snap.metadata?.fromCache&&!snap.docs.length)return;
   const fromDb=new Map(snap.docs.map(s=>[s.id,s.data().t||0]));
   for(const k of pending){const t=visited.get(k);if(t&&!fromDb.has(k)){db.doc(`data/users/${uid}/${k}`).set({t}).catch(dbErr);fromDb.set(k,t)}else if(!t&&fromDb.has(k)){db.doc(`data/users/${uid}/${k}`).delete().catch(dbErr);fromDb.delete(k)}}
   pending.clear();
   visited=new Map([...fromDb].filter(([k])=>byId.has(k)));
   saveLocal();restyleAll();render();
   $('saveNote').textContent='Visits are saved to your Claude account, private to you.';
  },dbErr);
 }catch(e){}
}

if(!moving)main().catch(e=>{$('status').textContent='The map failed to load. Reload to try again.'});
}
