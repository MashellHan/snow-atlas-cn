'use strict';

function setupViewer(){
  const dialog=byId('viewer'),stage=byId('stage'),image=byId('plate'),link=byId('sheet');
  const fingers=new Map();
  let zoom=1,dx=0,dy=0,scroll=0,previous;
  function render(){
    const scale=Math.min(stage.clientWidth/3000,stage.clientHeight/2160)*zoom;
    const maxX=Math.max(0,(3000*scale-stage.clientWidth)/2),maxY=Math.max(0,(2160*scale-stage.clientHeight)/2);
    dx=clamp(dx,-maxX,maxX);dy=clamp(dy,-maxY,maxY);
    image.style.width=3000*scale+'px';image.style.height=2160*scale+'px';
    image.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
    text('zoomLevel',Math.round(zoom*100)+'%');
    byId('smaller').disabled=zoom<=1;byId('bigger').disabled=zoom>=12;
  }
  function resetImage(){zoom=1;dx=dy=0;render();}
  function enlarge(factor,xx=0,yy=0){
    const next=clamp(zoom*factor,1,12);
    dx=xx+(dx-xx)*next/zoom;dy=yy+(dy-yy)*next/zoom;
    zoom=next;render();
  }
  function localPoint(event){
    const rect=stage.getBoundingClientRect();
    return [event.clientX-rect.left-rect.width/2,event.clientY-rect.top-rect.height/2];
  }
  function grip(){
    const [first,second]=fingers.values();
    if(!second)return first;
    return [(first[0]+second[0])/2,(first[1]+second[1])/2,Math.max(1,Math.hypot(first[0]-second[0],first[1]-second[1]))];
  }
  link.onclick=event=>{
    if(event.ctrlKey||event.metaKey||!dialog.showModal)return;
    event.preventDefault();previous=document.activeElement;scroll=window.scrollY;
    text('sheetTitle',byId('name').textContent+' · 高清图');
    byId('original').href=byId('save').href=link.href;
    image.alt=byId('sheetTitle').textContent;image.hidden=true;text('imageState','正在读取高清图…');
    document.documentElement.classList.add('locked');
    document.body.style.top=-scroll+'px';dialog.showModal();resetImage();
    image.onload=()=>{if(dialog.open){image.hidden=false;text('imageState','');render();}};
    image.onerror=()=>{if(dialog.open)text('imageState','高清图未能加载，请尝试下方「原图」或下载。');};
    image.src=link.href;
  };
  byId('dismiss').onclick=()=>dialog.close();
  dialog.onclick=event=>{
    if(event.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
  };
  dialog.onclose=()=>{
    fingers.clear();image.onload=image.onerror=null;image.removeAttribute('src');
    document.documentElement.classList.remove('locked');document.body.style.top='';
    resize();
    (previous?.isConnected&&previous!==document.body?previous:link).focus({preventScroll:true});
    window.scrollTo(0,scroll);
  };
  byId('smaller').onclick=()=>enlarge(1/1.5);byId('bigger').onclick=()=>enlarge(1.5);
  byId('recenter').onclick=resetImage;
  stage.onwheel=event=>{event.preventDefault();enlarge(Math.exp(-clamp(event.deltaY,-200,200)*.003),...localPoint(event));};
  stage.onpointerdown=event=>{
    if(fingers.size>=2)return;
    stage.setPointerCapture(event.pointerId);fingers.set(event.pointerId,localPoint(event));
  };
  stage.onpointermove=event=>{
    if(!fingers.has(event.pointerId))return;
    const before=grip();fingers.set(event.pointerId,localPoint(event));const after=grip();
    if(before[2])enlarge(after[2]/before[2],before[0],before[1]);
    dx+=after[0]-before[0];dy+=after[1]-before[1];render();
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=event=>fingers.delete(event.pointerId);
  stage.ondblclick=event=>zoom>1?resetImage():enlarge(3,...localPoint(event));
  dialog.onkeydown=event=>{
    const actions={ArrowLeft:()=>dx+=48,ArrowRight:()=>dx-=48,ArrowUp:()=>dy+=48,ArrowDown:()=>dy-=48,'+':()=>enlarge(1.5),'=':()=>enlarge(1.5),'-':()=>enlarge(1/1.5),'0':resetImage,Escape:()=>dialog.close()};
    if(Object.hasOwn(actions,event.key)){event.preventDefault();actions[event.key]();if(dialog.open)render();}
  };
  new ResizeObserver(()=>{if(dialog.open)render();}).observe(stage);
}
