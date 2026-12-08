import React from 'react';
import * as THREE from 'three';
import type { Wall, Window as WindowType } from '../../core/types';
import { useSectionPlanes } from './SectionContext';
import { getCurvedWallGeometry, type CurvedWallGeometry } from '../../core/curvedWallGeometry';
import { getStraightWallExteriorOffset, getWallInteriorSign } from './wallExterior';

interface Props {
  wall: Wall;
  window: WindowType;
  color?: string;
  style?: import('./view3dTypes').WindowStyleType;
  visible?: boolean;
  width?: number;
  depth?: number;
  layers?: number;
  ornament?: boolean;
  sillOrnament?: 'none' | 'balusters' | 'lattice' | 'panels';
  buildingCentroid?: { x: number; y: number };
  faceOffset?: number;
  roughness?: number;
  metalness?: number;
}

const ARCH_STRETCH = 0.35;
const BAL_HEIGHT = 0.18;
const BAL_WIDTH = 0.04;
const BAL_GAP = 0.04;

// ✅ دالة جديدة تعتمد على ExtrudeGeometry لضمان استقامة وحدة الحواف (مطابقة لإطار النافذة)
function createExtrudedArchBand(
  rH: number,
  rV: number,
  archBase: number,
  bandWidth: number,
  centerZ: number,
  bandDepth: number
): THREE.BufferGeometry {
  const outerRX = rH + bandWidth;
  const outerRY = rV + bandWidth;
  
  const shape = new THREE.Shape();
  
  // 1. رسم القوس الخارجي (من اليسار إلى اليمين، للأعلى)
  shape.moveTo(-outerRX, archBase);
  for (let i = 0; i <= 96; i++) {
    const t = Math.PI - Math.PI * i / 96;
    shape.lineTo(outerRX * Math.cos(t), archBase + outerRY * Math.sin(t));
  }
  
  // 2. رسم القوس الداخلي (من اليمين إلى اليسار، للأعلى)
  shape.lineTo(rH, archBase);
  for (let i = 0; i <= 96; i++) {
    const t = Math.PI * i / 96;
    shape.lineTo(rH * Math.cos(t), archBase + rV * Math.sin(t));
  }
  
  shape.closePath();

  // نستخدم curveSegments عالٍ جداً لضمان نعومة القوس عند ثنيه على الجدران المنحنية
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: bandDepth,
    bevelEnabled: false,
    curveSegments: 128, 
  });

  geometry.translate(0, 0, centerZ - bandDepth / 2);
  return geometry;
}
function getOpeningStart(
  el: { position: number; width: number; center?: { x: number; y: number } },
  wall: Wall,
): number {
  if (!el.center) return el.position;
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const centerAlong = (el.center.x - wall.start.x) * ux + (el.center.y - wall.start.y) * uy;
  return centerAlong - el.width / 2;
}

function chordFractionToArcAngle(f: number, geo: CurvedWallGeometry): number {
  const dir = geo.arcSpan > 0 ? 1 : -1;
  const totalArcSpan = Math.abs(geo.arcSpan);
  const chordMidpointAngle = geo.startAngle + geo.arcSpan / 2;
  const sinHalfSpan = Math.sin(totalArcSpan / 2);
  const halfArg = (2 * f - 1) * sinHalfSpan;
  const clamped = Math.max(-1, Math.min(1, halfArg));
  return chordMidpointAngle + dir * Math.asin(clamped);
}

export const WindowCornice: React.FC<Props> = ({
  wall,
  window: win,
  color = '#FFFFFF',
  style = 'rect',
  visible = true,
  width = 0.10,
  depth = 0.15,
  layers = 1,
  ornament = false,
  sillOrnament = 'balusters',
  buildingCentroid,
  faceOffset = 0,
  roughness = 0.4,
  metalness = 0.05,
}) => {
  const CORNICE_WIDTH = Math.max(0.03, Math.min(0.35, width));
  const CORNICE_DEPTH = Math.max(0.02, Math.min(0.35, depth));
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const halfTh = wall.thickness / 2;

  const openingStart = getOpeningStart(win, wall);
  const midDist = openingStart + win.width / 2;
  const geo = React.useMemo(() => getCurvedWallGeometry(wall), [wall]);

  const straightSign = getWallInteriorSign(wall);
  // ✅ ربط المنسوب بمنسوب النافذة
  const sillHeight = win.elevation ?? 0.8;
  const W = win.width;
  const H = win.height;
  const rH = W / 2;
  const rV = rH * ARCH_STRETCH;
  const archBase = H - rV;

  const corniceLocalZ = geo
    ? faceOffset + CORNICE_DEPTH / 2 + 0.001
    : getStraightWallExteriorOffset(wall, halfTh + faceOffset + CORNICE_DEPTH / 2 + 0.001);

  const clippingPlanes = useSectionPlanes();
  const isArch = style === 'arch';
  
  const material = React.useMemo(() => new THREE.MeshStandardMaterial({ color, roughness, metalness, clippingPlanes, side: THREE.DoubleSide }), [color, roughness, metalness, clippingPlanes]);
  React.useEffect(() => () => material.dispose(), [material]);

  const curvedArchGeometry = React.useMemo(() => {
    if (!isArch || !geo) return null;
    const arcAngle = chordFractionToArcAngle(midDist / len, geo);
    const dir = geo.arcSpan > 0 ? 1 : -1;
    const geom = createExtrudedArchBand(rH, rV, archBase, CORNICE_WIDTH, corniceLocalZ, CORNICE_DEPTH);
    
    const positions = geom.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);
      
      const angle = arcAngle + dir * (x / geo.radius);
      const radius = geo.radius + halfTh + z;
      
      positions.setXYZ(i, 
        geo.center.x + radius * Math.cos(angle), 
        sillHeight + y, 
        geo.center.y + radius * Math.sin(angle)
      );
    }
    positions.needsUpdate = true;

    // ✅ إصلاح اتجاه الأوجه (Winding Order) لضمان الإضاءة الصحيحة
    if (dir > 0 && geom.index) {
      const index = geom.index;
      for (let i = 0; i < index.count; i += 3) {
        const temp = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, temp);
      }
      index.needsUpdate = true;
    }

    geom.computeVertexNormals();
    return geom;
  }, [isArch, geo, midDist, len, rH, rV, archBase, CORNICE_WIDTH, CORNICE_DEPTH, halfTh, corniceLocalZ, sillHeight]);

  const straightArchGeometry = React.useMemo(() => {
    if (!isArch || geo) return null;
    const geom = createExtrudedArchBand(rH, rV, archBase, CORNICE_WIDTH, corniceLocalZ, CORNICE_DEPTH);
    geom.translate(0, sillHeight, 0);
    return geom;
  }, [isArch, geo, rH, rV, archBase, CORNICE_WIDTH, CORNICE_DEPTH, sillHeight, corniceLocalZ]);

  React.useEffect(() => () => curvedArchGeometry?.dispose(), [curvedArchGeometry]);
  React.useEffect(() => () => straightArchGeometry?.dispose(), [straightArchGeometry]);
  
  if (!visible) return null;
  
  const sideColumnHeight = isArch ? archBase : H;
  const sideColumnCenterY = isArch ? sillHeight + sideColumnHeight / 2 : sillHeight + H / 2;
  const sillWidth = W + CORNICE_WIDTH * 2;
  const balusterAreaWidth = sillWidth - CORNICE_WIDTH * 2;
  const balusterPitch = BAL_WIDTH + BAL_GAP;
  const balusterCount = Math.max(3, Math.floor(balusterAreaWidth / balusterPitch));
  const balusterTotalWidth = balusterCount * BAL_WIDTH + (balusterCount - 1) * BAL_GAP;
  const balusterStartX = -balusterTotalWidth / 2;
  const sillY = sillHeight - CORNICE_WIDTH;
  const balusterCenterY = sillY - BAL_HEIGHT / 2;

  const extraLayers = Array.from({ length: Math.max(0, Math.min(3, Math.round(layers)) - 1) }, (_, i) => {
    const layerDepth = CORNICE_DEPTH * (.65 - i * .18);
    const layerOffset = faceOffset + CORNICE_DEPTH + .003 + i * (layerDepth + .003);
    return <WindowCornice key={`layer-${i}`} wall={wall} window={win} color={color} style={style} buildingCentroid={buildingCentroid} width={CORNICE_WIDTH * (1.35 + i * .35)} depth={layerDepth} layers={1} sillOrnament="none" faceOffset={layerOffset} roughness={roughness} metalness={metalness} />;
  });

  if (geo) {
    const arcAngleForWin = chordFractionToArcAngle(midDist / len, geo);
    const dir = geo.arcSpan > 0 ? 1 : -1;

    const localToWorld = (lx: number, ly: number, lz: number) => {
      const angle = arcAngleForWin + dir * (lx / geo.radius);
      const r = geo.radius + halfTh + lz;
      const wx = geo.center.x + r * Math.cos(angle);
      const wz = geo.center.y + r * Math.sin(angle);
      const rotY = Math.atan2(-dir * Math.cos(angle), -dir * Math.sin(angle));
      return { position: [wx, ly, wz] as [number, number, number], rotY, angle };
    };

    const renderHorizontalBar = (centerY: number, width: number, height: number, depth: number, keyPrefix: string) => {
      const r = geo.radius + halfTh + corniceLocalZ;
      const start = arcAngleForWin - width / (2 * geo.radius);
      const end = arcAngleForWin + width / (2 * geo.radius);
      const shape = new THREE.Shape();
      shape.absarc(0, 0, r + depth / 2, start, end, false);
      shape.lineTo((r - depth / 2) * Math.cos(end), (r - depth / 2) * Math.sin(end));
      shape.absarc(0, 0, r - depth / 2, end, start, true); shape.closePath();
      return <mesh key={keyPrefix} position={[geo.center.x, centerY + height / 2, geo.center.y]} rotation={[Math.PI / 2, 0, 0]} material={material}>
        <extrudeGeometry args={[shape, { depth: height, bevelEnabled: false, curveSegments: 24 }]} />
      </mesh>;
    };

    const leftCol = localToWorld(-W / 2 - CORNICE_WIDTH / 2, sideColumnCenterY, corniceLocalZ);
    const rightCol = localToWorld(W / 2 + CORNICE_WIDTH / 2, sideColumnCenterY, corniceLocalZ);

    return (
      <group>
        {extraLayers}
        {ornament && renderHorizontalBar(sillHeight + H + CORNICE_WIDTH * 1.5, sillWidth + CORNICE_WIDTH, CORNICE_WIDTH * .45, CORNICE_DEPTH * 1.15, "crown")}
        <mesh position={leftCol.position} rotation={[0, leftCol.rotY, 0]}>
          <boxGeometry args={[CORNICE_WIDTH, sideColumnHeight, CORNICE_DEPTH]} />
          <primitive object={material} attach="material" />
        </mesh>
        <mesh position={rightCol.position} rotation={[0, rightCol.rotY, 0]}>
          <boxGeometry args={[CORNICE_WIDTH, sideColumnHeight, CORNICE_DEPTH]} />
          <primitive object={material} attach="material" />
        </mesh>
        {renderHorizontalBar(sillY + CORNICE_WIDTH / 2, sillWidth, CORNICE_WIDTH, CORNICE_DEPTH, 'sill')}
        {renderHorizontalBar(balusterCenterY - BAL_HEIGHT / 2 - CORNICE_WIDTH / 4, sillWidth, CORNICE_WIDTH / 2, CORNICE_DEPTH, 'base')}
        {sillOrnament === 'panels' && renderHorizontalBar(balusterCenterY, balusterAreaWidth, BAL_HEIGHT, CORNICE_DEPTH * 0.7, 'sill-panel')}
        {sillOrnament !== 'none' && sillOrnament !== 'panels' && Array.from({ length: balusterCount }).map((_, i) => {
          const lx = balusterStartX + i * balusterPitch + BAL_WIDTH / 2;
          const p = localToWorld(lx, balusterCenterY, corniceLocalZ);
          return (
            <mesh key={`bal-${i}`} position={p.position} rotation={[0, p.rotY, 0]}>
              <boxGeometry args={[BAL_WIDTH, BAL_HEIGHT, CORNICE_DEPTH * 0.6]} />
              <primitive object={material} attach="material" />
            </mesh>
          );
        })}
        {sillOrnament === 'lattice' && renderHorizontalBar(balusterCenterY, balusterAreaWidth, 0.025, CORNICE_DEPTH * 0.75, 'sill-lattice-mid')}
        {!isArch && renderHorizontalBar(sillHeight + H + CORNICE_WIDTH / 2, sillWidth, CORNICE_WIDTH, CORNICE_DEPTH, 'top')}
        {curvedArchGeometry && <mesh geometry={curvedArchGeometry} material={material} />}
      </group>
    );
  }

  const midX = wall.start.x + ux * midDist + nx * halfTh * straightSign;
  const midY = wall.start.y + uy * midDist + ny * halfTh * straightSign;
  const rotationY = Math.atan2(-uy, ux);

  if (style !== 'rect' && style !== 'arch') {
    const points = style === 'triangle' ? [[-W / 2, 0], [W / 2, 0], [0, H]] : style === 'slanted-left' ? [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2 + W * .32, H]] : [[-W / 2, 0], [W / 2, 0], [W / 2 - W * .32, H], [-W / 2, H]];
    return <group>{extraLayers}<group position={[midX, 0, midY]} rotation={[0, rotationY, 0]}>
      {points.map(([x, y], i) => { const [a, b] = points[(i + 1) % points.length]; const dx = a - x, dy = b - y, l = Math.hypot(dx, dy); if (l < 1e-6) return null; return <mesh key={i} position={[(x + a) / 2 + dy / l * CORNICE_WIDTH / 2, sillHeight + (y + b) / 2 - dx / l * CORNICE_WIDTH / 2, corniceLocalZ]} rotation={[0, 0, Math.atan2(dy, dx)]} material={material}><boxGeometry args={[l + CORNICE_WIDTH, CORNICE_WIDTH, CORNICE_DEPTH]} /></mesh>; })}
    </group></group>;
  }

  return (
    <group>
      {extraLayers}
      <group position={[midX, 0, midY]} rotation={[0, rotationY, 0]}>
        {ornament && <mesh position={[0, sillHeight + H + CORNICE_WIDTH * 1.5, corniceLocalZ]} material={material}><boxGeometry args={[sillWidth + CORNICE_WIDTH, CORNICE_WIDTH * .45, CORNICE_DEPTH * 1.15]} /></mesh>}
        <mesh position={[-W / 2 - CORNICE_WIDTH / 2, sideColumnCenterY, corniceLocalZ]} material={material}>
          <boxGeometry args={[CORNICE_WIDTH, sideColumnHeight, CORNICE_DEPTH]} />
        </mesh>
        <mesh position={[W / 2 + CORNICE_WIDTH / 2, sideColumnCenterY, corniceLocalZ]} material={material}>
          <boxGeometry args={[CORNICE_WIDTH, sideColumnHeight, CORNICE_DEPTH]} />
        </mesh>
        <mesh position={[0, sillY + CORNICE_WIDTH / 2, corniceLocalZ]} material={material}>
          <boxGeometry args={[sillWidth, CORNICE_WIDTH, CORNICE_DEPTH]} />
        </mesh>
        <mesh position={[0, balusterCenterY - BAL_HEIGHT / 2 - CORNICE_WIDTH / 4, corniceLocalZ]} material={material}>
          <boxGeometry args={[sillWidth, CORNICE_WIDTH / 2, CORNICE_DEPTH]} />
        </mesh>
        {sillOrnament === 'panels' && <mesh position={[0, balusterCenterY, corniceLocalZ]} material={material}><boxGeometry args={[balusterAreaWidth, BAL_HEIGHT, CORNICE_DEPTH * .7]} /></mesh>}
        {sillOrnament !== 'none' && sillOrnament !== 'panels' && Array.from({ length: balusterCount }).map((_, i) => {
          const x = balusterStartX + i * balusterPitch + BAL_WIDTH / 2;
          return (
            <mesh key={`bal-${i}`} position={[x, balusterCenterY, corniceLocalZ]} material={material}>
              <boxGeometry args={[BAL_WIDTH, BAL_HEIGHT, CORNICE_DEPTH * 0.6]} />
            </mesh>
          );
        })}
        {sillOrnament === 'lattice' && <mesh position={[0, balusterCenterY, corniceLocalZ]} material={material}><boxGeometry args={[balusterAreaWidth, .025, CORNICE_DEPTH * .75]} /></mesh>}
        {!isArch && (
          <mesh position={[0, sillHeight + H + CORNICE_WIDTH / 2, corniceLocalZ]} material={material}>
            <boxGeometry args={[sillWidth, CORNICE_WIDTH, CORNICE_DEPTH]} />
          </mesh>
        )}
        {straightArchGeometry && <mesh geometry={straightArchGeometry} material={material} />}
      </group>
    </group>
  );
};
