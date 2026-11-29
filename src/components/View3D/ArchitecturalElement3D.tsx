import React from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Pickable, type PickTarget } from './Pickable';
import type { ArchitecturalElement } from './view3dTypes';

const mat: Record<ArchitecturalElement['material'], { roughness:number; metalness:number }> = {
  marble:{roughness:.28,metalness:0}, stone:{roughness:.82,metalness:0},
  plaster:{roughness:.72,metalness:0}, concrete:{roughness:.88,metalness:0},
};
function ArchitecturalColumn({ element, height }: { element:ArchitecturalElement;height:number }) {
  const r=Math.max(.035,element.width/2), d=Math.max(.06,element.depth), h=Math.max(.2,height);
  const sides=element.profile==='hexagonal'?6:element.profile==='octagonal'?8:element.profile==='square'||element.profile==='pilaster'?4:32;
  const baseH=Math.min(.22,h*.13), capH=Math.min(.26,h*.15), shaftH=Math.max(.15,h-baseH-capH);
  const capital=element.capital??'modern';
  return <group position={[element.x,element.y,element.z]} rotation={[0,element.rotation,0]}>
    <mesh castShadow receiveShadow position={[0,baseH+shaftH/2,0]}>
      {element.profile==='square'||element.profile==='pilaster'?<boxGeometry args={[element.width,shaftH,d]}/>:<cylinderGeometry args={[r,r,shaftH,sides,1,false,0,element.profile==='half-round'?Math.PI*1.01:Math.PI*2]}/>}<meshStandardMaterial color={element.color} {...mat[element.material]}/>
    </mesh>
    {element.fluted&&Array.from({length:Math.max(8,sides===4?8:sides*2)},(_,i)=>{
      const n=Math.max(8,sides===4?8:sides*2), a=i/n*Math.PI*2;
      return <mesh key={i} castShadow position={[Math.cos(a)*(r+.009),baseH+shaftH/2,Math.sin(a)*(r+.009)]}><cylinderGeometry args={[.012,.012,shaftH*.86,6]}/><meshStandardMaterial color={new THREE.Color(element.color).multiplyScalar(.88)} {...mat[element.material]}/></mesh>;
    })}
    {Array.from({length:element.baseSteps??2},(_,i)=>{const q=1.3-i*.14, sh=baseH/(element.baseSteps??2);return <mesh key={`b${i}`} castShadow receiveShadow position={[0,sh*(i+.5),0]}><cylinderGeometry args={[r*q,r*q,sh,Math.max(sides,16)]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>;})}
    {capital!=='none'&&<>
      <mesh castShadow receiveShadow position={[0,h-capH*.52,0]}><cylinderGeometry args={[r*1.19,r*1.06,capH*.58,sides===4?4:Math.max(12,sides)]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>
      <mesh castShadow receiveShadow position={[0,h-capH*.12,0]}><boxGeometry args={[element.width*1.42,capH*.25,d*1.42]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>
      {capital==='ionic'&&[-1,1].map(side=><mesh key={side} castShadow position={[side*r*.72,h-capH*.42,0]} rotation={[0,0,Math.PI/2]}><torusGeometry args={[r*.19,r*.045,8,18]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>)}
      {capital==='corinthian'&&Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return <mesh key={i} castShadow position={[Math.cos(a)*r*.88,h-capH*.38,Math.sin(a)*r*.88]} rotation={[0,a,0]}><coneGeometry args={[.075,.2,5]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>;})}
      {capital==='doric'&&<mesh castShadow position={[0,h-capH*.65,0]}><cylinderGeometry args={[r*1.2,r*1.13,capH*.18,sides===4?4:Math.max(12,sides)]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>}
    </>}
  </group>;
}

function HorizontalProfile({element}:{element:ArchitecturalElement}) {
  const length=Math.max(.1,element.length??element.width), h=Math.max(.05,element.height), depth=Math.max(.04,element.depth);
  const layers=element.corniceStyle==='stepped'?3:element.corniceStyle==='ornate'?2:1;
  return <group position={[element.x,element.y,element.z]} rotation={[0,element.rotation,0]}>
    {Array.from({length:layers},(_,i)=>{const scale=1+i*.18, layerH=h/layers;return <mesh key={i} castShadow receiveShadow position={[0,layerH*(i+.5),0]}><boxGeometry args={[length*scale,layerH,depth*scale]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>;})}
    {element.corniceStyle==='ornate'&&Array.from({length:Math.max(2,Math.floor(length/.24))},(_,i)=>{const count=Math.max(2,Math.floor(length/.24)), x=-length/2+(i+.5)*length/count;return <mesh key={`dentil${i}`} castShadow position={[x,h*.22,depth*.62]}><boxGeometry args={[Math.min(.12,length/count*.55),h*.34,depth*.22]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>;})}
    {element.corniceStyle==='arched'&&<mesh castShadow position={[0,h*.18,depth*.62]}><torusGeometry args={[length*.43,Math.min(h*.18,.12),8,32,Math.PI]}/><meshStandardMaterial color={element.color} {...mat[element.material]}/></mesh>}
  </group>;
}

export function ArchitecturalElement3D({element,height,baseY=0,selected,onPick,onMove,lockDrag}:{element:ArchitecturalElement;height:number;baseY?:number;selected?:PickTarget|null;onPick?:(p:PickTarget)=>void;onMove?:(id:string,x:number,z:number)=>void;lockDrag?:(locked:boolean)=>void}) {
  const {camera,gl,raycaster,pointer}=useThree();
  const cleanup=React.useRef<(()=>void)|null>(null);
  React.useEffect(()=>()=>cleanup.current?.(),[]);
  const target:PickTarget={kind:'architecturalElement',id:element.id,floor:element.floor};
  const start=(event:ThreeEvent<PointerEvent>)=>{
    if(!selected||selected.kind!==target.kind||selected.id!==target.id||event.button!==0||!onMove||cleanup.current)return;
    event.stopPropagation();const canvas=gl.domElement,id=event.pointerId,plane=new THREE.Plane(new THREE.Vector3(0,1,0),-(baseY+element.y));let moved=false;
    const rayPoint=(clientX:number,clientY:number)=>{const rect=canvas.getBoundingClientRect();pointer.set((clientX-rect.left)/rect.width*2-1,-((clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.ray.intersectPlane(plane,new THREE.Vector3());};
    const origin=rayPoint(event.clientX,event.clientY);if(!origin)return;lockDrag?.(true);try{canvas.setPointerCapture(id);}catch{}
    const move=(ev:PointerEvent)=>{if(ev.pointerId!==id)return;const p=rayPoint(ev.clientX,ev.clientY);if(!p)return;if(Math.hypot(p.x-element.x,p.z-element.z)>.025)moved=true;if(moved){ev.preventDefault();onMove(element.id,p.x,p.z);}};
    const finish=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish);window.removeEventListener('blur',finish);canvas.removeEventListener('lostpointercapture',finish);try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{}lockDrag?.(false);cleanup.current=null;};
    cleanup.current=finish;window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);window.addEventListener('blur',finish);canvas.addEventListener('lostpointercapture',finish);
  };
  return <Pickable target={target} selected={selected} onPick={onPick}><group onPointerDown={start}>
    {element.kind==='column'?<ArchitecturalColumn element={element} height={height}/>:<HorizontalProfile element={element}/>}
  </group></Pickable>;
}
