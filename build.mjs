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
  assert(Number.isSafeInteger(value)&&Math.abs(value)<=21,'Delta outside format 1');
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

const files={},manifest={},summary=[],layers={};
mkdirSync('qa',{recursive:true});
cpSync('assets','site',{recursive:true});
mkdirSync('site/data',{recursive:true});
for(const csv of ['runs','sections','coverage'])copyFileSync(`layers/${csv}.csv`,`site/${csv}.csv`);
for(const filename of readdirSync('site/maps').filter(name=>name.endsWith('.json'))){
  const raw=readFileSync('site/maps/'+filename);
  const original=JSON.parse(raw),slug=original.slug;
  assert.equal(filename,slug+'.json');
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
assert.equal(summary.length,8);
assert.equal(summary.reduce((sum,row)=>sum+row.runs,0),192);
assert.equal(summary.reduce((sum,row)=>sum+row.lifts,0),54);
const minify=(code,loader='js')=>esbuild.transformSync(code,{loader,minify:true,target:'safari15.4',charset:'utf8',legalComments:'none'}).code;
const script=code=>`<script>${minify(code)}</script>`;
const engine=['decode.js','relief.js','runs.js','lightbox.js','atlas.js'].map(source).join('\n');
const html=source('index.html')
  .replace('<script src="loader.js"></script>',()=>script(source('loader.js').replace('RESORT_FILES',JSON.stringify(manifest))))
  .replace('<link rel="stylesheet" href="atlas.css">',()=>`<style>${minify(source('atlas.css'),'css')}</style>`)
  .replace('<script src="atlas.js"></script>',()=>script(engine));
assert.equal((html.match(/<\/script>/g)||[]).length,2);
assert(!html.includes('src="atlas')&&!html.includes('127.0.0.1')&&!html.includes('/Users/'));
assert.deepEqual(new Set([...html.matchAll(/<a href="#([a-z]+)"/g)].map(match=>match[1])),new Set(Object.keys(files)));
writeFileSync('site/index.html',html);
writeFileSync('qa/roundtrip.json',JSON.stringify({files,layers,summary,htmlBr:packedSize(html),htmlSHA:sha(html)},null,2));
console.table(summary);console.log('inline HTML',Buffer.byteLength(html),packedSize(html),'br');
