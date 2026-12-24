'use strict';

const fields=[['name','雪道 / 难度'],['slope','长度','米'],['width','雪带宽','米'],['angle','平均坡','°'],['peak','最大坡','°'],['delta','落差','米'],['high','起点','米'],['low','终点','米']];
let ordering='',direction=1,detailsOn=true,detailRequest;
const paired={wanlong:[[1,2],[16,17],[23,24],[31,32]],fulong:[[16,17],[26,27]],yunding:[[21,22]]};

function runRows(){
  const runs=visible.filter(item=>!isLift(item));
  const detail=scene.detail;
  const value=(item,key)=>{
    const stats=detail?.metrics[item.id];
    return ({slope:stats?.[0],width:stats?.[1],peak:stats?.[2],high:item.points[0][2],low:item.points.at(-1)[2]})[key]??item[key];
  };
  if(ordering)runs.sort((first,second)=>{
    const left=value(first,ordering),right=value(second,ordering);
    if(left==null||right==null)return Number(left==null)-Number(right==null);
    return direction*(typeof left==='string'?left.localeCompare(right,'zh-CN',{numeric:true}):left-right);
  });
  text('runCount',`${runs.length} / ${scene.count} 段`);
  byId('columns').innerHTML=fields.map(([key,title,unit])=>`<th scope="col" aria-sort="${ordering===key?direction===1?'ascending':'descending':'none'}"><button data-order="${key}">${title}${unit?`<small>${unit}</small>`:''}</button></th>`).join('')+'<th scope="col">依据</th>';
  byId('values').innerHTML=runs.map(item=>{
    const values=fields.slice(1).map(([key])=>{
      const field=value(item,key);
      if(field==null)return `<td class="na">${!detail?(scene.failed?'未载入':'…'):key==='peak'?'不足90米':'未查到'}</td>`;
      return `<td>${key==='width'?'≈':''}${field}${key==='angle'||key==='peak'?'°':''}</td>`;
    }).join('');
    return `<tr data-route="${item.id}" ${item===selected?'aria-current="true"':''}><th scope="row"><button><span>${esc(item.name)}</span><small><i class="${item.level}"></i>${levels[item.level]} · 图 ${item.index}</small></button></th>${values}<td><a href="https://www.openstreetmap.org/way/${item.id}" target="_blank" rel="noopener">线位 ↗</a></td></tr>`;
  }).join('')||'<tr><td colspan="9">没有符合条件的雪道段。<button id="resetRuns">清除筛选</button></td></tr>';
  if(byId('resetRuns'))byId('resetRuns').onclick=()=>{clearFilters();catalog();fit();};
  byId('findRun').value=byId('query').value;
  byId('difficulty').innerHTML=keys.filter(button=>!button.hidden).map(button=>`<option value="${button.dataset.key}">${button.dataset.key==='all'?'全部难度':button.textContent}</option>`).join('');
  byId('difficulty').value=filter;
  if(detail){
    const total=Object.values(detail.metrics).filter(row=>row[1]!=null).length;
    text('gaps',`本场 ${total} 段有雪带均宽估算，${scene.count-total} 段缺少可靠边界。`);
  }else if(scene.failed){
    byId('gaps').innerHTML='参数与地物未加载。<button id="retryDetails">重新加载</button>';
    byId('retryDetails').onclick=()=>loadDetails(scene);
  }else text('gaps','正在读取卫星断面与林地…');
}

async function loadDetails(target){
  if(target!==scene||target.detail)return;
  detailRequest?.abort();
  const controller=detailRequest=new AbortController();
  const timer=setTimeout(()=>controller.abort(),14000);
  target.failed=false;
  text('gaps','正在读取卫星断面与林地…');
  try{
    const response=await fetch(files[target.slug][2],{signal:controller.signal,priority:'low',cache:target.retry?'reload':'default'});
    if(!response.ok)throw Error('地物加载失败');
    const data=await response.json();
    if(target!==scene||controller!==detailRequest)return;
    if(data.slug!==target.slug||target.routes.slice(0,target.count).some(item=>!data.metrics[item.id]))throw Error('线位不匹配');
    ground.setDetail(data);
    target.detail=data;
    window.dispatchEvent(new Event('skiDetail'));
    requestDraw();
  }catch(error){
    if(target!==scene||controller!==detailRequest)return;
    target.failed=true;target.retry=true;
  }finally{clearTimeout(timer);}
  runRows();
  if(byId('notes').open)showSources();
  if(selected&&!isLift(selected))updateFacts(selected);
}

function updateFacts(item){
  const stats=scene.detail?.metrics[item.id];
  if(!byId('facts'))return;
  if(!stats){text('facts',scene.failed?'参数未载入，可在表格下方重试。':'正在读取参数…');return;}
  const [length,width,peak,good,total]=stats;
  const pair=paired[scene.slug]?.find(rows=>rows.includes(item.index));
  const sibling=pair?scene.routes[pair.find(index=>index!==item.index)-1]:null;
  byId('facts').innerHTML=`坡面长约 ${length} 米 · 最大连续坡${peak==null?'不足 90 米，未算':`约 ${peak}°`}<br>雪带均宽${width?`约 ${width} 米（${good}/${total} 个有效断面）`:'未查到可靠边界'}${sibling?`<br>同道另段：${related(sibling.id)}${scene.slug==='wanlong'&&item.index>=31?'（线位有缺口）':''}`:''}`;
}

function setupRuns(){
  byId('columns').onclick=event=>{
    const key=event.target.closest('button')?.dataset.order;
    if(!key||!scene)return;
    direction=ordering===key?-direction:key==='name'?1:-1;ordering=key;runRows();
    byId('columns').querySelector(`[data-order="${key}"]`).focus({preventScroll:true});
  };
  byId('values').onclick=event=>{
    if(event.target.closest('a'))return;
    const row=event.target.closest('[data-route]');
    if(!row||!scene)return;
    select(scene.routes.find(item=>item.id===Number(row.dataset.route)));
    if(frame.getBoundingClientRect().top<0)frame.scrollIntoView({block:'start'});
    ink.focus({preventScroll:true});
  };
  byId('findRun').oninput=event=>{byId('query').value=event.target.value;byId('query').oninput();};
  byId('difficulty').onchange=event=>keys.find(button=>button.dataset.key===event.target.value)?.click();
  byId('nature').onclick=()=>{detailsOn=!detailsOn;pressed('nature',detailsOn);requestDraw();};
  byId('methodLink').onclick=()=>byId('about').click();
}
