import React from 'react';
import * as THREE from 'three';
import {useSectionPlanes} from './SectionContext';
import type {View3DSettings} from './view3dTypes';
export function ShopDoorCustom({width:w,height:h,thickness,sign,settings:s}:{width:number;height:number;thickness:number;sign:number;settings:View3DSettings}) {
 const clippingPlanes=useSectionPlanes();
 const t=Math.max(.001,Math.min(s.shopCorniceWidth??.2,w/4,h/5)), d=Math.max(.001,s.shopCorniceDepth??.08);
 const style=s.shopCorniceStyle??'legacy', show=style!=='none', transom=s.shopTransomVisible!==false;
 
 let band=transom?Math.max(0,s.shopSeparatorHeight??.4):0;
 let vh=transom?Math.max(.01,s.shopTransomHeight??.4):0;
 const top=show&&s.shopTopCornice!==false?t:0;
 const scale=Math.min(1,Math.max(0,h-.3-top)/Math.max(.001,band+vh));
 band*=scale; vh*=scale;
 const sh=h-top-band-vh, total=h-top, y=sh+band, arch=s.shopTransomShape==='arch';
 const rise=arch?Math.min(s.shopArchHeight??.2,vh*.8,w/2):0;
 const face=thickness/2;
 const z=-sign*(face+d/2-.001), color=s.shopCorniceColor??s.shopBaseColor;
 const corniceMaterial=s.shopCorniceMaterial??'stone';
 const roughness=corniceMaterial==='marble'?.3:corniceMaterial==='paint'?.65:corniceMaterial==='stone'?.85:(s.wallRoughness??.4);
 const frame=Math.min(.05,w/12,Math.max(.001,vh/5)), count=s.shopDoorModel==='solid'?1:Math.max(8,Math.min(60,Math.round(s.shopDoorSlatCount)));
 const curve=(x:number)=>vh-rise+rise*Math.sqrt(Math.max(0,1-(2*x/w)**2));
 const outline=React.useMemo(()=>{const a=new THREE.Shape();a.moveTo(-w/2,0);a.lineTo(w/2,0);for(let i=0;i<=32;i++){const x=w/2-w*i/32;a.lineTo(x,vh-rise+rise*Math.sqrt(Math.max(0,1-(2*x/w)**2)));}a.closePath();return a;},[w,vh,rise]);
 const box=(key:string,x:number,yy:number,zz:number,ww:number,hh:number,dd:number,c:string,r=.6)=><mesh key={key} position={[x,yy,zz]}><boxGeometry args={[ww,hh,dd]}/><meshStandardMaterial color={c} roughness={r} clippingPlanes={clippingPlanes}/></mesh>;
 const trim=(key:string,x:number,yy:number,ww:number,hh:number,vertical=false)=>{
 if(style==='legacy') {
 const front=-sign*(face+d);
 const lineOffsets=[-.05,0,.05].map(v=>v*Math.min(1,(vertical?ww:hh)/.2));
 return <group key={key}>
 {box('base',x,yy,0,ww,hh,thickness+2*d,color,roughness)}
 {vertical&&lineOffsets.map((v,i)=>box('v'+i,x+v,yy,front-sign*.005,.008,Math.max(.01,hh-.04),.008,'#5a5248',.9))}
 {key==='top'&&lineOffsets.map((v,i)=>box('h'+i,x,yy+v,front-sign*.005,Math.max(.01,ww-.04),.008,.008,'#5a5248',.9))}
 {key==='separator'&&(()=>{const stones:React.ReactNode[]=[];let left=-ww/2,i=0;while(left<ww/2-.001){const proud=i%2===0,sw=Math.min(proud?.2:.1,ww/2-left),depth=proud?.015:.005;stones.push(box('stone'+i,x+left+sw/2,yy,front-sign*(depth/2+.004),sw,Math.max(.01,hh-.02),depth,proud?color:'#d0c8b8',proud?.45:.95));left+=sw;i++;}return stones;})()}
 </group>;
 }
 const layers=style==='stepped'?[1,.75,.5]:style==='classic'?[1,.8,.55,.85]:style==='bold'?[1,.9]:[1];
 return <group key={key}>{layers.map((scale,i)=>box('layer'+i,x,yy,-sign*(face+.004+d*(i+.5)/layers.length),vertical?ww*scale:ww,vertical?hh:hh*scale,d/layers.length,color,roughness))}

 </group>;
 };
 return <group>
 {Array.from({length:count},(_,i)=>box('slat'+i,0,sh*(i+.5)/count,0,w,sh/count*(count===1?1:.92),.05,s.shopDoorColor))}
 {style==='legacy'&&box('shutter-bottom',0,sh/count*.4,0,w+.02,.06,.06,'#7a7a7a',.4)}
 {transom&&vh>0&&<>
 {/* The flat separator is backing construction inside the wall; decorative cornice is drawn separately below. */}
 {band>0&&!(show&&s.shopSeparatorCornice!==false&&style==='legacy')&&box('separator-fill',0,sh+band/2,sign*thickness/2,w,band,thickness,s.shopBaseColor)}
 <mesh position={[0,y,0]}><shapeGeometry args={[outline]}/><meshStandardMaterial color={s.shopTransomColor??s.windowGlassColor} transparent opacity={s.windowGlassOpacity} roughness={s.windowGlassRoughness??.12} metalness={s.windowGlassReflection??.45} envMapIntensity={0.5+(s.windowGlassReflection??.45)} side={THREE.DoubleSide} depthWrite={false} clippingPlanes={clippingPlanes}/></mesh>
 {box('bottom-frame',0,y+frame/2,0,w,frame,.06,s.windowFrameColor)}
 {Array.from({length:Math.max(1,Math.min(8,Math.round(s.shopTransomDivisions??4)))+1},(_,i)=>{const n=Math.max(1,Math.min(8,Math.round(s.shopTransomDivisions??4)));const x=-w/2+frame/2+(w-frame)*i/n;const ht=curve(x);const edge=i===0||i===n;const inner=style==='legacy'&&!arch&&!edge;return box('frame'+i,x,y+ht/2,0,inner?Math.min(.04,frame):frame,inner?Math.max(.001,ht-2*frame):ht,inner?.054:.06,s.windowFrameColor);})}
 {Array.from({length:arch?32:1},(_,i)=>{const n=arch?32:1,x1=-w/2+w*i/n,x2=-w/2+w*(i+1)/n,a=curve(x1),b=curve(x2);return <group key={'arc'+i} position={[(x1+x2)/2,y+(a+b)/2-(arch?0:frame/2),0]} rotation={[0,0,Math.atan2(b-a,x2-x1)]}>{box('frame',0,0,0,Math.hypot(x2-x1,b-a)+.001,frame,.06,s.windowFrameColor)}</group>;})}
 
 {arch&&<mesh position={[0,y,sign>0?0:-thickness]}><extrudeGeometry args={[(()=>{const a=new THREE.Shape();a.moveTo(-w/2,vh);a.lineTo(w/2,vh);for(let i=0;i<=32;i++){const x=w/2-w*i/32;a.lineTo(x,curve(x));}a.closePath();return a;})(),{depth:thickness,bevelEnabled:false}]}/><meshStandardMaterial color={s.shopBaseColor} clippingPlanes={clippingPlanes}/></mesh>}
 {band>0&&show&&s.shopSeparatorCornice!==false&&trim('separator',0,sh+band/2,style==='legacy'?w:w+2*t,band)}
 </>}
 {show&&s.shopSideCornice!==false&&[-1,1].map(side=>trim('side'+side,side*(w+t)/2,(total+(style==='legacy'&&s.shopTopCornice!==false?t:0))/2,t,total+(style==='legacy'&&s.shopTopCornice!==false?t:0),true))}
 {show&&s.shopTopCornice!==false&&(style==='arched'&&transom&&rise>0?<group>{Array.from({length:32},(_,i)=>{const a=-w/2+w*i/32,b=a+w/32,ya=curve(a),yb=curve(b);return <group key={i} position={[(a+b)/2,y+(ya+yb)/2+t/2,0]} rotation={[0,0,Math.atan2(yb-ya,b-a)]}>{trim('arc',0,0,Math.hypot(b-a,yb-ya)+.002,t)}</group>;})}</group>:trim('top',0,total+t/2,style==='legacy'?w:w+2*t,t))}
 {show&&s.shopTopCornice!==false&&(style==='stepped'||style==='classic'||style==='bold')&&box('cap',0,total+t*.85,z-sign*d*.2,w+2.5*t,t*.35,d*1.4,color,roughness)}
 </group>;
}
