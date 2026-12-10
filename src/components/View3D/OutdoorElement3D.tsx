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
  switch(element.kind){
    case 'tree': return <group>
      <mesh castShadow position={[0,.27,0]}><cylinderGeometry args={[.055,.09,.54,8]}/><Material color="#735034"/></mesh>
      <mesh castShadow position={[0,.68,0]}><icosahedronGeometry args={[.34,1]}/><Material color={green}/></mesh>
      <mesh castShadow position={[-.18,.57,.08]}><icosahedronGeometry args={[.22,1]}/><Material color={green}/></mesh>
      <mesh castShadow position={[.18,.57,-.06]}><icosahedronGeometry args={[.23,1]}/><Material color={green}/></mesh>
    </group>;
    case 'palm': return <group>
      <mesh castShadow position={[0,.47,0]} rotation={[0,0,-.06]}><cylinderGeometry args={[.035,.07,.94,8]}/><Material color="#9a7046"/></mesh>
      {Array.from({length:8},(_,i)=><mesh key={i} castShadow position={[0,.91,0]} rotation={[Math.cos(i*Math.PI/4)*.5,i*Math.PI/4,Math.sin(i*Math.PI/4)*.5]}><coneGeometry args={[.09,.55,5]}/><Material color={green}/></mesh>)}
    </group>;
    case 'shrub': return <group>{Array.from({length:5},(_,i)=><mesh key={i} castShadow position={[(i-2)*.16,.22+(i%2)*.08,((i%2)-.5)*.12]}><dodecahedronGeometry args={[.2,0]}/><Material color={green}/></mesh>)}</group>;
    case 'flowers': return <group>
      <mesh receiveShadow position={[0,.06,0]}><boxGeometry args={[.92,.12,.82]}/><Material color="#4e3829"/></mesh>
      {Array.from({length:12},(_,i)=>{const x=-.36+(i%4)*.24,z=-.25+Math.floor(i/4)*.25;return <group key={i} position={[x,.15,z]}><mesh position={[0,.13,0]}><cylinderGeometry args={[.009,.012,.26,5]}/><Material color="#3c8038"/></mesh><mesh position={[0,.28,0]}><sphereGeometry args={[.07,8,6]}/><Material color={i%3===0?'#f3c75b':i%3===1?'#e98599':'#f4eee1'}/></mesh></group>})}
    </group>;
    case 'grass': return <group>
      <mesh receiveShadow position={[0,.015,0]}><boxGeometry args={[.96,.03,.96]}/><Material color={green}/></mesh>
      {Array.from({length:12},(_,i)=><mesh key={i} castShadow position={[-.38+(i%4)*.24,.12,-.34+Math.floor(i/4)*.3]} rotation={[0,(i%3)*.45,0]}><coneGeometry args={[.07,.24,4]}/><Material color={i%2?'#6d9b46':'#39733d'}/></mesh>)}
    </group>;
    case 'car': return <group>
      <mesh castShadow receiveShadow position={[0,.28,0]}><boxGeometry args={[.96,.28,.56]}/><Material color={stone} roughness={.28} metalness={.22}/></mesh>
      <mesh castShadow position={[-.04,.49,0]}><boxGeometry args={[.53,.24,.48]}/><Material color="#24475a" roughness={.18} metalness={.35}/></mesh>
      {[-.32,.32].flatMap(x=>[-.35,.35].map(z=><mesh key={`${x}-${z}`} castShadow position={[x,.12,z]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.105,.105,.08,12]}/><Material color="#20252a" roughness={.92}/></mesh>))}
      {[-1,1].map(side=><mesh key={side} position={[.48,.29,side*.18]}><boxGeometry args={[.025,.06,.09]}/><Material color="#fff0c4" emissive="#8a6d2d"/></mesh>)}
    </group>;
    case 'fence': case 'gate': return <group>
      {[-.47,.47].map(x=><mesh key={`post${x}`} castShadow receiveShadow position={[x,.5,0]}><boxGeometry args={[.07,1,.08]}/><Material color={stone}/></mesh>)}
      {[-.02,.88].map(y=><mesh key={`rail${y}`} castShadow position={[0,y,0]}><boxGeometry args={[.98,.07,.08]}/><Material color={stone}/></mesh>)}
      {Array.from({length:element.kind==='gate'?7:9},(_,i)=>{const n=element.kind==='gate'?7:9;return <mesh key={i} castShadow position={[-.42+i*.84/(n-1),.46,0]}><boxGeometry args={[.025,.78,.04]}/><Material color={stone} metalness={.6}/></mesh>})}
    </group>;
    case 'pool': return <group>
      <mesh receiveShadow position={[0,.08,0]}><boxGeometry args={[1,.16,1]}/><Material color={stone}/></mesh>
      <mesh position={[0,.17,0]}><boxGeometry args={[.82,.02,.82]}/><Material color="#1d82a8" roughness={.16} metalness={.3}/></mesh>
      <mesh position={[0,.18,0]}><boxGeometry args={[.65,.008,.65]}/><Material color="#45b8d0" roughness={.12} metalness={.25}/></mesh>
    </group>;
    case 'fountain': return <group>
      <mesh castShadow position={[0,.12,0]}><cylinderGeometry args={[.48,.48,.18,24]}/><Material color={stone}/></mesh>
      <mesh position={[0,.23,0]}><cylinderGeometry args={[.39,.39,.02,24]}/><Material color="#249db5" roughness={.15}/></mesh>
      <mesh castShadow position={[0,.42,0]}><cylinderGeometry args={[.1,.16,.4,12]}/><Material color={stone}/></mesh>
      <mesh position={[0,.65,0]}><sphereGeometry args={[.07,10,8]}/><Material color="#67d8eb" emissive="#1a6175"/></mesh>
    </group>;
    case 'pergola': return <group>
      {[-.42,.42].flatMap(x=>[-.42,.42].map(z=><mesh key={`${x}-${z}`} castShadow position={[x,.5,z]}><boxGeometry args={[.055,1,.055]}/><Material color={stone}/></mesh>))}
      <mesh castShadow position={[0,.96,-.42]}><boxGeometry args={[.95,.08,.07]}/><Material color={stone}/></mesh>
      <mesh castShadow position={[0,.96,.42]}><boxGeometry args={[.95,.08,.07]}/><Material color={stone}/></mesh>
      {Array.from({length:7},(_,i)=><mesh key={i} castShadow position={[-.42+i*.14,.99,0]}><boxGeometry args={[.045,.07,.94]}/><Material color={stone}/></mesh>)}
    </group>;
    case 'bench': return <group>
      {Array.from({length:3},(_,i)=><mesh key={`seat${i}`} castShadow position={[0,.39,i*.12-.12]}><boxGeometry args={[.9,.06,.1]}/><Material color={stone}/></mesh>)}
      {Array.from({length:3},(_,i)=><mesh key={`back${i}`} castShadow position={[0,.58,-.23+i*.12]}><boxGeometry args={[.9,.08,.07]}/><Material color={stone}/></mesh>)}
      {[-.35,.35].map(x=><mesh key={x} castShadow position={[x,.2,0]}><boxGeometry args={[.06,.4,.38]}/><Material color="#42474a" metalness={.45}/></mesh>)}
    </group>;
    case 'streetlight': return <group>
      <mesh castShadow position={[0,.49,0]}><cylinderGeometry args={[.018,.035,.98,8]}/><Material color="#38434b" metalness={.75} roughness={.28}/></mesh>
      <mesh castShadow position={[.1,.94,0]} rotation={[0,0,-Math.PI/4]}><cylinderGeometry args={[.018,.018,.25,8]}/><Material color="#38434b" metalness={.75}/></mesh>
      <mesh castShadow position={[.19,.88,0]}><sphereGeometry args={[.075,10,8]}/><Material color={gardenLightColor} emissive={gardenLightColor}/></mesh>{nightLighting&&<pointLight position={[.19,.88,0]} color={gardenLightColor} intensity={gardenLightIntensity} distance={12} decay={2}/>}
    </group>;
    case 'paving': return <group>
      <mesh receiveShadow position={[0,.035,0]}><boxGeometry args={[1,.07,1]}/><Material color={stone}/></mesh>
      {[-.3,-.1,.1,.3].map(v=><React.Fragment key={v}><mesh position={[v,.073,0]}><boxGeometry args={[.012,.008,.98]}/><Material color="#8c877d"/></mesh><mesh position={[0,.073,v]}><boxGeometry args={[.98,.008,.012]}/><Material color="#8c877d"/></mesh></React.Fragment>)}
    </group>;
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
