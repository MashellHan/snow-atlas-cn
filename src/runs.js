'use strict';

const fields=[['name','雪道 / 难度'],['slope','长度','米'],['width','宽度','（米）'],['angle','平均坡','°'],['peak','最大坡','°'],['delta','落差','米'],['high','起点','米'],['low','终点','米']];
const comparable=ref=>ref?.ids.length===1&&!/差异|末端|另有/.test(ref.scope);
function widthFor(item,detail=scene.detail){
  const ref=detail?.references?.find(row=>row.ids.includes(item.id));
  const estimate=detail?.metrics[item.id]?.[1];
  const aligned=comparable(ref);
  if(!aligned&&estimate!=null)return {value:estimate,label:'估算'};
  if(!ref)return {value:null,label:''};
  if(aligned&&!ref.scope.startsWith('整道'))return {value:ref.width,label:ref.kind==='宽度'?'资料':ref.kind,ref};
  if(ref.scope.includes('重号'))return {value:null,label:'重号待核',ref};
  if(/另有\d+米/.test(ref.scope))return {value:null,label:'宽度不一',ref};
  if(ref.kind==='局部加宽至')return {value:ref.width,label:'末端加宽',ref};
  return {value:ref.width,label:ref.kind==='宽度'?'整道参考':'整道'+ref.kind,ref,wholeLength:ref.length};
}
function evidenceFacts(row){
  const measures=[['summit','最高海拔'],['base','场址或基地'],['start','起点海拔'],['end','终点海拔'],['drop','落差'],['length','长'],['width',row.kind],['avg','均坡'],['peak','最大坡'],['other','坡度']];
  return measures.filter(([key])=>row[key]).map(([key,label])=>`${label} ${row[key]}${['avg','peak','other'].includes(key)?row.unit:' 米'}`).join(' · ');
}
function evidenceNotes(){
  const rows=scene.detail?.evidence||[],trails=rows.filter(row=>row.scope!=='上山设施');
  byId('trailData').hidden=!trails.length;
  text('trailTitle',`${scene.short} · 海拔与历史参数（${trails.length} 条资料）`);
  const render=row=>{
    const numbers=row.ids.map(id=>scene.routes.find(item=>item.id===id).index);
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
    const {name,width,kind,length,drop,scope,source:line,link,season}=record;
    const entry=scene.detail.evidence.find(row=>row.id===line);
    const evidence=entry?`<a href="${esc(link)}" target="_blank" rel="noopener">${line} · ${esc(entry.source)} ↗</a>`:line?`<a href="${source}${Number(line)}" target="_blank" rel="noopener">Skivista 转述 ↗</a> · <a href="${esc(link)}" target="_blank" rel="noopener">所引资料（未核）↗</a>`:'用户提供的改编图 · 非官方';
    return `<p id="ref-${index}" tabindex="-1"><strong>${esc(name)}　${esc(kind)} ${width} 米</strong>${length?` · 长 ${+length} 米`:''}${drop?` · 落差 ${+drop} 米`:''}<br>${esc(scope)} · ${esc(season)} · ${evidence}</p>`;
  }).join('')+'<a href="widths.csv" download>下载各场宽度资料</a>';
}
let ordering='',direction=1,detailsOn=true,detailRequest;
const paired={wanlong:[[1,2],[16,17],[23,24],[31,32]],fulong:[[16,17],[26,27]],yunding:[[21,22]]};

function runRows(){
  const runs=visible.filter(item=>!isLift(item));
  const detail=scene.detail;
  const widths=new Map(runs.map(item=>[item.id,widthFor(item,detail)]));
  const value=(item,key)=>{
    const stats=detail?.metrics[item.id];
    if(key==='width')return widths.get(item.id).value;
    return ({slope:stats?.[0],peak:stats?.[2],high:item.points[0][2],low:item.points.at(-1)[2]})[key]??item[key];
  };
  if(ordering)runs.sort((first,second)=>{
    const left=value(first,ordering),right=value(second,ordering);
    if(left==null||right==null)return Number(left==null)-Number(right==null);
    return direction*(typeof left==='string'?left.localeCompare(right,'zh-CN',{numeric:true}):left-right);
  });
  text('runCount',`${runs.length} / ${scene.count} 段`);
  byId('columns').innerHTML=fields.map(([key,title,unit])=>`<th scope="col" aria-sort="${ordering===key?direction===1?'ascending':'descending':'none'}"><button data-order="${key}">${title}${unit?`<small>${unit}</small>`:''}</button></th>`).join('');
  byId('values').innerHTML=runs.map(item=>{
    const {ref,label,wholeLength}=widths.get(item.id);
    const values=fields.slice(1).map(([key])=>{
      const field=value(item,key);
      if(key==='slope'&&wholeLength)return `<td aria-label="图段 ${field} 米，整道 ${+wholeLength} 米">${field}<small>整道${+wholeLength}</small></td>`;
      if(key==='width'&&(ref||field!=null)){
        const index=ref?detail.references.indexOf(ref):'satellite';
        return `<td><button class="refLink" data-ref="${index}" aria-controls="ref-${index}" aria-label="${esc(item.name)}，${esc(label)}${field==null?'':` ${field} 米`}，查看出处">${ref?'':'≈'}${field??''}<small>${esc(label)}</small></button></td>`;
      }
      if(field==null){
        const why=!detail?(scene.failed?'未载入':'载入中'):key==='peak'?'不足90米':'未查到';
        return `<td class="na" title="${why}">${why==='未查到'?'<span aria-label="未查到" role="img">—</span>':why}</td>`;
      }
      return `<td>${field}${key==='angle'||key==='peak'?'°':''}</td>`;
    }).join('');
    return `<tr data-route="${item.id}" ${item===selected?'aria-current="true"':''}><th scope="row"><button><span>${esc(item.name)}</span><small><i class="${item.level}"></i>${levels[item.level]}</small></button></th>${values}</tr>`;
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
  const {value:width,label:widthNote}=widthFor(item);
  const pair=paired[scene.slug]?.find(rows=>rows.includes(item.index));
  const sibling=pair?scene.routes[pair.find(index=>index!==item.index)-1]:null;
  const heights=item.points.map(point=>point[2]);
  const fields=[['坡面长',length],['最大连续坡',peak,'90 米','°'],['宽度',width,widthNote],['沿线最高',Math.max(...heights)],['沿线最低',Math.min(...heights)]];
  const rows=fields.map(([label,value,note,unit=' 米'])=>`<div><dt>${label}${note?`<small>${esc(note)}</small>`:''}</dt><dd>${value==null?'—':value.toLocaleString('en-US')+unit}</dd></div>`);
  byId('facts').innerHTML=`<dl>${rows.join('')}</dl>${sibling?`<p>同道另段：${related(sibling.id)}${scene.slug==='wanlong'&&item.index>=31?'（线位有缺口）':''}</p>`:''}`;
}

function showReference(ref,record){
  byId('notes').open=true;showSources();
  byId('backToRun')?.remove();
  const back=document.createElement('button');back.id='backToRun';back.textContent=ref.dataset.entry?'返回资料':'返回参数表';
  back.onclick=()=>{
    const target=ref.isConnected?ref:byId('findRun');
    byId('notes').open=false;back.remove();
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
    const key=event.target.closest('button')?.dataset.order;
    if(!key||!scene)return;
    direction=ordering===key?-direction:key==='name'?1:-1;ordering=key;runRows();
    byId('columns').querySelector(`[data-order="${key}"]`).focus({preventScroll:true});
  };
  byId('values').onclick=event=>{
    const ref=event.target.closest('[data-ref]');
    if(ref)return showReference(ref,byId('ref-'+ref.dataset.ref));
    const row=event.target.closest('[data-route]');
    if(!row||!scene)return;
    select(scene.routes.find(item=>item.id===Number(row.dataset.route)));
    const target=matchMedia('(max-width:850px)').matches?byId('inspect'):ink;
    target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
  };
  byId('findRun').oninput=event=>{byId('query').value=event.target.value;byId('query').oninput();};
  byId('difficulty').onchange=event=>keys.find(button=>button.dataset.key===event.target.value)?.click();
  byId('nature').onclick=()=>{detailsOn=!detailsOn;pressed('nature',detailsOn);requestDraw();};
}
