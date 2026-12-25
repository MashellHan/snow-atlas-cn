import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathFor,terrain,viewpoint,stands,advance,corridor,protection} from '../src/descent.mjs';

const read=path=>JSON.parse(readFileSync(path));
const {files,layers}=read('qa/roundtrip.json');
const html=readFileSync('site/index.html','utf8');
const [,name,digest]=html.match(/import\(["']\.\/(data\/ride\.([a-f0-9]{16})\.js)/);
const source=readFileSync('site/'+name);
assert.equal(createHash('sha256').update(source).digest('hex').slice(0,16),digest);
assert(!source.includes('RIDE_STYLE')&&!html.includes('RIDE_MODULE'));
const crossing=[{id:1,points:[[-250,0],[250,0]]},{id:2,points:[[0,-250],[0,250]]}];
const flat={elevation:()=>1000};
const fences=protection(crossing,flat);
assert.deepEqual(fences,protection(crossing,flat));
assert(fences.some(panel=>panel.rail)&&fences.some(panel=>!panel.rail));
for(const {from,to} of fences){
  for(const axis of [0,1])assert(Math.min(Math.abs(from[axis]),Math.abs(to[axis]))>=13&&from[axis]*to[axis]>0);
}
let count=0,samples=0,snowSamples=0,panelCount=0;
for(const slug of Object.keys(files)){
  const scene=read(`assets/maps/${slug}.json`),wood=Buffer.from(read('site/'+layers[slug]).wood,'base64');
  scene.grid=new Uint16Array(Uint8Array.from(Buffer.from(scene.grid,'base64')).buffer);
  const land=terrain(scene),mask=Uint8Array.from(scene.grid,(_,index)=>wood[index>>3]>>(index&7)&1);
  const trees=stands(land,mask);
  assert(trees.every(tree=>mask[tree.seed]&&Number.isFinite(tree.base)));
  assert(trees.every(tree=>tree.height>=16&&tree.height<=24&&tree.density>=4&&tree.density<=9));
  const panels=protection(scene.routes.slice(0,scene.count),land);
  assert(panels.some(panel=>panel.first)&&panels.some(panel=>panel.rail)&&panels.some(panel=>!panel.rail));
  for(const {from,to} of panels){
    const span=Math.hypot(to[0]-from[0],to[1]-from[1]);
    assert(span>=2.5&&span<=6);
    panelCount++;
  }
  for(const route of scene.routes){
    if(route.level==='lift'){assert.throws(()=>pathFor(route));continue;}
    count++;
    const path=pathFor(route);
    assert.deepEqual(path.sample(-10),route.points[0]);
    assert.deepEqual(path.sample(path.length+10),route.points.at(-1));
    assert(path.sample(0)[2]>=path.sample(path.length)[2]);
    const surface={},snow=corridor(path,land);
    for(let index=0;index<=Math.ceil(path.length/2);index++){
      const [east,south]=path.sample(Math.min(index*2,path.length));
      const level=land.elevation(east,south),base=snow(east,south,level,surface);
      assert(Math.abs(base-level)<=1.633&&Math.abs(surface.edge)<8&&surface.distance<8,`${slug} ${route.name} @ ${index*2} m`);
      assert(Math.abs(snow(east,south,level+1.78,surface)-base-1.78)<1e-6);
      snowSamples++;
    }
    assert.equal(snow(land.west-1,land.north,500,surface),500);
    if(slug==='beidahu'&&['D10','D27'].includes(route.name)){
      const centre=route.name==='D10'?545:46;
      for(const at of [centre-.1,centre]){
        const [east,south]=path.sample(at),[nextX,nextY]=path.sample(at+.01);
        const angle=Math.atan2(nextY-south,nextX-east);
        for(const offset of [-4.3,0,4.3]){
          snow(east-offset*Math.sin(angle),south+offset*Math.cos(angle),0,surface);
          assert(Math.abs(surface.edge-offset)<.05&&surface.distance<8,`${route.name} @ ${at} m, offset ${offset}`);
        }
      }
    }
    for(let index=0;index<=Math.ceil(path.length/5);index++){
      const camera=viewpoint(path,land,Math.min(index*5,path.length));
      assert(Object.values(camera).every(Number.isFinite));
      assert(Math.abs(camera.eye-land.elevation(camera.east,camera.south)-1.78)<1e-6);
      const col=Math.round((camera.east-land.west)/land.step),row=Math.round((camera.south-land.north)/land.step);
      for(let north=row-1;north<=row+1;north++)for(let west=col-1;west<=col+1;west++){
        if(mask[north*land.size+west])assert(Math.hypot(land.west+west*land.step-camera.east,land.north+north*land.step-camera.south)>30);
      }
      samples++;
    }
  }
}
assert.equal(count,753);console.log({count,samples,snowSamples,panelCount});

for(const [slug,number,centre] of [['wanlong',3,660],['jikepulin',56,217],['alpine',13,3546],['jiangjunshan',18,1592]]){
  const scene=read(`assets/maps/${slug}.json`);
  scene.grid=new Uint16Array(Uint8Array.from(Buffer.from(scene.grid,'base64')).buffer);
  const path=pathFor(scene.routes.find(route=>route.index===number)),land=terrain(scene);
  for(const reduced of [false,true])for(const multiplier of [.5,1,1.5,2]){
    const maximum=reduced?2.2*Math.min(1,multiplier):4.6*multiplier;
    let camera=viewpoint(path,land,centre-65);
    for(let frame=0;camera.position<centre+65;frame++){
      assert(frame<20000,'camera stalled');
      const dt=frame%60===0 ? .6 : 1/60,step=Math.min(.05,dt);
      const next=advance(path,land,camera,dt,reduced,multiplier);
      assert(next.position>=camera.position&&next.position-camera.position<=maximum*step+1e-8);
      assert(Math.abs(next.speed-camera.speed)<=1.4*step+1e-8&&next.speed<=maximum);
      assert(Math.abs(next.yaw-camera.yaw)<=(reduced ? .1 : .2)*step+1e-8);
      assert(Math.abs(next.yawRate-camera.yawRate)<=.44*step+1e-8);
      assert(Math.abs(next.slope-camera.slope)<=.075*step+1e-8);
      camera=next;
    }
    for(const rate of [30,60,120]){
      let end=viewpoint(path,land,path.length-80);
      for(let frame=0;end.position<path.length;frame++){
        assert(frame<rate*240,'braking stalled');
        const elapsed=frame%37===0 ? .6 : 1/rate;
        const next=advance(path,land,end,elapsed,reduced,multiplier);
        assert(Math.abs(next.speed-end.speed)<=1.4*Math.min(.05,elapsed)+1e-8);
        end=next;
      }
      assert.equal(end.position,path.length);
      assert(end.speed<1e-5,'stopped before braking finished');
    }
  }
}

const runway=pathFor({points:[[0,0,1200],[900,0,1200],[900,300,1200]]});
const plateau={elevation:()=>1200};
for(const multiplier of [.5,1,1.5,2]){
  let camera=viewpoint(runway,plateau,0);
  for(let frame=0;frame<600;frame++)camera=advance(runway,plateau,camera,1/60,false,multiplier);
  assert.equal(camera.speed,4.6*multiplier);
  const start=camera.position;
  for(let frame=0;frame<300;frame++)camera=advance(runway,plateau,camera,1/60,false,multiplier);
  assert(Math.abs(camera.position-start-23*multiplier)<1e-6);
  for(const option of [2,.5,1.5,1])for(let frame=0;frame<400;frame++){
    const next=advance(runway,plateau,camera,1/60,false,option);
    assert(Math.abs(next.speed-camera.speed)<=1.4/60+1e-8);
    assert(Math.abs(next.position-camera.position-(next.speed+camera.speed)/120)<1e-8);
    camera=next;
  }
}
let corner=viewpoint(runway,plateau,760);
while(corner.position<885)corner=advance(runway,plateau,corner,.05,false,2);
assert(corner.speed<5,'fast cruise must brake before the turn');
