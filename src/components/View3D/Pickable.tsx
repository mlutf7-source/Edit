import React from 'react';
import * as THREE from 'three';
export type PickTarget = {kind:'wall'|'window'|'door'|'facadeBlock'|'architecturalElement'|'outdoorElement';id:string;floor:number;wallId?:string};
export function Pickable({target,selected,onPick,children}:{target:PickTarget;selected?:PickTarget|null;onPick?:(target:PickTarget)=>void;children:React.ReactNode}) {
 const ref=React.useRef<THREE.Group>(null);
 const active=selected?.id===target.id&&selected.kind===target.kind&&selected.floor===target.floor;
 React.useLayoutEffect(()=>{
  if(!active||!ref.current)return;
  const group=ref.current;const helper=new THREE.BoxHelper(group,0x40d5e8);
  group.updateWorldMatrix(true,true);helper.geometry.applyMatrix4(group.matrixWorld.clone().invert());group.add(helper);
  return ()=>{group.remove(helper);helper.geometry.dispose();(helper.material as THREE.Material).dispose();};
 },[active,children]);
 return <group ref={ref} onClick={onPick?e=>{if(e.delta>5)return;e.stopPropagation();onPick(target)}:undefined}>{children}</group>;
}
