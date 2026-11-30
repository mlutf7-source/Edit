import React from 'react';
import * as THREE from 'three';
import type { Door, Wall, Window as WindowType } from '../../core/types';
import { getWallActualLength } from '../../core/curvedWallGeometry';

type Fixture={id:string;x:number;y:number;z:number;rotation:number;normalX:number;normalZ:number};
function openingStart(opening:{position:number;width:number;center?:{x:number;y:number}},wall:Wall){
  if(!opening.center)return opening.position;
  const dx=wall.end.x-wall.start.x,dz=wall.end.y-wall.start.y,len=Math.hypot(dx,dz)||1;
  const along=(opening.center.x-wall.start.x)*dx/len+(opening.center.y-wall.start.y)*dz/len;
  return along-opening.width/2;
}
function buildFixtures(walls:Wall[],windows:WindowType[],doors:Door[],floorHeights:number[]):Fixture[]{
  const fixtures:Fixture[]=[];
  for(const wall of walls){
    if(wall.type!=='exterior'||wall.kind==='helper-line')continue;
    const length=getWallActualLength(wall);if(length<1.5)continue;
    const dx=wall.end.x-wall.start.x,dz=wall.end.y-wall.start.y,ux=dx/length,uz=dz/length;
    const nx=-uz*(wall.normalSign??1),nz=ux*(wall.normalSign??1);
    const openings=[...windows.filter(w=>w.wallId===wall.id),...doors.filter(d=>d.wallId===wall.id)].map(o=>({start:openingStart(o,wall),end:openingStart(o,wall)+o.width}));
    const candidates=[length*.5,length*.25,length*.75,.65,length-.65].filter((v,i,a)=>v>.35&&v<length-.35&&a.findIndex(q=>Math.abs(q-v)<.4)===i);
    const along=candidates.find(v=>openings.every(o=>v<o.start-.35||v>o.end+.35));
    if(along==null)continue;
    const floor=Math.max(0,wall.floor??0);
    const base=floorHeights.slice(0,floor).reduce((sum,h)=>sum+h,0);
    const floorHeight=floorHeights[floor]??3;
    const offset=wall.thickness/2+.06;
    fixtures.push({id:wall.id,x:wall.start.x+ux*along+nx*offset,y:base+Math.min(2.15,floorHeight*.7),z:wall.start.y+uz*along+nz*offset,rotation:Math.atan2(-uz,ux)+((wall.normalSign??1)<0?Math.PI:0),normalX:nx,normalZ:nz});
  }
  if(fixtures.length<=8)return fixtures;
  return Array.from({length:8},(_,i)=>fixtures[Math.round(i*(fixtures.length-1)/7)]);
}

function WallFixture({fixture,color,intensity,night,showSconces,showSpots}:{fixture:Fixture;color:string;intensity:number;night:boolean;showSconces:boolean;showSpots:boolean}){
  const target=React.useMemo(()=>new THREE.Object3D(),[]);
  React.useEffect(()=>{target.position.set(0,-1.1,.35);return()=>{target.parent?.remove(target);};},[target,fixture]);
  const visibleIntensity=intensity*(night?1:.12);
  return <group position={[fixture.x,fixture.y,fixture.z]} rotation={[0,fixture.rotation,0]}>
    {showSconces&&<>
      <mesh castShadow><boxGeometry args={[.13,.25,.09]}/><meshStandardMaterial color="#554332" metalness={.45} roughness={.3}/></mesh>
      <mesh position={[0,-.02,.055]}><boxGeometry args={[.09,.18,.035]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={night?1.1:.18} toneMapped={false}/></mesh>
      <pointLight color={color} intensity={visibleIntensity*.7} distance={7} decay={2} />
    </>}
    {showSpots&&<>
      <mesh position={[0,.28,0]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.07,.10,.12,12]}/><meshStandardMaterial color="#42464a" metalness={.7} roughness={.25}/></mesh>
      <spotLight position={[0,.2,0]} color={color} intensity={visibleIntensity} distance={9} angle={.72} penumbra={.82} decay={2} target={target} />
      <primitive object={target}/>
    </>}
  </group>;
}

export const FacadeLighting3D:React.FC<{walls:Wall[];windows:WindowType[];doors:Door[];floorHeights:number[];night:boolean;showSconces:boolean;showSpots:boolean;showCornice:boolean;color:string;intensity:number}> = ({walls,windows,doors,floorHeights,night,showSconces,showSpots,showCornice,color,intensity})=>{
  const fixtures=React.useMemo(()=>buildFixtures(walls,windows,doors,floorHeights),[walls,windows,doors,floorHeights]);
  const exterior=React.useMemo(()=>walls.filter(w=>w.type==='exterior'&&w.kind!=='helper-line'),[walls]);
  return <group>
    {showCornice&&exterior.map(wall=>{
      const dx=wall.end.x-wall.start.x,dz=wall.end.y-wall.start.y,len=Math.hypot(dx,dz)||1,ux=dx/len,uz=dz/len,nx=-uz*(wall.normalSign??1),nz=ux*(wall.normalSign??1),floor=Math.max(0,wall.floor??0),base=floorHeights.slice(0,floor).reduce((sum,h)=>sum+h,0),height=floorHeights[floor]??3;
      const y=base+height-.12,offset=wall.thickness/2+.025;
      return <mesh key={`cove-${wall.id}`} position={[(wall.start.x+wall.end.x)/2+nx*offset,y,(wall.start.y+wall.end.y)/2+nz*offset]} rotation={[0,Math.atan2(-uz,ux),0]}>
        <boxGeometry args={[len,.025,.045]}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={night?intensity:.2} toneMapped={false}/>
      </mesh>;
    })}
    {(showSconces||showSpots)&&fixtures.map(fixture=><WallFixture key={fixture.id} fixture={fixture} color={color} intensity={intensity} night={night} showSconces={showSconces} showSpots={showSpots}/>)}
  </group>;
};
