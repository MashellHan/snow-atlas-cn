import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=path=>readFileSync(path,'utf8');
const lineFor=runInNewContext(read('src/lines.js')+'\nlineFor');
const link={removeAttribute(name){delete this[name]}};
const location=new URL('https://local.invalid/ski/chongli/#huaibei');
const show=runInNewContext(read('src/lines.js')+'\nshowLine',{byId:()=>link,location,URL});
const expected={wanlong:[1353185032,771169386],xueruyi:[1313133090],jikepulin:[1127891890],huaibei:[761204310]};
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
    if(route.level==='lift')lifts++;else runs++;
    const result=lineFor(slug,route,routes);
    show(result);
    assert.equal(link.hidden,!result);
    assert.equal(link.href?.href,result?`https://local.invalid/ski/lines/${slug}/#atlas`:undefined);
    assert.equal(link.textContent,result?.label||'');
    assert.equal(result?.href,ids.includes(route.id)?url:undefined,`${slug} ${route.id}`);
    if(!result)continue;
    assert.equal(lineFor(slug,route,[]),null);
    assert.equal(lineFor('another',route,routes),null);
    assert.match(result.label,/^滑(长龙道全程| A1|望泉道| 6 号道)$/);
    targets.push(route.id);
  }
}
assert.deepEqual(targets.sort(),Object.values(expected).flat().sort());
location.pathname='/';
show({label:'滑 A1',href:'../lines/xueruyi/#atlas'});
assert.equal(link.href.href,'https://mxhan.com/ski/lines/xueruyi/#atlas');
assert.doesNotMatch(read('site/index.html'),/openRide|skiView|漫游此段|雪道漫游|ride\.[a-f0-9]+\.js|<button id="ride/);
console.log(`Entry audit: ${Object.keys(files).length} resorts, ${runs} runs, ${lifts} lifts; ${targets.length} matched segments`);
