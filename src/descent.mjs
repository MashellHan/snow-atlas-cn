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

function interpolate(grid,size,col,row){
  const offset=(row|0)*size+(col|0),weight=col-(col|0),next=offset+size;
  return mix(mix(grid[offset],grid[offset+1],weight),mix(grid[next],grid[next+1],weight),row-(row|0));
}

export function corridor(path,land){
  const stride=land.step/6,side=land.size*6;
  const distance=new Int16Array(side*side).fill(3000),lift=new Int16Array(distance.length);
  for(let index=1;index<path.points.length;index++){
    const [east,south]=path.points[index-1],next=path.points[index];
    const dx=next[0]-east,dy=next[1]-south,length=Math.hypot(dx,dy);
    const left=Math.max(0,Math.floor((Math.min(east,next[0])-land.west-30)/stride));
    const top=Math.max(0,Math.floor((Math.min(south,next[1])-land.north-30)/stride));
    const right=Math.min(side-1,(Math.max(east,next[0])-land.west+30)/stride);
    const bottom=Math.min(side-1,(Math.max(south,next[1])-land.north+30)/stride);
    for(let row=top;row<=bottom;row++){
      for(let col=left;col<=right;col++){
        const offset=row*side+col,ax=land.west+col*stride-east,ay=land.north+row*stride-south;
        const amount=clamp((ax*dx+ay*dy)/(length*length),0,1);
        const edge=Math.sqrt((ax-dx*amount)**2+(ay-dy*amount)**2);
        if(edge*100>=Math.abs(distance[offset]))continue;
        distance[offset]=Math.round(edge*(dx*ay-dy*ax<0?-100:100));
        const weight=clamp((21-edge)/12,0,1);
        const centre=land.elevation(east+amount*dx,south+amount*dy);
        const rise=centre-land.elevation(east+ax,south+ay);
        lift[offset]=Math.round(clamp(rise,-2.4,2.4)*680*weight*weight*(3-2*weight));
      }
    }
  }
  return (east,south,altitude,surface)=>{
    const col=(east-land.west)/stride,row=(south-land.north)/stride;
    surface.edge=surface.distance=30;
    if(col<0||row<0||col>=side-1||row>=side-1)return altitude;
    const index=(row|0)*side+(col|0),next=index+side;
    const nw=distance[index],ne=distance[index+1],sw=distance[next],se=distance[next+1];
    if(nw===3000&&ne===3000&&sw===3000&&se===3000)return altitude;
    const weight=col-(col|0),fraction=row-(row|0);
    surface.edge=mix(mix(nw,ne,weight),mix(sw,se,weight),fraction)*.01;
    surface.distance=mix(mix(Math.abs(nw),Math.abs(ne),weight),mix(Math.abs(sw),Math.abs(se),weight),fraction)*.01;
    return altitude+interpolate(lift,side,col,row)*.001;
  };
}

function skyline(angle,seed){
  const phase=angle/(2*Math.PI)+2;
  let height=0,weight=1;
  for(let period=16;period<=2048;period*=2){
    const sample=phase*period,index=Math.floor(sample),fraction=sample-index;
    const first=seed+period;
    height+=(mix(hash(first+(index&(period-1))),hash(first+((index+1)&(period-1))),fraction)-.5)*weight;
    weight*=.54;
  }
  return height;
}

function sky(brush,width,height,horizon,yaw,focal){
  const gradient=brush.createLinearGradient(0,horizon-focal*.58,0,horizon+focal*.075);
  for(const [stop,color] of [[0,'#8da5be'],[.34,'#ded7bf'],[.66,'#ffcf87'],[.78,'#ffa459'],[.84,'#f48667'],[.9,'#c89792'],[1,'#8190a8']])gradient.addColorStop(stop,color);
  brush.fillStyle=gradient;brush.fillRect(0,0,width,height);
  const sunX=width*.5+Math.tan(.32-yaw)*focal,sunY=horizon-focal*.06;
  if(Math.cos(.32-yaw)>0&&Math.abs(sunX-width*.5)<width*.5+focal*.55){
    const halo=brush.createRadialGradient(sunX,sunY,0,sunX,sunY,focal*.55);
    for(const [stop,color] of [[0,'#fff4cbd4'],[.18,'#ffcf8660'],[1,'#ffd88c00']])halo.addColorStop(stop,color);
    brush.fillStyle=halo;brush.fillRect(0,0,width,height);
  }
  const colors=['#a09398','#83869a','#687893','#526684','#3d5370','#2c415b','#213654'];
  for(let ridge=0;ridge<colors.length;ridge++){
    brush.beginPath();brush.moveTo(0,height);
    const base=horizon+focal*(.001+.022*ridge);
    for(let col=0;col<=width+2;col+=2){
      const angle=yaw+Math.atan((col-width*.5)/focal);
      brush.lineTo(col,base+focal*(.022+.015*ridge)*skyline(angle,ridge*4096));
    }
    const mist=brush.createLinearGradient(0,base-.035*focal,0,base+focal*(.055+ridge*.012));
    mist.addColorStop(0,colors[ridge]);mist.addColorStop(.4,colors[ridge]+'ed');mist.addColorStop(1,'#aca9b6');
    brush.fillStyle=mist;brush.lineTo(width,height);brush.fill();
  }
}

function frost(seed){
  const sprite=document.createElement('canvas');sprite.width=168;sprite.height=300;
  const brush=sprite.getContext('2d');brush.lineCap='round';
  const line=(start,top,end,bottom,weight,color)=>{
    brush.beginPath();brush.moveTo(start,top);brush.lineTo(end,bottom);brush.lineWidth=weight;brush.strokeStyle=color;brush.stroke();
  };
  let step=seed*9000;
  const random=()=>hash(++step);
  const larch=seed%4===0,lean=random()*16-8,crown=202+random()*60;
  const spread=.17+random()*.12,cover=.28+random()*.6;
  const tint=seed%3===1?'#eddad1':'#d2d7e4';
  line(84,300,84+lean,12,4,'#272837');line(85,298,85+lean,8,1.2,'#978790');
  for(let level=0;level<82;level++){
    const part=1-level/82,top=10+part*crown,side=level%2?1:-1;
    const stem=84+lean*(1-top/300),reach=larch?Math.sin(part*2.75):part**.74;
    const span=side*(4+reach*spread*230)*(.5+random()*.65);
    const drop=(larch?-19:13)*part+random()*17-7;
    const dark=level%5===0?'#3d455b':'#242e41';
    line(stem,top,stem+span,top+drop,1.2+part,dark);
    for(let twig=0;twig<16;twig++){
      const amount=random(),left=stem+span*amount,base=top+drop*amount+Math.sin(amount*Math.PI)*5;
      const end=left+side*(random()-.35)*(6+part*14),tip=base-3-random()*(larch?25:13);
      const size=larch?1.2:2+random()*4;
      line(left,base+3,end,tip+4,size+1,amount<.6?dark:'#526078');
      if(random()<cover)line(left,base,end,tip,size,random()+side*.12>.62?tint:'#94a2ba');
      if(larch)line(end,tip,end+side*(random()-.5)*16,tip-random()*9,.95,tint);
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
  const surface={edge:0},shade=new Float32Array(ground.light.length);
  const flecks=Int8Array.from({length:65536},(_,index)=>Math.round((hash(index)-.5)*8));
  const noise=(east,south)=>{
    const col=east+32768,row=south+32768,west=col&255,north=(row&255)<<8;
    const next=(north+256)&65535,right=(west+1)&255;
    const weight=col-(col|0);
    return mix(mix(flecks[north+west],flecks[north+right],weight),mix(flecks[next+west],flecks[next+right],weight),row-(row|0));
  };
  let field,pixels,depth,trees=[],mask,trail,across,background;
  return (path,camera,turn,look,budget)=>{
    const scale=Math.min(devicePixelRatio||1,1.5,Math.sqrt(budget/Math.max(1,canvas.clientWidth*canvas.clientHeight)));
    const width=Math.max(2,Math.round(canvas.clientWidth*scale)),height=Math.max(2,Math.round(canvas.clientHeight*scale));
    if(!field||canvas.width!==width||canvas.height!==height){
      canvas.width=layer.width=width;canvas.height=layer.height=height;
      field=snow.createImageData(width,height);pixels=new Uint32Array(field.data.buffer);depth=new Float32Array(width*height);
      background=null;
    }
    if(!trail||mask!==ground.forest){
      mask=ground.forest;trees=stands(land,mask);
      for(let index=0;index<shade.length;index++){
        shade[index]=ground.light[index]*42+(ground.canopy?.[index]||0)*69;
      }
    }
    if(path!==trail){trail=path;across=corridor(path,land);}
    const {east,south,yaw,slope}=camera;
    const eye=across(east,south,camera.eye,surface);
    const angle=yaw+turn,forwardX=Math.cos(angle),forwardY=Math.sin(angle);
    const focal=Math.max(width*.76,height*.72);
    const horizon=height*clamp(.43-slope*focal/height*.58,.115,.55)+look*height;
    if(!background||Math.abs(background.yaw-angle)>.001||Math.abs(background.horizon-horizon)>.5){
      const image=background?.image||document.createElement('canvas');
      if(!background){image.width=width;image.height=height;}
      sky(image.getContext('2d'),width,height,horizon,angle,focal);background={image,yaw:angle,horizon};
    }
    brush.drawImage(background.image,0,0);pixels.fill(0);depth.fill(3000);
    const extent=(land.size-1)*land.step,step=land.step,size=land.size;
    const illumination=clamp(.45+.45*Math.cos(angle-.32),0,1);
    for(let col=0;col<width;col++){
      const ray=(col-width*.5)/focal,dx=forwardX-forwardY*ray,dy=forwardY+forwardX*ray;
      let ceiling=height,previousRange=0,previousRow=height,oldRed=0,oldGreen=0,oldBlue=0,previousEdge=30;
      for(let range=1;range<2450&&ceiling>0;range+=.08+range*.031){
        const xx=east+range*dx,yy=south+range*dy;
        const ax=xx-land.west,ay=yy-land.north;
        if(ax<0||ay<0||ax>=extent||ay>=extent)break;
        const altitude=across(xx,yy,land.elevation(xx,yy),surface);
        const projected=horizon+(eye-altitude)*focal/range;
        const row=Math.max(0,Math.round(projected));
        const baseRange=previousRange,baseRow=previousRow,baseEdge=previousEdge;
        previousRange=range;previousRow=projected;previousEdge=surface.edge;
        if(row>=ceiling)continue;
        const light=interpolate(shade,size,ax/step,ay/step);
        const edge=surface.distance,wind=noise(xx*.137,yy*.109)*.35;
        const outside=clamp((edge-8+wind*1.7)/9,0,1);
        const ridge=noise(xx*.011,yy*.018)*.26;
        const fog=range/(range+405),valley=clamp((eye-altitude-18)/85,0,1);
        const drift=light+outside*(32+wind*4+ridge*8)+wind*2+ridge*4;
        const haze=valley*(.6+.55*ridge)*fog*38;
        const warmth=illumination*(1-fog)*(.96-light*.009);
        const red=mix(208+warmth*25-drift,64,fog)+haze;
        const green=mix(214+warmth*9-drift*.94,78,fog)+haze*.92;
        const blue=mix(233-warmth*8-drift*.8,106,fog)+haze*.81;
        const alpha=255*clamp(Math.min(2450-range,ax*6,ay*6,(extent-ax)*6,(extent-ay)*6)/650,0,1);
        const increment=(range-baseRange)/Math.max(.001,baseRow-projected);
        const blend=ceiling===height||baseRow>ceiling+1?0:1/(ceiling-row);
        const redStep=(oldRed-red)*blend,greenStep=(oldGreen-green)*blend,blueStep=(oldBlue-blue)*blend;
        oldRed=red;oldGreen=green;oldBlue=blue;
        const texture=clamp(1-range/47,0,1);
        const trace=texture?surface.edge+noise(xx*.047,yy*.063)*.45:0;
        const edgeStep=(baseEdge-surface.edge)/Math.max(.001,baseRow-projected);
        let pixelRange=range-(ceiling-.5-projected)*increment;
        while(ceiling>row){
          const index=(--ceiling)*width+col;
          let grain=0;
          if(texture){
            const groundX=east+dx*pixelRange,groundY=south+dy*pixelRange;
            const patch=((groundX*18+groundY*11)&255)+(((groundY*18-groundX*11)&255)<<8);
            const lateral=trace+(ceiling+.5-projected)*edgeStep;
            const mark=Math.min(Math.abs(lateral+2.7),Math.abs(lateral-4.3));
            const rut=clamp(1-mark*5,0,1)-clamp(1-Math.abs(mark-.22)*8,0,1)*.45;
            grain=texture*(flecks[patch]*.65+flecks[((groundX*61)&255)+(((groundY*61)&255)<<8)]*.4-7*rut*(1-outside));
          }
          const remaining=ceiling-row;
          pixels[index]=(alpha<<24)|((blue+grain+remaining*blueStep)<<16)|((green+grain+remaining*greenStep)<<8)|(red+grain+remaining*redStep);
          depth[index]=pixelRange;pixelRange+=increment;
        }
      }
    }
    snow.putImageData(field,0,0);brush.drawImage(layer,0,0);
    sprites??=Array.from({length:18},(_,index)=>frost(index));
    const visible=[];
    for(const tree of trees){
      const dx=tree.east-east,dy=tree.south-south,range=dx*forwardX+dy*forwardY;
      if(range<=1||range>950)continue;
      const lateral=dy*forwardX-dx*forwardY;
      if(Math.abs(lateral)>range*width/(2*focal)+16)continue;
      const count=range<320?5+tree.seed%5:range<600?3:1;
      for(let child=0;child<count;child++){
        const seed=tree.seed*227+child*17;
        const radius=Math.min(11,step*.47);
        const shiftX=(hash(seed)*2-1)*radius,shiftY=(hash(seed+3)*2-1)*radius;
        const forward=range+shiftX*forwardX+shiftY*forwardY,side=lateral+shiftY*forwardX-shiftX*forwardY;
        if(forward<2)continue;
        const left=width*.5+side*focal/forward;
        const treeX=tree.east+shiftX,treeY=tree.south+shiftY;
        const base=across(treeX,treeY,land.elevation(treeX,treeY),surface);
        if(surface.distance<19)continue;
        const foot=horizon+(eye-base)*focal/forward;
        const metres=5+hash(seed+5)*11+hash(tree.seed)*4;
        const span=metres*focal/forward;
        if(foot<0||foot-span>height||left+span*.37<0||left-span*.37>width)continue;
        const column=clamp(Math.round(left),0,width-1);
        let bottom=Math.min(height,Math.floor(foot));
        while(bottom>0&&bottom>foot-span&&depth[(bottom-1)*width+column]<forward*.93)bottom--;
        if(bottom<=foot-span)continue;
        const fade=clamp(((child>=3?320:child?600:950)-range)/90,0,1);
        visible.push({seed,forward,left,foot,bottom,span,side,metres,fade});
      }
    }
    visible.sort((first,second)=>second.forward-first.forward);
    brush.strokeStyle='#253c69';brush.lineCap='round';
    for(const {forward,left,foot,bottom,span,side,metres} of visible){
      if(forward>190||foot-bottom>3)continue;
      const rootX=east+forward*forwardX-side*forwardY,rootY=south+forward*forwardY+side*forwardX;
      let lastX=left,lastY=foot;
      for(let part=1;part<=5;part++){
        const length=metres*part*.29;
        const shadowX=rootX-length*.95,shadowY=rootY-length*.315;
        const endRange=forward-length*(.95*forwardX+.315*forwardY);
        if(endRange<4)break;
        const endX=width*.5+(side+length*(.95*forwardY-.315*forwardX))*focal/endRange;
        const level=across(shadowX,shadowY,land.elevation(shadowX,shadowY),surface);
        const endY=horizon+(eye-level)*focal/endRange;
        const pixel=Math.floor(endY)*width+Math.floor(endX);
        if(endX<0||endX>=width||endY<0||endY>=height||depth[pixel]<endRange*.94)break;
        brush.globalAlpha=(1-forward/190)*(.13-part*.016);
        brush.lineWidth=Math.max(1,span*(.14-part*.017));
        brush.beginPath();brush.moveTo(lastX,lastY);brush.lineTo(endX,endY);brush.stroke();
        lastX=endX;lastY=endY;
      }
    }
    for(const {seed,forward,left,foot,bottom,span,fade} of visible){
      brush.globalAlpha=fade*(.99-.83*forward/970);
      const sprite=sprites[Math.floor(hash(seed+7)*sprites.length)],crop=clamp((bottom-foot+span)/span,.001,1);
      const breadth=span*(.41+.29*hash(seed+11));
      brush.drawImage(sprite,0,0,sprite.width,sprite.height*crop,left-breadth*.5,foot-span,breadth,span*crop);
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
    <small>地形模拟，非实拍、不可导航。雪面与远景为示意。　© OSM 贡献者 / Copernicus / ESA</small></div>`;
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
