import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Pickable, type PickTarget } from './Pickable';
import type { OutdoorElement } from './view3dTypes';

// ============================================================
// ✅ 1. مسارات مباشرة لنماذج حقيقية عبر شبكة CDN
// ============================================================
const MODEL_PATHS: Record<string, string> = {
  tree: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/tree_deciduous.glb',
  palm: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/tree_palm.glb',
  car: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/car.glb',
  fountain: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/fountain.glb',
  bench: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/high_bench.glb',
  streetlight: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/street_lamp.glb',
  // العناصر المتبقية ستستخدم الشكل البرمجي الاحتياطي
};

// تحميل مسبق
Object.values(MODEL_PATHS).forEach(url => useGLTF.preload(url));

// ✅ مكون تحميل النموذج
const ModelLoader = ({ url }: { url: string }) => {
  const { scene } = useGLTF(url);
  const clone = useMemo(() => {
    const c = scene.clone();
    
    // 1. تصحيح الاتجاه (لأن معظم الملفات تكون نائمة على محور Z)
    c.rotation.x = -Math.PI / 2;
    c.updateMatrixWorld(true);

    // 2. حساب الأبعاد الأصلية
    const box = new THREE.Box3().setFromObject(c);
    const size = new THREE.Vector3();
    box.getSize(size);

    // 3. تطبيع الحجم ليكون 1 متر مكعب (1x1x1)
    const sx = 1 / (size.x || 1);
    const sy = 1 / (size.y || 1);
    const sz = 1 / (size.z || 1);
    c.scale.set(sx, sy, sz);
    
    // 4. إعادة حساب الأبعاد بعد التصغير
    c.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(c);
    
    // 5. جعل نقطة الأصل عند قاعدة المجسم وفي منتصفه أفقياً
    c.position.x = -((scaledBox.max.x + scaledBox.min.x) / 2);
    c.position.y = -scaledBox.min.y; // رفع المجسم ليقف على الأرض
    c.position.z = -((scaledBox.max.z + scaledBox.min.z) / 2);

    return c;
  }, [scene]);

  React.useEffect(() => {
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }, [clone]);

  return <primitive object={clone} />;
};

// ============================================================
// ✅ 2. مجسمات برمجية (احتياطية) - تم تحسينها
// ============================================================
function SiteObject({element,nightLighting,gardenLightColor,gardenLightIntensity}:{element:OutdoorElement;nightLighting:boolean;gardenLightColor:string;gardenLightIntensity:number}) {
  const green = element.secondaryColor ?? '#4ade80';
  const stone = element.color;
  
  const Mat = ({color, rough=0.8, metal=0.1}: {color:string, rough?:number, metal?:number}) => (
    <meshStandardMaterial color={color} roughness={rough} metalness={metal} envMapIntensity={0.5} />
  );

  switch(element.kind){
    case 'tree': return <group>
      <mesh castShadow receiveShadow position={[0,.3,0]}><cylinderGeometry args={[.05,.1,.6,8]}/><Mat color="#5c4033" rough={0.9} /></mesh>
      <mesh castShadow receiveShadow position={[0,.75,0]}><icosahedronGeometry args={[.4,1]}/><Mat color={green} rough={0.7} metal={0} /></mesh>
      <mesh castShadow receiveShadow position={[-.2,.6,.1]}><icosahedronGeometry args={[.25,1]}/><Mat color={green} rough={0.7} metal={0} /></mesh>
      <mesh castShadow receiveShadow position={[.2,.65,-.1]}><icosahedronGeometry args={[.25,1]}/><Mat color={green} rough={0.7} metal={0} /></mesh>
    </group>;
    case 'palm': return <group>
      <mesh castShadow receiveShadow position={[0,.5,0]}><cylinderGeometry args={[.04,.08,1,8]}/><Mat color="#8c6b48" rough={0.9} /></mesh>
      {Array.from({length:10},(_,i)=><mesh key={i} castShadow position={[0,1,0]} rotation={[Math.cos(i*Math.PI/5)*.6,i*Math.PI/5,Math.sin(i*Math.PI/5)*.6]}><coneGeometry args={[.08,.7,5]}/><Mat color={green} rough={0.7} /></mesh>)}
    </group>;
    case 'shrub': return <group>{Array.from({length:5},(_,i)=><mesh key={i} castShadow receiveShadow position={[(i-2)*.15,.2+(i%2)*.05,((i%2)-.5)*.1]}><icosahedronGeometry args={[.2,1]}/><Mat color={green} rough={0.8} /></mesh>)}</group>;
    case 'fence': case 'gate': return <group>
      {[-.47,.47].map(x=><mesh key={`post${x}`} castShadow receiveShadow position={[x,.5,0]}><boxGeometry args={[.08,1,.08]}/><Mat color={stone} rough={0.6} /></mesh>)}
      {[-.02,.88].map(y=><mesh key={`rail${y}`} castShadow position={[0,y,0]}><boxGeometry args={[.98,.06,.08]}/><Mat color={stone} rough={0.6} /></mesh>)}
      {Array.from({length:element.kind==='gate'?7:9},(_,i)=>{const n=element.kind==='gate'?7:9;return <mesh key={i} castShadow position={[-.42+i*.84/(n-1),.46,0]}><boxGeometry args={[.03,.8,.03]}/><Mat color={stone} metal={.8} rough={.3} /></mesh>})}
    </group>;
    case 'pool': return <group>
      <mesh receiveShadow position={[0,.08,0]}><boxGeometry args={[1,.16,1]}/><Mat color="#cbd5e1" rough={0.8} /></mesh>
      <mesh position={[0,.17,0]}><boxGeometry args={[.86,.02,.86]}/><Mat color="#0ea5e9" rough={.05} metal={.9} /></mesh>
      <mesh position={[0,.18,0]}><boxGeometry args={[.75,.008,.75]}/><Mat color="#38bdf8" rough={.02} metal={.95} /></mesh>
    </group>;
    case 'streetlight': return <group>
      <mesh castShadow position={[0,.49,0]}><cylinderGeometry args={[.02,.05,1,12]}/><Mat color="#1f2937" metal={.9} rough={.2} /></mesh>
      <mesh castShadow position={[.12,.95,0]} rotation={[0,0,-Math.PI/3]}><cylinderGeometry args={[.015,.015,.3,8]}/><Mat color="#1f2937" metal={.9} rough={.2} /></mesh>
      <mesh castShadow position={[.25,.88,0]}><boxGeometry args={[.15,.04,.15]}/><Mat color="#1f2937" metal={.9} /></mesh>
      <mesh castShadow position={[.25,.86,0]}><sphereGeometry args={[.05,16,16]}/><meshStandardMaterial color="#fef08a" emissive="#ca8a04" emissiveIntensity={nightLighting?3:0.5} /></mesh>
      {nightLighting&&<pointLight position={[.25,.86,0]} color={gardenLightColor} intensity={gardenLightIntensity} distance={15} decay={2}/>}
    </group>;
    case 'bench': return <group>
      {Array.from({length:3},(_,i)=><mesh key={`seat${i}`} castShadow receiveShadow position={[0,.4,i*.13-.13]}><boxGeometry args={[.9,.04,.12]}/><Mat color="#78350f" rough={0.8} /></mesh>)}
      {Array.from({length:2},(_,i)=><mesh key={`back${i}`} castShadow position={[0,.6,-.2+i*.13]}><boxGeometry args={[.9,.1,.04]}/><Mat color="#78350f" rough={0.8} /></mesh>)}
      {[-.35,.35].map(x=><mesh key={x} castShadow position={[x,.2,0]}><boxGeometry args={[.05,.4,.35]}/><Mat color="#1f2937" metal={.8} rough={.4} /></mesh>)}
    </group>;
    case 'paving': return <group>
      <mesh receiveShadow position={[0,.035,0]}><boxGeometry args={[1,.07,1]}/><Mat color={stone} rough={0.9} /></mesh>
      {[-.3,-.1,.1,.3].map(v=><React.Fragment key={v}><mesh position={[v,.073,0]}><boxGeometry args={[.015,.008,.98]}/><Mat color="#4b5563"/></mesh><mesh position={[0,.073,v]}><boxGeometry args={[.98,.008,.015]}/><Mat color="#4b5563"/></mesh></React.Fragment>)}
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
    const canvas=gl.domElement,id=event.pointerId,plane=new THREE.Plane(new THREE.Vector3(0,1,0), -element.y);
    let moved=false;
    const rayPoint=(clientX:number,clientY:number)=>{const rect=canvas.getBoundingClientRect();pointer.set((clientX-rect.left)/rect.width*2-1,-((clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.ray.intersectPlane(plane,new THREE.Vector3());};
    const origin=rayPoint(event.clientX,event.clientY);if(!origin)return;lockDrag?.(true);try{canvas.setPointerCapture(id);}catch{}
    const move=(ev:PointerEvent)=>{if(ev.pointerId!==id)return;const point=rayPoint(ev.clientX,ev.clientY);if(!point)return;if(Math.hypot(point.x-element.x,point.z-element.z)>.025)moved=true;if(moved){ev.preventDefault();onMove(element.id,point.x,point.z);}};
    const finish=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',finish);window.removeEventListener('pointercancel',finish);window.removeEventListener('blur',finish);canvas.removeEventListener('lostpointercapture',finish);try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{}lockDrag?.(false);cleanup.current=null;};
    cleanup.current=finish;window.addEventListener('pointermove',move,{passive:false});window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);window.addEventListener('blur',finish);canvas.addEventListener('lostpointercapture',finish);
  };

  const modelUrl = MODEL_PATHS[element.kind];

  return (
    <Pickable target={target} selected={selected} onPick={onPick}>
      <group 
        position={[element.x,element.y,element.z]} 
        rotation={[0,element.rotation,0]} 
        scale={[element.width,element.height,element.depth]} 
        onPointerDown={start}
      >
        {modelUrl ? (
          <ModelLoader url={modelUrl} scale={[1, 1, 1]} />
        ) : (
          <SiteObject element={element} nightLighting={nightLighting} gardenLightColor={gardenLightColor} gardenLightIntensity={gardenLightIntensity} />
        )}
      </group>
    </Pickable>
  );
}
