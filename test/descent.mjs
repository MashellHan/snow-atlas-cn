import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathFor,terrain,viewpoint,stands} from '../src/descent.mjs';

const read=path=>JSON.parse(readFileSync(path));
const {files,layers}=read('qa/roundtrip.json');
const html=readFileSync('site/index.html','utf8');
const [,name,digest]=html.match(/import\(["']\.\/(data\/ride\.([a-f0-9]{16})\.js)/);
const source=readFileSync('site/'+name);
assert.equal(createHash('sha256').update(source).digest('hex').slice(0,16),digest);
assert(!source.includes('RIDE_STYLE')&&!html.includes('RIDE_MODULE'));
let count=0,samples=0;
for(const slug of Object.keys(files)){
  const scene=read(`assets/maps/${slug}.json`),wood=Buffer.from(read('site/'+layers[slug]).wood,'base64');
  scene.grid=new Uint16Array(Uint8Array.from(Buffer.from(scene.grid,'base64')).buffer);
  const land=terrain(scene),mask=Uint8Array.from(scene.grid,(_,index)=>wood[index>>3]>>(index&7)&1);
  const trees=stands(land,mask);
  assert(trees.every(tree=>mask[tree.seed]&&Number.isFinite(tree.base)));
  for(const route of scene.routes){
    if(route.level==='lift'){assert.throws(()=>pathFor(route));continue;}
    count++;
    const path=pathFor(route);
    assert.deepEqual(path.sample(-10),route.points[0]);
    assert.deepEqual(path.sample(path.length+10),route.points.at(-1));
    assert(path.sample(0)[2]>=path.sample(path.length)[2]);
    for(let index=0;index<=Math.ceil(path.length/5);index++){
      const camera=viewpoint(path,land,Math.min(index*5,path.length));
      assert(Object.values(camera).every(Number.isFinite));
      assert(camera.eye-land.elevation(camera.east,camera.south)>2);
      const col=Math.round((camera.east-land.west)/land.step),row=Math.round((camera.south-land.north)/land.step);
      for(let north=row-1;north<=row+1;north++)for(let west=col-1;west<=col+1;west++){
        if(mask[north*land.size+west])assert(Math.hypot(land.west+west*land.step-camera.east,land.north+north*land.step-camera.south)>30);
      }
      samples++;
    }
  }
}
assert.equal(count,754);console.log({count,samples});
