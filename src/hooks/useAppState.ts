import { studioNotify, studioConfirm } from '../utils/studioDialogs';
import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import type { Wall, AppMode, DrawingType, Point, Column, Window, Door, Opening, TextElement, Stair, NorthArrow, ClipFrame, PlanImage, Axis, StairElement, DoorType, ColumnShape, RoundedCorner } from '../core/types';
import type { Dimension } from '../core/dimensionTypes';
import type { RoomRegion, RegionType } from '../core/regionTypes';
import type { LayersState } from '../components/Toolbar/LayersPanel';
import { useElementManager } from './useElementManager';
import { useRegionManager } from './useRegionManager';
import { useTextManager } from './useTextManager';
import { useStairManager } from './useStairManager';
import { useCalculations } from './useCalculations';
import { distance, closestPointOnSegment, segmentIntersection, wallRectangle } from '../core/geometry';
import { DEFAULT_COLUMN, DEFAULT_WINDOW, DEFAULT_DOOR } from '../core/types';
import { FENCE_THICKNESS } from '../core/types';
import { v4 as uuidv4 } from 'uuid';
import { useProjectManager } from './useProjectManager';
import { useStairElementManager } from './useStairElementManager';
import { useStairElementEdit } from './useStairElementEdit';
import { LEGACY_VIEW3D_SETTINGS, getNewView3DSettings, type View3DSettings } from '../components/View3D/view3dTypes';
import { orderWallsIntoLoop, analyzeWallLoop } from '../core/contourUtils';
import { computeContourProps } from '../core/contourMeasurements';
import { getCurvedWallGeometry } from '../core/curvedWallGeometry';
import type { SnapIndicators } from './wallEditor/useWallDrag';
import { useColorTheme } from './useColorTheme';

interface Snapshot {
    dimensionFontSize?: number;
    globalTextSize?: number;
    globalFontFamily?: string;
    walls: Wall[];
    roundedCorners?: RoundedCorner[];
      columns: Column[];
        windows: Window[];
          doors: Door[];
            dimensions: Dimension[];
              regions: RoomRegion[];
                texts: TextElement[];
                  stairs: Stair[];
                    northArrows: NorthArrow[];
                      axes: Axis[];
                        stairElements: StairElement[];    // ✅ جديد
                          planImage: PlanImage | null;      // ✅ جديد
                            clipFrame: ClipFrame | null;   
                            openings: Opening[];
                         
                            }function generateDimensionsForWalls(walls: Wall[]): Dimension[] { const dims: Dimension[] = []; walls.forEach((wall) => { const rect = wallRectangle(wall); const face = rect.faces[0]; const breakPoints: Point[] = []; walls.forEach((other) => { if (other.id === wall.id) return; const otherRect = wallRectangle(other); otherRect.faces.forEach((otherFace) => { const intersection = segmentIntersection(face.start, face.end, otherFace.start, otherFace.end); if (intersection) { breakPoints.push(intersection); } }); const cpStart = closestPointOnSegment(other.start, face.start, face.end); if (distance(cpStart, other.start) < 0.05) breakPoints.push({ ...other.start }); const cpEnd = closestPointOnSegment(other.end, face.start, face.end); if (distance(cpEnd, other.end) < 0.05) breakPoints.push({ ...other.end }); }); const unique: Point[] = []; breakPoints.forEach((p) => { if (!unique.some((u) => distance(u, p) < 0.01)) unique.push(p); }); const dir = { x: face.end.x - face.start.x, y: face.end.y - face.start.y }; unique.sort((a, b) => { const denominator = dir.x * dir.x + dir.y * dir.y || 1; const ta = ((a.x - face.start.x) * dir.x + (a.y - face.start.y) * dir.y) / denominator; const tb = ((b.x - face.start.x) * dir.x + (b.y - face.start.y) * dir.y) / denominator; return ta - tb; }); const points = [face.start, ...unique, face.end]; for (let i = 0; i < points.length - 1; i++) { const segmentLength = distance(points[i], points[i + 1]); if (segmentLength > 0.4) { const offsetValue = -(wall.thickness * 3); dims.push({ id: uuidv4(), start: { ...points[i] }, end: { ...points[i + 1] }, offset: offsetValue }); } } }); return dims; }
function generateDimensionsForAxes(axes: Axis[]): Dimension[] {
  const dims: Dimension[] = [];
  const vAxes = axes.filter(a => a.type === 'vertical').sort((a, b) => (a.position + a.offset) - (b.position + b.offset));
  const hAxes = axes.filter(a => a.type === 'horizontal').sort((a, b) => (a.position - a.offset) - (b.position - b.offset));
  for (let i = 0; i < vAxes.length - 1; i++) {
    const x1 = vAxes[i].position + vAxes[i].offset;
    const x2 = vAxes[i + 1].position + vAxes[i + 1].offset;
    const yTop = vAxes[i].center - vAxes[i].length / 2 - 0.5;
    dims.push({ id: uuidv4(), start: { x: x1, y: yTop }, end: { x: x2, y: yTop }, offset: 0 });
  }
  for (let i = 0; i < hAxes.length - 1; i++) {
    const y1 = hAxes[i].position - hAxes[i].offset;
    const y2 = hAxes[i + 1].position - hAxes[i + 1].offset;
    const xLeft = hAxes[i].center + hAxes[i].length / 2 + 0.5;
    dims.push({ id: uuidv4(), start: { x: xLeft, y: y1 }, end: { x: xLeft, y: y2 }, offset: 0 });
  }
  return dims;
}
function findNearestWall(walls: Wall[], pt: Point): { wall: Wall; point: Point; distance: number } | null { let nearest: { wall: Wall; point: Point; distance: number } | null = null; for (const wall of walls) { const point = closestPointOnSegment(pt, wall.start, wall.end); const d = distance(pt, point); if (!nearest || d < nearest.distance) nearest = { wall, point, distance: d }; } return nearest; }

// ✅ دالة مركزية لإعادة ترتيب وتسمية المحاور حسب الموضع الفعلي
function reorderAxes(axesList: Axis[]): Axis[] {
  const vAxes = axesList
    .filter(a => a.type === 'vertical')
    .sort((a, b) => (a.position + a.offset) - (b.position + b.offset));
  const hAxes = axesList
    .filter(a => a.type === 'horizontal')
    .sort((a, b) => (a.position - a.offset) - (b.position - b.offset));
  return [
    ...vAxes.map((a, i) => ({ ...a, label: String.fromCharCode(65 + i) })),
    ...hAxes.map((a, i) => ({ ...a, label: String(i + 1) })),
  ];
}

export function useAppState() {
const [walls, setWalls] = useState<Wall[]>([]);
const [mode, setMode] = useState<AppMode>('view');
const [drawingType, setDrawingType] = useState<DrawingType>(null);
    const [balconyMode, setBalconyMode] = useState(false);
const [balconyFloor, setBalconyFloor] = useState<number | null>(null);
// ✅ نوع الباب النشط
const [currentDoorType, setCurrentDoorType] = useState<DoorType>('regular');
// ✅ شكل العمود النشط
const [currentColumnShape, setCurrentColumnShape] = useState<ColumnShape>('rect');
// ✅ وضع الزاوية القائمة (0/90) — مفعّل افتراضياً
const [orthogonalMode, setOrthogonalMode] = useState(true);
// ✅ وضع الأركان المقوسة
const [roundCornerFirstWallId, setRoundCornerFirstWallId] = useState<string | null>(null);
const [roundedCorners, setRoundedCorners] = useState<RoundedCorner[]>([]);
const [selectedRoundedCornerId, setSelectedRoundedCornerId] = useState<string | null>(null);
    const [snapIndicators, setSnapIndicators] = useState<SnapIndicators | null>(null);
    const { theme: colorTheme, updateColor, resetToDefaults: resetColorTheme } = useColorTheme();
// ✅ حالة المعاينة للأركان المقوسة
const [pendingRoundedCorner, setPendingRoundedCorner] = useState<{
  wallAId: string;
    wallBId: string;
      radius: number;
      } | null>(null);
      // ✅ ربط الجدران (Contour)
      const [joinWallsPending, setJoinWallsPending] = useState<string[]>([]);
      const [selectedContourId, setSelectedContourId] = useState<string | null>(null);
const [dimensions, setDimensions] = useState<Dimension[]>([]);
const [dimensionFontSize, setDimensionFontSize] = useState(40);
  const [globalTextSize, setGlobalTextSize] = useState(0.5);
const [globalFontFamily, setGlobalFontFamily] = useState('"Traditional Arabic", "Noto Naskh Arabic", serif');
const [axisBubbleSize, setAxisBubbleSize] = useState(11);
const [axes, setAxes] = useState<Axis[]>([]);
const [layers, setLayers] = useState<LayersState>({ walls: true, landBoundaries: true, helperLines: true, dimensions: true, columns: true, windows: true, doors: true, openings: true, texts: true, regions: true, stairs: true, northArrow: true, axes: true, clipFrame: true,
  planImage: true });
        const [planImage, setPlanImage] = useState<PlanImage | null>(null);
const [clipFrame, setClipFrame] = useState<ClipFrame | null>(null);
// ✅ حالات الأدوار
const [activeFloor, setActiveFloor] = useState(0);
const [maxFloor, setMaxFloor] = useState(0);
const [showPreviousFloor, setShowPreviousFloor] = useState(true);
// ✅ ارتفاعات الأدوار (index = رقم الدور)
const [floorHeights, setFloorHeights] = useState<number[]>([3.0]);
// ✅ إعدادات المنظور ثلاثي الأبعاد (عامة + تجاوزات لكل دور في floorOverrides)
const [view3dSettings, setView3dSettings] = useState<View3DSettings>(getNewView3DSettings);
// ✅ مرجع لالتقاط الدور النشط عند الإضافة
const addFloorRef = useRef<number>(0);
const [showQuantities, setShowQuantities] = useState(false);
const [activeTab, setActiveTab] = useState<'preliminary' | 'structure' | 'finishes' | 'prices' | 'summary'>('finishes');
const elements = useElementManager(); const regionsManager = useRegionManager(
  walls.filter(w => (w.floor ?? 0) === activeFloor)
);
    const textManager = useTextManager(); const stairManager = useStairManager(walls); // ✅ مدير عناصر السلم الجديد
const stairElementManager = useStairElementManager();
const stairElementEdit = useStairElementEdit();
// ✅ ضبط floor تلقائياً للعناصر المضافة بدون floor
useEffect(() => {
  const toFix = regionsManager.regions.filter(r => r.floor === undefined);
    if (toFix.length > 0) {
        regionsManager.setRegions(regionsManager.regions.map(r =>
              r.floor === undefined ? { ...r, floor: addFloorRef.current } : r
                  ));
                    }
                    }, [regionsManager.regions]);

                    useEffect(() => {
                      const toFix = textManager.texts.filter(t => t.floor === undefined);
                        if (toFix.length > 0) {
                            textManager.setAllTexts(textManager.texts.map(t =>
                                  t.floor === undefined ? { ...t, floor: addFloorRef.current } : t
                                      ));
                                        }
                                        }, [textManager.texts]);

                                        useEffect(() => {
                                          const toFix = stairManager.stairs.filter(s => s.floor === undefined);
                                            if (toFix.length > 0) {
                                                stairManager.setAllStairs(stairManager.stairs.map(s =>
                                                      s.floor === undefined ? { ...s, floor: addFloorRef.current } : s
                                                          ));
                                                            }
                                                            }, [stairManager.stairs]);

                                                            useEffect(() => {
                                                              const toFix = stairElementManager.stairElements.filter(el => el.floor === undefined);
                                                                if (toFix.length > 0) {
                                                                    stairElementManager.setAllElements(stairElementManager.stairElements.map(el =>
                                                                          el.floor === undefined ? { ...el, floor: addFloorRef.current } : el
                                                                              ));
                                                                                }
                                                                                }, [stairElementManager.stairElements]);
                                                                                // Repair legacy floor copies sharing a contour identifier across floors.
useEffect(() => {
  const owners = new Map<string, number>();
  const replacements = new Map<string, Map<number,string>>();
  let changed = false;
  const next = walls.map(w => {
    if (!w.contourId) return w;
    const floor = w.floor ?? 0;
    if (!owners.has(w.contourId)) owners.set(w.contourId,floor);
    if (owners.get(w.contourId) === floor) return w;
    let map = replacements.get(w.contourId);
    if (!map) { map = new Map(); replacements.set(w.contourId,map); }
    if (!map.has(floor)) map.set(floor,uuidv4());
    changed = true;
    return {...w,contourId:map.get(floor)};
  });
  if (changed) setWalls(next);
}, [walls]);
// ✅ مزامنة تلقائية لـ maxFloor مع أعلى دور موجود فعلياً (فقط زيادة — لا نقصان)
                                                                                useEffect(() => {
                                                                                  let computed = 0;
                                                                                    const check = (f?: number) => { const v = f ?? 0; if (v > computed) computed = v; };
                                                                                      walls.forEach(w => check(w.floor));
                                                                                        elements.columns.forEach(c => check(c.floor));
                                                                                          elements.windows.forEach(w => check(w.floor));
                                                                                            elements.doors.forEach(d => check(d.floor));
                                                                                              textManager.texts.forEach(t => check(t.floor));
                                                                                                stairManager.stairs.forEach(s => check(s.floor));
                                                                                                  stairElementManager.stairElements.forEach(el => check(el.floor));
                                                                                                    axes.forEach(a => check(a.floor));
                                                                                                      if (computed > maxFloor) {
                                                                                                          setMaxFloor(computed);
                                                                                                            }
                                                                                                            }, [
                                                                                                              walls,
                                                                                                                elements.columns,
                                                                                                                  elements.windows,
                                                                                                                    elements.doors,
                                                                                                                      textManager.texts,
                                                                                                                        stairManager.stairs,
                                                                                                                          stairElementManager.stairElements,
                                                                                                                            axes,
                                                                                                                              maxFloor,
                                                                                                                              ]);
    // ✅ إذا كانت الصورة مقفلة ومحددة، ألغِ التحديد تلقائياً

// ✅ حالة نافذة إعدادات السلم
const [showStairDialog, setShowStairDialog] = useState(false);
const [stairDialogConfig, setStairDialogConfig] = useState<{
  mode: 'insert-step' | 'insert-landing' | null;
  config: any;
}>({ mode: null, config: null }); const results = useCalculations(walls, elements.columns, elements.windows, elements.doors, 3);
const projectManager = useProjectManager(); useEffect(() => { projectManager.init(); }, []);
const INITIAL_VIEW = { zoom: 0.75, offsetX: 0, offsetY: 0 }; const [view, setView] = useState(INITIAL_VIEW);
const [isDirty, setIsDirty] = useState(false); const [currentProjectName, setCurrentProjectName] = useState<string>(''); const savedSnapshotRef = useRef<string>('');
    
// تعيين اسم مؤقت للمشروع عند أول تعديل فعلي.
// لا يُضاف إلى المشاريع المحفوظة حتى يختار المستخدم الحفظ.
useEffect(() => {
  if (
    isDirty &&
    !currentProjectName &&
    !projectManager.currentProjectId
  ) {
    setCurrentProjectName(
      projectManager.getNextProjectName()
    );
  }
}, [
  isDirty,
  currentProjectName,
  projectManager.currentProjectId,
  projectManager.getNextProjectName
]);
    
const [history, setHistory] = useState<Snapshot[]>([]); const [future, setFuture] = useState<Snapshot[]>([]);
const currentSnapshotRef = useRef<Snapshot>({ dimensionFontSize, globalTextSize, globalFontFamily, walls, roundedCorners, columns: elements.columns, windows: elements.windows, doors: elements.doors, openings: elements.openings, dimensions, regions: regionsManager.regions, texts: textManager.texts, stairs: stairManager.stairs, northArrows: elements.northArrows, axes, stairElements: stairElementManager.stairElements, planImage: null, clipFrame: null });
const isRestoringRef = useRef(false);
    
const wallDragStartSnapshotRef = useRef<Snapshot | null>(null);
const wallDragFinishFrameRef = useRef<number | null>(null);
    
const isEmptyState = useCallback((snap: Snapshot) => { return snap.walls.length === 0 && snap.columns.length === 0 && snap.windows.length === 0 && snap.doors.length === 0 && snap.texts.length === 0 && snap.regions.length === 0 && snap.stairs.length === 0 && snap.northArrows.length === 0 && snap.dimensions.length === 0 &&
(snap.roundedCorners?.length ?? 0) === 0; }, []);
useEffect(() => {
    if (isRestoringRef.current) return;
      const snap: Snapshot = {
          dimensionFontSize, globalTextSize, globalFontFamily,
          walls, roundedCorners,
              columns: elements.columns,
                  windows: elements.windows,
                      doors: elements.doors,
                      openings: elements.openings,
                          dimensions,
                              regions: regionsManager.regions,
                                  texts: textManager.texts,
                                      stairs: stairManager.stairs,
                                          northArrows: elements.northArrows,
                                              axes,
                                                  stairElements: stairElementManager.stairElements,
                                                      planImage,
                                                          clipFrame,
                                                            };
                                                              
const prev = currentSnapshotRef.current;

if (JSON.stringify(snap) !== JSON.stringify(prev)) {
  if (wallDragStartSnapshotRef.current === null) {
    setHistory(h => [...h, prev]);
    setFuture([]);
  }

  currentSnapshotRef.current = snap;
}

                                                                                const currentSnap = JSON.stringify(snap);
                                                                                  if (isEmptyState(snap) || currentSnap === savedSnapshotRef.current) {
                                                                                      setIsDirty(false);
                                                                                        } else {
                                                                                            setIsDirty(true);
                                                                                              }
                                                                                              }, [walls, roundedCorners, dimensions, elements.columns, elements.windows, elements.doors, elements.openings, regionsManager.regions, textManager.texts, stairManager.stairs, elements.northArrows, axes, stairElementManager.stairElements, planImage, clipFrame, isEmptyState, dimensionFontSize, globalTextSize, globalFontFamily]);

          const applySnapshot = useCallback((snap: Snapshot) => {
              isRestoringRef.current = true;
                setDimensionFontSize(snap.dimensionFontSize ?? 40); setGlobalTextSize(snap.globalTextSize ?? snap.texts[0]?.fontSize ?? 0.5); setGlobalFontFamily(snap.globalFontFamily ?? snap.texts[0]?.fontFamily ?? '"Traditional Arabic", "Noto Naskh Arabic", serif');
                setWalls(snap.walls); setRoundedCorners(snap.roundedCorners ?? []);
                  setDimensions(snap.dimensions);
                    
                      // ✅ التعديل هنا: تمرير الفتحات لدالة الاستعادة
                        elements.setAllElements(
                            snap.columns, 
                                snap.windows, 
                                    snap.doors, 
                                        snap.northArrows, 
                                            snap.openings || []
                                              );
                                                
                                                  regionsManager.setRegions(snap.regions);
                                                    textManager.setAllTexts(snap.texts);
                                                      stairManager.setAllStairs(snap.stairs);
                                                        setAxes(snap.axes || []);

                                                          // ✅ استعادة العناصر الجديدة
                                                            if (snap.stairElements) {
                                                                stairElementManager.setAllElements(snap.stairElements);
                                                                  }
                                                                    
                                                                      setPlanImage(snap.planImage ?? null);
                                                                        setClipFrame(snap.clipFrame ?? null);

                                                                          currentSnapshotRef.current = snap;
                                                                            requestAnimationFrame(() => { 
                                                                                isRestoringRef.current = false; 
                                                                                  });
                                                                                  }, [elements, regionsManager, textManager, stairManager, stairElementManager]);
                                                                                            


  const handleUndo = useCallback(() => { setHistory(prevHistory => { if (prevHistory.length === 0) return prevHistory; const previous = prevHistory[prevHistory.length - 1]; const current = currentSnapshotRef.current; setFuture(prevFuture => [current, ...prevFuture]); applySnapshot(previous); return prevHistory.slice(0, -1); }); }, [applySnapshot]);
const handleRedo = useCallback(() => { setFuture(prevFuture => { if (prevFuture.length === 0) return prevFuture; const next = prevFuture[0]; const current = currentSnapshotRef.current; setHistory(prevHistory => [...prevHistory, current]); applySnapshot(next); return prevFuture.slice(1); }); }, [applySnapshot]);
    
const beginWallDragHistory = useCallback(() => {
  if (wallDragFinishFrameRef.current !== null) {
    cancelAnimationFrame(wallDragFinishFrameRef.current);
    wallDragFinishFrameRef.current = null;
  }

  if (wallDragStartSnapshotRef.current === null) {
    wallDragStartSnapshotRef.current = currentSnapshotRef.current;
  }
}, []);

const endWallDragHistory = useCallback(() => {
  if (wallDragStartSnapshotRef.current === null) return;
  if (wallDragFinishFrameRef.current !== null) return;

  wallDragFinishFrameRef.current = requestAnimationFrame(() => {
    wallDragFinishFrameRef.current = null;

    const before = wallDragStartSnapshotRef.current;
    if (!before) return;

    const after = currentSnapshotRef.current;
    wallDragStartSnapshotRef.current = null;

    if (JSON.stringify(before) === JSON.stringify(after)) return;

    setHistory(h => [...h, before]);
    setFuture([]);
  });
}, []);
    
const commit = useCallback(() => { setHistory(h => [...h, currentSnapshotRef.current]); setFuture([]); }, []);
const handleWallsChange = useCallback((input: Wall[] | ((prev: Wall[]) => Wall[])) => {
    
      setWalls(prev => {
          // ✅ احسب جدران الدور الحالي الجديدة (ندعم الدالة والمصفوفة)
              let currentFloorNew: Wall[];
                  if (typeof input === 'function') {
                        // useWallEditor يُرسل دالة → طبّقها على جدران الدور الحالي فقط
                              const currentFloorPrev = prev.filter(w => (w.floor ?? 0) === activeFloor);
                                    currentFloorNew = input(currentFloorPrev);
                                        } else {
                                              // useDrawing يُرسل مصفوفة مباشرة
                                                    currentFloorNew = input;
                                                        }

                                                            // ✅ احتفظ بجدران الأدوار الأخرى (بما فيها الحدود والخطوط)
                                                                const otherFloorsWalls = prev.filter(w => (w.floor ?? 0) !== activeFloor);

                                                                    // ✅ أضف floor للجدران الجديدة
                                                                        const withFloor = currentFloorNew.map(w => ({ ...w, floor: activeFloor }));

                                                                            return [...otherFloorsWalls, ...withFloor];
                                                                              });
                                                                              }, [activeFloor]);



                        
const handleDimensionsChange = useCallback((newDims: Dimension[]) => {
    commit();
      setDimensions(prev => {
          const otherFloors = prev.filter(d => (d.floor ?? 0) !== activeFloor);
              const updatedCurrent = newDims.map(d => ({ ...d, floor: activeFloor }));
                  return [...otherFloors, ...updatedCurrent];
                    });
                    }, [commit, activeFloor]);
                    
                    const handleAddDimension = useCallback((dim: Dimension) => {
                      commit();
                        setDimensions(prev => [...prev, { ...dim, floor: activeFloor }]);
                        }, [commit, activeFloor]);
    
// ✅ وضع أبعاد الجدار المنحني — ينشئ بُعدين (طول القوس + نصف القطر) لجدار منحنٍ
const handleCurvedDimWallClick = useCallback((wall: Wall) => {
  if (!wall.curveRadius || wall.curveRadius <= 0) {
    studioNotify('هذا الجدار ليس منحنياً — اختر جداراً منحنياً');
    return;
  }
  const geo = getCurvedWallGeometry(wall);
  if (!geo) {
    studioNotify('تعذر حساب هندسة الجدار المنحني');
    return;
  }

  const span = geo.anticlockwise ? geo.startAngle - geo.endAngle : geo.endAngle - geo.startAngle;
  const absSpan = Math.abs(span);
  const midAngle = geo.anticlockwise
    ? geo.startAngle - absSpan / 2
    : geo.startAngle + absSpan / 2;

  const arcDim: Dimension = {
    id: uuidv4(),
    start: { ...wall.start },
    end: { ...wall.end },
    offset: 0.5,
    kind: 'arc',
    wallId: wall.id,
    curveCenter: { ...geo.center },
    curveRadius: geo.outerRadius,
    curveOuterRadius: geo.outerRadius,
    curveStartAngle: geo.startAngle,
    curveEndAngle: geo.endAngle,
    curveAnticlockwise: geo.anticlockwise,
    floor: activeFloor,
  };

  const radiusDim: Dimension = {
    id: uuidv4(),
    start: { ...geo.center },
    end: {
      x: geo.center.x + Math.cos(midAngle) * geo.radius,
      y: geo.center.y + Math.sin(midAngle) * geo.radius,
    },
    offset: 0,
    kind: 'radius',
    wallId: wall.id,
    curveCenter: { ...geo.center },
    curveRadius: geo.radius,
    curveOuterRadius: geo.outerRadius,
    curveStartAngle: geo.startAngle,
    curveEndAngle: geo.endAngle,
    curveAnticlockwise: geo.anticlockwise,
    floor: activeFloor,
  };

  commit();
  setDimensions(prev => [...prev, arcDim, radiusDim]);
  // ✅ نبقى في الوضع — يمكن النقر على جدران منحنية أخرى
}, [commit, activeFloor]);
    const handleAddAllDimensions = useCallback(() => {
    // ✅ فقط جدران ومحاور الدور النشط
      const activeWalls = walls.filter(w => (w.floor ?? 0) === activeFloor);
        const activeAxes = axes.filter(a => (a.floor ?? 0) === activeFloor);

          const wallDims = generateDimensionsForWalls(activeWalls);
            const axisDims = generateDimensionsForAxes(activeAxes);

              commit();
                setDimensions(prev => [
                    ...prev,
                        ...wallDims.map(d => ({ ...d, floor: activeFloor })),
                            ...axisDims.map(d => ({ ...d, floor: activeFloor })),
                              ]);
                              }, [walls, axes, commit, activeFloor]);

  // ✅ تغيير حجم جميع النصوص
const handleApplyGlobalTextSize = useCallback((size: number) => {
  setGlobalTextSize(size);
  commit();
  const updated = textManager.texts.map(t => ({ ...t, fontSize: size }));
  textManager.setAllTexts(updated);
}, [commit, textManager]);

// ✅ تغيير نوع خط جميع النصوص
const handleApplyGlobalFontFamily = useCallback((fontFamily: string) => {
  setGlobalFontFamily(fontFamily);
  commit();
  const updated = textManager.texts.map(t => ({ ...t, fontFamily }));
  textManager.setAllTexts(updated);
}, [commit, textManager]);

// ✅ حذف جميع الأبعاد
const handleDeleteAllDimensions = useCallback(async () => {
    const currentFloorDims = dimensions.filter(d => (d.floor ?? 0) === activeFloor);
      if (currentFloorDims.length === 0) {
          studioNotify('لا توجد أبعاد لحذفها في هذا الدور');
              return;
                }
                  const confirmed = await studioConfirm(`هل تريد حذف جميع أبعاد هذا الدور (${currentFloorDims.length} بعد)؟`);
                    if (!confirmed) return;
                      commit();
                        setDimensions(prev => prev.filter(d => (d.floor ?? 0) !== activeFloor));
                        }, [dimensions, commit, activeFloor]);
                        const handleSetColumnShape = useCallback((shape: ColumnShape) => {
                            setCurrentColumnShape(shape);
                              setMode('column');
                              }, []);
                        
const handlePlaceColumn = useCallback((pt: Point) => {
    commit();
      let snapped = { ...pt };
        const vAxis = axes.find(a => a.type === 'vertical' && Math.abs(pt.x - (a.position + a.offset)) < 0.4);
          if (vAxis) snapped.x = vAxis.position + vAxis.offset;
            const hAxis = axes.find(a => a.type === 'horizontal' && Math.abs(pt.y - (a.position - a.offset)) < 0.4);
              if (hAxis) snapped.y = hAxis.position - hAxis.offset;

                // ✅ العمود الدائري: width = length = القطر
                  const isCircle = currentColumnShape === 'circle';
                    const dim = isCircle ? 0.4 : DEFAULT_COLUMN.width;
                      const dimL = isCircle ? 0.4 : DEFAULT_COLUMN.length;

                        elements.addColumn({
                            position: snapped,
                                width: dim,
                                    length: dimL,
                                        floor: activeFloor,
                                            columnShape: currentColumnShape,
                                              });
                                              }, [elements, commit, axes, activeFloor, currentColumnShape]);


                const handlePlaceWindow = useCallback((pt: Point) => {
                  // ✅ فقط جدران الدور النشط
                    const activeWalls = walls.filter(w => (w.floor ?? 0) === activeFloor);
                      const nearest = findNearestWall(activeWalls, pt);
                        if (!nearest) return;
                          const bestWall = nearest.wall;
                            const len = distance(bestWall.start, bestWall.end);
                              if (len <= 0) return;
                                const pos = distance(bestWall.start, nearest.point);
                                  const center = {
                                      x: bestWall.start.x + ((pos + DEFAULT_WINDOW.width / 2) / len) * (bestWall.end.x - bestWall.start.x),
                                          y: bestWall.start.y + ((pos + DEFAULT_WINDOW.width / 2) / len) * (bestWall.end.y - bestWall.start.y)
                                            };
                                              commit();
                                                elements.addWindow({
                                                    wallId: bestWall.id,
                                                        position: pos,
                                                            width: DEFAULT_WINDOW.width,
                                                                height: DEFAULT_WINDOW.height,
                                                                    center,
                                                                        floor: activeFloor,
                                                    elevation: DEFAULT_WINDOW.elevation,
                                                                          });
                                                                          }, [walls, elements, commit, activeFloor]);
                                                                          const handlePlaceOpening = useCallback((pt: Point) => {
                                                                              const activeWalls = walls.filter(w => (w.floor ?? 0) === activeFloor);
                                                                                const nearest = findNearestWall(activeWalls, pt);
                                                                                  if (!nearest) return;
                                                                                    const bestWall = nearest.wall;
                                                                                      const len = distance(bestWall.start, bestWall.end);
                                                                                        if (len <= 0) return;
                                                                                          const pos = distance(bestWall.start, nearest.point);
                                                                                            const center = {
                                                                                                  x: bestWall.start.x + ((pos + (1.0 / 2)) / len) * (bestWall.end.x - bestWall.start.x),
                                                                                                      y: bestWall.start.y + ((pos + (1.0 / 2)) / len) * (bestWall.end.y - bestWall.start.y)
                                                                                                      };
                                                                                            
                                                                                                        commit();
                                                                                                          elements.addOpening({
                                                                                                              id: uuidv4(),
                                                                                                                  wallId: bestWall.id,
                                                                                                                      position: pos,
                                                                                                                          width: 1.0,    // العرض الافتراضي
                                                                                                                              height: 1.0,   // الارتفاع الافتراضي
                                                                                                                                  thickness: bestWall.thickness,
                                                                                                                                      center,
                                                                                                                                          floor: activeFloor,
                                                                                                                                              elevation: 0,  // المنسوب الافتراضي
                                                                                                                                                });
                                                                                                                                                }, [walls, elements, commit, activeFloor]);
                                                     const handleUpdateOpening = useCallback((id: string, patch: Partial<Opening>) => {
                                                         commit();
                                                           elements.updateOpening(id, patch);
                                                           }, [elements, commit]);

                                                           const handleDeleteOpening = useCallback((id: string) => {
                                                             commit();
                                                               elements.removeOpening(id);
                                                               }, [elements, commit]);
                                                                                                                                               
                                                                          
                                                                          const handleSetDoorType = useCallback((type: DoorType) => {
                                                                              setCurrentDoorType(type);
                                                                                setMode('door');
                                                                                }, []);
                                                                          

                                                                          const handlePlaceDoor = useCallback((pt: Point) => {
                                                                            // ✅ فقط جدران الدور النشط
                                                                              const activeWalls = walls.filter(w => (w.floor ?? 0) === activeFloor);
                                                                                const nearest = findNearestWall(activeWalls, pt);
                                                                                  if (!nearest) return;
                                                                                    const bestWall = nearest.wall;
                                                                                      const len = distance(bestWall.start, bestWall.end);
                                                                                        if (len <= 0) return;
                                                                                          const pos = distance(bestWall.start, nearest.point);
                                                                                            const center = {
                                                                                                x: bestWall.start.x + ((pos + DEFAULT_DOOR.width / 2) / len) * (bestWall.end.x - bestWall.start.x),
                                                                                                    y: bestWall.start.y + ((pos + DEFAULT_DOOR.width / 2) / len) * (bestWall.end.y - bestWall.start.y)
                                                                                                      };
                                                                                                        const wallAngle = Math.atan2(bestWall.end.y - bestWall.start.y, bestWall.end.x - bestWall.start.x);
                                                                                                          commit();
                                                                                                            elements.addDoor({
                                                                                                                wallId: bestWall.id,
                                                                                                                    position: pos,
                                                                                                                        width: DEFAULT_DOOR.width,
                                                                                                                            height: DEFAULT_DOOR.height,
                                                                                                                                center,
                                                                                                                                    rotation: wallAngle,
                                                                                                                                        floor: activeFloor,
                                                                                                                                        doorType: currentDoorType,
                                                                                                                                          });
                                                                                                                                          }, [walls, elements, commit, activeFloor, currentDoorType]);

                                                                                                                                          const handlePlaceRegion = useCallback((pt: Point, type: RegionType) => {
                                                                                                                                            commit();
                                                                                                                                              addFloorRef.current = activeFloor;   // ✅ التقاط الدور
                                                                                                                                                regionsManager.addRegion(pt, type);
                                                                                                                                                  
                                                                                                                                        
                                                                                                                                                  }, [regionsManager, commit, activeFloor]);

                                                                                                                                                  const handleDeleteRegion = useCallback((id: string) => { commit(); regionsManager.removeRegion(id); }, [regionsManager, commit]);


const handleAddText = useCallback((position: Point, text: string) => {
    commit();
      addFloorRef.current = activeFloor;
        textManager.addText(position, text, { fontSize: globalTextSize, fontFamily: globalFontFamily });
          setMode('view');
          }, [textManager, commit, activeFloor, globalTextSize, globalFontFamily]);
          const handleUpdateText = useCallback((id: string, patch: Partial<TextElement>) => { commit(); textManager.updateText(id, patch); }, [textManager, commit]);
const handleDeleteText = useCallback((id: string) => { commit(); textManager.removeText(id); }, [textManager, commit]);
const handleCopyText = useCallback((text: TextElement) => {
  commit();
  textManager.addText(
    { x: text.position.x + 1, y: text.position.y + 1 },
    text.text,
    {
      fontSize: text.fontSize,
      color: text.color,
      rotation: text.rotation,
      fontFamily: text.fontFamily,
    }
  );
}, [textManager, commit]);
const handleUpdateColumn = useCallback((id: string, patch: Partial<Column>) => { commit(); elements.updateColumn(id, patch); }, [elements, commit]);
const handleUpdateWindow = useCallback((id: string, patch: Partial<Window>) => { commit(); elements.updateWindow(id, patch); }, [elements, commit]);
const handleUpdateDoor = useCallback((id: string, patch: Partial<Door>) => { commit(); elements.updateDoor(id, patch); }, [elements, commit]);
    
type HostedElementType = 'window' | 'door' | 'opening';

const handleOffsetHostedElement = useCallback((
  type: HostedElementType,
  id: string,
  dx: number,
  dy: number,
  operation: 'copy' | 'move'
): boolean => {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return false;
  }

  const source =
    type === 'window'
      ? elements.windows.find(e => e.id === id)
      : type === 'door'
        ? elements.doors.find(e => e.id === id)
        : elements.openings.find(e => e.id === id);

  if (!source || (source.floor ?? 0) !== activeFloor) {
    return false;
  }

  const wall = walls.find(w => w.id === source.wallId);
  if (!wall) return false;

  const vx = wall.end.x - wall.start.x;
  const vy = wall.end.y - wall.start.y;
  const length = Math.hypot(vx, vy);

  if (length < 1e-9) return false;

  const originalCenter = source.center ?? {
    x: wall.start.x +
      (source.position + source.width / 2) * vx / length,
    y: wall.start.y +
      (source.position + source.width / 2) * vy / length,
  };

  const newCenter: Point = {
    x: originalCenter.x + dx,
    y: originalCenter.y + dy,
  };

  // تحديث الموضع الطولي دون قصّه عند بداية أو نهاية الجدار.
  const newPosition =
    source.position + (dx * vx + dy * vy) / length;

  
  const curvedGeo = getCurvedWallGeometry(wall);

  const curvedSource = source as Window | Opening;

  const curvedPatch =
    curvedGeo && type !== 'door'
      ? {
          arcAnchorAngle:
            curvedSource.arcAnchorAngle ??
            Math.atan2(
              originalCenter.y - curvedGeo.center.y,
              originalCenter.x - curvedGeo.center.x
            ),

          arcOffset: {
            x: (curvedSource.arcOffset?.x ?? 0) + dx,
            y: (curvedSource.arcOffset?.y ?? 0) + dy,
          },
        }
      : {};

  const patch = {
    center: newCenter,
    position: newPosition,
    ...curvedPatch,
  };


  if (operation === 'move') {
    if (type === 'window') {
      elements.updateWindow(id, patch);
    } else if (type === 'door') {
      elements.updateDoor(id, patch);
    } else {
      elements.updateOpening(id, patch);
    }
    return true;
  }

  const newId = uuidv4();

  elements.setAllElements(
    elements.columns,
    type === 'window'
      ? [...elements.windows, { ...source as Window, ...patch, id: newId }]
      : elements.windows,
    type === 'door'
      ? [...elements.doors, { ...source as Door, ...patch, id: newId }]
      : elements.doors,
    elements.northArrows,
    type === 'opening'
      ? [...elements.openings, { ...source as Opening, ...patch, id: newId }]
      : elements.openings
  );

  return true;
}, [elements, walls, activeFloor]);
    
const handleDeleteColumn = useCallback((id: string) => { commit(); elements.removeColumn(id); }, [elements, commit]);
const handleDeleteWindow = useCallback((id: string) => { commit(); elements.removeWindow(id); }, [elements, commit]);
const handleDeleteDoor = useCallback((id: string) => { commit(); elements.removeDoor(id); }, [elements, commit]);
const handleAddStairAtPoint = useCallback((pt: Point) => {
    commit();
      addFloorRef.current = activeFloor;
        stairManager.addStairAtPoint(pt);
          setMode('view');
          }, [stairManager, commit, activeFloor]);
          const handleUpdateStair = useCallback((id: string, patch: Partial<Stair>) => { commit(); stairManager.updateStair(id, patch); }, [stairManager, commit]);
const handleDeleteStair = useCallback((id: string) => { commit(); stairManager.removeStair(id); }, [stairManager, commit]);
const handleAddNorthArrow = useCallback(() => { commit(); elements.addNorthArrow({ x: 0, y: 0 }); }, [elements, commit]);
const handleUpdateNorthArrow = useCallback((id: string, patch: Partial<NorthArrow>) => { commit(); elements.updateNorthArrow(id, patch); }, [elements, commit]);
const handleSetClipFrame = useCallback((frame: ClipFrame | null) => { setClipFrame(frame); }, []);
// ✅ تبديل وضع الزاوية القائمة
const handleToggleOrthogonal = useCallback(() => {
  setOrthogonalMode(prev => !prev);
  }, []);
const handleCancelTool = useCallback(() => { setMode('view'); setDrawingType(null); }, []);
const toolsActive = mode === 'drawing' || mode === 'dimension' || mode === 'curved-dimension' || mode === 'column' || mode === 'window' || mode === 'door' || mode === 'kitchen' || mode === 'bathroom' || mode === 'text' || mode === 'stair';
const toggleLayer = useCallback((layer: keyof LayersState) => { setLayers(prev => ({ ...prev, [layer]: !prev[layer] })); }, []);
const allUnlocked = Object.values(layers).every(v => v);
const toggleAllLayers = useCallback(() => { setLayers(prev => { const newValue = !Object.values(prev).every(v => v);
return { walls: newValue, landBoundaries: newValue, helperLines: newValue, dimensions: newValue, columns: newValue, windows: newValue, doors: newValue, openings: newValue, texts: newValue, regions: newValue, stairs: newValue, northArrow: newValue, axes: newValue, clipFrame: newValue,
planImage: newValue };
   }); }, []);
const setAllLayersLocked = useCallback((locked: boolean) => { 
setLayers({ walls: !locked, landBoundaries: !locked, helperLines: !locked, dimensions: !locked, columns: !locked, windows: !locked, doors: !locked, openings: !locked, texts: !locked, regions: !locked, stairs: !locked, northArrow: !locked, axes: !locked, clipFrame: !locked,
planImage: !locked });
 }, []);
const handleSaveProject = useCallback((name: string) => { const data: any = { dimensionFontSize, globalTextSize, globalFontFamily, walls, columns: elements.columns, windows: elements.windows, doors: elements.doors, openings: elements.openings, texts: textManager.texts, regions: regionsManager.regions, stairs: stairManager.stairs, stairElements: stairElementManager.stairElements, northArrows: elements.northArrows, dimensions, axes, floorHeights, view3dSettings, roundedCorners, clipFrame };

const projectId = projectManager.saveProject(
  name,
  data as any
);

if (projectId) {
  setCurrentProjectName(name);
  savedSnapshotRef.current = JSON.stringify(
    currentSnapshotRef.current
  );
  setIsDirty(false);
}
                                                        }, [walls, elements, textManager, regionsManager, stairManager, stairElementManager, dimensions, projectManager, axes, floorHeights, view3dSettings, roundedCorners, clipFrame, dimensionFontSize, globalTextSize, globalFontFamily]);
const handleLoadProject = useCallback((id: string) => {
    const data = projectManager.loadProject(id);
      if (data) {
          const loadedWalls: Wall[] = data.walls || [];
              setWalls(loadedWalls); setRoundedCorners(
    (data as any).roundedCorners ?? []
);
                  setDimensions(data.dimensions || []);
                      elements.setAllElements(data.columns || [], data.windows || [], data.doors || [], data.northArrows || [],
(data as any).openings || []                   );
                          regionsManager.setRegions(data.regions || []);
                              textManager.setAllTexts(data.texts || []);
                              setDimensionFontSize(data.dimensionFontSize ?? 40);
                              setGlobalTextSize(data.globalTextSize ?? data.texts?.[0]?.fontSize ?? 0.5);
                              setGlobalFontFamily(data.globalFontFamily ?? data.texts?.[0]?.fontFamily ?? '"Traditional Arabic", "Noto Naskh Arabic", serif');
                                  stairManager.setAllStairs(data.stairs || []);
                                      // ✅ استعادة عناصر السلم المتعدد (السحبات والبسطات)
                                              stairElementManager.setAllElements((data as any).stairElements || []);
                                                  setAxes((data as any).axes || []);
          setClipFrame((data as any).clipFrame ?? null);
                                      
                                          // ✅ حساب أعلى دور من البيانات المحمّلة
                                              const allFloors = [
                                                    ...loadedWalls.map((w: Wall) => w.floor ?? 0),
                                                          ...(data.columns || []).map((c: Column) => c.floor ?? 0),
                                                                ...(data.windows || []).map((w: Window) => w.floor ?? 0),
                                                                      ...(data.doors || []).map((d: Door) => d.floor ?? 0),
                                                                          ];
                                                                              const maxFl = allFloors.length > 0 ? Math.max(...allFloors) : 0;
                                                                              setMaxFloor(maxFl);
                                                                              setActiveFloor(0);
                                                                              setShowPreviousFloor(true);

                                                                              // ✅ استعادة ارتفاعات الأدوار
                                                                              const loadedHeights: number[] = (data as any).floorHeights || [];
                                                                              const finalHeights = [...loadedHeights];
                                                                              while (finalHeights.length <= maxFl) finalHeights.push(3.0);
                                                                              setFloorHeights(finalHeights);
                                                            // ✅ استعادة إعدادات 3D (عامة + تجاوزات الأدوار)
                                                            const loaded3D = (data as any).view3dSettings;
                                                            if (loaded3D && typeof loaded3D === 'object') {
                                                              setView3dSettings({ ...LEGACY_VIEW3D_SETTINGS, ...loaded3D });
                                                              } else {
                                                                setView3dSettings({ ...LEGACY_VIEW3D_SETTINGS });
                                                                }                              
                                                                                              // ⏳ انتظر حتى يستقر React على الحالة الجديدة
isRestoringRef.current = true;

requestAnimationFrame(() => {
  const loadedSnapshot: Snapshot = {
    dimensionFontSize: data.dimensionFontSize ?? 40,
    globalTextSize: data.globalTextSize ?? data.texts?.[0]?.fontSize ?? 0.5,
    globalFontFamily: data.globalFontFamily ?? data.texts?.[0]?.fontFamily ?? '"Traditional Arabic", "Noto Naskh Arabic", serif',
    walls: loadedWalls,
    roundedCorners: (data as any).roundedCorners ?? [],
    columns: data.columns || [],
    windows: data.windows || [],
    doors: data.doors || [],
    openings: (data as any).openings || [],
    dimensions: data.dimensions || [],
    regions: data.regions || [],
    texts: data.texts || [],
    stairs: data.stairs || [],
    northArrows: data.northArrows || [],
    axes: (data as any).axes || [],
    stairElements: (data as any).stairElements || [],
    planImage: null,
    clipFrame: (data as any).clipFrame ?? null,
  };
  currentSnapshotRef.current = loadedSnapshot;
  savedSnapshotRef.current = JSON.stringify(loadedSnapshot);
  setHistory([]);
  setFuture([]);
  setIsDirty(false);
  isRestoringRef.current = false;

  const project = projectManager.projects.find(p => p.id === id);
  if (project) setCurrentProjectName(project.name);
});
                                                                                                            }
                                                                                                            }, [elements, regionsManager, textManager, stairManager, projectManager]);
    const handleImportProject = useCallback((data: any) => {
  const loadedWalls: Wall[] = data.walls || [];
  setWalls(loadedWalls);
  setRoundedCorners(data.roundedCorners ?? []);
  setDimensions(data.dimensions || []);
  elements.setAllElements(
    data.columns || [], 
    data.windows || [], 
    data.doors || [], 
    data.northArrows || [],
    data.openings || []                   
  );
  regionsManager.setRegions(data.regions || []);
  textManager.setAllTexts(data.texts || []);
  setDimensionFontSize(data.dimensionFontSize ?? 40);
  setGlobalTextSize(data.globalTextSize ?? data.texts?.[0]?.fontSize ?? 0.5);
  setGlobalFontFamily(data.globalFontFamily ?? data.texts?.[0]?.fontFamily ?? '"Traditional Arabic", "Noto Naskh Arabic", serif');
  stairManager.setAllStairs(data.stairs || []);
  stairElementManager.setAllElements(data.stairElements || []);
  setAxes(data.axes || []);
  setClipFrame(data.clipFrame ?? null);
  
  // ✅ حساب أعلى دور من البيانات المستوردة
  const allFloors = [
    ...loadedWalls.map((w: Wall) => w.floor ?? 0),
    ...(data.columns || []).map((c: Column) => c.floor ?? 0),
    ...(data.windows || []).map((w: Window) => w.floor ?? 0),
    ...(data.doors || []).map((d: Door) => d.floor ?? 0),
  ];
  const maxFl = allFloors.length > 0 ? Math.max(...allFloors) : 0;
  setMaxFloor(maxFl);
  setActiveFloor(0);
  setShowPreviousFloor(true);

  // ✅ استعادة ارتفاعات الأدوار
  const loadedHeights: number[] = data.floorHeights || [];
  const finalHeights = [...loadedHeights];
  while (finalHeights.length <= maxFl) finalHeights.push(3.0);
  setFloorHeights(finalHeights);
  
  // ✅ استعادة إعدادات 3D
  const loaded3D = data.view3dSettings;
  if (loaded3D && typeof loaded3D === 'object') {
    setView3dSettings({ ...LEGACY_VIEW3D_SETTINGS, ...loaded3D });
  } else {
    setView3dSettings({ ...LEGACY_VIEW3D_SETTINGS });
  }
  
  // ✅ تحديث اسم المشروع وحالة التعديل
  setCurrentProjectName(data.name || 'مشروع مستورد');
  setIsDirty(false);
  
  // ✅ حفظ لقطة الحالة الجديدة
  isRestoringRef.current = true;
  requestAnimationFrame(() => {
    const loadedSnapshot: Snapshot = {
      dimensionFontSize: data.dimensionFontSize ?? 40,
      globalTextSize: data.globalTextSize ?? data.texts?.[0]?.fontSize ?? 0.5,
      globalFontFamily: data.globalFontFamily ?? data.texts?.[0]?.fontFamily ?? '"Traditional Arabic", "Noto Naskh Arabic", serif',
      walls: loadedWalls,
      roundedCorners: data.roundedCorners ?? [],
      columns: data.columns || [],
      windows: data.windows || [],
      doors: data.doors || [],
      openings: data.openings || [],
      dimensions: data.dimensions || [],
      regions: data.regions || [],
      texts: data.texts || [],
      stairs: data.stairs || [],
      northArrows: data.northArrows || [],
      axes: data.axes || [],
      stairElements: data.stairElements || [],
      planImage: null,
      clipFrame: data.clipFrame ?? null,
    };
    currentSnapshotRef.current = loadedSnapshot;
    savedSnapshotRef.current = JSON.stringify(loadedSnapshot);
    setHistory([]);
    setFuture([]);
    setIsDirty(false);
    isRestoringRef.current = false;
  });
}, [elements, regionsManager, textManager, stairManager, stairElementManager]);
                                                                                                            const handleDeleteProject = useCallback((id: string) => { projectManager.deleteProject(id); setCurrentProjectName(''); }, [projectManager]);
    
const handleNewProject = useCallback(() => { setDimensionFontSize(40); setGlobalTextSize(0.5); setGlobalFontFamily('"Traditional Arabic", "Noto Naskh Arabic", serif'); setWalls([]); setDimensions([]); elements.setAllElements([], [], [], [], []); regionsManager.setRegions([]);
     textManager.setAllTexts([]); stairManager.setAllStairs([]); setAxes([]); setPlanImage(null); setClipFrame(null); stairElementManager.setAllElements([]); setRoundedCorners([]);
  setJoinWallsPending([]);
  setSelectedContourId(null);
setActiveFloor(0); setMaxFloor(0); setShowPreviousFloor(true); setFloorHeights([3.0]); setView3dSettings(getNewView3DSettings()); projectManager.createNewProject();
   savedSnapshotRef.current = ''; setCurrentProjectName(''); setIsDirty(false); }, [elements, regionsManager, textManager, stairManager, projectManager, stairElementManager]);
const handleAddAxes = useCallback((newAxes: Axis[]) => { commit(); setAxes(newAxes); }, [commit]);
// ✅ فتح نافذة إعدادات السلم
  const handleOpenMultiStairDialog = useCallback(() => {
  setShowStairDialog(true);
  setMode('view');
}, []);

const handleCloseStairDialog = useCallback(() => {
  setShowStairDialog(false);
  setStairDialogConfig({ mode: null, config: null });
}, []);
// ✅ إدراج السحبة مباشرة في مركز الشاشة
const handleInsertStepMode = useCallback((config: any) => {
  const centerX = -view.offsetX;
    const centerY = -view.offsetY;
      commit();
        stairElementManager.addElementAtPoint(
              {
                        type: 'step',
                                        width: config.width,
                                                              length: config.length,
                                                                                          treadDepth: config.treadDepth,
                                                                                                                            riserHeight: config.riserHeight,
                                                                                                                                                                    stepCount: config.stepCount,
                                                                                                                                                                                                                  floor: activeFloor,
                                                                                                                                                                                                                                                                      elevation: config.elevation ?? 0,
                                                                                                                                                                                                                                                                                                                        },
                                                                                                                                                                                                                                                                                                                                                                              { x: centerX, y: centerY }
                                                                                                                                                                                                                                                                                                                                                                                                                                      );
                                                          
                                                                }, [view, stairElementManager, commit, activeFloor]);

// ✅ إدراج البسطة مباشرة في مركز الشاشة
const handleInsertLandingMode = useCallback((config: any) => {
  const centerX = -view.offsetX;
    const centerY = -view.offsetY;
      commit();
        stairElementManager.addElementAtPoint(
              {
                        type: 'landing',
                                        width: config.width,
                                                              length: config.length,
                                                                                          floor: activeFloor,
                                                                                                                            elevation: config.elevation ?? 0,
                                                                                                                                                            },
                                                                                                                                                                                                { x: centerX, y: centerY }
                                                                                                                                                                                                                                      );
        
                                              }, [view, stairElementManager, commit, activeFloor]);

// ✅ عند النقر على الشاشة في وضع الإدراج
const handlePlaceStairElement = useCallback((pt: Point) => {
    const { mode: insertMode, config } = stairDialogConfig;
      if (!insertMode || !config) return;

        commit();
          if (insertMode === 'insert-step') {
              stairElementManager.addElementAtPoint(
                      {
                                    type: 'step',
                                                          width: config.width,
                                                                                        length: config.length,
                                                                                                                              treadDepth: config.treadDepth,
                                                                                                                                                                            riserHeight: config.riserHeight,
                                                                                                                                                                                                                                  stepCount: config.stepCount,
                                                                                                                                                                                                                                                                                                floor: activeFloor,
                                                                                                                                                                                                                                                                                                                                                                    elevation: config.elevation ?? 0,
                                                                                                                                                                                                                                                                                                                                                                                                                                        },
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  pt
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                );
              
                                                                                              } else if (insertMode === 'insert-landing') {
                                                                                                  stairElementManager.addElementAtPoint(
                                                                                                          {
                                                                                                                        type: 'landing',
                                                                                                                                              width: config.width,
                                                                                                                                                                            length: config.length,
                                                                                                                                                                                                                  floor: activeFloor,
                                                                                                                                                                                                                                                              elevation: config.elevation ?? 0,
                                                                                                                                                                                                                                                                                                          },
                                                                                                                                                                                                                                                                                                                                                            pt
                                                                                                                                                                                                                                                                                                                                                                                                                  );
                                                                                                  
                                                                                                                                                          }

                                                                                                                                                            setStairDialogConfig({ mode: null, config: null });
                                                                                                                                                              setMode('view');
                                                                                                                                                              }, [stairDialogConfig, stairElementManager, commit, activeFloor]);

// ✅ نسخ عنصر سلم (سحبة أو بسطة)
const handleCopyStairElement = useCallback((id: string) => {
  const el = stairElementManager.stairElements.find(e => e.id === id);
  if (!el) return;
  commit();
  stairElementManager.addElementAtPoint(
    {
      type: el.type,
      width: el.width,
      length: el.length,
      treadDepth: el.treadDepth,
      riserHeight: el.riserHeight,
      stepCount: el.stepCount,
    },
    { x: el.position.x + 1.5, y: el.position.y + 1.5 }
  );
}, [stairElementManager, commit]);
// ✅ إنشاء محاور تلقائياً مع محاذاة الفقاعات
const handleAddAxesFromWalls = useCallback(() => {
  if (walls.length === 0) {
    studioNotify('لا توجد جدران لإنشاء محاور منها');
    return;
  }

  // ✅ المرحلة 1: إيجاد أطول جدار رأسي وأطول جدار أفقي + مراكزهما
  let longestVerticalWallLength = 0;
  let verticalReferenceCenterY = 0;
  let longestHorizontalWallLength = 0;
  let horizontalReferenceCenterX = 0;

  walls.forEach(wall => {
    const dx = Math.abs(wall.end.x - wall.start.x);
    const dy = Math.abs(wall.end.y - wall.start.y);
    const wallLength = Math.sqrt(dx * dx + dy * dy);
    if (wallLength === 0) return;

    // حساب المركز الحقيقي للجدار (بإزاحة نصف السماكة)
    const dirX = (wall.end.x - wall.start.x) / wallLength;
    const dirY = (wall.end.y - wall.start.y) / wallLength;
    const normalX = -dirY;
    const normalY = dirX;
    const sign = wall.normalSign ?? 1;
    const halfThickness = (wall.thickness / 2) * sign;
    const centerX = (wall.start.x + wall.end.x) / 2 + normalX * halfThickness;
    const centerY = (wall.start.y + wall.end.y) / 2 + normalY * halfThickness;

    if (dx > dy) {
      // جدار أفقي
      if (wallLength > longestHorizontalWallLength) {
        longestHorizontalWallLength = wallLength;
        horizontalReferenceCenterX = centerX;
      }
    } else {
      // جدار رأسي
      if (wallLength > longestVerticalWallLength) {
        longestVerticalWallLength = wallLength;
        verticalReferenceCenterY = centerY;
      }
    }
  });

  // ✅ الطول الموحّد = أطول جدار + 4 متر (2 من كل جانب)
  const unifiedVerticalLength = longestVerticalWallLength + 4;
  const unifiedHorizontalLength = longestHorizontalWallLength + 4;

  // ✅ المرحلة 2: إنشاء المحاور بالأطوال والمراكز الموحّدة
  const newAxes: Axis[] = [];
  const existingVAxes = axes.filter(a => a.type === 'vertical');
  const existingHAxes = axes.filter(a => a.type === 'horizontal');
  let vIdx = existingVAxes.length;
  let hIdx = existingHAxes.length;

  walls.forEach(wall => {
    const dx = Math.abs(wall.end.x - wall.start.x);
    const dy = Math.abs(wall.end.y - wall.start.y);
    const wallLength = Math.sqrt(dx * dx + dy * dy);
    if (wallLength === 0) return;

    // حساب المركز الحقيقي للجدار (بإزاحة نصف السماكة)
    const dirX = (wall.end.x - wall.start.x) / wallLength;
    const dirY = (wall.end.y - wall.start.y) / wallLength;
    const normalX = -dirY;
    const normalY = dirX;
    const sign = wall.normalSign ?? 1;
    const halfThickness = (wall.thickness / 2) * sign;
    const centerX = (wall.start.x + wall.end.x) / 2 + normalX * halfThickness;
    const centerY = (wall.start.y + wall.end.y) / 2 + normalY * halfThickness;

    if (dx > dy) {
      // جدار أفقي → محور أفقي (طول ومركز X موحّد)
      newAxes.push({
        id: uuidv4(),
        type: 'horizontal',
        label: String(hIdx + 1),
        position: centerY,
        center: horizontalReferenceCenterX,
        length: unifiedHorizontalLength,
        offset: 0,
      });
      hIdx++;
    } else {
      // جدار رأسي → محور رأسي (طول ومركز Y موحّد)
      newAxes.push({
        id: uuidv4(),
        type: 'vertical',
        label: String.fromCharCode(65 + vIdx),
        position: centerX,
        center: verticalReferenceCenterY,
        length: unifiedVerticalLength,
        offset: 0,
      });
      vIdx++;
    }
  });

  if (newAxes.length === 0) {
    studioNotify('لم يتم إنشاء أي محاور');
    return;
  }

  commit();
  setAxes(prev => reorderAxes([...prev, ...newAxes]));
  studioNotify(`تم إضافة ${newAxes.length} محور`);
}, [walls, axes, commit]);

const handleDeleteAllAxes = useCallback(async () => {
  if (axes.length === 0) {
    studioNotify('لا توجد محاور لحذفها');
    return;
  }
  const confirmed = await studioConfirm(`هل تريد حذف جميع المحاور (${axes.length} محور)؟`);
  if (!confirmed) return;
  commit();
  setAxes([]);
}, [axes, commit]);
// ✅ دالة 1: بدء رسم حدود الأرض
const handleStartCurvedWall = useCallback(() => {
  setDrawingType('curved-wall');
  setMode('drawing');
}, []);

const handleStartDrawingBoundary = useCallback(() => {
  setDrawingType('land-boundary');
    setMode('drawing');
    }, []);

    // ✅ دالة 2: بدء رسم خط مساعد
    const handleStartDrawingHelperLine = useCallback(() => {
      setDrawingType('helper-line');
        setMode('drawing');
        }, []);
// ✅ دالة: بدء رسم حدود أرض منحنية
const handleStartCurvedLandBoundary = useCallback(() => {
  setDrawingType('curved-land-boundary');
  setMode('drawing');
}, []);

// ✅ دالة: بدء وضع البلكونة على سقف دور محدد
// ملاحظة: البلكونة على سقف الدور N تُرسم في مسقط الدور N+1 (لأنها تُفتح منه)
const handleStartBalconyMode = useCallback((roofFloor: number) => {
  let targetFloor = roofFloor + 1;
  if (targetFloor > maxFloor) {
    // إنشاء دور جديد تلقائياً لرسم البلكونة على سقف الدور الأخير
    const newFloor = maxFloor + 1;
    setMaxFloor(newFloor);
    setFloorHeights(prev => {
      const next = [...prev];
      while (next.length <= newFloor) next.push(3.0);
      return next;
    });
    targetFloor = newFloor;
    studioNotify(`تم إنشاء دور ${newFloor} تلقائياً لرسم البلكونة على سقف الدور ${roofFloor}.`);
  }
  setBalconyFloor(roofFloor);
  setBalconyMode(true);
  setActiveFloor(targetFloor);
  setMode('drawing');
  setDrawingType('exterior');
}, [maxFloor]);
// ✅ دالة: إنهاء وضع البلكونة
const handleEndBalconyMode = useCallback(() => {
  setBalconyMode(false);
  setBalconyFloor(null);
  setMode('view');
  setDrawingType(null);
}, []);
        // ✅ دالة 3: تحويل كل حدود الأرض إلى سور بسماكة 20 سم
        const handleBuildFenceOnBoundaries = useCallback(async () => {
          const boundaries = walls.filter(w => w.kind === 'land-boundary');
            if (boundaries.length === 0) {
                studioNotify('لا توجد خطوط حدود أرض لبناء سور فوقها');
                    return;
                      }
                        const confirmed = await studioConfirm(`سيتم بناء سور بسماكة 20 سم فوق ${boundaries.length} خط حدود أرض. متابعة؟`);
                          if (!confirmed) return;

                            commit();
                              setWalls(prev => {
                                  // ✅ حوّل كل خط حدود إلى جدار سور (نفس start/end، سماكة 20 سم)
                                      const converted = prev.map(w => {
                                            if (w.kind !== 'land-boundary') return w;
                                                  
                                            return {
                                                ...w,
                                                  thickness: FENCE_THICKNESS,
                                                    type: 'exterior' as const,
                                                      kind: 'fence' as const,
                                                      };
                                            
                                                                                            });
                                                                                                return converted;
                                                                                                  });
                                                                                                    studioNotify(`تم بناء السور فوق ${boundaries.length} خط`);
                                                                                                    }, [walls, commit]);

                                                                                                    // ✅ دالة 4: حذف جميع الخطوط المساعدة
                                                                                                    const handleDeleteAllHelperLines = useCallback(() => {
                                                                                                      const helpers = walls.filter(w => w.kind === 'helper-line');
                                                                                                        if (helpers.length === 0) {
                                                                                                            studioNotify('لا توجد خطوط مساعدة لحذفها');
                                                                                                                return;
                                                                                                                  }
                                                                                                                    commit();
                                                                                                                      setWalls(prev => prev.filter(w => w.kind !== 'helper-line'));
                                                                                                                      }, [walls, commit]);

// ✅ نسخ محور
const handleCopyAxis = useCallback((id: string) => {
  const original = axes.find(a => a.id === id);
  if (!original) return;
  commit();
  const copy: Axis = {
    ...original,
    id: uuidv4(),
    // نسخة جديدة بإزاحة بسيطة للتمييز
    offset: original.offset + 1,
  };
  setAxes(prev => reorderAxes([...prev, copy]));
}, [axes, commit]);
    
type OffsetCopyType =
  | 'column'
  | 'text'
  | 'stair'
  | 'stairElement'
  | 'dimension'
  | 'axis';

const handleCopyElementByOffset = useCallback((
  type: OffsetCopyType,
  id: string,
  dx: number,
  dy: number
): boolean => {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return false;
  }

  const shift = (p: Point): Point => ({
    x: p.x + dx,
    y: p.y + dy,
  });

  switch (type) {
    case 'column': {
      const original = elements.columns.find(
        c => c.id === id && (c.floor ?? 0) === activeFloor
      );
      if (!original) return false;

      const copy: Column = {
        ...original,
        id: uuidv4(),
        position: shift(original.position),
        ...(original.center
          ? { center: shift(original.center) }
          : {}),
      };

      elements.setAllElements(
        [...elements.columns, copy],
        elements.windows,
        elements.doors,
        elements.northArrows,
        elements.openings
      );
      return true;
    }

    case 'text': {
      const original = textManager.texts.find(
        t => t.id === id && (t.floor ?? 0) === activeFloor
      );
      if (!original) return false;

      textManager.setAllTexts([
        ...textManager.texts,
        {
          ...original,
          id: uuidv4(),
          position: shift(original.position),
        },
      ]);
      return true;
    }

    case 'stair': {
      const original = stairManager.stairs.find(
        s => s.id === id && (s.floor ?? 0) === activeFloor
      );
      if (!original) return false;

      stairManager.setAllStairs([
        ...stairManager.stairs,
        {
          ...original,
          id: uuidv4(),
          center: shift(original.center),
          polygon: original.polygon.map(shift),
        },
      ]);
      return true;
    }

    case 'stairElement': {
      const original = stairElementManager.stairElements.find(
        e => e.id === id && (e.floor ?? 0) === activeFloor
      );
      if (!original || original.locked) return false;

      stairElementManager.setAllElements([
        ...stairElementManager.stairElements,
        {
          ...original,
          id: uuidv4(),
          position: shift(original.position),
        },
      ]);
      return true;
    }

    case 'dimension': {
      const original = dimensions.find(
        d => d.id === id && (d.floor ?? 0) === activeFloor
      );
      if (!original) return false;

      // الأبعاد المرتبطة بالجدران المنحنية
      // تحتاج معالجة ارتباط مستقلة.
      if (original.wallId) return false;

      setDimensions(prev => [
        ...prev,
        {
          ...original,
          id: uuidv4(),
          start: shift(original.start),
          end: shift(original.end),
          ...(original.curveCenter
            ? { curveCenter: shift(original.curveCenter) }
            : {}),
        },
      ]);
      return true;
    }

    case 'axis': {
      const original = axes.find(
        a => a.id === id && (a.floor ?? 0) === activeFloor
      );
      if (!original) return false;

      
setAxes(prev =>
  reorderAxes([
    ...prev,
    {
      ...original,
      id: uuidv4(),
      position: original.position +
        (original.type === 'vertical' ? dx : dy),
      center: original.center +
        (original.type === 'vertical' ? dy : dx),
    },
  ])
);

      return true;
    }

    default:
      return false;
  }
}, [
  activeFloor,
  elements,
  textManager,
  stairManager,
  stairElementManager,
  dimensions,
  axes,
]);
    
// ✅ عند التحديث، نعيد الترتيب تلقائياً
const handleUpdateAxis = useCallback((id: string, patch: Partial<Axis>) => {
  commit();
  setAxes(prev => {
    const updated = prev.map(a => a.id === id ? { ...a, ...patch } : a);
    return reorderAxes(updated);
  });
}, [commit]);

// ✅ عند الحذف، نعيد الترتيب تلقائياً
const handleDeleteAxis = useCallback((id: string) => {
  commit();
  setAxes(prev => {
    const filtered = prev.filter(a => a.id !== id);
    return reorderAxes(filtered);
  });
}, [commit]);
// ✅ حذف دور كامل
const handleDeleteFloor = useCallback((floor: number) => {
  if (floor <= 0) {
      studioNotify('لا يمكن حذف الدور الأرضي');
          return;
            }
              

                        commit();

                          // ✅ حذف + إعادة ترقيم
                            const adjust = <T extends { floor?: number }>(items: T[]): T[] =>
                                items
                                      .filter(item => (item.floor ?? 0) !== floor)
                                            .map(item =>
                                                    (item.floor ?? 0) > floor
                                                              ? { ...item, floor: (item.floor ?? 0) - 1 }
                                                                        : item
                                                                              );

                                                                                const removedWallIds = new Set(walls.filter(w=>(w.floor??0)===floor).map(w=>w.id));
setRoundedCorners(prev=>prev.filter(rc=>!removedWallIds.has(rc.wallAId)&&!removedWallIds.has(rc.wallBId)));
setDimensions(prev=>adjust(prev));
regionsManager.setRegions(adjust(regionsManager.regions));
setWalls(prev => adjust(prev));
                                                                                  elements.setAllElements(
                                                                                      adjust(elements.columns),
                                                                                          adjust(elements.windows),
                                                                                              adjust(elements.doors),
                                                                                                  elements.northArrows,
                                                                                                  adjust(elements.openings)
                                                                                                    );
                                                                                                      textManager.setAllTexts(adjust(textManager.texts));
                                                                                                        stairManager.setAllStairs(adjust(stairManager.stairs));
                                                                                                          stairElementManager.setAllElements(adjust(stairElementManager.stairElements));
                                                                                                            setAxes(prev => adjust(prev));

                                                                                                              // ✅ تحديث الحالة
                                                                                                                  setMaxFloor(prev => Math.max(0, prev - 1));
                                                                                                                    setActiveFloor(prev => {
                                                                                                                        if (prev === floor) return 0;
                                                                                                                            if (prev > floor) return prev - 1;
                                                                                                                                return prev;
                                                                                                                                  });
                                                                                                                                    // ✅ حذف ارتفاع الدور وإزاحة الأدوار الأعلى
                                                                                                                                      setFloorHeights(prev => {
                                                                                                                                          const next = [...prev];
                                                                                                                                              next.splice(floor, 1);
                                                                                                                                                  if (next.length === 0) next.push(3.0);
                                                                                                                                                      return next;
                                                                                                                                                        });
                                                                                                                                                        // ✅ حذف تجاوزات الدور + إنزال تجاوزات الأدوار الأعلى
                                                                                                                                                        setView3dSettings(prev => {
                                                                                                                                                          const next: Record<number, Partial<View3DSettings>> = {};
                                                                                                                                                            Object.entries(prev.floorOverrides || {}).forEach(([k, v]) => {
                                                                                                                                                                const f = parseInt(k, 10);
                                                                                                                                                                    if (f === floor) return;             // حذف تجاوزات الدور المحذوف
                                                                                                                                                                        next[f > floor ? f - 1 : f] = v;     // إنزال الأدوار الأعلى
                                                                                                                                                                          });
                                                                                                                                                                            return { ...prev, floorOverrides: next };
                                                                                                                                                                            });
                                                                                                                                                        }, [walls, regionsManager, elements, textManager, stairManager, stairElementManager, commit]);
                                                                                                                                // ✅ تعيين ارتفاع دور محدد
                                                                                                                                const handleSetFloorHeight = useCallback((floor: number, height: number) => {
                                                                                                                                  if (height <= 0 || height > 10) return;
                                                                                                                                    setFloorHeights(prev => {
                                                                                                                                        const next = [...prev];
                                                                                                                                            // ✅ ملء الفراغات افتراضياً
                                                                                                                                                while (next.length <= floor) next.push(3.0);
                                                                                                                                                    next[floor] = height;
                                                                                                                                                        return next;
                                                                                                                                                          });
                                                                                                                                                          }, []);
                                                        
    // ✅ تحديث الإعدادات العامة للمنظور 3D
    const handleUpdate3DSettings = useCallback((patch: Partial<View3DSettings>) => {
      setView3dSettings(prev => ({ ...prev, ...patch }));
      }, []);
      // ✅ تحديث تجاوزات دور محدد (يُدمج مع الموجود)
      const handleUpdateFloorOverride = useCallback(
        (floor: number, patch: Partial<View3DSettings>) => {
            setView3dSettings(prev => ({
                  ...prev,
                        floorOverrides: {
                                ...prev.floorOverrides,
                                        [floor]: { ...(prev.floorOverrides?.[floor] || {}), ...patch },
                                              },
                                                  }));
                                                    },
                                                      [],
                                                      );
                                                      // ✅ حذف تجاوزات دور محدد (يعود لوراثة الإعدادات العامة)
                                                      const handleClearFloorOverride = useCallback((floor: number) => {
                                                        setView3dSettings(prev => {
                                                            const next = { ...prev.floorOverrides };
                                                                delete next[floor];
                                                                    return { ...prev, floorOverrides: next };
                                                                      });
                                                                      }, []);                                                                                 // ✅ بدء وضع الأركان المقوسة
                                                                      const handleStartRoundCornerMode = useCallback(() => {
                                                                        setMode('round-corner');
                                                                          setRoundCornerFirstWallId(null);
                                                                          }, []);

                                                                          // ✅ إلغاء الوضع
                                                                          const handleCancelRoundCornerMode = useCallback(() => {
                                                                            setMode('view');
                                                                              setRoundCornerFirstWallId(null);
                                                                              }, []);

                                                                              // ✅ النقر على جدار في وضع الأركان
                                       
const handleRoundCornerWallClick = useCallback((wallId: string): boolean => {
    if (mode !== 'round-corner') return false;
      if (!roundCornerFirstWallId) {
          setRoundCornerFirstWallId(wallId);
              return true;
                }
                  if (roundCornerFirstWallId === wallId) {
                      setRoundCornerFirstWallId(null);
                          return true;
                            }
                              const wallA = walls.find(w => w.id === roundCornerFirstWallId);
                                const wallB = walls.find(w => w.id === wallId);
                                  if (!wallA || !wallB) {
                                      setRoundCornerFirstWallId(null);
                                          return true;
                                            }
                                              // ✅ فحص تقاطع الجدارين أو تقاسم نقطة نهاية
                                              let P = segmentIntersection(wallA.start, wallA.end, wallB.start, wallB.end);
                                                if (!P) {
                                                    // قد يتشاركان نقطة نهاية بالضبط (أو تقريباً) دون أن يقطعا بعضهما
                                                    const TOL = 0.05;
                                                      const shared =
                                                          Math.hypot(wallA.start.x - wallB.start.x, wallA.start.y - wallB.start.y) < TOL ||
                                                              Math.hypot(wallA.start.x - wallB.end.x, wallA.start.y - wallB.end.y) < TOL ||
                                                                  Math.hypot(wallA.end.x - wallB.start.x, wallA.end.y - wallB.start.y) < TOL ||
                                                                      Math.hypot(wallA.end.x - wallB.end.x, wallA.end.y - wallB.end.y) < TOL;
                                                        if (shared) {
                                                            P = Math.hypot(wallA.start.x - wallB.start.x, wallA.start.y - wallB.start.y) < TOL ? wallA.start
                                                              : Math.hypot(wallA.start.x - wallB.end.x, wallA.start.y - wallB.end.y) < TOL ? wallA.start
                                                                : wallA.end;
                                                            } else {
                                                              studioNotify('الجداران لا يتقاطعان في ركن');
                                                                  setRoundCornerFirstWallId(null);
                                                                      return true;
                                                                        }
                                                                          }
                                                                            const EPS = 0.30;
                                                                              const nearA =
                                                                                  Math.hypot(P.x - wallA.start.x, P.y - wallA.start.y) < EPS ||
                                                                                      Math.hypot(P.x - wallA.end.x, P.y - wallA.end.y) < EPS;
                                                                                        const nearB =
                                                                                            Math.hypot(P.x - wallB.start.x, P.y - wallB.start.y) < EPS ||
                                                                                                Math.hypot(P.x - wallB.end.x, P.y - wallB.end.y) < EPS;
                                                                if (!nearA || !nearB) {
                                                                      studioNotify('يجب أن يكون الجداران متصلين عند الركن');
                                                                          setRoundCornerFirstWallId(null);
                                                                              return true;
                                                                                }
                                                                                  // ✅ تفعيل المعاينة الحية (بدل window.prompt)
const defaultRadius = Math.min(wallA.thickness, wallB.thickness) / 2;                                                                                      setPendingRoundedCorner({
                                                                                          wallAId: wallA.id,
                                                                                              wallBId: wallB.id,
                                                                                                  radius: defaultRadius,
                                                                                                    });
                                                                                                      setRoundCornerFirstWallId(null);
                                                                                                        return true;
                                                                                                        }, [mode, roundCornerFirstWallId, walls]);
                                                                                       
                                                                                                                            // ✅ حذف ركن مقوس
                                                                                                                            const handleRemoveRoundedCorner = useCallback((id: string) => {
                                                                                                                              commit();
                                                                                                                                setRoundedCorners(prev => prev.filter(rc => rc.id !== id));
                                                                                                                                setSelectedRoundedCornerId(null);
                                                                                                                                }, [commit]);
                                                                // ✅ تحديث قطر ركن مقوس موجود (بدون commit — للمتابعة الحية)
                                                                const handleUpdateRoundedCorner = useCallback((id: string, radius: number) => {
                                                                  setRoundedCorners(prev => prev.map(rc => rc.id === id ? { ...rc, radius } : rc));
                                                                }, []);
                                                                // ✅ تأكيد تعديل القطر (يدخل في undo)
                                                                const handleCommitRoundedCorner = useCallback(() => {
                                                                  commit();
                                                                }, [commit]);
                                                                // ✅ تحديد/إلغاء تحديد ركن مقوس
                                                                const handleSelectRoundedCorner = useCallback((id: string | null) => {
                                                                  setSelectedRoundedCornerId(id);
                                                                }, []);
                                                                                                                                // ✅ تحديث القطر أثناء المعاينة (Slider)
                                                                                                                                const handleUpdatePendingRadius = useCallback((radius: number) => {
                                                                                                                                  setPendingRoundedCorner(prev => prev ? { ...prev, radius } : null);
                                                                                                                                  }, []);

                                                                                                                                  // ✅ تأكيد القوس المعاين وإضافته نهائياً
                                                                                                                                  const handleConfirmPendingRoundedCorner = useCallback((radius: number) => {
                                                                                                                                    if (!pendingRoundedCorner) return;
                                                                                                                                      commit();
                                                                                                                                        setRoundedCorners(prev => [
                                                                                                                                            ...prev,
                                                                                                                                                {
                                                                                                                                                      id: uuidv4(),
                                                                                                                                                            wallAId: pendingRoundedCorner.wallAId,
                                                                                                                                                                  wallBId: pendingRoundedCorner.wallBId,
                                                                                                                                                                        radius,
                                                                                                                                                                            },
                                                                                                                                                                              ]);
                                                                                                                                                                                setPendingRoundedCorner(null);
                                                                                                                                                                                  setMode('view');
                                                                                                                                                                                  }, [pendingRoundedCorner, commit]);

                                                                                                                                                                                  // ✅ إلغاء القوس المعاين
                                                                                                                                                                                  const handleCancelPendingRoundedCorner = useCallback(() => {
                                                                                                                                                                                    setPendingRoundedCorner(null);
                                                                                                                                                                                      setMode('view');
                                                                                                                                                                                      }, []);
                                                                                                                                                                                      // ✅ ربط الجدران — بدء الوضع
                                                                                                                                                                                      const handleStartJoinWallsMode = useCallback(() => {
                                                                                                                                                                                        setMode('join-walls');
                                                                                                                                                                                          setJoinWallsPending([]);
                                                                                                                                                                                            setSelectedContourId(null);
                                                                                                                                                                                            }, []);

                                                                                                                                                                                            // ✅ إلغاء الوضع
                                                                                                                                                                                            const handleCancelJoinWallsMode = useCallback(() => {
                                                                                                                                                                                              setMode('view');
                                                                                                                                                                                                setJoinWallsPending([]);
                                                                                                                                                                                                }, []);

                                                                                                                                                                                                // ✅ النقر على جدار في وضع الربط → تبديل التحديد
                                                      const handleJoinWallClick = useCallback((wallId: string): boolean => {
                                                          const wall = walls.find(w => w.id === wallId);
                                                            if (!wall) return false;
                                                              // ✅ نسمح بـ wall, fence, land-boundary — فقط helper-line ممنوع
                                                                if (wall.kind === 'helper-line') {
                                                                    studioNotify('لا يمكن ربط الخطوط المساعدة');
                                                                        return true;
                                                                          }
                                                      
                                                                                                                                                                                                setJoinWallsPending(prev =>
                                                                                                                                                                                                                      prev.includes(wallId) ? prev.filter(id => id !== wallId) : [...prev, wallId]
                                                                                                                                                                                                                        );
                                                                                                                                                                                                                          return true;
                                                                                                                                                                                                                          }, [walls]);

                                                                                                                                                                                                                          // ✅ زر "تم" — تثبيت الربط
    const handleConfirmJoinWalls = useCallback(() => {
  if (joinWallsPending.length < 2) {
    studioNotify('اختر جدارين على الأقل');
    return;
  }
  commit();
  const contourId = uuidv4();
  
setWalls(prev => prev.map(w =>
  joinWallsPending.includes(w.id)
    ? { ...w, contourId, contourLockMove: false }
    : w
));

  const count = joinWallsPending.length;
  setJoinWallsPending([]);
  setMode('view');
  setSelectedContourId(null);
  studioNotify(`تم ربط ${count} جداراً بنجاح`);
}, [joinWallsPending, commit]);                                                                                                                                                                                                                                                            const handleUnlinkContour = useCallback((contourId: string) => {
                                                                                                                                                                                                                                                              if (!contourId) return;
                                                                                                                                                                                                                                                                commit();
                                                                                                                                                                                                                                                                  setWalls(prev => prev.map(w =>
                                                                                                                                                                                                                                                                      
w.contourId === contourId
  ? { ...w, contourId: undefined, contourLockMove: undefined }
  : w
                                                                                                                                                                                                                                                                                            
                                                                                                                                                                                                                                                                        ));
                                                                                                                                                                                                                                                                          setSelectedContourId(null);
                                                                                                                                                                                                                                                                          }, [commit]);

                                                                                                                                                                                                                                                                          // ✅ تحديد مجموعة عند النقر على أي جدار منها
                                                                                                                                                                                                                                                                          const handleSelectContour = useCallback((contourId: string | null) => {
                                                                                                                                                                                                                                                                            setSelectedContourId(contourId);
                                                                                                                                                                                                                                                                            }, []);

                                                                                                                                                                                                                                                                            // ✅ جدران المجموعة المحددة
const selectedContourWalls = useMemo(() => {
    if (!selectedContourId) return [];
      return walls.filter(w =>
          w.contourId === selectedContourId && (w.floor ?? 0) === activeFloor
            );
            }, [walls, selectedContourId, activeFloor]);

                                                                                                                                                                                                                                                                                // ✅ خصائص المجموعة (محيط + مساحة + عدد)
const selectedContourProps = useMemo(() => {
    if (selectedContourWalls.length < 2) return null;
      return computeContourProps(selectedContourWalls);
      }, [selectedContourWalls]);

      // ✅ كل المضلعات المربوطة في الدور النشط (لكشف النقر داخل المضلع)
      const allContours = useMemo(() => {
        const map = new Map<string, Wall[]>();
          walls.forEach(w => {
              if (w.contourId && (w.floor ?? 0) === activeFloor) {
                    if (!map.has(w.contourId)) map.set(w.contourId, []);
                          map.get(w.contourId)!.push(w);
                              }
                                });
                                  const result: { id: string; polygon: Point[] }[] = [];
                                    map.forEach((groupWalls, id) => {
                                        if (groupWalls.length >= 3) {
const { polygon } = computeContourProps(groupWalls);                                                    if (polygon.length >= 3) result.push({ id, polygon });
                                                        }
                                                          });
                                                            return result;
                                                            }, [walls, activeFloor]);


// ✅ دالة: تعيين الدور النشط
const handleSetActiveFloor = useCallback((floor: number) => {
  if (floor < 0 || floor > maxFloor) return;
  // في وضع البلكونة، activeFloor = balconyFloor + 1
  // إذا حاول المستخدم التبديل لأي دور آخر → إنهاء وضع البلكونة
  if (balconyMode && balconyFloor !== null && floor !== balconyFloor + 1) {
    setBalconyMode(false);
    setBalconyFloor(null);
    setDrawingType(null);
    setMode('view');
  }
  setActiveFloor(floor);
}, [maxFloor, balconyMode, balconyFloor]);

    // ✅ دالة: إضافة دور فارغ جديد
    const handleAddFloor = useCallback(() => {
        commit();
          const newFloor = maxFloor + 1;
            setMaxFloor(newFloor);
              setActiveFloor(newFloor);
                setFloorHeights(prev => {
                    const next = [...prev];
                        while (next.length <= newFloor) next.push(3.0);
                            return next;
                              });
                              }, [maxFloor, commit]);
    

            // ✅ دالة: إظهار/إخفاء الدور السابق
            const handleTogglePreviousFloor = useCallback(() => {
              setShowPreviousFloor(prev => !prev);
              }, []);

              // ✅ دالة: نسخ الدور الحالي لعدد من الأدوار
              const handleCopyFloor = useCallback((count: number) => {
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    return;
  }

                                  commit();

                                    const startFloor = maxFloor + 1;

                                      const newWalls: Wall[] = [];
 const newRoundedCorners: RoundedCorner[] = [];
                                        const newColumns: Column[] = [];
                                          const newWindows: Window[] = [];
                                            const newDoors: Door[] = [];
                                              const newTexts: TextElement[] = [];
                                              const newOpenings: Opening[] = [];
                                                const newStairs: Stair[] = [];
                                                  const newStairElements: StairElement[] = [];
                                                  const newAxes: Axis[] = [];
                                                  const newDimensions: Dimension[] = [];

                                                    for (let i = 0; i < count; i++) {
                                                    const targetFloor = startFloor + i;

                                                            // ✅ خريطة لربط الجدران القديمة بالجديدة
                                                                const wallIdMap = new Map<string, string>();
 const contourMap = new Map<string, string>();

                                                                    // ✅ نسخ الجدران (بتجاهل حدود الأرض والخطوط المساعدة)
                                                                        walls
                                                                              .filter(w => (w.floor ?? 0) === activeFloor)
                                                                                    .filter(w => w.kind !== 'land-boundary' && w.kind !== 'helper-line')
                                                                                          .forEach(w => {
                                                                                                  const newId = uuidv4();
                                                                                                          wallIdMap.set(w.id, newId);
                                                                                                                  if (w.contourId && !contourMap.has(w.contourId)) contourMap.set(w.contourId, uuidv4());
 newWalls.push({ ...w, id: newId, floor: targetFloor, contourId: w.contourId ? contourMap.get(w.contourId) : undefined });
                                                                                                                        });

                                                                                                                            for (const rc of roundedCorners) {
 const wallAId = wallIdMap.get(rc.wallAId), wallBId = wallIdMap.get(rc.wallBId);
 if (wallAId && wallBId) newRoundedCorners.push({...rc, id: uuidv4(), wallAId, wallBId});
 }
 // ✅ نسخ النوافذ (مع ربط بـ wallId الجديد)
                                                                                                                                elements.windows
                                                                                                                                      .filter(win => (win.floor ?? 0) === activeFloor)
                                                                                                                                            .forEach(win => {
                                                                                                                                                    const newWallId = wallIdMap.get(win.wallId);
                                                                                                                                                            if (newWallId) {
                                                                                                                                                                      newWindows.push({ ...win, id: uuidv4(), wallId: newWallId, floor: targetFloor });
                                                                                                                                                                              }
                                                                                                                                                                                    });

                                                                                                                                                                                        // ✅ نسخ الأبواب (مع ربط بـ wallId الجديد)
                                                                                                                                                                                            elements.doors
                                                                                                                                                                                                  .filter(door => (door.floor ?? 0) === activeFloor)
                                                                                                                                                                                                        .forEach(door => {
                                                                                                                                                                                                                const newWallId = wallIdMap.get(door.wallId);
                                                                                                                                                                                                                        if (newWallId) {
                                                                                                                                                                                                                                  newDoors.push({ ...door, id: uuidv4(), wallId: newWallId, floor: targetFloor });

                                                                                                                                                                                                                                          }
                                                                                                                                                                                                                                                });
                                                                                                                                                                                                                                                // ✅ نسخ الفتحات (مع ربط بـ wallId الجديد)
                                                                                                                                                                                                                                                elements.openings
                                                                                                                                                                                                                                                      .filter(op => (op.floor ?? 0) === activeFloor)
                                                                                                                                                                                                                                                                  .forEach(op => {
                                                                                                                                                                                                                                                                                      const newWallId = wallIdMap.get(op.wallId);
                                                                                                                                                                                                                                                                                                                  if (newWallId) {
                                                                                                                                                                                                                                                                                                                                                        newOpenings.push({ ...op, id: uuidv4(), wallId: newWallId, floor: targetFloor });
                                                                                                                                                                                                                                                                                                                                                                                                      }
                                                                                                                                                                                                                                                                                                                                                                                                                                                          });

                                                                                                                                                                                                                                                    // ✅ نسخ الأعمدة
                                                                                                                                                                                                                                                        elements.columns
                                                                                                                                                                                                                                                              .filter(c => (c.floor ?? 0) === activeFloor)
                                                                                                                                                                                                                                                                    .forEach(c => newColumns.push({ ...c, id: uuidv4(), floor: targetFloor }));

                                                                                                                                                                                                                                                                        // ✅ نسخ النصوص
                                                                                                                                                                                                                                                                            textManager.texts
                                                                                                                                                                                                                                                                                  .filter(t => (t.floor ?? 0) === activeFloor)
                                                                                                                                                                                                                                                                                        .forEach(t => newTexts.push({ ...t, id: uuidv4(), floor: targetFloor }));

                                                                                                                                                                                                                                                                                            // ✅ نسخ السلالم القديمة
                                                                                                                                                                                                                                                                                                stairManager.stairs
                                                                                                                                                                                                                                                                                                      .filter(s => (s.floor ?? 0) === activeFloor)
                                                                                                                                                                                                                                                                                                            .forEach(s => newStairs.push({ ...s, id: uuidv4(), floor: targetFloor }));

                                                                                                                                                                                                                                                                                                                // ✅ نسخ عناصر السلم المتعدد
                                                                                                                                                                                                                                                                                                                    stairElementManager.stairElements
                                                                                                                                                                                                                                                                                                                          .filter(el => (el.floor ?? 0) === activeFloor)
                                                                                                                                                                                                                                                                                                                                .forEach(el => newStairElements.push({ ...el, id: uuidv4(), floor: targetFloor }));
                                                         // ✅ نسخ المحاور
                                                        axes
                                                          .filter(a => (a.floor ?? 0) === activeFloor)
                                                            .forEach(a => newAxes.push({ ...a, id: uuidv4(), floor: targetFloor }));                                                                                                                  // ✅ نسخ الأبعاد
                                                          dimensions
                                                            .filter(d => (d.floor ?? 0) === activeFloor)
                                                              .forEach(d => newDimensions.push({ ...d, id: uuidv4(), floor: targetFloor }));                                                                                                                                                       }

                                                                                                                                                                                                                                                                                                                                                                                            // ✅ تطبيق التغييرات
                                                                                                                                                                                                                                                                                                                                      setWalls(prev => [...prev, ...newWalls]);
 setRoundedCorners(prev => [...prev, ...newRoundedCorners]);
                                                                                                                                                                                                                                                                                                                                        elements.setAllElements(
                                                                                                                                                                                                                                                                                                                                            [...elements.columns, ...newColumns],
                                                                                                                                                                                                                                                                                                                                                [...elements.windows, ...newWindows],
                                                                                                                                                                                                                                                                                                                                                    [...elements.doors, ...newDoors],
                                                                                                                                                                                                                                                                                                                                                        elements.northArrows,
                                                       [...elements.openings, ...newOpenings]                                                                                                                                                                                                                                                                                                   );
                                                                                                                                                                                                                                                                                                                                                            textManager.setAllTexts([...textManager.texts, ...newTexts]);
                                                                                                                                                                                                                                                                                                                                                              stairManager.setAllStairs([...stairManager.stairs, ...newStairs]);
                                                                                                                                                                                                                                                                                                                                                                stairElementManager.setAllElements([...stairElementManager.stairElements, ...newStairElements]);
                                                      setAxes(prev => reorderAxes([...prev, ...newAxes]));                                                                                                                                                          setDimensions(prev => [...prev, ...newDimensions]);                                                                                                                                                

  setMaxFloor(startFloor + count - 1);
    setActiveFloor(startFloor);

      // ✅ نسخ ارتفاع الدور لكل دور جديد
        setFloorHeights(prev => {
            const next = [...prev];
                while (next.length <= activeFloor) next.push(3.0);
                    const srcHeight = next[activeFloor] ?? 3.0;
                        for (let i = 0; i < count; i++) {
                              next[startFloor + i] = srcHeight;
                                  }
                                      return next;
                                        });
                                        }, [
                                          activeFloor, maxFloor, walls, axes, roundedCorners,
                                            dimensions,
                                              elements, textManager, stairManager, stairElementManager,
                                                commit,
                                                ]);
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  

return { walls, setWalls, mode, setMode, drawingType, setDrawingType, dimensions, setDimensions, dimensionFontSize, setDimensionFontSize, layers, toggleLayer, toggleAllLayers, allUnlocked, setAllLayersLocked, showQuantities, setShowQuantities, activeTab, setActiveTab, elements, regionsManager, textManager, stairManager, results, history, future, handleUndo, handleRedo, beginWallDragHistory, endWallDragHistory, handleWallsChange, handleDimensionsChange, handleAddDimension, handleAddAllDimensions, handlePlaceColumn, handlePlaceWindow, handlePlaceDoor, handlePlaceRegion, handleDeleteRegion, handleAddText, handleUpdateText, handleDeleteText, handleCopyText, handleUpdateColumn, handleUpdateWindow, handleUpdateDoor, handleDeleteColumn, handleDeleteWindow, handleDeleteDoor, handleAddStairAtPoint, handleUpdateStair, handleDeleteStair, handleAddNorthArrow, handleUpdateNorthArrow, handleCancelTool, toolsActive, projectManager, handleSaveProject, handleLoadProject, handleImportProject, handleDeleteProject, handleNewProject, isDirty, currentProjectName, clipFrame, setClipFrame: handleSetClipFrame, view, setView, planImage, setPlanImage, axes, setAxes, handleAddAxes, handleUpdateAxis, handleDeleteAxis, handleAddAxesFromWalls, handleDeleteAllAxes, globalTextSize, setGlobalTextSize,
globalFontFamily, setGlobalFontFamily,
axisBubbleSize, setAxisBubbleSize,
handleApplyGlobalTextSize,
handleApplyGlobalFontFamily,
handleDeleteAllDimensions, handleCopyAxis, handleCopyElementByOffset,handleOffsetHostedElement, // ✅ النظام الجديد للسلم
stairElementManager,
stairElementEdit,
showStairDialog,
stairDialogConfig,
handleOpenMultiStairDialog,
handleCloseStairDialog,        // ✅ مضاف
handleInsertStepMode,
handleInsertLandingMode,
handleSetDoorType,
handleSetColumnShape,
handlePlaceStairElement,
handleCopyStairElement,
// ✅ الخطوط الجديدة
handleStartCurvedWall,
handleStartDrawingBoundary,
handleStartDrawingHelperLine,
handleBuildFenceOnBoundaries,
handleDeleteAllHelperLines,
// ✅ الأدوار
activeFloor,
maxFloor,
showPreviousFloor,
handleSetActiveFloor,
handleAddFloor,
handleCopyFloor,
handleDeleteFloor,
handleTogglePreviousFloor,
         handleStartCurvedLandBoundary,
balconyMode,
balconyFloor,
handleStartBalconyMode,
handleEndBalconyMode,
// ✅ الأركان المقوسة
roundCornerFirstWallId,
roundedCorners,
setRoundedCorners,
handleRemoveRoundedCorner,
handleUpdateRoundedCorner,
handleCommitRoundedCorner,
handleSelectRoundedCorner,
selectedRoundedCornerId,
handleStartRoundCornerMode,
handleCancelRoundCornerMode,
handleRoundCornerWallClick,
// ✅ معاينة الأركان المقوسة
pendingRoundedCorner,
handleUpdatePendingRadius,
handleConfirmPendingRoundedCorner,
handleCancelPendingRoundedCorner,
// ✅ وضع الزاوية القائمة
orthogonalMode,
handleToggleOrthogonal,
// ✅ ارتفاع الدور
floorHeights,
handleSetFloorHeight,
// ✅ ربط الجدران
joinWallsPending,
selectedContourId,
selectedContourWalls,
selectedContourProps,
allContours,
handleStartJoinWallsMode,
handleCancelJoinWallsMode,
handleJoinWallClick,
handleConfirmJoinWalls,
handleUnlinkContour,
handleSelectContour,
          snapIndicators,
  setSnapIndicators,
handleCurvedDimWallClick,
    handlePlaceOpening, // ✅
      handleUpdateOpening, // ✅
        handleDeleteOpening, // ✅
        colorTheme, updateColor, resetColorTheme,
        
        // ...
// ✅ إعدادات 3D
view3dSettings,
handleUpdate3DSettings,
handleUpdateFloorOverride,
handleClearFloorOverride };
}
