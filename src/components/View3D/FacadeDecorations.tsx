import React from 'react';
import * as THREE from 'three';
import { useSectionPlanes } from './SectionContext';
import type { View3DSettings } from './view3dTypes';
import type { Point } from '../../core/types';

export type FacadePath = { points: Point[]; normals: Point[]; length: number; clear?: boolean; wallId?: string; corner?: boolean; holes?: {left:number;right:number;bottom:number;top:number}[] };
export function FacadeDecorations({paths, settings, height, fullHeight}: {paths: FacadePath[]; settings: View3DSettings; height:number; fullHeight:number}) {
  const planes=useSectionPlanes();
  const geometry=React.useMemo(()=>{
    const vertices:number[]=[];
    const quad=(a:number[],b:number[],c:number[],d:number[])=>vertices.push(...a,...b,...c,...a,...c,...d);
    const band=(p:FacadePath,y:number,h:number,depth:number)=>{
      const low=Math.max(0,y-h/2), high=Math.min(height,y+h/2); if(high<=low)return;
      for(let i=1;i<p.points.length;i++){
        const v=(j:number,z:number,t:number)=>[p.points[j].x+p.normals[j].x*t,z,p.points[j].y+p.normals[j].y*t];
        const a=v(i-1,low,depth),b=v(i,low,depth),c=v(i,high,depth),d=v(i-1,high,depth);
        quad(a,b,c,d);quad(v(i-1,high,0.002),d,c,v(i,high,0.002));quad(v(i-1,low,0.002),v(i,low,0.002),b,a);
        if(i===1)quad(v(0,low,0.002),a,d,v(0,high,0.002));
        if(i===p.points.length-1)quad(b,v(i,low,0.002),v(i,high,0.002),c);
      }
    };
    const h=Math.max(.04,Math.min(.4,settings.facadeBandHeight??.16)), depth=Math.max(.02,Math.min(.3,settings.facadeDepth??.08));
    for(const p of paths){
      if(settings.facadeCornice && height>=fullHeight-.001){band(p,fullHeight-h/2,h,depth);if(settings.facadeCornice==='stepped')band(p,fullHeight-h-h/4,h/2,depth*.55);}
      if(settings.facadeBelt && p.clear)band(p,fullHeight*.5,h,depth*.6);
      if(settings.facadeScreen && p.clear && p.points.length===2){
        const n=Math.min(40,Math.floor(p.length/.25));
        for(let i=1;i<n;i++){
          const f=i/n, a=p.points[0],b=p.points[1], normal=p.normals[0], w=Math.min(.08/p.length,.3/n);
          const at=(t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
          band({points:[at(f-w),at(f+w)],normals:[normal,normal],length:0},fullHeight*.5,fullHeight*.7,depth);
        }
        if(settings.facadeScreen==='lattice')for(let i=1;i<5;i++)band(p,fullHeight*(.15+i*.14),.045,depth+.005);
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.computeVertexNormals();return g;
  },[paths,settings.facadeCornice,settings.facadeBelt,settings.facadeScreen,settings.facadeBandHeight,settings.facadeDepth,height,fullHeight]);
  React.useEffect(()=>()=>geometry.dispose(),[geometry]);
  if(!geometry.attributes.position.count)return null;
  return <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial color={settings.facadeColor??'#eee8dc'} roughness={.65} side={THREE.DoubleSide} clippingPlanes={planes}/></mesh>;
}
