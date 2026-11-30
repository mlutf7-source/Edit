import React from 'react';
import * as THREE from 'three';

function useCloudTexture() {
  const texture = React.useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const puffs = [[60,78,36],[92,55,46],[129,65,52],[169,78,40],[207,82,27]];
    for (const [x,y,r] of puffs) {
      const gradient = ctx.createRadialGradient(x,y,2,x,y,r);
      gradient.addColorStop(0,'rgba(255,255,255,0.92)');
      gradient.addColorStop(.48,'rgba(255,255,255,0.66)');
      gradient.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=gradient;
      ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    return map;
  },[]);
  React.useEffect(()=>()=>texture.dispose(),[texture]);
  return texture;
}

export const SkyClouds3D: React.FC<{centerX:number;centerZ:number;size:number;height:number}> = ({centerX,centerZ,size,height}) => {
  const map=useCloudTexture();
  const distance=Math.max(20,size*2.2);
  const y=Math.max(7,height*1.18+2);
  const clouds=[
    [centerX-distance*.62,y,centerZ-distance*.36,1.05],
    [centerX+distance*.55,y*.92,centerZ-distance*.62,.85],
    [centerX-distance*.18,y*1.1,centerZ+distance*.78,.72],
    [centerX+distance*.82,y*1.12,centerZ+distance*.28,.9],
  ] as const;
  return <group>
    {clouds.map(([x,cloudY,z,scale],i)=><sprite key={i} position={[x,cloudY,z]} scale={[distance*.8*scale,distance*.36*scale,1]}>
      <spriteMaterial map={map} transparent opacity={.38} depthWrite={false} color="#ffffff" />
    </sprite>)}
  </group>;
};
