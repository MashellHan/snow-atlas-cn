'use strict';

function grove(seed){
  let bits=Math.imul(seed+17,0x9e3779b1);
  bits=Math.imul(bits^(bits>>>16),0x45d9f3b);
  return (bits^(bits>>>16))>>>0;
}

let winterCrowns;
function fir(variant){
  const tile=document.createElement('canvas');tile.width=52;tile.height=88;
  const brush=tile.getContext('2d'),layers=10+variant%6;
  brush.fillStyle='#49515b';brush.fillRect(25,8,2,80);
  for(let level=layers;level>0;level--){
    const fraction=level/layers,base=65*fraction;
    for(const side of [-1,1]){
      const noise=grove(variant*50+level*2+side);
      const width=side*(3+fraction*(12+variant%4*2))*(.73+(noise%28)/100);
      const lift=6+fraction*10+noise%5;
      for(const snow of [false,true]){
        brush.fillStyle=snow?(side<0?'#fffaf0':'#bdcfdf'):(side<0?'#546f7c':'#284859');
        brush.beginPath();brush.moveTo(26,base-5);
        brush.quadraticCurveTo(26+width*.35,base+lift*.65,26+width,base+lift);
        brush.lineTo(26+width*.68,base+lift+(snow?-1:5));
        brush.lineTo(26+width*.5,base+lift-2);
        brush.lineTo(26+width*.32,base+lift+(snow?-2:4));
        brush.lineTo(26,base+lift*(snow?.45:1));brush.fill();
      }
    }
  }
  return tile;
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
    for(let index=this.side;index<this.forest.length-this.side;index++){
      if(index%this.side===0||index%this.side===this.side-1)continue;
      const seed=grove(index),neighbors=this.forest[index-1]+this.forest[index+1]+this.forest[index-this.side]+this.forest[index+this.side];
      if(!this.forest[index])continue;
      this.canopy[index]=.22+neighbors*.13+(seed%101)*.0026;
      if(neighbors<3&&seed%5>neighbors)continue;
      this.groves.push({index,seed,neighbors});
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

  landscape(camera,ratio,cols,rows){
    const ctx=this.context;
    ctx.save();ctx.scale(ratio,ratio);ctx.lineJoin='round';
    const {zoom,tiltSin}=camera;
    const onTerrain=point=>{
      const [xx,yy]=project(point);
      return [xx+this.pad,yy+this.pad];
    };
    const visibleAt=(xx,yy,altitude)=>{
      const col=Math.round(xx*ratio),row=Math.round(yy*ratio);
      return col>=0&&col<cols&&row>=0&&row<rows&&this.depth[row*cols+col]<=altitude+10;
    };
    if(tiltSin>.1){
      winterCrowns??=Array.from({length:12},(_,index)=>fir(index));
      const trees=[],budget=cols/ratio-2*this.pad<550?4400:11300;
      const density=Math.min(1,budget/this.groves.length*Math.max(1,zoom*this.step/7));
      ctx.beginPath();
      for(const {index,seed,neighbors} of this.groves){
        if((seed&65535)>density*65535)continue;
        const xx=this.screenX[index]/ratio,yy=this.screenY[index]/ratio;
        if(!visibleAt(xx,yy,this.heights[index]))continue;
        const repeats=neighbors>=3&&zoom*this.step>5?2+(seed%3):1;
        const dx=(this.screenX[index+1]-this.screenX[index-1])/(2*ratio*this.step);
        const dy=(this.screenY[index+1]-this.screenY[index-1])/(2*ratio*this.step);
        const sx=(this.screenX[index+this.side]-this.screenX[index-this.side])/(2*ratio*this.step);
        const sy=(this.screenY[index+this.side]-this.screenY[index-this.side])/(2*ratio*this.step);
        for(let child=0;child<repeats;child++){
          const bits=grove(seed+child),east=bits%11-5,south=(bits>>>8)%11-5;
          const left=xx+east*dx+south*sx,foot=yy+east*dy+south*sy;
          const metres=10+neighbors+(bits>>>16)%12;
          const span=clamp(zoom*metres*tiltSin*1.75,3.2,48);
          ctx.moveTo(left-span*.2,foot);ctx.lineTo(left+metres*(dx+.6*sx),foot+metres*(dy+.6*sy));ctx.lineTo(left+span*.2,foot);
          trees.push({left,foot,span,bits,index});
        }
      }
      ctx.fillStyle='rgba(47,74,112,.29)';ctx.fill();
      trees.sort((first,second)=>first.foot-second.foot);
      for(const {left,foot,span,bits,index} of trees){
        ctx.globalAlpha=clamp(.68+this.light[index]*.24+(foot-this.pad)/(rows/ratio-2*this.pad)*.13,.55,1);
        ctx.drawImage(winterCrowns[bits%12],left-span*.32,foot-span,span*.64,span);
      }
      ctx.globalAlpha=1;
    }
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
    for(const point of this.towers){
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

  render(camera, width, height, moving, showDetails) {
    this.anchorX=camera.tx;this.anchorY=camera.ty;
    this.pad=Math.min(112,Math.floor(Math.min(width,height)*.28));
    const across=width+2*this.pad,down=height+2*this.pad;
    const budget = moving ? Math.min(245000,width*height)/(across*down) : 2450000/(width*height);
    const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(budget));
    const cols = Math.max(1,Math.round(across*ratio)), rows = Math.max(1,Math.round(down*ratio));
    this.canvas.style.width=across+'px';this.canvas.style.height=down+'px';
    if (this.canvas.width !== cols || this.canvas.height !== rows || !this.image) {
      this.canvas.width = cols;
      this.canvas.height = rows;
      this.image = this.context.createImageData(cols,rows);
      this.pixels = new Uint32Array(this.image.data.buffer);
      this.depth = new Float32Array(cols*rows);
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
    function face(first,second,third) {
      const startX=screenX[first], startY=screenY[first];
      const left=Math.max(0,Math.ceil(Math.min(startX,screenX[second],screenX[third])));
      const right=Math.min(cols-1,Math.floor(Math.max(startX,screenX[second],screenX[third])));
      if (left>right) return;
      const top=Math.max(0,Math.ceil(Math.min(startY,screenY[second],screenY[third])));
      const bottom=Math.min(rows-1,Math.floor(Math.max(startY,screenY[second],screenY[third])));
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
        for (let offset=row*cols+left, end=row*cols+right;offset<=end;offset++,weightU+=deltaU,weightV+=deltaV) {
          if (weightU<-.00001 || weightV<-.00001 || weightU+weightV>1.00001) continue;
          const altitude=base+weightU*dzU+weightV*dzV;
          if (depth[offset]>=altitude) continue;
          depth[offset]=altitude;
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
    this.context.putImageData(this.image,0,0);
    if(wood&&!moving)this.landscape(camera,ratio,cols,rows);
  }
}
