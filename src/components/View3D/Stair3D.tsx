import React from 'react';
import type { View3DSettings } from './view3dTypes';
import { useSectionPlanes } from './SectionContext';
import type { Stair, StairElement } from '../../core/types';
// ✅ لون رخام أبيض للسلالم
const MARBLE_COLOR = '#f5f0e8';
const MARBLE_ROUGHNESS = 0.2;
const MARBLE_METALNESS = 0.1;
// ✅ سماكة البسطة
const LANDING_THICKNESS = 0.20;
// ============================================================
// ✅ سلّم قديم (Stair)
// ============================================================
interface StairProps {
stair: Stair;
floorHeight: number;
settings?: View3DSettings;
}
export const Stair3D: React.FC<StairProps> = ({ stair, floorHeight, settings }) => {
const clippingPlanes = useSectionPlanes();
const landingThickness = settings?.stairLandingThickness ?? LANDING_THICKNESS;
const run = stair.totalLength - stair.landingLength;
if (![run, stair.treadDepth, stair.width, floorHeight].every(v=>Number.isFinite(v)&&v>0)) return null;
const stepCount = Math.min(500, Math.max(1, Math.round(run / stair.treadDepth)));
const depth = run / stepCount;
const stepRise = floorHeight / (stepCount + 1);
const cx = stair.center.x;
const cz = stair.center.y;
const rotation = stair.rotation || 0;
return (
<group position={[cx, 0, cz]} rotation={[0, rotation, 0]}>
{Array.from({ length: stepCount }).map((_, i) => {
const y = stepRise * (i + 1);
const x = -(stair.totalLength / 2) + depth * (i + 0.5);
return (
<mesh key={i} position={[x, y - stepRise / 2, 0]} castShadow>
<boxGeometry args={[depth, stepRise, stair.width]} />
<meshStandardMaterial
color={settings?.stairColor ?? MARBLE_COLOR}
roughness={MARBLE_ROUGHNESS}
metalness={MARBLE_METALNESS}
clippingPlanes={clippingPlanes}
/>
</mesh>
);
})}
<FlightRail settings={settings} start={-stair.totalLength/2} count={stepCount} depth={depth} rise={stepRise} width={stair.width} />
{stair.landingLength > 0 && (
<mesh
position={[stair.totalLength / 2 - stair.landingLength / 2, floorHeight - landingThickness / 2, 0]}
castShadow
>
<boxGeometry args={[stair.landingLength, landingThickness, stair.width]} />
<meshStandardMaterial
color={settings?.stairLandingColor ?? MARBLE_COLOR}
roughness={MARBLE_ROUGHNESS}
metalness={MARBLE_METALNESS}
clippingPlanes={clippingPlanes}
/>
</mesh>
)}
</group>
);
};
// ============================================================
// ✅ عنصر سلّم جديد (StairElement) — سحبة أو بسطة
// ============================================================
interface ElementProps {
element: StairElement;
settings?: View3DSettings;
}
export const StairElement3D: React.FC<ElementProps> = ({ element, settings }) => {
const clippingPlanes = useSectionPlanes();
const landingThickness = settings?.stairLandingThickness ?? LANDING_THICKNESS;
const cx = element.position.x;
const cz = element.position.y;
const rotation = element.rotation || 0;
const elevation = element.elevation ?? 0;
// ✅ بسطة: صندوق بسماكة 20سم
//    - الطول على X، العرض على Z
if (element.type === 'landing') {
return (
<mesh
position={[cx, elevation + landingThickness / 2, cz]}
rotation={[0, rotation, 0]}
castShadow
>
<boxGeometry args={[element.length, landingThickness, element.width]} />
<meshStandardMaterial
color={settings?.stairLandingColor ?? MARBLE_COLOR}
roughness={MARBLE_ROUGHNESS}
metalness={MARBLE_METALNESS}
clippingPlanes={clippingPlanes}
/>
</mesh>
);
}
// ✅ سحبة: سلسلة من الدرجات
//    - الطول على X (باتجاه الصعود)
//    - العرض على Z
const treadDepth = element.treadDepth ?? 0.27;
const stepRise = element.riserHeight ?? 0.17;
if (![element.length, element.width, treadDepth, stepRise].every(v=>Number.isFinite(v)&&v>0)) return null;
const count = Math.min(500, Math.max(1, Math.round(element.length / treadDepth)));
const depth = element.length / count;
return (
<group position={[cx, elevation, cz]} rotation={[0, rotation, 0]}>
{Array.from({ length: count }).map((_, i) => {
const y = stepRise * (i + 1);
const x = -(element.length / 2) + depth * (i + 0.5);
return (
<mesh key={i} position={[x, y - stepRise / 2, 0]} castShadow>
<boxGeometry args={[depth, stepRise, element.width]} />
<meshStandardMaterial
color={settings?.stairColor ?? MARBLE_COLOR}
roughness={MARBLE_ROUGHNESS}
metalness={MARBLE_METALNESS}
clippingPlanes={clippingPlanes}
/>
</mesh>
);
})}
<FlightRail settings={settings} start={-element.length/2} count={count} depth={depth} rise={stepRise} width={element.width} />
</group>
);
};

function FlightRail({settings,start,count,depth,rise,width}: {settings?: View3DSettings; start:number; count:number; depth:number; rise:number; width:number}) {
  const clippingPlanes = useSectionPlanes();
  if (!settings?.stairRailing || settings.stairRailing === 'none' || !Number.isFinite(count) || count > 500 || depth <= 0 || rise <= 0 || width <= 0.08) return null;
  const h = settings.stairRailingHeight ?? 1.0;
  const color = settings.stairRailingColor ?? '#526575';
  const side = settings.stairRailingSide ?? 'both';
  const sides = side === 'both' ? [-1,1] : [side === 'left' ? -1 : 1];
  const angle = Math.atan2(rise,depth);
  const length = Math.hypot(depth,rise);
  return <>{sides.map(sign => <group key={sign} position={[0,0,sign*(width/2-0.035)]}>
    {Array.from({length:count},(_,i)=> {
      const x = start + depth*(i+0.5), y = rise*(i+1);
      return <group key={i}>
        <mesh position={[x,y+h/2,0]} castShadow><boxGeometry args={[0.035,h,0.035]}/><meshStandardMaterial color={color} clippingPlanes={clippingPlanes}/></mesh>
        {i < count-1 && <>
          <mesh position={[x+depth/2,y+h+rise/2,0]} rotation={[0,0,angle]}><boxGeometry args={[length,0.045,0.045]}/><meshStandardMaterial color={color} clippingPlanes={clippingPlanes}/></mesh>
          {settings.stairRailing === 'glass' && <mesh position={[x+depth/2,y+h/2+rise/2,0]} rotation={[0,0,angle]}><boxGeometry args={[Math.max(0.01,length-0.04),h*0.55,0.012]}/><meshStandardMaterial color="#67b9c5" transparent opacity={0.45} depthWrite={false} clippingPlanes={clippingPlanes}/></mesh>}
        </>}
      </group>;
    })}
  </group>)}</>;
}

