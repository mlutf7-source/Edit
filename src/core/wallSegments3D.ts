import type { Wall, Window, Door, Point } from './types';

export interface WallBox {
  position: [number, number, number];
  size: [number, number, number];
  rotationY: number;
  normalSign: 1 | -1;
  isExterior: boolean;
}

export interface ArchWindowGeometry {
  midX: number;
  midY: number;
  rotationY: number;
  W: number;
  H: number;
  rH: number;
  rV: number;
  archBase: number;
  sillHeight: number;
}

interface Opening {
  start: number;
  end: number;
  bottom: number;
  top: number;
}

export const ARCH_STRETCH = 0.35;
export const SILL_HEIGHT = 1.0;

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

export function getArchWindowGeometry(
  wall: Wall,
  win: Window,
): ArchWindowGeometry {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const sign = wall.normalSign ?? 1;
  const halfTh = wall.thickness / 2;
  const openingStart = getOpeningStart(win, wall);
  const midDist = openingStart + win.width / 2;

  const W = win.width;
  const H = win.height;
  const rH = W / 2;
  const rV = rH * ARCH_STRETCH;
  const archBase = H - rV;

  let midX: number;
  let midY: number;
  let rotationY: number;

  // ✅ التحقق من وجود انحناء بالاعتماد على الخصائص الأساسية للجدار فقط
  if (wall.curveRadius && wall.curveRadius > 0) {
    // حساب المركز رياضياً دون استدعاء دوال خارجية قد تفشل
    const chord = Math.hypot(dx, dy);
    const outerR = wall.curveRadius;
    const offset = Math.sqrt(outerR * outerR - (chord / 2) ** 2);
    const side = wall.curveSide ?? 1;
    const centerX = (wall.start.x + wall.end.x) / 2 - nx * offset * side;
    const centerY = (wall.start.y + wall.end.y) / 2 - ny * offset * side;

    const startAngle = Math.atan2(wall.start.y - centerY, wall.start.x - centerX);
    const endAngle = Math.atan2(wall.end.y - centerY, wall.end.x - centerX);

    // تطبيع الزاوية
    let arcSpan = endAngle - startAngle;
    while (arcSpan > Math.PI) arcSpan -= 2 * Math.PI;
    while (arcSpan <= -Math.PI) arcSpan += 2 * Math.PI;

    const dir = arcSpan > 0 ? 1 : -1;
    const totalArcSpan = Math.abs(arcSpan);
    const chordMidpointAngle = startAngle + arcSpan / 2;
    const sinHalfSpan = Math.sin(totalArcSpan / 2);
    const f = midDist / len;
    const halfArg = (2 * f - 1) * sinHalfSpan;
    const clamped = Math.max(-1, Math.min(1, halfArg));
    const arcAngle = chordMidpointAngle + dir * Math.asin(clamped);

    const nx_c = Math.cos(arcAngle);
    const ny_c = Math.sin(arcAngle);
    const radius = Math.max(0.01, outerR - halfTh);

    midX = centerX + nx_c * (radius + halfTh);
    midY = centerY + ny_c * (radius + halfTh);
    rotationY = Math.atan2(-ny_c * dir, nx_c * dir);
  } else {
    // الجدران المستقيمة (لم نغير فيها شيئاً)
    midX = wall.start.x + ux * midDist + nx * halfTh * sign;
    midY = wall.start.y + uy * midDist + ny * halfTh * sign;
    rotationY = Math.atan2(-uy, ux);
  }

  return {
    midX,
    midY,
    rotationY,
    W,
    H,
    rH,
    rV,
    archBase,
    sillHeight: win.elevation ?? 0.8, // ✅ قراءة منسوب النافذة
  };
      }
export function splitWallByOpenings(
  wall: Wall,
  windows: Window[],
  doors: Door[],
  wallHeight: number,
  viewHeight: number,
  doorElevations?: Record<string, number>,
  openings?: any[], // ✅ إضافة الفتحات
): WallBox[] {
  const dx = wall.end.x - wall.start.x;
  const dy = wall.end.y - wall.start.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [];
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const sign = wall.normalSign ?? 1;
  const halfTh = wall.thickness / 2;
  const offX = nx * halfTh * sign;
  const offY = ny * halfTh * sign;
  const rotationY = Math.atan2(-dy, dx);
  
  // المتغير الداخلي لتجنب التعارض مع الباراميتر الجديد
  const localOpenings: Opening[] = []; 

  windows
  .filter(w => w.wallId === wall.id)
  .forEach(w => {
    const startDist = getOpeningStart(w, wall);
    const elev = w.elevation ?? 0.8; // ✅ قراءة منسوب النافذة
    localOpenings.push({
      start: startDist,
      end: startDist + w.width,
      bottom: elev,
      top: elev + w.height,
    });
  });
    
  doors
    .filter(d => d.wallId === wall.id)
    .forEach(d => {
      const startDist = getOpeningStart(d, wall);
      const elev = doorElevations?.[d.id] ?? 0;
      localOpenings.push({
        start: startDist,
        end: startDist + d.width,
        bottom: elev,
        top: elev + d.height,
      });
    });
    
  // ✅ إضافة الفتحات الجديدة للقص في 3D
  if (openings) {
    openings
      .filter(op => op.wallId === wall.id)
      .forEach(op => {
        const startDist = getOpeningStart(op, wall);
        const elev = op.elevation ?? 0;
        localOpenings.push({
          start: startDist,
          end: startDist + op.width,
          bottom: elev,
          top: elev + op.height,
        });
      });
  }
  
  localOpenings.sort((a, b) => a.start - b.start);           

  const boxes: WallBox[] = [];
  const effHeight = Math.min(viewHeight, wallHeight);
    
  const addBox = (
    startDist: number,
    endDist: number,
    bottom: number,
    top: number,
  ) => {
    if (endDist - startDist < 1e-4) return;
    if (top - bottom < 1e-4) return;
    const midDist = (startDist + endDist) / 2;
    const midX = wall.start.x + ux * midDist + offX;
    const midY = wall.start.y + uy * midDist + offY;
    const midZ = (bottom + top) / 2;
    boxes.push({
      position: [midX, midZ, midY],
      size: [endDist - startDist, top - bottom, wall.thickness],
      rotationY,
      normalSign: (wall.normalSign ?? 1) as 1 | -1,
      isExterior: wall.type === 'exterior',
    });
  };
                          
  let cursor = 0;
  // ✅ التعديل هنا: نستخدم localOpenings
  for (const op of localOpenings) {
    if (op.start > cursor) addBox(cursor, op.start, 0, effHeight);
    if (op.bottom > 0) addBox(op.start, op.end, 0, Math.min(op.bottom, effHeight));
    if (op.top < effHeight) addBox(op.start, op.end, op.top, effHeight);
    cursor = Math.max(cursor, op.end);
  }
  if (cursor < len) addBox(cursor, len, 0, effHeight);
      
  return boxes;
}

/**
 * ✅ حساب مساحة الأرض من حدود الأرض المرسومة (Shoelace)
 */
export function computeLandBoundaryArea(walls: Wall[]): number {
  const boundaries = walls.filter(w => w.kind === 'land-boundary');
  if (boundaries.length < 3) return 0;
  const EPS = 0.05;
  const points: Point[] = [];
  
  const addPoint = (p: Point) => {
    if (!points.some(q => Math.hypot(q.x - p.x, q.y - p.y) < EPS)) {
      points.push({ x: p.x, y: p.y });
    }
  };
  
  boundaries.forEach(b => {
    addPoint(b.start);
    addPoint(b.end);
  });
  
  if (points.length < 3) return 0;
  const used = new Set<number>();
  const ordered: Point[] = [points[0]];
  used.add(0);
  let current = 0;
  let safety = 0;
  
  while (safety++ < points.length + 2) {
    const cur = points[current];
    let found = -1;
    for (let i = 0; i < points.length; i++) {
      if (used.has(i)) continue;
      const connected = boundaries.some(b => {
        const s = Math.hypot(b.start.x - cur.x, b.start.y - cur.y) < EPS;
        const e = Math.hypot(b.end.x - cur.x, b.end.y - cur.y) < EPS;
        const si = Math.hypot(b.start.x - points[i].x, b.start.y - points[i].y) < EPS;
        const ei = Math.hypot(b.end.x - points[i].x, b.end.y - points[i].y) < EPS;
        return (s && ei) || (e && si);
      });
      if (connected) {
        found = i;
        break;
      }
    }
    if (found < 0) break;
    ordered.push(points[found]);
    used.add(found);
    current = found;
    if (current === 0) break;
  }
  
  if (ordered.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < ordered.length; i++) {
    const j = (i + 1) % ordered.length;
    area += ordered[i].x * ordered[j].y - ordered[j].x * ordered[i].y;
  }
  return Math.abs(area / 2);
        }
