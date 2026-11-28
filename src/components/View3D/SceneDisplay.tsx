import React from 'react';
import {useThree,useFrame} from '@react-three/fiber';
import * as THREE from 'three';
type Mode='normal'|'transparent'|'wireframe';
export function SceneDisplay({mode,axis,percent,minX,maxX,minZ,maxZ,height}:{mode:Mode;axis:'none'|'x'|'y'|'z';percent:number;minX:number;maxX:number;minZ:number;maxZ:number;height:number}){
 const {gl,scene}=useThree();
 React.useEffect(()=>{const old=gl.clippingPlanes;const t=percent/100;gl.clippingPlanes=axis==='none'?[]:[new THREE.Plane(new THREE.Vector3(axis==='x'?-1:0,axis==='y'?-1:0,axis==='z'?-1:0),axis==='x'?minX+(maxX-minX)*t:axis==='z'?minZ+(maxZ-minZ)*t:height*t)];return()=>{gl.clippingPlanes=old}},[gl,axis,percent,minX,maxX,minZ,maxZ,height]);
 const originals=React.useRef(new Map<THREE.Material,{opacity:number;transparent:boolean;depthWrite:boolean;wireframe:boolean}>());
 const restore=()=>{for(const [m,v] of originals.current){Object.assign(m,v);m.needsUpdate=true;}originals.current.clear()};
 React.useEffect(()=>restore,[mode]);
 useFrame(()=>{if(mode==='normal')return;scene.traverse(o=>{if(!(o instanceof THREE.Mesh))return;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!(m instanceof THREE.MeshStandardMaterial)||originals.current.has(m))continue;originals.current.set(m,{opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite,wireframe:m.wireframe});if(mode==='wireframe')m.wireframe=true;else{m.opacity=Math.min(m.opacity,.35);m.transparent=true;m.depthWrite=false;}m.needsUpdate=true;}})});
 return null;
}
