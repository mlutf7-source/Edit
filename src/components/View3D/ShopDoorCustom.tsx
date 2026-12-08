import React from 'react';
import * as THREE from 'three';
import { useSectionPlanes } from './SectionContext';
import type { View3DSettings } from './view3dTypes';
import { getShopDoorGeometryLimits } from './shopDoorGeometry';

// ✅ دالة جديدة لبناء شريط القوس كمجسم ثلاثي الأبعاد (Parametric Geometry)
// تضمن حوافاً حادة وتمنع التشوه أو الالتواء
function createShopArchBandGeometry(
  w: number,
  height: number,
  rise: number,
  innerOffset: number,
  outerOffset: number,
  depth: number
): THREE.BufferGeometry {
  const rx = w / 2;
  const baseY = height - rise;
  const segments = 64;

  const positions: number[] = [];
  const indices: number[] = [];

  const back = 0;
  const front = depth;

  for (let i = 0; i <= segments; i++) {
    const t = Math.PI - Math.PI * i / segments;
    const x = rx * Math.cos(t);
    const y = baseY + rise * Math.sin(t);
    const tx = -rx * Math.sin(t);
    const ty = rise * Math.cos(t);
    const length = Math.hypot(tx, ty) || 1;

    const nx = ty / length;
    const ny = -tx / length;

    const ix = x + nx * innerOffset;
    const iy = y + ny * innerOffset;
    const ox = x + nx * outerOffset;
    const oy = y + ny * outerOffset;

    // p1: inner back, p2: outer back, p3: inner front, p4: outer front
    positions.push(ix, iy, back, ox, oy, back, ix, iy, front, ox, oy, front);
  }

  for (let i = 0; i < segments; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // back face
    indices.push(a, b, a + 1, b, b + 1, a + 1);
    // front face
    indices.push(a + 2, a + 3, b + 2, b + 2, a + 3, b + 3);
    // inner face
    indices.push(a, a + 2, b, b, a + 2, b + 2);
    // outer face
    indices.push(a + 1, b + 1, a + 3, b + 1, b + 3, a + 3);
  }

  // end caps
  indices.push(0, 1, 2, 1, 3, 2); // left cap
  const end = segments * 4;
  indices.push(end, end + 2, end + 1, end + 1, end + 2, end + 3); // right cap

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function ShopDoorCustom({ width: w, height: h, thickness, sign, settings: s }: { width: number; height: number; thickness: number; sign: number; settings: View3DSettings }) {
  const clippingPlanes = useSectionPlanes();
  const limits = getShopDoorGeometryLimits(w, h, s);
  const t = Math.max(.001, Math.min(s.shopCorniceWidth ?? .2, w / 4, h / 5)), d = Math.max(.001, s.shopCorniceDepth ?? .08);
  const style = s.shopCorniceStyle ?? 'legacy', show = style !== 'none', transom = s.shopTransomVisible !== false;

  const band = limits.separatorBand, vh = limits.transomHeight;
  const top = limits.topBand;
  const sh = h - top - band - vh, total = h - top, y = sh + band, arch = s.shopTransomShape === 'arch';
  const face = thickness / 2;
  const color = s.shopCorniceColor ?? s.shopBaseColor;
  const corniceMaterial = s.shopCorniceMaterial ?? 'stone';
  const roughness = corniceMaterial === 'marble' ? .3 : corniceMaterial === 'paint' ? .65 : corniceMaterial === 'stone' ? .85 : (s.wallRoughness ?? .4);
  const frame = limits.transomFrame;
  const transomFrameCenterZ = -sign * face + sign * .03;
  const transomGlassZ = -sign * face + sign * .018;
  const rise = arch ? Math.min(Math.max(0, s.shopArchHeight ?? .2), limits.maxArchRise) : 0;
  const count = s.shopDoorModel === 'solid' ? 1 : Math.max(8, Math.min(60, Math.round(s.shopDoorSlatCount)));
  const slatHeight = sh / count;
  const curve = (x: number) => vh - rise + rise * Math.sqrt(Math.max(0, 1 - (2 * x / w) ** 2));
  
  const outline = React.useMemo(() => { const a = new THREE.Shape(); a.moveTo(-w / 2, 0); a.lineTo(w / 2, 0); for (let i = 0; i <= 64; i++) { const x = w / 2 - w * i / 64; a.lineTo(x, vh - rise + rise * Math.sqrt(Math.max(0, 1 - (2 * x / w) ** 2))); } a.closePath(); return a; }, [w, vh, rise]);
  const glassSeal = .006;
  const glassOutline = React.useMemo(() => { const a = new THREE.Shape(), left = -w / 2 + frame - glassSeal, right = w / 2 - frame + glassSeal, steps = 96, topInset = arch ? -glassSeal : frame - glassSeal, bottom = frame - glassSeal; a.moveTo(left, bottom); a.lineTo(right, bottom); for (let i = 0; i <= steps; i++) { const x = right - (right - left) * i / steps; a.lineTo(x, curve(x) - topInset); } a.closePath(); return a; }, [w, vh, rise, frame, arch, glassSeal]);

  // ✅ استخدام الدوال الهندسية الجديدة بدلاً من ExtrudeGeometry
  const archHeadFrame = React.useMemo(() => createShopArchBandGeometry(w, vh, rise, 0, frame, 0.06), [w, vh, rise, frame]);
  // البدء من 0 بدلاً من frame ليتطابق مع عرض العمود الجانبي
const archedCornice = React.useMemo(() => createShopArchBandGeometry(w, vh, rise, 0, frame + t, d), [w, vh, rise, frame, t, d]);
  const archedCorniceCap = React.useMemo(() => createShopArchBandGeometry(w, vh, rise, frame + t, frame + t + t * .35, d * 1.4), [w, vh, rise, frame, t, d]);

  React.useEffect(() => () => archHeadFrame.dispose(), [archHeadFrame]);
  React.useEffect(() => () => archedCornice.dispose(), [archedCornice]);
  React.useEffect(() => () => archedCorniceCap.dispose(), [archedCorniceCap]);

  const archCorniceOn = show && transom && arch && rise > 0 && s.shopTopCornice !== false;
  const archCorniceCapOn = archCorniceOn && (style === 'stepped' || style === 'classic' || style === 'bold');
  const sideCorniceWidth = archCorniceOn ? frame + t + (archCorniceCapOn ? t * .35 : 0) : t;
  
  const box = (key: string, x: number, yy: number, zz: number, ww: number, hh: number, dd: number, c: string, r = .6) => <mesh key={key} position={[x, yy, zz]}><boxGeometry args={[ww, hh, dd]} /><meshStandardMaterial color={c} roughness={r} clippingPlanes={clippingPlanes} /></mesh>;
  
  const trim = (key: string, x: number, yy: number, ww: number, hh: number, vertical = false) => {
    if (style === 'legacy') {
      const front = -sign * (face + d);
      const lineOffsets = [-.05, 0, .05].map(v => v * Math.min(1, (vertical ? ww : hh) / .2));
      return <group key={key}>
        {box('base', x, yy, 0, ww, hh, thickness + 2 * d, color, roughness)}
        {vertical && lineOffsets.map((v, i) => box('v' + i, x + v, yy, front + sign * .001, .008, Math.max(.01, hh - .04), .004, '#5a5248', .9))}
        {key === 'top' && lineOffsets.map((v, i) => box('h' + i, x, yy + v, front + sign * .001, Math.max(.01, ww - .04), .008, .004, '#5a5248', .9))}
        {key === 'separator' && (() => { const stones: React.ReactNode[] = []; let left = -ww / 2, i = 0; while (left < ww / 2 - .001) { const proud = i % 2 === 0, sw = Math.min(proud ? .2 : .1, ww / 2 - left), depth = proud ? .015 : .005; stones.push(box('stone' + i, x + left + sw / 2, yy, front - sign * (depth / 2 + .004), sw, Math.max(.01, hh - .02), depth, proud ? color : '#d0c8b8', proud ? .45 : .95)); left += sw; i++; } return stones; })()}
      </group>;
    }
    const layers = style === 'stepped' ? [1, .75, .5] : style === 'classic' ? [1, .8, .55, .85] : style === 'bold' ? [1, .9] : [1];
    let projected = 0;
    return <group key={key}>{layers.map((scale, i) => {
      const depth = d / layers.length;
      const center = -sign * (projected + depth / 2 - 0.001);
      projected += depth;
      return box('layer' + i, x, yy, center, vertical ? ww * scale : ww, vertical ? hh : hh * scale, depth, color, roughness);
    })}
    </group>;
  };
  
  return <group>
    {box('shutter-backing', 0, sh / 2, sign * .0315, w, sh, .014, s.shopDoorColor, .78)}
    {Array.from({ length: count }, (_, i) => box('slat' + i, 0, slatHeight * (i + .5), 0, w, slatHeight, .05, s.shopDoorColor))}
    {style === 'legacy' && box('shutter-bottom', 0, sh / count * .4, -sign * .056, w + .02, .06, .06, '#7a7a7a', .4)}
    
    {transom && vh > 0 && <>
      {band > 0 && !(show && s.shopSeparatorCornice !== false && style === 'legacy') && box('separator-fill', 0, sh + band / 2, sign * thickness / 2, w, band, thickness, s.shopBaseColor)}
      
      <mesh position={[0, y, transomGlassZ]} renderOrder={2}><shapeGeometry args={[glassOutline]} /><meshStandardMaterial color={s.shopTransomColor ?? s.windowGlassColor} transparent opacity={s.windowGlassOpacity} roughness={s.windowGlassRoughness ?? .12} metalness={s.windowGlassReflection ?? .45} envMapIntensity={0.5 + (s.windowGlassReflection ?? .45)} side={THREE.DoubleSide} depthWrite={false} clippingPlanes={clippingPlanes} /></mesh>
      
      {box('bottom-frame', 0, y + frame / 2, transomFrameCenterZ, w, frame, .06, s.windowFrameColor)}
      
      {Array.from({ length: Math.max(1, Math.min(8, Math.round(s.shopTransomDivisions ?? 4))) + 1 }, (_, i) => {
        const n = Math.max(1, Math.min(8, Math.round(s.shopTransomDivisions ?? 4))); const x = -w / 2 + frame / 2 + (w - frame) * i / n; const edge = i === 0 || i === n; const inner = style === 'legacy' && !arch && !edge; const barBottom = frame - glassSeal; const barTop = arch ? curve(x) + .008 : vh - frame + glassSeal; const barHeight = Math.max(.001, barTop - barBottom); return box('frame' + i, x, y + barBottom + barHeight / 2, transomFrameCenterZ, inner ? Math.min(.04, frame) : frame, barHeight, inner ? .054 : .06, s.windowFrameColor);
      })}
      
      {/* ✅ استخدام الهندسة الجديدة لإطار القوس */}
      {arch ? <mesh position={[0, y, transomFrameCenterZ - .03]}><primitive object={archHeadFrame} attach="geometry" /><meshStandardMaterial color={s.windowFrameColor} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} /></mesh> : <mesh position={[0, y + vh - frame / 2, transomFrameCenterZ]}><boxGeometry args={[w, frame, .06]} /><meshStandardMaterial color={s.windowFrameColor} clippingPlanes={clippingPlanes} /></mesh>}

      {arch && <mesh position={[0, y, sign > 0 ? 0 : -thickness]}><extrudeGeometry args={[(() => { const a = new THREE.Shape(); a.moveTo(-w / 2, vh); a.lineTo(w / 2, vh); for (let i = 0; i <= 64; i++) { const x = w / 2 - w * i / 64; a.lineTo(x, curve(x)); } a.closePath(); return a; })(), { depth: thickness, bevelEnabled: false, curveSegments: 64 }]} /><meshStandardMaterial color={s.shopBaseColor} clippingPlanes={clippingPlanes} /></mesh>}
      
      {band > 0 && show && s.shopSeparatorCornice !== false && trim('separator', 0, sh + band / 2, style === 'legacy' || s.shopSideCornice === false ? w : w, band)}
    </>}
    
  {show && s.shopSideCornice !== false && [-1, 1].map(side => {
  // ✅ حساب الارتفاع الفعلي للكرنيش الجانبي (يتوقف عند بداية القوس)
  const sideCorniceHeight = arch ? (total - rise) : total;
  return (
    <React.Fragment key={side}>
      {/* ✅ ملء الفجوة المثلثة أعلى الكرنيش الجانبي بلون الجدار لإخفاء الفراغ */}
      {arch && box('side-gap-filler' + side, side * (w + sideCorniceWidth) / 2, total - rise / 2, 0, sideCorniceWidth, rise, thickness, s.shopBaseColor)}
      {/* ✅ رسم الكرنيش الجانبي بالارتفاع الجديد */}
      {trim('side' + side, side * (w + sideCorniceWidth) / 2, sideCorniceHeight / 2, sideCorniceWidth, sideCorniceHeight, true)}
    </React.Fragment>
  );
})}
    
    {/* ✅ استخدام الهندسة الجديدة لكورنيش القوس */}
    {show && s.shopTopCornice !== false && (arch && transom && rise > 0 ? (
      <mesh position={[0, y, sign > 0 ? -thickness / 2 - d : thickness / 2]}>
        <primitive object={archedCornice} attach="geometry" />
        <meshStandardMaterial color={color} roughness={roughness} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} />
      </mesh>
    ) : (
      trim('top', 0, total + t / 2, (s.shopSideCornice !== false ? w + 2 * t : w), t)
    ))}
    
    {show && s.shopTopCornice !== false && (style === 'stepped' || style === 'classic' || style === 'bold') && arch && transom && rise > 0 ? (
      <mesh position={[0, y, sign > 0 ? -thickness / 2 - d * 1.4 : thickness / 2]}>
        <primitive object={archedCorniceCap} attach="geometry" />
        <meshStandardMaterial color={color} roughness={roughness} clippingPlanes={clippingPlanes} side={THREE.DoubleSide} />
      </mesh>
    ) : show && s.shopTopCornice !== false && (style === 'stepped' || style === 'classic' || style === 'bold') && !arch && box('cap', 0, total + t * 1.175, -sign * (d * 1.4 / 2 - .001), w + 2.5 * t, t * .35, d * 1.4, color, roughness)}
  </group>;
           }
