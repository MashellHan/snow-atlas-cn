'use strict';

const byId = id => document.getElementById(id);
const text = (id,value) => { byId(id).textContent=value; };
const pressed = (id,value) => byId(id).setAttribute('aria-pressed',String(value));
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const frame = byId('viewport'), ink = byId('ink'), pen = ink.getContext('2d');
const regionPicker=byId('region'), resortPicker=byId('resorts');
const groups=[...byId('directory').content.querySelector('select').children];
const places=new Map(groups.flatMap(area=>[...area.children].map(option=>[option.value,area])));
const lastPlace=new Map([['崇礼','wanlong']]);
regionPicker.onchange=()=>{
  const area=groups[regionPicker.selectedIndex];
  location.hash=lastPlace.get(area.label)||area.firstElementChild.value;
};
function revealTab(tab){
  const box=tab.getBoundingClientRect(),rail=resortPicker.getBoundingClientRect();
  if(box.left<rail.left||box.right>rail.right)resortPicker.scrollLeft+=box.left-rail.left+(box.width-rail.width)/2;
}
function showTabs(area,slug){
  const active=resortPicker.contains(document.activeElement);
  if(resortPicker.dataset.area!==area.label){
    resortPicker.dataset.area=area.label;
    resortPicker.setAttribute('aria-label',area.label+'雪场');
    resortPicker.innerHTML=[...area.children].map(option=>`<button role="tab" id="tab-${option.value}" value="${option.value}" aria-controls="resortPanel">${esc(option.textContent)}</button>`).join('');
  }
  for(const tab of resortPicker.children){
    const current=tab.value===slug;
    tab.setAttribute('aria-selected',String(current));tab.tabIndex=current?0:-1;
  }
  const tab=byId('tab-'+slug);byId('resortPanel').setAttribute('aria-labelledby',tab.id);
  if(active)tab.focus({preventScroll:true});
  revealTab(tab);return tab.textContent;
}
resortPicker.onclick=event=>{
  const tab=event.target.closest('[role=tab]');
  if(tab){revealTab(tab);location.hash=tab.value;}
};
resortPicker.onkeydown=event=>{
  const tabs=[...resortPicker.children],index=tabs.indexOf(event.target);
  const next={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:tabs.length-1}[event.key];
  if(next==null||event.altKey||event.metaKey||event.ctrlKey)return;
  event.preventDefault();const tab=tabs[(next+tabs.length)%tabs.length];
  tab.focus({preventScroll:true});tab.click();
};
new ResizeObserver(()=>{const tab=resortPicker.querySelector('[aria-selected=true]');if(tab)revealTab(tab);}).observe(resortPicker);
const keys = [...document.querySelectorAll('[data-key]')];
const degrees = Math.PI/180;
const levels = {novice:'入门',easy:'初级',intermediate:'中级',advanced:'高级',expert:'专家',unknown:'未分级',lift:'索道'};
const css = getComputedStyle(document.documentElement);
const shade = key => css.getPropertyValue('--'+(key==='novice'?'easy':key)).trim();
const colors = Object.fromEntries(Object.keys(levels).map(key=>[key,shade(key)]));
const clamp = (num,low,high) => Math.max(low,Math.min(high,num));
const group = item => item.level==='novice'?'easy':item.level;
const isLift = item => item.level==='lift';
const fmt = meters => meters.toLocaleString('en-US')+' m';
const shortName = item => item.name.replace('未命名雪道','未命名').split('（')[0].split('/')[0];
const camera = {flat:false,spatial:false,rotate:false,yaw:0,tilt:47,zoom:1,tx:0,ty:0};
const viewpoints=new Map();
let landscape,perspective;
const cache = new Map(), touches = new Map();
const liftKey='snow-atlas:showLifts';
let liftPreference=false;
try{liftPreference=localStorage.getItem(liftKey)==='true';}catch{}
let scene, ground, selected, visible=[], filter='all', showLifts=liftPreference, labels=true;
let width=0, height=0, ticket=0, scheduled=0, finishTimer, moveQuality=false, dirty=true, gesture, labelsOnMap=[];

function project(point) {
  if(camera.spatial)return perspective.project(point);
  const east=point[0]-scene.mid[0], south=point[1]-scene.mid[1];
  return [camera.tx+camera.zoom*(east*camera.cosine-south*camera.sine),camera.ty+camera.zoom*((east*camera.sine+south*camera.cosine)*camera.tiltCos-(point[2]-scene.mid[2])*camera.tiltSin*1.25)];
}

function orientation() {
  camera.sine=Math.sin(camera.yaw*degrees);
  camera.cosine=Math.cos(camera.yaw*degrees);
  camera.tiltSin=Math.sin(camera.tilt*degrees);
  camera.tiltCos=Math.cos(camera.tilt*degrees);
  byId('north').querySelector('svg').style.transform=`rotate(${camera.yaw}deg)`;
}

function fit(route=null) {
  if (!scene || !width || !height) return;
  orientation();
  if(camera.spatial&&route){
    const samples=[.1,.3,.5,.7,.9].map(part=>route.points[Math.round(part*(route.points.length-1))]);
    while(camera.tilt>32&&samples.filter(point=>perspective.sees(point)).length<4){
      camera.tilt-=9;orientation();
    }
  }
  camera.zoom=1;camera.tx=0;camera.ty=0;
  const extent = items => {
    const points=items.flatMap(item=>item.points.map(project));
    const across=points.map(point=>point[0]), down=points.map(point=>point[1]);
    const left=Math.min(...across),top=Math.min(...down),right=Math.max(...across),bottom=Math.max(...down);
    const acrossSpace=width-(camera.spatial?(width<500?78:108):(width<500?97:160));
    const downSpace=camera.spatial?height*.76:height-105;
    return {zoom:Math.min(acrossSpace/Math.max(1,right-left),downSpace/Math.max(1,bottom-top)),cx:(left+right)/2,cy:(top+bottom)/2};
  };
  const all=extent(scene.routes), focus=route?extent([route]):all;
  camera.base=all.zoom;
  camera.zoom=route?clamp(focus.zoom*.83,all.zoom,all.zoom*4):all.zoom;
  camera.tx=width/2-21-focus.cx*camera.zoom;
  camera.ty=(camera.spatial?height*.535:height/2-5)-focus.cy*camera.zoom;
  requestDraw();
}

function resize(refit=true) {
  if (width===frame.clientWidth && height===frame.clientHeight && ratioLast===window.devicePixelRatio) return;
  width=frame.clientWidth;height=frame.clientHeight;
  ratioLast=window.devicePixelRatio;
  const ratio=Math.min(window.devicePixelRatio||1,3,Math.sqrt(7800000/Math.max(1,width*height)));
  ink.width=Math.round(width*ratio);ink.height=Math.round(height*ratio);
  pen.setTransform(ratio,0,0,ratio,0,0);
  if (refit) fit(selected);
}

function requestDraw(terrain=true,moving=false) {
  dirty ||= terrain;
  if (moving) {
    moveQuality=true;
    clearTimeout(finishTimer);
    finishTimer=setTimeout(()=>{moveQuality=false;requestDraw();},120);
  }
  if (!scheduled) scheduled=requestAnimationFrame(draw);
}

function stroke(route, color, size, dashes=[]) {
  pen.beginPath();pen.setLineDash(dashes);pen.strokeStyle=color;pen.lineWidth=size;
  route.screen.forEach(([xx,yy],index)=>index?pen.lineTo(xx,yy):pen.moveTo(xx,yy));
  pen.stroke();pen.setLineDash([]);
}

function draw() {
  scheduled=0;
  if (!scene || !width || !height) return;
  orientation();
  let pixelsPerMetre=camera.zoom;
  if(camera.spatial){
    pixelsPerMetre=perspective.constrain(width,height);
    try{landscape.render(perspective,width,height,scene.routes,visible,selected,detailsOn);}
    catch{fallbackMap();return;}
  }else{
    if (dirty) ground.render(camera,width,height,moveQuality,detailsOn,showLifts);
    ground.position(camera);
  }
  dirty=false;
  pen.clearRect(0,0,width,height);pen.lineJoin='round';pen.lineCap='round';
  const ordered=visible.filter(item=>item!==selected).sort((first,second)=>Number(isLift(first))-Number(isLift(second)));
  if (selected) ordered.push(selected);
  const snow=shade('snow'), dark=shade('ink');
  if(camera.spatial&&detailsOn&&showLifts){
    pen.strokeStyle=colors.lift;pen.lineWidth=1.3;pen.beginPath();
    for(const point of ground.towers||[]){
      const [xx,yy]=project(point),top=yy-clamp(camera.zoom*15,4,20)*camera.tiltSin;
      if(xx<0||xx>width||yy<0||top>height||!perspective.sees(point))continue;
      pen.moveTo(xx,yy);pen.lineTo(xx,top);pen.moveTo(xx-3,top);pen.lineTo(xx+3,top);
    }
    pen.stroke();
  }
  for (const item of ordered) {
    item.screen=item.points.map(project);
    const active=item===selected, lift=isLift(item), tone=colors[item.level];
    const size=active?6.2:lift?1.9:clamp((width<550?2.8:3.9)*Math.sqrt(camera.zoom/camera.base),2.4,5.4);
    pen.globalAlpha=selected && !active ? .38 : 1;
    if(!camera.spatial){
      if (active) stroke(item,dark,size+6);
      stroke(item,snow,size+(active?3.6:2.4));
      stroke(item,tone,size,lift?[6,5]:item.level==='unknown'?[2,4]:[]);
    }
    if (lift) {
      for (const stop of item.stations) {
        if(camera.spatial&&!perspective.sees(stop.point))continue;
        const [xx,yy]=project(stop.point), edge=active?10:7;
        pen.fillStyle=snow;pen.strokeStyle=tone;pen.lineWidth=2;
        pen.fillRect(xx-edge/2,yy-edge/2,edge,edge);pen.strokeRect(xx-edge/2,yy-edge/2,edge,edge);
      }
    } else if (active) {
      for (const index of [0,item.screen.length-1]) {
        if(camera.spatial&&!perspective.sees(item.points[index]))continue;
        const point=item.screen[index];
        pen.beginPath();pen.arc(...point,5,0,Math.PI*2);pen.fillStyle=snow;pen.fill();pen.strokeStyle=dark;pen.lineWidth=2;pen.stroke();
      }
    }
  }
  pen.globalAlpha=1;
  labelsOnMap=[];
  const occupied=[[width-70,0,width,262],[0,height-35,width,height]];
  const density=clamp(camera.zoom/camera.base,1,4);
  const limit=Math.ceil(clamp(width*height/44000,4,18)*density);
  function label(item, caption, points, primary=false) {
    const fontSize=primary?15:width<540?12:13;
    pen.font=`${primary?700:600} ${fontSize}px ${shade('body')}`;
    const span=pen.measureText(caption).width+14;
    if(span>width-12)return;
    for (const [xx,yy] of points) {
      for (const offset of [-16,16,-32,32]) {
        const left=clamp(xx-span/2,5,width-span-5), top=yy+offset-10;
        if (xx<0||xx>width||top<4||top+21>height-4) continue;
        const gap=primary||density>1.5?4:11;
        if (occupied.some(box=>box[0]<left+span+gap&&box[2]>left-gap&&box[1]<top+21+gap&&box[3]>top-gap)) continue;
        const box=[left,top,left+span,top+21];
        occupied.push(box);labelsOnMap.push({item,box});
        pen.lineWidth=1.4;pen.strokeStyle=colors[item.level];pen.beginPath();pen.moveTo(xx,yy);pen.lineTo(clamp(xx,left,left+span),top+10);pen.stroke();
        pen.fillStyle=primary?dark:snow;pen.fillRect(left,top,span,21);
        pen.fillStyle=primary?snow:colors[item.level];pen.textBaseline='middle';pen.fillText(caption,left+7,top+11);
        return;
      }
    }
  }
  const priority=[...ordered].sort((first,second)=>Number(second===selected)-Number(first===selected)||Number(isLift(first))-Number(isLift(second))||second.length-first.length);
  for (const item of priority) {
    if(labelsOnMap.length>=limit)break;
    const active=item===selected;
    if (!active && (!labels || moveQuality || (selected && !isLift(item)) || (item.name.startsWith('未命名') && camera.zoom<camera.base*1.7))) continue;
    const candidates=[.52,.32,.7,.15,.85].map(ratio=>Math.round(ratio*(item.screen.length-1)))
      .filter(index=>!camera.spatial||perspective.sees(item.points[index])).map(index=>item.screen[index]);
    label(item,shortName(item),candidates,active);
    if (active && isLift(item)) for (const stop of item.stations) {
      if(!camera.spatial||perspective.sees(stop.point))label(item,stop.title,[project(stop.point)]);
    }
  }
  const metric=[1,2,5,10,20,25,50,100,200,250,500,1000,2000,5000].filter(value=>value*pixelsPerMetre<Math.min(width*.23,125)).pop()||1;
  byId('scale').style.width=`${metric*pixelsPerMetre}px`;
  text('scale',fmt(metric));
}

function pick(xx,yy) {
  for (const {box,item} of labelsOnMap) if (xx>=box[0]&&xx<=box[2]&&yy>=box[1]&&yy<=box[3]) return item;
  if(camera.spatial)return perspective.pick(xx,yy,visible);
  let best, gap=12;
  for (const item of visible) {
    if (!item.screen) continue;
    for (let index=1;index<item.screen.length;index++) {
      const [x0,y0]=item.screen[index-1], [x1,y1]=item.screen[index];
      const dx=x1-x0,dy=y1-y0;
      const ratio=clamp(((xx-x0)*dx+(yy-y0)*dy)/(dx*dx+dy*dy||1),0,1);
      const dist=Math.hypot(xx-x0-dx*ratio,yy-y0-dy*ratio);
      if (dist<gap) {gap=dist;best=item;}
    }
  }
  return best;
}

function chart(item) {
  const points=item.points, heights=points.map(point=>point[2]);
  const low=Math.min(...heights), high=Math.max(...heights);
  let total=0;
  const track=points.map(([xx,yy],index)=>{
    if (index) total+=Math.hypot(xx-points[index-1][0],yy-points[index-1][1]);
    return total;
  });
  const coords=track.map((distance,index)=>`${(distance/total*320).toFixed(1)},${(62-55*(heights[index]-low)/(high-low||1)).toFixed(1)}`).join(' ');
  return `<div class="ends"><span>${isLift(item)?'低端':'起点'} ${fmt(heights[0])}</span><span>${isLift(item)?'高端':'终点'} ${fmt(heights.at(-1))}</span></div>
    <svg class="profile" role="img" aria-label="估算海拔剖面，最低 ${low} 米，最高 ${high} 米" viewBox="0 0 320 70" preserveAspectRatio="none"><path d="M0 7H320M0 35H320M0 62H320" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 4"/><polygon points="0,70 ${coords} 320,70" fill="currentColor" fill-opacity=".12"/><polyline points="${coords}" stroke="currentColor" stroke-linejoin="round" vector-effect="non-scaling-stroke" fill="none" stroke-width="2.5"/></svg>`;
}

function related(id,suffix='') {
  const entry=scene.routes.find(item=>item.id===id);
  return `<button class="related" data-route="${id}">${esc(entry.name+suffix)}</button>`;
}

function inspect() {
  const item=selected, lift=item&&isLift(item);
  const line=lineFor(scene.slug,item,visible);
  showLine(line);
  text('liftInspect','');
  if (!item||lift) {
    byId('inspect').innerHTML=`<div class="detailhead"><h3>雪道索引</h3><button class="related" id="toTable">比较参数</button></div><p class="caption">选一段查看海拔剖面。林区来自卫星分类，树形仅示意。</p>`;
    byId('toTable').onclick=()=>showTable('difficulty');
    if(!item)return;
  }
  const tags=item.tags, panel=byId(lift?'liftInspect':'inspect');
  let extra='', links='';
  if (lift) {
    const specs=[['occupancy','人 / 车'],['duration','分钟'],['capacity','人 / 小时']].map(([key,unit])=>tags['aerialway:'+key]?esc(tags['aerialway:'+key])+' '+unit:'').filter(Boolean);
    if (tags['aerialway:heating']==='yes') specs.push('座椅加热');
    if (tags['aerialway:bubble']==='yes') specs.push('防风罩');
    const stations=item.stations.filter(stop=>stop.title!=='低端'&&stop.title!=='高端');
    extra=`${stations.length?`<p>${stations.map(stop=>esc(stop.title)+' '+fmt(stop.point[2])).join(' / ')}</p>`:''}<p>${specs.join('，')||'运力和乘坐时间未标注'}</p>`;
    const near=scene.routes.filter(row=>row.near?.some(pair=>pair[1]===item.id));
    if (near.length) links=`<details><summary>高端邻近本站的雪道（${near.length}）</summary>${near.map(row=>related(row.id)).join('')}</details>`;
  } else {
    const info=[];
    if (tags['piste:grooming']==='mogul') info.push('蘑菇道标记');
    if (tags.lit) info.push(tags.lit==='yes'?'有照明标记，不代表开夜场':'无照明标记');
    const near=item.near.map(([distance,id,stop])=>related(id,` ${stop} ${distance} m`));
    if(!visible.includes(item))info.push('这条雪道不在当前筛选结果中');
    extra=`<div id="facts"></div>${info.length?`<p>${info.join('，')}</p>`:''}`;
    if(scene.lifts)byId('liftInspect').innerHTML=`<h3>${esc(item.name)} · 高端邻站</h3><p>${near.join(' ')||'150 米内无匹配'}</p>`;
    if (item.joins.length) links=`<details><summary>共用节点的雪道（${item.joins.length}）</summary>${item.joins.map(id=>related(id)).join('')}</details>`;
  }
  panel.innerHTML=`<div class="detailhead"><h3>${esc(item.name)}</h3><button id="close" aria-label="取消选择">×</button></div>
    <div class="meta"><i class="${item.level}"></i>${lift?'上山设施':levels[item.level]} / ${item.kind}</div>
    <div class="metrics"><div><small>平距估算</small><strong>${fmt(item.length)}</strong></div><div><small>端点高差</small><strong>${fmt(item.delta)}</strong></div><div><small>${item.guide?'估算均坡':'平均倾角'}</small><strong>${item.angle}°</strong></div></div>
    ${chart(item)}${extra}${links}${lift?'':'<div class="detailactions"><button id="compare">返回参数表</button></div>'}`;
  panel.scrollTop=0;
  if(!lift){
    updateFacts(item);
    if(line){
      const link=byId('ride').cloneNode(true);link.id='rideHere';
      byId('compare').after(link);
    }
    byId('compare').onclick=()=>{
      const row=byId('values').querySelector('[aria-current] button');
      if(!row)return showTable('difficulty');
      row.focus({preventScroll:true});row.scrollIntoView({block:'center',inline:'nearest'});
    };
  }
  byId('close').onclick=()=>{select(null);byId(lift?'findLift':'ink').focus();};
}

function matchesRoute(item,query){
  if(scene.slug==='wanlong'&&/^#0?[12]$/.test(query))return item.guide==='W01';
  if(item.guide==='W01'&&(/^(?:1\s*号?\s*)?长龙道(?:〔[12]〕)?$/.test(query)||item.ways.includes(Number(query))))return true;
  return [item.name,item.tags.name,item.tags['name:en'],item.tags.ref,item.tags['piste:ref'],item.tags.alt_name,item.kind,'#'+item.index].join(' ').toLowerCase().includes(query);
}

function routeButton(item,longest){
  const lift=isLift(item);
  const label=lift?`<span>${esc(item.name)}${item.name.includes(item.kind)?'':' / '+esc(item.kind)}</span>`:runName(item);
  return `<button class="row" data-route="${item.id}" aria-label="${esc(item.name)}，${lift?item.kind:levels[item.level]}，平距约 ${item.length} 米" ${selected===item?'aria-current="true"':''}><i class="${item.level}"></i>${label}<em>${fmt(item.length)}${lift?'':measure(item.length,longest)}</em></button>`;
}

function liftRows(){
  const query=byId('findLift').value.trim().toLowerCase();
  const lifts=scene.routes.slice(scene.count).filter(item=>matchesRoute(item,query));
  byId('liftCatalog').innerHTML=lifts.map(routeButton).join('')||'<p>没有匹配的设施。</p>';
}

function filterRoutes(){
  const query=byId('query').value.trim().toLowerCase();
  visible=scene.routes.filter(item=>isLift(item)?showLifts:(filter==='all'||group(item)===filter)&&matchesRoute(item,query));
  pressed('lifts',showLifts);
}

function catalog() {
  filterRoutes();
  if (selected && !visible.includes(selected)) {selected=null;fit();}
  for (const key of keys) {
    key.setAttribute('aria-pressed',String(key.dataset.key===filter));
    const count=key.dataset.key==='all'?scene.count:scene.routes.filter(item=>group(item)===key.dataset.key).length;
    key.hidden=!count;key.dataset.count=count;
  }
  pressed('labels',labels);
  const runs=listedRuns();
  const longest=Math.max(...scene.routes.slice(0,scene.count).map(item=>item.length));
  text('results',`${runs.length} 段`);
  byId('catalog').innerHTML=runs.map(item=>routeButton(item,longest)).join('')||'<p>没有匹配的雪道。<button id="clear">清除筛选</button></p>';
  if (byId('clear')) byId('clear').onclick=()=>{clearFilters();catalog();fit();};
  liftRows();runRows();inspect();requestDraw(false);
}

function setLifts(enabled){
  if(showLifts===enabled)return;
  showLifts=enabled;labelsOnMap=[];requestDraw();
}

function clearFilters(restore=false) {
  const saved=history.state?.skiFilter;
  filter=restore&&saved?.slug===scene.slug&&keys.some(key=>key.dataset.key===saved.level)?saved.level:'all';
  if(!restore&&saved)history.replaceState({...history.state,skiFilter:null},'');
  setLifts(liftPreference);byId('query').value='';byId('findLift').value='';selected=null;
  byId('uphill').open=false;
}

function select(item) {
  if (!scene) return;
  if(item!==selected)viewpoints.clear();
  const lift=item&&isLift(item);
  if(lift){
    if(!showLifts){setLifts(true);filterRoutes();}
    if(!byId('liftCatalog').querySelector(`[data-route="${item.id}"]`)){byId('findLift').value='';liftRows();}
    byId('uphill').open=true;
  }
  selected=item||null;
  for (const button of document.querySelectorAll('.row')) {
    if (Number(button.dataset.route)===selected?.id) {
      button.setAttribute('aria-current','true');
      const list=byId('catalog');
      if(!lift)list.scrollTop+=button.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientHeight/2+20;
    } else button.removeAttribute('aria-current');
  }
  for(const row of byId('values').querySelectorAll('[data-route]')){
    if(Number(row.dataset.route)===selected?.id)row.setAttribute('aria-current','true');else row.removeAttribute('aria-current');
  }
  inspect();fit(selected);
  if(lift){
    byId('liftInspect').focus({preventScroll:true});
    byId('liftInspect').scrollIntoView({block:'start'});
  }else if (matchMedia('(max-width:850px)').matches && selected) {
    const top=frame.getBoundingClientRect().top;
    if (top<0 || byId('inspect').getBoundingClientRect().bottom>innerHeight) window.scrollBy(0,top-6);
  }
}

function showSources() {
  const [lon,lat]=scene.center;
  const site=scene.website?`　<a href="${esc(scene.website)}" rel="noopener" target="_blank">场区资料入口 ↗</a>`:'';
  const ref=scene.region?scene.osm:`way/${scene.osm}`;
  const osm=ref?`<a href="https://www.openstreetmap.org/${esc(ref)}" target="_blank" rel="noopener">场区记录 ↗</a>　`:'';
  const dates=scene.detail?.images??(scene.region?null:['S2A_50TLL_20261129_0_L2A','S2A_50TLL_20261219_0_L2A','S2B_50TLL_20261222_0_L2A']);
  const source=dates?.length?'Sentinel-2：'+dates.map(key=>`<a href="https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/${encodeURIComponent(key)}">${esc(key.slice(10,18))}</a>`).join('、'):dates?'未取得满足筛选要求的三期影像，未估宽。':'影像清单未载入。';
  byId('sources').innerHTML=`<h3>${esc(scene.name)}</h3><p>${esc(scene.region||'河北张家口崇礼')} · ${esc(scene.location)}。参考中心：北纬 ${lat.toFixed(4)}°，东经 ${lon.toFixed(4)}°（WGS84）。</p><p>${osm}<a href="https://openskimap.org/#14/${lat}/${lon}" target="_blank" rel="noopener">开放雪图 ↗</a>${site}</p><p>${source}</p><p><a download="${scene.slug}.json" href="maps/${scene.slug}.json">下载本站线网及高程数据</a>　<a href="https://github.com/MashellHan/snow-atlas-cn/blob/main/SOURCES.md">分场核对记录 ↗</a></p>`;
}

function cancelGesture() {
  touches.clear();gesture=null;
}

function reset(keepViews=false) {
  if (!scene) return;
  if(!keepViews)viewpoints.clear();
  cancelGesture();
  const wanlong=camera.spatial&&scene.slug==='wanlong';
  camera.yaw=camera.flat?0:wanlong?-169:scene.angle;
  camera.tilt=camera.flat?0:camera.spatial?clamp(49+19*(width/height-1),47,wanlong?60:69):47;
  if(camera.spatial){
    const sample=scene.routes.slice(0,scene.count).flatMap(item=>[.08,.25,.48,.74,.94].map(part=>item.points[Math.round(part*(item.points.length-1))]));
    orientation();
    while(camera.tilt>42&&sample.filter(point=>perspective.sees(point)).length<sample.length*.99){
      camera.tilt-=4;orientation();
    }
  }
  camera.rotate=false;pressed('drag',false);
  fit();
}

function mode(flat,spatial=false) {
  if(spatial){
    if(byId('three').disabled)spatial=false;
    else try{
      landscape??=new Landscape(byId('landscape'));
      if(ground)perspective??=new Perspective(ground,camera);
    }catch{fallbackMap();return;}
  }
  camera.flat=flat;camera.spatial=spatial;
  pressed('globe',!flat&&!spatial);pressed('flat',flat);pressed('three',spatial);
  byId('surface').hidden=spatial;byId('landscape').hidden=!spatial;
  byId('drag').disabled=flat;
  mapHint();resize(false);
  reset(true);
  if (selected) fit(selected);
}

function switchView(next){
  const current=camera.spatial?'three':camera.flat?'flat':'globe';
  if(current===next){mode(next==='flat',next==='three');return;}
  viewpoints.set(current,{camera:{...camera},selected,width,height});
  mode(next==='flat',next==='three');
  const saved=viewpoints.get(next);
  if(saved&&saved.selected===selected&&saved.width===width&&saved.height===height&&saved.camera.spatial===camera.spatial){
    Object.assign(camera,saved.camera,{rotate:false});orientation();requestDraw();
  }
}

function fallbackMap(){
  byId('three').disabled=true;
  landscape=null;
  if(camera.spatial||camera.flat)switchView('globe');else mapHint();
}

byId('landscape').addEventListener('webglcontextlost',event=>{
  event.preventDefault();landscape=null;
  if(camera.spatial)fallbackMap();
});
byId('landscape').addEventListener('webglcontextrestored',()=>{
  byId('three').disabled=false;mapHint();
});

function mapHint(){
  const view=camera.flat?'俯视':camera.spatial?'3D':'平面';
  const turn=camera.flat?'':'Q 和 E 旋转，'+(camera.spatial?'PageUp 和 PageDown 调倾角，':'');
  ink.setAttribute('aria-label',`${view}雪道地图。方向键平移，${turn}加减键缩放，0 复位。也可从目录选择线路。`);
  const hint=camera.flat?'拖动平移，双指或滚轮缩放。点线看剖面。':camera.spatial?
    '拖动平移，双指或滚轮缩放。点「旋转」后左右转、上下调倾角。点雪带看剖面，缺宽处为示意。':
    '拖动平移，双指或滚轮缩放。点「旋转」后左右转、上下调倾角，再点恢复平移。点线看剖面。';
  text('hint',(byId('three').disabled?'3D 暂不可用。':'')+hint);
}

async function load(original=false) {
  showLine(null);
  const current=++ticket;
  const hash=location.hash.slice(1),slug=places.has(hash)?hash:'wanlong',area=places.get(slug);
  regionPicker.value=area.label;
  const tabName=showTabs(area,slug);lastPlace.set(area.label,slug);
  const advisory={alpine:'雪飞燕含竞赛线位。公众开放区域与预约要求请向雪场确认。',jizhou:'仅收录 1 段雪道和 1 条魔毯，并非完整场图。',panshan:'未取得索道线位，不表示现场没有上山设施。'}[slug];
  byId('advisory').hidden=!advisory;text('advisory',advisory||'');
  byId('sheet').href=`maps/${slug}.svg`;
  if(byId('viewer').open)byId('viewer').close();
  detailRequest?.abort();ordering='';
  byId('uphill').open=false;byId('uphill').hidden=true;
  for(const key of ['liftInspect','liftCatalog','liftCount'])text(key,'');
  byId('notes').open=false;clearWidthContext();byId('widthNotes').hidden=true;text('widthList','');
  byId('trailData').open=false;byId('trailData').hidden=true;
  for(const key of ['trailTitle','trailList','liftData','evidenceSources'])text(key,'');
  for(const key of ['values','columns','gaps','runCount','difficulty'])text(key,'');
  byId('findRun').value='';
  byId('status').hidden=false;text('status','正在读取山地高程…');
  clearTimeout(finishTimer);moveQuality=false;
  if (pending && pending.slug!==slug) {pending.controller.abort();pending=null;}
  scene=null;ground=null;selected=null;visible=[];cancelGesture();
  perspective=null;viewpoints.clear();labelsOnMap=[];byId('landscape').hidden=true;
  pen.clearRect(0,0,ink.width,ink.height);
  const surface=byId('surface'),terrain=surface.getContext('2d',{alpha:false});
  terrain.fillStyle=shade('mist');terrain.fillRect(0,0,surface.width,surface.height);
  text('scale','');text('inspect','');text('catalog','');text('results','');text('totals','');text('sources','');text('name',tabName);
  document.title=`${byId('name').textContent}｜${area.label} · 雪道图集`;
  try {
    if (!cache.has(slug)) {
      const data=await requestScene(slug,original);
      if (ticket!==current) return;
      pending=null;
      if (data?.slug!==slug || !data.routes?.length || data.routes.length!==data.count+data.lifts) throw Error('场区不匹配');
      if (typeof data.grid==='string') {
        const bytes=Uint8Array.from(atob(data.grid),char=>char.charCodeAt(0));
        data.grid=new Uint16Array(bytes.buffer);
      } else decode(data);
      if(cache.size>=5)cache.delete(cache.keys().next().value);
      cache.set(slug,data);
    }
    if (ticket!==current) return;
    scene=cache.get(slug);ground=new Mountain(scene,byId('surface'));
    if(scene.detail){ground.setDetail(scene.detail);widthNotes();}
    text('name',scene.name);text('totals',`线网估算海拔 ${scene.bounds.map(value=>value.toLocaleString('en-US')).join('–')} m`);
    byId('lifts').dataset.count=scene.lifts;
    document.title=`${scene.name}｜${area.label} · 雪道图集`;
    byId('lifts').hidden=!scene.lifts;
    byId('uphill').hidden=!scene.lifts;text('liftCount',`${scene.lifts} 条`);
    if (byId('notes').open) showSources();
    clearFilters(true);resize(false);
    const saved=takeMap();
    if(saved)restoreMap(saved);
    else{mode(camera.flat,camera.spatial);catalog();byId('catalog').scrollTop=0;}
    byId('status').hidden=true;
    const liftId=new URLSearchParams(location.search).get('lift');
    const linked=!saved&&hash===slug&&liftId&&scene.routes.find(item=>isLift(item)&&String(item.id)===liftId);
    if(linked)select(linked);
    const target=scene;
    if(saved){
      const interaction=new AbortController();
      for(const event of ['pointerdown','keydown','wheel','touchstart']){
        window.addEventListener(event,()=>interaction.abort(),{signal:interaction.signal,passive:true});
      }
      loadDetails(target).then(()=>{
        if(current===ticket&&!interaction.signal.aborted&&selected?.id===saved.id)restorePosition(saved);
      }).finally(()=>interaction.abort());
    }else{
      let queued=true;
      const enhance=()=>{if(queued&&current===ticket)loadDetails(target);queued=false;};
      requestAnimationFrame(()=>requestAnimationFrame(enhance));
      setTimeout(enhance,350);
    }
  } catch (error) {
    if (ticket!==current) return;
    scene=null;cache.delete(slug);
    byId('status').innerHTML=`地形加载失败。<button id="retry">重试</button><a href="maps/${slug}.svg">直接看高清图</a>`;
    byId('retry').onclick=()=>load(!original);
  }
}

function magnify(factor,xx=width/2,yy=height/2) {
  if (!scene) return;
  const old=camera.zoom;
  camera.zoom=clamp(old*factor,camera.base*(camera.spatial?.72:.55),camera.base*12);
  camera.tx=xx+(camera.tx-xx)*camera.zoom/old;
  camera.ty=yy+(camera.ty-yy)*camera.zoom/old;
  requestDraw(true,true);
}

function turn(yaw,tilt=0){
  const pivot=camera.spatial&&perspective?.surfaceAt(width/2,height/2);
  camera.yaw+=yaw;
  if(tilt)camera.tilt=camera.spatial?clamp(camera.tilt+tilt,25,75):clamp(camera.tilt+tilt,12,69);
  if(pivot){
    orientation();
    const [xx,yy]=project(pivot);
    camera.tx+=width/2-xx;camera.ty+=height/2-yy;
  }
}

function pointer(event) {
  const rect=ink.getBoundingClientRect();
  return [event.clientX-rect.left,event.clientY-rect.top];
}

function pinch() {
  const [first,second]=[...touches.values()];
  return [(first[0]+second[0])/2,(first[1]+second[1])/2,Math.max(1,Math.hypot(first[0]-second[0],first[1]-second[1]))];
}

ink.addEventListener('pointerdown',event=>{
  if (!scene) return;
  ink.setPointerCapture(event.pointerId);
  const start=pointer(event);touches.set(event.pointerId,start);
  const rotate=camera.spatial&&event.button===2||camera.rotate&&!camera.flat&&!event.shiftKey&&event.button===0;
  gesture={start,last:start,moved:touches.size>1,rotate};
});
function moveTouch(event){
  if (!scene || !touches.has(event.pointerId) || !gesture) return;
  const point=pointer(event);
  if (touches.size>1) {
    const [oldX,oldY,oldSize]=pinch();touches.set(event.pointerId,point);
    const [newX,newY,newSize]=pinch();magnify(newSize/oldSize,oldX,oldY);
    camera.tx+=newX-oldX;camera.ty+=newY-oldY;gesture.moved=true;
  } else {
    touches.set(event.pointerId,point);
    if (!gesture.moved && Math.hypot(point[0]-gesture.start[0],point[1]-gesture.start[1])<5) return;
    const dx=point[0]-gesture.last[0], dy=point[1]-gesture.last[1];
    gesture.last=point;gesture.moved=true;
    if (!dx&&!dy) return;
    if (gesture.rotate) {
      turn(dx*.36,dy*.22);
      requestDraw(true,true);
    } else {
      camera.tx+=dx;camera.ty+=dy;
      const refresh=camera.spatial||!ground.covers(camera);
      requestDraw(refresh,refresh||moveQuality);
    }
  }
}
ink.addEventListener('pointermove',moveTouch);
function endTouch(event) {
  if(event.type==='pointerup'&&touches.size===1)moveTouch(event);
  if (!touches.delete(event.pointerId)) return;
  if (gesture&&!gesture.moved && event.type==='pointerup' && event.button===0) {
    if(scheduled){cancelAnimationFrame(scheduled);draw();}
    select(pick(...pointer(event)));
  }
  if (touches.size===1) gesture={moved:true,last:[...touches.values()][0],rotate:false};
  else if (!touches.size) gesture=null;
}
for (const kind of ['pointerup','pointercancel','lostpointercapture']) ink.addEventListener(kind,endTouch);
ink.addEventListener('wheel',event=>{event.preventDefault();magnify(Math.exp(-clamp(event.deltaY,-180,180)*.002),...pointer(event));},{passive:false});
ink.addEventListener('contextmenu',event=>event.preventDefault());
ink.addEventListener('keydown',event=>{
  const actions={ArrowLeft:()=>camera.tx-=32,ArrowRight:()=>camera.tx+=32,ArrowUp:()=>camera.ty-=32,ArrowDown:()=>camera.ty+=32,q:()=>turn(-15),e:()=>turn(15),'+':()=>magnify(1.3),'=':()=>magnify(1.3),'-':()=>magnify(.77),'0':reset,Escape:()=>select(null)};
  if(camera.spatial){actions.PageUp=()=>turn(0,-6);actions.PageDown=()=>turn(0,6);}
  if (Object.hasOwn(actions,event.key)) {event.preventDefault();actions[event.key]();requestDraw();}
});
for(const view of ['globe','three','flat'])byId(view).onclick=()=>switchView(view);
byId('reset').onclick=()=>{clearFilters();if (scene) catalog();reset();};
byId('drag').onclick=()=>{cancelGesture();camera.rotate=!camera.rotate;pressed('drag',camera.rotate);};
byId('north').onclick=()=>{cancelGesture();camera.yaw=0;fit(selected);};
byId('in').onclick=()=>magnify(1.4);
byId('out').onclick=()=>magnify(1/1.4);
byId('lifts').onclick=()=>{
  if(!scene||!scene.lifts)return;
  liftPreference=!showLifts;
  try{localStorage.setItem(liftKey,String(liftPreference));}catch{}
  const url=new URL(location.href);
  if(url.searchParams.has('lift')){
    url.searchParams.delete('lift');history.replaceState(history.state,'',url);
  }
  setLifts(liftPreference);catalog();
};
byId('labels').onclick=()=>{labels=!labels;pressed('labels',labels);requestDraw(false);};
byId('notes').ontoggle=()=>{if(!byId('notes').open)clearWidthContext();else if(scene)showSources();};
byId('query').oninput=()=>{if (scene) {catalog();fit(selected);}};
for (const key of keys) key.onclick=()=>{
  if(!scene)return;
  filter=key.dataset.key;
  history.replaceState({...history.state,skiFilter:{slug:scene.slug,level:filter}},'');
  catalog();fit(selected);
};
byId('findLift').oninput=()=>{if(scene)liftRows();};
byId('toRuns').onclick=()=>{
  byId('uphill').open=false;byId('difficulty').focus({preventScroll:true});byId('runs').scrollIntoView();
};
function returnToMap(){ink.focus({preventScroll:true});frame.closest('.map').scrollIntoView();}
byId('toMap').onclick=returnToMap;
function showTable(control){
  byId(control).focus({preventScroll:true});byId('runs').scrollIntoView();
}
byId('jump').onclick=()=>showTable('findRun');
byId('mapReturn').onclick=returnToMap;
byId('uphill').addEventListener('click',event=>{
  const row=event.target.closest('[data-route]');
  if(!row||!scene)return;
  const item=routeById(Number(row.dataset.route));
  select(item);
  if(!isLift(item)){byId('uphill').open=false;returnToMap();}
});
document.querySelector('aside').addEventListener('click',event=>{
  const row=event.target.closest('[data-route]');
  if (row&&scene) select(routeById(Number(row.dataset.route)));
});
let ratioLast;
setupRuns();setupViewer();
document.addEventListener('click',saveMap);
window.addEventListener('pageshow',event=>{
  if(event.persisted){const saved=takeMap();if(saved)byId(saved.focus)?.focus({preventScroll:true});}
});
new ResizeObserver(()=>{if(!document.documentElement.classList.contains('locked'))resize();}).observe(frame);
window.addEventListener('hashchange',()=>load());
load();
