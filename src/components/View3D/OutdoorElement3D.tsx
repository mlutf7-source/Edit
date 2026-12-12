import React from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Pickable, type PickTarget } from './Pickable';
import type { OutdoorElement } from './view3dTypes';

const Material: React.FC<{color:string;roughness?:number;metalness?:number;emissive?:string}> = ({color,roughness=.72,metalness=0,emissive='#000000'}) =>
  <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} emissive={emissive} />;

function SiteObject({element,nightLighting,gardenLightColor,gardenLightIntensity}:{element:OutdoorElement;nightLighting:boolean;gardenLightColor:string;gardenLightIntensity:number}) {
  const green=element.secondaryColor??'#477b38';
  const stone=element.color;
  
  // ✅ دالة مساعدة لتحسين المواد
  const RealisticMaterial = ({color, roughness=.8, metalness=.1}: {color: string, roughness?: number, metalness?: number}) => (
    <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} envMapIntensity={0.5} />
  );

  switch(element.kind){
    case 'tree': return <group>
      <mesh castShadow receiveShadow position={[0,.27,0]}><cylinderGeometry args={[.05,.12,.54,12]}/><RealisticMaterial color="#4a3b2c" roughness={0.9}/></mesh>
      <mesh castShadow receiveShadow position={[0,.75,0]}><sphereGeometry args={[.35,16,16]}/><RealisticMaterial color={green} roughness={0.7}/></mesh>
      <mesh castShadow receiveShadow position={[-.18,.65,.08]}><sphereGeometry args={[.25,16,16]}/><RealisticMaterial color={green} roughness={0.7}/></mesh>
      <mesh castShadow receiveShadow position={[.18,.65,-.06]}><sphereGeometry args={[.26,16,16]}/><RealisticMaterial color={green} roughness={0.7}/></mesh>
      <mesh castShadow receiveShadow position={[0,.9,0]}><sphereGeometry args={[.2,16,16]}/><RealisticMaterial color={green} roughness={0.7}/></mesh>
    </group>;
    case 'palm': return <group>
      <mesh castShadow receiveShadow position={[0,.47,0]} rotation={[0,0,-.06]}><cylinderGeometry args={[.04,.09,.94,12]}/><RealisticMaterial color="#8c6b48" roughness={0.9}/></mesh>
      {Array.from({length:10},(_,i)=><mesh key={i} castShadow position={[0,.91,0]} rotation={[Math.cos(i*Math.PI/5)*.7,i*Math.PI/5,Math.sin(i*Math.PI/5)*.7]}><coneGeometry args={[.08,.65,8]}/><RealisticMaterial color={green} roughness={0.8}/></mesh>)}
    </group>;
    case 'shrub': return <group>{Array.from({length:5},(_,i)=><mesh key={i} castShadow receiveShadow position={[(i-2)*.15,.2+(i%2)*.08,((i%2)-.5)*.12]}><sphereGeometry args={[.2,16,16]}/><RealisticMaterial color={green} roughness={0.8}/></mesh>)}</group>;
    case 'car': return <group>
      <mesh castShadow receiveShadow position={[0,.28,0]}><boxGeometry args={[.96,.28,.56]}/><RealisticMaterial color={stone} roughness={.2} metalness={.6}/></mesh>
      <mesh castShadow position={[-.04,.49,0]}><boxGeometry args={[.53,.24,.48]}/><RealisticMaterial color="#111827" roughness={.1} metalness={.8}/></mesh>
      {[-.32,.32].flatMap(x=>[-.35,.35].map(z=><mesh key={`${x}-${z}`} castShadow position={[x,.12,z]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.105,.105,.08,24]}/><RealisticMaterial color="#1f2937" roughness={.95}/></mesh>))}
      {[-1,1].map(side=><mesh key={side} position={[.48,.29,side*.18]}><boxGeometry args={[.025,.06,.09]}/><meshStandardMaterial color="#fef08a" emissive="#ca8a04" emissiveIntensity={0.5}/></mesh>)}
    </group>;
    case 'fence': case 'gate': return <group>
      {[-.47,.47].map(x=><mesh key={`post${x}`} castShadow receiveShadow position={[x,.5,0]}><boxGeometry args={[.07,1,.08]}/><RealisticMaterial color={stone} roughness={0.6}/></mesh>)}
      {[-.02,.88].map(y=><mesh key={`rail${y}`} castShadow position={[0,y,0]}><boxGeometry args={[.98,.07,.08]}/><RealisticMaterial color={stone} roughness={0.6}/></mesh>)}
      {Array.from({length:element.kind==='gate'?7:9},(_,i)=>{const n=element.kind==='gate'?7:9;return <mesh key={i} castShadow position={[-.42+i*.84/(n-1),.46,0]}><boxGeometry args={[.025,.78,.04]}/><RealisticMaterial color={stone} metalness={.8} roughness={.3}/></mesh>})}
    </group>;
    case 'pool': return <group>
      <mesh receiveShadow position={[0,.08,0]}><boxGeometry args={[1,.16,1]}/><RealisticMaterial color="#d1d5db" roughness={0.9}/></mesh>
      <mesh position={[0,.17,0]}><boxGeometry args={[.82,.02,.82]}/><RealisticMaterial color="#0ea5e9" roughness={.05} metalness={.8}/></mesh>
      <mesh position={[0,.18,0]}><boxGeometry args={[.65,.008,.65]}/><RealisticMaterial color="#38bdf8" roughness={.02} metalness={.9}/></mesh>
    </group>;
    case 'fountain': return <group>
      <mesh castShadow receiveShadow position={[0,.12,0]}><cylinderGeometry args={[.48,.48,.18,32]}/><RealisticMaterial color={stone} roughness={0.7}/></mesh>
      <mesh position={[0,.23,0]}><cylinderGeometry args={[.39,.39,.02,32]}/><RealisticMaterial color="#0ea5e9" roughness={.1} metalness={.6}/></mesh>
      <mesh castShadow position={[0,.42,0]}><cylinderGeometry args={[.1,.16,.4,16]}/><RealisticMaterial color={stone} roughness={0.7}/></mesh>
      <mesh position={[0,.65,0]}><sphereGeometry args={[.07,16,16]}/><meshStandardMaterial color="#7dd3fc" emissive="#0284c7" emissiveIntensity={0.5}/></mesh>
    </group>;
    case 'pergola': return <group>
      {[-.42,.42].flatMap(x=>[-.42,.42].map(z=><mesh key={`${x}-${z}`} castShadow position={[x,.5,z]}><boxGeometry args={[.055,1,.055]}/><RealisticMaterial color={stone} roughness={0.8}/></mesh>))}
      <mesh castShadow position={[0,.96,-.42]}><boxGeometry args={[.95,.08,.07]}/><RealisticMaterial color={stone} roughness={0.8}/></mesh>
      <mesh castShadow position={[0,.96,.42]}><boxGeometry args={[.95,.08,.07]}/><RealisticMaterial color={stone} roughness={0.8}/></mesh>
      {Array.from({length:7},(_,i)=><mesh key={i} castShadow position={[-.42+i*.14,.99,0]}><boxGeometry args={[.045,.07,.94]}/><RealisticMaterial color={stone} roughness={0.8}/></mesh>)}
    </group>;
    case 'bench': return <group>
      {Array.from({length:3},(_,i)=><mesh key={`seat${i}`} castShadow receiveShadow position={[0,.39,i*.12-.12]}><boxGeometry args={[.9,.06,.1]}/><RealisticMaterial color={stone} roughness={0.7}/></mesh>)}
      {Array.from({length:3},(_,i)=><mesh key={`back${i}`} castShadow position={[0,.58,-.23+i*.12]}><boxGeometry args={[.9,.08,.07]}/><RealisticMaterial color={stone} roughness={0.7}/></mesh>)}
      {[-.35,.35].map(x=><mesh key={x} castShadow position={[x,.2,0]}><boxGeometry args={[.06,.4,.38]}/><RealisticMaterial color="#374151" metalness={.8} roughness={.4}/></mesh>)}
    </group>;
    case 'streetlight': return <group>
      <mesh castShadow position={[0,.49,0]}><cylinderGeometry args={[.02,.04,.98,16]}/><RealisticMaterial color="#1f2937" metalness={.9} roughness={.2}/></mesh>
      <mesh castShadow position={[.1,.94,0]} rotation={[0,0,-Math.PI/4]}><cylinderGeometry args={[.02,.02,.25,16]}/><RealisticMaterial color="#1f2937" metalness={.9} roughness={.2}/></mesh>
      <mesh castShadow position={[.19,.88,0]}><sphereGeometry args={[.08,16,16]}/><meshStandardMaterial color="#fef08a" emissive="#ca8a04" emissiveIntensity={nightLighting?2:0.5}/></mesh>
      {nightLighting&&<pointLight position={[.19,.88,0]} color={gardenLightColor} intensity={gardenLightIntensity} distance={15} decay={2}/>}
    </group>;
    case 'paving': return <group>
      <mesh receiveShadow position={[0,.035,0]}><boxGeometry args={[1,.07,1]}/><RealisticMaterial color={stone} roughness={0.9}/></mesh>
      {[-.3,-.1,.1,.3].map(v=><React.Fragment key={v}><mesh position={[v,.073,0]}><boxGeometry args={[.012,.008,.98]}/><RealisticMaterial color="#6b7280"/></mesh><mesh position={[0,.073,v]}><boxGeometry args={[.98,.008,.012]}/><RealisticMaterial color="#6b7280"/></mesh></React.Fragment>)}
    </group>;
    default: return null;
  }
                                                        }

export function OutdoorElement3D({element,selected,onPick,onMove,lockDrag,nightLighting=false,gardenLightColor='#ffe2a5',gardenLightIntensity=1.4}:{element:OutdoorElement;selected?:PickTarget|null;onPick?:(target:PickTarget)=>void;onMove?:(id:string,x:number,z:number)=>void;lockDrag?:(locked:boolean)=>void;nightLighting?:boolean;gardenLightColor?:string;gardenLightIntensity?:number}) {
  const {camera,gl,raycaster,pointer}=useThree();
  const cleanup=React.useRef<(()=>void)|null>(null);
  React.useEffect(()=>()=>cleanup.current?.(),[]);
  const target:PickTarget={kind:'outdoorElement',id:element.id,floor:-1};
  const start=(event:ThreeEvent<PointerEvent>)=>{
    if(!selected||selected.kind!==target.kind||selected.id!==target.id||event.button!==0||!onMove||cleanup.current)return;
    event.stopPropagation();
    // ✅ نجعل مستوى السحب دائماً عند الأرضية (y=0) لضمان عدم طيران العنصر
const canvas=gl.domElement,id=event.pointerId,plane=new THREE.Plane(new THREE.Vector3(0,1,0), 0);
let moved=false;
    const rayPoint=(clientX:number,clientY:number)=>{const rect=canvas.getBoundingClientRect();pointer.set((clientX-rect.left)/rect.width*2-1,-((clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.ray.intersectPlane(plane,new THREE.Vector3());};
    const origin=rayPoint(event.clientX,event.clientY);if(!origin)return;lockDrag?.(true);try{canvas.setPointerCapture(id);}catch{}
    const move=(ev:PointerEvent)=>{if(ev.pointerId!==id)return;const point=rayPoint(ev.clientX,ev.clientY);if(!point)return;if(Math.hypot(point.x-element.x,point.z-element.z)>.025)moved=true;if(moved){ev.preventDefault();onMove(element.id,point.x,point.z);}};
    const finish=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish);window.removeEventListener('blur',finish);canvas.removeEventListener('lostpointercapture',finish);try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{}lockDrag?.(false);cleanup.current=null;};
    cleanup.current=finish;window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);window.addEventListener('blur',finish);canvas.addEventListener('lostpointercapture',finish);
  };
  return <Pickable target={target} selected={selected} onPick={onPick}><group position={[element.x,element.y,element.z]} rotation={[0,element.rotation,0]} scale={[element.width,element.height,element.depth]} onPointerDown={start}><SiteObject element={element} nightLighting={nightLighting} gardenLightColor={gardenLightColor} gardenLightIntensity={gardenLightIntensity}/></group></Pickable>;
}
