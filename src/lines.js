'use strict';

const finishedLines=[
  {resort:'wanlong',id:1353185032,label:'滑长龙道全程'},
  {resort:'xueruyi',id:1313133090,label:'滑 A1'},
  {resort:'jikepulin',id:1127891890,label:'滑望泉道'},
  {resort:'huaibei',id:761204310,label:'滑 6 号道'},
  {resort:'huaibei',id:761204314,label:'滑 10 号道',path:'huaibei-10'},
  {resort:'alpine',id:746140127,label:'滑海陀穿越选段'}
];

function lineFor(slug,selection,routes){
  const line=finishedLines.find(candidate=>candidate.resort===slug&&routes.some(item=>
    item.level!=='lift'&&item.id===candidate.id&&(!selection||selection===item)));
  return line?{label:line.label,href:`../lines/${line.path||slug}/#atlas`}:null;
}

function showLine(line){
  const link=byId('ride');
  link.hidden=!line;
  if(line){
    const base=/\/chongli\/(index\.html)?$/.test(location.pathname)?location.href:'https://mxhan.com/ski/chongli/';
    link.href=new URL(line.href,base);
  }else link.removeAttribute('href');
  link.textContent=line?.label||'';
}

function saveMap(event){
  if(!scene||event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const opener=event.target.closest('#ride[href],#rideHere[href]');
  if(!opener)return;
  const skiReturn={slug:scene.slug,id:selected?.id,query:byId('query').value,filter,ordering,direction,showLifts,labels,detailsOn,
    camera,width,height,scrollY,list:byId('catalog').scrollTop,detail:byId('inspect').scrollTop,focus:opener.id};
  history.replaceState({...history.state,skiReturn},'');
}

function restoreMap(saved){
  byId('query').value=saved.query;
  if(keys.some(key=>key.dataset.key===saved.filter))filter=saved.filter;
  ordering=saved.ordering;direction=saved.direction;labels=saved.labels;showLifts=saved.showLifts;
  detailsOn=saved.detailsOn;pressed('nature',detailsOn);
  selected=scene.routes.find(route=>route.id===saved.id)||null;
  mode(saved.camera.flat,saved.camera.spatial);catalog();
  if(saved.width===width&&saved.height===height&&!!saved.camera.spatial===!!camera.spatial)Object.assign(camera,saved.camera);
  camera.rotate=!camera.flat&&saved.camera.rotate===true;
  pressed('drag',camera.rotate);orientation();requestDraw();
  byId(saved.focus)?.focus({preventScroll:true});
  restorePosition(saved);
}

function restorePosition(saved){
  byId('catalog').scrollTop=saved.list;byId('inspect').scrollTop=saved.detail;
  window.scrollTo(0,saved.scrollY);
}

function takeMap(){
  const saved=history.state?.skiReturn;
  if(saved)history.replaceState({...history.state,skiReturn:null},'');
  return saved?.slug===scene?.slug?saved:null;
}
