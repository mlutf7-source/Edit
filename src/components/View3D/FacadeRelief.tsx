import { FacadeDrag, type BlockEdit, type BlockPatch } from './FacadeDrag';
import React from 'react';
import { Pickable, type PickTarget } from './Pickable';
import * as THREE from 'three';
import type { FacadePath } from './FacadeDecorations';
import type { View3DSettings } from './view3dTypes';
import { useSectionPlanes } from './SectionContext';
export function FacadeRelief({paths,settings,height,floor,selected,onPick,onBlockEdit,lockDrag}:{paths:FacadePath[];settings:View3DSettings;height:number;floor:number;selected?:PickTarget|null;onPick?:(target:PickTarget)=>void;onBlockEdit?:BlockEdit;lockDrag?:(v:boolean)=>void}) {
 const [preview,setPreview]=React.useState<{id:string;wallId:string;patch:BlockPatch}|null>(null);
 const planes=useSectionPlanes();
 const meshes=React.useMemo(()=>{
  const batches=new Map<string,{v:number[];color:string;target?:PickTarget}>();
  for(const p of paths){
   if(p.length<.01)continue;
   let target:PickTarget|undefined;
   const patch=p.wallId?settings.wallOverrides?.[p.wallId]:undefined;
   const color=patch?.wallColor??settings.wallColor;
   const reliefColor=patch?.marbleReliefColor??settings.marbleReliefColor??color;
   const lengths=[0]; for(let i=1;i<p.points.length;i++)lengths.push(lengths[i-1]+Math.hypot(p.points[i].x-p.points[i-1].x,p.points[i].y-p.points[i-1].y));
   const total=lengths[lengths.length-1];
   const point=(s:number,y:number,d:number)=>{let i=1;while(i<lengths.length-1&&lengths[i]<s)i++;const t=(s-lengths[i-1])/(lengths[i]-lengths[i-1]||1);const a=p.points[i-1],b=p.points[i],n=p.normals[i-1],m=p.normals[i];return [a.x+(b.x-a.x)*t+(n.x+(m.x-n.x)*t)*d,y,a.y+(b.y-a.y)*t+(n.y+(m.y-n.y)*t)*d];};
   const emit=(x:number,y:number,w:number,h:number,d:number,c:string)=>{
    const l=Math.max(0,x),r=Math.min(total,x+w),lo=Math.max(0,y),hi=Math.min(height,y+h);if(r-l<.005||hi-lo<.005)return;
    const key=target?JSON.stringify([target.wallId,target.id]):`base:${c}`;
    const batch=batches.get(key)??{v:[],color:c,target};batches.set(key,batch);const v=batch.v;if(v.length>1800000)return;
    const q=(a:number[],b:number[],c:number[],d:number[])=>v.push(...a,...b,...c,...a,...c,...d);
    const cuts=[l,...lengths.filter(s=>s>l&&s<r),r];
    for(let i=1;i<cuts.length;i++){const a=cuts[i-1],b=cuts[i];const A=point(a,lo,d),B=point(b,lo,d),C=point(b,hi,d),D=point(a,hi,d);q(A,B,C,D);q(point(b,lo,-.001),point(a,lo,-.001),point(a,hi,-.001),point(b,hi,-.001));q(D,C,point(b,hi,-.001),point(a,hi,-.001));q(point(a,lo,-.001),point(b,lo,-.001),B,A);if(i===1)q(point(a,lo,-.001),A,D,point(a,hi,-.001));if(i===cuts.length-1)q(B,point(b,lo,-.001),point(b,hi,-.001),C);}
   };
   const panel=(x:number,y:number,w:number,h:number,d:number,c:string)=>{
    let parts=[{left:x,right:x+w,bottom:y,top:y+h}];
    for(const hole of p.holes??[]){parts=parts.flatMap(a=>{
      const l=Math.max(a.left,hole.left),r=Math.min(a.right,hole.right),b=Math.max(a.bottom,hole.bottom),t=Math.min(a.top,hole.top);
      if(l>=r||b>=t)return [a];
      return [{...a,right:l},{...a,left:r},{left:l,right:r,bottom:a.bottom,top:b},{left:l,right:r,bottom:t,top:a.top}].filter(q=>q.right>q.left&&q.top>q.bottom);
    });}
    for(const a of parts)emit(a.left,a.bottom,a.right-a.left,a.top-a.bottom,d,c);
   };
   const course=Math.max(.15,patch?.marbleCourse??settings.marbleCourse??.3),depth=Math.max(.01,patch?.marbleDepth??settings.marbleDepth??.04),cw=patch?.marbleCornerWidth??settings.marbleCornerWidth??.5;
   if((patch?.wallMaterial??settings.wallMaterial)==='marble'){
    const mode=patch?.marbleRelief??settings.marbleRelief;
    for(let row=0;row<Math.min(100,Math.ceil(height/course));row++){
     const y=row*course+.008,h=course-.016;
     if(mode==='bands'&&row%2===0)panel(0,y,total,h,depth,reliefColor);
     if(mode==='alternating')for(let x=(row%2)*course-course*2;x<total;x+=course*2)panel(x+.008,y,course-.016,h,depth,reliefColor);
     if(mode==='quoins'||mode==='pilasters'){const w=Math.min(total/2,cw*(mode==='quoins'&&row%2? .6:1));if(p.corner)panel(0,y,total,h,depth,reliefColor);else {panel(0,y,w,h,depth,reliefColor);panel(total-w,y,w,h,depth,reliefColor);}}
    }
   }
   for(const original of (p.wallId?settings.facadeBlocks?.[p.wallId]??[]:[])){
    const b=preview?.id===original.id&&preview.wallId===p.wallId?{...original,...preview.patch}:original;
    target={kind:'facadeBlock',id:b.id,wallId:p.wallId,floor};
    const {x,y,width:w,height:h,depth:d,color:c}=b;if(w<=0||h<=0||d<=0)continue;
    const t=Math.min(w,h)*.1;
    if(b.kind==='frame'){panel(x,y,w,t,d,c);panel(x,y+h-t,w,t,d,c);panel(x,y+t,t,h-2*t,d,c);panel(x+w-t,y+t,t,h-2*t,d,c);continue;}
    if(b.kind==='stepped'){for(let k=0;k<4;k++)panel(x,y+k*h/4,w,h/4,d*(.45+k*.18),c);continue;}
    if(b.kind==='pilaster'){panel(x+w*.15,y+h*.12,w*.7,h*.76,d,c);panel(x,y,w,h*.12,d,c);panel(x,y+h*.88,w,h*.12,d,c);for(let k=0;k<3;k++)panel(x+w*(.25+k*.2),y+h*.15,w*.07,h*.7,d*1.15,c);continue;}
    const nx=Math.min(24,Math.max(1,Math.round(b.repeatX??(b.kind==='arches'?w/.5:w/.22)))),ny=Math.min(24,Math.max(1,Math.round(b.repeatY??(['flutes','dentils','arches','meander'].includes(b.kind)?1:h/.22))));
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){const a=x+i*w/nx,z=y+j*h/ny,u=w/nx,v=h/ny;if(b.kind==='arches'){const r=Math.min(u*.36,v*.45),base=z+v*.08,cy=z+v*.85-r,th=Math.min(u,v)*.09;panel(a+u/2-r-th/2,base,th,Math.max(0,cy-base),d,c);panel(a+u/2+r-th/2,base,th,Math.max(0,cy-base),d,c);for(let k=0;k<=24;k++){const ang=k*Math.PI/24;panel(a+u/2+r*Math.cos(ang)-th/2,cy+r*Math.sin(ang)-th/2,th,th,d,c);}}
    else if(b.kind==='meander'){const t=Math.min(u,v)*.12;panel(a,z+v*.15,u*.55,t,d,c);panel(a+u*.45,z+v*.15,t,v*.7,d,c);panel(a+u*.45,z+v*.85-t,u*.55,t,d,c);panel(a+u*.85,z+v*.4,t,v*.45,d,c);}
    else if(b.kind==='lattice'||b.kind==='chevrons'){const t=Math.min(u,v)*.13;for(let k=0;k<=12;k++){const f=k/12;panel(a+u*(.1+.8*f)-t/2,z+v*(.15+.7*f)-t/2,t,t,d,c);panel(a+u*(.1+.8*f)-t/2,z+v*(b.kind==='lattice'?.85-.7*f:.15+.7*(1-Math.abs(2*f-1)))-t/2,t,t,d,c);}}
    else if(b.kind==='flutes')panel(a+u*.3,z,u*.4,v,d,c);else if(b.kind==='crosses'){panel(a+u*.15,z+v*.4,u*.7,v*.2,d,c);panel(a+u*.4,z+v*.15,u*.2,v*.7,d,c);}else if(b.kind==='diamonds'){for(let k=0;k<9;k++){const f=1-Math.abs(k-4)/5;panel(a+u*(.5-.35*f),z+v*(.15+k*.075),u*.7*f,v*.076,d,c);}}else panel(a+u*.18,z+v*.18,u*.64,v*.64,d,c);}
   }
  }
  return Array.from(batches,([key,{color,v,target}])=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals();return {key,color,g,target};});
 },[paths,settings,height,floor,preview]);
 React.useEffect(()=>()=>meshes.forEach(m=>m.g.dispose()),[meshes]);
 return <>{meshes.map(({key,color,g,target})=>{const mesh=<mesh key={key} geometry={g} castShadow receiveShadow><meshStandardMaterial color={color} roughness={.65} side={THREE.DoubleSide} clippingPlanes={planes}/></mesh>;if(!target)return mesh;
 const picked=<Pickable key={key} target={target} selected={selected} onPick={onPick}>{mesh}</Pickable>;
 const wallId=target.wallId, path=paths.find(p=>p.wallId===wallId),block=wallId?settings.facadeBlocks?.[wallId]?.find(b=>b.id===target.id):undefined;
 if(!wallId||!path||!block||!onBlockEdit||!lockDrag||!onPick||selected?.kind!=='facadeBlock'||selected.id!==target.id||selected.floor!==floor)return picked;
 return <FacadeDrag key={key} path={path} block={block} height={height} lock={lockDrag} onPreview={patch=>setPreview(patch?{id:block.id,wallId,patch}:null)} onCommit={patch=>onBlockEdit(wallId,block.id,patch)}>{picked}</FacadeDrag>;})}</>;
}
