import React from 'react';
import * as THREE from 'three';
import { getCurvedWallGeometry } from '../../core/curvedWallGeometry';
import type { Wall, Window, Opening, Door } from '../../core/types';
import { INTERIOR_PAINT_COLOR } from './helpers/wallHelpers';
import { useSectionPlanes } from './SectionContext';

interface Props {
  wall: Wall;
  height: number;
  matProps: any;
  texture: THREE.Texture | null;
  repeatScale: number;
  isCut?: boolean;
  cutColor?: string;
  windows?: Window[];
  openings?: Opening[];
  doors?: Door[];
  doorElevations?: Record<string, number>;
}

const ARC_SEGMENTS = 64;
const SILL_HEIGHT = 1.0;

export const CurvedWallMesh: React.FC<Props> = ({
  wall, height, matProps, texture, repeatScale, isCut = false, cutColor = '#B0B0B0',
  windows = [], openings = [], doors = [], doorElevations = {}
}) => {
  const clippingPlanes = useSectionPlanes();

  const geometry = React.useMemo(() => {
    const geo = getCurvedWallGeometry(wall);
    if (!geo) return null;

    // ✅ arcSpan يحمل الإشارة — span نفسه، لا dir منفصل
    const span = geo.arcSpan;
    const dir = span > 0 ? 1 : -1;
    const chordLen = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) || 1;
    const totalArcSpan = Math.abs(span);
    const chordMidpointAngle = geo.startAngle + span / 2;
    const sinHalfSpan = Math.sin(totalArcSpan / 2);

    const chordFractionToArcAngle = (f: number): number => {
      const halfArg = (2 * f - 1) * sinHalfSpan;
      const clamped = Math.max(-1, Math.min(1, halfArg));
      return chordMidpointAngle + dir * Math.asin(clamped);
    };

    interface Hole { start: number; end: number; elev: number; top: number; }
    const holeRanges: Hole[] = [];

    const getOpeningStartLocal = (
      el: { position: number; width: number; center?: { x: number; y: number } },
      w: Wall,
    ): number => {
      if (!el.center) return el.position;
      const dx = w.end.x - w.start.x;
      const dy = w.end.y - w.start.y;
      const l = Math.hypot(dx, dy) || 1;
      const ux2 = dx / l;
      const uy2 = dy / l;
      const centerAlong = (el.center.x - w.start.x) * ux2 + (el.center.y - w.start.y) * uy2;
      return centerAlong - el.width / 2;
    };

    const pushHole = (position: number, width: number, elev: number, holeHeight: number) => {
      const midDist = position + width / 2;
      const midAngle = chordFractionToArcAngle(midDist / chordLen);
      const halfAngle = (width / 2 + 0.002) / geo.radius;
      const start = Math.max(Math.min(geo.startAngle, geo.startAngle + span), midAngle - halfAngle);
      const end = Math.min(Math.max(geo.startAngle, geo.startAngle + span), midAngle + halfAngle);
      const bottom = Math.max(0, elev);
      const top = Math.min(height, elev + holeHeight);
      if (end > start && top > bottom) holeRanges.push({start, end, elev: bottom, top});
    };

    for (const win of windows) {
  if (win.wallId !== wall.id) continue;
  pushHole(getOpeningStartLocal(win, wall), win.width, win.elevation ?? 0.8, win.height); // ✅ قراءة منسوب النافذة
    }
    for (const op of openings) {
      if (op.wallId !== wall.id) continue;
      pushHole(getOpeningStartLocal(op, wall), op.width, op.elevation || 0, op.height);
    }

    for (const door of doors) {
      if (door.wallId !== wall.id) continue;
      pushHole(getOpeningStartLocal(door, wall), door.width, doorElevations[door.id] ?? 0, door.height);
    }

    const getHoleAt = (angle: number): Hole | null => {
      for (const h of holeRanges) {
        const minA = Math.min(h.start, h.end);
        const maxA = Math.max(h.start, h.end);
        if (angle >= minA && angle <= maxA) return h;
      }
      return null;
    };

    const breakAngles: number[] = [];
    // ✅ الإصلاح الجوهري: span مباشرة بدون dir
    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      breakAngles.push(geo.startAngle + span * (i / ARC_SEGMENTS));
    }
    for (const h of holeRanges) {
      breakAngles.push(h.start, h.end);
    }
    breakAngles.sort((a, b) => dir > 0 ? a - b : b - a);
    const uniqueAngles: number[] = [];
    for (const a of breakAngles) {
      if (uniqueAngles.length === 0 || Math.abs(a - uniqueAngles[uniqueAngles.length - 1]) > 1e-4) {
        uniqueAngles.push(a);
      }
    }

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const up = new THREE.Vector3(0, 1, 0);
    const ptOuter = (angle: number, y: number) => new THREE.Vector3(
      geo.center.x + Math.cos(angle) * geo.outerRadius, y,
      geo.center.y + Math.sin(angle) * geo.outerRadius
    );
    const ptInner = (angle: number, y: number) => new THREE.Vector3(
      geo.center.x + Math.cos(angle) * geo.innerRadius, y,
      geo.center.y + Math.sin(angle) * geo.innerRadius
    );

    const groupStarts = { outer: 0, inner: 0, top: 0, bottom: 0, startCap: 0, endCap: 0 };
    const groupCounts = { outer: 0, inner: 0, top: 0, bottom: 0, startCap: 0, endCap: 0 };

    const addQuad = (
      bA: THREE.Vector3, tA: THREE.Vector3,
      bB: THREE.Vector3, tB: THREE.Vector3,
      n: THREE.Vector3, uA: number, uB: number, heightTop: number
    ) => {
      const baseIndex = positions.length / 3;
      positions.push(bA.x, bA.y, bA.z, tA.x, tA.y, tA.z, bB.x, bB.y, bB.z, tB.x, tB.y, tB.z);
      normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
      uvs.push(uA, bA.y*repeatScale, uA, tA.y*repeatScale, uB, bB.y*repeatScale, uB, tB.y*repeatScale);
      indices.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex + 1, baseIndex + 3, baseIndex + 2);
    };

    // 1. الوجه الخارجي
    groupStarts.outer = indices.length;
    for (let i = 0; i < uniqueAngles.length - 1; i++) {
      const a1 = uniqueAngles[i];
      const a2 = uniqueAngles[i + 1];
      const midA = (a1 + a2) / 2;
      const hole = getHoleAt(midA);
      const uA = Math.abs(a1 - geo.startAngle) * geo.outerRadius * repeatScale;
      const uB = Math.abs(a2 - geo.startAngle) * geo.outerRadius * repeatScale;
      const nOut = new THREE.Vector3(
  Math.cos(midA),
  0,
  Math.sin(midA)
).normalize();
      if (!hole) {
        addQuad(ptOuter(a1, 0), ptOuter(a1, height), ptOuter(a2, 0), ptOuter(a2, height), nOut, uA, uB, height);
      } else {
        if (hole.elev > 0) addQuad(ptOuter(a1, 0), ptOuter(a1, hole.elev), ptOuter(a2, 0), ptOuter(a2, hole.elev), nOut, uA, uB, hole.elev);
        if (hole.top < height) addQuad(ptOuter(a1, hole.top), ptOuter(a1, height), ptOuter(a2, hole.top), ptOuter(a2, height), nOut, uA, uB, height - hole.top);
      }
    }
    groupCounts.outer = indices.length - groupStarts.outer;

    // 2. الوجه الداخلي
    groupStarts.inner = indices.length;
    for (let i = 0; i < uniqueAngles.length - 1; i++) {
      const a1 = uniqueAngles[i];
      const a2 = uniqueAngles[i + 1];
      const midA = (a1 + a2) / 2;
      const hole = getHoleAt(midA);
      const uA = Math.abs(a1 - geo.startAngle) * geo.innerRadius * repeatScale;
      const uB = Math.abs(a2 - geo.startAngle) * geo.innerRadius * repeatScale;
      const nIn = new THREE.Vector3(
  -Math.cos(midA),
  0,
  -Math.sin(midA)
).normalize();
      if (!hole) {
        addQuad(ptInner(a1, 0), ptInner(a1, height), ptInner(a2, 0), ptInner(a2, height), nIn, uA, uB, height);
      } else {
        if (hole.elev > 0) addQuad(ptInner(a1, 0), ptInner(a1, hole.elev), ptInner(a2, 0), ptInner(a2, hole.elev), nIn, uA, uB, hole.elev);
        if (hole.top < height) addQuad(ptInner(a1, hole.top), ptInner(a1, height), ptInner(a2, hole.top), ptInner(a2, height), nIn, uA, uB, height - hole.top);
      }
    }
    groupCounts.inner = indices.length - groupStarts.inner;

    // 3. السطح العلوي
    groupStarts.top = indices.length;
    for (let i = 0; i < uniqueAngles.length - 1; i++) {
      const a1 = uniqueAngles[i];
      const a2 = uniqueAngles[i + 1];
      const midA = (a1 + a2) / 2;
      const hole = getHoleAt(midA);
      if (!hole || hole.top < height) {
        const y = height;
        const baseIndex = positions.length / 3;
        positions.push(
          ptOuter(a1, y).x, y, ptOuter(a1, y).z,
          ptInner(a1, y).x, y, ptInner(a1, y).z,
          ptOuter(a2, y).x, y, ptOuter(a2, y).z,
          ptInner(a2, y).x, y, ptInner(a2, y).z
        );
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
        indices.push(baseIndex, baseIndex + 2, baseIndex + 1, baseIndex + 2, baseIndex + 3, baseIndex + 1);
      }
      if (hole && hole.elev > 0) {
        const y = hole.elev;
        const baseIndex = positions.length / 3;
        positions.push(
          ptOuter(a1, y).x, y, ptOuter(a1, y).z,
          ptInner(a1, y).x, y, ptInner(a1, y).z,
          ptOuter(a2, y).x, y, ptOuter(a2, y).z,
          ptInner(a2, y).x, y, ptInner(a2, y).z
        );
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
        indices.push(baseIndex, baseIndex + 2, baseIndex + 1, baseIndex + 2, baseIndex + 3, baseIndex + 1);
      }
    }
    groupCounts.top = indices.length - groupStarts.top;

    // 4. السطح السفلي
    groupStarts.bottom = indices.length;
    for (let i = 0; i < uniqueAngles.length - 1; i++) {
      const a1 = uniqueAngles[i];
      const a2 = uniqueAngles[i + 1];
      const midA = (a1 + a2) / 2;
      const hole = getHoleAt(midA);
      if (!hole || hole.elev > 0) {
        const y = 0;
        const baseIndex = positions.length / 3;
        positions.push(
          ptOuter(a1, y).x, y, ptOuter(a1, y).z,
          ptInner(a1, y).x, y, ptInner(a1, y).z,
          ptOuter(a2, y).x, y, ptOuter(a2, y).z,
          ptInner(a2, y).x, y, ptInner(a2, y).z
        );
        normals.push(0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0);
        uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
        indices.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex + 2, baseIndex + 1, baseIndex + 3);
      }
      if (hole && hole.top < height) {
        const y = hole.top;
        const baseIndex = positions.length / 3;
        positions.push(
          ptOuter(a1, y).x, y, ptOuter(a1, y).z,
          ptInner(a1, y).x, y, ptInner(a1, y).z,
          ptOuter(a2, y).x, y, ptOuter(a2, y).z,
          ptInner(a2, y).x, y, ptInner(a2, y).z
        );
        normals.push(0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0);
        uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
        indices.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex + 2, baseIndex + 1, baseIndex + 3);
      }
    }
    groupCounts.bottom = indices.length - groupStarts.bottom;

    // 5. طرف البداية
    groupStarts.startCap = indices.length;
    {
      const o = ptOuter(geo.startAngle, 0);
      const inn = ptInner(geo.startAngle, 0);
      const baseIndex = positions.length / 3;
      positions.push(o.x, 0, o.z, o.x, height, o.z, inn.x, 0, inn.z, inn.x, height, inn.z);
      const n = new THREE.Vector3(o.x - geo.center.x, 0, o.z - geo.center.y).normalize();
      normals.push(n.x, 0, n.z, n.x, 0, n.z, n.x, 0, n.z, n.x, 0, n.z);
      uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
      indices.push(baseIndex, baseIndex + 2, baseIndex + 1, baseIndex + 2, baseIndex + 3, baseIndex + 1);
    }
    // 6. طرف النهاية
    groupStarts.endCap = indices.length;
    {
      const o = ptOuter(geo.endAngle, 0);
      const inn = ptInner(geo.endAngle, 0);
      const baseIndex = positions.length / 3;
      positions.push(o.x, 0, o.z, o.x, height, o.z, inn.x, 0, inn.z, inn.x, height, inn.z);
      const n = new THREE.Vector3(o.x - geo.center.x, 0, o.z - geo.center.y).normalize();
      normals.push(n.x, 0, n.z, n.x, 0, n.z, n.x, 0, n.z, n.x, 0, n.z);
      uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
      indices.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex + 2, baseIndex + 1, baseIndex + 3);
    }
    // 7. حواف الفتحات الجانبية
    for (const h of holeRanges) {
      const elev = h.elev;
      const top = Math.min(h.top, height);
      if (top <= elev) continue;
      for (const angle of [h.start, h.end]) {
        const o = ptOuter(angle, 0);
        const inn = ptInner(angle, 0);
        const baseIndex = positions.length / 3;
        positions.push(o.x, elev, o.z, o.x, top, o.z, inn.x, elev, inn.z, inn.x, top, inn.z);
        const nx = o.x - geo.center.x;
        const nz = o.z - geo.center.y;
        const len = Math.hypot(nx, nz) || 1;
        const jx = -nz / len;
        const jz = nx / len;
        normals.push(jx, 0, jz, jx, 0, jz, jx, 0, jz, jx, 0, jz);
        uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
        indices.push(baseIndex, baseIndex + 1, baseIndex + 2, baseIndex + 2, baseIndex + 1, baseIndex + 3);
      }
    }
    groupCounts.startCap = groupStarts.endCap - groupStarts.startCap;
    groupCounts.endCap = indices.length - groupStarts.endCap;

    const geo3d = new THREE.BufferGeometry();
    geo3d.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo3d.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo3d.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo3d.setIndex(indices);
    geo3d.addGroup(groupStarts.outer, groupCounts.outer, 0);
    geo3d.addGroup(groupStarts.inner, groupCounts.inner, 1);
    geo3d.addGroup(groupStarts.top, groupCounts.top, 2);
    geo3d.addGroup(groupStarts.bottom, groupCounts.bottom, 3);
    geo3d.addGroup(groupStarts.startCap, groupCounts.startCap, 4);
    geo3d.addGroup(groupStarts.endCap, groupCounts.endCap, 5);
    return geo3d;
  }, [wall, height, repeatScale, windows, openings, doors, doorElevations]);

  const owned = React.useMemo(() => {
    const resources: (THREE.Material | THREE.Texture)[] = [];
    const own = <T extends THREE.Material | THREE.Texture,>(r:T):T => { resources.push(r); return r; };
    const build = () => {
    if (!geometry) return [];
    const exteriorMaterial = (() => {
      if (!texture) {
        return own(new THREE.MeshStandardMaterial({ ...matProps, clippingPlanes, side: THREE.DoubleSide }));
      }
      const tex = own(texture.clone());
      tex.needsUpdate = true;
      tex.repeat.set(1, 1);
      const source=texture.userData as {surfaceRoughnessMap?:THREE.Texture;surfaceBumpMap?:THREE.Texture};
      const roughnessMap=source.surfaceRoughnessMap?own(source.surfaceRoughnessMap.clone()):undefined;
      const bumpMap=source.surfaceBumpMap?own(source.surfaceBumpMap.clone()):undefined;
      if(roughnessMap)roughnessMap.repeat.copy(tex.repeat);
      if(bumpMap)bumpMap.repeat.copy(tex.repeat);
      return own(new THREE.MeshStandardMaterial({ ...matProps, map: tex, roughnessMap, bumpMap, bumpScale:matProps.bumpScale??0.025, clippingPlanes, side: THREE.DoubleSide }));
    })();
    const interiorMaterial = own(new THREE.MeshStandardMaterial({
      color: INTERIOR_PAINT_COLOR,
      roughness: 0.9, metalness: 0.0, clippingPlanes, side: THREE.DoubleSide,
    }));
    const cutMaterial = own(new THREE.MeshStandardMaterial({
      color: cutColor, roughness: 0.95, metalness: 0.0, clippingPlanes, side: THREE.DoubleSide,
    }));
    const isExterior = wall.type === 'exterior';
    const topMaterial = isCut ? cutMaterial : (isExterior ? exteriorMaterial : interiorMaterial);
    const neutralMaterial = isExterior ? exteriorMaterial : interiorMaterial;
    return [neutralMaterial, interiorMaterial, topMaterial, neutralMaterial, neutralMaterial, neutralMaterial];
    };
    return {materials:build(),resources};
  }, [geometry, matProps, texture, repeatScale, isCut, cutColor, clippingPlanes, wall.type]);

  const {materials}=owned;
  React.useEffect(()=>()=>{owned.resources.forEach(r=>r.dispose());},[owned]);
  React.useEffect(()=>()=>geometry?.dispose(),[geometry]);

  if (!geometry || materials.length === 0) return null;

  return (
    <mesh key={geometry.uuid} geometry={geometry} castShadow receiveShadow>
      {materials.map((mat, i) => (
        <primitive key={`${geometry.uuid}-mat-${i}`} object={mat} attach={`material-${i}`} />
      ))}
    </mesh>
  );
};
