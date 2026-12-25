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
export function advance(path,land,previous,elapsed,reduced,multiplier=1){
  const seconds=clamp(elapsed,0,.05);
  if(!seconds)return previous;
  const ahead=viewpoint(path,land,Math.min(path.length,previous.position+12));
  const turn=Math.abs(angleDelta(ahead.yaw-previous.yaw));
  const base=reduced?2.2:4.6,factor=clamp(multiplier,.5,reduced?1:2);
  let cruise=base*factor/Math.max(1,turn*2.7*Math.max(1,factor));
  if(factor>1){
    for(const distance of [18,24,30,36,42,48]){
      const future=viewpoint(path,land,Math.min(path.length,previous.position+distance));
      const bend=Math.abs(angleDelta(future.yaw-previous.yaw));
      const limit=base/Math.max(1/factor,bend*2.7);
      cruise=Math.min(cruise,Math.sqrt(limit*limit+2.8*(distance-15)));
    }
  }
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

export function protection(runs,land){
  const cells=new Map(),panels=[];
  const cell=(east,south)=>Math.floor(east/32)+65536*Math.floor(south/32);
  for(const {points} of runs){
    for(let index=1;index<points.length;index++){
      const [east,south]=points[index-1],[endX,endY]=points[index];
      const dx=endX-east,dy=endY-south,squared=dx*dx+dy*dy;
      if(!squared)continue;
      const segment={east,south,dx,dy,squared};
      for(let row=Math.floor((Math.min(south,endY)-14)/32);row<=(Math.max(south,endY)+14)/32;row++){
        for(let col=Math.floor((Math.min(east,endX)-14)/32);col<=(Math.max(east,endX)+14)/32;col++){
          const key=col+65536*row;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(segment);
        }
      }
    }
  }
  function clear(xx,yy){
    for(const {east,south,dx,dy,squared} of cells.get(cell(xx,yy))||[]){
      const fraction=clamp(((xx-east)*dx+(yy-south)*dy)/squared,0,1);
      if((xx-east-dx*fraction)**2+(yy-south-dy*fraction)**2<13**2)return false;
    }
    return true;
  }
  for(const route of runs){
    const path=pathFor(route);
    function edge(at,side){
      const [east,south]=path.sample(at),before=path.sample(at-9),after=path.sample(at+9);
      const angle=Math.atan2(after[1]-before[1],after[0]-before[0]);
      return [east-side*15*Math.sin(angle),south+side*15*Math.cos(angle)];
    }
    for(let start=14;start<path.length-24;){
      const seed=route.id+start,end=Math.min(path.length-12,start+44+4*Math.floor(hash(seed)*13));
      const mid=(start+end)/2,first=path.sample(start),last=path.sample(end),centre=path.sample(mid);
      const bend=angleDelta(Math.atan2(last[1]-centre[1],last[0]-centre[0])-Math.atan2(centre[1]-first[1],centre[0]-first[0]));
      const exposure=land.elevation(...edge(mid,-1))-land.elevation(...edge(mid,1))-bend*12;
      const side=Math.abs(exposure)<.5?(hash(seed+1)<.5?-1:1):Math.sign(exposure);
      let posts=[];
      function finish(){
        if(posts.length>=4){
          for(let index=1;index<posts.length;index++){
            const rail=posts.length>7&&index<=2;
            panels.push({from:posts[index-1],to:posts[index],rail,first:index===1,pad:rail||index%5===0||index===posts.length-1});
          }
        }
        posts=[];
      }
      for(let at=start;at<=end;at+=4){
        const post=edge(at,side),prior=posts.at(-1);
        if(!clear(...post)){finish();continue;}
        if(prior){
          const span=Math.hypot(post[0]-prior[0],post[1]-prior[1]);
          if(span<2.5)continue;
          if(span>6||!clear((post[0]+prior[0])/2,(post[1]+prior[1])/2))finish();
        }
        posts.push(post);
      }
      finish();start=end+16+4*Math.floor(hash(seed+2)*6);
    }
  }
  return panels;
}

function drawPanel(brush,panel,project,depth,width,height){
  const {from,to,rail,first,pad,forward}=panel;
  const samples=[],opacity=clamp((205-forward)/80,0,1);
  for(let index=0;index<=6;index++){
    const part=index/6;
    const point=project(mix(from[0],to[0],part),mix(from[1],to[1],part));
    const {left,foot,scale,range}=point;
    const column=clamp(Math.floor(left),0,width-1);
    let bottom=Math.min(height,Math.round(foot)+1);
    while(bottom>0&&bottom>foot-scale*1.8&&depth[(bottom-1)*width+column]<range*.97)bottom--;
    point.bottom=bottom;
    point.top=foot-scale*(rail?1.12:1.39-.13*4*part*(1-part));
    samples.push(point);
  }
  if(samples.every(point=>point.bottom<point.foot-point.scale*1.75))return;
  const begin=samples[0],end=samples.at(-1),unit=(begin.scale+end.scale)/2;
  const line=(level,color,weight,alpha=1)=>{
    brush.beginPath();
    for(const point of samples)brush.lineTo(point.left,mix(point.foot,point.top,level));
    brush.strokeStyle=color;brush.lineWidth=Math.max(.65,weight);brush.globalAlpha=opacity*alpha;brush.stroke();
  };
  brush.save();
  if(forward<95&&samples.every(point=>point.bottom>=point.foot-1)){
    const shadow=project(to[0]-2.15,to[1]-.71);
    brush.globalAlpha=opacity*(1-forward/95)*.23;brush.strokeStyle='#283a60';
    brush.lineWidth=Math.max(.7,end.scale*(pad ? .19 : .06));
    brush.beginPath();brush.moveTo(end.left,end.foot);brush.lineTo(shadow.left,shadow.foot);brush.stroke();
  }
  brush.beginPath();
  for(const point of samples)brush.lineTo(point.left,point.bottom);
  brush.lineTo(end.left,height*-2);brush.lineTo(begin.left,height*-2);brush.clip();
  if(rail){
    for(const level of [.52,1]){
      line(level,'#612e34',unit*.145);line(level+.03,'#ce5235',unit*.092);line(level+.065,'#f9ddd0',unit*.03,.9);
    }
  }else{
    const detail=clamp((Math.min(Math.abs(end.left-begin.left)/29,unit*.13)-1)/2,0,1);
    brush.beginPath();
    for(const point of samples)brush.lineTo(point.left,point.top);
    for(let index=6;index>=0;index--)brush.lineTo(samples[index].left,samples[index].foot);
    brush.fillStyle='#e5341c';brush.globalAlpha=opacity*(.37-.19*detail);brush.fill();
    if(detail>0){
      for(let row=1;row<10;row++)line(row/10,'#c8291e',unit*.013,detail*.72);
      brush.beginPath();
      for(let index=1;index<30;index++){
        const part=index/5,previous=samples[Math.floor(part)],next=samples[Math.floor(part)+1];
        const weight=(part%1)*previous.range/mix(next.range,previous.range,part%1);
        const left=mix(previous.left,next.left,weight);
        brush.moveTo(left,mix(previous.top,next.top,weight));brush.lineTo(left,mix(previous.foot,next.foot,weight));
      }
      brush.stroke();
    }
    line(.04,'#bb3025',unit*.035,.8);line(1,'#ea4724',unit*.045);line(1.014,'#ffac62',unit*.014,.86);
  }
  brush.restore();
  function pole({left,foot,bottom,scale},padded){
    const top=foot-scale*1.58,wide=Math.max(1,scale*(padded ? .26 : .065));
    if(bottom<=top)return;
    brush.globalAlpha=opacity;brush.fillStyle=padded?'#892937':'#aa3524';
    brush.fillRect(left-wide*.5,top,wide,bottom-top);
    brush.fillStyle=padded?'#df4e35':'#fe8042';brush.fillRect(left-wide*.4,top,wide*.58,bottom-top);
    brush.fillStyle='#ffdfbc';brush.fillRect(left-wide*.5,top,wide,Math.min(bottom-top,scale*.055));
    if(padded&&bottom>top+scale*.38){
      brush.fillStyle='#ffad63';brush.fillRect(left-wide*.5,top+scale*.25,wide,scale*.07);
      brush.fillStyle='#712835';brush.fillRect(left-wide*.5,top+scale*.35,wide,scale*.025);
    }
  }
  if(first)pole(begin,true);
  pole(end,pad);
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
  const sprite=document.createElement('canvas');sprite.width=224;sprite.height=460;
  const brush=sprite.getContext('2d');brush.lineCap='round';
  const line=(start,top,end,bottom,weight,color)=>{
    brush.beginPath();brush.moveTo(start,top);brush.lineTo(end,bottom);brush.lineWidth=weight;brush.strokeStyle=color;brush.stroke();
  };
  let step=seed*32000;
  const random=()=>hash(++step);
  const bare=seed%4===0,lean=random()*23-11,crown=bare?255+random()*105:295+random()*110;
  const spread=62+random()*26,cover=.38+random()*.57;
  const light=seed%3===1?'#f4dfce':'#e5e6ed',shadow=seed%3===0?'#313944':'#232f40';
  const stem=top=>112+lean*(1-top/460)+Math.sin(top*.021+seed)*(bare?3:1);
  for(let top=460;top>6;top-=6){
    const thick=1+top*.015;
    line(stem(top),top,stem(top-6),top-6,thick,'#2a2730');
    line(stem(top)+thick*.3,top,stem(top-6)+thick*.3,top-6,thick*.29,random()<.2?'#b2b0bc':'#766874');
  }
  if(bare){
    function fork(left,top,angle,length,order){
      const right=left+Math.sin(angle)*length,bottom=top-Math.cos(angle)*length;
      line(left,top,right,bottom,.64+order*.47,order>1?'#383745':'#555569');
      if(random()<cover)line(left,top-1,right,bottom-1,.58+order*.36,random()<.45?light:'#acb6cb');
      if(order)for(const side of [-1,1])fork(right,bottom,angle*.72+side*(.1+random()*.64),length*(.53+random()*.35),order-1);
    }
    for(let branch=0;branch<35;branch++){
      const part=1-branch/35,top=32+crown*part+random()*12;
      fork(stem(top),top,(branch%2?1:-1)*(.3+random()*1.18),9+Math.sin(part*2.4)*(12+random()*23),4);
    }
  }else for(let tier=24;tier>=0;tier--){
    const part=tier/24,top=10+part*crown,reach=5+spread*part**.71*(.8+random()*.24);
    for(let branch=0;branch<5;branch++){
      const angle=branch*1.257+tier*2.4+random()*.48,side=Math.sin(angle);
      const span=reach*side*(.65+random()*.42),drop=(7+part*20)*(.46+random()*.72)+Math.cos(angle)*12;
      const left=stem(top),base=top+random()*9;
      line(left,base,left+span,base+drop,1+part*2,shadow);
      for(let twig=0;twig<17;twig++){
        const amount=twig/17,xx=left+span*amount,yy=base+drop*amount+Math.sin(amount*Math.PI)*(3+part*8);
        const end=xx+side*(3+random()*11)+(random()-.5)*12,tip=yy+random()*11-6;
        const tuft=(.6+random()*.55)*(2+part*7)*(1-amount*.52);
        line(xx,yy,end,tip+tuft,tuft*1.32,amount<.4?shadow:'#435263');
        line(end,tip,end+side*4,tip+tuft*1.9,tuft*.67,shadow);
        if(random()<cover){
          line(xx,yy-tuft*.28,end,tip,tuft,random()+side*.1>.54?'#bfc9db':'#899bb5');
          if(random()<.65)line(xx,yy-tuft*.6,end,tip-tuft*.3,tuft*.48,side>.1?light:'#cdd5e3');
        }
      }
    }
  }
  const levels=[sprite];
  for(const divisor of [4,16]){
    const small=document.createElement('canvas');small.width=sprite.width/divisor;small.height=Math.round(sprite.height/divisor);
    const context=small.getContext('2d');context.imageSmoothingQuality='high';
    context.drawImage(levels.at(-1),0,0,small.width,small.height);levels.push(small);
  }
  return levels;
}

let sprites;
export function stands(land,mask){
  const trees=[];
  if(!mask)return trees;
  for(let index=0;index<mask.length;index++){
    if(!mask[index])continue;
    const east=land.west+(index%land.size)*land.step,south=land.north+Math.floor(index/land.size)*land.step;
    const mature=hash(Math.floor(index%land.size/3)+Math.floor(index/land.size/3)*1024);
    trees.push({east,south,seed:index,base:land.elevation(east,south),height:16+8*mature,density:4+Math.floor(hash(index)*6)});
  }
  return trees;
}

function painter(canvas,land,ground,runs){
  const brush=canvas.getContext('2d',{alpha:false});
  const panels=protection(runs,land);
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
    sprites??=Array.from({length:24},(_,index)=>frost(index));
    const visible=[];
    for(const tree of trees){
      const dx=tree.east-east,dy=tree.south-south,range=dx*forwardX+dy*forwardY;
      if(range<=1||range>950)continue;
      const lateral=dy*forwardX-dx*forwardY;
      if(Math.abs(lateral)>range*width/(2*focal)+30)continue;
      const count=range<320?tree.density:range<600?3:1;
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
        const metres=tree.height*(.72+.57*hash(seed+5))*(child>2&&hash(seed+6)<.21 ? .56 : 1);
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
    brush.strokeStyle='#253c69';brush.lineCap='butt';
    const shadowWidths=[0,.018,.068,.089,.057,.027];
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
        brush.lineWidth=Math.max(1,span*shadowWidths[part]);
        brush.beginPath();brush.moveTo(lastX,lastY);brush.lineTo(endX,endY);brush.stroke();
        lastX=endX;lastY=endY;
      }
    }
    const treeCount=visible.length;
    function project(xx,yy){
      const dx=xx-east,dy=yy-south,range=dx*forwardX+dy*forwardY,scale=focal/range;
      const base=across(xx,yy,land.elevation(xx,yy),surface);
      return {left:width*.5+(dy*forwardX-dx*forwardY)*scale,foot:horizon+(eye-base)*scale,range,scale};
    }
    for(const panel of panels){
      const dx=(panel.from[0]+panel.to[0])*.5-east,dy=(panel.from[1]+panel.to[1])*.5-south;
      const forward=dx*forwardX+dy*forwardY;
      if(forward<4||forward>205||Math.abs(dy*forwardX-dx*forwardY)>forward*width/(2*focal)+5)continue;
      visible.push({...panel,forward});
    }
    visible.sort((first,second)=>second.forward-first.forward);
    for(const item of visible){
      if(item.from){drawPanel(brush,item,project,depth,width,height);continue;}
      const {seed,forward,left,foot,bottom,span,fade}=item;
      brush.globalAlpha=fade*(.99-.83*forward/970);
      const levels=sprites[Math.floor(hash(seed+7)*sprites.length)],crop=clamp((bottom-foot+span)/span,.001,1);
      const sprite=levels[span>150?0:span>39?1:2];
      const breadth=span*(.36+.22*hash(seed+11));
      brush.drawImage(sprite,0,0,sprite.width,sprite.height*crop,left-breadth*.5,foot-span,breadth,span*crop);
    }
    brush.globalAlpha=1;
    return {eye,trees:treeCount};
  };
}

export function enter(scene,ground,runs,active,opener){
  const initialHash=location.hash,scroll=window.scrollY;
  const dialog=document.createElement('dialog');dialog.id='skiView';dialog.setAttribute('aria-label','雪道沉浸漫游');
  dialog.innerHTML=`<style>RIDE_STYLE</style>
    <canvas tabindex="0" aria-label="雪道视角，拖动环视。左右键穿梭，空格播放，回车回正，退出按 Esc。"></canvas>
    <div class="skybar"><strong></strong><select id="skiRoute" aria-label="漫游雪道"></select><button id="skiExit" autofocus>退出漫游</button></div>
    <div class="controls"><div class="progress"><span id="skiAltitude"></span><input id="skiSeek" type="range" min="0" max="10000" value="0" aria-label="漫游进度"><span id="skiDistance"></span></div>
    <div class="transport"><button id="skiBack">退 30 米</button><button id="skiPlay">播放</button><button id="skiNext">进 30 米</button><button id="skiReset">回正</button>
      <div class="pace" role="radiogroup" aria-label="巡航速度"><span id="skiSpeed">速度</span>
        ${[.5,1,1.5,2].map(value=>`<label><input type="radio" name="skiPace" value="${value}" ${value===1?'checked':''}><span>${value}×</span></label>`).join('')}
      </div><span>拖动暂停环视 · 方向键分段 · 空格播放</span></div>
    <small>地形与防护设施为模拟，非实拍。勿据此导航或判断安全。 <span>© OSM 贡献者 / Copernicus / ESA</span></small></div>`;
  const get=key=>dialog.querySelector('#ski'+key),canvas=dialog.querySelector('canvas');
  dialog.querySelector('strong').textContent=scene.short;
  const picker=get('Route'),slider=get('Seek'),play=get('Play');
  for(const route of runs)picker.add(new Option(`${route.index} · ${route.name}`,route.id,false,route===active));
  const land=terrain(scene),paint=painter(canvas,land,ground,runs);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const speeds=dialog.querySelectorAll('input[name="skiPace"]');
  let multiplier=1;
  for(const radio of speeds)radio.onchange=()=>{multiplier=Number(radio.value);};
  function syncMotion(){
    if(motion.matches&&multiplier>1)multiplier=1;
    for(const radio of speeds){
      radio.disabled=motion.matches&&Number(radio.value)>1;
      radio.checked=Number(radio.value)===multiplier;
    }
    get('Speed').textContent=motion.matches?'减弱动态':'速度';
    pause();
  }
  let path=pathFor(active),camera=viewpoint(path,land,0),turn=0,look=0,playing=false,frame=0,last=0,drag,scrubbing=false;
  let budget=navigator.hardwareConcurrency<=4?300000:760000,slow=0;
  function pause(){
    playing=false;camera.speed=camera.yawRate=0;
    play.textContent=camera.position===path.length?'重播':'播放';
    play.setAttribute('aria-label',play.textContent+(motion.matches?'（减弱动态）':''));
  }
  function request(){if(!frame&&dialog.open)frame=requestAnimationFrame(draw);}
  function draw(now){
    frame=0;if(!dialog.open)return;
    const elapsed=now-last;
    if(playing){camera=advance(path,land,camera,elapsed/1000,motion.matches,multiplier);last=now;}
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
    motion.removeEventListener('change',syncMotion);window.removeEventListener('pagehide',pause);
    window.removeEventListener('skiDetail',refresh);dialog.remove();
    if(location.hash===initialHash){
      (opener?.isConnected?opener:document.getElementById('ride')).focus({preventScroll:true});window.scrollTo(0,scroll);
    }
  };
  document.body.append(dialog);dialog.showModal();observer.observe(canvas);
  syncMotion();motion.addEventListener('change',syncMotion);window.addEventListener('pagehide',pause);
  document.addEventListener('visibilitychange',onHide);window.addEventListener('skiDetail',refresh);request();
}
