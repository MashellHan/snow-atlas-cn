import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const json=path=>JSON.parse(read(path));
const csv=name=>read(`site/${name}.csv`).trim().split(/\r?\n/).slice(1).map(line=>line.split(','));
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const {files,layers,htmlSHA}=json('qa/roundtrip.json');
const regions=json('geo/regions.json'),images=json('geo/imagery.json');
const groups=Object.entries(regions).flatMap(([name,items])=>items.map(item=>[typeof item==='string'?item:item[0],name]));
assert.deepEqual(Object.values(regions).map(items=>items.length),[8,9,6,9,7]);
assert.deepEqual(groups.map(([slug])=>slug).sort(),Object.keys(files).sort());
const runs=csv('runs'),sections=csv('sections'),coverage=csv('coverage');
const widthsByRun=csv('widths');
const evidence=csv('evidence');
assert.equal(new Set(evidence.map(row=>row[0])).size,467);
assert.equal(evidence.length,467);
assert.equal(digest('site/evidence.csv'),digest('layers/evidence.csv'));
assert.equal(digest('site/widths.csv'),digest('layers/widths.csv'));
assert.equal(widthsByRun.length,186);
assert.equal(new Set(widthsByRun.map(row=>row[0])).size,16);
assert.equal(runs.filter(row=>row[20]).length,168);
assert.equal(runs.filter(row=>!row[5]&&row[20]).length,137);
assert.equal(runs.filter(row=>!row[5]&&row[22]).length,38);
assert.equal(runs.filter(row=>!row[5]&&!row[20]).length,561);
assert.equal(coverage.reduce((sum,row)=>sum+Number(row[16]),0),561);
assert.equal(coverage.reduce((sum,row)=>sum+Number(row[17]),0),291);
assert.equal(widthsByRun.filter(row=>row[0]==='xueruyi'&&!row[8]).length,22);
assert.equal(widthsByRun.filter(row=>row[0]==='xueruyi'&&row[8]==='R118').length,1);
assert.equal(widthsByRun.filter(row=>!row[6]).length,24);
assert(runs.every(row=>row.length===32));
const shown=(slug,name)=>runs.find(row=>row[19]===slug&&row[2]===name).slice(29);
assert.deepEqual(shown('alpine','海陀穿越'),['9','整道均宽','9600']);
assert.deepEqual(shown('alpine','回村雪道（下）'),['13','均宽','']);
assert.deepEqual(shown('alpine','冰河'),['50','整道均宽','1122']);
assert.deepEqual(shown('alpine','瑞雪连接道'),['','','']);
assert.deepEqual(shown('alpine','瑞雪'),['70','估算','']);
assert.deepEqual(shown('xueruyi','B1'),['39','整道均宽','1080']);
assert.deepEqual(shown('xueruyi','B12'),['38','整道均宽','507']);
assert.deepEqual(shown('xueruyi','C1'),['50','整道均宽','657']);
assert.deepEqual(shown('xueruyi','A1'),['36','整道均宽','3518']);
assert.deepEqual(shown('fulong','B2'),['18','整道均宽','1830']);
assert.deepEqual(shown('cuiyunshan','1 天蝎座'),['31','整道均宽','1538']);
assert.equal(runs.filter(row=>row[30].startsWith('整道')).length,133);
assert.deepEqual(shown('xueruyi','B7'),['35','整道均宽','561']);
assert.deepEqual(shown('huaibei','2'),['','宽度不一','']);
assert.deepEqual(shown('huaibei','6'),['','宽度不一','']);
assert.deepEqual(runs.find(row=>row[19]==='wanlong'&&row[1]==='17').slice(29),['90','末端加宽','']);
assert(runs.every(row=>!row[22]||row[23]&&row[24]&&!/多段|差异|末端|另有/.test(row[21])));
assert.equal(runs.find(row=>row[19]==='xueruyi'&&row[2]==='A1')[22],'36');
assert.equal(widthsByRun.find(row=>row[0]==='xueruyi'&&row[1]==='C2')[2],'45');
assert.equal(widthsByRun.find(row=>row[0]==='wanlong')[1],'大奔头');
assert(runs.filter(row=>row[0]==='蓟州').every(row=>!row[20]));
const seen=new Set(),ids=new Set();
const paired=runInNewContext(read('src/runs.js')+'\npaired');
const facts=runInNewContext(read('src/runs.js')+'\nevidenceFacts');
const entry=id=>json('site/'+layers[evidence.find(row=>row[0]===id)[1]]).evidence.find(row=>row.id===id);
assert.equal(facts(entry('R036')),'长 3045 米 · 均宽 38 米 · 均坡 30% · 最大坡 70%');
assert.equal(facts(entry('R042')),'起点海拔 2179 米 · 终点海拔 1285 米 · 落差 894 米 · 长 3152 米');
assert.equal(entry('R042').scope,'比赛线');
assert.equal(entry('W06').summit,'2110');assert.equal(entry('W06').start,undefined);
assert.equal(entry('W11').summit,undefined);assert.equal(entry('W17').avg,undefined);
assert.equal(entry('R077').drop,undefined);assert.equal(entry('R077').length,undefined);
assert.equal(entry('R013').kind,'最宽');assert.equal(entry('R006').width,'100');
assert.equal(entry('R099').kind,'局部加宽至');assert.equal(entry('R098').ids.length,2);
assert.equal(entry('R247').drop,undefined);assert.equal(entry('T13116').drop,'247');
assert.equal(entry('R288').drop,undefined);assert.equal(entry('T13518').drop,'255');
assert.deepEqual(runs.find(row=>row[19]==='xueruyi'&&row[2]==='B7').slice(22,25),['35','均宽','R118']);
assert.equal(runs.find(row=>row[19]==='wanlong'&&row[1]==='17')[20],'大奔头');
assert.equal(runs.find(row=>row[19]==='alpine'&&row[2]==='岩石')[22],'38');
let count=0,peaks=0,widths=0,forest=0,observations=0;
assert.equal(digest('site/index.html'),htmlSHA);
const page=read('site/index.html');
const chongli=page.match(/<optgroup label="崇礼">(.*?)<\/optgroup>/)[1];
assert.deepEqual([...chongli.matchAll(/<option value="([a-z]+)">/g)].map(match=>match[1]),
  ['wanlong','yunding','thaiwoo','xueruyi','fulong','duolemeidi','cuiyunshan','shixuechuan']);
const icons=[...page.matchAll(/<link rel="icon"[^>]*href="([^"]+)"/g)].map(match=>match[1]);
assert.deepEqual(icons.map(name=>name.split('.').pop()),['png','svg']);
for(const name of icons){
  assert.match(name,/^[a-z0-9-]+\.(png|svg)$/);
  assert.equal(digest('site/'+name),digest('assets/'+name));
}
assert.match(page,/<section id="runs"[^>]*>[\s\S]*?<tbody id="values"><\/tbody>[\s\S]*?<\/section>\s*<details id="uphill" hidden>[\s\S]*?id="liftInspect"[\s\S]*?id="liftCatalog"[\s\S]*?<\/details>[\s\S]*?<details id="notes">[\s\S]*?<\/details>\s*<\/main>/);
assert.doesNotMatch(read('site/index.html'),/<script[^>]*src=|<link[^>]+stylesheet|<img[^>]+src="https?:/i);
for(const [slug,compressed] of Object.entries(files)){
  const scene=json(`assets/maps/${slug}.json`),extra=json('site/'+layers[slug]);
  const {size,mid,step,routes,short}=scene;
  const expected=evidence.filter(row=>row[1]===slug);
  assert.deepEqual(extra.evidence.map(row=>row.id),expected.map(row=>row[0]));
  const nodes=new Map();
  const byId=id=>{
    if(!nodes.has(id))nodes.set(id,{});
    return nodes.get(id);
  };
  const view=runInNewContext(read('src/runs.js')+'\n({widthNotes,runRows,updateFacts,widthExplanation,routeById})',{
    scene:{...scene,detail:extra},byId,esc:String,text:(id,value)=>{byId(id).textContent=value;},
    visible:routes,isLift:route=>route.level==='lift',levels:{},colors:{},keys:[],filter:'all',selected:null,related:String
  });
  view.widthNotes();view.runRows();
  const widthCells=new Map([...byId('values').innerHTML.matchAll(/<tr data-route="(\d+)"[^>]*>(.*?)<\/tr>/g)].map(([,id,row])=>{
    const cells=row.match(/<td\b.*?<\/td>/g);
    assert.equal(cells.length,7);
    assert.doesNotMatch(cells.join(''),/<button|<a\b|<small|data-ref|tabindex|title=/);
    assert.doesNotMatch(cells.slice(-2).join(''),/measure/);
    return [Number(id),cells[1]];
  }));
  assert.equal(widthCells.size,scene.count);
  if(slug==='songhuahu')assert.deepEqual([...widthCells.keys()].slice(-5),[18,19,25,47,48].map(index=>routes[index-1].id));
  assert.equal(byId('trailData').hidden,false);
  assert(byId('trailTitle').textContent.startsWith(short+' · '));
  assert(!/undefined|NaN/.test(byId('widthList').innerHTML||''));
  for(const [index,row] of extra.evidence.entries()){
    assert.equal(row.slug,slug);assert.equal(row.url||'',expected[index][23]);
    assert.equal(row.ids.join(' '),expected[index][18]);
    assert(!facts(row).includes('undefined'));
    assert(byId(row.scope==='上山设施'?'liftData':'trailList').innerHTML.includes(`data-entry="${row.id}"`));
    assert(byId('evidenceSources').innerHTML.includes(`id="src-${row.id}"`));
    if(row.scope==='上山设施')assert(scene.lifts>0&&!row.ids.length);
  }
  for(const ref of extra.references||[]){
    assert(ref.width>0&&ref.width<=200);
    if(!ref.source)assert.equal(slug,'xueruyi');
    if(ref.source.startsWith('R'))assert(extra.evidence.some(row=>row.id===ref.source&&row.url===ref.link&&row.scope===ref.range));
    else assert.equal(ref.range,'整道');
    for(const id of ref.ids)assert(runs.some(row=>row[19]===slug&&row[20]===ref.name&&row[14].endsWith('/'+id)));
  }
  const region=groups.find(([key])=>key===slug)[1];
  assert.equal(scene.region||'崇礼',region);
  assert(scene.count>0&&scene.bounds[1]>scene.bounds[0]);
  if(region!=='崇礼')assert.deepEqual(extra.images,images[slug]);
  const inRegion={崇礼:[115,40,116,42],北京:[115,39,118,41],北京周边:[114,39,118,41],吉林:[125,41,131,45],新疆:[86,42,91,49]};
  const [west,south,east,north]=inRegion[region];
  assert(scene.center[0]>west&&scene.center[0]<east&&scene.center[1]>south&&scene.center[1]<north);
  const sheet=read(`site/maps/${slug}.svg`);
  if(slug==='wanlong'){
    const [whole,shortRun]=routes;
    assert.equal(scene.count,34);
    assert.deepEqual([whole.id,whole.name,whole.level,whole.guide],[1353185032,'1 长龙道','easy','W01']);
    assert.equal(view.routeById(771169386),whole);
    assert.equal(view.routeById(1353185032),whole);
    assert.deepEqual([shortRun.id,shortRun.index,shortRun.name],[771169387,3,'2 短龙道']);
    assert.equal(whole.points.length,328);
    assert.deepEqual([whole.points[0],whole.points[83],whole.points.at(-1)],[[792,462,2105],[1395,-254,2008],[661,-1312,1681]]);
    assert.equal(whole.points.filter(point=>point.join()==='1395,-254,2008').length,1);
    assert.deepEqual([whole.length,whole.delta,whole.angle],[3963,424,6.1]);
    assert.deepEqual(extra.metrics[whole.id],[3992,null,10.7,0,97]);
    assert.deepEqual(extra.images.map(key=>key.slice(10,18)),['20261129','20261202','20261219','20261222']);
    const local=runs.filter(row=>row[19]===slug);
    assert.deepEqual([local.filter(row=>row[29]).length,local.filter(row=>row[30]==='估算').length],[12,7]);
    assert.equal(byId('gaps').textContent,'当前 12 / 34 段有宽度数据');
    assert.deepEqual(Object.keys(extra.widthChecks).sort(),local.filter(row=>!row[29]&&+row[13]>=3).map(row=>row[14].split('/').pop()).sort());
    assert.equal(view.widthExplanation(routes.find(route=>route.id===878706034)).includes('不足 3 个'),true);
    for(const [index,checks] of [[0,[8,9]],[1,[0,0]],[2,[7,8]]]){
      assert.deepEqual(extra.widthChecks[routes[index].id],checks);
      assert.equal(local[index][29],'');
      assert(view.widthExplanation(routes[index]).includes(checks.join('、')));
    }
    assert.deepEqual(local.filter(row=>row[16].includes('20261202')).map(row=>[row[2],row[29],row[12],row[13]]),[
      ['10 飞龙道','50','7','21'],['19 腾龙道','40','15','37'],['21 海龙道〔1〕','40','10','22'],['26 云龙道','40','15','56']
    ]);
    assert.deepEqual(shown(slug,'7 金龙道'),['50','整道参考','1900']);
    assert.deepEqual(shown(slug,'18 娇龙道'),['','','']);
    assert(!extra.metrics[771169386]);
    assert.equal(whole.joins.length,6);
    for(const item of routes.slice(0,scene.count))for(const id of item.joins){
      assert(id!==item.id&&id!==771169386&&view.routeById(id).joins.includes(item.id));
    }
    for(const content of [sheet,byId('values').innerHTML]){
      assert.equal(content.match(/>1 长龙道</g)?.length,1);
      assert(!content.includes('长龙道〔'));
    }
    assert(!byId('trailList').innerHTML.includes('关联图 1、2 ·'));
    const exported=runs.filter(row=>row[19]===slug&&row[2].includes('长龙道'));
    assert.equal(exported.length,1);
    assert.deepEqual(exported[0].slice(28),['W01','','','4160']);
  }
  assert.match(sheet,/width="3000" height="2160"/);
  assert.doesNotMatch(sheet,/<script|<foreignObject|(?:href|src)="https?:/i);
  for(const path of [compressed,layers[slug]])assert.equal(path.split('.')[1],digest('site/'+path).slice(0,16));
  assert.equal(extra.slug,slug);
  const bits=Buffer.from(extra.wood,'base64');
  const tree=index=>bits[index>>3]>>(index&7)&1;
  const cells=Array.from({length:size*size},(_,index)=>tree(index)).reduce((sum,bit)=>sum+bit,0);
  assert.equal(cells,extra.cells);assert(cells>0);forest+=cells;
  const cols=coverage.find(row=>row[0]===short);
  assert.equal(Number(cols[1]),scene.count);
  assert.equal(cols[9],region);assert.equal(+cols[10],scene.lifts);
  assert.equal(+cols[4],cells);assert.equal(+cols[13],extra.images?.length??3);
  const geometries=new Set();
  assert.equal(Number(cols[2]),Object.values(extra.metrics).filter(value=>value[1]!=null).length);
  assert.equal(Number(cols[3]),Object.values(extra.metrics).filter(value=>value[2]!=null).length);
  const offset=axis=>mid[axis]-(size-1)/2*step;
  for(const [index,route] of routes.entries()){
    assert(!ids.has(route.id));ids.add(route.id);
    const geometry=JSON.stringify(route.points);
    assert(!geometries.has(geometry)&&!geometries.has(JSON.stringify([...route.points].reverse())));geometries.add(geometry);
    assert.notEqual(route.tags['piste:grooming'],'backcountry');
    assert.equal(route.index,index+1+(slug==='wanlong'&&index>0?1:0));assert.equal(route.level==='lift',index>=scene.count);
    for(const [pointIndex,[east,south]] of route.points.entries()){
      if(!pointIndex)continue;
      const [startX,startY]=route.points[pointIndex-1],deltaX=east-startX,deltaY=south-startY;
      const distance=deltaX**2+deltaY**2;
      const col=Math.round((east-offset(0))/step),row=Math.round((south-offset(1))/step);
      const radius=Math.ceil(50/step);
      for(let north=Math.max(0,row-radius);north<=Math.min(size-1,row+radius);north++){
        for(let west=Math.max(0,col-radius);west<=Math.min(size-1,col+radius);west++){
          if(!tree(north*size+west))continue;
          const xx=offset(0)+west*step-startX,yy=offset(1)+north*step-startY;
          const fraction=Math.max(0,Math.min(1,(xx*deltaX+yy*deltaY)/(distance||1)));
          assert(Math.hypot(xx-fraction*deltaX,yy-fraction*deltaY)>=31.95,`tree on ${route.id}`);
        }
      }
    }
    if(route.level==='lift'){assert(!extra.metrics[route.id]);continue;}
    const [length,width,peak,good,total]=extra.metrics[route.id];
    const record=runs.find(row=>row[14]===`https://www.openstreetmap.org/way/${route.id}`);
    assert(record&&record[0]===short&&record[2]===route.name);
    assert.equal(record[17],region);assert.equal(record[19],slug);
    const heights=route.points.map(point=>point[2]);
    assert.deepEqual(record.slice(26,28).map(Number),[Math.max(...heights),Math.min(...heights)]);
    assert.deepEqual(record.slice(10,12).map(Number),[heights[0],heights.at(-1)]);
    assert(Math.abs(heights[0]-heights.at(-1)-record[9])<=1);
    assert.equal(record[28],extra.evidence.filter(row=>row.ids.includes(route.id)).map(row=>row.id).join(' '));
    assert.equal(record[13],String(total??''));assert.equal(record[12],String(good));
    const reference=extra.references?.find(row=>row.ids.includes(route.id));
    const destination=record[30]==='估算'?'satellite':reference?extra.references.indexOf(reference):'missing';
    const binding=`data-ref="${destination}" data-width-id="${route.id}" aria-controls="ref-${destination}"`;
    view.updateFacts(route);
    assert(byId('facts').innerHTML.includes(binding));
    const shownWidth=record[29]?(record[30]==='估算'?'≈':'')+record[29]:'—';
    assert.equal(widthCells.get(route.id).replace(/<[^>]*>/g,''),shownWidth);
    assert(widthCells.get(route.id).includes('class="widthCell')&&widthCells.get(route.id).includes(record[30]));
    assert.equal(widthCells.get(route.id).includes('class="measure"'),!!record[29]);
    assert(byId('facts').innerHTML.includes(`>${record[29]?record[29]+' 米':'—'}</button>`));
    if(destination==='missing'||destination==='satellite'){
      const note=view.widthExplanation(route);
      assert(note.includes(route.name)&&!note.includes('undefined'));
      assert(note.includes(destination==='missing'?'不能可靠估宽':`约 ${width} 米`));
      if(reference)assert(note.includes(reference.scope));
    }else assert(byId('widthList').innerHTML.includes(`id="ref-${destination}"`));
    if(!record[22]&&width!=null)assert.deepEqual(record.slice(29),[String(width),'估算','']);
    else if(!reference)assert.deepEqual(record.slice(29),['','',route.guide?entry(route.guide).length:'']);
    else if(record[22]||record[29]){
      assert.equal(record[29],String(reference.width));
      if(record[22])assert.equal(record[29],record[22]);
      assert(!/重号|另有\d+米/.test(reference.scope));
      const whole=reference.range.includes('整道');
      assert.equal(record[30].startsWith('整道'),whole);
      assert.equal(record[31],whole?reference.length:'');
    }else assert.match(record[30],/^(宽度不一|重号待核)$/);
    if(extra.images?.length===0)assert.equal(total,null);
    assert.equal(+record[4],length);assert.equal(record[5],String(width??''));assert.equal(+record[6],route.angle);
    assert.equal(peak==null,route.length<90);assert.equal(record[7]===''?null:+record[7],peak);
    assert(length>=route.length);assert(peak==null||peak>0&&peak<90);
    const scores=sections.filter(row=>+row[0]===route.id);
    assert.equal(scores.length,good);observations+=good;
    if(width!=null){
      for(const sample of scores)assert.equal(sample.slice(6).map(key=>key.slice(10,18)).join(' / '),record[16]);
      if(slug==='wanlong'){
        assert.equal(extra.widthDates[route.id].join(' / '),record[16]);
        assert(view.widthExplanation(route).includes(record[16]));
        assert(scores.every(row=>row.slice(6).every(key=>extra.images.includes(key))));
        assert(+scores.at(-1)[1]-scores[0][1]>=route.length*.35);
      }
      assert(good>=3&&good>=total*.25&&width%10===0);
      assert(Math.abs(scores.reduce((sum,row)=>sum+Number(row[2]),0)/good-width)<=5);
      widths++;
    }else assert.equal(good,0);
    if(peak!=null)peaks++;count++;
  }
  for(const [first,second] of paired[slug]||[]){
    const left=routes.find(item=>item.index===first),right=routes.find(item=>item.index===second);
    view.updateFacts(left);assert(byId('facts').innerHTML.includes(String(right.id)));
    assert.equal(left.name.split(/[〔（]/)[0],right.name.split(/[〔（]/)[0]);
    assert(Math.hypot(...left.points.at(-1).slice(0,2).map((value,axis)=>value-right.points[0][axis]))<20);
  }
  seen.add(digest(`assets/maps/${slug}.json`));
}
assert.deepEqual([seen.size,ids.size,count,runs.length,widths,peaks,observations,sections.length,forest],[39,1034,753,753,55,730,497,497,513815]);
const old=runs.filter(row=>row[17]==='崇礼');
assert.deepEqual([old.length,old.filter(row=>row[5]).length,old.filter(row=>row[7]).length],[191,40,189]);
assert.equal(old.filter(row=>[1,2].includes(+row[13])).reduce((sum,row)=>sum+Number(row[13]),0),20);
console.log({runs:count,peaks,widths,forest,observations});
const Mountain=runInNewContext(read('src/relief.js')+'\nMountain',{atob,clamp:(value,min,max)=>Math.max(min,Math.min(max,value))});
for(const slug of Object.keys(files)){
  const scene=json(`assets/maps/${slug}.json`);
  scene.grid=new Uint16Array(Uint8Array.from(Buffer.from(scene.grid,'base64')).buffer);
  const mountain=new Mountain(scene,{getContext:()=>null});
  const layer=json(`layers/${slug}.json`);
  mountain.setDetail(layer);
  assert(mountain.groves.length>0&&mountain.groves.length<=layer.cells);
  assert(mountain.canopy.every((shade,index)=>!!shade===!!mountain.forest[index]));
  const ring=[1,scene.size,scene.size-1,-1,-scene.size,1-scene.size,1];
  for(const {index,neighbors,adult,young} of mountain.groves){
    assert(mountain.forest[index]&&neighbors<=4&&index>scene.size&&index<scene.grid.length-scene.size);
    if(young)assert.equal(neighbors,4);
    for(const tree of young?[adult,young]:[adult]){
      const {first,second,along,across,altitude,variant}=tree;
      assert(variant>=0&&variant<12&&Number.isInteger(variant));
      assert(along>=0&&across>=0&&along+across<.5);
      assert((!along||mountain.forest[first])&&(!across||mountain.forest[second]));
      assert.equal(ring[ring.indexOf(first-index)+1],second-index);
      assert((along+across)*scene.step*Math.SQRT2<7.8);
      assert.equal(altitude,scene.grid[index]*(1-along-across)+scene.grid[first]*along+scene.grid[second]*across);
    }
  }
}

const painted=[];
const screen={
  atob,devicePixelRatio:1,clamp:(value,min,max)=>Math.max(min,Math.min(max,value)),
  record:(pixels,cols,rows,tree)=>painted.push(tree)
};
const EdgeMountain=runInNewContext(read('src/relief.js')+`\nwinterCrowns=[];paintFir=record;Mountain`,screen);
function edgeMountain(slug){
  const scene=json(`assets/maps/${slug}.json`);
  scene.grid=new Uint16Array(Uint8Array.from(Buffer.from(scene.grid,'base64')).buffer);
  const mountain=new EdgeMountain(scene,{style:{},getContext:()=>({
    createImageData:(cols,rows)=>({data:new Uint8ClampedArray(cols*rows*4)}),putImageData(){}
  })});
  mountain.setDetail(json(`layers/${slug}.json`));
  mountain.landscape=()=>{};
  return mountain;
}
const edge=edgeMountain('alpine');
const hidden=edge.groves.find(group=>group.index===21619).adult;
const angle=155*Math.PI/180,tilt=69*Math.PI/180;
const edgeCamera={tx:516,zoom:1.30691578451274,sine:Math.sin(angle),cosine:Math.cos(angle),tiltSin:Math.sin(tilt),tiltCos:Math.cos(tilt)};
for(const ty of [450,451,470]){
  painted.length=0;
  edge.render({...edgeCamera,ty},1032,686,false,true);
  assert(painted.length>0);
  assert(!painted.includes(hidden),`前坡后方的树冠穿出：${ty}`);
  if(ty===451)assert(painted.some(tree=>tree.foot>=edge.canvas.height),'未受遮挡的离屏树冠应可见');
}

for(const moving of [false,true]){
  const mountain=edgeMountain('jundushan');
  const camera=moving?{...edgeCamera,zoom:3.305816277811322,tx:1324.4425383314756,ty:110.15023439109412}:
    {...edgeCamera,zoom:2.552676682261565,tx:1004.6461535906353,ty:105.94866889473599};
  screen.devicePixelRatio=1;
  mountain.render(camera,moving?1096:1172,moving?784:992,moving,true);
  const image=mountain.image;
  screen.devicePixelRatio=moving?1:2;
  const render=()=>mountain.render(camera,moving?656:480,moving?448:390,moving,true);
  painted.length=0;
  render();
  assert(mountain.image===image);
  assert(painted.some(tree=>tree.foot>=mountain.canvas.height),'可见离屏树冠不能全部被裁掉');
  for(const index of moving?[4657,4658,4659,4871,5631,5741]:[5092]){
    const tree=mountain.groves.find(group=>group.index===index).adult;
    const root=axis=>Math.round(axis[index]*(1-tree.along-tree.across)+axis[tree.first]*tree.along+axis[tree.second]*tree.across);
    const row=root(mountain.screenY),col=root(mountain.screenX);
    assert(row>=mountain.canvas.height);
    assert(!painted.includes(tree),`变倍率后军都山树冠穿坡：${index}`);
    assert(mountain.depth[row*mountain.depthStride+col+mountain.rootSide]>tree.altitude+10);
  }
  const depth=mountain.depth;
  render();
  assert(mountain.depth===depth);
}

const stamp=runInNewContext(read('src/relief.js')+`\n(sheet,...args)=>{
  winterCrowns=Array(5).fill(sheet);paintFir(...args);
}`,{clamp:(value,min,max)=>Math.max(min,Math.min(max,value))});
const sheet={width:72,height:12,pixels:new Uint8ClampedArray(72*12*4)};
for(let row=0;row<12;row++)for(let col=0;col<72;col++){
  sheet.pixels.set(col<66?[0,255,0,255]:[128,0,0,128],(row*72+col)*4);
}
for(const span of [4.4,12,71,212]){
  const canvas=new Uint8ClampedArray(40*40*4).fill(255);
  stamp(sheet,canvas,40,40,{left:19.2,foot:36.6,span,alpha:1,variant:11});
  assert(canvas.some(value=>value===127));
  for(let offset=0;offset<canvas.length;offset+=4){
    assert.equal(canvas[offset],255);assert.equal(canvas[offset+3],255);
    assert.equal(canvas[offset+1],canvas[offset+2]);
  }
}
