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
assert.equal(widthsByRun.length,147);
assert.equal(new Set(widthsByRun.map(row=>row[0])).size,13);
assert.equal(runs.filter(row=>row[20]).length,126);
assert.equal(runs.filter(row=>!row[5]&&row[20]).length,101);
assert.equal(runs.filter(row=>!row[5]&&!row[20]).length,602);
assert.equal(coverage.reduce((sum,row)=>sum+Number(row[16]),0),602);
assert.equal(widthsByRun.filter(row=>row[0]==='xueruyi').length,22);
assert.equal(widthsByRun.filter(row=>!row[6]).length,24);
assert(runs.every(row=>row.length===26));
assert(runs.every(row=>!row[22]||row[23]&&row[24]&&!/多段|差异|末端|另有/.test(row[21])));
assert.equal(runs.find(row=>row[19]==='xueruyi'&&row[2]==='A1')[22],'36');
assert.equal(widthsByRun.find(row=>row[0]==='xueruyi'&&row[1]==='C2')[2],'45');
assert.equal(widthsByRun.find(row=>row[0]==='wanlong')[1],'大奔头');
assert(runs.filter(row=>row[0]==='蓟州').every(row=>!row[20]));
const seen=new Set(),ids=new Set();
const paired=runInNewContext(read('src/runs.js')+'\npaired');
let count=0,peaks=0,widths=0,forest=0,observations=0;
assert.equal(digest('site/index.html'),htmlSHA);
const page=read('site/index.html');
assert.match(page,/<section id="runs"[^>]*>[\s\S]*?<tbody id="values"><\/tbody>[\s\S]*?<\/section>\s*<details id="uphill" hidden>[\s\S]*?id="liftInspect"[\s\S]*?id="liftCatalog"[\s\S]*?<\/details>[\s\S]*?<details id="notes">[\s\S]*?<\/details>\s*<\/main>/);
assert.doesNotMatch(read('site/index.html'),/<script[^>]*src=|<link[^>]+stylesheet|<img[^>]+src="https?:/i);
for(const [slug,compressed] of Object.entries(files)){
  const scene=json(`assets/maps/${slug}.json`),extra=json('site/'+layers[slug]);
  const {size,mid,step,routes,short}=scene;
  for(const ref of extra.references||[]){
    assert(ref.width>0&&ref.width<=200);
    assert.equal(ref.source==='',slug==='xueruyi');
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
    assert.equal(route.index,index+1);assert.equal(route.level==='lift',index>=scene.count);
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
    assert.equal(record[13],String(total??''));assert.equal(record[12],String(good));
    if(extra.images?.length===0)assert.equal(total,null);
    assert.equal(+record[4],length);assert.equal(record[5],String(width??''));assert.equal(+record[6],route.angle);
    assert.equal(peak==null,route.length<90);assert.equal(record[7]===''?null:+record[7],peak);
    assert(length>=route.length);assert(peak==null||peak>0&&peak<90);
    const scores=sections.filter(row=>+row[0]===route.id);
    assert.equal(scores.length,good);observations+=good;
    if(width!=null){
      for(const sample of scores)assert.equal(sample.slice(6).map(key=>key.slice(10,18)).join(' / '),record[16]);
      assert(good>=3&&good>=total*.25&&width%10===0);
      assert(Math.abs(scores.reduce((sum,row)=>sum+Number(row[2]),0)/good-width)<=5);
      widths++;
    }else assert.equal(good,0);
    if(peak!=null)peaks++;count++;
  }
  for(const [first,second] of paired[slug]||[]){
    const left=routes[first-1],right=routes[second-1];
    assert.equal(left.name.split(/[〔（]/)[0],right.name.split(/[〔（]/)[0]);
    assert(Math.hypot(...left.points.at(-1).slice(0,2).map((value,axis)=>value-right.points[0][axis]))<20);
  }
  seen.add(digest(`assets/maps/${slug}.json`));
}
assert.deepEqual([seen.size,ids.size,count,runs.length,widths,peaks,observations,sections.length,forest],[39,1035,754,754,51,731,450,450,513815]);
const old=runs.filter(row=>row[17]==='崇礼');
assert.deepEqual([old.length,old.filter(row=>row[5]).length,old.filter(row=>row[7]).length],[192,36,190]);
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
  for(const {index,neighbors} of mountain.groves){
    assert(mountain.forest[index]&&neighbors<=4&&index>scene.size&&index<scene.grid.length-scene.size);
  }
}
