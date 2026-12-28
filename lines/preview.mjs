import {createServer} from 'node:http';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../qa/',import.meta.url));
const port=Number(process.argv[2]||18946);
const host=`127.0.0.1:${port}`;
const dest=`${root}report-${port}`;
mkdirSync(dest);
const server=createServer(async(request,response)=>{
  const finish=(status,body='',type='text/html')=>{response.writeHead(status,{'content-type':type+'; charset=utf-8','cache-control':'no-cache'});response.end(body)};
  if(request.headers.host!==host)return finish(403);
  const path=request.url.replace(/\/$/,'/index.html');
  if(request.method==='GET'){
    if(path==='/index.html')return finish(200,readFileSync(new URL('verify.html',import.meta.url)));
    if(path==='/favicon.ico')return finish(204);
    const atlas=/^\/chongli\/(index\.html|(?:data|maps)\/[a-z0-9.-]+\.json|skier-v1\.(?:png|svg))$/.exec(path);
    if(atlas){
      const file=new URL('../site/'+atlas[1],import.meta.url);
      if(!existsSync(file))return finish(404);
      const type={html:'text/html',json:'application/json',png:'image/png',svg:'image/svg+xml'}[path.split('.').pop()];
      return finish(200,readFileSync(file),type);
    }
    if(!/^\/lines\/(?:(?:wanlong|xueruyi|jikepulin|huaibei|huaibei-10|alpine)\/)?index\.html$/.test(path))return finish(404);
    const source=readFileSync(root+path,'utf8');
    return finish(200,source.replace('<head>','<head><script>if(parent!==window&&parent.watch)parent.watch(window)</script>').replace('boot().catch','window.testReady=boot().catch'));
  }
  if(request.method!=='POST'||request.headers.origin!=='http://'+host)return finish(403);
  let body='';
  for await (const chunk of request){body+=chunk;if(body.length>5000000)return finish(413)}
  if(path==='/done'){
    const report=JSON.parse(body);
    writeFileSync(`${dest}/result.json`,JSON.stringify(report,null,2));
    process.exitCode=report.errors.length||report.results.length!==12||report.returns.length!==12||report.descent?.length!==2?1:0;
    console.log(report);finish(200);server.close();server.closeIdleConnections();return;
  }
  if(!/^\/frame\/(wanlong|xueruyi|jikepulin|huaibei|huaibei-10|alpine)-(1440|390)-(start|middle|end|turn|woods|split|cable|cliff|entry|merge|station|wall|runout|apron)-(day|night)\.jpg$/.test(path))return finish(400);
  writeFileSync(dest+'/'+path.slice(7),Buffer.from(body,'base64'));finish(200);
});
server.listen(port,'127.0.0.1',()=>console.log('http://'+host));
setTimeout(()=>{console.error('验收未提交');process.exit(1)},240000).unref();
