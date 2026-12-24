const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const mix=(start,end,fraction)=>start+(end-start)*fraction;
function hash(value){
  let seed=Math.imul(value+121,0x9e3779b1);
  seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
  return ((seed^(seed>>>16))>>>0)/4294967296;
}

export function pathFor(route){
  const points=route.points.filter((point,index,list)=>!index||point[0]!==list[index-1][0]||point[1]!==list[index-1][1]);
  const distances=[0];
  for(let index=1;index<points.length;index++){
    const [east,south]=points[index],previous=points[index-1];
    distances.push(distances.at(-1)+Math.hypot(east-previous[0],south-previous[1]));
  }
  const length=distances.at(-1);
  if(!length||route.level==='lift')throw Error('需要一条雪道');
  function sample(at){
    const position=clamp(at,0,length);
    let index=1,end=distances.length-1;
    while(index<end){
      const mid=(index+end)>>1;
      if(distances[mid]<position)index=mid+1;else end=mid;
    }
    const fraction=(position-distances[index-1])/(distances[index]-distances[index-1]);
    return points[index-1].map((value,axis)=>mix(value,points[index][axis],fraction));
  }
  return {points,length,sample};
}

export function terrain(scene){
  const {grid,mid,step,size}=scene;
  const west=mid[0]-(size-1)*step/2,north=mid[1]-(size-1)*step/2;
  function elevation(east,south){
    const col=clamp((east-west)/step,0,size-1.00001),row=clamp((south-north)/step,0,size-1.00001);
    const index=(row|0)*size+(col|0),weight=col-(col|0);
    return mix(mix(grid[index],grid[index+1],weight),mix(grid[index+size],grid[index+size+1],weight),row-(row|0));
  }
  return {west,north,step,size,elevation};
}

export function viewpoint(path,land,at){
  const [east,south,profile]=path.sample(at);
  const before=path.sample(at-16),after=path.sample(at+26);
  const near=path.sample(at-5),ahead=path.sample(at+12);
  const dx=after[0]-before[0]+1.5*(ahead[0]-near[0]);
  const dy=after[1]-before[1]+1.5*(ahead[1]-near[1]);
  const grade=(land.elevation(...before)-land.elevation(...after))/Math.max(1,Math.min(path.length,at+26)-Math.max(0,at-16));
  return {position:at,east,south,profile,eye:land.elevation(east,south)+1.78,yaw:Math.atan2(dy,dx),slope:clamp(grade,-.09,.58),speed:0,yawRate:0};
}

const angleDelta=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
export function advance(path,land,previous,elapsed,reduced){
  const seconds=clamp(elapsed,0,.05);
  if(!seconds)return previous;
  const ahead=viewpoint(path,land,Math.min(path.length,previous.position+12));
  const turn=Math.abs(angleDelta(ahead.yaw-previous.yaw));
  const cruise=(reduced?2.2:4.6)/Math.max(1,turn*2.7);
  const change=1.4*seconds,brakingSpeed=Math.sqrt(2.8*(path.length-previous.position));
  const target=Math.min(cruise,Math.max(0,brakingSpeed-change));
  const speed=previous.speed+clamp(target-previous.speed,-change,change);
  const position=brakingSpeed<=change?path.length:Math.min(path.length,previous.position+(previous.speed+speed)*seconds*.5);
  const view=viewpoint(path,land,position);
  const limit=reduced ? .1 : .2,rate=clamp(angleDelta(view.yaw-previous.yaw)*2.4,-limit,limit);
  const yawRate=previous.yawRate+clamp(rate-previous.yawRate,-.44*seconds,.44*seconds);
  const tilt=clamp((view.slope-previous.slope)*1.7,-.075,.075);
  return {...view,speed,yawRate,yaw:previous.yaw+yawRate*seconds,slope:previous.slope+tilt*seconds};
}

function corridor(path,land){
  const stride=land.step/6,side=land.size*6;
  const nearest=new Uint16Array(side*side),distance=new Float32Array(nearest.length).fill(900);
  const segments=[null];
  for(let index=1;index<path.points.length;index++){
    const [east,south]=path.points[index-1],next=path.points[index];
    const dx=next[0]-east,dy=next[1]-south,length=Math.hypot(dx,dy);
    segments.push({east,south,dx:dx/length,dy:dy/length,length});
    const left=Math.floor((east-land.west-30)/stride),top=Math.floor((south-land.north-30)/stride);
    const span=Math.ceil((60+length)/stride);
    for(let row=Math.max(0,top);row<=Math.min(side-1,top+span);row++){
      for(let col=Math.max(0,left);col<=Math.min(side-1,left+span);col++){
        const offset=row*side+col,ax=land.west+(col+.5)*stride-east,ay=land.north+(row+.5)*stride-south;
        const amount=clamp((ax*dx+ay*dy)/(length*length),0,1);
        const squared=(ax-dx*amount)**2+(ay-dy*amount)**2;
        if(squared<distance[offset]){distance[offset]=squared;nearest[offset]=index;}
      }
    }
  }
  return (east,south)=>{
    const segment=segments[nearest[Math.floor((south-land.north)/stride)*side+Math.floor((east-land.west)/stride)]];
    if(!segment)return 32;
    const ax=east-segment.east,ay=south-segment.south;
    const along=clamp(ax*segment.dx+ay*segment.dy,0,segment.length);
    return Math.sqrt((ax-along*segment.dx)**2+(ay-along*segment.dy)**2);
  };
}

function sky(brush,width,height,horizon,yaw,focal){
  const gradient=brush.createLinearGradient(0,0,0,Math.max(1,horizon+height*.14));
  for(const [stop,color] of [[0,'#839cba'],[.36,'#f2d9bb'],[.63,'#ffbf77'],[.76,'#f79268'],[.85,'#c89595'],[1,'#8795ad']])gradient.addColorStop(stop,color);
  brush.fillStyle=gradient;brush.fillRect(0,0,width,height);
  const sunX=width*.5+Math.tan(.32-yaw)*focal,sunY=horizon-height*.05;
  if(Math.cos(.32-yaw)>0){
    const halo=brush.createRadialGradient(sunX,sunY,0,sunX,sunY,height*.32);
    for(const [stop,color] of [[0,'#fffef1'],[.055,'#fff9d9'],[.065,'#ffdf92ab'],[.45,'#ffd88c51'],[1,'#ffdf9200']])halo.addColorStop(stop,color);
    brush.fillStyle=halo;brush.fillRect(0,0,width,height);
  }
  for(let ridge=0;ridge<6;ridge++){
    brush.beginPath();brush.moveTo(0,height);
    for(let col=0;col<=width+2;col+=2){
      const angle=yaw+Math.atan((col-width*.5)/focal)+ridge*4;
      let wave=0;
      for(let band=0;band<7;band++)wave+=Math.sin(angle*(7<<band)+ridge*band)*(.56**band);
      brush.lineTo(col,horizon+height*(.02+.034*ridge+wave*(.009+.0045*ridge)));
    }
    const mist=brush.createLinearGradient(0,horizon+height*.025*ridge,0,horizon+height*(.135+.04*ridge));
    mist.addColorStop(0,['#b3989c','#8d8798','#707a93','#586b86','#384e6a','#2c425d'][ridge]);
    mist.addColorStop(1,'#b8b4be');brush.fillStyle=mist;brush.lineTo(width,height);brush.fill();
  }
}

function frost(seed){
  const sprite=document.createElement('canvas');sprite.width=168;sprite.height=336;
  const brush=sprite.getContext('2d');brush.lineCap='round';
  const line=(start,top,end,bottom,weight,color)=>{
    brush.beginPath();brush.moveTo(start,top);brush.lineTo(end,bottom);brush.lineWidth=weight;brush.strokeStyle=color;brush.stroke();
  };
  line(84,335,84,30,5,'#313747');
  let step=seed*9000;
  const random=()=>hash(++step);
  for(let level=0;level<116;level++){
    const top=285-level*2.37,side=level%2?1:-1;
    const span=side*(6+top*(.13+.11*random()))*(.6+random()*.53);
    const droop=(7+top*.092)*(.4+random());
    line(84,top,84+span,top+droop,3,'#314155');
    for(let twig=0;twig<25;twig++){
      const amount=random(),left=84+span*amount,base=top+droop*amount;
      const end=left+side*(random()-.25)*(4+top*.035),tip=base-3-random()*9;
      line(left,base+4,end,tip+5,3+random()*3,amount<.45?'#233a50':'#47596e');
      line(left,base,end,tip,1.5+random()*3,random()<.2?'#fbebe0':side>0?'#cdd5e5':'#95abc4');
    }
  }
  return sprite;
}

let sprites;
export function stands(land,mask){
  const trees=[];
  if(!mask)return trees;
  for(let index=0;index<mask.length;index++){
    if(!mask[index])continue;
    const east=land.west+(index%land.size)*land.step,south=land.north+Math.floor(index/land.size)*land.step;
    trees.push({east,south,seed:index,base:land.elevation(east,south)});
  }
  return trees;
}

function painter(canvas,land,ground){
  const brush=canvas.getContext('2d',{alpha:false});
  const layer=document.createElement('canvas'),snow=layer.getContext('2d');
  let field,pixels,depth,trees=[],mask,trail,across,background;
  return (path,camera,turn,look,budget)=>{
    const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(budget/Math.max(1,canvas.clientWidth*canvas.clientHeight)));
    const width=Math.max(2,Math.round(canvas.clientWidth*scale)),height=Math.max(2,Math.round(canvas.clientHeight*scale));
    if(!field||canvas.width!==width||canvas.height!==height){
      canvas.width=layer.width=width;canvas.height=layer.height=height;
      field=snow.createImageData(width,height);pixels=new Uint32Array(field.data.buffer);depth=new Float32Array(width*height);
      background=null;
    }
    if(mask!==ground.forest){mask=ground.forest;trees=stands(land,mask);}
    if(path!==trail){trail=path;across=corridor(path,land);}
    const {east,south,eye,yaw,slope}=camera;
    const angle=yaw+turn,forwardX=Math.cos(angle),forwardY=Math.sin(angle);
    const focal=Math.max(width*.76,height*.72);
    const horizon=height*clamp(.43-slope*focal/height*.58,.115,.55)+look*height;
    if(!background||Math.abs(background.yaw-angle)>.001||Math.abs(background.horizon-horizon)>.5){
      const image=background?.image||document.createElement('canvas');
      if(!background){image.width=width;image.height=height;}
      sky(image.getContext('2d'),width,height,horizon,angle,focal);background={image,yaw:angle,horizon};
    }
    brush.drawImage(background.image,0,0);pixels.fill(0);depth.fill(3000);
    const extent=(land.size-1)*land.step;
    for(let col=0;col<width;col++){
      const ray=(col-width*.5)/focal,dx=forwardX-forwardY*ray,dy=forwardY+forwardX*ray;
      let ceiling=height;
      for(let range=.85;range<1950&&ceiling>0;range+=.105+range*.029){
        const xx=east+range*dx,yy=south+range*dy;
        const ax=xx-land.west,ay=yy-land.north;
        if(ax<0||ay<0||ax>=extent||ay>=extent)break;
        const altitude=land.elevation(xx,yy);
        const row=Math.max(0,Math.round(horizon+(eye-altitude)*focal/range));
        if(row>=ceiling)continue;
        const offset=Math.round(ay/land.step)*land.size+Math.round(ax/land.step);
        const edge=across(xx,yy),outside=clamp((edge-11)/5,0,1);
        const woods=mask?.[offset]||0;
        const fog=Math.min(1,range/850),light=ground.light[offset];
        const ripple=Math.sin(xx*.27+yy*.14)*Math.sin(yy*.073+xx*.07);
        const drift=outside*(32+woods*54+23*ripple)+light*48+(1-outside)*ripple*5;
        const glow=clamp(.58+ray-forwardY*.25,0,1)*(1-fog);
        const red=mix(202+glow*40-drift,101,fog),green=mix(217+glow*13-drift*.9,119,fog),blue=mix(238-glow*9-drift*.69,148,fog);
        const cord=range<40&&edge<12?Math.cos(edge*57)*4*(1-range/40):0;
        const trailMark=range<85&&edge<11?Math.abs(edge+.9*Math.sin((xx+yy)*.16)-4):10;
        const track=trailMark<.24?(trailMark<.13?-10:6)*(1-range/85):0;
        const alpha=range>1250?Math.max(0,255*(1950-range)/700):255;
        while(ceiling>row){
          const index=(--ceiling)*width+col;
          const grain=cord+track+(hash(index)-.5)*(range<70?11:4);
          pixels[index]=(alpha<<24)|((blue+grain)<<16)|((green+grain)<<8)|(red+grain);
          depth[index]=range;
        }
      }
    }
    snow.putImageData(field,0,0);brush.drawImage(layer,0,0);
    sprites??=Array.from({length:9},(_,index)=>frost(index));
    const visible=[];
    for(const tree of trees){
      const dx=tree.east-east,dy=tree.south-south,range=dx*forwardX+dy*forwardY;
      if(range<=1||range>950)continue;
      const lateral=dy*forwardX-dx*forwardY;
      if(Math.abs(lateral)>range*width/(2*focal)+16)continue;
      const count=range<255?6:range<540?3:1;
      for(let child=0;child<count;child++){
        const seed=tree.seed*13+child;
        const shiftX=child?hash(seed)*10-5:0,shiftY=child?hash(seed+3)*10-5:0;
        const forward=range+shiftX*forwardX+shiftY*forwardY,side=lateral+shiftY*forwardX-shiftX*forwardY;
        if(forward<2)continue;
        const left=width*.5+side*focal/forward;
        const base=child?land.elevation(east+forward*forwardX-side*forwardY,south+forward*forwardY+side*forwardX):tree.base;
        const foot=horizon+(eye-base)*focal/forward;
        const span=(8+hash(seed+5)*13)*focal/forward;
        if(foot<0||foot-span>height||left+span*.28<0||left-span*.28>width)continue;
        const column=clamp(Math.round(left),0,width-1);
        let bottom=Math.min(height,Math.floor(foot));
        while(bottom>0&&bottom>foot-span&&depth[(bottom-1)*width+column]<forward*.93)bottom--;
        if(bottom<=foot-span)continue;
        visible.push({seed,forward,left,foot,bottom,span,side});
      }
    }
    visible.sort((first,second)=>second.forward-first.forward);
    brush.fillStyle='#4e608a33';
    for(const {forward,left,foot,bottom,span,side} of visible){
      if(forward>185||foot-bottom>3)continue;
      const shadowX=east+forward*forwardX-side*forwardY-12;
      const shadowY=south+forward*forwardY+side*forwardX-4;
      const endRange=forward-12*forwardX-4*forwardY;
      if(endRange<4)continue;
      const endX=width*.5+(side+12*forwardY-4*forwardX)*focal/endRange;
      const endY=horizon+(eye-land.elevation(shadowX,shadowY))*focal/endRange;
      brush.beginPath();brush.moveTo(left,foot);brush.lineTo(mix(left,endX,.35)-span*.12,mix(foot,endY,.35));
      brush.lineTo(endX,endY);brush.lineTo(mix(left,endX,.35)+span*.12,mix(foot,endY,.35));brush.fill();
    }
    for(const {seed,forward,left,foot,bottom,span} of visible){
      brush.globalAlpha=.96-.77*(forward/950);
      const sprite=sprites[seed%sprites.length],crop=clamp((bottom-foot+span)/span,.001,1);
      brush.drawImage(sprite,0,0,sprite.width,sprite.height*crop,left-span*.25,foot-span,span*.5,span*crop);
    }
    brush.globalAlpha=1;
    return {eye,trees:visible.length};
  };
}

export function enter(scene,ground,runs,active){
  const initialHash=location.hash,scroll=window.scrollY;
  const dialog=document.createElement('dialog');dialog.id='skiView';dialog.setAttribute('aria-label','雪道沉浸漫游');
  dialog.innerHTML=`<style>RIDE_STYLE</style>
    <canvas tabindex="0" aria-label="雪道视角，拖动环视。左右键穿梭，空格播放，回车回正，退出按 Esc。"></canvas>
    <div class="skybar"><strong></strong><select id="skiRoute" aria-label="漫游雪道"></select><button id="skiExit" autofocus>退出</button></div>
    <div class="controls"><div class="progress"><span id="skiAltitude"></span><input id="skiSeek" type="range" min="0" max="10000" value="0" aria-label="漫游进度"><span id="skiDistance"></span></div>
    <div class="transport"><button id="skiBack">退 30 米</button><button id="skiPlay">播放</button><button id="skiNext">进 30 米</button><button id="skiReset">回正</button><span>拖动暂停环视 · 方向键分段 · 空格播放</span></div>
    <small>沿线地形模拟 · 非实拍，不可导航 · 雪面宽度、远景与光影为示意　© OSM 贡献者 / Copernicus / ESA</small></div>`;
  const get=key=>dialog.querySelector('#ski'+key),canvas=dialog.querySelector('canvas');
  dialog.querySelector('strong').textContent=scene.short;
  const picker=get('Route'),slider=get('Seek'),play=get('Play');
  for(const route of runs)picker.add(new Option(`${route.index} · ${route.name}`,route.id,false,route===active));
  const land=terrain(scene),paint=painter(canvas,land,ground);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let path=pathFor(active),camera=viewpoint(path,land,0),turn=0,look=0,playing=false,frame=0,last=0,drag,scrubbing=false;
  let budget=navigator.hardwareConcurrency<=4?300000:760000,slow=0;
  function pause(){
    playing=false;camera.speed=camera.yawRate=0;
    play.textContent=camera.position===path.length?'重播':'播放';
    play.setAttribute('aria-label',play.textContent+(motion.matches?'（减速）':'（慢速）'));
  }
  function request(){if(!frame&&dialog.open)frame=requestAnimationFrame(draw);}
  function draw(now){
    frame=0;if(!dialog.open)return;
    const elapsed=now-last;
    if(playing){camera=advance(path,land,camera,elapsed/1000,motion.matches);last=now;}
    const {position}=camera;
    if(position===path.length)pause();
    const start=performance.now();
    const view=paint(path,camera,turn,look,budget);
    if(playing){
      slow=elapsed>42||performance.now()-start>27?slow+1:Math.max(0,slow-1);
      if(slow>=4){budget=Math.max(180000,budget*.72);slow=0;}
    }
    dialog.dataset.trees=view.trees;dialog.dataset.eye=view.eye.toFixed(2);
    if(!scrubbing){
      slider.value=Math.round(10000*position/path.length);
      updateDistance(position);
    }
    const altitude=`海拔约 ${Math.round(camera.profile)} m`;
    if(get('Altitude').textContent!==altitude)get('Altitude').textContent=altitude;
    if(playing)request();
  }
  function updateDistance(metres){
    const label=`${Math.round(metres)} / ${Math.round(path.length)} m`;
    if(get('Distance').textContent===label)return;
    get('Distance').textContent=label;slider.setAttribute('aria-valuetext',label);
  }
  function seek(metres){camera=viewpoint(path,land,clamp(metres,0,path.length));pause();request();}
  function reset(){turn=look=0;seek(camera.position);}
  get('Exit').onclick=()=>dialog.close();
  picker.onchange=()=>{path=pathFor(runs[picker.selectedIndex]);turn=look=0;seek(0);};
  slider.onpointerdown=()=>{pause();scrubbing=true;};
  slider.oninput=()=>{
    const position=slider.value/10000*path.length;
    if(scrubbing)updateDistance(position);else seek(position);
  };
  slider.onchange=slider.onpointerup=slider.onblur=()=>{if(scrubbing){scrubbing=false;slider.oninput();}};
  slider.onpointercancel=()=>{scrubbing=false;request();};
  get('Next').onclick=()=>seek(camera.position+30);get('Back').onclick=()=>seek(camera.position-30);
  get('Reset').onclick=reset;
  play.onclick=()=>{
    if(playing)return pause();
    if(camera.position===path.length)seek(0);
    playing=true;last=performance.now();play.textContent='暂停';play.setAttribute('aria-label','暂停');request();
  };
  canvas.onpointerdown=event=>{
    if(!event.isPrimary)return;
    pause();canvas.setPointerCapture(event.pointerId);drag={left:event.clientX,top:event.clientY,id:event.pointerId};
  };
  canvas.onpointermove=event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const gain=motion.matches ? .55 : 1;
    turn+=gain*clamp((drag.left-event.clientX)*1.5/canvas.clientWidth,-.045,.045);
    look=clamp(look+gain*clamp((event.clientY-drag.top)*.6/canvas.clientHeight,-.018,.018),-.28,.28);
    drag.left=event.clientX;drag.top=event.clientY;request();
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onkeydown=event=>{
    const commands={ArrowLeft:()=>get('Back').click(),ArrowRight:()=>get('Next').click(),' ':()=>play.click(),Enter:reset};
    if(Object.hasOwn(commands,event.key)){event.preventDefault();commands[event.key]();}
  };
  const observer=new ResizeObserver(request),onHide=()=>{if(document.hidden)pause();};
  const refresh=()=>request();
  dialog.onclose=()=>{
    cancelAnimationFrame(frame);observer.disconnect();document.removeEventListener('visibilitychange',onHide);
    motion.removeEventListener('change',pause);window.removeEventListener('pagehide',pause);
    window.removeEventListener('skiDetail',refresh);dialog.remove();
    if(location.hash===initialHash){
      document.getElementById('ride').focus({preventScroll:true});window.scrollTo(0,scroll);
    }
  };
  document.body.append(dialog);dialog.showModal();observer.observe(canvas);
  pause();motion.addEventListener('change',pause);window.addEventListener('pagehide',pause);
  document.addEventListener('visibilitychange',onHide);window.addEventListener('skiDetail',refresh);request();
}
