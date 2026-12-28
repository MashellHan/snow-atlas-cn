import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {runInNewContext, Script} from 'node:vm';

const read = name => readFileSync(new URL(`../qa/lines/${name}index.html`, import.meta.url), 'utf8');
const index = read('');
const distances = {wanlong:4160, xueruyi:3586, jikepulin:858, huaibei:846, 'huaibei-10':944, alpine:7678};
const backdrops = new Set();
const tracks = new Set();
function checkTerrain({snowfield,hillside,route,across,gridStep,tileSize,groveDensity},slug,length){
  const {mesh:{data},indices}=snowfield();
  for(let index=0;index<indices.length;index+=3){
    const start=9*indices[index],next=9*indices[index+1],last=9*indices[index+2];
    const area=(data[next]-data[start])*(data[last+2]-data[start+2])-(data[next+2]-data[start+2])*(data[last]-data[start]);
    assert(area>0,`${slug}: folded shoulder at ${data[start+4]} m`);
  }
  let mature=0;
  for(const metre of [60,111,Math.floor(length/2),length-98]){
    const row=route(metre),left=Math.floor(row.X/tileSize)*tileSize,back=Math.floor(row.Z/tileSize)*tileSize;
    const {mesh,trees}=hillside(left,back);
    const east=hillside(left+tileSize,back).mesh,north=hillside(left,back+tileSize).mesh;
    const vertex=(part,index)=>part.data.subarray(index*9,index*9+9);
    for(let step=0;step<across;step++){
      assert.deepEqual(vertex(mesh,(step+1)*across-1),vertex(east,step*across));
      assert.deepEqual(vertex(mesh,across*(across-1)+step),vertex(north,step));
    }
    for(let index=0;index<trees.n;index++){
      const [eastPos,base,northPos,width,height,slot]=vertex(trees,index);
      const col=(eastPos-left)/gridStep,line=(northPos-back)/gridStep;
      const start=Math.floor(line)*across+Math.floor(col),dx=col%1,dz=line%1;
      const level=vertex(mesh,start)[1],side=vertex(mesh,start+(dx>dz?1:across))[1];
      const foot=level+(side-level)*Math.abs(dx-dz)+(vertex(mesh,start+across+1)[1]-level)*Math.min(dx,dz);
      assert(Math.abs(foot-base-.23)<.002,`${slug}: ungrounded tree at ${metre} m`);
      assert(vertex(mesh,start)[5]>=width/2+3.39&&slot>=0&&slot<12);
      if(metre===60&&height>10&&slot<8)mature++;
    }
  }
  if(slug==='alpine')assert(mature>0,'no mature spruce near first turn');
  if(slug==='jikepulin')for(const distance of [0,400,790]){
    for(const side of [-1,1])assert.equal(groveDensity(route(distance),side,40),0);
  }
  if(slug==='xueruyi')assert.equal(groveDensity(route(40),1,24),0);
  if(slug==='huaibei-10')for(const [distance,side] of [[340,-1],[390,1],[575,1],[655,-1],[810,1],[880,-1]]){
    assert.equal(groveDensity(route(distance),side,10),0);
  }
}
for (const [slug, length] of Object.entries(distances)) {
  const page = read(slug+'/');
  assert(index.includes(`href="${slug}/index.html"`));
  assert(page.includes(`href="../index.html#${slug}"`));
  const area=slug==='huaibei-10'?'huaibei':slug;
  assert(page.includes(`id="atlasLink" href="../../chongli/#${area}"`));
  assert(!/\b(?:id|name)="atlas"/.test(page),'#atlas must not auto-expand the credits');
  assert(!/<select|<dialog|openRide|skiView|漫游此段/.test(page));
  for (const other of Object.keys(distances)) {
    if (slug!==other) assert(page.includes(`href="../${other}/index.html"`));
  }
  assert(!/@@|<script[^>]+src=|<img[^>]+src="https?:|<iframe|<video/.test(page));
  assert.equal(Number(page.match(/id="seek"[^>]+max="(\d+)"/)[1]),length);
  backdrops.add(page.match(/id="range" src="([^"]+)"/)[1]);
  const code = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  new Script(code);
  const piece = (before,after) => {
    const start=code.indexOf(before),end=code.indexOf(after,start);
    assert(start>=0&&end>start);
    return code.slice(start,end);
  };
  const origin='https://local.invalid',map=`${origin}/ski/chongli/#${area}`;
  const routing=piece("if(location.hash==='#atlas')",'const canvas=');
  for(const [referrer,previous,shouldReturn] of [[map,null,true],['',map,true],['',null,false],[map,`${origin}/ski/chongli/#wrong`,false],['https://other.invalid/ski/chongli/',null,false]]){
    const home={setAttribute(){}},atlas={href:map};
    let back=0;
    runInNewContext(routing,{
      $:selector=>({'.home':home,'#atlasLink':atlas})[selector],location:{origin,hash:'#atlas'},document:{referrer},URL,
      window:previous?{navigation:{currentEntry:{index:1},entries:()=>[{url:previous}]}}:{},
      history:{length:2,back:()=>back++}
    });
    assert.equal(home.href,map);
    assert.equal(home.onclick,atlas.onclick);
    home.onclick?.({ctrlKey:true});assert.equal(back,0);
    home.onclick?.({preventDefault(){}});assert.equal(back,Number(shouldReturn));
  }
  const runtime = [piece('const {PI,','function surface('),piece('class Batch','function skis('),
    piece('function naturalSpeed','function setPace'),piece('function advance','function syncTime'),
    'const keys=new Set();let drag=null;viewWidth=1440;viewHeight=900;',
    '({state,rows,route,advance,keys,camera,structures,snowfield,hillside,gridStep,tileSize,across,groveDensity,Batch,naturalSpeed,junctions})'].join('\n');
  const scene=runInNewContext(runtime,{
    $:()=>({max:length}),matchMedia:()=>({matches:false}),Math
  });
  const {state,rows,route,advance,keys,camera,structures,snowfield,Batch,naturalSpeed,junctions}=scene;
  checkTerrain(scene,slug,length);
  assert.equal(rows.length, length+519);
  if(slug==='alpine'){
    assert(page.includes('山顶至回村下段交点')&&!page.includes('海陀穿越全程'));
    assert(junctions.some(([distance,name])=>distance===3602&&name.includes('银河')));
    assert(route(0).span>route(400).span&&route(400).span<6);
    assert(route(160).yaw-route(100).yaw < -1.5 && route(460).yaw-route(400).yaw > 1.5);
    assert(naturalSpeed(route(116))<naturalSpeed(route(40)));
    assert(Math.abs(route(0).Y-route(length).Y-898)<2);
  }
  if(slug==='huaibei-10'){
    assert(page.includes('BV1mM6EBcEiE')&&page.includes('非图列整道 946 米'));
    assert(page.includes('连接道 163 米、10 号图段 625 米、共用滑出段 156 米'));
    assert.deepEqual(Array.from(junctions,entry=>entry[0]),[163,323,575,788,862,944]);
    assert(Math.abs(route(0).Y-route(length).Y-151)<1);
    assert(route(202).yaw-route(100).yaw>2&&route(90).span<route(220).span);
    assert(route(363).yaw>route(258).yaw+.2&&route(773).yaw<route(638).yaw-.4);
    assert(route(358).grade>route(581).grade+.17&&route(920).span>route(653).span);
    assert(naturalSpeed(route(138))<naturalSpeed(route(209))&&naturalSpeed(route(933))<5);
    const {mesh,indices}=snowfield(),positions=mesh.data;
    for(let index=0;index<indices.length;index+=3){
      const first=indices[index]*9,second=indices[index+1]*9,third=indices[index+2]*9;
      const dx=positions[second]-positions[first],dz=positions[second+2]-positions[first+2];
      const area=dx*(positions[third+2]-positions[first+2])-dz*(positions[third]-positions[first]);
      assert(area>0,`reversed snowfield triangle near ${positions[first+4]} m`);
    }
  }
  tracks.add(JSON.stringify(rows.filter(row=>row.s%100===0).map(row=>[row.yaw,row.grade,row.left,row.right])));
  const props=new Batch(100),nets=new Batch(100);
  let maxTurn=0;
  for(let metre=0;metre<=length;metre++){
    const row=route(metre);
    assert(Object.values(row).every(Number.isFinite)&&row.grade>0&&row.span>(slug==='alpine'?3.8:6));
    maxTurn=Math.max(maxTurn,Math.abs(row.yaw-route(metre+1).yaw)*row.span);
    if(metre%96===0||metre===length){
      state.s=metre;
      assert(camera().eye.every(Number.isFinite));
      for(const night of [false,true]){
        state.night=night;
        const lights=[];
        props.n=nets.n=0;
        structures(props,nets,lights,metre-80,metre+341);
        assert(lights.length<=128&&(night?lights.length>0:!lights.length));
        for(const batch of [props,nets])assert(batch.data.subarray(0,batch.n*9).every(Number.isFinite));
      }
    }
  }
  assert(maxTurn<1,'inside edge crosses the center of curvature');
  for(const pace of [null,5,75]){
    Object.assign(state,{s:0,x:0,v:0,t:0,edge:0,lean:0,pace,auto:true});
    for(let tick=0;state.s<length&&tick<length*32;tick++){
      advance(.025);
      assert(Math.abs(state.x)<route(state.s).span);
    }
    assert.equal(state.s,length);assert.equal(state.v,0);
  }
  Object.assign(state,{auto:false,s:0,x:0,edge:0,lean:0,v:9});keys.add('ArrowLeft');
  for(let tick=0;tick<40;tick++)advance(.025);
  assert(state.x<0);
  console.log(slug,'natural + 5/75 km/h + manual; curvature × half-width',maxTurn.toFixed(3));
}
assert.equal(backdrops.size,Object.keys(distances).length);
assert.equal(tracks.size,Object.keys(distances).length);
