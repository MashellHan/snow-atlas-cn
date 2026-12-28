'use strict';

const mapProjection=`#version 300 es
precision highp float;
uniform vec4 angles, viewport;
uniform float range, span;
layout(location=0) in vec3 position;
out vec2 mapUV;
out float depth;
void projectTerrain(vec3 point){
  vec2 rotated=vec2(point.x*angles.x-point.y*angles.y,dot(point.xy,angles.yx));
  float down=rotated.y*angles.z-point.z*angles.w;
  float forward=range-dot(vec2(rotated.y,point.z),angles.wz);
  gl_Position=vec4(viewport.xy*forward+viewport.zw*vec2(rotated.x,down),forward-.04*range,forward);
  mapUV=position.xy/span+.5;
  depth=forward/range;
}`;

const alpineLight=`#version 300 es
precision highp float;
uniform sampler2D image;
in vec2 mapUV;
in float depth;
out vec4 pixel;
vec4 atmosphere(vec3 color,float opacity){
  vec2 edge=abs(mapUV-.5);
  float rim=smoothstep(.36,.5,max(edge.x,edge.y));
  float haze=smoothstep(1.,1.95,depth)*.49;
  float alpha=opacity*(1.-rim);
  return vec4(mix(color,vec3(.79,.86,.94),haze+rim*.34)*alpha,alpha);
}`;

const slopeVertex=`
layout(location=1) in vec4 terrain;
uniform float wooded;
out vec2 shade;
void main(){
  vec3 normal=normalize(vec3(-terrain.xy,1.));
  float sun=dot(normal,vec3(.77,-.47,.43));
  shade=vec2(clamp(.38+sun*.68+terrain.z,.0,1.),terrain.w*wooded);
  projectTerrain(position);
}`;

const slopeFragment=`
in vec2 shade;
uniform sampler2D ribbons;
uniform vec4 highlight;
uniform float wooded;
float edge(float distanceToEdge,float blur){
  return smoothstep(-blur,blur,distanceToEdge);
}
void main(){
  vec3 snow=mix(vec3(.32,.40,.56),vec3(.83,.86,.92),shade.x);
  snow-=vec3(.15,.14,.12)*shade.y;
  vec4 ink=texture(image,mapUV)*wooded;
  vec3 ground=snow*(1.-ink.a)+ink.rgb;
  vec4 field=(texture(ribbons,mapUV)*255.-48.)/3.;
  float blur=clamp(fwidth(field.r)*.55,.4,13.);
  float stripe=cos(2.3*field.r)*.014*max(0.,1.-blur);
  vec3 piste=mix(vec3(.75,.82,.97),vec3(1.),shade.x)+stripe;
  ground=mix(ground,ground*.84,edge(field.r+2.5,blur+1.));
  ground=mix(ground,piste*(highlight.a>0.?.91:1.),edge(field.r,blur));
  float rim=clamp(fwidth(field.g)*.55,.4,10.);
  vec3 accent=mix(vec3(1.),highlight.rgb,edge(field.g-highlight.a,rim));
  ground=mix(ground,vec3(.09,.17,.29),edge(field.g+2.5,rim));
  ground=mix(ground,accent,edge(field.g,rim));
  float cable=clamp(fwidth(field.b)*.55,.6,9.);
  ground=mix(ground,vec3(.98,.99,1.),edge(field.b+2.,cable));
  ground=mix(ground,vec3(.47,.23,.09),edge(min(field.b,field.a),cable));
  pixel=atmosphere(ground,1.);
}`;

const firVertex=`
layout(location=1) in vec2 tree;
uniform sampler2D ribbons;
out vec2 branch;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 across=vec2(angles.x,-angles.y)*(corner.x-.5)*.73;
  vec2 away=position.xy-range*angles.yx*angles.w;
  vec2 reach=away*tree.x/max(range*angles.z-position.z,tree.x*1.5);
  float size=tree.x;
  for(int step=1;step<=4;step++){
    float part=float(step)*.25;
    vec2 location=.5+(position.xy+reach*part)/span;
    vec3 band=textureLod(ribbons,clamp(location,.01,.99),0.).rgb;
    float clear=1.-smoothstep(.11,.22,max(band.r,band.b));
    size=min(size,tree.x*mix(part*.78,1.,clear));
  }
  projectTerrain(position+vec3(across,.943-corner.y)*size);
  branch=vec2((tree.y+mix(.04,.96,corner.x))/12.,corner.y);
}`;

const firFragment=`
in vec2 branch;
void main(){
  vec4 needles=texture(image,branch);
  if(needles.a<.19)discard;
  vec3 frost=needles.rgb/needles.a;
  frost=mix(frost,vec3(.67,.76,.93),.32)+.16*(1.-branch.y)+.12*(.5-fract(branch.x*12.));
  pixel=atmosphere(frost,smoothstep(.19,.69,needles.a));
}`;

function landscapeLayer(gl,vertex,fragment,instanced){
  const program=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,mapProjection+vertex],[gl.FRAGMENT_SHADER,alpineLight+fragment]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const uniforms={};
  for(const name of ['angles','viewport','range','span','wooded','ribbons','highlight'])uniforms[name]=gl.getUniformLocation(program,name);
  const array=gl.createVertexArray(),vertices=gl.createBuffer(),texture=gl.createTexture();
  gl.bindVertexArray(array);gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  const stride=instanced?5:7;
  for(const index of [0,1]){
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,index?stride-3:3,gl.FLOAT,false,stride*4,index*12);
    if(instanced)gl.vertexAttribDivisor(index,1);
  }
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return {program,uniforms,array,vertices,texture};
}

function slopeMesh({heights,side,step,origin,canopy}){
  const vertices=new Float32Array(heights.length*7),indices=new Uint32Array(6*(side-1)**2);
  const slope=reliefScale/(2*step);
  let offset=0;
  for(let row=0;row<side;row++)for(let col=0;col<side;col++){
    const index=row*side+col,base=index*7;
    const sample=(across,down)=>heights[clamp(row+down,0,side-1)*side+clamp(col+across,0,side-1)];
    vertices[base]=(col-(side-1)/2)*step;
    vertices[base+1]=(row-(side-1)/2)*step;
    vertices[base+2]=(heights[index]-origin[2])*reliefScale;
    vertices[base+3]=(sample(1,0)-sample(-1,0))*slope;
    vertices[base+4]=(sample(0,1)-sample(0,-1))*slope;
    const mean=(sample(-4,0)+sample(4,0)+sample(0,-4)+sample(0,4))/4;
    vertices[base+5]=clamp((heights[index]-mean)*.36/step,-.19,.21);
    vertices[base+6]=canopy?.[index]||0;
    if(col===side-1||row===side-1)continue;
    indices[offset++]=index;indices[offset++]=index+1;indices[offset++]=index+side;
    indices[offset++]=index+1;indices[offset++]=index+side+1;indices[offset++]=index+side;
  }
  return {vertices,indices};
}

function mapBrush(view,resolution){
  const tile=document.createElement('canvas');tile.width=tile.height=resolution;
  const brush=tile.getContext('2d'),factor=resolution/view.span;
  brush.translate(resolution/2,resolution/2);brush.scale(factor,factor);
  brush.translate(-view.land.origin[0],-view.land.origin[1]);
  brush.lineJoin=brush.lineCap='round';
  return brush;
}

function traceMap(brush,points,tint,weight){
  brush.beginPath();brush.moveTo(points[0][0],points[0][1]);
  for(let index=1;index<points.length;index++)brush.lineTo(points[index][0],points[index][1]);
  if(weight){brush.strokeStyle=tint;brush.lineWidth=weight;brush.stroke();}
  else{brush.fillStyle=tint;brush.fill();}
}

function treeLayer(view,routes,brush){
  const {side,step,origin,groves,detail}=view.land;
  if(!groves?.length)return new Float32Array();
  const guard=mapBrush(view,768),scale=768/view.span;
  for(const route of routes){
    const width=ribbonWidth(route,detail,view.span);
    traceMap(guard,route.points,'black',width+Math.min(24,step));
  }
  const mask=guard.getImageData(0,0,768,768).data;
  const shadow=document.createElement('canvas');shadow.width=shadow.height=32;
  const pen=shadow.getContext('2d'),fade=pen.createRadialGradient(16,16,0,16,16,16);
  fade.addColorStop(0,'#203b5b94');fade.addColorStop(1,'#29466100');pen.fillStyle=fade;pen.fillRect(0,0,32,32);
  const trees=new Float32Array(groves.length*10);
  let offset=0;
  function add(index,tree,ratio){
    const {first,second,variant,metres}=tree;
    const spread=step*.78/5.5,along=tree.along*spread,across=tree.across*spread;
    const col=index%side,row=Math.floor(index/side);
    const east=step*(col-(side-1)/2+(first%side-col)*along+(second%side-col)*across);
    const south=step*(row-(side-1)/2+(Math.floor(first/side)-row)*along+(Math.floor(second/side)-row)*across);
    if(mask[(Math.floor(384+south*scale)*768+Math.floor(384+east*scale))*4+3])return;
    const altitude=view.elevation(origin[0]+east,origin[1]+south);
    const size=metres*Math.min(step/9,2.72)*ratio;
    trees[offset++]=east;trees[offset++]=south;trees[offset++]=(altitude-origin[2])*reliefScale;
    trees[offset++]=size;trees[offset++]=variant;
    brush.drawImage(shadow,origin[0]+east-size*.67,origin[1]+south-size*.21,size*.95,size*.69);
  }
  for(const {index,adult,young,seed} of groves){
    const col=index%side,row=Math.floor(index/side);
    const cluster=.67+.17*Math.sin(col*.83+row*.24)+.17*Math.cos(row*.61-col*.31);
    if((seed&65535)/65535>cluster)continue;
    add(index,adult,1);
    if(young&&seed%2===0&&cluster>.63)add(index,young,.71);
  }
  return trees.subarray(0,offset);
}

function ribbonField(view,items,selection,resolution){
  const {land,span}=view,unit=span/resolution;
  const pixels=new Uint8Array(resolution*resolution*4);
  const west=land.origin[0]-span/2+unit/2,north=land.origin[1]-span/2+unit/2;
  const encode=metres=>clamp(Math.round(48+metres*3),0,255);
  for(const item of items){
    const lift=isLift(item),active=selection===item;
    const radius=ribbonWidth(item,land.detail,span)*(lift&&active?.85:.5);
    const padding=radius+16;
    let length=0;
    for(let index=1;index<item.points.length;index++){
      const [east,south]=item.points[index-1],[endX,endY]=item.points[index];
      const dx=endX-east,dy=endY-south,squared=dx*dx+dy*dy;
      const distance=Math.sqrt(squared);
      const left=Math.max(0,Math.ceil((Math.min(east,endX)-west-padding)/unit));
      const right=Math.min(resolution-1,Math.floor((Math.max(east,endX)-west+padding)/unit));
      const top=Math.max(0,Math.ceil((Math.min(south,endY)-north-padding)/unit));
      const bottom=Math.min(resolution-1,Math.floor((Math.max(south,endY)-north+padding)/unit));
      for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
        const across=west+unit*col-east,down=north+unit*row-south;
        const part=clamp((across*dx+down*dy)/(squared||1),0,1);
        const value=encode(radius-Math.sqrt((across-dx*part)**2+(down-dy*part)**2));
        const offset=(row*resolution+col)*4;
        if(!lift){
          pixels[offset]=Math.max(pixels[offset],value);
          if(active)pixels[offset+1]=Math.max(pixels[offset+1],value);
        }else if(value>pixels[offset+2]){
          const period=radius*12;
          pixels[offset+2]=value;
          pixels[offset+3]=encode(Math.abs((length+distance*part)%period-period/2)-period*.19);
        }
      }
      length+=distance;
    }
  }
  return pixels;
}

class Landscape {
  constructor(canvas){
    const gl=this.gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
    if(!gl)throw Error('WebGL 2');
    this.slope=landscapeLayer(gl,slopeVertex,slopeFragment,false);
    this.indices=gl.createBuffer();
    this.bands=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,this.bands);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    this.firs=landscapeLayer(gl,firVertex,firFragment,true);
    winterCrowns??=firSheet();
    const {width,height,pixels}=winterCrowns[0];
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(pixels.buffer));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,4);gl.generateMipmap(gl.TEXTURE_2D);
    gl.enable(gl.DEPTH_TEST);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  }

  prepare(view,routes){
    const {gl,slope,firs}=this,{land}=view;
    const {vertices,indices}=slopeMesh(land);
    gl.bindVertexArray(slope.array);gl.bindBuffer(gl.ARRAY_BUFFER,slope.vertices);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    slope.count=indices.length;
    const brush=mapBrush(view,1024);
    const trees=treeLayer(view,routes,brush);
    for(const [type,shapes] of (land.features||[]).entries()){
      for(const shape of shapes){
        if(type===2)traceMap(brush,shape,'#526b82',5);
        traceMap(brush,shape,['#417da1','#8293a8','#e0e8ec'][type],type===1?5:0);
      }
    }
    gl.bindTexture(gl.TEXTURE_2D,slope.texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,brush.canvas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindVertexArray(firs.array);gl.bindBuffer(gl.ARRAY_BUFFER,firs.vertices);
    gl.bufferData(gl.ARRAY_BUFFER,trees,gl.STATIC_DRAW);firs.count=trees.length/5;
    this.view=view;this.detail=land.detail;this.items=null;
  }

  render(view,width,height,routes,items,selection,nature){
    const {gl,slope,firs}=this,{canvas}=gl;
    if(gl.isContextLost())throw Error('3D');
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(2200000/(width*height)));
    const across=Math.round(width*ratio),down=Math.round(height*ratio);
    if(canvas.width!==across||canvas.height!==down){canvas.width=across;canvas.height=down;}
    if(this.view!==view||this.detail!==view.land.detail)this.prepare(view,routes);
    if(this.items!==items||this.selection!==selection){
      const size=view.span<1400?512:view.span<5600?1024:1536;
      const plotted=selection&&!items.includes(selection)?[...items,selection]:items;
      const field=ribbonField(view,plotted,selection,size);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.bands);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,field);
      gl.activeTexture(gl.TEXTURE0);
      if(gl.getError()!==gl.NO_ERROR)throw Error('3D');
      this.items=items;this.selection=selection;
    }
    const {cosine,sine,tiltCos,tiltSin,zoom,tx,ty}=view.camera,focal=zoom*view.distance;
    function bind(layer){
      gl.bindVertexArray(layer.array);gl.useProgram(layer.program);gl.bindTexture(gl.TEXTURE_2D,layer.texture);
      const {angles,viewport,range,span}=layer.uniforms;
      gl.uniform4f(angles,cosine,sine,tiltCos,tiltSin);
      gl.uniform4f(viewport,2*tx/width-1,1-2*ty/height,2*focal/width,-2*focal/height);
      gl.uniform1f(range,view.distance);gl.uniform1f(span,view.span);
    }
    gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    bind(slope);gl.uniform1f(slope.uniforms.wooded,nature?1:0);
    gl.uniform1i(slope.uniforms.ribbons,1);
    const color=selection?parseInt(colors[selection.level].slice(1),16):0;
    const inset=selection?ribbonWidth(selection,view.land.detail,view.span)*.12:0;
    gl.uniform4f(slope.uniforms.highlight,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,inset);
    gl.drawElements(gl.TRIANGLES,slope.count,gl.UNSIGNED_INT,0);
    if(nature&&firs.count){
      bind(firs);gl.uniform1i(firs.uniforms.ribbons,1);gl.enable(gl.BLEND);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,firs.count);gl.disable(gl.BLEND);
    }
  }
}
