import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,cpSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {brotliCompressSync,constants} from 'node:zlib';

const require=createRequire(import.meta.url);
const esbuild=require(process.env.ESBUILD_DIR||'esbuild');
const source=name=>readFileSync('src/'+name,'utf8');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const packedSize=bytes=>brotliCompressSync(bytes,{params:{[constants.BROTLI_PARAM_QUALITY]:4}}).length;
const decode=runInNewContext(source('decode.js')+'\ndecode');
const encode=value=>{
  assert(Number.isSafeInteger(value)&&value>=-69&&value<=185,'Delta outside format 1');
  return String.fromCharCode(value+70);
};
function pack(scene){
  const {size}=scene;
  const raw=Buffer.from(scene.grid,'base64');
  assert.equal(raw.length,size*size*2);
  const height=index=>raw.readUInt16LE(index*2);
  let delta='';
  for(let index=1;index<size*size;index++){
    const west=index%size?height(index-1):0;
    const north=index>=size?height(index-size):0;
    const corner=index>=size&&index%size?height(index-size-1):0;
    delta+=encode(height(index)-west-north+corner);
  }
  scene.grid=[height(0),delta];
  scene.format=1;
  for(const route of scene.routes){
    const points=route.points;
    const steps=points.slice(1).map((point,index)=>point.map((value,axis)=>encode(value-points[index][axis])).join('')).join('');
    route.points=[points[0],steps];
  }
  return JSON.stringify(scene);
}

const files={},manifest={},summary=[],layers={},names={};
const regions=JSON.parse(readFileSync('geo/regions.json','utf8'));
mkdirSync('qa',{recursive:true});
cpSync('assets','site',{recursive:true});
mkdirSync('site/data',{recursive:true});
for(const csv of ['runs','sections','coverage'])copyFileSync(`layers/${csv}.csv`,`site/${csv}.csv`);
for(const filename of readdirSync('assets/maps').filter(name=>name.endsWith('.json'))){
  const raw=readFileSync('site/maps/'+filename);
  const original=JSON.parse(raw),slug=original.slug;
  assert.equal(filename,slug+'.json');
  assert(/^[a-z]+$/.test(slug)&&/^[\u3400-\u9fff]+$/.test(original.short));
  names[slug]=original.short;
  const encoded=pack(JSON.parse(raw));
  const test=decode(JSON.parse(encoded));
  test.grid=Buffer.from(test.grid.buffer).toString('base64');
  assert.deepEqual(JSON.parse(JSON.stringify(test)),original);
  files[slug]=`data/${slug}.${sha(encoded).slice(0,16)}.json`;
  manifest[slug]=[files[slug],'sha256-'+createHash('sha256').update(raw).digest('base64')];
  const detail=readFileSync(`layers/${slug}.json`),data=JSON.parse(detail);
  assert.equal(slug,data.slug);
  assert.deepEqual(Object.keys(data.metrics).sort(),original.routes.slice(0,original.count).map(item=>String(item.id)).sort());
  assert.equal(Buffer.from(data.wood,'base64').length,Math.ceil(original.size**2/8));
  layers[slug]=`data/${slug}-detail.${sha(detail).slice(0,16)}.json`;
  manifest[slug].push(layers[slug]);
  writeFileSync('site/'+layers[slug],detail);
  writeFileSync('site/'+files[slug],encoded);
  summary.push({slug,grid:original.size**2,runs:test.count,lifts:test.lifts,points:test.routes.reduce((sum,route)=>sum+route.points.length,0),originalBr:packedSize(raw),packedBr:packedSize(encoded)});
}
const groups=Object.entries(regions).map(([label,items])=>[label,items.map(item=>typeof item==='string'?item:item[0])]);
assert.deepEqual(groups.flatMap(([,slugs])=>slugs).sort(),Object.keys(files).sort());
const places=groups.map(([label,slugs])=>`<option value="${label}">${label} · ${slugs.length} 场</option>`).join('');
const choices=groups.map(([label,slugs])=>`<optgroup label="${label}">${slugs.map(slug=>`<option value="${slug}">${names[slug]}</option>`).join('')}</optgroup>`).join('');
const sheets=groups.map(([label,slugs])=>`<p>${label}：${slugs.map(slug=>`<a href="maps/${slug}.svg">${names[slug]}</a>`).join('　')}</p>`).join('');
const totals=`${summary.length} 个场区共 ${summary.reduce((sum,row)=>sum+row.runs,0)} 段雪道、${summary.reduce((sum,row)=>sum+row.lifts,0)} 条索道及魔毯`;
const minify=(code,loader='js')=>esbuild.transformSync(code,{loader,minify:true,target:'safari15.4',charset:'utf8',legalComments:'none'}).code;
const script=code=>`<script>${minify(code)}</script>`;
const ride=minify(source('descent.mjs').replace('RIDE_STYLE',()=>minify(source('descent.css'),'css').trim()));
const modulePath=`data/ride.${sha(ride).slice(0,16)}.js`;
writeFileSync('site/'+modulePath,ride);
const engine=['decode.js','relief.js','runs.js','lightbox.js','atlas.js'].map(source).join('\n').replace('RIDE_MODULE','./'+modulePath);
const html=source('index.html')
  .replace('REGION_OPTIONS',places).replace('RESORT_OPTIONS',choices).replace('SHEET_LINKS',sheets).replace('ATLAS_TOTALS',totals)
  .replace('<script src="loader.js"></script>',()=>script(source('loader.js').replace('RESORT_FILES',JSON.stringify(manifest))))
  .replace('<link rel="stylesheet" href="atlas.css">',()=>`<style>${minify(source('atlas.css'),'css')}</style>`)
  .replace('<script src="atlas.js"></script>',()=>script(engine));
assert.equal((html.match(/<\/script>/g)||[]).length,2);
assert(!html.includes('src="atlas')&&!html.includes('127.0.0.1')&&!html.includes('/Users/'));
assert.deepEqual([...html.matchAll(/<option value="([a-z]+)"/g)].map(match=>match[1]).sort(),Object.keys(files).sort());
writeFileSync('site/index.html',html);
writeFileSync('qa/roundtrip.json',JSON.stringify({files,layers,summary,htmlBr:packedSize(html),htmlSHA:sha(html)},null,2));
console.table(summary);console.log('inline HTML',Buffer.byteLength(html),packedSize(html),'br');
