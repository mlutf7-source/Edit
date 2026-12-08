import type { Point } from './types';

export interface RasterLineExtraction {
  sourceWidth: number;
  sourceHeight: number;
  paths: Point[][];
}

export interface RasterLineExtractionOptions {
  suppressHatches?: boolean;
}

const MAX_SIDE = 1500;

function buildMask(data: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    mask[i] = (luma < 128 && max - min < 60) || (max - min > 40 && max > 90) ? 1 : 0;
  }
  return mask;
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
  const MIN_HATCH_LINES=4;
  const MIN_LEN_RATIO=0.015;
  const MAX_LEN_RATIO=0.35;
  const MIN_SPACING=2;
  const MAX_SPACING=30;
  const SPACING_TOL=0.35;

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

// 1. تحويل الخطوط الملتقطة إلى خطوط مستقيمة رياضية
function fitStraightPath(points: Point[], tolerance: number): Point[] | null {
  if (points.length < 3) return null;
  let samples = points;
  
  const fit = (values: Point[]) => {
    const mean = values.reduce((sum, p) => ({ x: sum.x + p.x / values.length, y: sum.y + p.y / values.length }), { x: 0, y: 0 });
    let xx = 0, yy = 0, xy = 0;
    for (const p of values) {
      const x = p.x - mean.x, y = p.y - mean.y;
      xx += x * x; yy += y * y; xy += x * y;
    }
    const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
    return { mean, axis: { x: Math.cos(angle), y: Math.sin(angle) } };
  };

  for (let pass = 0; pass < 2; pass++) {
    const { mean, axis } = fit(samples);
    const normal = { x: -axis.y, y: axis.x };
    const inliers = samples.filter(p => Math.abs((p.x - mean.x) * normal.x + (p.y - mean.y) * normal.y) <= tolerance);
    if (inliers.length < Math.max(3, Math.ceil(points.length * 0.75))) return null;
    samples = inliers;
  }

  const { mean, axis } = fit(samples);
  let min = Infinity, max = -Infinity;
  const normal = { x: -axis.y, y: axis.x };
  
  for (const p of samples) {
    const along = (p.x - mean.x) * axis.x + (p.y - mean.y) * axis.y;
    min = Math.min(min, along);
    max = Math.max(max, along);
  }
  
  if (max - min < 10) return null;

  return [
    { x: mean.x + axis.x * min, y: mean.y + axis.y * min },
    { x: mean.x + axis.x * max, y: mean.y + axis.y * max },
  ];
}

// 2. لحم الخطوط المقطوعة (بسبب النصوص)
function mergeLines(paths: Point[][], maxDimension: number): Point[][] {
  if (paths.length < 2) return paths;
  let merged = true;
  let result = [...paths];
  
  const angleTol = 0.05;
  const gapTol = maxDimension * 0.15;

  while (merged) {
    merged = false;
    for (let i = 0; i < result.length; i++) {
      for (let j = i + 1; j < result.length; j++) {
        const l1 = result[i];
        const l2 = result[j];
        
        const dx1 = l1[1].x - l1[0].x;
        const dy1 = l1[1].y - l1[0].y;
        const ang1 = Math.atan2(dy1, dx1);
        
        const dx2 = l2[1].x - l2[0].x;
        const dy2 = l2[1].y - l2[0].y;
        const ang2 = Math.atan2(dy2, dx2);

        let angleDiff = Math.abs(ang1 - ang2);
        if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
        if (Math.min(angleDiff, Math.PI - angleDiff) > angleTol) continue;

        const dist = (p1: Point, p2: Point) => Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const d1 = dist(l1[1], l2[0]); 
        const d2 = dist(l1[1], l2[1]); 
        const d3 = dist(l1[0], l2[0]); 
        const d4 = dist(l1[0], l2[1]); 
        const minDist = Math.min(d1, d2, d3, d4);
        
        if (minDist < gapTol) {
          const newLine = [...l1, ...l2];
          newLine.sort((a, b) => Math.abs(dx1) > Math.abs(dy1) ? a.x - b.x : a.y - b.y);
          result[i] = [newLine[0], newLine[newLine.length - 1]];
          result.splice(j, 1);
          merged = true;
          break;
        }
      }
      if (merged) break;
    }
  }
  return result;
}

// 3. ✅ جديد: توصيل الزوايا (سد الفراغات بين نهايات الخطوط)
function snapCorners(lines: Point[][], tolerance: number): Point[][] {
  const endpoints: { lineIdx: number; ptIdx: number; pt: Point }[] = [];
  lines.forEach((line, idx) => {
    endpoints.push({ lineIdx: idx, ptIdx: 0, pt: line[0] });
    endpoints.push({ lineIdx: idx, ptIdx: 1, pt: line[1] });
  });

  const visited = new Array(endpoints.length).fill(false);

  for (let i = 0; i < endpoints.length; i++) {
    if (visited[i]) continue;
    
    const cluster = [i];
    visited[i] = true;
    
    // البحث عن أي نهايات خطوط أخرى قريبة جداً من هذه النهاية
    for (let j = i + 1; j < endpoints.length; j++) {
      if (visited[j]) continue;
      const p1 = endpoints[i].pt;
      const p2 = endpoints[j].pt;
      if (Math.hypot(p1.x - p2.x, p1.y - p2.y) <= tolerance) {
        cluster.push(j);
        visited[j] = true;
      }
    }

    // إذا وجدنا أكثر من نهاية في نفس المنطقة، نلحمهم في نقطة واحدة (المنتصف)
    if (cluster.length > 1) {
      let sumX = 0;
      let sumY = 0;
      for (const idx of cluster) {
        sumX += endpoints[idx].pt.x;
        sumY += endpoints[idx].pt.y;
      }
      const centerX = sumX / cluster.length;
      const centerY = sumY / cluster.length;
      
      for (const idx of cluster) {
        const ep = endpoints[idx];
        lines[ep.lineIdx][ep.ptIdx] = { x: centerX, y: centerY };
      }
    }
  }
  return lines;
}

export async function extractRasterLinePaths(url: string, options: RasterLineExtractionOptions = {}): Promise<RasterLineExtraction> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('تعذر قراءة الصورة لاستخراج خطوطها.'));
    image.src = url;
  });

  const sourceWidth = image.naturalWidth;
  const sourceHeight = image.naturalHeight;
  if (!sourceWidth || !sourceHeight) throw new Error('أبعاد الصورة غير صالحة.');

  const scale = Math.min(1, MAX_SIDE / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('تعذر تجهيز الصورة للتحليل.');
  
  context.drawImage(image, 0, 0, width, height);
  const data = context.getImageData(0, 0, width, height).data;
  
  const mask = buildMask(data, width, height);
  thin(mask, width, height);
  
  const traced = tracePaths(mask, width, height);
  const candidates = options.suppressHatches === false ? traced : suppressHatchPaths(traced, width, height);
  
  const output: Point[][] = [];
  const sourceScaleX = sourceWidth / width;
  const sourceScaleY = sourceHeight / height;

  for (const path of candidates) {
    const length = pathLength(path, width);
    if (length < Math.max(16, Math.max(width, height) * 0.014)) continue;
    
    const points = path.map(index => ({ x: (index % width) * sourceScaleX, y: Math.floor(index / width) * sourceScaleY }));
    const straight = fitStraightPath(points, Math.max(sourceScaleX, sourceScaleY) * 1.5);
    
    if (straight) {
      output.push(straight);
    } else {
      if (points.length >= 2) output.push([points[0], points[points.length - 1]]);
    }
  }
  
  // 1. لحم الخطوط المقطوعة
  const merged = mergeLines(output, Math.max(sourceWidth, sourceHeight));
  
  // 2. ✅ توصيل الزوايا (بهامش 1.5% من حجم الصورة)
  const finalPaths = snapCorners(merged, Math.max(sourceWidth, sourceHeight) * 0.015);
  
  return { sourceWidth, sourceHeight, paths: finalPaths };
      }
