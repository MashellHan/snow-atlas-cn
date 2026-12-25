'use strict';

const fields=[['name','雪道 / 难度'],['slope','长度','米'],['width','宽度','（米）'],['angle','平均坡','°'],['peak','最大坡','°'],['delta','落差','米'],['high','起点','米'],['low','终点','米']];
const comparable=ref=>ref?.ids.length===1&&!/差异|末端|另有/.test(ref.scope);
function widthFor(item,detail=scene.detail){
  const ref=detail?.references?.find(row=>row.ids.includes(item.id));
  const estimate=detail?.metrics[item.id]?.[1];
  if(!comparable(ref)&&estimate!=null)return {value:estimate,label:'估算'};
  if(!ref)return {value:null,label:''};
  if(ref.scope.includes('重号'))return {value:null,label:'重号待核',ref};
  if(/另有\d+米/.test(ref.scope))return {value:null,label:'宽度不一',ref};
  if(ref.range==='局部')return {value:ref.width,label:'末端加宽',ref};
  if(ref.range==='具名分段')return {value:ref.width,label:ref.kind==='宽度'?'资料':ref.kind,ref};
  return {value:ref.width,label:ref.kind==='宽度'?'整道参考':'整道'+ref.kind,ref,wholeLength:ref.length};
}
function widthButton(item,{value,label,ref}){
  const target=ref?scene.detail.references.indexOf(ref):value==null?'missing':'satellite';
  const content=value==null?'—':`${value} 米`;
  const action=value==null?'查看缺值原因':'查看出处';
  return `<button class="refLink" data-ref="${target}" data-width-id="${item.id}" aria-controls="ref-${target}" aria-label="${esc(item.name)}，宽度${esc(label)}${value==null?'':` ${value} 米`}，${action}">${content}</button>`;
}
function widthExplanation(item){
  const [,estimate,,kept,total]=scene.detail.metrics[item.id];
  if(estimate==null){
    const why=total==null?'未取得符合条件的三期影像':total<3?`仅有 ${total} 个候选断面，不足 3 个`:`${total} 个候选断面未达到有效数量或覆盖范围要求`;
    const checks=scene.detail.widthChecks?.[item.id];
    const checked=checks?`每组至少需 ${Math.max(3,Math.ceil(total/4))} 个合格断面，跨度不低于 35%。原组和补充组分别有 ${checks[0]}、${checks[1]} 个通过单点检查，不能相加。`:'';
    return `${item.name}：暂无可对应的宽度资料。${why}，不能可靠估宽。${checked}缺数不代表窄。`;
  }
  const ref=scene.detail.references?.find(row=>row.ids.includes(item.id));
  const other=ref?`另有${ref.range}资料「${ref.name}」${ref.kind} ${ref.width} 米（${ref.scope}），不作本段宽度。`:'';
  const dates=scene.detail.widthDates?.[item.id];
  const period=dates?`本段影像：${dates.join(' / ')}。`:'';
  return `${item.name}：雪带约 ${estimate} 米，采用 ${total} 个候选断面中的 ${kept} 个。${period}${other}`;
}
function evidenceFacts(row){
  const measures=[['summit','最高海拔'],['base','场址或基地'],['start','起点海拔'],['end','终点海拔'],['drop','落差'],['length','长'],['width',row.kind],['avg','均坡'],['peak','最大坡'],['other','坡度']];
  return measures.filter(([key])=>row[key]).map(([key,label])=>`${label} ${row[key]}${['avg','peak','other'].includes(key)?row.unit:' 米'}`).join(' · ');
}
function routeById(id){
  return scene.routes.find(item=>item.id===id||item.ways?.includes(id));
}
function guideFor(item){
  return item.guide&&scene.detail?.evidence.find(row=>row.id===item.guide);
}
function evidenceNotes(){
  const rows=scene.detail?.evidence||[],trails=rows.filter(row=>row.scope!=='上山设施');
  byId('trailData').hidden=!trails.length;
  text('trailTitle',`${scene.short} · 海拔与历史参数（${trails.length} 条资料）`);
  const render=row=>{
    const numbers=[...new Set(row.ids.map(id=>routeById(id).index))];
    const name=[row.name,row.alias,row.grade].filter(Boolean).join(' · ');
    const heading=[row.scope,numbers.length?'关联图 '+numbers.join('、'):'',row.date,row.status].filter(Boolean).join(' · ');
    const facts=evidenceFacts(row);
    return `<p><small>${esc(heading)}</small><strong>${esc(name)}</strong><button data-entry="${row.id}" aria-label="查看 ${esc(row.name)} 的出处 ${row.id}">${row.id}</button>${facts?`<br>${esc(facts)}`:''}<small>${esc(row.note||'')}</small></p>`;
  };
  byId('trailList').innerHTML=trails.map(render).join('');
  byId('liftData').innerHTML=rows.filter(row=>row.scope==='上山设施').map(render).join('');
  byId('evidenceSources').innerHTML=rows.map(row=>{
    const title=esc(row.source);
    const origin=row.url?`<a href="${esc(row.url)}" target="_blank" rel="noopener">${title} ↗</a>`:title;
    return `<p id="src-${row.id}" tabindex="-1"><strong>${row.id} · ${esc(row.name)}</strong>　${origin}<br>${esc(row.date)} · ${esc(row.status)}</p>`;
  }).join('');
}
function widthNotes(){
  evidenceNotes();
  const records=scene.detail?.references||[],notes=byId('widthNotes');
  notes.hidden=!records.length;
  if(!records.length){text('widthList','');return;}
  text('widthTitle',`${scene.short} · ${records.length} 条宽度资料与出处`);
  const source='https://github.com/alanxuyiyao-hash/skivista/blob/73051b7fdcd46f9f510e81c97688155b844f66e9/data/trails_lifts.json#L';
  byId('widthList').innerHTML='<p>按道名或编号关联，不代表同一起止点。改编图列水平长度；其他资料的长度口径未必一致。均非本站实测。</p>'+records.map((record,index)=>{
    const {name,width,kind,length,drop,scope,range,source:line,link,season}=record;
    const entry=scene.detail.evidence.find(row=>row.id===line);
    const evidence=entry?`<a href="${esc(link)}" target="_blank" rel="noopener">${line} · ${esc(entry.source)} ↗</a>`:line?`<a href="${source}${Number(line)}" target="_blank" rel="noopener">Skivista 转述 ↗</a> · <a href="${esc(link)}" target="_blank" rel="noopener">所引资料（未核）↗</a>`:'用户提供的改编图 · 非官方';
    return `<p id="ref-${index}" tabindex="-1"><strong>${esc(name)}　${esc(kind)} ${width} 米</strong> · ${esc(range)}${length?` · ${line?'长':'水平长'} ${+length} 米`:''}${drop?` · 落差 ${+drop} 米`:''}<br>${esc(scope)} · ${esc(season)} · ${evidence}</p>`;
  }).join('')+'<a href="widths.csv" download>下载各场宽度资料</a>';
}
let ordering='',direction=1,detailsOn=true,detailRequest;
const paired={wanlong:[[16,17],[23,24],[31,32]],fulong:[[16,17],[26,27]],yunding:[[21,22]]};
const guideFields={slope:'length',angle:'avg',peak:'peak'};

function listedRuns(){
  const rank=item=>/连接[道路]|\bconnect(?:ing)?\b/i.test(item.name)?2:item.name.startsWith('未命名雪道')?1:0;
  return visible.filter(item=>!isLift(item)).sort((first,second)=>rank(first)-rank(second));
}

function runName(item){
  return `<span style="color:${colors[item.level]}">${esc(item.name)}</span>`;
}

function measure(value,maximum){
  if(!Number.isFinite(value)||!maximum)return '';
  return `<span class="measure" aria-hidden="true" style="--share:${value/maximum}"></span>`;
}

function runRows(){
  const runs=listedRuns();
  const all=scene.routes.slice(0,scene.count);
  const detail=scene.detail;
  const widths=new Map(all.map(item=>[item.id,widthFor(item,detail)]));
  const value=(item,key)=>{
    const stats=detail?.metrics[item.id];
    if(key==='width')return widths.get(item.id).value;
    if(item.guide&&guideFields[key])return detail?Number(guideFor(item)[guideFields[key]]):null;
    return ({slope:stats?.[0],peak:stats?.[2],high:item.points[0][2],low:item.points.at(-1)[2]})[key]??item[key];
  };
  const maxima=Object.fromEntries(['slope','width','angle','peak','delta'].map(key=>[key,Math.max(...all.map(item=>value(item,key)??0))]));
  if(ordering)runs.sort((first,second)=>{
    const left=value(first,ordering),right=value(second,ordering);
    if(left==null||right==null)return Number(left==null)-Number(right==null);
    return direction*(typeof left==='string'?left.localeCompare(right,'zh-CN',{numeric:true}):left-right);
  });
  text('runCount',`${runs.length} / ${scene.count} 段`);
  byId('columns').innerHTML=fields.map(([key,title,unit])=>`<th scope="col" aria-sort="${ordering===key?direction===1?'ascending':'descending':'none'}"><button data-order="${key}">${title}${unit?`<small>${unit}</small>`:''}</button></th>`).join('');
  byId('values').innerHTML=runs.map(item=>{
    const width=widths.get(item.id);
    const values=fields.slice(1).map(([key])=>{
      const field=value(item,key);
      const bar=measure(field,maxima[key]);
      if(key==='width'){
        const number=field==null?'—':`${width.ref?'':'≈'}${field}`;
        const scope=field==null?width.label||'暂无宽度':`${width.label} ${field} 米`;
        return `<td class="widthCell${field==null?' na':''}" aria-label="${esc(scope)}">${number}${bar}</td>`;
      }
      if(field==null){
        const why=!detail?(scene.failed?'未载入':'载入中'):key==='peak'?'不足90米':'未查到';
        return `<td class="na" aria-label="${why}">${detail?'—':why}</td>`;
      }
      const number=`${field}${key==='angle'||key==='peak'?'°':''}`;
      const source=item.guide&&guideFields[key]?` aria-label="图列 ${number}"`:'';
      return `<td${source}>${number}${bar}</td>`;
    }).join('');
    return `<tr data-route="${item.id}" ${item===selected?'aria-current="true"':''}><th scope="row"><button>${runName(item)}<small><i class="${item.level}"></i>${levels[item.level]}</small></button></th>${values}</tr>`;
  }).join('')||`<tr><td colspan="${fields.length}">没有符合条件的雪道段。<button id="resetRuns">清除筛选</button></td></tr>`;
  if(byId('resetRuns'))byId('resetRuns').onclick=()=>{clearFilters();catalog();fit();};
  byId('findRun').value=byId('query').value;
  byId('difficulty').innerHTML=keys.filter(button=>!button.hidden).map(button=>`<option value="${button.dataset.key}">${button.dataset.key==='all'?'全部难度':button.textContent}</option>`).join('');
  byId('difficulty').value=filter;
  if(detail){
    const total=runs.filter(item=>widths.get(item.id).value!=null).length;
    text('gaps',`当前 ${total} / ${runs.length} 段有宽度数据`);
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
  widthNotes();runRows();
  if(byId('notes').open)showSources();
  if(selected&&!isLift(selected))updateFacts(selected);
}

function updateFacts(item){
  const stats=scene.detail?.metrics[item.id];
  if(!byId('facts'))return;
  if(!stats){text('facts',scene.failed?'参数未载入，可在表格下方重试。':'正在读取参数…');return;}
  const [length,,peak]=stats;
  const width=widthFor(item);
  const pair=paired[scene.slug]?.find(rows=>rows.includes(item.index));
  const sibling=pair?scene.routes.find(route=>route.index!==item.index&&pair.includes(route.index)):null;
  const heights=item.points.map(point=>point[2]);
  const guide=guideFor(item);
  const fields=[['坡面长',length,guide?'估算':''],['最大连续坡',peak,'90 米','°'],['宽度',width.value,width.label],['沿线最高',Math.max(...heights)],['沿线最低',Math.min(...heights)]];
  const rows=fields.map(([label,value,note,unit=' 米'])=>{
    const display=label==='宽度'?widthButton(item,width):value==null?'—':value.toLocaleString('en-US')+unit;
    return `<div><dt>${label}${note?`<small>${esc(note)}</small>`:''}</dt><dd>${display}</dd></div>`;
  });
  const source=guide?`<p>全景图（${esc(guide.date)}）：坡道长 ${+guide.length} 米，均坡 ${+guide.avg}°，最大坡 ${+guide.peak}°。图列最高海拔与剖面不符，剖面为估算。</p>`:'';
  byId('facts').innerHTML=`${source}<dl>${rows.join('')}</dl>${sibling?`<p>同道另段：${related(sibling.id)}${scene.slug==='wanlong'&&item.index>=31?'（线位有缺口）':''}</p>`:''}`;
}

function clearWidthContext(){
  byId('backToRun')?.remove();
  byId('ref-missing').hidden=true;
  text('ref-missing','');
  text('sampleContext','');
}

function showReference(ref,record){
  clearWidthContext();
  const kind=ref.dataset.ref;
  if(kind==='missing'||kind==='satellite'){
    const item=scene.routes.find(route=>route.id===Number(ref.dataset.widthId));
    text(kind==='missing'?'ref-missing':'sampleContext',widthExplanation(item));
    record.hidden=false;
  }
  byId('notes').open=true;showSources();
  const back=document.createElement('button');back.id='backToRun';back.textContent=ref.dataset.entry?'返回资料':'返回雪道详情';
  back.onclick=()=>{
    const target=ref.isConnected?ref:byId('findRun');
    byId('notes').open=false;clearWidthContext();
    target.focus({preventScroll:true});target.scrollIntoView({block:'center',inline:'nearest'});
  };
  record.append(back);record.focus({preventScroll:true});record.scrollIntoView({block:'center'});
}

function setupRuns(){
  for(const key of ['trailList','liftData'])byId(key).onclick=event=>{
    const ref=event.target.closest('[data-entry]');
    if(ref)showReference(ref,byId('src-'+ref.dataset.entry));
  };
  byId('columns').onclick=event=>{
    const key=event.target.closest('th')?.querySelector('button')?.dataset.order;
    if(!key||!scene)return;
    direction=ordering===key?-direction:key==='name'?1:-1;ordering=key;runRows();
    byId('columns').querySelector(`[data-order="${key}"]`).focus({preventScroll:true});
  };
  byId('inspect').onclick=event=>{
    const ref=event.target.closest('[data-ref]');
    if(ref)showReference(ref,byId('ref-'+ref.dataset.ref));
  };
  byId('values').onclick=event=>{
    if(event.target.closest('.widthCell'))return;
    const row=event.target.closest('[data-route]');
    if(!row||!scene)return;
    select(routeById(Number(row.dataset.route)));
    const target=matchMedia('(max-width:850px)').matches?byId('inspect'):ink;
    target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
  };
  byId('findRun').oninput=event=>{byId('query').value=event.target.value;byId('query').oninput();};
  byId('difficulty').onchange=event=>keys.find(button=>button.dataset.key===event.target.value)?.click();
  byId('nature').onclick=()=>{detailsOn=!detailsOn;pressed('nature',detailsOn);requestDraw();};
}
