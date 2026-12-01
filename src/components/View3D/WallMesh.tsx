import React from 'react';
import * as THREE from 'three';
import type { Wall } from "../../core/types";
import type { WallBox } from '../../core/wallSegments3D';
import { INTERIOR_PAINT_COLOR } from './helpers/wallHelpers';
import { useSectionPlanes } from './SectionContext';

interface Props {
  box: WallBox;
  windowSill?: boolean;
wall?: Wall;
  matProps: any;
  texture: THREE.Texture | null;
  repeatScale: number;
  isFence?: boolean;
  /** ✅ هل الدور مقطوع؟ */
  isCut?: boolean;
  /** ✅ لون مقطع الجدران عند القص */
  cutColor?: string;
}

export const WallMesh: React.FC<Props> = ({
  box,
  windowSill = false,
  wall,
  matProps,
  texture,
  repeatScale,
  isFence = false,
  isCut = false,
  cutColor = '#B0B0B0',
}) => {
  const clippingPlanes = useSectionPlanes();

  const owned = React.useMemo(() => {
    const resources: (THREE.Material | THREE.Texture)[] = [];
    const own = <T extends THREE.Material | THREE.Texture,>(r:T):T => { resources.push(r); return r; };
    const build = () => {
    const [w, h] = box.size;

    // ✅ مواد الجدار الخارجي
    const exteriorMaterial = (() => {
      if (!texture) {
        return own(new THREE.MeshStandardMaterial({ ...matProps, clippingPlanes }));
      }
      const tex = own(texture.clone());
      tex.needsUpdate = true;
      tex.repeat.set(wall ? 1 : w * repeatScale, wall ? 1 : h * repeatScale);
      const source=texture.userData as {surfaceRoughnessMap?:THREE.Texture;surfaceBumpMap?:THREE.Texture};
      const roughnessMap=source.surfaceRoughnessMap?own(source.surfaceRoughnessMap.clone()):undefined;
      const bumpMap=source.surfaceBumpMap?own(source.surfaceBumpMap.clone()):undefined;
      if(roughnessMap)roughnessMap.repeat.copy(tex.repeat);
      if(bumpMap)bumpMap.repeat.copy(tex.repeat);
      return own(new THREE.MeshStandardMaterial({ ...matProps, map: tex, roughnessMap, bumpMap, bumpScale:matProps.bumpScale??0.025, clippingPlanes }));
    })();

    // ✅ الطلاء الداخلي
    const interiorMaterial = isFence
      ? exteriorMaterial
      : own(new THREE.MeshStandardMaterial({
          color: INTERIOR_PAINT_COLOR,
          roughness: 0.9,
          metalness: 0.0,
          clippingPlanes,
        }));

    // ✅ مادة المقطع (رمادي) عند القص
    const cutMaterial = own(new THREE.MeshStandardMaterial({
      color: cutColor,
      roughness: 0.95,
      metalness: 0.0,
      clippingPlanes,
    }));

    // ✅ المادة المحايدة
    const neutralMaterial = (box.isExterior || isFence) ? exteriorMaterial : interiorMaterial;

    // ✅ عندما يكون الدور مقطوعاً: الوجه العلوي (material-2) يصبح رمادياً
    const topFaceMaterial = isCut ? cutMaterial : neutralMaterial;

    // ✅ للسور
    if (isFence) {
      return [exteriorMaterial, exteriorMaterial, exteriorMaterial, exteriorMaterial, exteriorMaterial, exteriorMaterial];
    }

    // ✅ جدار داخلي
    if (!box.isExterior) {
      return [interiorMaterial, interiorMaterial, topFaceMaterial, neutralMaterial, interiorMaterial, interiorMaterial];
    }

    // ✅ جدار خارجي
    if (box.normalSign > 0) {
      return [neutralMaterial, neutralMaterial, topFaceMaterial, neutralMaterial, interiorMaterial, exteriorMaterial, exteriorMaterial, interiorMaterial];
    } else {
      return [neutralMaterial, neutralMaterial, topFaceMaterial, neutralMaterial, exteriorMaterial, interiorMaterial, exteriorMaterial, interiorMaterial];
    }
    };
    return {materials:build(),resources};
  }, [box, wall, matProps, texture, repeatScale, isFence, isCut, cutColor, clippingPlanes]);

  const geometry = React.useMemo(() => {
  const g = new THREE.BoxGeometry(...box.size,1,1,windowSill && box.isExterior ? 2 : 1);
  if(windowSill && box.isExterior && !isFence){
    const top=g.groups.find(group=>group.materialIndex===2);
    if(top && g.index){
      const start=top.start,count=top.count;g.groups=g.groups.filter(group=>group!==top);
      const pos=g.attributes.position;
      for(let i=start;i<start+count;i+=3){
        const z=(pos.getZ(g.index.getX(i))+pos.getZ(g.index.getX(i+1))+pos.getZ(g.index.getX(i+2)))/3;
        g.addGroup(i,3,z*box.normalSign<0?6:7);
      }
    }
  }
  if (wall) {
    const dx=wall.end.x-wall.start.x, dz=wall.end.y-wall.start.y;
    const len=Math.hypot(dx,dz)||1;
    const mid=((box.position[0]-wall.start.x)*dx+(box.position[2]-wall.start.y)*dz)/len;
    const pos=g.attributes.position, uv=g.attributes.uv;
    for(let i=0;i<pos.count;i++) uv.setXY(i,(mid+pos.getX(i))*repeatScale,(box.position[1]+pos.getY(i))*repeatScale);
    uv.needsUpdate=true;
  }
  return g;
},[box,wall,repeatScale,windowSill,isFence]);
React.useEffect(()=>()=>geometry.dispose(),[geometry]);
const {materials}=owned;
  React.useEffect(()=>()=>{owned.resources.forEach(r=>r.dispose());},[owned]);

  return (
    <mesh position={box.position} rotation={[0, box.rotationY, 0]} castShadow receiveShadow>
      <primitive object={geometry} attach="geometry" />
      {materials.map((mat, i) => (
        <primitive key={i} object={mat} attach={`material-${i}`} />
      ))}
    </mesh>
  );
};
