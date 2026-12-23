'use strict';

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
    const visibleAt=(xx,yy,altitude)=>{
      const col=Math.round(xx*ratio),row=Math.round(yy*ratio);
      return col>=0&&col<cols&&row>=0&&row<rows&&this.depth[row*cols+col]<=altitude+10;
    };
    for(const [index,layer] of this.features.entries()){
      ctx.strokeStyle=['#6998a6','#a39885','#756858'][index];ctx.lineWidth=index===1?clamp(zoom*5,.85,4):.8;
      for(const shape of layer){
        const line=shape.map(project);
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
    if(tiltSin>.1){
      const stride=Math.max(1,Math.ceil(4/(zoom*this.step)));
      const silhouettes=[new Path2D(),new Path2D(),new Path2D()];
      for(let row=1;row<this.side-1;row+=stride){
        for(let col=1;col<this.side-1;col+=stride){
          const index=row*this.side+col;
          if(!this.forest[index])continue;
          const xx=this.screenX[index]/ratio,yy=this.screenY[index]/ratio;
          if(!visibleAt(xx,yy,this.heights[index]))continue;
          const variety=(index*2654435761)>>>0;
          const span=clamp(zoom*(11+variety%7)*tiltSin,2,25),half=span*.27;
          const path=silhouettes[variety%3];
          path.moveTo(xx-half,yy);path.lineTo(xx,yy-span);path.lineTo(xx+half,yy);path.closePath();
        }
      }
      silhouettes.forEach((path,index)=>{ctx.fillStyle=['#2f5b54','#426f60','#547764'][index];ctx.fill(path);});
    }
    ctx.strokeStyle='#483f37';ctx.lineWidth=1.2;
    for(const point of this.towers){
      const [xx,yy]=project(point),top=yy-tiltSin*clamp(zoom*14,6,25);
      if(!visibleAt(xx,yy,point[2]))continue;
      ctx.beginPath();ctx.moveTo(xx,yy);ctx.lineTo(xx,top);ctx.moveTo(xx-3,top);ctx.lineTo(xx+3,top);ctx.stroke();
    }
    ctx.restore();
  }

  render(camera, width, height, moving, showDetails) {
    const ratio = Math.min(devicePixelRatio || 1, Math.sqrt((moving ? 350000 : 2450000)/(width*height)));
    const cols = Math.max(1,Math.round(width*ratio)), rows = Math.max(1,Math.round(height*ratio));
    if (this.canvas.width !== cols || this.canvas.height !== rows || !this.image) {
      this.canvas.width = cols;
      this.canvas.height = rows;
      this.image = this.context.createImageData(cols,rows);
      this.pixels = new Uint32Array(this.image.data.buffer);
      this.depth = new Float32Array(cols*rows);
    }
    const {screenX,screenY,heights,side,light,depth,pixels} = this;
    const wood=showDetails&&this.forest;
    const {sine,cosine,tiltCos,tiltSin,zoom,tx,ty} = camera;
    const unit = zoom*ratio;
    pixels.fill(0xffeee9e1);
    depth.fill(0);
    for (let row=0; row<side; row++) {
      const south = (row-(side-1)/2)*this.step;
      for (let col=0; col<side; col++) {
        const east = (col-(side-1)/2)*this.step;
        const index = row*side+col;
        screenX[index] = tx*ratio+unit*(east*cosine-south*sine);
        screenY[index] = ty*ratio+unit*((east*sine+south*cosine)*tiltCos-(heights[index]-this.origin[2])*tiltSin*1.25);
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
          pixels[offset]=0xff000000 | ((250-59*tint-74*leaf)<<16) | ((252-82*tint-59*leaf)<<8) | (252-114*tint-95*leaf);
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
