import React from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Wall, Window as WindowType, Point } from '../../core/types';
import { useSectionPlanes } from './SectionContext';
import { getCurvedWallGeometry, type CurvedWallGeometry } from '../../core/curvedWallGeometry';
import type { WindowStyleType } from './view3dTypes';
import { getWallInteriorSign } from './wallExterior';

interface Props {
  wall: Wall;
  window: WindowType;
  frameColor?: string;
  glassColor?: string;
  glassOpacity?: number;
  glassReflection?: number;
  glassRoughness?: number;
  frameDepth?: number;
  mullionWidth?: number;
  interiorGlow?: number;
  interiorLightColor?: string;
  style?: WindowStyleType;
  sashCols?: number;
  sashRows?: number;
  frameWidth?: number;
  grille?: "none" | "vertical" | "grid";
  grilleColor?: string;
  windowBackgroundColor?: string;
}

function getOpeningStart(
  el: { position: number; width: number; center?: Point },
  wall: Wall,
): number {
  if (!el.center) return el.position;
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const centerAlong =
    (el.center.x - wall.start.x) * ux +
    (el.center.y - wall.start.y) * uy;
  return centerAlong - el.width / 2;
}

function OwnedGeometry({geometry}:{geometry:THREE.BufferGeometry}) {
  React.useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <primitive object={geometry} attach="geometry"/>;
}
const ARCH_STRETCH = 0.35;
const TRANSOM_DROP = 0.12;

/**
 * ✅ تحويل دقيق: نسبة الوتر (0..1) → زاوية على القوس
 * يستخدم arcSpan (يحمل الإشارة) لضمان صحة الاتجاه
 */
function chordFractionToArcAngle(f: number, geo: CurvedWallGeometry): number {
  const dir = geo.arcSpan > 0 ? 1 : -1;
  const totalArcSpan = Math.abs(geo.arcSpan);
  const chordMidpointAngle = geo.startAngle + geo.arcSpan / 2;
  const sinHalfSpan = Math.sin(totalArcSpan / 2);
  const halfArg = (2 * f - 1) * sinHalfSpan;
  const clamped = Math.max(-1, Math.min(1, halfArg));
  return chordMidpointAngle + dir * Math.asin(clamped);
}

export const Window3D: React.FC<Props> = ({
  wall,
  window: win,
  frameColor = '#FFFFFF',
  glassColor = '#87CEEB',
  glassOpacity = 0.35,
  glassReflection = 0.65,
  glassRoughness = 0.12,
  frameDepth = 0.08,
  mullionWidth = 0.03,
  interiorGlow = 0,
  interiorLightColor = "#FFD49A",
  style = 'rect',
  sashCols = 1,
  sashRows = 1,
  frameWidth = 0.06,
  grille = "none",
  grilleColor = "#333333",
  windowBackgroundColor = "#ffffff",
}) => {
  const clippingPlanes = useSectionPlanes();
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const sign = getWallInteriorSign(wall);

  const openingStart = getOpeningStart(win, wall);
  const midDist = openingStart + win.width / 2;
  // ✅ استخدام منسوب النافذة من البيانات (الافتراضي 0.8 إذا لم يوجد)
const sillHeight = win.elevation ?? 0.8;
  const W = win.width;
  const H = win.height;
  const FT = Math.min(Math.max(0.03, frameWidth), W / 4, H / 4);
  const FD = Math.max(0.03, Math.min(0.25, frameDepth));
  const BT = Math.min(Math.max(0.015, mullionWidth), FT);
  const geo = getCurvedWallGeometry(wall);
  const interiorLocalSign = geo ? -1 : sign;
  const frameCenterZ = interiorLocalSign * FD / 2;
  const glassRecess = Math.min(0.012, FD * 0.35);
  const glassCenterZ = interiorLocalSign * glassRecess;
  let midX: number;
  let midY: number;
  let rotationY: number;

  if (geo) {
    // ✅ الاتجاه يعتمد على arcSpan (وليس anticlockwise)
    const arcAngle = chordFractionToArcAngle(midDist / len, geo);
    const nx_c = Math.cos(arcAngle);
    const ny_c = Math.sin(arcAngle);
    midX = geo.center.x + nx_c * geo.outerRadius;
    midY = geo.center.y + ny_c * geo.outerRadius;
    const dir = geo.arcSpan > 0 ? 1 : -1;
    rotationY = Math.atan2(-ny_c * dir, nx_c * dir);
  } else {
    // The wall path is its exterior face; keep the frame's outside edge on it.
    midX = wall.start.x + ux * midDist;
    midY = wall.start.y + uy * midDist;
    rotationY = Math.atan2(-uy, ux);
  }

  const archRadiusH = W / 2;
  const archRadiusV = archRadiusH * ARCH_STRETCH;
  const rectPartHeight = style === 'arch' ? H - archRadiusV : H;
  const archBaseY = sillHeight + rectPartHeight;
  const TRANSOM_HEIGHT = FT;
  const transomCenterY = style === 'arch' ? archBaseY - TRANSOM_DROP : archBaseY;
  const transomTopY = transomCenterY + TRANSOM_HEIGHT / 2;
  const transomBottomY = transomCenterY - TRANSOM_HEIGHT / 2;
  const sideFrameHeight = style === 'rect' ? Math.max(0.001,H-2*FT) : rectPartHeight + TRANSOM_HEIGHT / 2 - FT;
  const sideFrameCenterY = sillHeight + FT + sideFrameHeight / 2;
  const lowerColumnStartY = sillHeight + FT;
  const lowerGlassBottomY = sillHeight + FT;
  const lowerGlassTopY = style === 'rect' ? sillHeight + H - FT : transomBottomY;
  const lowerGlassH = lowerGlassTopY - lowerGlassBottomY;
  const midGlassBottomY = transomTopY;
  const midGlassTopY = archBaseY;
  const midGlassH = midGlassTopY - midGlassBottomY;
  const lowerColumnHeight = lowerGlassTopY - lowerColumnStartY;
  const midColumnStartY = transomTopY;
  const midColumnHeight = archBaseY - midColumnStartY;
  const glassW = W - FT * 2;
  // A small hidden overlap under the aluminium frame prevents raster cracks
  // between separately transformed frame and glazing meshes.
  const glassSeal = 0.006;
  const archColumnStartY = archBaseY;
  const archGlassRadiusH = Math.max(0.01, archRadiusH - FT + glassSeal);
  const archGlassRadiusV = Math.max(0.01, archRadiusV - FT + glassSeal);

  // ✅ bendParams: يستخدم arcSpan للاتجاه (وليس anticlockwise)
  const bendParams = React.useMemo(() => {
    if (!geo) return null;
    const arcAngleCenter = chordFractionToArcAngle(midDist / len, geo);
    const dir = geo.arcSpan > 0 ? 1 : -1;
    const anglePerUnit = dir / geo.radius;
    return {
      arcAngleCenter,
      anglePerUnit,
      radius: geo.outerRadius,
      centerX: geo.center.x,
      centerZ: geo.center.y,
    };
  }, [geo, midDist, len]);

  // Build the arched aluminium as one continuous ring. The inner edge uses
  // the exact same ellipse as the glazing so the glass seats under the frame
  // instead of leaving a segmented or uneven gap at the crown.
  const archFrameGeometry = React.useMemo(() => {
    if (style !== 'arch') return null;
    const outerRX = archRadiusH;
    const outerRY = archRadiusV;
    const innerRX = archGlassRadiusH;
    const innerRY = archGlassRadiusV;
    const shape = new THREE.Shape();
    shape.moveTo(-outerRX, archBaseY);
    for (let i = 0; i <= 96; i++) {
      const t = Math.PI - Math.PI * i / 96;
      shape.lineTo(outerRX * Math.cos(t), archBaseY + outerRY * Math.sin(t));
    }
    shape.lineTo(innerRX, archBaseY);
    for (let i = 0; i <= 96; i++) {
      const t = Math.PI * i / 96;
      shape.lineTo(innerRX * Math.cos(t), archBaseY + innerRY * Math.sin(t));
    }
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: FD,
      bevelEnabled: false,
      curveSegments: 96,
    });
    geometry.translate(0, 0, interiorLocalSign > 0 ? 0 : -FD);
    if (bendParams) {
      const positions = geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        const y = positions.getY(i);
        const z = positions.getZ(i);
        const angle = bendParams.arcAngleCenter + x * bendParams.anglePerUnit;
        const radius = bendParams.radius + z;
        positions.setXYZ(i, Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      }
      positions.needsUpdate = true;
      if (bendParams.anglePerUnit > 0 && geometry.index) {
        const index = geometry.index;
        for (let i = 0; i < index.count; i += 3) {
          const second = index.getX(i + 1);
          index.setX(i + 1, index.getX(i + 2));
          index.setX(i + 2, second);
        }
        index.needsUpdate = true;
      }
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }, [style, archRadiusH, archRadiusV, archGlassRadiusH, archGlassRadiusV, archBaseY, FT, FD, glassSeal, interiorLocalSign, bendParams]);

  const makeBox = (w: number, h: number, d: number, px: number, py: number, pz: number, rotZ = 0) => {
    // ✅ رفع min segments إلى 2 لضمان أن العناصر الصغيرة (أعمدة الدرابزين) تنحني بسلاسة
    const segments = bendParams ? Math.max(2, Math.min(128, Math.ceil(w / 0.02))) : 1;
    const segmentsH = bendParams && rotZ ? Math.max(2, Math.ceil(h / 0.02)) : 1;
    const box = new THREE.BoxGeometry(w, h, d, segments, segmentsH, 1);
    if (rotZ) box.rotateZ(rotZ);
    box.translate(px, py, pz);
    if (!bendParams) return box;
    const pos = box.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const angle = bendParams.arcAngleCenter + x * bendParams.anglePerUnit;
      const r = bendParams.radius + z;
      pos.setXYZ(i, Math.cos(angle) * r, y, Math.sin(angle) * r);
    }
    pos.needsUpdate = true;
    // The cylindrical transform reverses winding for positive arc direction.
    if (bendParams.anglePerUnit > 0 && box.index) {
      const index=box.index;
      for(let i=0;i<index.count;i+=3){const b=index.getX(i+1);index.setX(i+1,index.getX(i+2));index.setX(i+2,b);}
      index.needsUpdate=true;
    }
    box.computeVertexNormals();
    return box;
  };

  const groupPos: [number, number, number] = bendParams
    ? [bendParams.centerX, 0, bendParams.centerZ]
    : [midX, 0, midY];
  const groupRot: [number, number, number] = bendParams
    ? [0, 0, 0]
    : [0, rotationY, 0];

  const meshPos = (_px: number, _py: number, _pz: number): [number, number, number] => [0, 0, 0];

  // Protective grille bars share one material and do not need independent
  // scene objects. Merge their already-bent box geometries into one draw call.
  const grilleGeometry = React.useMemo(() => {
    if (grille === 'none' || glassW <= 0.04 || lowerGlassH <= 0.04) return null;
    const z = bendParams ? 0.045 : -sign * 0.045;
    const count=Math.min(24,Math.max(1,Math.ceil(glassW/.15)-1));
    const rows=Math.min(16,Math.max(1,Math.ceil(lowerGlassH/.20)-1));
    const bar=.022;
    const pieces:THREE.BufferGeometry[]=[];
    for(let i=0;i<count;i++){
      const x=-glassW/2+glassW*(i+1)/(count+1);
      pieces.push(makeBox(bar,lowerGlassH,bar,x,lowerGlassBottomY+lowerGlassH/2,z));
    }
    if(grille==='grid') for(let i=0;i<rows;i++){
      const y=lowerGlassBottomY+lowerGlassH*(i+1)/(rows+1);
      pieces.push(makeBox(glassW,bar,bar,0,y,z));
    }
    const merged=mergeGeometries(pieces,false);
    pieces.forEach(g=>g.dispose());
    if(merged) merged.computeBoundingSphere();
    return merged;
  },[grille,glassW,lowerGlassH,lowerGlassBottomY,FD,bendParams,wall]);
  React.useEffect(()=>()=>grilleGeometry?.dispose(),[grilleGeometry]);

  const specialGeometries = React.useMemo(() => {
    if (style === 'rect' || style === 'arch' || geo) return null;
    const outerPoints: [number, number][] = style === 'triangle'
      ? [[-W / 2, 0], [W / 2, 0], [0, H]]
      : style === 'slanted-left'
        ? [[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2 + W * 0.32, H]]
        : [[-W / 2, 0], [W / 2, 0], [W / 2 - W * 0.32, H], [-W / 2, H]];
    const cx = outerPoints.reduce((s, p) => s + p[0], 0) / outerPoints.length;
    const cy = outerPoints.reduce((s, p) => s + p[1], 0) / outerPoints.length;
    const inset = Math.min(FT, W * 0.12, H * 0.12);
    const innerPoints = outerPoints.map(([x, y]) => {
      const dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1;
      return [x + dx * inset / d, y + dy * inset / d] as [number, number];
    });
    const sealedGlassPoints = outerPoints.map(([x, y]) => {
      const dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1;
      const glassInset = Math.max(0, inset - glassSeal);
      return [x + dx * glassInset / d, y + dy * glassInset / d] as [number, number];
    });
    const makePath = (points: [number, number][], reverse = false) => {
      const list = reverse ? [...points].reverse() : points;
      const path = new THREE.Path();
      path.moveTo(list[0][0], list[0][1]);
      for (let i = 1; i < list.length; i++) path.lineTo(list[i][0], list[i][1]);
      path.closePath();
      return path;
    };
    const frameShape = new THREE.Shape();
    frameShape.moveTo(outerPoints[0][0], outerPoints[0][1]);
    for (let i = 1; i < outerPoints.length; i++) frameShape.lineTo(outerPoints[i][0], outerPoints[i][1]);
    frameShape.closePath();
    frameShape.holes.push(makePath(innerPoints, true));
    const glassShape = new THREE.Shape();
    glassShape.moveTo(sealedGlassPoints[0][0], sealedGlassPoints[0][1]);
    for (let i = 1; i < sealedGlassPoints.length; i++) glassShape.lineTo(sealedGlassPoints[i][0], sealedGlassPoints[i][1]);
    glassShape.closePath();
    const fillShape = new THREE.Shape();
    fillShape.moveTo(-W/2, 0); fillShape.lineTo(W/2, 0); fillShape.lineTo(W/2, H); fillShape.lineTo(-W/2, H); fillShape.closePath();
    fillShape.holes.push(makePath(innerPoints, true));
    return { frame: new THREE.ShapeGeometry(frameShape), glass: new THREE.ShapeGeometry(glassShape), backfill: new THREE.ExtrudeGeometry(fillShape,{depth:wall.thickness,bevelEnabled:false}) };
  }, [style, geo, W, H, FT, wall.thickness, glassSeal]);

  if (specialGeometries) {
    return (
      <group position={groupPos} rotation={groupRot}>
        <mesh position={[0, sillHeight, sign > 0 ? 0 : -wall.thickness]}>
          <OwnedGeometry geometry={specialGeometries.backfill} />
          <meshStandardMaterial color={windowBackgroundColor} roughness={0.8} side={THREE.DoubleSide} clippingPlanes={clippingPlanes} />
        </mesh>
        <mesh position={[0, sillHeight, 0]}>
          <OwnedGeometry geometry={specialGeometries.frame} />
          <meshStandardMaterial color={frameColor} metalness={0.5} roughness={0.3} side={THREE.DoubleSide} clippingPlanes={clippingPlanes} />
        </mesh>
        <mesh position={[0, sillHeight, glassCenterZ]}>
          <OwnedGeometry geometry={specialGeometries.glass} />
          <meshPhysicalMaterial color={glassColor} transparent opacity={glassOpacity} roughness={glassRoughness} metalness={glassReflection} side={THREE.DoubleSide} depthWrite={false} clippingPlanes={clippingPlanes} emissive={interiorLightColor} emissiveIntensity={interiorGlow} />
        </mesh>
        {Array.from({ length: Math.max(0, sashCols - 1) }, (_, i) => {
          const x = -W / 2 + W * (i + 1) / sashCols;
          return <mesh key={`shape-mullion-${i}`} position={[x, sillHeight + H / 2, frameCenterZ]}><boxGeometry args={[BT, H * 0.72, FD * 0.12]} /><meshStandardMaterial color={frameColor} metalness={0.5} roughness={0.3} clippingPlanes={clippingPlanes} /></mesh>;
        })}
      </group>
    );
  }

  const makeCircle = (radius: number, segments: number, thetaStart: number, thetaLength: number, py: number, pz: number, stretchY = ARCH_STRETCH) => {
    const geoCircle = new THREE.CircleGeometry(radius, segments, thetaStart, thetaLength);
    geoCircle.scale(1, stretchY, 1);
    geoCircle.translate(0, py, pz);
    if (bendParams) {
      const pos = geoCircle.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const angle = bendParams.arcAngleCenter + x * bendParams.anglePerUnit;
        const r = bendParams.radius + z;
        pos.setXYZ(i, Math.cos(angle) * r, y, Math.sin(angle) * r);
      }
      pos.needsUpdate = true;
      geoCircle.computeVertexNormals();
    }
    return geoCircle;
  };

  return (
    <group position={groupPos} rotation={groupRot}>
      <mesh position={meshPos(0, sillHeight + FT / 2, 0)}>
        <OwnedGeometry geometry={makeBox(W, FT, FD, 0, sillHeight + FT / 2, frameCenterZ)} />
        <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} />
      </mesh>
      <mesh position={meshPos(-W / 2 + FT / 2, sideFrameCenterY, 0)}>
        <OwnedGeometry geometry={makeBox(FT, sideFrameHeight, FD, -W / 2 + FT / 2, sideFrameCenterY, frameCenterZ)} />
        <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} />
      </mesh>
      <mesh position={meshPos(W / 2 - FT / 2, sideFrameCenterY, 0)}>
        <OwnedGeometry geometry={makeBox(FT, sideFrameHeight, FD, W / 2 - FT / 2, sideFrameCenterY, frameCenterZ)} />
        <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} />
      </mesh>
      {style === 'rect' && (
        <mesh position={meshPos(0, sillHeight + H - FT / 2, 0)}>
          <OwnedGeometry geometry={makeBox(W, FT, FD, 0, sillHeight + H - FT / 2, frameCenterZ)} />
          <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} />
        </mesh>
      )}
      {style === 'arch' && archFrameGeometry && (
        <mesh>
          <OwnedGeometry geometry={archFrameGeometry} />
          <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} />
        </mesh>
      )}
      {style === 'arch' && (
        <mesh position={meshPos(0, transomCenterY, 0)}>
          <OwnedGeometry geometry={makeBox(W - FT * 2, TRANSOM_HEIGHT, FD, 0, transomCenterY, frameCenterZ)} />
          <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} />
        </mesh>
      )}
      {/* ✅ الزجاج السفلي — polygonOffset لمنع الوميض (z-fighting) مع الإطار */}
      <mesh position={meshPos(0, lowerGlassBottomY + lowerGlassH / 2, glassCenterZ)}>
        <OwnedGeometry geometry={makeBox(glassW + glassSeal * 2, lowerGlassH + glassSeal * 2, 0.01, 0, lowerGlassBottomY + lowerGlassH / 2, glassCenterZ)} />
        <meshStandardMaterial
          color={glassColor}
          transparent
          depthWrite={false}
          opacity={glassOpacity}
          roughness={glassRoughness}
          metalness={glassReflection}
          envMapIntensity={0.5 + glassReflection}
          emissive={interiorLightColor}
          emissiveIntensity={interiorGlow}
          clippingPlanes={clippingPlanes}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      {/* ✅ الزجاج الأوسط — polygonOffset لمنع الوميض */}
      {style === 'arch' && midGlassH > 0 && (
        <mesh position={meshPos(0, midGlassBottomY + midGlassH / 2, glassCenterZ)}>
          <OwnedGeometry geometry={makeBox(glassW + glassSeal * 2, midGlassH + glassSeal * 2, 0.01, 0, midGlassBottomY + midGlassH / 2, glassCenterZ)} />
          <meshStandardMaterial
            color={glassColor}
            transparent
            opacity={glassOpacity}
            roughness={glassRoughness}
            metalness={glassReflection}
          envMapIntensity={0.5 + glassReflection}
          emissive={interiorLightColor}
          emissiveIntensity={interiorGlow}
            depthWrite={false}
            clippingPlanes={clippingPlanes}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
          />
        </mesh>
      )}
      {/* ✅ الزجاج المقوس — polygonOffset لمنع الوميض */}
      {style === 'arch' && (
        <mesh position={[0, 0, 0]}>
          <OwnedGeometry geometry={makeCircle(archGlassRadiusH, 96, 0, Math.PI, archBaseY, glassCenterZ, archGlassRadiusV / archGlassRadiusH)} />
          <meshStandardMaterial
            color={glassColor}
            transparent
            opacity={glassOpacity}
            roughness={glassRoughness}
            metalness={glassReflection}
          envMapIntensity={0.5 + glassReflection}
          emissive={interiorLightColor}
          emissiveIntensity={interiorGlow}
            side={THREE.DoubleSide}
            depthWrite={false}
            clippingPlanes={clippingPlanes}
            polygonOffset
            polygonOffsetFactor={1}
            polygonOffsetUnits={1}
          />
        </mesh>
      )}
      {/* ✅ أعمدة الدرفات السفلية — DoubleSide لمنع ظهورها كخطوط رفيعة على الجدران المنحنية */}
      {Array.from({ length: Math.max(0, sashCols - 1) }).map((_, i) => {
        const x = -glassW / 2 + (glassW / sashCols) * (i + 1);
        return (
          <mesh key={`rc-${i}`} position={meshPos(x, lowerColumnStartY + lowerColumnHeight / 2, 0)}>
            <OwnedGeometry geometry={makeBox(BT, lowerColumnHeight, FD * 0.9, x, lowerColumnStartY + lowerColumnHeight / 2, frameCenterZ)} />
            <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} />
          </mesh>
        );
      })}
      {/* ✅ أعمدة الدرفات الوسطى — DoubleSide */}
      {style === 'arch' && midColumnHeight > 0 &&
        Array.from({ length: Math.max(0, sashCols - 1) }).map((_, i) => {
          const x = -glassW / 2 + (glassW / sashCols) * (i + 1);
          return (
            <mesh key={`mc-${i}`} position={meshPos(x, midColumnStartY + midColumnHeight / 2, 0)}>
              <OwnedGeometry geometry={makeBox(BT, midColumnHeight, FD * 0.9, x, midColumnStartY + midColumnHeight / 2, frameCenterZ)} />
              <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} />
            </mesh>
          );
        })}
      {/* ✅ الأعمدة داخل القوس — DoubleSide */}
      {style === 'arch' &&
        Array.from({ length: Math.max(0, sashCols - 1) }).map((_, i) => {
          const x = -glassW / 2 + (glassW / sashCols) * (i + 1);
          const ratio = Math.max(0, Math.min(1, 1 - (x * x) / (archGlassRadiusH * archGlassRadiusH)));
          const yAtTop = archGlassRadiusV * Math.sqrt(ratio);
          // Extend each vertical sash bar 8 mm into the curved frame so their
          // ends remain connected at every arch position.
          const columnTopY = archBaseY + yAtTop + 0.008;
          const columnHeight = columnTopY - archColumnStartY;
          if (columnHeight < 0.02) return null;
          const centerY = archColumnStartY + columnHeight / 2;
          return (
            <mesh key={`ac-${i}`} position={meshPos(x, centerY, 0)}>
              <OwnedGeometry geometry={makeBox(BT, columnHeight, FD * 0.9, x, centerY, frameCenterZ)} />
              <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} />
            </mesh>
          );
        })}
      {/* ✅ الصفوف الأفقية — DoubleSide */}
      {Array.from({ length: Math.max(0, sashRows - 1) }).map((_, i) => {
        const y = lowerGlassBottomY + (lowerGlassH / sashRows) * (i + 1);
        return (
          <mesh key={`rr-${i}`} position={meshPos(0, y, 0)}>
            <OwnedGeometry geometry={makeBox(glassW, BT, FD * 0.88, 0, y, frameCenterZ)} />
            <meshStandardMaterial color={frameColor} metalness={0.55} roughness={0.32} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} />
          </mesh>
        );
      })}
      {grilleGeometry && <mesh renderOrder={3}><OwnedGeometry geometry={grilleGeometry}/><meshStandardMaterial color={grilleColor} metalness={0.45} roughness={0.38} clippingPlanes={clippingPlanes}/></mesh>}
    </group>
  );
};
