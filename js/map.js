(() => {
'use strict';
const {BASE,loadJSON,bounds,raster}=ML; const APP_BASE_URL=BASE; const $=id=>document.getElementById(id); const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); const niceNumber=v=>Number(v).toLocaleString('ja-JP');
  const OSM_LAYERS = [{"key": "osm_bus_stop", "label": "バス停", "emoji": "🚌", "description": "交通の便。路線・事業者・名称などが登録されている場合はポップアップに表示します。", "count": 6450}, {"key": "osm_station", "label": "駅", "emoji": "🚉", "description": "鉄道駅。名称・路線・事業者などを確認できます。", "count": 408}, {"key": "osm_cafe", "label": "カフェ", "emoji": "☕", "description": "休憩・飲食に利用できるカフェ。", "count": 2109}, {"key": "osm_fast_food", "label": "ファストフード", "emoji": "🍔", "description": "ファストフード店。", "count": 1483}, {"key": "osm_convenience", "label": "コンビニ", "emoji": "🏪", "description": "コンビニエンスストア。", "count": 2291}, {"key": "osm_pharmacy", "label": "ドラッグストア", "emoji": "💊", "description": "薬局・ドラッグストア。", "count": 228}, {"key": "osm_supermarket", "label": "スーパー", "emoji": "🛒", "description": "スーパーマーケット。", "count": 726}, {"key": "osm_toilets", "label": "トイレ", "emoji": "🚻", "description": "トイレ。利用条件や設備情報がある場合はポップアップに表示します。", "count": 1401}, {"key": "osm_yado", "label": "宿泊施設", "emoji": "🏨", "description": "ホテル・旅館・ゲストハウス等の宿泊施設。", "count": 953}, {"key": "osm_park", "label": "公園", "emoji": "🌳", "description": "参考レイヤー。利便性指標の計算対象には含めていません。", "count": 2}, {"key": "osm_restaurant", "label": "飲食店", "emoji": "🍽️", "description": "参考レイヤー。今回確定した「食べる・休む」指標（カフェ・ファストフード）には含めていません。", "count": 7210}];
  const CATEGORY = {
    travel: { label:'行き帰り', description:'駅を重視し、バス停を加味した交通の利便性。', fields:[['station_n','駅',8],['busstop_n','バス停',1]] },
    eat: { label:'食べる・休む', description:'カフェとファストフードの件数から算出。', fields:[['cafe_n','カフェ',1],['fastfood_n','ファストフード',1]] },
    buy: { label:'買う', description:'ドラッグストア・スーパー・コンビニの件数から算出。', fields:[['pharmacy_n','ドラッグストア',1],['supermarket_n','スーパー',1],['convenience_n','コンビニ',1]] },
    toilet: { label:'もよおす', description:'トイレの件数から算出。', fields:[['toilets_n','トイレ',1]] },
    stay: { label:'泊まる', description:'宿泊施設の件数から算出。', fields:[['accommodation_n','宿泊施設',1]] }
  };
  function popupLink(url,label){
    if(!url || !/^https?:\/\//i.test(url)) return '';
    return `<p><a class="popup-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a></p>`;
  }
  let photoIndex = {};
  function memoPopup(p){
    const title=p['メモ_mem'] || '思い出メモ';
    return `<div class="popup-title">${esc(title.split('。')[0] || '思い出メモ')}</div><div class="popup-date">歩いた日：${esc(p['日付'] || '日付未登録')}</div><div>${esc(title)}</div>${popupLink(p['メモ_url'],'Google Mapsで場所を見る')}`;
  }
  function memoWithPhotos(p){
    const root=document.createElement('div'); root.innerHTML=memoPopup(p);
    const id=String(p.fid ?? p.IID ?? '');
    const paths=photoIndex[id]; if(!Array.isArray(paths)||!paths.length)return root;
    const gallery=document.createElement('div');gallery.className='memo-gallery';
    const img=document.createElement('img');img.alt='道中の写真';img.tabIndex=0;img.setAttribute('role','button');gallery.append(img);
    let i=0;const counter=document.createElement('span');
    const render=()=>{img.src=new URL(paths[i],APP_BASE_URL).href;counter.textContent=`${i+1} / ${paths.length}`;};
    const enlarge=()=>{const d=document.createElement('dialog');d.className='memo-photo-dialog';const close=document.createElement('button');close.textContent='閉じる';close.onclick=()=>d.close();const big=document.createElement('img');big.src=img.src;big.alt=img.alt;d.append(close,big);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();};
    img.onclick=enlarge;img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();enlarge();}};
    if(paths.length>1){const nav=document.createElement('div');nav.className='memo-photo-nav';for(const [label,step] of [['前の写真',-1],['次の写真',1]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{i=(i+step+paths.length)%paths.length;render();};nav.append(b);if(step===-1)nav.append(counter);}gallery.append(nav);}
    root.append(gallery);render();return root;
  }
  function routePopup(p){
    const id=p.IID ?? p.order ?? '';
    const len=Number(p.nagsa);
    const lenText=Number.isFinite(len)?`${(len/1000).toFixed(2)} km`:'—';
    return `<div class="popup-title">東海道・区間 ${esc(id)}</div><table class="popup-table"><tr><td>区間長</td><td>${esc(lenText)}</td></tr><tr><td>順序</td><td>${esc(p.order ?? '—')}</td></tr></table>`;
  }
  function percentile(values,p){
    const a=values.map(v=>Number(v)||0).sort((x,y)=>x-y);
    if(!a.length) return 0;
    return a[Math.min(a.length-1,Math.max(0,Math.ceil(p*a.length)-1))];
  }
  function facilityScore(n, reference){
    n=Number(n)||0; reference=Number(reference)||0;
    if(reference<=0) return 0;
    return Math.max(0,Math.min(100,100*Math.log1p(n)/Math.log1p(reference)));
  }
  function createScoreModel(data,category){
    const cfg=CATEGORY[category];
    const refs={};
    cfg.fields.forEach(([field])=>refs[field]=percentile(data.features.map(f=>(f.properties||{})[field]),.95));
    return {refs,score(p){
      const parts=cfg.fields.map(([field,label,weight])=>({field,label,weight,count:Number(p[field])||0,score:facilityScore(p[field],refs[field])}));
      const totalWeight=parts.reduce((s,x)=>s+x.weight,0)||1;
      const score=parts.reduce((s,x)=>s+x.score*x.weight,0)/totalWeight;
      return {score,parts};
    }};
  }
  function scoreColor(s){
    if(s<20)return '#eee7d5'; if(s<40)return '#d7d7ae'; if(s<60)return '#aebe8b'; if(s<80)return '#78986f'; return '#3e6952';
  }
  function getDisplayName(p){return p.display_name||p['name:ja']||p.name||p.brand||p.operator||'名称未登録';}
  function osmPopup(p,latlng){
    const name=getDisplayName(p);
    const rows=[];
    if(p.operator) rows.push(['事業者',p.operator]);
    if(p.brand) rows.push(['ブランド',p.brand]);
    if(p.cuisine) rows.push(['料理',p.cuisine]);
    if(p.network) rows.push(['路線・ネットワーク',p.network]);
    if(p.ref) rows.push(['番号',p.ref]);
    if(p.opening_hours) rows.push(['営業時間',p.opening_hours]);
    if(p.addr_full||p['addr:full']) rows.push(['住所',p.addr_full||p['addr:full']]);
    if(p.wheelchair) rows.push(['車いす対応',p.wheelchair]);
    const table=rows.map(x=>`<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td></tr>`).join('');
    const website=p.website||p['contact:website'];
    const google=`https://www.google.com/maps/search/?api=1&query=${latlng.lat},${latlng.lng}`;
    return `<div class="popup-title">${esc(name)}</div>${table?`<table class="popup-table">${table}</table>`:''}${popupLink(website,'公式サイト等')}${popupLink(google,'地図で確認')}<p class="status-text">© OpenStreetMap contributors</p>`;
  }
  const OSM_COLORS = {osm_bus_stop:'#b47a43',osm_station:'#4f7898',osm_cafe:'#98754c',osm_fast_food:'#c86d3e',osm_convenience:'#6e9658',osm_pharmacy:'#8d72a5',osm_supermarket:'#5f927c',osm_toilets:'#478b98',osm_yado:'#8c5c70',osm_park:'#6f8e52',osm_restaurant:'#ad684b'};
  function renderOsmControls(){
    const target=$('osm-layers');
    const groups=[
      ['交通',['osm_station','osm_bus_stop']],
      ['食べる・休む',['osm_cafe','osm_fast_food','osm_restaurant']],
      ['買う',['osm_convenience','osm_supermarket','osm_pharmacy']],
      ['もよおす・泊まる',['osm_toilets','osm_yado']],
      ['その他',['osm_park']]
    ];
    groups.forEach(([group,keys])=>{
      const wrap=document.createElement('details');wrap.className='osm-group';wrap.open=true;
      const sum=document.createElement('summary');sum.className='field-label'; const title=document.createElement('span');title.textContent=group;const names=document.createElement('small');names.textContent=keys.map(k=>OSM_LAYERS.find(x=>x.key===k).label).join('・');sum.append(title,names);wrap.appendChild(sum);
      const list=document.createElement('div');list.className='osm-layer-list';
      keys.forEach(key=>{
        const def=OSM_LAYERS.find(x=>x.key===key);if(!def)return;
        const item=document.createElement('div');item.className='osm-layer-item';
        const label=document.createElement('label');label.className='check-row';
        const cb=document.createElement('input');cb.type='checkbox';cb.dataset.layer=key;
        const span=document.createElement('span');span.textContent=`${def.emoji} ${def.label}（${def.count.toLocaleString('ja-JP')}件）`;
        label.append(cb,span);item.appendChild(label);
        const help=document.createElement('div');help.className='osm-layer-help';help.textContent=def.description;item.appendChild(help);
        cb.addEventListener('change',()=>toggleOsmLayer(def,cb.checked));list.appendChild(item);
      });
      wrap.appendChild(list);target.appendChild(wrap);
    });
  }

const map=new maplibregl.Map({container:'map',style:raster('std'),center:[137.5,35.2],zoom:6,maxPitch:80});map.addControl(new maplibregl.NavigationControl());map.addControl(new maplibregl.ScaleControl());
let styleReady=false; const layers=new Map(), enabled=new Set(), cache=new Map(); let routeData,dated,selected=null,bufferToken=0,popup; const memoProps=new Map();
function toast(msg){let el=$('map-toast');if(!el){el=document.createElement('div');el.id='map-toast';el.className='map-toast';$('map').append(el);}el.textContent=msg;el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),6000);}
function get(file){if(!cache.has(file))cache.set(file,loadJSON(file).catch(e=>{cache.delete(file);throw e;}));return cache.get(file);}
function put(id,data,type,paint){layers.set(id,{data,type,paint});enabled.add(id);sync();}
// Recreate the memo pin after each basemap style change.
function ensureMemoIcon(){
  if(map.hasImage('kaido-memo-pin'))return;
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=72;
  const ctx=canvas.getContext('2d');ctx.scale(2,2);
  ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowBlur=2;ctx.shadowOffsetY=1;
  ctx.beginPath();ctx.moveTo(16,33);ctx.bezierCurveTo(12,27,4,23,4,14);ctx.arc(16,14,12,Math.PI,0);ctx.bezierCurveTo(28,23,20,27,16,33);ctx.closePath();
  ctx.fillStyle='#8b4c35';ctx.fill();ctx.shadowColor='transparent';ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='#fff';ctx.font='13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('記',16,14);
  map.addImage('kaido-memo-pin',ctx.getImageData(0,0,64,72),{pixelRatio:2});
}
// Procedural traveler icon: no external image files or fonts required.
const travelerFrames=['joy','rest','step0','step1','step2','step3','step4','step5','step6','step7'];
function ensureTravelerIcons(){
  for(const facing of ['left','right']) for(const name of travelerFrames){
    const id='kaido-traveler-'+facing+'-'+name;if(map.hasImage(id))continue;
    const canvas=document.createElement('canvas');canvas.width=112;canvas.height=128;
    const c=canvas.getContext('2d');c.scale(2,2);if(facing==='left'){c.translate(56,0);c.scale(-1,1);}c.lineJoin='round';c.lineCap='round';
    const joy=name==='joy', rest=name==='rest'||joy, phase=rest?0:Number(name.slice(4))*Math.PI/4;
    const swing=rest?0:Math.sin(phase)*8, bob=rest?0:Math.abs(Math.sin(phase))*1.5;
    function shape(points,fill,stroke='#493a2b',width=1.2){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
    function line(points,color,width){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;c.stroke();}
    c.fillStyle='rgba(54,39,25,.22)';c.beginPath();c.ellipse(28,60,15,2.5,0,0,Math.PI*2);c.fill();
    c.save();c.translate(0,-bob);
    // Legs, white tabi and straw sandals.
    for(const [i,dx] of [[0,-swing],[1,swing]]){const x=26+i*5, foot=x+dx, lift=rest?0:Math.max(0,(i?1:-1)*Math.cos(phase))*3;
      line([[x,39],[x+dx*.45,49],[foot,57-lift]],i?'#344e65':'#24394b',6);
      line([[x+dx*.45,49],[foot,57-lift]],'#e9e3cf',3.5);
      shape([[foot-2,55-lift],[foot+5,55-lift],[foot+7,58-lift],[foot-3,59-lift]],'#f6efdf');
      line([[foot-3,59-lift],[foot+7,58-lift]],'#a48046',2);
    }
    // Indigo kimono and cloth bundle.
    shape([[23,22],[34,23],[38,43],[18,43],[20,30]],'#42647b');
    shape([[19,24],[10,26],[8,37],[17,41],[22,34]],'#ad8655');
    line([[12,27],[18,37],[13,39]],'#755438',1.2);
    line([[21,35],[36,35]],'#b9a37b',3);
    line([[23,24],[30,31],[33,24]],'#e9e3cf',1.5);
    const arm=rest?0:-swing*.55;
    if(joy){line([[23,27],[12,22],[8,10]],'#42647b',5);line([[32,27],[43,22],[48,10]],'#42647b',5);c.fillStyle='#e8bb8b';for(const x of [8,48]){c.beginPath();c.arc(x,10,3,0,Math.PI*2);c.fill();}}else{line([[32,27],[35+arm*.4,34],[39+arm,39]],'#293f52',6);
    line([[35+arm*.4,34],[39+arm,39]],'#52738a',3.5);
    c.fillStyle='#e8bb8b';c.beginPath();c.arc(39+arm,39,2.6,0,Math.PI*2);c.fill();}
    // Face in profile, then broad woven kasa.
    shape([[25,12],[35,13],[37,18],[40,20],[36,22],[34,26],[26,24],[23,19]],'#e8bb8b');
    c.fillStyle='#493a2b';c.beginPath();c.arc(35,18,0.9,0,Math.PI*2);c.fill();if(joy){c.beginPath();c.arc(34,21,2,0,Math.PI);c.strokeStyle='#493a2b';c.lineWidth=.8;c.stroke();}
    shape([[9,16],[24,4],[29,3],[45,15],[39,18],[16,19]],'#c6a36b');
    line([[24,5],[16,16]],'#957345',.9);line([[28,5],[29,17]],'#957345',.9);line([[30,6],[40,16]],'#957345',.9);
    line([[10,17],[25,19],[43,16]],'#765738',1.4);line([[22,19],[26,25]],'#765738',.9);
    c.restore();map.addImage(id,c.getImageData(0,0,112,128),{pixelRatio:2});
  }
}
let travelerFacing='left', facingCandidate=null, facingSince=0;
function travelerImage(){return 'kaido-traveler-'+travelerFacing+'-'+(arrived?'joy':playing?'step'+Math.floor(performance.now()/110)%8:'rest');}
function addTravelerLayer(){ensureTravelerIcons();map.addLayer({id:'anim-point',type:'symbol',source:'anim-point',layout:{'icon-image':travelerImage(),'icon-anchor':'bottom','icon-allow-overlap':true,'icon-ignore-placement':true,'icon-pitch-alignment':'viewport','icon-rotation-alignment':'viewport'}});}
function updateTravelerPose(){if(styleReady&&map.getLayer('anim-point')){const id=travelerImage();if(map.getLayoutProperty('anim-point','icon-image')!==id)map.setLayoutProperty('anim-point','icon-image',id);}}

function sync(){if(!styleReady)return;for(const [id,v] of layers){if(!map.getSource(id))map.addSource(id,{type:'geojson',data:v.data});else map.getSource(id).setData(v.data);if(!map.getLayer(id)){if(id==='anim-point'){addTravelerLayer();}else if(id==='memo'){ensureMemoIcon();map.addLayer({id,type:'symbol',source:id,layout:{'icon-image':'kaido-memo-pin','icon-anchor':'bottom','icon-allow-overlap':true,'icon-ignore-placement':true,'icon-pitch-alignment':'viewport','icon-rotation-alignment':'viewport'}});}else map.addLayer({id,type:v.type,source:id,paint:v.paint});}map.setLayoutProperty(id,'visibility',enabled.has(id)?'visible':'none');}for(const id of ['buffer','route','walk',...OSM_LAYERS.map(x=>x.key),'memo','anim-line','anim-point'])if(map.getLayer(id))map.moveLayer(id);}
function toggle(id,on){on?enabled.add(id):enabled.delete(id);sync();}
const bases=[['地理院地図（標準地図）','std'],['地理院地図（淡色地図）','pale'],['OpenStreetMap','osm'],['数値地図25000（土地条件）','lcm25k_2012'],['全国最新写真（シームレス）','seamlessphoto'],['1961～1969年の写真','ort_old10'],['色別標高図','relief'],['れきちず','history'],['OpenFreeMap Liberty','ofm-liberty'],['OpenFreeMap Positron','ofm-positron'],['OpenFreeMap Bright','ofm-bright']];for(const [label,key] of bases)$('basemap').add(new Option(label,key));$('basemap').onchange=()=>{popup?.remove();styleReady=false;const key=$('basemap').value;map.setStyle(key==='history'?'https://rekichizu.jp/api/data/styles/street/style.json':key.startsWith('ofm-')?'https://tiles.openfreemap.org/styles/'+key.slice(4):raster(key),{diff:false});};map.on('style.load',()=>{styleReady=true;applyTerrain();applyBuildings();sync();const el=$('history-credit');if(el)el.hidden=$('basemap').value!=='history';});const credit=document.createElement('div');credit.id='history-credit';credit.hidden=true;credit.innerHTML='<a href="https://rekichizu.jp/">れきちず</a> / <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/">CC BY-NC-ND 4.0</a>';$('map').after(credit);
const line={'line-color':'#8b4934','line-width':6,'line-opacity':.92};const circle=color=>({'circle-radius':5,'circle-color':color,'circle-stroke-color':'#fff','circle-stroke-width':1});
async function updateBuffer(){const token=++bufferToken,range=$('buffer-range').value,cat=$('indicator-select').value;if(!$('show-buffer').checked){toggle('buffer',false);return;}try{const d=await get('tokaido_buf'+range+'.geojson');if(token!==bufferToken)return;const model=createScoreModel(d,cat);const data={...d,features:d.features.map(f=>{const r=model.score(f.properties||{});return {...f,properties:{...f.properties,_color:scoreColor(r.score),_popup:`<div class="popup-title">区間 ${esc(f.properties.IID??f.properties.order??'')}｜${CATEGORY[cat].label}</div><div>${range}：${r.score.toFixed(1)} / 100</div><table class="popup-table">${r.parts.map(x=>`<tr><td>${esc(x.label)}</td><td>${x.count}件</td><td>${x.score.toFixed(0)}点</td></tr>`).join('')}</table>`}};})};put('buffer',data,'fill',{'fill-color':['get','_color'],'fill-opacity':.68,'fill-outline-color':'#716a58'});$('indicator-description').textContent=CATEGORY[cat].description+' 95パーセンタイル基準の対数スコアを重み付き平均。';}catch(e){toast(e.message);}}
async function toggleOsmLayer(def,on){if(!on){toggle(def.key,false);return;}try{const d=await get(def.key+'.geojson');if(!document.querySelector(`[data-layer="${def.key}"]`).checked)return;put(def.key,d,'circle',circle(OSM_COLORS[def.key]));}catch(e){toast(e.message);}}
map.on('click',e=>{const ids=['memo',...OSM_LAYERS.map(x=>x.key),'route','buffer'].filter(id=>enabled.has(id)&&map.getLayer(id));if(!ids.length)return;const fs=map.queryRenderedFeatures(e.point,{layers:ids});const f=ids.map(id=>fs.find(x=>x.layer.id===id)).find(Boolean);if(!f)return;popup?.remove();popup=new maplibregl.Popup({maxWidth:'340px'}).setLngLat(e.lngLat);const p=f.properties||{};if(f.layer.id==='memo')popup.setDOMContent(memoWithPhotos(memoProps.get(String(p._memoKey))||p));else popup.setHTML(f.layer.id==='route'?routePopup(p):f.layer.id==='buffer'?p._popup:osmPopup(p,{lat:e.lngLat.lat,lng:e.lngLat.lng}));popup.addTo(map);});
$('show-route').onchange=e=>toggle('route',e.target.checked);$('show-memo').onchange=e=>toggle('memo',e.target.checked);for(const id of ['buffer-range','indicator-select','show-buffer'])$(id).onchange=updateBuffer;
let walkToken=0;document.querySelectorAll('.walk-date').forEach(b=>b.onclick=async()=>{const t=++walkToken;try{dated=await get('tokaido_route_hizuke.geojson');if(t!==walkToken)return;const d={type:'FeatureCollection',features:dated.features.filter(f=>String(f.properties['日付']).trim()===b.dataset.date)};if(!d.features.length)throw Error('該当区間なし');put('walk',d,'line',{'line-color':'#e56b25','line-width':9});document.querySelectorAll('.walk-date').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('walk-selection').hidden=false;$('walk-selected-date').textContent=b.textContent+' の歩行区間';$('map').scrollIntoView({behavior:'smooth',block:'center'});map.fitBounds(bounds(d),{padding:32,maxZoom:15});}catch(e){toast(e.message);}});$('walk-reset').onclick=()=>{walkToken++;toggle('walk',false);$('walk-selection').hidden=true;document.querySelectorAll('.walk-date').forEach(b=>b.setAttribute('aria-pressed','false'));if(dated||routeData)map.fitBounds(bounds(dated||routeData),{padding:30});};
renderOsmControls();$('osm-expand').onclick=()=>document.querySelectorAll('.osm-group').forEach(x=>x.open=true);$('osm-collapse').onclick=()=>document.querySelectorAll('.osm-group').forEach(x=>x.open=false);
map.once('load',()=>{styleReady=true;get('tokaido_route.geojson').then(d=>{routeData=d;put('route',d,'line',line);toggle('route',$('show-route').checked);if(!walkToken)map.fitBounds(bounds(d),{padding:30});}).catch(e=>toast(e.message));Promise.all([get('omoide_memo.geojson'),get('photo_index.json').catch(e=>{toast(e.message);return {};})]).then(([d,index])=>{photoIndex=index;memoPoints=d.features.flatMap((f,i)=>f.geometry?.type==='Point'?[{id:i,point:f.geometry.coordinates}]:[]);d.features.forEach((f,i)=>{memoProps.set(String(i),f.properties);f.properties={...f.properties,_memoKey:String(i)};});put('memo',d,'circle',{'circle-radius':8,'circle-color':'#8b4934','circle-stroke-color':'#fff','circle-stroke-width':2});toggle('memo',$('show-memo').checked);}).catch(e=>toast(e.message));updateBuffer();});
function applyTerrain(){if(!styleReady)return;if(!$('terrain-on').checked){map.setTerrain(null);return;}if(!map.getSource('terrain-dem'))map.addSource('terrain-dem',{type:'raster-dem',tiles:['https://gsj-seamless.jp/seamless/elev/php/terrainRGB.php?url=https://tiles.gsj.jp/tiles/elev/mixed/{z}/{y}/{x}.png'],tileSize:256,maxzoom:17,encoding:'mapbox',attribution:'産総研 シームレス標高タイル'});map.setTerrain({source:'terrain-dem',exaggeration:Number($('terrain-ex').value)});}
$('terrain-on').onchange=()=>{applyTerrain();map.easeTo({pitch:$('terrain-on').checked?Number($('terrain-pitch').value):0});};$('terrain-ex').oninput=()=>{$('terrain-value').value=$('terrain-ex').value;applyTerrain();};$('terrain-pitch').oninput=()=>{$('pitch-value').value=$('terrain-pitch').value+'°';map.setPitch(Number($('terrain-pitch').value));};
function applyBuildings(){if(!styleReady)return;const isOF=$('basemap').value.startsWith('ofm-');$('buildings-on').disabled=!isOF;if(!isOF)return;const style=map.getStyle();const existing=style.layers.filter(l=>l.type==='fill-extrusion'&&l['source-layer']==='building');if(existing.length){existing.forEach(l=>map.setLayoutProperty(l.id,'visibility',$('buildings-on').checked?'visible':'none'));return;}const b=style.layers.find(l=>l['source-layer']==='building'&&l.source);if(!b){$('buildings-on').disabled=true;return;}if(!map.getLayer('custom-buildings'))map.addLayer({id:'custom-buildings',type:'fill-extrusion',source:b.source,'source-layer':'building',minzoom:14,layout:{visibility:$('buildings-on').checked?'visible':'none'},paint:{'fill-extrusion-color':'#b9aa96','fill-extrusion-height':['max',0,['to-number',['get','render_height'],['get','height'],0]],'fill-extrusion-base':['max',0,['to-number',['get','render_min_height'],0]],'fill-extrusion-opacity':0.8}},style.layers.find(l=>l.type==='symbol')?.id);else map.setLayoutProperty('custom-buildings','visibility',$('buildings-on').checked?'visible':'none');}
$('buildings-on').onchange=applyBuildings;
const dateButtons=[...document.querySelectorAll('.walk-date')];dateButtons.forEach(b=>{$('anim-date').add(new Option(b.textContent,b.dataset.date));b.addEventListener('click',()=>{$('anim-date').value=b.dataset.date;resetAnimation();});});$('walk-reset').addEventListener('click',()=>{$('anim-date').value='';resetAnimation();});
let anim=null,frame=0,playing=false,animToken=0,last=0;

// Traveler reactions, independent of the map style and route drawing.
let arrived=false, reactionPoint=null, reactionMarker=null, reactionTimer=0, joyFrame=0, joyStart=0, seenMemos=new Set(), nextDistance=0, memoPoints=[], speechPriority=0;
const phrases={start:['さて、出発じゃ！','いざ、参ろう。'],memo:['おお、懐かしい場所じゃ。','ここにも思い出があるのう。'],end:['やったぞ！ ついに到着じゃ！','無事に着いたぞ！ 長い道のりじゃった。']};
const choose=a=>a[Math.floor(Math.random()*a.length)];
function marker(){if(!reactionMarker){const el=document.createElement('div');el.className='traveler-reaction';el.innerHTML='<div class="traveler-speech" hidden></div><div class="traveler-confetti" hidden></div>';reactionMarker=new maplibregl.Marker({element:el,anchor:'bottom',offset:[0,-64]}).setLngLat(reactionPoint).addTo(map);}return reactionMarker.getElement();}
function speak(text,priority=1,ms=3000){if(!$('anim-comments').checked||!reactionPoint||priority<speechPriority)return;const el=marker().querySelector('.traveler-speech');el.textContent=text;el.hidden=false;speechPriority=priority;clearTimeout(reactionTimer);reactionTimer=setTimeout(()=>{el.hidden=true;speechPriority=0;},ms);}
function clearReactions(){clearTimeout(reactionTimer);cancelAnimationFrame(joyFrame);reactionMarker?.remove();reactionMarker=null;reactionPoint=null;speechPriority=0;arrived=false;seenMemos.clear();nextDistance=$('anim-date').value?5000:50000;facingCandidate=null;if(styleReady&&map.getLayer('anim-point'))map.setLayoutProperty('anim-point','icon-offset',[0,0]);}
$('anim-comments').onchange=()=>{if(!$('anim-comments').checked&&reactionMarker){reactionMarker.getElement().querySelector('.traveler-speech').hidden=true;speechPriority=0;}};
function segmentNear(p,a,b){const k=Math.cos(p[1]*Math.PI/180), ax=(a[0]-p[0])*k,ay=a[1]-p[1],bx=(b[0]-p[0])*k,by=b[1]-p[1],dx=bx-ax,dy=by-ay;const t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));return Math.hypot(ax+t*dx,ay+t*dy)*111195<=100;}
function reactBetween(from,to){let memoHit=false;for(const e of anim.edges){if(e.start+e.len<from)continue;if(e.start>to)break;const at=x=>{const t=Math.max(0,Math.min(1,(x-e.start)/e.len));return [e.a[0]+(e.b[0]-e.a[0])*t,e.a[1]+(e.b[1]-e.a[1])*t];};const a=at(from),b=at(to);for(const m of memoPoints){if(!seenMemos.has(m.id)&&segmentNear(m.point,a,b)){seenMemos.add(m.id);memoHit=true;}}}if(memoHit)speak(choose(phrases.memo),1);if(to>=nextDistance){const km=nextDistance/1000;speak(choose([`もう${km}kmか！ まだまだ行けるぞ。`,`${km}kmも歩いたのう！`]),2);const step=$('anim-date').value?5000:50000;while(nextDistance<=to)nextDistance+=step;}}
function celebrateArrival(){arrived=true;updateTravelerPose();speak(choose(phrases.end),4,6000);const conf=marker().querySelector('.traveler-confetti');conf.hidden=false;conf.replaceChildren();for(let i=0;i<18;i++){const x=document.createElement('i');x.style.setProperty('--dx',`${(i%9-4)*17}px`);x.style.setProperty('--dy',`${35+(i%5)*12}px`);x.style.background=['#b85d45','#b68b40','#78916a','#648ba3'][i%4];x.style.animationDelay=`${i%4*.12}s`;conf.append(x);}joyStart=performance.now();function jump(t){const elapsed=t-joyStart;const y=elapsed<3000?-Math.abs(Math.sin(elapsed*Math.PI/1000))*24:0;if(styleReady&&map.getLayer('anim-point'))map.setLayoutProperty('anim-point','icon-offset',[0,y]);if(elapsed<3000)joyFrame=requestAnimationFrame(jump);else conf.hidden=true;}joyFrame=requestAnimationFrame(jump);}

const fc=features=>({type:'FeatureCollection',features});const feature=(type,coordinates)=>({type:'Feature',properties:{},geometry:{type,coordinates}});
function dist(a,b){return new maplibregl.LngLat(a[0],a[1]).distanceTo(new maplibregl.LngLat(b[0],b[1]));}
function prepare(d){const parts=[];let prev=[139.7744,35.6837];const dates=dateButtons.map(b=>b.dataset.date);const fs=[...d.features].sort((a,b)=>dates.indexOf(String(a.properties['日付']).trim())-dates.indexOf(String(b.properties['日付']).trim()));for(const f of fs){const g=f.geometry;if(!g)continue;const pending=(g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]).filter(x=>x.length>1).map(x=>x.map(c=>c.slice(0,2)));while(pending.length){let best=Infinity,idx=0,rev=false;pending.forEach((c,i)=>{for(const r of [false,true]){const v=dist(prev,r?c[c.length-1]:c[0]);if(v<best){best=v;idx=i;rev=r;}}});const c=pending.splice(idx,1)[0];if(rev)c.reverse();parts.push(c);prev=c[c.length-1];}}let total=0;const edges=[];parts.forEach((c,i)=>{for(let j=1;j<c.length;j++){const len=dist(c[j-1],c[j]);if(len>0){edges.push({a:c[j-1],b:c[j],start:total,len,i});total+=len;}}});if(!total)throw Error('再生可能なルートがありません');return {edges,total,pos:0};}
// Sample a short distance along the current continuous route part.
function travelerDirectionPoints(a){
  const edges=a.edges, pos=a.pos;
  let lo=0,hi=edges.length-1;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(edges[mid].start<=pos)lo=mid;else hi=mid-1;}
  const edge=edges[lo], part=edge.i;
  let first=lo,last=lo;
  while(first>0&&edges[first-1].i===part&&edges[first].start>pos-500)first--;
  while(last+1<edges.length&&edges[last+1].i===part&&edges[last].start+edges[last].len<pos+500)last++;
  function sample(target){
    target=Math.max(edges[first].start,Math.min(edges[last].start+edges[last].len,target));
    let j=first;while(j<last&&edges[j].start+edges[j].len<target)j++;
    const e=edges[j],t=Math.max(0,Math.min(1,(target-e.start)/e.len));
    return [e.a[0]+(e.b[0]-e.a[0])*t,e.a[1]+(e.b[1]-e.a[1])*t];
  }
  return [sample(pos-500),sample(pos+500)];
}
function updateTravelerDirection(){
  if(!anim||!styleReady)return;
  const [a,b]=travelerDirectionPoints(anim),p=map.project(a),q=map.project(b);
  const dx=q.x-p.x,dy=q.y-p.y,length=Math.hypot(dx,dy);
  // Keep the previous facing near vertical; use a relative threshold at all zooms.
  const next=Number.isFinite(length)&&length>1e-7&&Math.abs(dx)/length>0.65?(dx<0?'left':'right'):null;
  if(!next||next===travelerFacing){facingCandidate=null;}else if(next!==facingCandidate){facingCandidate=next;facingSince=performance.now();}else if(performance.now()-facingSince>=500){travelerFacing=next;facingCandidate=null;}
  updateTravelerPose();
}
map.on('move',updateTravelerDirection);
function renderAnimation(){if(!anim)return;const lines=[];let point=anim.edges[0].a;for(const e of anim.edges){if(e.start>anim.pos)break;const t=Math.min(1,(anim.pos-e.start)/e.len);point=[e.a[0]+(e.b[0]-e.a[0])*t,e.a[1]+(e.b[1]-e.a[1])*t];if(!lines[e.i])lines[e.i]=[e.a];lines[e.i].push(point);if(t<1)break;}const lineData=fc(lines.filter(c=>c&&c.length>1).map(c=>feature('LineString',c)));reactionPoint=point;if(reactionMarker)reactionMarker.setLngLat(point);const pointData=fc([feature('Point',point)]);for(const [id,data,type,paint] of [['anim-line',lineData,'line',{'line-color':'#ef8125','line-width':8}],['anim-point',pointData,'symbol',{}]]){layers.set(id,{data,type,paint});enabled.add(id);if(styleReady){if(map.getSource(id))map.getSource(id).setData(data);else{map.addSource(id,{type:'geojson',data});if(id==='anim-point')addTravelerLayer();else map.addLayer({id,type,source:id,paint});}map.setLayoutProperty(id,'visibility','visible');}}if($('anim-follow').checked&&styleReady)map.jumpTo({center:point});updateTravelerDirection();updateTravelerPose();$('anim-progress').value=Math.round(anim.pos/anim.total*100)+'%';}
function tick(t){if(!playing)return;const previous=anim.pos;if(last)anim.pos=Math.min(anim.total,anim.pos+Math.min(t-last,100)*anim.total/90000*Number($('anim-speed').value));last=t;renderAnimation();reactBetween(previous,anim.pos);if(anim.pos>=anim.total){playing=false;celebrateArrival();return;}frame=requestAnimationFrame(tick);}
function pauseAnimation(){playing=false;cancelAnimationFrame(frame);last=0;updateTravelerPose();}
function resetAnimation(){animToken++;pauseAnimation();anim=null;clearReactions();travelerFacing='left';for(const id of ['anim-line','anim-point']){enabled.delete(id);if(styleReady&&map.getLayer(id))map.setLayoutProperty(id,'visibility','none');}$('anim-progress').value='0%';}
$('anim-date').onchange=resetAnimation;$('anim-pause').onclick=()=>{animToken++;pauseAnimation();};$('anim-reset').onclick=resetAnimation;$('anim-play').onclick=async()=>{if(playing)return;const token=++animToken;try{if(!anim){const d=await get('tokaido_route_hizuke.geojson');if(token!==animToken)return;const date=$('anim-date').value;anim=prepare({...d,features:d.features.filter(f=>!date||String(f.properties['日付']).trim()===date)});}if(anim.pos>=anim.total){anim.pos=0;travelerFacing='left';}if(anim.pos===0){clearReactions();reactionPoint=anim.edges[0].a;speak(choose(phrases.start),3);}playing=true;last=0;frame=requestAnimationFrame(tick);}catch(e){toast(e.message);}};

map.on('error',e=>console.warn(e.error));
})();