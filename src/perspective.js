'use strict';

const reliefScale=1.35;

function slopeWidth(item,detail){
  const {value,ref}=widthFor(item,detail);
  if(ref&&(!comparable(ref)||!['整道','具名分段'].includes(ref.range)||!['均宽','宽度','约宽'].includes(ref.kind)))return null;
  return value;
}

function ribbonWidth(item,detail,span){
  if(isLift(item))return clamp(span*.0018,3,12);
  const metres=slopeWidth(item,detail);
  if(metres>0)return metres*1.3;
  return Math.min(/连接|联络/.test(item.name)?24:48,span*.032);
}

class Perspective {
  constructor(mountain,camera){
    this.land=mountain;
    this.camera=camera;
    this.span=(mountain.side-1)*mountain.step;
    this.peak=-Infinity;this.bottom=Infinity;
    for(const altitude of mountain.heights){
      this.peak=Math.max(this.peak,altitude);this.bottom=Math.min(this.bottom,altitude);
    }
    this.distance=Math.max(this.span*.49,(this.peak-mountain.origin[2]+10)*reliefScale*4);
  }

  elevation(east,south){
    const {origin,step,side,heights}=this.land;
    const col=(east-origin[0])/step+(side-1)/2,row=(south-origin[1])/step+(side-1)/2;
    if(col< -1e-7||row< -1e-7||col>side-1+1e-7||row>side-1+1e-7)return null;
    const left=clamp(Math.floor(col),0,side-2),top=clamp(Math.floor(row),0,side-2);
    const first=top*side+left,across=col-left,down=row-top;
    if(across+down<=1)return heights[first]*(1-across-down)+heights[first+1]*across+heights[first+side]*down;
    return heights[first+side+1]*(across+down-1)+heights[first+side]*(1-across)+heights[first+1]*(1-down);
  }

  scaleAt(along,high){
    const {zoom,tiltCos,tiltSin}=this.camera;
    return zoom*this.distance/(this.distance-along*tiltSin-high*tiltCos);
  }

  project(point){
    const {cosine,sine,tiltCos,tiltSin,tx,ty}=this.camera;
    const {origin}=this.land;
    const east=point[0]-origin[0],south=point[1]-origin[1];
    const high=((this.elevation(point[0],point[1])??point[2])-origin[2])*reliefScale;
    const along=east*sine+south*cosine;
    const scale=this.scaleAt(along,high);
    return [tx+scale*(east*cosine-south*sine),ty+scale*(along*tiltCos-high*tiltSin)];
  }

  eye(){
    const {cosine,sine,tiltCos,tiltSin}=this.camera;
    const [east,south,altitude]=this.land.origin;
    return [east+this.distance*sine*tiltSin,south+this.distance*cosine*tiltSin,altitude+this.distance*tiltCos/reliefScale];
  }

  sees([east,south]){
    const altitude=this.elevation(east,south);
    if(altitude==null)return false;
    const eye=this.eye();
    return this.intersect(eye,east-eye[0],south-eye[1],altitude+.25-eye[2],1)==null;
  }

  surfaceAt(xx,yy){
    const {cosine,sine,tiltCos,tiltSin,zoom,tx,ty}=this.camera;
    const across=(xx-tx)/zoom,down=(yy-ty)/zoom;
    const along=down*tiltCos-this.distance*tiltSin;
    const dx=cosine*across+sine*along,dy=cosine*along-sine*across;
    const dz=-(down*tiltSin+this.distance*tiltCos)/reliefScale;
    return this.intersect(this.eye(),dx,dy,dz);
  }

  intersect([eyeX,eyeY,eyeZ],dx,dy,dz,limit=Infinity){
    if(dz>=0)return null;
    let start=Math.max(0,(this.peak+1-eyeZ)/dz),end=Math.min(limit,(this.bottom-1-eyeZ)/dz);
    for(const [origin,delta] of [[eyeX-this.land.origin[0],dx],[eyeY-this.land.origin[1],dy]]){
      if(!delta){if(Math.abs(origin)>this.span/2)return null;continue;}
      const middle=-origin/delta,half=this.span/2/Math.abs(delta);
      start=Math.max(start,middle-half);end=Math.min(end,middle+half);
    }
    if(start>=end)return null;
    const {origin,step}=this.land;
    const east=eyeX-origin[0]+this.span/2,south=eyeY-origin[1]+this.span/2;
    const crossing=(offset,delta)=>{
      if(!delta)return Infinity;
      const cell=(offset+start*delta)/step;
      const boundary=delta>0?Math.floor(cell)+1:Math.ceil(cell)-1;
      return (boundary*step-offset)/delta;
    };
    let col=crossing(east,dx),row=crossing(south,dy),diagonal=crossing(east+south,dx+dy);
    const gap=part=>eyeZ+dz*part-this.elevation(eyeX+dx*part,eyeY+dy*part);
    let previous=gap(start);
    while(start<end){
      const next=Math.min(end,col,row,diagonal),current=gap(next);
      if(current<=1e-7){
        const part=previous<=1e-7?start:start+(next-start)*Math.min(1,previous/(previous-current));
        return [eyeX+dx*part,eyeY+dy*part,eyeZ+dz*part];
      }
      if(next===col)col+=step/Math.abs(dx);
      if(next===row)row+=step/Math.abs(dy);
      if(next===diagonal)diagonal+=step/Math.abs(dx+dy);
      previous=current;start=next;
    }
    return null;
  }

  constrain(width,height){
    const {camera,land}=this;
    const centerX=width/2,centerY=height/2;
    const inside=point=>point&&Math.max(Math.abs(point[0]-land.origin[0]),Math.abs(point[1]-land.origin[1]))<=this.span*.34;
    let focus=this.surfaceAt(centerX,centerY);
    if(!inside(focus)){
      const [left,top]=this.project(land.origin);
      const dx=centerX-left,dy=centerY-top;
      let low=0,high=1;
      for(let pass=0;pass<12;pass++){
        const part=(low+high)/2,hit=this.surfaceAt(left+dx*part,top+dy*part);
        if(inside(hit))low=part;else high=part;
      }
      camera.tx+=dx*(1-low);camera.ty+=dy*(1-low);
      focus=this.surfaceAt(centerX,centerY);
    }
    if(!focus)return camera.zoom;
    const along=(focus[0]-land.origin[0])*camera.sine+(focus[1]-land.origin[1])*camera.cosine;
    return this.scaleAt(along,(focus[2]-land.origin[2])*reliefScale);
  }

  pick(xx,yy,items){
    const hit=this.surfaceAt(xx,yy);
    let best,nearest=Infinity,screenGap=11;
    for(const item of items){
      if(!item.screen)continue;
      const half=ribbonWidth(item,this.land.detail,this.span)/2;
      for(let index=1;index<item.points.length;index++){
        const start=item.points[index-1],end=item.points[index];
        const dx=end[0]-start[0],dy=end[1]-start[1];
        if(hit){
          const part=clamp(((hit[0]-start[0])*dx+(hit[1]-start[1])*dy)/(dx*dx+dy*dy||1),0,1);
          const gap=Math.hypot(hit[0]-start[0]-dx*part,hit[1]-start[1]-dy*part);
          if(gap<half&&gap<nearest){nearest=gap;best=item;}
        }
        if(nearest!==Infinity)continue;
        const [left,top]=item.screen[index-1],[right,bottom]=item.screen[index];
        const across=right-left,down=bottom-top;
        const part=clamp(((xx-left)*across+(yy-top)*down)/(across*across+down*down||1),0,1);
        const gap=Math.hypot(xx-left-across*part,yy-top-down*part);
        if(gap<screenGap&&this.sees([start[0]+dx*part,start[1]+dy*part])){screenGap=gap;best=item;}
      }
    }
    return best;
  }
}
