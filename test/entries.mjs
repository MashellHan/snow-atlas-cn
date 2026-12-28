import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const lineFor=runInNewContext(read('src/lines.js')+'\nlineFor');
const link={removeAttribute(name){delete this[name]}};
const location=new URL('https://local.invalid/ski/chongli/#huaibei');
const show=runInNewContext(read('src/lines.js')+'\nshowLine',{byId:()=>link,location,URL});
const expected={wanlong:[1353185032],xueruyi:[1313133090],jikepulin:[1127891890],huaibei:[761204310,761204314],alpine:[746140127]};
const {files}=JSON.parse(read('qa/roundtrip.json'));
const targets=[];
let runs=0,lifts=0;
for(const slug of Object.keys(files)){
  const {routes}=JSON.parse(read(`site/maps/${slug}.json`));
  const ids=expected[slug]||[];
  const url=`../lines/${slug}/#atlas`;
  show(null);
  assert(link.hidden&&!link.href&&!link.textContent);
  assert.equal(lineFor(slug,null,routes)?.href,ids.length?url:undefined);
  assert.equal(lineFor(slug,null,routes.filter(item=>!ids.includes(item.id))),null);
  for(const route of routes){
    const path=route.id===761204314?'huaibei-10':slug;
    if(route.level==='lift')lifts++;else runs++;
    const result=lineFor(slug,route,routes);
    show(result);
    assert.equal(link.hidden,!result);
    assert.equal(link.href?.href,result?`https://local.invalid/ski/lines/${path}/#atlas`:undefined);
    assert.equal(link.textContent,result?.label||'');
    assert.equal(result?.href,ids.includes(route.id)?`../lines/${path}/#atlas`:undefined,`${slug} ${route.id}`);
    if(!result)continue;
    assert.equal(lineFor(slug,route,[]),null);
    assert.equal(lineFor('another',route,routes),null);
    if(slug==='huaibei')assert.equal(result.label,`滑 ${route.name} 号道`);
    else assert.match(result.label,/^滑(长龙道全程| A1|望泉道|海陀穿越选段)$/);
    assert.equal(lineFor(slug,null,[route]).href,result.href);
    targets.push(route.id);
  }
}
assert.deepEqual(targets.sort(),Object.values(expected).flat().sort());
assert(!readdirSync('site/data').some(name=>/^ride\..*\.js$/.test(name)));
location.pathname='/';
show({label:'滑 A1',href:'../lines/xueruyi/#atlas'});
assert.equal(link.href.href,'https://mxhan.com/ski/lines/xueruyi/#atlas');
assert.doesNotMatch(read('site/index.html'),/openRide|skiView|漫游此段|雪道漫游|ride\.[a-f0-9]+\.js|<button id="ride/);
const scene=JSON.parse(read('site/maps/huaibei.json'));
const selected=scene.routes.find(item=>item.id===761204310);
const controls={query:{value:'6'},catalog:{scrollTop:23},inspect:{scrollTop:42},rideHere:{id:'rideHere',focus(){this.focused=true}}};
const history={state:{},replaceState(state){this.state=structuredClone(state)}};
const context={scene,selected,history,filter:'advanced',ordering:'slope',direction:-1,showLifts:false,labels:false,detailsOn:true,
  camera:{flat:false,rotate:true,tx:172},width:390,height:330,scrollY:470,keys:[{dataset:{key:'advanced'}}],
  byId:id=>controls[id],pressed:(id,value)=>{controls[id]=value},window:{scrollTo(left,top){context.scrollY=top}},
  mode(flat,spatial=false){Object.assign(context.camera,{flat,spatial,rotate:false})},catalog(){assert.equal(context.filter,'advanced')},orientation(){},requestDraw(){}};
const {saveMap,takeMap,restoreMap}=runInNewContext(read('src/lines.js')+'\n;({saveMap,takeMap,restoreMap})',context);
const target={closest:()=>controls.rideHere};
saveMap({target,ctrlKey:true});assert.equal(takeMap(),null);
saveMap({target});
Object.assign(context,{selected:null,filter:'all',ordering:'',direction:1,scrollY:0,camera:{flat:false,rotate:false,tx:0}});
controls.query.value='';controls.catalog.scrollTop=0;controls.inspect.scrollTop=0;
restoreMap(takeMap());
assert.equal(takeMap(),null);
assert.equal(context.selected,selected);
assert.deepEqual([context.filter,context.ordering,context.direction,context.camera.tx,controls.drag],['advanced','slope',-1,172,true]);
assert.deepEqual([controls.query.value,controls.rideHere.focused,context.scrollY,controls.catalog.scrollTop,controls.inspect.scrollTop],['6',true,470,23,42]);
Object.assign(context.camera,{spatial:true,tilt:54,tx:217});saveMap({target});
context.camera={flat:false,spatial:false,tilt:47,tx:0};restoreMap(takeMap());
assert.deepEqual([context.camera.spatial,context.camera.tilt,context.camera.tx],[true,54,217]);
saveMap({target});context.mode=()=>{context.camera={flat:false,spatial:false,tilt:47,tx:0}};
restoreMap(takeMap());assert.deepEqual([context.camera.spatial,context.camera.tilt,context.camera.tx],[false,47,0]);
saveMap({target});context.scene={slug:'wanlong'};assert.equal(takeMap(),null);
console.log(`Entry audit: ${Object.keys(files).length} resorts, ${runs} runs, ${lifts} lifts; ${targets.length} matched segments`);
