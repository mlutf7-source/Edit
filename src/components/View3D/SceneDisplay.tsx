import React from 'react';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
type Mode='normal'|'transparent'|'wireframe';
export function SceneDisplay({mode,revision,axis,percent,minX,maxX,minZ,maxZ,height}:{mode:Mode;revision:object;axis:'none'|'x'|'y'|'z';percent:number;minX:number;maxX:number;minZ:number;maxZ:number;height:number}){
 const {gl,scene,invalidate}=useThree();
 React.useEffect(()=>{const old=gl.clippingPlanes;const t=percent/100;gl.clippingPlanes=axis==='none'?[]:[new THREE.Plane(new THREE.Vector3(axis==='x'?-1:0,axis==='y'?-1:0,axis==='z'?-1:0),axis==='x'?minX+(maxX-minX)*t:axis==='z'?minZ+(maxZ-minZ)*t:height*t)];return()=>{gl.clippingPlanes=old}},[gl,axis,percent,minX,maxX,minZ,maxZ,height]);
 const originals=React.useRef(new Map<THREE.Material,{opacity:number;transparent:boolean;depthWrite:boolean;wireframe:boolean}>());
 React.useEffect(()=>{
  const restore=()=>{for(const [material,values] of originals.current){Object.assign(material,values);material.needsUpdate=true;}originals.current.clear();};
  restore();
  if(mode!=='normal')scene.traverse(object=>{
   if(!(object instanceof THREE.Mesh))return;
   for(const material of Array.isArray(object.material)?object.material:[object.material]){
    if(!(material instanceof THREE.MeshStandardMaterial)||originals.current.has(material))continue;
    originals.current.set(material,{opacity:material.opacity,transparent:material.transparent,depthWrite:material.depthWrite,wireframe:material.wireframe});
    if(mode==='wireframe')material.wireframe=true;
    else{material.opacity=Math.min(material.opacity,.35);material.transparent=true;material.depthWrite=false;}
    material.needsUpdate=true;
   }
  });
  invalidate();
  return ()=>{restore();invalidate();};
 },[mode,revision,scene,invalidate]);
 return null;
}
