import React from 'react';
import * as THREE from 'three';
import { unionRings, ringArea, insideRing } from '../../core/slabPolygonUnion';
import { computeCorner } from '../Canvas/canvasRenderer/computeCorner';
import type { RoundedCorner, Wall } from '../../core/types';
import {
  extractAllBuildingFootprints,
  polygonToShape,
  getEdgeInfos,
} from '../../core/buildingFootprint3D';

interface Props {
  walls: Wall[];
  aboveWalls?: Wall[];
  roundedCorners?: RoundedCorner[];
  yBottom: number;
  thickness?: number;
  slabColor?: string;
  bottomColor?: string;
  edgeStyle?: 'stone' | 'smooth' | 'none';
  edgeColor?: string;
  railing?: 'none' | 'metal' | 'glass' | 'solid' | 'marble' | 'mashrabiya' | 'marble-glass';
  railingHeight?: number;
  railingColor?: string;
  showLight?: boolean;
  lightColor?: string;
  lightIntensity?: number;
  lightOffset?: number;
  night?: boolean;
}

// ✅ نمط الحجر المتناوب
const STONE_PROUD_WIDTH = 0.20;
const STONE_RECESSED_WIDTH = 0.10;
const STONE_PROUD_DEPTH = 0.015;
const STONE_RECESSED_DEPTH = 0.005;
const STONE_PROUD_COLOR = '#f5f0e8';
const STONE_RECESSED_COLOR = '#d8d0be';
const STONE_OVERLAP = 0.002;
const DEFAULT_BOTTOM_COLOR = '#F8F8F5';

// ✅ الإضاءة
const LIGHT_DEPTH = 0.02;

const MetalBalusters: React.FC<{ length: number; height: number; color: string; spacing?: number }> = ({ length, height, color, spacing = 0.12 }) => {
  const count = Math.max(1, Math.ceil(length / spacing));
  const mesh = React.useMemo(() => {
    const item = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.025, height, 0.025),
      new THREE.MeshStandardMaterial({ color }),
      count,
    );
    item.castShadow = true;
    return item;
  }, [count, height, color]);
  React.useEffect(() => {
    const transform = new THREE.Object3D();
    for (let index = 0; index < count; index++) {
      transform.position.set(-length / 2 + (index + 0.5) * length / count, height / 2, 0);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [mesh, count, length, height]);
  React.useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }, [mesh]);
  return <primitive object={mesh} />;
};

/** A real, instanced crossed-bar panel for the exposed balcony edge. */
const MashrabiyaPanel: React.FC<{ length:number; height:number; color:string }> = ({length,height,color}) => {
  const mesh=React.useMemo(()=>{
    const inset=Math.min(.035,length*.15),left=-length/2+inset,right=length/2-inset,bottom=.055,top=Math.max(bottom,height-.055),spacing=.16;
    const segments:Array<[[number,number],[number,number]]>=[];
    for(const slope of [-1,1]){
      const minB=Math.min(bottom-slope*left,bottom-slope*right),maxB=Math.max(top-slope*left,top-slope*right);
      for(let b=minB;b<=maxB;b+=spacing){
        const hits:Array<[number,number]>=[];
        const add=(x:number,y:number)=>{if(x>=left-.001&&x<=right+.001&&y>=bottom-.001&&y<=top+.001&&!hits.some(p=>Math.hypot(p[0]-x,p[1]-y)<.001))hits.push([x,y]);};
        add(left,slope*left+b);add(right,slope*right+b);
        if(slope!==0){add((bottom-b)/slope,bottom);add((top-b)/slope,top);}
        if(hits.length<2)continue;
        let pair:[number,number]=[0,1],best=-1;
        for(let i=0;i<hits.length;i++)for(let j=i+1;j<hits.length;j++){const d=Math.hypot(hits[i][0]-hits[j][0],hits[i][1]-hits[j][1]);if(d>best){best=d;pair=[i,j];}}
        if(best>.04)segments.push([hits[pair[0]],hits[pair[1]]]);
      }
    }
    const geometry=new THREE.BoxGeometry(1,.022,.04),material=new THREE.MeshStandardMaterial({color,roughness:.62,metalness:.12});
    const bars=new THREE.InstancedMesh(geometry,material,segments.length),transform=new THREE.Object3D();
    segments.forEach(([[x1,y1],[x2,y2]],i)=>{transform.position.set((x1+x2)/2,(y1+y2)/2,0);transform.rotation.set(0,0,Math.atan2(y2-y1,x2-x1));transform.scale.set(Math.hypot(x2-x1,y2-y1),1,1);transform.updateMatrix();bars.setMatrixAt(i,transform.matrix);});
    bars.instanceMatrix.needsUpdate=true;bars.computeBoundingSphere();bars.castShadow=true;bars.receiveShadow=true;
    return bars;
  },[length,height,color]);
  React.useEffect(()=>()=>{mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();},[mesh]);
  return <>
    <primitive object={mesh}/>
    <mesh position={[0,.025,0]}><boxGeometry args={[length,.05,.06]}/><meshStandardMaterial color={color} roughness={.62}/></mesh>
    {[-1,1].map(side=><mesh key={side} position={[side*(length/2-.025),height/2,0]}><boxGeometry args={[.05,height,.06]}/><meshStandardMaterial color={color} roughness={.62}/></mesh>)}
  </>;
};

function buildStonePattern(len: number, startProud: boolean) {
  const stones: {
    offsetAlong: number;
    segLen: number;
    depth: number;
    offset: number;
    color: string;
  }[] = [];
  let pos = 0;
  let isProud = startProud;
  while (pos < len - 0.001) {
    const width = isProud ? STONE_PROUD_WIDTH : STONE_RECESSED_WIDTH;
    const protrude = isProud ? STONE_PROUD_DEPTH : STONE_RECESSED_DEPTH;
    const remaining = len - pos;
    const actualWidth = Math.min(width, remaining);
    if (actualWidth < 0.005) break;
    const offsetAlong = -len / 2 + pos + actualWidth / 2;
    stones.push({
      offsetAlong,
      segLen: actualWidth,
      depth: protrude + STONE_OVERLAP,
      offset: (protrude - STONE_OVERLAP) / 2,
      color: isProud ? STONE_PROUD_COLOR : STONE_RECESSED_COLOR,
    });
    pos += actualWidth;
    isProud = !isProud;
  }
  return { stones, endProud: isProud };
}

export const Slab3D: React.FC<Props> = ({
  walls,
  aboveWalls = [],
  roundedCorners = [],
  yBottom,
  thickness = 0.30,
  slabColor = '#d9d4c8',
  bottomColor = DEFAULT_BOTTOM_COLOR,
  edgeStyle = 'stone', edgeColor = STONE_PROUD_COLOR,
  railing = 'none', railingHeight = 1.1, railingColor = '#526575',
  showLight = false,
  lightColor = '#FFE6A8',
  lightIntensity = 2.5,
  lightOffset = 0.10,
 night = false,
}) => {
  // ✅ استخدام الدالة الجديدة التي تدعم المصفوفة
  const footprintData = React.useMemo(
    () => {
      const footprintsFor = (ws:Wall[]) => {
        const corners = roundedCorners.flatMap(rc=>{
          const a=ws.find(w=>w.id===rc.wallAId), b=ws.find(w=>w.id===rc.wallBId);
          if(!a||!b||a.type!=='exterior'||b.type!=='exterior'||a.curveRadius||b.curveRadius)return [];
          const g=computeCorner(a,b,rc.radius,p=>p,1,1); return g?[g]:[];
        });
        return extractAllBuildingFootprints(ws).map(f=>{
          const polygon=f.polygon.flatMap((p,i)=>{
            const g=corners.find(c=>Math.hypot(c.O.x-p.x,c.O.y-p.y)<0.005);
            if(!g)return [p];
            const prev=f.polygon[(i+f.polygon.length-1)%f.polygon.length], next=f.polygon[(i+1)%f.polygon.length];
            const dist=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y);
            const forward=dist(prev,g.tangentA)+dist(next,g.tangentB)<=dist(prev,g.tangentB)+dist(next,g.tangentA);
            const span=Math.atan2(Math.sin(g.endAngle-g.startAngle),Math.cos(g.endAngle-g.startAngle));
            const pts=Array.from({length:33},(_,j)=>({x:g.center.x+g.radius*Math.cos(g.startAngle+span*j/32),y:g.center.y+g.radius*Math.sin(g.startAngle+span*j/32)}));
            if(dist(prev,forward?g.tangentA:g.tangentB)>dist(prev,p)+0.005 || dist(next,forward?g.tangentB:g.tangentA)>dist(next,p)+0.005)return [p];
            return forward?pts:pts.reverse();
          });
          return {...f,polygon,loops:[polygon,...f.loops.slice(1)]};
        });
      };
      const lower = footprintsFor(walls);
      const upper = footprintsFor(aboveWalls);
      if (!upper.length) return {lower, upper, combined:lower};
      if (!lower.length) return {lower, upper, combined:upper};
      try {
        const all = [...lower, ...upper];
        const rings = unionRings(all.flatMap(f => f.loops), p => all.some(f => insideRing(p,f.polygon) && !f.loops.slice(1).some(r=>insideRing(p,r))));
        const outer = rings.filter(r => ringArea(r) > 0);
        if (!outer.length) return {lower, upper, combined:lower};
        return {lower, upper, combined:outer.map(polygon => ({polygon, valid:true, loops:[polygon, ...rings.filter(r => ringArea(r)<0 && insideRing(r[0],polygon))]}))};
      } catch (error) { console.warn('Slab union failed',error); return {lower, upper, combined:lower}; }
    },
    [walls, aboveWalls, roundedCorners]
  );

  const exposedShapes = React.useMemo(() => {
    const {combined,upper} = footprintData;
    const contains = (f: typeof combined[number], p: {x:number;y:number}) => insideRing(p,f.polygon) && !f.loops.slice(1).some(r=>insideRing(p,r));
    try {
      const rings = unionRings([...combined,...upper].flatMap(f=>f.loops), p=>combined.some(f=>contains(f,p)) && !upper.some(f=>contains(f,p)));
      return rings.filter(r=>ringArea(r)>0).flatMap(r=>{
        const shape=polygonToShape(r); if(!shape)return [];
        for(const h of rings.filter(h=>ringArea(h)<0 && insideRing(h[0],r))) {
          const path=new THREE.Path(h.map(p=>new THREE.Vector2(p.x,p.y))); path.closePath(); shape.holes.push(path);
        }
        return [shape];
      });
    } catch(error) { console.warn('Exposed slab boundary failed',error); return []; }
  }, [footprintData]);
  const footprints=footprintData.combined;
  const lower=footprintData.lower;
  const upper = footprintData.upper;
  if (!footprints || footprints.length === 0) return null;

  const extrudeSettings = {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 4,
  };
  const borderY = thickness / 2;
  const lightY = -LIGHT_DEPTH / 2;
  // Footprints follow the wall axis. Offset fixtures from the actual exterior face.
  const faceOffset = (edge: ReturnType<typeof getEdgeInfos>[number]) => {
    const candidates = walls.filter(w => w.type === 'exterior' && (!w.kind || w.kind === 'wall'));
    let nearest: Wall | undefined; let best = Infinity;
    for (const w of candidates) {
      const dx=w.end.x-w.start.x, dz=w.end.y-w.start.y;
      const t=Math.max(0,Math.min(1,((edge.midX-w.start.x)*dx+(edge.midZ-w.start.y)*dz)/(dx*dx+dz*dz||1)));
      const d=Math.hypot(edge.midX-w.start.x-t*dx,edge.midZ-w.start.y-t*dz);
      if(d<best){best=d;nearest=w;}
    }
    return Math.max(0,nearest?.thickness ?? 0)/2+Math.max(.025,lightOffset);
  };
  const contains = (f: typeof footprints[number], q: {x:number;y:number}) => insideRing(q,f.polygon)&&!f.loops.slice(1).some(r=>insideRing(q,r));
 const balconyLightPoints = showLight && night ? lower.flatMap(f=>getEdgeInfos(f.polygon).flatMap(edge=>{
   const x=edge.midX+edge.outX*faceOffset(edge),z=edge.midZ+edge.outZ*faceOffset(edge);
   const q={x:x+edge.outX*.025,y:z+edge.outZ*.025};
   const exposed=footprints.some(fp=>insideRing(q,fp.polygon)&&!fp.loops.slice(1).some(loop=>insideRing(q,loop))&&!lower.some(r=>contains(r,q)));
   return exposed?[{x,z,key:`${f.polygon.length}-${Math.round(edge.midX*100)}-${Math.round(edge.midZ*100)}`}]:[];
 })).slice(0,2) : [];

  return (
    <group position={[0, yBottom, 0]}>
      {exposedShapes.map((shape,i)=><mesh key={`roof-finish-${i}`} rotation={[Math.PI/2,0,0]} position={[0,thickness+0.001,0]} receiveShadow>
        <shapeGeometry args={[shape]}/><meshStandardMaterial color={slabColor} roughness={0.85} side={THREE.DoubleSide}/>
      </mesh>)}
      {/* ✅ حلقة تكرارية لرسم سقف منفصل لكل مضلع (مبنى) */}
      {footprints.map((footprint, fIdx) => {
        if (!footprint.valid || footprint.polygon.length < 3) return null;
        
        const shape = polygonToShape(footprint.polygon);
        if (!shape) return null;
        for (const ring of footprint.loops.slice(1)) {
          const hole = new THREE.Path();
          hole.moveTo(ring[0].x, ring[0].y);
          ring.slice(1).forEach(p => hole.lineTo(p.x,p.y));
          hole.closePath(); shape.holes.push(hole);
        }
        
        const edges = getEdgeInfos(footprint.polygon);

        let globalIsProud = true;
        const allStones: { edge: any; stone: any; idx: number }[] = [];

        if (edgeStyle === 'stone') edges.forEach((edge, edgeIdx) => {
          if (edgeIdx > 0) {
            const prev = edges[edgeIdx - 1];
            let angleDiff = Math.abs(edge.angle - prev.angle);
            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
            if (angleDiff > 0.1) {
              globalIsProud = true;
            }
          }

          const { stones, endProud } = buildStonePattern(edge.len, globalIsProud);
          globalIsProud = endProud;

          stones.forEach((stone, stoneIdx) => {
            allStones.push({ edge, stone, idx: edgeIdx * 1000 + stoneIdx });
          });
        });

        return (
          <group key={`slab-${fIdx}`}>
            {/* 1) جسم السقف */}
            <mesh
              rotation={[Math.PI / 2, 0, 0]}
              position={[0, thickness, 0]}
              castShadow
              receiveShadow
            >
              <extrudeGeometry args={[shape, extrudeSettings]} />
              <meshStandardMaterial
                attach="material-0"
                color={slabColor}
                roughness={0.85}
                metalness={0.05}
              />
              <meshStandardMaterial
                attach="material-1"
                color={slabColor}
                roughness={0.85}
                metalness={0.05}
              />
            </mesh>

            {/* 2) نمط الحجر المتناوب */}
            {edgeStyle === 'stone' && allStones.map(({ edge, stone, idx }) => {
              const offsetX = Math.cos(edge.angle) * stone.offsetAlong;
              const offsetZ = -Math.sin(edge.angle) * stone.offsetAlong;
              return (
                <mesh
                  key={`stone-${fIdx}-${idx}`}
                  position={[
                    edge.midX + offsetX + edge.outX * stone.offset,
                    borderY,
                    edge.midZ + offsetZ + edge.outZ * stone.offset,
                  ]}
                  rotation={[0, edge.angle, 0]}
                  castShadow
                >
                  <boxGeometry args={[stone.segLen, thickness, stone.depth]} />
                  <meshStandardMaterial
                    color={stone.color === STONE_PROUD_COLOR ? edgeColor : new THREE.Color(edgeColor).multiplyScalar(0.82)}
                    roughness={0.35}
                    metalness={0.1}
                  />
                </mesh>
              );
            })}

            {edgeStyle === 'smooth' && edges.map((edge,i)=>(
              <mesh key={`edge-${i}`} position={[edge.midX+edge.outX*0.009,borderY,edge.midZ+edge.outZ*0.009]} rotation={[0,edge.angle,0]}>
                <boxGeometry args={[edge.len,thickness,0.02]}/><meshStandardMaterial color={edgeColor}/>
              </mesh>
            ))}
            {/* Only exposed edges of intermediate slabs; never automatically enclose the roof. */}
            {railing !== 'none' && upper.length > 0 && edges.map((edge,i)=>{
              const dx=Math.cos(edge.angle), dz=-Math.sin(edge.angle);
              const covered=(t:number)=>upper.some(f=>contains(f,{x:edge.midX+dx*t-edge.outX*0.12,y:edge.midZ+dz*t-edge.outZ*0.12}));
              const n=Math.max(1,Math.ceil(edge.len/0.25));
              const spans: [number,number][]=[];
              for(let j=0;j<n;j++){
                const a=-edge.len/2+j*edge.len/n,b=a+edge.len/n;
                if(covered(a)||covered((a+b)/2)||covered(b))continue;
                const last=spans[spans.length-1]; if(last && Math.abs(last[1]-a)<1e-6)last[1]=b; else spans.push([a,b]);
              }
              return spans.map(([a,b],k)=>{
                const len=b-a, h=Math.max(0.8,Math.min(1.5,railingHeight));
                if(len<0.02)return null;
                return <group key={`rail-${i}-${k}`} position={[edge.midX+dx*(a+b)/2-edge.outX*0.04,thickness,edge.midZ+dz*(a+b)/2-edge.outZ*0.04]} rotation={[0,edge.angle,0]}>
                  {railing === 'solid' && <mesh position={[0,h/2,0]}><boxGeometry args={[len,h,0.08]}/><meshStandardMaterial color={railingColor} roughness={.72}/></mesh>}
                  {railing === 'marble' && <mesh position={[0,h/2,0]}><boxGeometry args={[len,h,0.12]}/><meshStandardMaterial color={railingColor} roughness={.86} metalness={0}/></mesh>}
                  {railing === 'glass' && <mesh position={[0,h/2,0]} renderOrder={2}><boxGeometry args={[len,h,0.018]}/><meshStandardMaterial color={railingColor} transparent opacity={0.38} roughness={.12} metalness={.08} depthWrite={false}/></mesh>}
                  {railing === 'metal' && <MetalBalusters length={len} height={h} color={railingColor}/>}
                  {railing === 'mashrabiya' && <MashrabiyaPanel length={len} height={h} color={railingColor}/>}
                  {railing === 'marble-glass' && <>
                    {(() => {const base=Math.min(.48,h*.48),glassH=Math.max(.2,h-base-.04),innerLen=Math.max(.02,len-.08);return <>
                      <mesh position={[0,base/2,0]}><boxGeometry args={[len,base,0.12]}/><meshStandardMaterial color={railingColor} roughness={.86} metalness={0}/></mesh>
                      <mesh position={[0,base+glassH/2,0]} renderOrder={2}><boxGeometry args={[innerLen,glassH,.018]}/><meshStandardMaterial color={railingColor} transparent opacity={.32} roughness={.12} metalness={.08} depthWrite={false}/></mesh>
                      <group position={[0,base,0]}><MetalBalusters length={innerLen} height={glassH} color={railingColor} spacing={.85}/></group>
                    </>;})()}
                  </>}
                  <mesh position={[0,h,0]}><boxGeometry args={[len,0.04,0.05]}/><meshStandardMaterial color={railingColor}/></mesh>
                </group>;
              });
            })}
 {fIdx === 0 && balconyLightPoints.map(point=><pointLight key={`balcony-fill-${point.key}`} position={[point.x,lightY-.06,point.z]} color={lightColor} intensity={Math.min(1,lightIntensity*.22)} distance={5} decay={2}/>)}
 {/* 3) شريط الإضاءة LED */}
            {showLight && lower.flatMap(f=>getEdgeInfos(f.polygon)).flatMap((edge,i)=>{
              const count=Math.max(1,Math.ceil(edge.len/0.20));
              const len=edge.len/count;
              const runs: [number,number][]=[];
              let runStart:number|null=null;
              for(let j=0;j<count;j++){
                const along=(j+0.5)*len-edge.len/2;
                const x=edge.midX+Math.cos(edge.angle)*along+edge.outX*faceOffset(edge);
                const z=edge.midZ-Math.sin(edge.angle)*along+edge.outZ*faceOffset(edge);
                const fits=[-1,1].every(side=>{
                  const q={x:x+side*edge.outX*0.025,y:z+side*edge.outZ*0.025};
                  return insideRing(q,footprint.polygon)&&!footprint.loops.slice(1).some(r=>insideRing(q,r))&&!lower.some(r=>contains(r,q));
                });
                if(fits&&runStart===null)runStart=-edge.len/2+j*len;
                if(!fits&&runStart!==null){runs.push([runStart,-edge.len/2+j*len]);runStart=null;}
              }
              if(runStart!==null)runs.push([runStart,edge.len/2]);
              return runs.map(([start,end],runIndex)=>{
                const runLength=end-start;
                const along=(start+end)/2;
                const x=edge.midX+Math.cos(edge.angle)*along+edge.outX*faceOffset(edge);
                const z=edge.midZ-Math.sin(edge.angle)*along+edge.outZ*faceOffset(edge);
                if(runLength<0.02)return null;
                return <mesh key={`light-${fIdx}-${i}-${runIndex}`} position={[x,lightY,z]} rotation={[0,edge.angle,0]}>
                  <boxGeometry args={[runLength, LIGHT_DEPTH, 0.04]}/>
                  <meshStandardMaterial color={lightColor} emissive={lightColor} emissiveIntensity={lightIntensity} toneMapped={false}/>
                </mesh>;
              });
            })}
          </group>
        );
      })}
    </group>
  );
};
