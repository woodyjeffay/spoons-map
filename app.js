// Spoons territory: map, visits and leaderboard.
import * as maplibregl from './vendor/maplibre-gl.mjs';

const UK_KM2=242306, LS='spoons.visited.v1', LB='spoons.lb.v1', SITE='https://spoons-map.vercel.app';
const $=id=>document.getElementById(id);
const fmt=n=>Math.round(n).toLocaleString('en-GB');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
let pubs=[],byId=new Map(),visited=new Map(),sel=null,map,popup=null,ready=false,boxes=new Map(),db=null,uid=null;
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

// ---- Map ----
// Territories and pubs are drawn on the GPU by MapLibre. Whether a pub is claimed, hovered or not is
// "feature state", so changing one pub never redraws the rest.
const UK=[[-8.7,49.85],[1.8,60.9]];
const TILES='https://tiles.openfreemap.org/styles/positron';
const calm=matchMedia('(prefers-reduced-motion: reduce)'),darkMq=matchMedia('(prefers-color-scheme: dark)'),narrow=matchMedia('(max-width: 800px)');
const dark=()=>{const t=document.documentElement.dataset.theme;return t?t==='dark':darkMq.matches};
const PALETTE={
 light:{land:'#fbfcfe',sea:'#d3e1f2',green:'#edf3ec',town:'#f0f3f8',road:'#dfe5ee',casing:'#ccd5e3',border:'#93a3bf',text:'#4a5d80',halo:'#ffffff',claim:'#1c3f7a',edge:'#5f7fb5',hi:'#3d7be0',rival:'#d9480f',dot:'#ffffff'},
 dark:{land:'#13294d',sea:'#0a1a33',green:'#152e50',town:'#18305a',road:'#27426e',casing:'#1d3560',border:'#5d78a6',text:'#a8b8d4',halo:'#0f2244',claim:'#6f9be6',edge:'#5b82c4',hi:'#d2e2fb',rival:'#ff8a4c',dot:'#0f2244'},
};
let tileStyle=null,cellData=null,pubData=null,me=null;

// OpenFreeMap's street map, recoloured to match the page.
function streetLayers(c){
 const drop=/shield|airport|oneway|highway-name-path/;
 return tileStyle.layers.filter(l=>!drop.test(l.id)).map(l=>{
  l=structuredClone(l);const p=l.paint||={},src=l['source-layer']||'';
  if(l.type==='background')p['background-color']=c.land;
  else if(l.type==='fill'){
   p['fill-color']=src==='water'?c.sea:/park|wood/.test(l.id)?c.green:/resid|building/.test(l.id)?c.town:c.land;
   if(l.id==='building')p['fill-outline-color']=c.road;
  }else if(l.type==='line')p['line-color']=src==='waterway'?c.sea:src==='boundary'?c.border:/casing/.test(l.id)?c.casing:/dashline/.test(l.id)?c.land:c.road;
  else if(l.type==='symbol'){
   Object.assign(p,{'text-color':c.text,'text-halo-color':c.halo,'text-halo-width':1.4});
   if(src==='place')delete l.layout['icon-image'];
  }
  return l;
 });
}
const state=(k,yes,no)=>['case',['boolean',['feature-state',k],false],yes,no];
const byZoom=(...a)=>['interpolate',['linear'],['zoom'],...a];
function buildStyle(){
 const c=PALETTE[dark()?'dark':'light'],own=viewing?c.rival:c.claim,none=['==',['get','id'],sel?.id??''];
 const street=tileStyle?streetLayers(c):[{id:'bg',type:'background',paint:{'background-color':c.sea}},...(backup?backupLayers(c):[])];
 const at=street.findIndex(l=>l.type==='symbol'),under=at<0?street:street.slice(0,at),labels=at<0?[]:street.slice(at);
 return{
  version:8,
  ...(tileStyle&&{glyphs:tileStyle.glyphs,sprite:tileStyle.sprite}),
  sources:{
   ...(tileStyle?{openmaptiles:tileStyle.sources.openmaptiles}:backup?.sources),
   cells:{type:'geojson',data:cellData,promoteId:'id',tolerance:.2},
   pubs:{type:'geojson',data:pubData,promoteId:'id'},
   me:{type:'geojson',data:{type:'FeatureCollection',features:me?[{type:'Feature',properties:{},geometry:{type:'Point',coordinates:me}}]:[]}},
  },
  layers:[
   ...under,
   {id:'cells',type:'fill',source:'cells',paint:{'fill-color':own,'fill-antialias':false,'fill-opacity':state('own',state('hover',.55,.42),state('hover',.14,.01))}},
   {id:'edges',type:'line',source:'cells',layout:{'line-join':'round'},paint:{'line-color':state('own',own,c.edge),'line-width':byZoom(5,.5,9,1.2,14,2),'line-opacity':byZoom(5,.55,9,.8)}},
   {id:'sel',type:'line',source:'cells',filter:none,layout:{'line-join':'round'},paint:{'line-color':c.hi,'line-width':byZoom(5,2.5,12,4)}},
   {id:'pubs',type:'circle',source:'pubs',paint:{
    'circle-color':state('own',own,c.dot),'circle-stroke-color':own,
    'circle-radius':byZoom(5,1.5,7,2.5,9,4,12,state('hover',8,6.5),16,state('hover',11,9)),
    'circle-stroke-width':byZoom(5,.7,9,1.6,13,2.5)}},
   ...labels,
   {id:'pub-sel',type:'circle',source:'pubs',filter:none,paint:{'circle-color':c.hi,'circle-stroke-color':c.dot,'circle-stroke-width':2.5,'circle-radius':byZoom(5,5,12,9,16,11)}},
   ...(tileStyle?[{id:'pub-names',type:'symbol',source:'pubs',minzoom:9.5,
    layout:{'text-field':['get','n'],'text-font':['Noto Sans Bold'],'text-size':byZoom(9.5,11,14,14),'text-variable-anchor':['top','bottom','left','right'],'text-radial-offset':.9,'text-max-width':9,'text-padding':4},
    paint:{'text-color':own,'text-halo-color':c.halo,'text-halo-width':1.8}}]:[]),
   {id:'me',type:'circle',source:'me',paint:{'circle-radius':7,'circle-color':'#1a9d5a','circle-stroke-color':'#fff','circle-stroke-width':3}},
  ],
 };
}

// Backup map, used when the street map can't load.
let backup=null;
async function loadBackup(){
 const [uk,b]=await Promise.all([fetch('uk.json').then(r=>r.json()),fetch('base.json').then(r=>r.json()).catch(()=>null)]);
 const geo=(type,coordinates)=>({type:'geojson',data:{type:'Feature',properties:{},geometry:{type,coordinates}}});
 backup={sources:{uk:{type:'geojson',data:uk},...(b&&{roads:geo('MultiLineString',b.roads),rivers:geo('MultiLineString',b.rivers),lakes:geo('MultiPolygon',b.lakes),borders:geo('MultiLineString',b.borders)})},places:b?.places||[],full:!!b};
}
function backupLayers(c){
 const line=(id,color,width,dash)=>({id,type:'line',source:id,paint:{'line-color':color,'line-width':width,...(dash&&{'line-dasharray':dash})}});
 return[{id:'uk',type:'fill',source:'uk',paint:{'fill-color':c.land}},...(backup.full?[line('roads',c.casing,1.5),line('rivers',c.sea,1.3),{id:'lakes',type:'fill',source:'lakes',paint:{'fill-color':c.sea}},line('borders',c.border,1.4,[4,3])]:[])];
}
function backupTowns(){
 const kept=[];
 for(const [n,lon,lat,pop] of [...backup.places].sort((a,b)=>b[3]-a[3])){
  if(pop<200000||kept.some(([x,y])=>Math.abs(x-lon)<2&&Math.abs(y-lat)<.6))continue;
  kept.push([lon,lat]);
  const el=Object.assign(document.createElement('div'),{className:'town',textContent:n});
  new maplibregl.Marker({element:el}).setLngLat([lon,lat]).addTo(map);
 }
}

async function main(){
 loadLocal();
 const json=(u,ms)=>fetch(u,ms?{signal:AbortSignal.timeout(ms)}:{}).then(r=>{if(!r.ok)throw new Error(u);return r.json()});
 const [pj,cells,street]=await Promise.all([json('pubs.json'),json('cells.json'),json(TILES,8000).catch(()=>null)]);
 pubs=pj;tileStyle=street;
 if(!street)await loadBackup();
 const shapes=[],points=[];
 for(const p of pubs){
  byId.set(p.id,p);
  p.find=plain(`${p.n} ${p.c} ${p.p}`);
  points.push({type:'Feature',properties:{id:p.id,n:p.n},geometry:{type:'Point',coordinates:[p.lon,p.lat]}});
  if(!cells[p.id]?.length)continue;
  shapes.push({type:'Feature',properties:{id:p.id},geometry:{type:'MultiPolygon',coordinates:cells[p.id]}});
  const b=[180,90,-180,-90];
  for(const poly of cells[p.id])for(const [x,y] of poly[0]){if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y}
  boxes.set(p.id,b);
 }
 cellData={type:'FeatureCollection',features:shapes};pubData={type:'FeatureCollection',features:points};

 map=new maplibregl.Map({
  container:'map',style:buildStyle(),bounds:UK,fitBoundsOptions:{padding:20},
  minZoom:3.5,maxZoom:18,maxBounds:[[-32,43],[26,66]],
  dragRotate:false,pitchWithRotate:false,touchPitch:false,attributionControl:{compact:true},
 });
 map.touchZoomRotate.disableRotation();map.keyboard.disableRotation();
 map.addControl(new maplibregl.ScaleControl({unit:'imperial'}),'bottom-left');
 map.on('style.load',()=>{ready=true;restyleAll()});
 if(backup){backupTowns();note('Simple map shown: the street map can’t load right now.',9000)}else $('status').textContent='';

 const retheme=()=>{ready=false;map.setStyle(buildStyle(),{diff:false})};
 darkMq.addEventListener('change',retheme);
 new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

 // Pointing: a pub within reach of the pointer wins, otherwise the territory underneath it.
 const reach=matchMedia('(pointer: coarse)').matches?22:12;
 const pick=pt=>{
  if(!ready)return null;
  let best=null,bd=reach;
  for(const f of map.queryRenderedFeatures([[pt.x-reach,pt.y-reach],[pt.x+reach,pt.y+reach]],{layers:['pubs']})){
   const p=byId.get(f.properties.id),q=map.project([p.lon,p.lat]),d=Math.hypot(q.x-pt.x,q.y-pt.y);
   if(d<bd){bd=d;best=p}
  }
  if(best&&map.getZoom()>=8)return best;
  const f=map.queryRenderedFeatures(pt,{layers:['cells']})[0];
  return f?byId.get(f.properties.id):best;
 };
 let hover=null;
 const setHover=p=>{
  if(p===hover)return;
  if(ready&&hover)mark(hover,{hover:false});
  hover=p;if(p)mark(p,{hover:true});
  map.getCanvas().style.cursor=p?'pointer':'';
  $('hover').textContent=p?`${p.n}${p.c?', '+p.c:''}`:'';
 };
 if(matchMedia('(hover: hover)').matches){
  map.on('mousemove',e=>setHover(pick(e.point)));
  map.on('mouseout',()=>setHover(null));
  map.on('dragstart',()=>setHover(null));
 }
 map.on('click',e=>{const p=pick(e.point);p?select(p,false):deselect()});

 $('zIn').onclick=()=>map.zoomIn();
 $('zOut').onclick=()=>map.zoomOut();
 $('zUk').onclick=()=>{deselect();map.fitBounds(UK,{padding:20,duration:700})};
 if('geolocation' in navigator)$('zMe').onclick=nearMe;else $('zMe').hidden=true;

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
function mark(p,s){if(!ready)return;map.setFeatureState({source:'pubs',id:p.id},s);if(boxes.has(p.id))map.setFeatureState({source:'cells',id:p.id},s)}
function restyle(p){if(p)mark(p,{own:owned(p.id)})}
function restyleAll(){for(const p of pubs)restyle(p)}
function recolour(){
 const c=PALETTE[dark()?'dark':'light'],own=viewing?c.rival:c.claim;
 if(ready){
  map.setPaintProperty('cells','fill-color',own);
  map.setPaintProperty('edges','line-color',state('own',own,c.edge));
  map.setPaintProperty('pubs','circle-color',state('own',own,c.dot));
  map.setPaintProperty('pubs','circle-stroke-color',own);
  if(map.getLayer('pub-names'))map.setPaintProperty('pub-names','text-color',own);
 }
 restyleAll();if(sel)fillCard();
}
function highlight(){if(ready)for(const l of ['sel','pub-sel'])map.setFilter(l,['==',['get','id'],sel?.id??''])}

// ---- The card on the map ----
function select(p,fly){
 sel=p;highlight();closeSheet();
 if(!popup){
  popup=new maplibregl.Popup({closeOnClick:false,focusAfterOpen:false,maxWidth:'290px',offset:14,className:'card'}).setDOMContent($('card'));
  popup.on('close',()=>{if(!moved){sel=null;highlight()}});
 }
 moved=true;popup.remove();moved=false;
 popup.setLngLat([p.lon,p.lat]).addTo(map);
 $('card').hidden=false;fillCard();
 if(fly)show(p);else requestAnimationFrame(keepInView);
}
let moved=false;
function deselect(){if(sel)popup.remove()}
function fillCard(){
 const p=sel,v=visited.has(p.id);
 $('cN').textContent=p.n;
 $('cM').textContent=[p.c,p.p].filter(Boolean).join(' · ');
 $('cA').textContent=`${fmt(p.a)} km² of territory`+(viewing?.set.has(p.id)?`, claimed by ${viewing.name}`:v?', yours':'');
 $('cT').textContent=v?'Remove visit':'Mark as visited';$('cT').className=v?'ghost':'';
}
// Nudge the map so the card is never cut off by an edge or the search box.
function keepInView(){
 const a=popup?.getElement()?.getBoundingClientRect(),b=$('map').getBoundingClientRect();if(!a)return;
 const top=b.top+$('find').offsetHeight+24,side=b.right-64;
 const dx=a.left<b.left+12?a.left-b.left-12:a.right>side?a.right-side:0,dy=a.top<top?a.top-top:a.bottom>b.bottom-24?a.bottom-b.bottom+24:0;
 if(dx||dy)map.panBy([dx,dy],{duration:300});
}
function show(p){
 const b=boxes.get(p.id);
 const cam=b&&map.cameraForBounds([[b[0],b[1]],[b[2],b[3]]],{padding:40,maxZoom:14});
 map.flyTo({center:[p.lon,p.lat],zoom:Math.max(cam?.zoom??13,7.5),duration:1100});
 map.once('moveend',()=>{if(sel===p)keepInView()});
}
function nearMe(){
 $('status').textContent='Finding you…';
 navigator.geolocation.getCurrentPosition(pos=>{
  const {latitude:la,longitude:lo}=pos.coords,R=Math.PI/180;
  let best=null,bd=1e9;
  for(const p of pubs){const d=((p.lat-la)**2)+((p.lon-lo)*Math.cos(la*R))**2;if(d<bd){bd=d;best=p}}
  $('status').textContent='';
  if(!best)return;
  if(la<49||la>61.5||lo<-11||lo>3){note('You’re outside the UK, so there’s no local to find.',5000);return}
  me=[lo,la];map.getSource('me')?.setData({type:'Feature',properties:{},geometry:{type:'Point',coordinates:me}});
  select(best,false);
  const b=new maplibregl.LngLatBounds(me,me).extend([best.lon,best.lat]);
  map.fitBounds(b,{padding:{top:230,bottom:60,left:70,right:80},maxZoom:14,duration:1100});
 },()=>note('Location isn’t available here.',4000),{timeout:10000});
}

function toggle(p){
 if(visited.has(p.id)){visited.delete(p.id);db&&db.doc(`data/users/${uid}/${p.id}`).delete().catch(dbErr)}
 else{const t=Date.now();visited.set(p.id,t);db&&db.doc(`data/users/${uid}/${p.id}`).set({t}).catch(dbErr)}
 if(!db)pending.add(p.id);
 saveLocal();restyle(p);if(sel===p)fillCard();render();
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
 const pc=area/UK_KM2*100;$('sP').textContent=(pc>0&&pc<.1?'<0.1':pc<10&&pc>0?pc.toFixed(1):Math.round(pc))+'%';
 $('bar').style.width=Math.min(100,pc)+'%';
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
  $('viewing').hidden=false;deselect();closeSheet();recolour();
  const b=new maplibregl.LngLatBounds();for(const v of j.visits){const x=boxes.get(v);if(x)b.extend([x[0],x[1]]).extend([x[2],x[3]])}
  if(!b.isEmpty())map.fitBounds(b,{padding:40,maxZoom:12,duration:1100});
 }catch(e){note(e.message,4000)}
}
$('vBack').onclick=()=>{viewing=null;$('viewing').hidden=true;recolour()};
$('lbForm').onsubmit=e=>{e.preventDefault();submit(false)};

$('cT').onclick=()=>sel&&toggle(sel);
$('cZ').onclick=()=>sel&&show(sel);

// ---- Search: type, arrow keys, Enter ----
const plain=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g,'');
let hits=[],at=0;
function search(){
 const q=plain($('q').value.trim()),words=q.split(/\s+/);
 at=0;hits=!q?[]:pubs.filter(p=>words.every(w=>p.find.includes(w)))
  .map(p=>[plain(p.c).startsWith(q)?0:plain(p.n).replace(/^the /,'').startsWith(q.replace(/^the /,''))?1:2,p]).sort((a,b)=>a[0]-b[0]).slice(0,8).map(x=>x[1]);
 $('res').hidden=!q;$('q').setAttribute('aria-expanded',!!q);
 $('res').replaceChildren(...(hits.length?hits.map((p,i)=>{
  const l=document.createElement('li');l.id='hit'+i;l.setAttribute('role','option');
  const a=Object.assign(document.createElement('span'),{className:'nm',textContent:p.n});
  l.append(a,Object.assign(document.createElement('small'),{textContent:p.c+(visited.has(p.id)?' ✓':'')}));
  l.onpointerdown=e=>e.preventDefault();l.onclick=()=>choose(p);
  return l;
 }):[empty('No pub matches that.')]));
 point();
}
function point(){[...$('res').children].forEach((l,i)=>l.setAttribute('aria-selected',i===at));$('q').setAttribute('aria-activedescendant',hits.length?'hit'+at:'')}
function choose(p){$('q').value='';search();$('q').blur();select(p,true)}
$('q').oninput=$('q').onfocus=search;
$('q').onblur=()=>{$('res').hidden=true;$('q').setAttribute('aria-expanded',false)};
$('q').onkeydown=e=>{
 if(e.key==='Escape'){$('q').value='';search();$('q').blur()}
 else if(!hits.length)return;
 else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();at=(at+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length;point()}
 else if(e.key==='Enter'){e.preventDefault();choose(hits[at])}
};
addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target!==$('q'))deselect()});

// ---- Phones: the panel is a sheet that slides up over the map ----
const setSheet=open=>{$('side').classList.toggle('open',open);$('grip').setAttribute('aria-expanded',open);$('grip').setAttribute('aria-label',open?'Hide details':'Show details')};
const closeSheet=()=>{if(narrow.matches)setSheet(false)};
$('grip').onclick=()=>setSheet(!$('side').classList.contains('open'));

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
   saveLocal();restyleAll();if(sel)fillCard();render();
   $('saveNote').textContent='Visits are saved to your Claude account, private to you.';
  },dbErr);
 }catch(e){}
}

if(!moving)main().catch(e=>{console.error(e);$('status').textContent='The map failed to load. Reload to try again.'});
