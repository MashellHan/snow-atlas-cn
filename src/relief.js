'use strict';

function grove(seed){
  let bits=Math.imul(seed+17,0x9e3779b1);
  bits=Math.imul(bits^(bits>>>16),0x45d9f3b);
  return (bits^(bits>>>16))>>>0;
}

let winterCrowns;
function firSheet(){
  const sheet=document.createElement('canvas');sheet.width=12*96;sheet.height=192;
  const brush=sheet.getContext('2d');brush.lineCap='round';
  const stroke=(left,top,right,bottom,weight,color)=>{
    brush.beginPath();brush.moveTo(left,top);brush.lineTo(right,bottom);
    brush.lineWidth=weight;brush.strokeStyle=color;brush.stroke();
  };
  for(let variant=0;variant<12;variant++){
    let state=variant*4096;
    const random=()=>grove(++state)/4294967296;
    const lean=random()*12-6,spread=30+random()*12,cover=.32+random()*.54;
    const bark=variant%3===0?'#594c43':'#444347';
    const dark=['#203c40','#283d4c','#303f41'][variant%3];
    const needles=['#45615b','#486674','#59665d'][variant%3];
    brush.save();brush.translate(variant*96+48,0);
    brush.beginPath();brush.ellipse(4,181,26,5,-.08,0,2*Math.PI);
    brush.fillStyle='rgba(36,61,84,.29)';brush.fill();
    stroke(0,181,lean,6,2.8,bark);stroke(-1,180,lean-1,8,.9,'#a69a87');
    const tiers=16+variant%5,depth=135+random()*18;
    for(let tier=tiers;tier>=0;tier--){
      const part=tier/tiers,top=6+part*depth,stem=lean*(181-top)/175;
      const reach=2+spread*part**.72*(.76+random()*.24);
      for(let branch=0;branch<5;branch++){
        const angle=tier*2.4+branch*1.257+random()*.45,side=Math.sin(angle);
        const span=side*reach*(.58+random()*.4),drop=3+part*12+Math.cos(angle)*6;
        const base=top+random()*5,loaded=random()<cover;
        stroke(stem,base,stem+span,base+drop,1+part*1.6,dark);
        for(let twig=0;twig<7;twig++){
          const along=twig/7,left=stem+along*span,level=base+along*drop+Math.sin(along*Math.PI)*part*6;
          const tuft=(1.4+part*4.4)*(1-along*.48)*(.7+random()*.6);
          const tip=left+side*(1+random()*5),end=level+random()*4-2;
          stroke(left,level,tip,end+tuft,tuft*1.5,along<.4||side>.35?dark:needles);
          stroke(tip,end,tip+side*1.5,end+tuft*1.95,tuft*.58,dark);
          if(loaded||random()<cover*.3){
            stroke(left,level-tuft*.25,tip,end,tuft,side<0?'#c2d2df':'#849eaf');
            if(random()<.68)stroke(left,level-tuft*.6,tip,end-tuft*.4,tuft*.55,side<0?'#fffaf1':'#c4d8e6');
          }
        }
      }
    }
    brush.restore();
  }
  const levels=[sheet];
  while(levels.at(-1).height>12){
    const last=levels.at(-1),small=document.createElement('canvas');
    small.width=last.width/2;small.height=last.height/2;
    small.getContext('2d').drawImage(last,0,0,small.width,small.height);levels.push(small);
  }
  return levels.map(level=>{
    const {width,height}=level;
    const pixels=level.getContext('2d').getImageData(0,0,width,height).data;
    for(let offset=0;offset<pixels.length;offset+=4){
      const alpha=pixels[offset+3]/255;
      for(let channel=0;channel<3;channel++)pixels[offset+channel]*=alpha;
    }
    return {width,height,pixels};
  });
}

function paintFir(target,cols,rows,tree){
  const {left,foot,span,variant,alpha}=tree;
  const {width,height,pixels}=winterCrowns[span<=12?4:Math.max(0,Math.floor(Math.log2(192/span)))];
  const top=foot-span,breadth=span*.6,edge=left-breadth/2;
  const stepX=height*.5/breadth,stepY=height*181/192/span;
  const first=Math.max(0,Math.ceil(edge)),last=Math.min(cols,Math.ceil(edge+breadth));
  const bottom=Math.min(rows,Math.ceil(top+height/stepY));
  for(let row=Math.max(0,Math.ceil(top));row<bottom;row++){
    const sampleY=Math.min(height-1,(row-top)*stepY),north=Math.min(height-2,Math.floor(sampleY)),down=sampleY-north;
    const start=(north*width+variant*height/2)*4;
    for(let col=first;col<last;col++){
      const sampleX=Math.min(height/2-1,(col-edge)*stepX),west=Math.min(height/2-2,Math.floor(sampleX)),right=sampleX-west;
      const upper=start+west*4,lower=upper+width*4;
      const nw=(1-down)*(1-right),ne=(1-down)*right,sw=down*(1-right),se=down*right;
      const opacity=pixels[upper+3]*nw+pixels[upper+7]*ne+pixels[lower+3]*sw+pixels[lower+7]*se;
      if(!opacity)continue;
      const offset=(row*cols+col)*4,remain=1-alpha*opacity/255;
      for(let channel=0;channel<3;channel++){
        const tint=pixels[upper+channel]*nw+pixels[upper+channel+4]*ne+pixels[lower+channel]*sw+pixels[lower+channel+4]*se;
        target[offset+channel]=target[offset+channel]*remain+alpha*tint;
      }
    }
  }
}

class Mountain {
  constructor(scene, canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d', {alpha:false});
    this.side = scene.size;
    const heights = scene.grid;
    if (heights.length !== scene.size ** 2) throw Error('高程格网不完整');
    this.heights = heights;
    this.step = scene.step;
    this.origin = scene.mid;
    this.light = new Float32Array(heights.length);
    this.screenX = new Float32Array(heights.length);
    this.screenY = new Float32Array(heights.length);
    for (let index=0; index<heights.length; index++) {
      const before = index % this.side ? index-1 : index;
      const after = index % this.side !== this.side-1 ? index+1 : index;
      const east = (heights[after]-heights[before])/(2*this.step);
      const south = ((heights[index+this.side] ?? heights[index])-(heights[index-this.side] ?? heights[index]))/(2*this.step);
      const diffuse = (.78+.53*east+.46*south)/Math.hypot(1,east,south);
      this.light[index] = Math.max(0, Math.min(1, (1-diffuse)*1.45+(scene.mid[2]-heights[index])*.00027));
    }
  }

  setDetail(data){
    this.detail=data;
    const packed=Uint8Array.from(atob(data.wood),char=>char.charCodeAt(0));
    this.forest=Uint8Array.from(this.heights,(_,index)=>(packed[index>>3]>>(index&7))&1);
    this.groves=[];
    this.canopy=Float32Array.from(this.forest);
    const ring=[1,this.side,this.side-1,-1,-this.side,1-this.side,1];
    const radius=Math.min(.43,5.5/this.step);
    const sapling=(index,seed,neighbors,sector)=>{
      const first=index+ring[sector],second=index+ring[sector+1];
      const amount=radius*(.35+.65*((seed>>>8)&255)/255),split=((seed>>>16)&255)/255;
      const along=amount*split*this.forest[first],across=amount*(1-split)*this.forest[second];
      const altitude=this.heights[index]*(1-along-across)+this.heights[first]*along+this.heights[second]*across;
      return {first,second,along,across,altitude,variant:grove(seed)%12,metres:11+neighbors+(seed>>>24)/22,
        left:0,foot:0,span:0,alpha:0,next:null};
    };
    for(let index=this.side;index<this.forest.length-this.side;index++){
      if(index%this.side===0||index%this.side===this.side-1)continue;
      const seed=grove(index),neighbors=this.forest[index-1]+this.forest[index+1]+this.forest[index-this.side]+this.forest[index+this.side];
      if(!this.forest[index])continue;
      this.canopy[index]=.22+neighbors*.13+(seed%101)*.0026;
      if(neighbors<3&&seed%5>neighbors)continue;
      const variation=grove(seed),sector=variation%6;
      const adult=sapling(index,variation,neighbors,sector);
      const young=neighbors===4&&seed%3!==0?sapling(index,grove(seed+1),neighbors,(sector+3)%6):null;
      this.groves.push({index,seed,neighbors,adult,young});
    }
    const position=([east,south])=>{
      const along=(value,axis)=>clamp((value-this.origin[axis])/this.step+(this.side-1)/2,0,this.side-1);
      const col=along(east,0),row=along(south,1),first=Math.floor(row)*this.side+Math.floor(col);
      const mix=index=>this.heights[index]+((this.heights[index+1]??this.heights[index])-this.heights[index])*(col%1);
      return [east,south,mix(first)*(1-row%1)+(row%1?mix(first+this.side)*(row%1):0)];
    };
    this.features=['water','roads','buildings'].map(key=>data[key].map(([,coords])=>coords.map(position)));
    this.towers=data.pylons.map(([,east,south])=>position([east,south]));
  }

  drawForest(camera,ratio,cols,rows,width,moving,scale){
    if(camera.tiltSin<=.1||!this.groves.length)return;
    winterCrowns??=firSheet();
    const {screenX,screenY,depth}=this,spacing=camera.zoom*this.step;
    const resolution=moving?clamp(spacing*ratio/7,.35,1):1;
    const budget=clamp(width*8.4,3400,8500)*resolution;
    const density=Math.min(1,budget/this.groves.length*Math.max(1,spacing/6)**1.6);
    const bands=new Array(rows+this.rootMargin).fill(null);
    const {depthStride,rootSide}=this;
    function queue(tree,index,fade,size){
      const {first,second,along,across}=tree,center=1-along-across;
      const left=screenX[index]*center+screenX[first]*along+screenX[second]*across;
      const foot=screenY[index]*center+screenY[first]*along+screenY[second]*across;
      const span=Math.max(scale*tree.metres,4.4)*ratio*size;
      if(left< -span*.3||left>cols+span*.3||foot<0||foot-span>rows)return;
      const row=Math.round(foot),col=Math.round(left);
      if(depth[row*depthStride+col+rootSide]>tree.altitude+10)return;
      tree.left=left;tree.foot=foot;tree.span=span;tree.alpha=fade;
      tree.next=bands[row];bands[row]=tree;
    }
    for(const {index,seed,adult,young} of this.groves){
      const rank=(seed&65535)/65536;
      if(rank>=density*1.125)continue;
      const fade=Math.min(1,(density*1.125-rank)*8/density)*(.78+this.light[index]*.2);
      queue(adult,index,fade,1);
      const threshold=7+(seed>>>30);
      if(young&&spacing>threshold)queue(young,index,fade*Math.min(1,(spacing-threshold)/6),.76);
    }
    for(let tree of bands){
      for(;tree;tree=tree.next)paintFir(this.image.data,cols,rows,tree);
    }
  }

  landscape(camera,ratio,cols,rows,showLifts){
    const ctx=this.context;
    ctx.save();ctx.scale(ratio,ratio);ctx.lineJoin='round';
    const {zoom,tiltSin}=camera;
    const onTerrain=point=>{
      const [xx,yy]=project(point);
      return [xx+this.pad,yy+this.pad];
    };
    const visibleAt=(xx,yy,altitude)=>{
      const col=Math.round(xx*ratio),row=Math.round(yy*ratio);
      return col>=0&&col<cols&&row>=0&&row<rows&&this.depth[row*this.depthStride+col+this.rootSide]<=altitude+10;
    };
    for(const [index,layer] of this.features.entries()){
      ctx.strokeStyle=['#6998a6','#a39885','#756858'][index];ctx.lineWidth=index===1?clamp(zoom*5,.85,4):.8;
      for(const shape of layer){
        const line=shape.map(onTerrain);
        if(!line.some(([xx,yy],pos)=>visibleAt(xx,yy,shape[pos][2])))continue;
        const roof=index===2?clamp(zoom*7,1,8)*tiltSin:0;
        const path=new Path2D();line.forEach(([xx,yy],pos)=>pos?path.lineTo(xx,yy):path.moveTo(xx,yy));
        if(index!==1){
          ctx.fillStyle=index===2?'#796f60':'#87baca';ctx.fill(path);
          if(roof){ctx.translate(0,-roof);ctx.fillStyle='#ede5d4';ctx.fill(path);}
        }
        ctx.stroke(path);if(roof)ctx.translate(0,roof);
      }
    }
    ctx.strokeStyle='#483f37';ctx.lineWidth=1.2;
    if(showLifts)for(const point of this.towers){
      const [xx,yy]=onTerrain(point),top=yy-tiltSin*clamp(zoom*14,6,25);
      if(!visibleAt(xx,yy,point[2]))continue;
      ctx.beginPath();ctx.moveTo(xx,yy);ctx.lineTo(xx,top);ctx.moveTo(xx-3,top);ctx.lineTo(xx+3,top);ctx.stroke();
    }
    ctx.restore();
  }

  covers(camera){
    return Math.abs(camera.tx-this.anchorX)<=this.pad && Math.abs(camera.ty-this.anchorY)<=this.pad;
  }

  position(camera){
    this.canvas.style.transform=`translate3d(${camera.tx-this.anchorX-this.pad}px,${camera.ty-this.anchorY-this.pad}px,0)`;
  }

  render(camera, width, height, moving, showDetails, showLifts) {
    this.anchorX=camera.tx;this.anchorY=camera.ty;
    this.pad=Math.min(112,Math.floor(Math.min(width,height)*.28));
    const across=width+2*this.pad,down=height+2*this.pad;
    const budget = moving ? Math.min(245000,width*height)/(across*down) : 2450000/(width*height);
    const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(budget));
    const cols = Math.max(1,Math.round(across*ratio)), rows = Math.max(1,Math.round(down*ratio));
    this.canvas.style.width=across+'px';this.canvas.style.height=down+'px';
    const resized=this.canvas.width!==cols || this.canvas.height!==rows || !this.image;
    if (resized) {
      this.canvas.width = cols;
      this.canvas.height = rows;
      this.image = this.context.createImageData(cols,rows);
      this.pixels = new Uint32Array(this.image.data.buffer);
    }
    const rootMargin=Math.ceil(72*ratio)+1;
    if (resized || rootMargin>this.rootMargin) {
      this.rootMargin=rootMargin;
      this.rootSide=Math.ceil(this.rootMargin*.3)+1;
      this.depthStride=cols+2*this.rootSide;
      this.depth = new Float32Array(this.depthStride*(rows+this.rootMargin));
    }
    const {screenX,screenY,heights,side,light,depth,pixels} = this;
    const wood=showDetails&&this.canopy;
    const {sine,cosine,tiltCos,tiltSin,zoom,tx,ty} = camera;
    const unit = zoom*ratio;
    pixels.fill(0xffeee9e1);
    depth.fill(0);
    for (let row=0; row<side; row++) {
      const south = (row-(side-1)/2)*this.step;
      for (let col=0; col<side; col++) {
        const east = (col-(side-1)/2)*this.step;
        const index = row*side+col;
        screenX[index] = (tx+this.pad)*ratio+unit*(east*cosine-south*sine);
        screenY[index] = (ty+this.pad)*ratio+unit*((east*sine+south*cosine)*tiltCos-(heights[index]-this.origin[2])*tiltSin*1.25);
      }
    }
    const contourWidth = Math.max(.55, Math.min(2, .27/unit));
    const {depthStride,rootSide}=this;
    const scale=Math.min(2.65,zoom*tiltSin*2.32);
    const reach=wood&&tiltSin>.1?Math.ceil(Math.max(4.4,27*scale)*ratio)+1:0;
    const margin=reach?Math.ceil(reach*.3)+1:0;
    function face(first,second,third) {
      const startX=screenX[first], startY=screenY[first];
      const left=Math.max(-margin,Math.ceil(Math.min(startX,screenX[second],screenX[third])));
      const right=Math.min(cols-1+margin,Math.floor(Math.max(startX,screenX[second],screenX[third])));
      if (left>right) return;
      const top=Math.max(0,Math.ceil(Math.min(startY,screenY[second],screenY[third])));
      const bottom=Math.min(rows-1+reach,Math.floor(Math.max(startY,screenY[second],screenY[third])));
      if (top>bottom) return;
      const ax=screenX[second]-startX, ay=screenY[second]-startY;
      const bx=screenX[third]-startX, by=screenY[third]-startY;
      const determinant=ax*by-bx*ay;
      if (determinant<=.00001) return;
      const deltaU=by/determinant, deltaV=-ay/determinant;
      const base=heights[first], dzU=heights[second]-base, dzV=heights[third]-base;
      const shade=light[first], lightU=light[second]-shade, lightV=light[third]-shade;
      const start=wood?wood[first]:0,greenU=wood?wood[second]-start:0,greenV=wood?wood[third]-start:0;
      for (let row=top;row<=bottom;row++) {
        let weightU=((left-startX)*by-(row-startY)*bx)/determinant;
        let weightV=((row-startY)*ax-(left-startX)*ay)/determinant;
        const depthStart=row*depthStride+rootSide;
        for (let col=left;col<=right;col++,weightU+=deltaU,weightV+=deltaV) {
          if (weightU<-.00001 || weightV<-.00001 || weightU+weightV>1.00001) continue;
          const altitude=base+weightU*dzU+weightV*dzV;
          if (depth[depthStart+col]>=altitude) continue;
          depth[depthStart+col]=altitude;
          if(row>=rows||col<0||col>=cols)continue;
          const offset=row*cols+col;
          const contour=Math.abs(altitude-50*Math.round(altitude/50));
          const tint=shade+lightU*weightU+lightV*weightV+(contour<contourWidth ? .19*(1-contour/contourWidth) : 0);
          const leaf=start+weightU*greenU+weightV*greenV;
          const frost=leaf*(.9+.1*((grove(offset)>>>24)/255));
          pixels[offset]=0xff000000 | ((250-44*tint-63*frost)<<16) | ((252-74*tint-82*frost)<<8) | (252-100*tint-108*frost);
        }
      }
    }
    for (let row=0;row<side-1;row++) {
      for (let col=0;col<side-1;col++) {
        const index=row*side+col;
        face(index,index+1,index+side);
        face(index+1,index+side+1,index+side);
      }
    }
    if(wood)this.drawForest(camera,ratio,cols,rows,width,moving,scale);
    this.context.putImageData(this.image,0,0);
    if(wood&&!moving)this.landscape(camera,ratio,cols,rows,showLifts);
  }
}
