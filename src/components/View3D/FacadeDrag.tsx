import React from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { FacadeBlock } from './view3dTypes';
import type { FacadePath } from './FacadeDecorations';
export type BlockPatch = Pick<FacadeBlock,'x'|'y'|'width'|'height'>;
export type BlockEdit = (wallId:string,id:string,patch:BlockPatch)=>void;
export function FacadeDrag({path,block,height,onPreview,onCommit,lock,children}:{path:FacadePath;block:FacadeBlock;height:number;onPreview:(p:BlockPatch|null)=>void;onCommit:(p:BlockPatch)=>void;lock:(v:boolean)=>void;children:React.ReactNode}) {
 const {camera,gl}=useThree();
 const root=React.useRef<THREE.Group>(null);
 const cleanup=React.useRef<(()=>void)|null>(null);
 React.useEffect(()=>()=>cleanup.current?.(),[]);
 const lengths=[0];for(let i=1;i<path.points.length;i++)lengths.push(lengths[i-1]+Math.hypot(path.points[i].x-path.points[i-1].x,path.points[i].y-path.points[i-1].y));
 const total=lengths[lengths.length-1];
 const at=(s:number,y:number,d:number)=>{s=Math.max(0,Math.min(total,s));let i=1;while(i<lengths.length-1&&lengths[i]<s)i++;const t=(s-lengths[i-1])/(lengths[i]-lengths[i-1]||1),a=path.points[i-1],b=path.points[i],n=path.normals[i-1],m=path.normals[i];return new THREE.Vector3(a.x+(b.x-a.x)*t+(n.x+(m.x-n.x)*t)*d,y,a.y+(b.y-a.y)*t+(n.y+(m.y-n.y)*t)*d);};
 const start=(e:ThreeEvent<PointerEvent>,resize:boolean)=>{
  if(e.button!==0||cleanup.current||!root.current||total<.05||height<.05)return;
  e.stopPropagation();const canvas=gl.domElement,id=e.pointerId,rect=canvas.getBoundingClientRect(),matrix=root.current.matrixWorld.clone();
  const initial={x:block.x,y:block.y,width:block.width,height:block.height};
  const s=Math.min(total,Math.max(0,resize?block.x+block.width:block.x+block.width/2));
  const y=resize?block.y+block.height:block.y+block.height/2;
  const project=(p:THREE.Vector3)=>{p.applyMatrix4(matrix).project(camera);return new THREE.Vector2(p.x*rect.width/2,-p.y*rect.height/2);};
  const a=Math.max(0,s-.05),b=Math.min(total,s+.05);
  const u=project(at(b,y,block.depth)).sub(project(at(a,y,block.depth))).multiplyScalar(1/Math.max(.001,b-a));
  const v=project(at(s,y+.1,block.depth)).sub(project(at(s,y,block.depth))).multiplyScalar(10);
  const det=u.x*v.y-u.y*v.x;if(Math.abs(det)<1)return;
  const ox=e.clientX,oy=e.clientY;let last:BlockPatch|null=null;
  lock(true);try{canvas.setPointerCapture(id);}catch{}
  const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(Math.max(min,max),n));
  const move=(ev:PointerEvent)=>{if(ev.pointerId!==id)return;ev.preventDefault();const dx=ev.clientX-ox,dy=ev.clientY-oy;if(!last&&Math.hypot(dx,dy)<3)return;const ds=(dx*v.y-dy*v.x)/det,dh=(u.x*dy-u.y*dx)/det;
   const w=clamp(initial.width,.05,total),h=clamp(initial.height,.05,height),x=clamp(initial.x,0,total-w),yy=clamp(initial.y,0,height-h);
   last=resize?{x,y:yy,width:clamp(w+ds,.05,total-x),height:clamp(h+dh,.05,height-yy)}:{x:clamp(x+ds,0,total-w),y:clamp(yy+dh,0,height-h),width:w,height:h};onPreview(last);
  };
  const finish=(commit:boolean)=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);window.removeEventListener('blur',abort);canvas.removeEventListener('lostpointercapture',cancel);cleanup.current=null;try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{}lock(false);onPreview(null);if(commit&&last)onCommit(last);};
  const up=(ev:PointerEvent)=>{if(ev.pointerId===id)finish(true);};const cancel=(ev:PointerEvent)=>{if(ev.pointerId===id)finish(false);};const abort=()=>finish(false);
  cleanup.current=abort;window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel);window.addEventListener('blur',abort);canvas.addEventListener('lostpointercapture',cancel);
 };
 const handle=at(block.x+block.width,Math.min(height,block.y+block.height),block.depth+.04);
 return <group ref={root}><group onPointerDown={e=>start(e,false)}>{children}</group><mesh position={handle} onPointerDown={e=>start(e,true)} onClick={e=>e.stopPropagation()}><sphereGeometry args={[.075,12,8]}/><meshBasicMaterial color="#40d5e8" depthTest={false}/></mesh></group>;
}
