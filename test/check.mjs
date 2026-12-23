import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const json=path=>JSON.parse(read(path));
const csv=name=>read(`site/${name}.csv`).trim().split(/\r?\n/).slice(1).map(line=>line.split(','));
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const {files,layers,htmlSHA}=json('qa/roundtrip.json');
const runs=csv('runs'),sections=csv('sections'),coverage=csv('coverage');
const seen=new Set(),ids=new Set();
const paired=runInNewContext(read('src/runs.js')+'\npaired');
let count=0,peaks=0,widths=0,forest=0,observations=0;
assert.equal(digest('site/index.html'),htmlSHA);
assert.doesNotMatch(read('site/index.html'),/<script[^>]*src=|<link[^>]+stylesheet|<img[^>]+src="https?:/i);
for(const [slug,compressed] of Object.entries(files)){
  const scene=json(`assets/maps/${slug}.json`),extra=json('site/'+layers[slug]);
  const {size,mid,step,routes,short}=scene;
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
  assert.equal(Number(cols[2]),Object.values(extra.metrics).filter(value=>value[1]!=null).length);
  assert.equal(Number(cols[3]),Object.values(extra.metrics).filter(value=>value[2]!=null).length);
  const offset=axis=>mid[axis]-(size-1)/2*step;
  for(const [index,route] of routes.entries()){
    assert(!ids.has(route.id));ids.add(route.id);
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
    assert.equal(+record[4],length);assert.equal(record[5],String(width??''));assert.equal(+record[6],route.angle);
    assert.equal(peak==null,route.length<90);assert.equal(record[7]===''?null:+record[7],peak);
    assert(length>=route.length);assert(peak==null||peak>0&&peak<90);
    const scores=sections.filter(row=>+row[0]===route.id);
    assert.equal(scores.length,good);observations+=good;
    if(width!=null){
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
assert.deepEqual([seen.size,ids.size,count,runs.length,widths,peaks,observations,sections.length],[8,246,192,192,36,190,302,302]);
console.log({runs:count,peaks,widths,forest,observations});
