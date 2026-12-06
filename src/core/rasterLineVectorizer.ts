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

/**
 * ✅ كشف التهشير عبر التباعد المنتظم (Arithmetic Progression)
 * - يعمل حتى لو التهشير ملامس للجدران (متصل)
 * - يكتشف الخطوط المتوازية ذات التباعد المتساوي (نمط التهشير المعماري)
 */
function suppressHatchPaths(paths:number[][],width:number,height:number):number[][]{
  const maxDimension=Math.max(width,height);
  const ANGLE_BUCKET=Math.PI/18;   // 10 درجات
  const MIN_HATCH_LINES=4;         // 4 خطوط متوازية على الأقل
  const MIN_LEN_RATIO=0.02;        // 2% من البعد (خطوط قصيرة جداً قد تكون تفاصيل)
  const MAX_LEN_RATIO=0.40;        // 40% (خطوط أطول = عناصر هيكلية)
  const MIN_SPACING=2;
  const MAX_SPACING=30;
  const SPACING_TOL=0.35;          // 35% تفاوت في التباعد

  const metrics = paths.map(path => {
    const first=path[0], last=path[path.length-1];
    const fx=first%width, fy=Math.floor(first/width);
    const lx=last%width,  ly=Math.floor(last/width);
    const length=pathLength(path,width);
    const rawAngle=Math.atan2(ly-fy,lx-fx);
    // تطبيع الزاوية إلى [0, π) — التهشير لا يفرّق بين الاتجاهين
    const angle=((rawAngle%Math.PI)+Math.PI)%Math.PI;
    const cx=(fx+lx)/2, cy=(fy+ly)/2;
    // الإزاحة العمودية عن نقطة الأصل
    const nx=-Math.sin(angle), ny=Math.cos(angle);
    const perpOffset=cx*nx+cy*ny;
    return { path, length, angle, cx, cy, perpOffset };
  });

  // فلترة أولية: فقط الخطوط بطول مناسب
  const isPotentialHatch=(m:typeof metrics[0])=>{
    const ratio=m.length/maxDimension;
    return ratio>=MIN_LEN_RATIO && ratio<=MAX_LEN_RATIO;
  };

  // تجميع بحسب الزاوية
  const angleGroups=new Map<number,typeof metrics>();
  for(const m of metrics){
    if(!isPotentialHatch(m))continue;
    const key=Math.round(m.angle/ANGLE_BUCKET);
    const arr=angleGroups.get(key)??[];
    arr.push(m);
    angleGroups.set(key,arr);
  }

  const toRemove=new Set<typeof metrics[0]>();

  for(const group of angleGroups.values()){
    if(group.length<MIN_HATCH_LINES)continue;
    // ترتيب حسب الإزاحة العمودية
    group.sort((a,b)=>a.perpOffset-b.perpOffset);

    // البحث عن متتاليات حسابية (تباعد منتظم)
    for(let start=0;start<group.length-MIN_HATCH_LINES+1;start++){
      const cluster:typeof group=[group[start]];
      let lastOffset=group[start].perpOffset;
      let lastSpacing:number|null=null;
      let i=start+1;
      while(i<group.length){
        const spacing=group[i].perpOffset-lastOffset;
        if(spacing<MIN_SPACING){ i++; continue; }
        if(spacing>MAX_SPACING){ break; }

        if(lastSpacing===null){
          cluster.push(group[i]);
          lastSpacing=spacing;
          lastOffset=group[i].perpOffset;
          i++;
        }else if(Math.abs(spacing-lastSpacing)/lastSpacing<=SPACING_TOL){
          cluster.push(group[i]);
          lastOffset=group[i].perpOffset;
          i++;
        }else{
          break;
        }
      }
      if(cluster.length>=MIN_HATCH_LINES){
        for(const m of cluster)toRemove.add(m);
        start+=cluster.length-1;
      }
    }
  }

  return metrics.filter(m=>!toRemove.has(m)).map(m=>m.path);
}

/**
 * ✅ دمج المسارات المتوافقة (Collinear Merge)
 * - يصلح مشكلة تقطيع الخط المستقيم عند تقاطعه مع آخر
 * - يعمل بثلاث مراحل: نفس الاتجاه + مرور بنقطة مشتركة + تباعد صغير
 */
function mergeCollinearPaths(paths:Point[][],angleTol:number=0.08,gapTol:number=15):Point[][]{
  if(paths.length<2)return paths;
  const used=new Uint8Array(paths.length);
  const result:Point[][]=[];

  const pathDir=(p:Point[])=>{
    const a=p[0], b=p[p.length-1];
    const len=Math.hypot(b.x-a.x,b.y-a.y)||1;
    return { dx:(b.x-a.x)/len, dy:(b.y-a.y)/len, angle:Math.atan2(b.y-a.y,b.x-a.x) };
  };

  const angleDiff=(a1:number,a2:number)=>{
    const d=Math.abs(a1-a2);
    return Math.min(d,Math.PI-d);
  };

  const farFromLine=(p:Point, a:Point, dir:{dx:number;dy:number}, tol:number)=>{
    // المسافة العمودية للنقطة عن الخط المار بـ a باتجاه dir
    const nx=-dir.dy, ny=dir.dx;
    return Math.abs((p.x-a.x)*nx+(p.y-a.y)*ny)<=tol;
  };

  for(let i=0;i<paths.length;i++){
    if(used[i])continue;
    used[i]=1;
    let merged=[...paths[i]];
    let dir=pathDir(merged);
    let changed=true;

    while(changed){
      changed=false;
      for(let j=0;j<paths.length;j++){
        if(used[j]||j===i)continue;
        const other=paths[j];
        if(other.length<2)continue;
        const otherDir=pathDir(other);
        // 1) نفس الاتجاه
        if(angleDiff(dir.angle,otherDir.angle)>angleTol)continue;

        const head=merged[0], tail=merged[merged.length-1];
        const otherHead=other[0], otherTail=other[other.length-1];
        const dHH=Math.hypot(head.x-otherHead.x,head.y-otherHead.y);
        const dHT=Math.hypot(head.x-otherTail.x,head.y-otherTail.y);
        const dTH=Math.hypot(tail.x-otherHead.x,tail.y-otherHead.y);
        const dTT=Math.hypot(tail.x-otherTail.x,tail.y-otherTail.y);

        const min=Math.min(dHH,dHT,dTH,dTT);
        // 2) المسافة بين الأطراف صغيرة
        if(min>gapTol)continue;

        // 3) النقطة الأبعد للنقطة الأخرى على نفس الخط
        const chooseOther = dTH===min||dTT===min;
        const nearPt=chooseOther?otherHead:otherTail;
        // 4) هل النقطة البعيدة تقع على استقامة واحدة؟
        if(!farFromLine(nearPt,head,dir,Math.max(6,gapTol*0.6)))continue;

        // دمج: مدّد merged من الطرف الأقرب في اتجاه المدد
        if(dTH===min){ // tail ↔ otherHead
          merged=[...merged,...other.slice(1)];
        }else if(dTT===min){ // tail ↔ otherTail (اقلب)
          merged=[...merged,...[...other].reverse().slice(1)];
        }else if(dHH===min){ // head ↔ otherHead (اقلب وألحق في البداية)
          merged=[...[...other].reverse().slice(0,-1),...merged];
        }else{ // head ↔ otherTail
          merged=[...other.slice(0,-1),...merged];
        }

        dir=pathDir(merged);
        used[j]=1;
        changed=true;
      }
    }
    result.push(merged);
  }
  return result;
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
      // ✅ تقليل الانحراف: من 1.8 إلى 1.0، ومن 2.4 إلى 1.2
      const simplified=simplify(points,Math.max(sourceScaleX,sourceScaleY)*1.0);
      const straight=fitStraightPath(points,Math.max(sourceScaleX,sourceScaleY)*1.2);
      if(straight)output.push(straight);
      else if(simplified.length>=2)output.push(simplified);
      if(output.length>=4000)break;
    }
    if(output.length>=4000)break;
  }
  // ✅ دمج الخطوط المتوافقة (يصلح مشكلة التقطيع)
  const merged=mergeCollinearPaths(
    output,
    Math.max(sourceScaleX,sourceScaleY)*0.08,
    Math.max(8,Math.max(sourceWidth,sourceHeight)*0.012)
  );
  const endpointTolerance=Math.max(sourceWidth,sourceHeight)*.006;
  return {sourceWidth,sourceHeight,paths:snapConnectedPathEndpoints(merged,Math.max(4,endpointTolerance))};
            }
