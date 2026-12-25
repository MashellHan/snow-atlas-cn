import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {runInNewContext, Script} from 'node:vm';

const read = name => readFileSync(new URL(`../qa/lines/${name}index.html`, import.meta.url), 'utf8');
const index = read('');
const distances = {wanlong:4160, xueruyi:3586, jikepulin:858, huaibei:846, 'huaibei-10':625, alpine:7678};
const backdrops = new Set();
const tracks = new Set();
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
    '({state,rows,route,advance,keys,camera,structures,vegetation,Batch,naturalSpeed,junctions})'].join('\n');
  const {state,rows,route,advance,keys,camera,structures,vegetation,Batch,naturalSpeed,junctions}=runInNewContext(runtime,{
    $:()=>({max:length}),matchMedia:()=>({matches:false})
  });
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
    assert.deepEqual(Array.from(junctions,entry=>entry[0]),[160,412,625]);
    assert(Math.abs(route(0).Y-route(length).Y-131)<1);
    assert(route(200).yaw>route(95).yaw+.2&&route(610).yaw<route(475).yaw-.4);
    assert(route(195).grade>route(418).grade+.17&&route(615).span>route(490).span);
  }
  tracks.add(JSON.stringify(rows.filter(row=>row.s%100===0).map(row=>[row.yaw,row.grade,row.left,row.right])));
  const props=new Batch(100),nets=new Batch(100),trees=new Batch(100);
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
        props.n=nets.n=trees.n=0;
        structures(props,nets,lights,metre-80,metre+341);
        vegetation(trees,metre-80,metre+341);
        assert(lights.length<=128&&(night?lights.length>0:!lights.length));
        for(const batch of [props,nets,trees])assert(batch.data.subarray(0,batch.n*9).every(Number.isFinite));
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
