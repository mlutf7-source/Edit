import React from 'react';
import * as THREE from 'three';
import {useSectionPlanes} from './SectionContext';
import type {View3DSettings} from './view3dTypes';
export function ShopDoorCustom({width:w,height:h,thickness,sign,settings:s}:{width:number;height:number;thickness:number;sign:number;settings:View3DSettings}) {
 const clippingPlanes=useSectionPlanes();
 const t=Math.min(s.shopCorniceWidth??.2,w/4,h/5), d=s.shopCorniceDepth??.08;
 const style=s.shopCorniceStyle, show=style!=='none', transom=s.shopTransomVisible!==false;
 const top=transom?Math.min(.2,h*.15):0;
 const band=transom?Math.min(s.shopSeparatorHeight??.4,h*.2):0;
 const vh=transom?Math.min(s.shopTransomHeight??.4,h*.45):0;
 const sh=h-top-band-vh, y=sh+band, arch=s.shopTransomShape==='arch';
 const rise=arch?Math.min(s.shopArchHeight??.2,vh*.8,w/2):0;
 const z=-sign*(thickness/2+d/2-.001), color=s.shopCorniceColor??s.shopBaseColor;
 const roughness=s.shopCorniceMaterial==='marble'?.3:s.shopCorniceMaterial==='paint'?.65:.85;
 const frame=Math.min(.04,w/12,vh/5), count=s.shopDoorModel==='solid'?1:Math.max(8,Math.min(60,Math.round(s.shopDoorSlatCount)));
 const curve=(x:number)=>vh-rise+rise*Math.sqrt(Math.max(0,1-(2*x/w)**2));
 const outline=React.useMemo(()=>{const a=new THREE.Shape();a.moveTo(-w/2,0);a.lineTo(w/2,0);for(let i=0;i<=32;i++){const x=w/2-w*i/32;a.lineTo(x,vh-rise+rise*Math.sqrt(Math.max(0,1-(2*x/w)**2)));}a.closePath();return a;},[w,vh,rise]);
 const box=(key:string,x:number,yy:number,zz:number,ww:number,hh:number,dd:number,c:string,r=.6)=><mesh key={key} position={[x,yy,zz]}><boxGeometry args={[ww,hh,dd]}/><meshStandardMaterial color={c} roughness={r} clippingPlanes={clippingPlanes}/></mesh>;
 const trim=(key:string,x:number,yy:number,ww:number,hh:number)=>box(key,x,yy,z,ww,hh,d,color,roughness);
 return <group>
 {Array.from({length:count},(_,i)=>box('slat'+i,0,sh*(i+.5)/count,0,w,sh/count*(count===1?1:.94),.05,s.shopDoorColor))}
 {transom&&<>
 {box('separator-fill',0,sh+band/2,0,w,band,thickness,s.shopBaseColor)}
 <mesh position={[0,y,0]}><shapeGeometry args={[outline]}/><meshStandardMaterial color={s.shopTransomColor??s.windowGlassColor} transparent opacity={s.windowGlassOpacity} side={THREE.DoubleSide} depthWrite={false} clippingPlanes={clippingPlanes}/></mesh>
 {box('bottom-frame',0,y+frame/2,0,w,frame,.06,s.windowFrameColor)}
 {Array.from({length:Math.max(1,Math.min(8,Math.round(s.shopTransomDivisions??4)))+1},(_,i)=>{const n=Math.max(1,Math.min(8,Math.round(s.shopTransomDivisions??4)));const x=-w/2+frame/2+(w-frame)*i/n;const ht=curve(x);return box('frame'+i,x,y+ht/2,0,frame,ht,.06,s.windowFrameColor);})}
 {Array.from({length:arch?32:1},(_,i)=>{const n=arch?32:1,x1=-w/2+w*i/n,x2=-w/2+w*(i+1)/n,a=curve(x1),b=curve(x2);return <group key={'arc'+i} position={[(x1+x2)/2,y+(a+b)/2,0]} rotation={[0,0,Math.atan2(b-a,x2-x1)]}>{box('frame',0,0,0,Math.hypot(x2-x1,b-a)+.001,frame,.06,s.windowFrameColor)}</group>;})}
 {box('top-fill',0,h-top/2,0,w,top,thickness,s.shopBaseColor)}
 {arch&&<mesh position={[0,y,-thickness/2]}><extrudeGeometry args={[(()=>{const a=new THREE.Shape();a.moveTo(-w/2,vh);a.lineTo(w/2,vh);for(let i=0;i<=32;i++){const x=w/2-w*i/32;a.lineTo(x,curve(x));}a.closePath();return a;})(),{depth:thickness,bevelEnabled:false}]}/><meshStandardMaterial color={s.shopBaseColor} clippingPlanes={clippingPlanes}/></mesh>}
 {show&&s.shopSeparatorCornice!==false&&trim('separator',0,sh+band/2,w+2*t,band)}
 </>}
 {show&&s.shopSideCornice!==false&&[-1,1].map(side=>trim('side'+side,side*(w+t)/2,h/2,t,h))}
 {show&&s.shopTopCornice!==false&&trim('top',0,h+t/2,w+2*t,t)}
 {show&&s.shopTopCornice!==false&&(style==='stepped'||style==='classic'||style==='bold')&&box('cap',0,h+t*.85,z-sign*d*.2,w+2.5*t,t*.35,d*1.4,color,roughness)}
 </group>;
}
