'use strict';

function decode(data) {
  const {size,grid,routes}=data;
  if (data.format!==1 || !Number.isInteger(size) || size<2 || size>512 || grid[1].length!==size*size-1) throw Error('地形版本不匹配');
  const heights=new Uint16Array(size*size);
  heights[0]=grid[0];
  for (let index=1; index<heights.length; index++) {
    const west=index%size?heights[index-1]:0;
    const north=index>=size?heights[index-size]:0;
    const corner=index>=size&&index%size?heights[index-size-1]:0;
    heights[index]=west+north-corner+grid[1].charCodeAt(index-1)-70;
  }
  data.grid=heights;
  for (const route of routes) {
    const [origin,steps]=route.points;
    if (!steps.length || steps.length%3) throw Error('线路不完整');
    const points=[origin];
    for (let offset=0;offset<steps.length;offset+=3) {
      const last=points[points.length-1];
      points.push([last[0]+steps.charCodeAt(offset)-70,last[1]+steps.charCodeAt(offset+1)-70,last[2]+steps.charCodeAt(offset+2)-70]);
    }
    route.points=points;
  }
  delete data.format;
  return data;
}
