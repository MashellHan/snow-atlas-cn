import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {brotliCompressSync,constants} from 'node:zlib';
import {extname} from 'node:path';

const [test,port] = process.argv.slice(2);
if(!/^[a-z0-9-]+$/.test(test)||!/^\d{4,5}$/.test(port))throw Error('Specify test and port');
mkdirSync('qa',{recursive:true});
const fast=test==='bench-wifi';
const mime={'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json','.css':'text/css','.js':'text/javascript','.ttf':'font/ttf','.woff2':'font/woff2','.csv':'text/csv; charset=utf-8'};
const expected='127.0.0.1:'+port;
const failOnce=new Set();
const server=createServer((request,response)=>{
  const close=code=>{response.writeHead(code);response.end();};
  if(request.headers.host!==expected) return close(403);
  const url=new URL(request.url,'http://'+expected),path=url.pathname;
  if(request.method==='POST'&&path==='/done'&&request.headers.origin==='http://'+expected){
    let text=''; request.on('data',data=>{if(text.length<200000)text+=data;});
    request.on('end',()=>{
      const report=JSON.parse(text);
      writeFileSync('qa/'+test+'.json',JSON.stringify(report,null,2));
      console.log('finished',test,report.result,report.errors,report.samples?.length);
      close(200);server.close();server.closeIdleConnections();
    });return;
  }
  if(request.method!=='GET') return close(405);
  if(path==='/regions.json'){
    response.writeHead(200,{'Content-Type':mime['.json']});response.end(readFileSync('geo/regions.json'));return;
  }
  if(path==='/'){
    response.writeHead(200,{'Content-Type':mime['.html'],'Cache-Control':'no-store'});
    response.end(readFileSync(test.startsWith('overview')?'overview.html':test.startsWith('verify')?'verify.html':'bench.html'));return;
  }
  const match=/^\/(?:([a-z0-9-]+)\/)?(before|base|site)\/((?:maps\/|data\/)?[a-z0-9.-]+)?$/.exec(path);
  if(!match) return close(404);
  const [,scenario,stage,name='index.html']=match,filename=stage+'/'+name;
  if(!mime[extname(name)]||!existsSync(filename))return close(404);
  if((scenario==='fail'&&(name.startsWith('data/')||name.endsWith('.svg'))||scenario==='outage'&&name.endsWith('.json'))&&!failOnce.has(path)){
    failOnce.add(path);return close(scenario==='fail'?404:503);
  }
  let body=readFileSync(filename);
  const bench=test.startsWith('bench');
  if(name==='index.html' && bench)body=Buffer.from(body.toString().replace('<head>','<head><script>parent.watch(window)</script>'));
  const packed=brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:4}});
  const delay=bench?(fast?100:180):scenario==='race'&&name.includes('wanlong.')?500:0;
  setTimeout(()=>{
    if(response.destroyed)return;
    response.writeHead(200,{'Content-Type':mime[extname(name)],'Content-Encoding':'br','Content-Length':packed.length,
      'Cache-Control':!bench&&name.startsWith('data/')?'public,max-age=31536000,immutable':'no-store',
      'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none';base-uri 'none'"});
    if(!bench) return response.end(packed);
    response.flushHeaders();
    for(let start=0;start<packed.length;start+=3200){
      const end=Math.min(start+3200,packed.length);
      setTimeout(()=>{
        if(response.destroyed)return;
        response.write(packed.subarray(start,end));if(end===packed.length)response.end();
      },end/(fast?1000:200));
    }
  },delay);
});
server.listen(+port,'127.0.0.1',()=>console.log('http://'+expected));
setTimeout(()=>{console.error('Test did not report');process.exit(1);},115000).unref();
