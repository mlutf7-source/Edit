import type { Point } from './types';

export interface RasterLineExtraction {
  sourceWidth: number;
  sourceHeight: number;
  paths: Point[][];
}

export interface RasterLineExtractionOptions {
  /** Set false for click-based calibration so hatch filtering cannot hide a selected boundary. */
  suppressHatches?: boolean;
}

const MAX_SIDE = 1000;

function isDarkRow(data: Uint8ClampedArray, width: number, y: number): number {
  let dark = 0;
  for (let x = 0; x < width; x += 2) {
    const offset = (y * width + x) * 4;
    if ((data[offset] + data[offset + 1] + data[offset + 2]) / 3 < 55) dark++;
  }
  return dark / Math.ceil(width / 2);
}

function thin(mask: Uint8Array, width: number, height: number): void {
  const remove: number[] = [];
  let changed = true;
  let iteration = 0;
  while (changed && iteration++ < 24) {
    changed = false;
    for (let phase = 0; phase < 2; phase++) {
      remove.length = 0;
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const i = y * width + x;
          if (!mask[i]) continue;
          const p2 = mask[i - width], p3 = mask[i - width + 1], p4 = mask[i + 1], p5 = mask[i + width + 1];
          const p6 = mask[i + width], p7 = mask[i + width - 1], p8 = mask[i - 1], p9 = mask[i - width - 1];
          const ring = [p2,p3,p4,p5,p6,p7,p8,p9];
          const count = ring.reduce((sum,value)=>sum+value,0);
          if (count < 2 || count > 6) continue;
          let transitions = 0;
          for (let n = 0; n < 8; n++) if (!ring[n] && ring[(n+1)%8]) transitions++;
          if (transitions !== 1) continue;
          if (phase === 0 ? (p2*p4*p6 || p4*p6*p8) : (p2*p4*p8 || p2*p6*p8)) continue;
          remove.push(i);
        }
      }
      if (remove.length) { changed = true; for (const i of remove) mask[i] = 0; }
    }
  }
}

const DIRECTIONS: readonly [number,number][] = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const OPPOSITE = [4,5,6,7,0,1,2,3];

function getNeighbors(mask: Uint8Array, width: number, height: number, index: number): {index:number;direction:number}[] {
  const x=index%width, y=Math.floor(index/width), result:{index:number;direction:number}[]=[];
  for(let direction=0;direction<8;direction++){
    const [dx,dy]=DIRECTIONS[direction], nx=x+dx, ny=y+dy;
    if(nx<0||ny<0||nx>=width||ny>=height)continue;
    if(dx&&dy&&(mask[y*width+nx]||mask[ny*width+x]))continue;
    const next=ny*width+nx;
    if(mask[next])result.push({index:next,direction});
  }
  return result;
}

function tracePaths(mask: Uint8Array, width: number, height: number): number[][] {
  const degrees=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++)if(mask[i])degrees[i]=getNeighbors(mask,width,height,i).length;
  const visited=new Uint8Array(mask.length*8), paths:number[][]=[];
  const trace=(start:number,first:{index:number;direction:number})=>{
    const path=[start];let previous=start,current=first.index;
    visited[start*8+first.direction]=1;visited[current*8+OPPOSITE[first.direction]]=1;
    path.push(current);
    let guard=0;
    while(current!==start&&degrees[current]===2&&guard++<mask.length){
      const next=getNeighbors(mask,width,height,current).find(n=>n.index!==previous&&!visited[current*8+n.direction]);
      if(!next)break;
      visited[current*8+next.direction]=1;visited[next.index*8+OPPOSITE[next.direction]]=1;
      previous=current;current=next.index;path.push(current);
    }
    if(path.length>1)paths.push(path);
  };
  for(let i=0;i<mask.length;i++)if(mask[i]&&degrees[i]!==2){
    for(const neighbor of getNeighbors(mask,width,height,i))if(!visited[i*8+neighbor.direction])trace(i,neighbor);
  }
  for(let i=0;i<mask.length;i++)if(mask[i]){
    for(const neighbor of getNeighbors(mask,width,height,i))if(!visited[i*8+neighbor.direction])trace(i,neighbor);
  }
  return paths;
}

function pathLength(path:number[],width:number):number {
  let length=0;
  for(let i=1;i<path.length;i++){
    const ax=path[i-1]%width, ay=Math.floor(path[i-1]/width), bx=path[i]%width, by=Math.floor(path[i]/width);
    length+=Math.hypot(bx-ax,by-ay);
  }
  return length;
}

/** Removes isolated, repeated short strokes typical of hatch fills while retaining connected contours and roads. */
function suppressHatchPaths(paths:number[][],width:number,height:number):number[][]{
  const maxDimension=Math.max(width,height),shortLimit=maxDimension*.12,clusterRadius=Math.max(72,maxDimension*.1);
  const endpointUse=new Map<number,number>();
  for(const path of paths){
    endpointUse.set(path[0],(endpointUse.get(path[0])??0)+1);
    endpointUse.set(path[path.length-1],(endpointUse.get(path[path.length-1])??0)+1);
  }
  const metrics=paths.map(path=>{
    const first=path[0],last=path[path.length-1];
    let centerX=0,centerY=0;
    for(const index of path){centerX+=index%width;centerY+=Math.floor(index/width);}
    centerX/=path.length;centerY/=path.length;
    const length=pathLength(path,width);
    const connected=first===last||(endpointUse.get(first)??0)>1||(endpointUse.get(last)??0)>1;
    return{path,length,angle:Math.atan2(Math.floor(last/width)-Math.floor(first/width),(last%width)-(first%width)),centerX,centerY,short:length<=shortLimit,connected};
  });
  const grid=new Map<string,typeof metrics>();
  for(const metric of metrics){
    if(!metric.short||metric.connected)continue;
    const key=`${Math.floor(metric.centerX/clusterRadius)},${Math.floor(metric.centerY/clusterRadius)}`;
    const bucket=grid.get(key)??[];bucket.push(metric);grid.set(key,bucket);
  }
  return metrics.filter(candidate=>{
    if(!candidate.short||candidate.connected)return true;
    let repeated=0;
    const cellX=Math.floor(candidate.centerX/clusterRadius),cellY=Math.floor(candidate.centerY/clusterRadius);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const other of grid.get(`${cellX+dx},${cellY+dy}`)??[]){
      if(other===candidate)continue;
      const angleDifference=Math.abs(Math.atan2(Math.sin(2*(candidate.angle-other.angle)),Math.cos(2*(candidate.angle-other.angle)))/2);
      if(angleDifference>.22)continue;
      const lengthRatio=candidate.length?other.length/candidate.length:0;
      if(lengthRatio<.45||lengthRatio>2.2)continue;
      if(Math.hypot(candidate.centerX-other.centerX,candidate.centerY-other.centerY)>clusterRadius)continue;
      if(++repeated>=6)return false;
    }
    return true;
  }).map(metric=>metric.path);
}

function simplify(points:Point[],epsilon:number):Point[]{
  if(points.length<=2)return points;
  const keep=new Uint8Array(points.length);keep[0]=1;keep[points.length-1]=1;
  const stack:[number,number][]=[[0,points.length-1]];
  while(stack.length){
    const [start,end]=stack.pop()!;const first=points[start],last=points[end];let max=0,index=-1;
    const dx=last.x-first.x,dy=last.y-first.y,denominator=dx*dx+dy*dy;
    for(let i=start+1;i<end;i++){
      const p=points[i],t=denominator?Math.max(0,Math.min(1,((p.x-first.x)*dx+(p.y-first.y)*dy)/denominator)):0;
      const distance=Math.hypot(p.x-(first.x+t*dx),p.y-(first.y+t*dy));
      if(distance>max){max=distance;index=i;}
    }
    if(index>=0&&max>epsilon){keep[index]=1;stack.push([start,index],[index,end]);}
  }
  return points.filter((_,index)=>keep[index]===1);
}

/** Replaces pixel stair-stepping with a fitted segment when the raster path is straight. */
function fitStraightPath(points:Point[],tolerance:number):Point[]|null{
  if(points.length<3)return null;
  let samples=points;
  const fit=(values:Point[])=>{
    const mean=values.reduce((sum,p)=>({x:sum.x+p.x/values.length,y:sum.y+p.y/values.length}),{x:0,y:0});
    let xx=0,yy=0,xy=0;
    for(const p of values){const x=p.x-mean.x,y=p.y-mean.y;xx+=x*x;yy+=y*y;xy+=x*y;}
    const angle=.5*Math.atan2(2*xy,xx-yy),axis={x:Math.cos(angle),y:Math.sin(angle)};
    return {mean,axis};
  };
  for(let pass=0;pass<2;pass++){
    const {mean,axis}=fit(samples),normal={x:-axis.y,y:axis.x};
    const inliers=samples.filter(p=>Math.abs((p.x-mean.x)*normal.x+(p.y-mean.y)*normal.y)<=tolerance);
    if(inliers.length<Math.max(3,Math.ceil(points.length*.72)))return null;
    samples=inliers;
  }
  const {mean,axis}=fit(samples);
  let min=Infinity,max=-Infinity,sumSquared=0;
  const normal={x:-axis.y,y:axis.x};
  for(const p of samples){
    const along=(p.x-mean.x)*axis.x+(p.y-mean.y)*axis.y;
    const across=(p.x-mean.x)*normal.x+(p.y-mean.y)*normal.y;
    min=Math.min(min,along);max=Math.max(max,along);sumSquared+=across*across;
  }
  if(max-min<tolerance*3||Math.sqrt(sumSquared/samples.length)>tolerance*.7)return null;
  return [
    {x:mean.x+axis.x*min,y:mean.y+axis.y*min},
    {x:mean.x+axis.x*max,y:mean.y+axis.y*max},
  ];
}

/** Snaps nearby endpoints from different strokes to one junction without merging parallel lines. */
function snapConnectedPathEndpoints(paths:Point[][],tolerance:number):Point[][]{
  const endpoints:{pathIndex:number;point:Point;inward:Point}[]=[];
  const startEndpointIndex:number[]=[],endEndpointIndex:number[]=[];
  paths.forEach((path,pathIndex)=>{
    if(path.length<2)return;
    startEndpointIndex[pathIndex]=endpoints.length;
    endpoints.push({pathIndex,point:path[0],inward:{x:path[1].x-path[0].x,y:path[1].y-path[0].y}});
    const last=path.length-1;
    endEndpointIndex[pathIndex]=endpoints.length;
    endpoints.push({pathIndex,point:path[last],inward:{x:path[last-1].x-path[last].x,y:path[last-1].y-path[last].y}});
  });
  const parent=endpoints.map((_,index)=>index);
  const find=(index:number):number=>{while(parent[index]!==index){parent[index]=parent[parent[index]];index=parent[index];}return index;};
  const unite=(a:number,b:number)=>{const rootA=find(a),rootB=find(b);if(rootA!==rootB)parent[rootB]=rootA;};
  const grid=new Map<string,number[]>(),cellSize=tolerance;
  const cell=(value:number)=>Math.floor(value/cellSize);
  for(let index=0;index<endpoints.length;index++){
    const current=endpoints[index],cx=cell(current.point.x),cy=cell(current.point.y);
    const currentLength=Math.hypot(current.inward.x,current.inward.y)||1;
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const otherIndex of grid.get(`${cx+dx},${cy+dy}`)??[]){
      const other=endpoints[otherIndex];
      if(other.pathIndex===current.pathIndex)continue;
      if(Math.hypot(current.point.x-other.point.x,current.point.y-other.point.y)>tolerance)continue;
      const otherLength=Math.hypot(other.inward.x,other.inward.y)||1;
      const directionDot=(current.inward.x*other.inward.x+current.inward.y*other.inward.y)/(currentLength*otherLength);
      if(directionDot<.96)unite(index,otherIndex);
    }
    const key=`${cx},${cy}`,bucket=grid.get(key)??[];bucket.push(index);grid.set(key,bucket);
  }
  const clusters=new Map<number,number[]>();
  endpoints.forEach((_,index)=>{const root=find(index),members=clusters.get(root)??[];members.push(index);clusters.set(root,members);});
  const replacements=new Map<number,Point>();
  for(const members of clusters.values()){
    if(members.length<2)continue;
    const point=members.reduce((sum,index)=>({x:sum.x+endpoints[index].point.x/members.length,y:sum.y+endpoints[index].point.y/members.length}),{x:0,y:0});
    for(const index of members)replacements.set(index,point);
  }
  return paths.map((path,pathIndex)=>{
    const startIndex=startEndpointIndex[pathIndex]??-1,endIndex=endEndpointIndex[pathIndex]??-1;
    if(startIndex<0||endIndex<0)return path;
    const start=replacements.get(startIndex),end=replacements.get(endIndex);
    if(!start&&!end)return path;
    const next=[...path];if(start)next[0]=start;if(end)next[next.length-1]=end;return next;
  });
}

function buildMask(data:Uint8ClampedArray,width:number,height:number,kind:'dark'|'color'):Uint8Array{
  const mask=new Uint8Array(width*height);
  for(let i=0,p=0;i<mask.length;i++,p+=4){
    const r=data[p],g=data[p+1],b=data[p+2],max=Math.max(r,g,b),min=Math.min(r,g,b),luma=.2126*r+.7152*g+.0722*b;
    // Accept dark/gray drafting ink and muted colored survey strokes across common scan qualities.
    mask[i]=kind==='dark' ? (luma<112&&max-min<58?1:0) : (max-min>42&&max>95?1:0);
  }
  return mask;
}

/** Finds long dark and coloured strokes, thins them, then converts their centerlines to polylines. */
export async function extractRasterLinePaths(url:string,options:RasterLineExtractionOptions={}):Promise<RasterLineExtraction>{
  const image=new Image();
  await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error('تعذر قراءة الصورة لاستخراج خطوطها.'));image.src=url;});
  const sourceWidth=image.naturalWidth,sourceHeight=image.naturalHeight;
  if(!sourceWidth||!sourceHeight)throw new Error('أبعاد الصورة غير صالحة.');
  const scale=Math.min(1,MAX_SIDE/Math.max(sourceWidth,sourceHeight));
  const width=Math.max(1,Math.round(sourceWidth*scale)),height=Math.max(1,Math.round(sourceHeight*scale));
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  if(!context)throw new Error('تعذر تجهيز الصورة للتحليل.');
  context.drawImage(image,0,0,width,height);
  const data=context.getImageData(0,0,width,height).data;
  let top=0,bottom=height;
  while(top<height*.18&&isDarkRow(data,width,top)>.62)top++;
  while(bottom>height*.90&&isDarkRow(data,width,bottom-1)>.62)bottom--;
  if(top>0&&top<8)top=0;
  if(height-bottom>0&&height-bottom<8)bottom=height;
  const output:Point[][]=[];
  const sourceScaleX=sourceWidth/width,sourceScaleY=sourceHeight/height;
  for(const kind of ['dark','color'] as const){
    const mask=buildMask(data,width,height,kind);
    for(let y=0;y<top;y++)mask.fill(0,y*width,(y+1)*width);
    for(let y=bottom;y<height;y++)mask.fill(0,y*width,(y+1)*width);
    thin(mask,width,height);
    const traced=tracePaths(mask,width,height);
    const candidates=options.suppressHatches===false?traced:suppressHatchPaths(traced,width,height);
    for(const path of candidates){
      const length=pathLength(path,width);
      if(length<Math.max(16,Math.max(width,height)*.014))continue;
      const points=path.map(index=>({x:(index%width)*sourceScaleX,y:Math.floor(index/width)*sourceScaleY}));
      const simplified=simplify(points,Math.max(sourceScaleX,sourceScaleY)*1.8);
      const straight=fitStraightPath(points,Math.max(sourceScaleX,sourceScaleY)*2.4);
      if(straight)output.push(straight);
      else if(simplified.length>=2)output.push(simplified);
      if(output.length>=4000)break;
    }
    if(output.length>=4000)break;
  }
  const endpointTolerance=Math.max(sourceWidth,sourceHeight)*.006;
  return {sourceWidth,sourceHeight,paths:snapConnectedPathEndpoints(output,Math.max(4,endpointTolerance))};
}
