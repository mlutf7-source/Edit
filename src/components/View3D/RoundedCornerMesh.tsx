import React from 'react';
import * as THREE from 'three';
import type { CornerGeom } from '../Canvas/canvasRenderer/computeCorner';
import { useSectionPlanes } from './SectionContext';
import { INTERIOR_PAINT_COLOR } from './helpers/wallHelpers';
export function RoundedCornerMesh({g,height,exterior,matProps,texture,repeatScale,isCut,cutColor,uvStart=0,uvDirection=1}: {g:CornerGeom;height:number;exterior:boolean;matProps:THREE.MeshStandardMaterialParameters;texture:THREE.Texture|null;repeatScale:number;isCut:boolean;cutColor:string;uvStart?:number;uvDirection?:number}) {
  const planes=useSectionPlanes();
  const geometry=React.useMemo(()=>{
    // Use the exact signed minor arc from the plan, with explicit endpoints.
    const span=Math.atan2(Math.sin(g.endAngle-g.startAngle),Math.cos(g.endAngle-g.startAngle));
    const count=Math.max(16,Math.min(128,Math.ceil(Math.abs(span)*48)));
    const point=(r:number,i:number)=>new THREE.Vector2(g.center.x+r*Math.cos(g.startAngle+span*i/count),g.center.y+r*Math.sin(g.startAngle+span*i/count));
    const outline=Array.from({length:count+1},(_,i)=>point(g.radius,i));
    for(let i=count;i>=0;i--)outline.push(point(g.innerRadius,i));
    const shape=new THREE.Shape(outline);shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false});
    const pos=geo.attributes.position, uv=geo.attributes.uv, normal=geo.attributes.normal;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i)-g.center.x,y=pos.getY(i)-g.center.y;
      const a=Math.atan2(y,x), tau=2*Math.PI;
      const raw=span<0?((g.startAngle-a)%tau+tau)%tau:((a-g.startAngle)%tau+tau)%tau;
      const delta=Math.min(Math.abs(span),raw>tau-1e-5?0:raw);
      if(Math.abs(normal.getZ(i))<0.5) uv.setXY(i,(uvStart+uvDirection*delta*Math.hypot(x,y))*repeatScale,(height-pos.getZ(i))*repeatScale);
      else uv.setXY(i,pos.getX(i)*repeatScale,pos.getY(i)*repeatScale);
    }
    uv.needsUpdate=true;
    // Smooth only cylindrical faces; preserve planar caps and end faces.
    for(let i=0;i<pos.count;i+=3){
      if(Math.abs(normal.getZ(i))>0.5) continue;
      const radii=[0,1,2].map(j=>Math.hypot(pos.getX(i+j)-g.center.x,pos.getY(i+j)-g.center.y));
      const outer=radii.every(r=>Math.abs(r-g.radius)<1e-4);
      const inner=radii.every(r=>Math.abs(r-g.innerRadius)<1e-4);
      if(!outer&&!inner) continue;
      for(let j=i;j<i+3;j++){
        const x=pos.getX(j)-g.center.x,y=pos.getY(j)-g.center.y,r=Math.hypot(x,y)||1;
        const sign=outer?1:-1; normal.setXYZ(j,sign*x/r,sign*y/r,0);
      }
    }
    normal.needsUpdate=true;
    // ExtrudeGeometry is non-indexed: separate inner curved face from exterior.
    const groups=geo.groups.slice(); geo.clearGroups();
    for(const group of groups) {
      if(group.materialIndex===0){geo.addGroup(group.start,group.count,0);continue;}
      for(let i=group.start;i<group.start+group.count;i+=3){
        const x=pos.getX(i)-g.center.x,y=pos.getY(i)-g.center.y;
        const inner=normal.getX(i)*x+normal.getY(i)*y < -0.5*Math.hypot(x,y);
        geo.addGroup(i,3,inner?2:1);
      }
    }
    // Merge adjacent triangles with the same material to avoid extra draw calls.
    const merged:typeof geo.groups=[];
    for(const group of geo.groups){const last=merged[merged.length-1];if(last&&last.materialIndex===group.materialIndex&&last.start+last.count===group.start)last.count+=group.count;else merged.push({...group});}
    geo.clearGroups();for(const group of merged)geo.addGroup(group.start,group.count,group.materialIndex);
    return geo;
  },[g,height,repeatScale,uvStart,uvDirection]);
  React.useEffect(()=>()=>geometry.dispose(),[geometry]);
  // Match the straight wall UV convention and material maps without mutating shared textures.
  const maps=React.useMemo(()=>{
    if(!texture)return {map:null,roughnessMap:undefined,bumpMap:undefined};
    const clone=(t:THREE.Texture)=>{const c=t.clone();c.repeat.set(1,1);c.needsUpdate=true;return c;};
    const source=texture.userData as {surfaceRoughnessMap?:THREE.Texture;surfaceBumpMap?:THREE.Texture};
    return {map:clone(texture),roughnessMap:source.surfaceRoughnessMap?clone(source.surfaceRoughnessMap):undefined,bumpMap:source.surfaceBumpMap?clone(source.surfaceBumpMap):undefined};
  },[texture]);
  React.useEffect(()=>()=>{maps.map?.dispose();maps.roughnessMap?.dispose();maps.bumpMap?.dispose();},[maps]);
  const props=exterior?matProps:{color:INTERIOR_PAINT_COLOR,roughness:0.9};
  return <mesh geometry={geometry} rotation={[Math.PI/2,0,0]} position={[0,height,0]} castShadow receiveShadow>
    <meshStandardMaterial attach="material-0" {...props} color={isCut?cutColor:props.color} {...(!isCut&&exterior?maps:{map:null})} clippingPlanes={planes}/>
    <meshStandardMaterial attach="material-1" {...props} {...(exterior?maps:{map:null})} clippingPlanes={planes}/>
    <meshStandardMaterial attach="material-2" color={INTERIOR_PAINT_COLOR} roughness={0.9} clippingPlanes={planes}/>
  </mesh>;
}
