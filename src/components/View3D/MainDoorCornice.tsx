import React from 'react';
import * as THREE from 'three';
import { useSectionPlanes } from './SectionContext';
import type { Wall, Door } from '../../core/types';
import { getStraightWallExteriorOffset, getWallInteriorSign } from './wallExterior';
interface Props {
  wall: Wall;
    door: Door;
      color?: string;
        visible?: boolean;
          /** ✅ ارتفاع الباب عن الأرض (يُرفع الكورنيش معه) */
            elevation?: number;
            }
            const CORNICE_DEPTH = 0.15;
            const CORNICE_WIDTH = 0.10;
            const ARCH_RATIO = 0.22;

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
                              const centerAlong =
                                  (el.center.x - wall.start.x) * ux +
                                      (el.center.y - wall.start.y) * uy;
                                        return centerAlong - el.width / 2;
                                        }
                                        function createMainDoorArchGeometry(width: number, verticalRadius: number, bandWidth: number, depth: number): THREE.ExtrudeGeometry {
  const rx = width / 2;
  const ry = verticalRadius;
  const segments = 128;
  const endPadAngle = Math.min(0.12, 0.025 / Math.max(ry, 0.025));
  const points = (offset: number) => Array.from({ length: segments + 1 }, (_, i) => {
    const t = Math.PI + endPadAngle - (Math.PI + 2 * endPadAngle) * i / segments;
    const x = rx * Math.cos(t);
    const y = ry * Math.sin(t);
    const tx = -rx * Math.sin(t);
    const ty = ry * Math.cos(t);
    const length = Math.hypot(tx, ty) || 1;
    return new THREE.Vector2(x + ty / length * offset, y - tx / length * offset);
  });
  const inner = points(0);
  const outer = points(bandWidth);
  const shape = new THREE.Shape();
  outer.forEach((point, i) => i === 0 ? shape.moveTo(point.x, point.y) : shape.lineTo(point.x, point.y));
  for (let i = inner.length - 1; i >= 0; i--) shape.lineTo(inner[i].x, inner[i].y);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: segments });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

export const MainDoorCornice: React.FC<Props> = ({
                                          wall,
                                            door,
                                              color = '#EFE9DC',
                                                visible = true,
                                                  elevation = 0,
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
                                                                      const halfTh = wall.thickness / 2;
                                                                        const openingStart = getOpeningStart(door, wall);
                                                                          const midDist = openingStart + door.width / 2;
                                                                            const midX = wall.start.x + ux * midDist + nx * halfTh * sign;
                                                                              const midY = wall.start.y + uy * midDist + ny * halfTh * sign;
                                                                                const rotationY = Math.atan2(-uy, ux);
                                                                                  const W = door.width;
                                                                                    const H = door.height;
                                                                                      const rH = W / 2;
                                                                                        const rV = H * ARCH_RATIO;
                                                                                          const archBase = H - rV;
                                                                                          const corniceLocalZ = getStraightWallExteriorOffset(wall, halfTh + CORNICE_DEPTH / 2 + 0.004);
                                                                                              const material = React.useMemo(
                                                                                                  () =>
                                                                                                        new THREE.MeshStandardMaterial({
                                                                                                                color,
                                                                                                                        roughness: 0.4,
                                                                                                                                metalness: 0.05,
  clippingPlanes,
                                                                                                                                      }),
                                                                                                                                          [color, clippingPlanes],
                                                                                                                                            );
                                                                                                                                              React.useEffect(() => () => material.dispose(), [material]);
  const sideColumnHeight = archBase;
                                                                                                                                                const sideColumnCenterY = sideColumnHeight / 2;
                                                                                                                                                  const sillWidth = W + CORNICE_WIDTH * 2;
  const archCorniceGeometry = React.useMemo(
    () => createMainDoorArchGeometry(W, rV, CORNICE_WIDTH, CORNICE_DEPTH),
    [W, rV],
  );
  React.useEffect(() => () => archCorniceGeometry.dispose(), [archCorniceGeometry]);
  if (!visible) return null;
                                                                                                                                                    return (
                                                                                                                                                        <group position={[midX, elevation, midY]} rotation={[0, rotationY, 0]}>
                                                                                                                                                              {/* العمود الأيسر */}
                                                                                                                                                                    <mesh
                                                                                                                                                                            position={[-W / 2 - CORNICE_WIDTH / 2, sideColumnCenterY, corniceLocalZ]}
                                                                                                                                                                                    material={material}
                                                                                                                                                                                          >
                                                                                                                                                                                                  <boxGeometry args={[CORNICE_WIDTH, sideColumnHeight, CORNICE_DEPTH]} />
                                                                                                                                                                                                        </mesh>
                                                                                                                                                                                                              {/* العمود الأيمن */}
                                                                                                                                                                                                                    <mesh
                                                                                                                                                                                                                            position={[W / 2 + CORNICE_WIDTH / 2, sideColumnCenterY, corniceLocalZ]}
                                                                                                                                                                                                                                    material={material}
                                                                                                                                                                                                                                          >
                                                                                                                                                                                                                                                  <boxGeometry args={[CORNICE_WIDTH, sideColumnHeight, CORNICE_DEPTH]} />
                                                                                                                                                                                                                                                        </mesh>
                                                                                                                                                                                                                                                              {/* العتبة السفلية */}
                                                                                                                                                                                                                                                                    <mesh
                                                                                                                                                                                                                                                                            position={[0, CORNICE_WIDTH / 2, corniceLocalZ]}
                                                                                                                                                                                                                                                                                    material={material}
                                                                                                                                                                                                                                                                                          >
                                                                                                                                                                                                                                                                                                  <boxGeometry args={[sillWidth, CORNICE_WIDTH, CORNICE_DEPTH]} />
                                                                                                                                                                                                                                                                                                        </mesh>
                                                                                                                                                                                                                                                                                                              {/* القوس العلوي: شريط هندسي متصل، مع امتداد مخفي داخل العمودين الجانبيين */}
        <mesh geometry={archCorniceGeometry} position={[0, archBase, corniceLocalZ]} material={material} />
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              </group>
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                );
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                };
