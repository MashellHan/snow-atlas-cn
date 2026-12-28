import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const json=path=>JSON.parse(read(path));
const code=['relief','runs','perspective','landscape'].map(name=>read(`src/${name}.js`)).join('\n');
const {Mountain,Perspective,slopeMesh,slopeWidth,ribbonWidth,ribbonField,widthFor}=runInNewContext(
  code+'\n;({Mountain,Perspective,slopeMesh,slopeWidth,ribbonWidth,ribbonField,widthFor})',
  {atob,clamp:(value,min,max)=>Math.max(min,Math.min(max,value)),isLift:item=>item.level==='lift'});
const camera=(yaw,tilt)=>({cosine:Math.cos(yaw),sine:Math.sin(yaw),tiltCos:Math.cos(tilt),tiltSin:Math.sin(tilt),zoom:2,tx:200,ty:155});
const {layers}=json('qa/roundtrip.json');
let runs=0,lifts=0,estimated=0,referenced=0,triangles=0;
for(const [slug,file] of Object.entries(layers)){
  const data=json(`site/maps/${slug}.json`),detail=json('site/'+file);
  data.grid=new Uint16Array(Uint8Array.from(Buffer.from(data.grid,'base64')).buffer);
  const land=new Mountain(data,{getContext:()=>null});land.setDetail(detail);
  const view=new Perspective(land,camera(data.angle*Math.PI/180,.8));
  const {vertices,indices}=slopeMesh(land);
  assert.equal(vertices.length,data.grid.length*7);
  assert.equal(indices.length,(data.size-1)**2*6);
  assert(vertices.every(Number.isFinite));
  for(let offset=0;offset<indices.length;offset+=6){
    const cell=offset/6,first=cell+Math.floor(cell/(data.size-1));
    assert(indices[offset]===first&&indices[offset+1]===first+1&&indices[offset+2]===first+data.size);
    assert(indices[offset+3]===first+1&&indices[offset+4]===first+data.size+1&&indices[offset+5]===first+data.size);
  }
  triangles+=indices.length/3;
  const before=JSON.stringify(detail);
  for(const route of data.routes){
    assert(ribbonWidth(route,detail,view.span)>0);
    for(const point of route.points){
      assert(Number.isFinite(view.elevation(...point)),`${slug}: ${route.name}`);
      assert(view.project(point).every(Number.isFinite));
    }
    if(route.level==='lift'){lifts++;continue;}
    runs++;
    const width=slopeWidth(route,detail);
    if(width!=null){
      if(widthFor(route,detail).ref)referenced++;else estimated++;
      assert.equal(ribbonWidth(route,detail,view.span),width*1.3);
    }
    if(slug==='wanlong'){
      if(['1 长龙道','15 银龙道（大奔头）','15 银龙道（上段）','6 玉龙道'].includes(route.name))assert.equal(width,null);
      if(route.name==='4 中华龙道')assert.equal(width,70);
    }
    if(slug==='xueruyi'&&['A1','B7'].includes(route.name))assert.equal(width,route.name==='A1'?36:35);
  }
  assert.equal(JSON.stringify(detail),before);
}
assert.deepEqual([Object.keys(layers).length,runs,lifts],[39,753,281]);
const land={side:11,step:10,origin:[0,0,120],heights:new Uint16Array(121).fill(120),detail:{metrics:{}}};
land.heights.fill(145,55,66);
const view=new Perspective(land,camera(0,Math.PI*.4));
const front=[0,22,120],back=[0,-30,120];
assert(view.sees(front)&&!view.sees(back));
assert(Math.hypot(...view.surfaceAt(...view.project(front)).map((value,axis)=>value-front[axis]))<.02);
assert(view.surfaceAt(...view.project(back))[1]>0);
const route={name:'背坡',level:'easy',id:1,points:[[-4,-30,120],[4,-30,120]]};
route.screen=route.points.map(point=>view.project(point));
assert.equal(view.pick(...view.project(back),[route]),undefined);
const band=ribbonField(view,[route],route,100);
assert(band[(20*100+50)*4]>48&&band[(20*100+50)*4+1]>48&&band[(24*100+50)*4]<48);
for(const yaw of [0,.7,1.6,2.4,3.1,4.8])for(const tilt of [.44,1,1.3])for(const across of [-1,1])for(const down of [-1,1]){
  Object.assign(view.camera,camera(yaw,tilt),{tx:across*10000,ty:down*10000});
  assert(view.constrain(400,310)>0);
  const center=view.surfaceAt(200,155);
  assert(center&&Math.max(Math.abs(center[0]),Math.abs(center[1]))<=view.span*.35);
}
console.log(`3D: ${triangles} terrain triangles; ${referenced} reference, ${estimated} estimated, ${runs-referenced-estimated} schematic widths; ridge occlusion, pick, edge pan OK`);
