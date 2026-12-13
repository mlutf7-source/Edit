import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { Pickable, type PickTarget } from './Pickable';
import type { OutdoorElement } from './view3dTypes';

// ============================================================
// نماذج GLB الخارجية
// ============================================================

const MODEL_PATHS: Partial<Record<OutdoorElement['kind'], string>> = {
  tree: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/tree_deciduous.glb',
  palm: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/tree_palm.glb',
  car: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/car.glb',
  fountain: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/fountain.glb',
  bench: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/high_bench.glb',
  streetlight: 'https://cdn.jsdelivr.net/npm/@mappedin/3d-assets@0.0.14/binary/street_lamp.glb',
};

Object.values(MODEL_PATHS).forEach(url => {
  if (url) useGLTF.preload(url);
});

// ============================================================
// تحميل النموذج مع الحفاظ على نسبه الطبيعية
// ============================================================

interface ModelLoaderProps {
  url: string;
  width: number;
  height: number;
  depth: number;
}

const ModelLoader: React.FC<ModelLoaderProps> = ({
  url,
  width,
  height,
  depth,
}) => {
  const { scene } = useGLTF(url);

  const model = useMemo(() => {
    const clone = scene.clone(true);

    // تصحيح اتجاه النموذج كما في التنفيذ السابق.
    clone.rotation.x = -Math.PI / 2;
    clone.updateMatrixWorld(true);

    // حساب الأبعاد الأصلية بعد تصحيح الاتجاه.
    const originalBox = new THREE.Box3().setFromObject(clone);
    const originalSize = new THREE.Vector3();
    originalBox.getSize(originalSize);

    const safeWidth = Math.max(width, 0.01);
    const safeHeight = Math.max(height, 0.01);
    const safeDepth = Math.max(depth, 0.01);

    // استخدام معامل موحد للمحاور الثلاثة لمنع تشويه النسب.
    const scaleX = safeWidth / Math.max(originalSize.x, 0.0001);
    const scaleY = safeHeight / Math.max(originalSize.y, 0.0001);
    const scaleZ = safeDepth / Math.max(originalSize.z, 0.0001);

    const uniformScale = Math.min(scaleX, scaleY, scaleZ);

    clone.scale.setScalar(uniformScale);
    clone.updateMatrixWorld(true);

    // إعادة حساب الحدود بعد التحجيم.
    const finalBox = new THREE.Box3().setFromObject(clone);
    const center = new THREE.Vector3();
    finalBox.getCenter(center);

    // توسيط المجسم أفقياً وجعل قاعدته عند y = 0.
    clone.position.x -= center.x;
    clone.position.y -= finalBox.min.y;
    clone.position.z -= center.z;

    clone.updateMatrixWorld(true);

    clone.traverse(child => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;

        const mesh = child as THREE.Mesh;
        if (mesh.material) {
          const materials = Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material];

          materials.forEach(material => {
            material.needsUpdate = true;
          });
        }
      }
    });

    return clone;
  }, [scene, width, height, depth]);

  return <primitive object={model} />;
};

// ============================================================
// مجسمات البيئة الخارجية البرمجية
// ============================================================

interface SiteObjectProps {
  element: OutdoorElement;
  nightLighting: boolean;
  gardenLightColor: string;
  gardenLightIntensity: number;
}

function SiteObject({
  element,
  nightLighting,
  gardenLightColor,
  gardenLightIntensity,
}: SiteObjectProps) {
  const green = element.secondaryColor ?? '#4ade80';
  const stone = element.color;

  const Mat = ({
    color,
    rough = 0.8,
    metal = 0.1,
  }: {
    color: string;
    rough?: number;
    metal?: number;
  }) => (
    <meshStandardMaterial
      color={color}
      roughness={rough}
      metalness={metal}
      envMapIntensity={0.5}
    />
  );

  switch (element.kind) {
    case 'tree':
      return (
        <group>
          <mesh castShadow receiveShadow position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.05, 0.1, 0.6, 10]} />
            <Mat color="#5c4033" />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.75, 0]}>
            <icosahedronGeometry args={[0.4, 2]} />
            <Mat color={green} metal={0} />
          </mesh>
          <mesh castShadow receiveShadow position={[-0.2, 0.6, 0.1]}>
            <icosahedronGeometry args={[0.25, 2]} />
            <Mat color={green} metal={0} />
          </mesh>
          <mesh castShadow receiveShadow position={[0.2, 0.65, -0.1]}>
            <icosahedronGeometry args={[0.25, 2]} />
            <Mat color={green} metal={0} />
          </mesh>
        </group>
      );

    case 'palm':
      return (
        <group>
          <mesh castShadow receiveShadow position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.04, 0.08, 1, 10]} />
            <Mat color="#8c6b48" />
          </mesh>
          {Array.from({ length: 10 }, (_, i) => (
            <mesh
              key={i}
              castShadow
              position={[0, 1, 0]}
              rotation={[
                Math.cos(i * Math.PI / 5) * 0.6,
                i * Math.PI / 5,
                Math.sin(i * Math.PI / 5) * 0.6,
              ]}
            >
              <coneGeometry args={[0.08, 0.7, 7]} />
              <Mat color={green} />
            </mesh>
          ))}
        </group>
      );

    case 'shrub':
      return (
        <group>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh
              key={i}
              castShadow
              receiveShadow
              position={[
                Math.cos(i * Math.PI * 2 / 7) * 0.22,
                0.2 + (i % 2) * 0.08,
                Math.sin(i * Math.PI * 2 / 7) * 0.22,
              ]}
            >
              <icosahedronGeometry args={[0.2, 2]} />
              <Mat color={green} />
            </mesh>
          ))}
        </group>
      );

    case 'flowers':
      return (
        <group>
          <mesh castShadow receiveShadow position={[0, 0.08, 0]}>
            <boxGeometry args={[0.95, 0.16, 0.65]} />
            <Mat color="#76543b" />
          </mesh>
          {Array.from({ length: 9 }, (_, i) => {
            const x = (i % 3 - 1) * 0.28;
            const z = (Math.floor(i / 3) - 1) * 0.2;
            const flowerColor = ['#f472b6', '#facc15', '#c084fc'][i % 3];

            return (
              <group key={i} position={[x, 0.18, z]}>
                <mesh castShadow position={[0, 0.12, 0]}>
                  <cylinderGeometry args={[0.008, 0.012, 0.24, 6]} />
                  <Mat color="#347a3b" />
                </mesh>
                <mesh castShadow position={[0, 0.25, 0]}>
                  <sphereGeometry args={[0.065, 10, 8]} />
                  <Mat color={flowerColor} />
                </mesh>
              </group>
            );
          })}
        </group>
      );

    case 'grass':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.025, 0]}>
            <boxGeometry args={[1, 0.05, 1]} />
            <Mat color="#477d36" rough={1} />
          </mesh>
          {Array.from({ length: 45 }, (_, i) => (
            <mesh
              key={i}
              castShadow
              position={[
                ((i * 17) % 43) / 43 - 0.5,
                0.08 + (i % 3) * 0.015,
                ((i * 29) % 41) / 41 - 0.5,
              ]}
              rotation={[0, (i * 0.7) % Math.PI, 0]}
            >
              <coneGeometry args={[0.012, 0.13, 4]} />
              <Mat color={i % 2 ? '#4d913c' : '#72a94d'} />
            </mesh>
          ))}
        </group>
      );

    case 'car':
      return (
        <group>
          <mesh castShadow receiveShadow position={[0, 0.25, 0]}>
            <boxGeometry args={[0.95, 0.28, 0.46]} />
            <Mat color={stone} rough={0.35} metal={0.55} />
          </mesh>
          <mesh castShadow position={[-0.08, 0.43, 0]}>
            <boxGeometry args={[0.48, 0.22, 0.4]} />
            <Mat color="#263b4b" rough={0.25} metal={0.35} />
          </mesh>
          {[-0.3, 0.3].map(x =>
            [-0.25, 0.25].map(z => (
              <mesh
                key={`${x}-${z}`}
                castShadow
                rotation={[Math.PI / 2, 0, 0]}
                position={[x, 0.13, z]}
              >
                <cylinderGeometry args={[0.105, 0.105, 0.07, 16]} />
                <Mat color="#17191c" rough={0.95} />
              </mesh>
            )),
          )}
          {[-0.38, 0.38].map(x => (
            <mesh key={x} position={[x, 0.29, 0]}>
              <boxGeometry args={[0.035, 0.07, 0.36]} />
              <Mat color="#fef3c7" rough={0.3} />
            </mesh>
          ))}
        </group>
      );

    case 'fence':
    case 'gate':
      return (
        <group>
          {[-0.47, 0.47].map(x => (
            <mesh key={`post${x}`} castShadow receiveShadow position={[x, 0.5, 0]}>
              <boxGeometry args={[0.08, 1, 0.08]} />
              <Mat color={stone} />
            </mesh>
          ))}
          {[-0.02, 0.88].map(y => (
            <mesh key={`rail${y}`} castShadow position={[0, y, 0]}>
              <boxGeometry args={[0.98, 0.06, 0.08]} />
              <Mat color={stone} />
            </mesh>
          ))}
          {Array.from(
            { length: element.kind === 'gate' ? 7 : 9 },
            (_, i) => {
              const count = element.kind === 'gate' ? 7 : 9;
              return (
                <mesh
                  key={i}
                  castShadow
                  position={[-0.42 + i * 0.84 / (count - 1), 0.46, 0]}
                >
                  <boxGeometry args={[0.03, 0.8, 0.03]} />
                  <Mat color={stone} metal={0.4} rough={0.45} />
                </mesh>
              );
            },
          )}
        </group>
      );

    case 'pool':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.08, 0]}>
            <boxGeometry args={[1, 0.16, 1]} />
            <Mat color="#cbd5e1" />
          </mesh>
          <mesh position={[0, 0.17, 0]}>
            <boxGeometry args={[0.86, 0.02, 0.86]} />
            <Mat color="#0ea5e9" rough={0.05} metal={0.35} />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <boxGeometry args={[0.75, 0.008, 0.75]} />
            <Mat color="#38bdf8" rough={0.02} metal={0.2} />
          </mesh>
        </group>
      );

    case 'fountain':
      return (
        <group>
          <mesh castShadow receiveShadow position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.48, 0.42, 0.2, 32]} />
            <Mat color={stone} rough={0.35} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <cylinderGeometry args={[0.4, 0.4, 0.025, 32]} />
            <Mat color="#38bdf8" rough={0.08} metal={0.2} />
          </mesh>
          <mesh castShadow position={[0, 0.37, 0]}>
            <cylinderGeometry args={[0.12, 0.18, 0.3, 20]} />
            <Mat color={stone} rough={0.35} />
          </mesh>
          <mesh castShadow position={[0, 0.55, 0]}>
            <sphereGeometry args={[0.11, 20, 16]} />
            <Mat color="#dbeafe" rough={0.12} metal={0.25} />
          </mesh>
          <mesh position={[0, 0.7, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.3, 8]} />
            <Mat color="#7dd3fc" rough={0.1} />
          </mesh>
        </group>
      );

    case 'pergola':
      return (
        <group>
          {[-0.43, 0.43].map(x =>
            [-0.43, 0.43].map(z => (
              <mesh
                key={`${x}-${z}`}
                castShadow
                receiveShadow
                position={[x, 0.48, z]}
              >
                <boxGeometry args={[0.07, 0.96, 0.07]} />
                <Mat color={stone} />
              </mesh>
            )),
          )}
          <mesh castShadow position={[0, 0.91, -0.43]}>
            <boxGeometry args={[1, 0.08, 0.08]} />
            <Mat color={stone} />
          </mesh>
          <mesh castShadow position={[0, 0.91, 0.43]}>
            <boxGeometry args={[1, 0.08, 0.08]} />
            <Mat color={stone} />
          </mesh>
          {Array.from({ length: 7 }, (_, i) => (
            <mesh
              key={i}
              castShadow
              position={[-0.42 + i * 0.14, 0.98, 0]}
            >
              <boxGeometry args={[0.055, 0.07, 0.96]} />
              <Mat color={stone} />
            </mesh>
          ))}
        </group>
      );

    case 'streetlight':
      return (
        <group>
          <mesh castShadow position={[0, 0.49, 0]}>
            <cylinderGeometry args={[0.02, 0.05, 1, 12]} />
            <Mat color="#1f2937" metal={0.9} rough={0.2} />
          </mesh>
          <mesh
            castShadow
            position={[0.12, 0.95, 0]}
            rotation={[0, 0, -Math.PI / 3]}
          >
            <cylinderGeometry args={[0.015, 0.015, 0.3, 8]} />
            <Mat color="#1f2937" metal={0.9} rough={0.2} />
          </mesh>
          <mesh castShadow position={[0.25, 0.88, 0]}>
            <boxGeometry args={[0.15, 0.04, 0.15]} />
            <Mat color="#1f2937" metal={0.9} />
          </mesh>
          <mesh castShadow position={[0.25, 0.86, 0]}>
            <sphereGeometry args={[0.05, 16, 16]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#ca8a04"
              emissiveIntensity={nightLighting ? 3 : 0.5}
            />
          </mesh>
          {nightLighting && (
            <pointLight
              position={[0.25, 0.86, 0]}
              color={gardenLightColor}
              intensity={gardenLightIntensity}
              distance={15}
              decay={2}
            />
          )}
        </group>
      );

    case 'bench':
      return (
        <group>
          {Array.from({ length: 3 }, (_, i) => (
            <mesh
              key={`seat${i}`}
              castShadow
              receiveShadow
              position={[0, 0.4, i * 0.13 - 0.13]}
            >
              <boxGeometry args={[0.9, 0.04, 0.12]} />
              <Mat color="#78350f" />
            </mesh>
          ))}
          {Array.from({ length: 2 }, (_, i) => (
            <mesh
              key={`back${i}`}
              castShadow
              position={[0, 0.6, -0.2 + i * 0.13]}
            >
              <boxGeometry args={[0.9, 0.1, 0.04]} />
              <Mat color="#78350f" />
            </mesh>
          ))}
          {[-0.35, 0.35].map(x => (
            <mesh key={x} castShadow position={[x, 0.2, 0]}>
              <boxGeometry args={[0.05, 0.4, 0.35]} />
              <Mat color="#1f2937" metal={0.8} rough={0.4} />
            </mesh>
          ))}
        </group>
      );

    case 'paving':
      return (
        <group>
          <mesh receiveShadow position={[0, 0.035, 0]}>
            <boxGeometry args={[1, 0.07, 1]} />
            <Mat color={stone} rough={0.9} />
          </mesh>
          {[-0.3, -0.1, 0.1, 0.3].map(v => (
            <React.Fragment key={v}>
              <mesh position={[v, 0.073, 0]}>
                <boxGeometry args={[0.015, 0.008, 0.98]} />
                <Mat color="#4b5563" />
              </mesh>
              <mesh position={[0, 0.073, v]}>
                <boxGeometry args={[0.98, 0.008, 0.015]} />
                <Mat color="#4b5563" />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      );

    default:
      return null;
  }
}

// ============================================================
// العنصر الخارجي: تحديد، تحريك، وتحجيم
// ============================================================

interface OutdoorElement3DProps {
  element: OutdoorElement;
  selected?: PickTarget | null;
  onPick?: (target: PickTarget) => void;
  onMove?: (id: string, x: number, z: number) => void;
  lockDrag?: (locked: boolean) => void;
  nightLighting?: boolean;
  gardenLightColor?: string;
  gardenLightIntensity?: number;
}

export function OutdoorElement3D({
  element,
  selected,
  onPick,
  onMove,
  lockDrag,
  nightLighting = false,
  gardenLightColor = '#ffe2a5',
  gardenLightIntensity = 1.4,
}: OutdoorElement3DProps) {
  const { camera, gl, raycaster, pointer } = useThree();

  const cleanup = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    return () => cleanup.current?.();
  }, []);

  const target: PickTarget = {
    kind: 'outdoorElement',
    id: element.id,
    floor: -1,
  };

  const start = (event: ThreeEvent<PointerEvent>) => {
    if (
      !selected ||
      selected.kind !== target.kind ||
      selected.id !== target.id ||
      event.button !== 0 ||
      !onMove ||
      cleanup.current
    ) {
      return;
    }

    event.stopPropagation();
    event.preventDefault();

    const canvas = gl.domElement;
    const id = event.pointerId;
    const plane = new THREE.Plane(
      new THREE.Vector3(0, 1, 0),
      -element.y,
    );

    let moved = false;
    let frameId = 0;
    let pendingPosition: { x: number; z: number } | null = null;

    const rayPoint = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      pointer.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );

      raycaster.setFromCamera(pointer, camera);

      return raycaster.ray.intersectPlane(
        plane,
        new THREE.Vector3(),
      );
    };

    // نحتفظ بمكان اللمس داخل العنصر؛ حتى لا يقفز مركزه إلى الإصبع.
    const origin = rayPoint(event.clientX, event.clientY);
    if (!origin) return;

    const grabOffsetX = origin.x - element.x;
    const grabOffsetZ = origin.z - element.z;

    const flushMove = () => {
      frameId = 0;
      if (!pendingPosition) return;

      const next = pendingPosition;
      pendingPosition = null;
      onMove(element.id, next.x, next.z);
    };

    lockDrag?.(true);

    try {
      canvas.setPointerCapture(id);
    } catch {
      // يستمر السحب عبر مستمعات المؤشر على window عند تعذر الالتقاط.
    }

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;

      ev.preventDefault();

      const point = rayPoint(ev.clientX, ev.clientY);
      if (!point) return;

      if (!moved && Math.hypot(point.x - origin.x, point.z - origin.z) > 0.008) {
        moved = true;
      }

      if (!moved) return;

      // إحداثيات مركز العنصر = موضع الإصبع - إزاحة نقطة الإمساك.
      pendingPosition = {
        x: point.x - grabOffsetX,
        z: point.z - grabOffsetZ,
      };

      // تحديث واحد كحد أقصى لكل إطار لتقليل إعادة رسم React أثناء السحب.
      if (!frameId) {
        frameId = window.requestAnimationFrame(flushMove);
      }
    };

    const finish = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('blur', finish);
      canvas.removeEventListener('lostpointercapture', finish);

      if (frameId) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }

      // لا نفقد آخر موضع وصل إليه الإصبع عند رفعه بسرعة.
      if (pendingPosition) flushMove();

      try {
        if (canvas.hasPointerCapture(id)) {
          canvas.releasePointerCapture(id);
        }
      } catch {
        // قد يكون المتصفح قد أنهى الالتقاط تلقائياً.
      }

      lockDrag?.(false);
      cleanup.current = null;
    };

    cleanup.current = finish;

    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('blur', finish);
    canvas.addEventListener('lostpointercapture', finish);
  };

  const modelUrl = MODEL_PATHS[element.kind];

  return (
    <Pickable target={target} selected={selected} onPick={onPick}>
      <group
        position={[element.x, element.y, element.z]}
        rotation={[0, element.rotation, 0]}
        onPointerDown={start}
      >
        {modelUrl ? (
          <ModelLoader
            url={modelUrl}
            width={element.width}
            height={element.height}
            depth={element.depth}
          />
        ) : (
          <group
            scale={[
              Math.max(element.width, 0.01),
              Math.max(element.height, 0.01),
              Math.max(element.depth, 0.01),
            ]}
          >
            <SiteObject
              element={element}
              nightLighting={nightLighting}
              gardenLightColor={gardenLightColor}
              gardenLightIntensity={gardenLightIntensity}
            />
          </group>
        )}
      </group>
    </Pickable>
  );
}
