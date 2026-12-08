import type { Point } from './types';

export interface RasterLineExtraction {
  sourceWidth: number;
  sourceHeight: number;
  paths: Point[][];
}

export interface RasterLineExtractionOptions {
  suppressHatches?: boolean;
}

const MAX_SIDE = 1500; // زيادة الدقة لالتقاط الخطوط الرقيقة بشكل أفضل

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

function suppressHatchPaths(paths:number[][],width:number,height:number):number[][]{
  const maxDimension=Math.max(width,height);
  const ANGLE_BUCKET=Math.PI/18;
  const MIN_HATCH_LINES=5;
  const MIN_LEN_RATIO=0.02;
  const MAX_LEN_RATIO=0.35;
  const MIN_SPACING=2;
  const MAX_SPACING=35;
  const SPACING_TOL=0.4;

  const metrics = paths.map(path => {
    const first=path[0], last=path[path.length-1];
    const fx=first%width, fy=Math.floor(first/width);
    const lx=last%width,  ly=Math.floor(last/width);
    const length=pathLength(path,width);
    const rawAngle=Math.atan2(ly-fy,lx-fx);
    const angle=((rawAngle%Math.PI)+Math.PI)%Math.PI;
    const cx=(fx+lx)/2, cy=(fy+ly)/2;
    const nx=-Math.sin(angle), ny=Math.cos(angle);
    const perpOffset=cx*nx+cy*ny;
    return { path, length, angle, cx, cy, perpOffset };
  });

  const isPotentialHatch=(m:typeof metrics[0])=>{
    const ratio=m.length/maxDimension;
    return ratio>=MIN_LEN_RATIO && ratio<=MAX_LEN_RATIO;
  };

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
    group.sort((a,b)=>a.perpOffset-b.perpOffset);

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

// ✅ دالة دمج وتوصيل متطورة (Bridging & Merging)
function robustMerge(paths:Point[][], maxDimension: number):Point[][]{
  if(paths.length<2)return paths;
  
  const angleTol=0.06; 
  const perpTol=4.5; // مسافة عمودية دقيقة جداً (تمنع دمج الجدران المتوازية)
  const largeGapTol=maxDimension * 0.25; // السماح بفجوات ضخمة (لتخطي النصوص)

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
    const nx=-dir.dy, ny=dir.dx;
    return Math.abs((p.x-a.x)*nx+(p.y-a.y)*ny)<=tol;
  };

  let result: Point[][] = [];
  const used = new Uint8Array(paths.length);

  // المرحلة الأولى: دمج الخطوط المتوافقة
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
        
        if(angleDiff(dir.angle,otherDir.angle)>angleTol)continue;

        const head=merged[0], tail=merged[merged.length-1];
        const otherHead=other[0], otherTail=other[other.length-1];
        
        const dHH=Math.hypot(head.x-otherHead.x,head.y-otherHead.y);
        const dHT=Math.hypot(head.x-otherTail.x,head.y-otherTail.y);
        const dTH=Math.hypot(tail.x-otherHead.x,tail.y-otherHead.y);
        const dTT=Math.hypot(tail.x-otherTail.x,tail.y-otherTail.y);

        const min=Math.min(dHH,dHT,dTH,dTT);
        if(min>largeGapTol)continue;

        // تحديد ما إذا كانت النقطة البعيدة على نفس الاستقامة
        const chooseOther = dTH===min||dTT===min;
        const nearPt=chooseOther?otherHead:otherTail;
        if(!farFromLine(nearPt,head,dir,perpTol))continue;

        // الدمج
        if(dTH===min){ merged=[...merged,...other.slice(1)]; }
        else if(dTT===min){ merged=[...merged,...[...other].reverse().slice(1)]; }
        else if(dHH===min){ merged=[...[...other].reverse().slice(0,-1),...merged]; }
        else { merged=[...other.slice(0,-1),...merged]; }

        dir=pathDir(merged);
        used[j]=1;
        changed=true;
      }
    }
    result.push(merged);
  }

  // المرحلة الثانية: سحب أطراف الخطوط وربطها بأقرب خط آخر (إذا كانت قريبة جداً)
  for (let i = 0; i < result.length; i++) {
    for (let isStart = 0; isStart <= 1; isStart++) {
      const pt = isStart ? result[i][0] : result[i][result[i].length - 1];
      let bestDist = maxDimension * 0.05; // مسافة قصوى للربط
      let bestPath = -1;
      let bestPt = null;

      for (let j = 0; j < result.length; j++) {
        if (i === j) continue;
        const p1 = result[j][0];
        const p2 = result[j][result[j].length - 1];
        
        // البحث عن أقرب نقطة على الخط الآخر
        const lineDx = p2.x - p1.x;
        const lineDy = p2.y - p1.y;
        const lenSq = lineDx * lineDx + lineDy * lineDy;
        if (lenSq === 0) continue;
        
        let t = ((pt.x - p1.x) * lineDx + (pt.y - p1.y) * lineDy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        
        const projX = p1.x + t * lineDx;
        const projY = p1.y + t * lineDy;
        const dist = Math.hypot(pt.x - projX, pt.y - projY);

        if (dist < bestDist) {
          bestDist = dist;
          bestPath = j;
          bestPt = { x: projX, y: projY };
        }
      }

      if (bestPt && bestPath !== -1) {
        // سحب الطرف ليلتصق بالخط الآخر
        if (isStart) result[i][0] = bestPt;
        else result[i][result[i].length - 1] = bestPt;
      }
    }
  }

  return result;
}

function buildMask(data:Uint8ClampedArray,width:number,height:number,kind:'dark'|'color'):Uint8Array{
  const mask=new Uint8Array(width*height);
  for(let i=0,p=0;i<mask.length;i++,p+=4){
    const r=data[p],g=data[p+1],b=data[p+2],max=Math.max(r,g,b),min=Math.min(r,g,b),luma=.2126*r+.7152*g+.0722*b;
    mask[i]=kind==='dark' ? (luma<128&&max-min<60?1:0) : (max-min>40&&max>90?1:0);
  }
  return mask;
}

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
      if(points.length>=2) output.push(points);
      if(output.length>=4000)break;
    }
    if(output.length>=4000)break;
  }
  
  // ✅ تطبيق الدمج والتوصيل المتطور
  const merged=robustMerge(output, Math.max(sourceWidth, sourceHeight));
  
  return {sourceWidth,sourceHeight,paths:merged};
                            }
