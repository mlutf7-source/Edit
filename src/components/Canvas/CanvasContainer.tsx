import { studioNotify, studioConfirm, studioFields } from '../../utils/studioDialogs';
import React, { useState, useEffect, useRef } from 'react';
import { CanvasLayers } from './CanvasLayers';
import { CanvasSidebars } from './CanvasSidebars';
import { CanvasZoomControls } from './CanvasZoomControls';
import { WallProperties } from '../Properties/WallProperties';
import { ElementProperties } from '../Properties/ElementProperties';
import { StairProperties } from '../Properties/StairProperties';
import { AxisProperties } from '../Properties/AxisProperties';
import { useCanvasSetup } from '../../hooks/useCanvasSetup';
import { useCanvasEvents } from '../../hooks/useCanvasEvents';
import { getThickness } from '../../hooks/useDrawing';
import { rebuildStairPolygon } from '../../core/stairGeometry';
import { StairElementProperties } from '../Properties/StairElementProperties';
import { RoundedCornerProperties } from '../Properties/RoundedCornerProperties';
import { CurvedWallDialog } from './CurvedWallDialog';
import { OffsetDialog } from './OffsetDialog';
import type { Wall, AppMode, DrawingType, Column, Window, Door, Opening, TextElement, Stair, Point, NorthArrow, ClipFrame, PlanImage, Axis, StairElement, RoundedCorner } from '../../core/types';
import type { Dimension } from '../../core/dimensionTypes';
import type { RoomRegion, RegionType } from '../../core/regionTypes';
import type { LayersState } from '../Toolbar/LayersPanel';
import { DrawingLoupe } from './DrawingLoupe';
import { closestPointOnSegment, PX_PER_METER, screenToWorld, worldToScreen } from '../../core/geometry';
import { extractRasterLinePaths } from '../../core/rasterLineVectorizer';
import { computeContourProps } from '../../core/contourMeasurements';
import type { SnapIndicators } from '../../hooks/wallEditor/useWallDrag';
import type { ColorTheme } from '../../core/colorTheme';
import type { PDFRenderRequest } from '../../core/pdfExport';
/** Floating, movable and dismissible properties window; no drawing logic changes. */
const FloatingProperties: React.FC<{ title: string; identity: string; children: React.ReactNode }> = ({ title, identity, children }) => {
  const [hidden, setHidden] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ pointerX: number; pointerY: number; x: number; y: number } | null>(null);
  useEffect(() => {
  setHidden(false);
  setCollapsed(true);
  setPosition(null);
}, [identity]);
  if (hidden) return null;
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.parentElement!.getBoundingClientRect();
    drag.current = { pointerX: e.clientX, pointerY: e.clientY, x: rect.left, y: rect.top };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const nextX = drag.current.x + e.clientX - drag.current.pointerX;
    const nextY = drag.current.y + e.clientY - drag.current.pointerY;
    const width = Math.min(270, window.innerWidth - 16);
    setPosition({
      x: Math.max(8, Math.min(window.innerWidth - width - 8, nextX)),
      y: Math.max(8, Math.min(window.innerHeight - 55, nextY)),
    });
    e.stopPropagation();
  };
  return (
    <section className="studio-movable-properties" dir="rtl" style={position ? { left: position.x, top: position.y, right: 'auto' } : undefined}
      onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}>
      <header className="studio-movable-properties-header" onPointerDown={onPointerDown}
        onPointerMove={onPointerMove} onPointerUp={e => { drag.current = null; e.stopPropagation(); }}
        onPointerCancel={() => { drag.current = null; }} title="اسحب الشريط لتحريك النافذة">
        <span aria-hidden="true">⠿</span>
<strong>{title}</strong>

<button
  type="button"
  aria-label={collapsed ? `فتح خصائص ${title}` : `طي خصائص ${title}`}
  title={collapsed ? 'فتح الخصائص' : 'طي الخصائص'}
  aria-expanded={!collapsed}
  onPointerDown={e => e.stopPropagation()}
  onClick={() => setCollapsed(v => !v)}
>
  {collapsed ? '▾' : '▴'}
</button>

<button
  type="button"
  aria-label={`إغلاق خصائص ${title}`}
  title="إغلاق النافذة"
  onPointerDown={e => e.stopPropagation()}
  onClick={() => setHidden(true)}
>
  ×
</button>
      </header>
      {!collapsed && (
  <div className="studio-movable-properties-body">
    {children}
  </div>
)}
    </section>
  );
};
function isPointOnPlanImage(point: Point, image: PlanImage): boolean {
  const centerX=image.x+image.width/2, centerY=image.y+image.height/2, rotation=-(image.rotation??0);
  const dx=point.x-centerX, dy=point.y-centerY;
  const localX=Math.cos(rotation)*dx-Math.sin(rotation)*dy;
  const localY=Math.sin(rotation)*dx+Math.cos(rotation)*dy;
  return Math.abs(localX)<=image.width/2 && Math.abs(localY)<=image.height/2;
}
function distanceToSegment(point: Point, start: Point, end: Point): number {
  const dx=end.x-start.x,dy=end.y-start.y,denominator=dx*dx+dy*dy;
  const t=denominator?Math.max(0,Math.min(1,((point.x-start.x)*dx+(point.y-start.y)*dy)/denominator)):0;
  return Math.hypot(point.x-(start.x+t*dx),point.y-(start.y+t*dy));
}
interface Props {
  walls: Wall[];
  onWallsChange: (walls: Wall[]) => void;
  onBeginWallDragHistory: () => void;
  onEndWallDragHistory: () => void;
  mode: AppMode;
  showFloorsPanel: boolean;
  drawingType: DrawingType;
  onModeChange: (m: AppMode) => void;
  onCancelTool: () => void;
  dimensions: Dimension[];
  onAddDimension: (d: Dimension) => void;
  onDimensionsChange: (dims: Dimension[]) => void;
  dimensionFontSize: number;
  layers: LayersState;
  columns: Column[];
  windows: Window[];
  doors: Door[];
  openings: Opening[]; // ✅ إضافة مصفوفة الفتحات
  texts: TextElement[];
  regions: RoomRegion[];
  stairs: Stair[];
  northArrows: NorthArrow[];
  updateNorthArrow: (id: string, patch: Partial<NorthArrow>) => void;
  frozen: boolean;
  onAddStairAtPoint: (pt: Point) => void;
  onUpdateStair: (id: string, patch: Partial<Stair>) => void;
  onDeleteStair: (id: string) => void;
  onPlaceColumn: (pt: Point) => void;
  onPlaceWindow: (pt: Point) => void;
  onPlaceDoor: (pt: Point) => void;
  onPlaceOpening: (pt: Point) => void; // ✅ إضافة دالة وضع الفتحة
  updateOpening: (id: string, patch: Partial<Opening>) => void; // ✅ إضافة دالة تحديث الفتحة
  onPlaceRegion: (pt: Point, type: RegionType) => void;
  onDeleteRegion: (id: string) => void;
  updateColumn: (id: string, patch: Partial<Column>) => void;
  updateWindow: (id: string, patch: Partial<Window>) => void;
  updateDoor: (id: string, patch: Partial<Door>) => void;
  onDeleteColumn: (id: string) => void;
  onDeleteWindow: (id: string) => void;
  onDeleteDoor: (id: string) => void;
  onDeleteOpening: (id: string) => void;
  onAddText: (position: Point, text: string) => void;
  onUpdateText: (id: string, patch: Partial<TextElement>) => void;
  onDeleteText: (id: string) => void;
  onCopyText: (text: TextElement) => void;
  onOffsetHostedElement: (
    type: 'window' | 'door' | 'opening',
    id: string,
    dx: number,
    dy: number,
    operation: 'copy' | 'move'
  ) => boolean;
  onCopyElementByOffset: (
    type:
      | 'column'
      | 'text'
      | 'stair'
      | 'stairElement'
      | 'dimension'
      | 'axis',
    id: string,
    dx: number,
    dy: number
  ) => boolean;
  clipFrame: ClipFrame | null;
  setClipFrame: (frame: ClipFrame | null) => void;
  planImage: PlanImage | null;
  setPlanImage: (img: PlanImage | null) => void;
  axes: Axis[];
  selectedAxisId: string | null;
  onUpdateAxis: (id: string, patch: Partial<Axis>) => void;
  onDeleteAxis: (id: string) => void;
  showGrid: boolean;
  onToggleGrid?:()=>void;
  axisBubbleSize: number;
  onCopyAxis: (id: string) => void;
  stairElements: StairElement[];
  selectedStairElementId: string | null;
  onUpdateStairElement: (id: string, patch: Partial<StairElement>) => void;
  onRotateStairElement: (id: string) => void;
  onDeleteStairElement: (id: string) => void;
  onCopyStairElement: (id: string) => void;
  stairElementEdit: any;
  // ✅ الأدوار
  activeFloor: number;
  maxFloor: number;
  showPreviousFloor: boolean;
  onSetActiveFloor: (floor: number) => void;
  onAddFloor: () => void;
  onCopyFloor: (count: number) => void;
  onDeleteFloor: (floor: number) => void;
  onTogglePreviousFloor: () => void;
  // ✅ ارتفاع الدور
  floorHeights: number[];
  onSetFloorHeight: (floor: number, height: number) => void;
  orthogonalMode?: boolean;
  onToggleOrthogonal?: () => void;
  snapIndicators?: SnapIndicators | null;
  setSnapIndicators?: (indicators: SnapIndicators | null) => void;
  // ✅ الأركان المقوسة
  roundCornerFirstWallId?: string | null;
  roundedCorners?: RoundedCorner[];
  pendingRoundedCorner?: {
    wallAId: string;
    wallBId: string;
    radius: number;
  } | null;
  onRoundCornerWallClick?: (wallId: string) => void;
  selectedRoundedCornerId?: string | null;
  onSelectRoundedCorner?: (id: string | null) => void;
  onUpdateRoundedCorner?: (id: string, radius: number) => void;
  onCommitRoundedCorner?: () => void;
  onDeleteRoundedCorner?: (id: string) => void;
  
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  
  // ✅ ربط الجدران (Contour)
  joinWallsPending?: string[];
  onJoinWallClick?: (wallId: string) => boolean;
  onContourSelect?: (contourId: string | null) => void;
  selectedContourId?: string | null;
  selectedContourWalls?: Wall[];
  selectedContourProps?: { perimeter: number; area: number; count: number } | null;
  onUnlinkContour?: (contourId: string) => void;
  contours?: { id: string; polygon: Point[] }[];
  onCurvedDimWallClick?: (wall: Wall) => void;
  fitRequest?: number;
balconyMode?: boolean;
balconyFloor?: number | null;
theme: ColorTheme;
}
export const CanvasContainer: React.FC<Props> = (props) => {
  // ✅ فلترة العناصر حسب الدور النشط
  const activeFloor = props.activeFloor ?? 0;
  const [darkCanvas,setDarkCanvas]=React.useState(()=>document.documentElement.dataset.editStudioTheme==='dark'||localStorage.getItem('edit-studio-appearance')==='dark');
  React.useEffect(()=>{
    const sync=()=>setDarkCanvas(document.documentElement.dataset.editStudioTheme==='dark');
    window.addEventListener('edit-studio-appearance-change',sync);
    return()=>window.removeEventListener('edit-studio-appearance-change',sync);
  },[]);
  const filteredColumns = React.useMemo(
    () => props.columns.filter(c => (c.floor ?? 0) === activeFloor),
    [props.columns, activeFloor]
  );
  const filteredWindows = React.useMemo(
    () => props.windows.filter(w => (w.floor ?? 0) === activeFloor),
    [props.windows, activeFloor]
  );
  const filteredDoors = React.useMemo(
    () => props.doors.filter(d => (d.floor ?? 0) === activeFloor),
    [props.doors, activeFloor]
  );
  // ✅ فلترة الفتحات
  const filteredOpenings = React.useMemo(
    () => (props.openings || []).filter(o => (o.floor ?? 0) === activeFloor),
    [props.openings, activeFloor]
  );
  const filteredTexts = React.useMemo(
    () => props.texts.filter(t => (t.floor ?? 0) === activeFloor),
    [props.texts, activeFloor]
  );
  const filteredDimensions = React.useMemo(
    () => props.dimensions.filter(d => (d.floor ?? 0) === activeFloor),
    [props.dimensions, activeFloor]
  );
  const filteredStairs = React.useMemo(
    () => props.stairs.filter(s => (s.floor ?? 0) === activeFloor),
    [props.stairs, activeFloor]
  );
  const filteredStairElements = React.useMemo(
    () => props.stairElements.filter(el => (el.floor ?? 0) === activeFloor),
    [props.stairElements, activeFloor]
  );
  const filteredAxes = React.useMemo(
    () => props.axes.filter(a => (a.floor ?? 0) === activeFloor),
    [props.axes, activeFloor]
  );
  // ✅ فلترة الجدران حسب الدور النشط (كل الأنواع)
  const filteredWalls = React.useMemo(
    () => props.walls.filter(w => (w.floor ?? 0) === activeFloor),
    [props.walls, activeFloor]
  );
  const setup = useCanvasSetup({
    ...props,
    walls: filteredWalls,
    columns: filteredColumns,
    windows: filteredWindows,
    doors: filteredDoors,
    openings: filteredOpenings,
    texts: filteredTexts,
    dimensions: filteredDimensions,
    stairs: filteredStairs,
    axes: filteredAxes,
    orthogonalMode: props.orthogonalMode,
    activeFloor,
  });
    // ✅ رفع الدقة الداخلية مؤقتاً عند تصدير PDF
  const [renderScale, setRenderScale] = useState(1);
  const [imageToolMode, setImageToolMode] = useState<null | 'calibrate' | 'trace' | 'boundary-select' | 'select-region'>(null);

// ✅ حالة جديدة: مستطيل التحديد (في إحداثيات العالم)
const [selectionBox, setSelectionBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
const selectionStartRef = React.useRef<Point | null>(null);
  const [calibrationPoints, setCalibrationPoints] = useState<Point[]>([]);
  const [boundaryTracePoints, setBoundaryTracePoints] = useState<Point[]>([]);
  const [vectorPreview, setVectorPreview] = useState<Point[][] | null>(null);
  const [selectedPreviewPathIds, setSelectedPreviewPathIds] = useState<Set<number>>(new Set());
  const [selectedRasterBoundaryPathIds, setSelectedRasterBoundaryPathIds] = useState<Set<string>>(new Set());
  const [extractingImageLines, setExtractingImageLines] = useState(false);
  const [calibratingImageScale, setCalibratingImageScale] = useState(false);
  // ✅ حالات حقل القياس الديناميكي
  const [isEditingLength, setIsEditingLength] = useState(false);
  const [editLengthValue, setEditLengthValue] = useState('');
  const [offsetOperation, setOffsetOperation] =
    useState<'copy' | 'move' | null>(null);
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      // عند بدء التصدير (detail=false) → scale = 3، عند الانتهاء → 1
      setRenderScale(detail === false ? 3 : 1);
    };
    window.addEventListener('pdf-export-grid', handler);
    return () => window.removeEventListener('pdf-export-grid', handler);
  }, []);
  // ✅ دالة تحديد الصورة عند النقر عليها
  const onImageSelect = React.useCallback((_id: string | null) => {
    if (props.layers.planImage && props.planImage && !props.planImage.isSelected) {
      props.setPlanImage({ ...props.planImage, isSelected: true });
    }
  }, [props]);
  useEffect(() => {
  if (!props.layers.planImage && props.planImage?.isSelected) {
    props.setPlanImage({
      ...props.planImage,
      isSelected: false
    });
  }
}, [props.layers.planImage, props.planImage?.isSelected]);

useEffect(() => {
  if (!props.layers.clipFrame) {
    setup.clipFrameEdit.deselect();
  }
}, [props.layers.clipFrame, setup.clipFrameEdit]);
  const events = useCanvasEvents({
    ...props,
    walls: filteredWalls,
    columns: filteredColumns,
    windows: filteredWindows,
    doors: filteredDoors,
    openings: filteredOpenings,
    onPlaceOpening: props.onPlaceOpening,
    texts: filteredTexts,
    dimensions: filteredDimensions,
    stairs: filteredStairs,
    axes: filteredAxes,
    stairElements: filteredStairElements,
    setup,
    planImage: props.planImage,
    onPlanImageChange: props.setPlanImage,
    onImageSelect,
    onRoundCornerWallClick: props.onRoundCornerWallClick,
    roundCornerFirstWallId: props.roundCornerFirstWallId,
    selectedRoundedCornerId: props.selectedRoundedCornerId,
    onSelectRoundedCorner: props.onSelectRoundedCorner,
    roundedCorners: props.roundedCorners,
    onJoinWallClick: props.onJoinWallClick,
    onContourSelect: props.onContourSelect,
    contours: props.contours,
  } as any);
  const { containerRef, size, view, drawing, edit, elementEdit, textEdit, selectedRegionId, setSelectedRegionId, selectedStairId, setSelectedStairId, showRightSidebar, showLeftSidebar, selectedType, deselectAll, reset } = setup;
  const pointFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return screenToWorld(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height, view.zoom, view.offsetX, view.offsetY);
  };
  const onDrawingStagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
  // ✅ الإضافة الجديدة: وضع تحديد المنطقة
  if (imageToolMode === 'select-region') {
    event.preventDefault();
    event.stopPropagation();
    const point = pointFromPointer(event);
    if (!point) return;
    selectionStartRef.current = point;
    setSelectionBox({ x: point.x, y: point.y, w: 0, h: 0 });
    return;
  }

  // 👇 السطر القديم (يبقى كما هو)
  if (!imageToolMode) { events.onPointerDown(event); return; }
    if (extractingImageLines || calibratingImageScale) return;
    if (event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    const point = pointFromPointer(event); if (!point) return;
    if (!props.planImage || !isPointOnPlanImage(point,props.planImage)) { studioNotify('انقر داخل صورة الأرض فقط.'); return; }
    if (imageToolMode === 'trace') {
      setBoundaryTracePoints(points => [...points, point]);
      return;
    }
    if (imageToolMode === 'boundary-select') {
      const imageId=props.planImage?.id;
      const candidates=filteredWalls.filter(w=>w.kind==='helper-line'&&w.rasterImageId===imageId&&w.rasterPathId);
      const tolerance=Math.max(.08,18/(PX_PER_METER*view.zoom));
      const nearest=candidates.map(w=>({wall:w,distance:distanceToSegment(point,w.start,w.end)})).filter(item=>item.distance<=tolerance).sort((a,b)=>a.distance-b.distance)[0];
      if(!nearest?.wall.rasterPathId){studioNotify('انقر على خط مستخرج قريب لتحديده كضلع أرض.');return;}
      const pathId=nearest.wall.rasterPathId;
      setSelectedRasterBoundaryPathIds(current=>{const next=new Set(current);if(next.has(pathId))next.delete(pathId);else next.add(pathId);return next;});
      return;
    }
    const image=props.planImage;
    setCalibratingImageScale(true);
    void (async () => {
      try {
        // ✅ 1. جمع المرشحين: فقط helper-lines من نفس الصورة
const tolerance = Math.max(.08, 20 / (PX_PER_METER * view.zoom));
const candidates = filteredWalls.filter(w =>
  w.rasterImageId === image.id &&
  !!w.rasterPathId &&
  w.kind === 'helper-line'
);

// ✅ 2. إيجاد المقطع الذي نقر عليه المستخدم
let clickedSeg: Wall | null = null;
let bestDist = Infinity;
for (const wall of candidates) {
  const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
  if (len < 0.01) continue; // تجاهل المقاطع التالفة فقط (وليس القصيرة)
  const d = distanceToSegment(point, wall.start, wall.end);
  if (d <= tolerance && d < bestDist) {
    bestDist = d;
    clickedSeg = wall;
  }
}

if (!clickedSeg) {
  setCalibrationPoints([]);
  setImageToolMode(null);
  studioNotify('لم أجد خطاً محاذياً لموضع النقر. انقر فوق منتصف أحد الخطوط.');
  return;
}

// ✅ 3. توسيع النقر إلى "سلسلة" من القطع المتصلة والمتوازية
//    (لأن الضلع الطويل قد يكون مقسماً إلى عدة قطع)
const chain: Wall[] = [clickedSeg];
let chainChanged = true;
while (chainChanged) {
  chainChanged = false;
  for (const wall of candidates) {
    if (chain.includes(wall)) continue;
    if (wall.rasterPathId !== clickedSeg.rasterPathId) continue;

    let canAttach = false;
    for (const g of chain) {
      // فحص التلاصق (المسافة بين أي طرفين < 5 سم)
      const adjacency = Math.min(
        Math.hypot(g.end.x - wall.start.x, g.end.y - wall.start.y),
        Math.hypot(g.end.x - wall.end.x, g.end.y - wall.end.y),
        Math.hypot(g.start.x - wall.start.x, g.start.y - wall.start.y),
        Math.hypot(g.start.x - wall.end.x, g.start.y - wall.end.y)
      );
      if (adjacency > 0.05) continue;

      // فحص التوازي (فرق الزاوية < 5.7°)
      const ang1 = Math.atan2(g.end.y - g.start.y, g.end.x - g.start.x);
      const ang2 = Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x);
      let diff = Math.abs(ang1 - ang2);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (Math.min(diff, Math.PI - diff) < 0.1) {
        canAttach = true;
        break;
      }
    }
    if (canAttach) {
      chain.push(wall);
      chainChanged = true;
    }
  }
}

// ✅ 4. إيجاد أقصى نقطتين على امتداد السلسلة (بداية ونهاية الخط البصري)
const dirX = clickedSeg.end.x - clickedSeg.start.x;
const dirY = clickedSeg.end.y - clickedSeg.start.y;
const dirLen = Math.hypot(dirX, dirY) || 1;
const ux = dirX / dirLen;
const uy = dirY / dirLen;

let minT = Infinity, maxT = -Infinity;
let startPt: Point = clickedSeg.start;
let endPt: Point = clickedSeg.end;
for (const seg of chain) {
  for (const p of [seg.start, seg.end]) {
    const t = p.x * ux + p.y * uy;
    if (t < minT) { minT = t; startPt = p; }
    if (t > maxT) { maxT = t; endPt = p; }
  }
}

const currentLength = Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y);
const endpoints: [Point, Point] = [startPt, endPt];
        setCalibrationPoints(endpoints);
        setImageToolMode(null);
        const values=await studioFields('معايرة مقياس الصورة',[
          {label:`الطول المكتشف للضلع (${currentLength.toFixed(3)} م)`,value:currentLength.toFixed(3)},
          {label:'الطول الحقيقي للضلع في الموقع (م)',value:''},
        ]);
        if(!values||!props.planImage)return;
        const actualLength=Number(values[1].replace(',','.'));
        if(!Number.isFinite(actualLength)||actualLength<=0){studioNotify('أدخل الطول الحقيقي للضلع رقماً أكبر من صفر.');return;}
        const factor=actualLength/currentLength;
        const currentImage=props.planImage;
        const anchor={x:(endpoints[0].x+endpoints[1].x)/2,y:(endpoints[0].y+endpoints[1].y)/2};
        const center={x:currentImage.x+currentImage.width/2,y:currentImage.y+currentImage.height/2};
        const width=currentImage.width*factor,height=currentImage.height*factor;
        const centerDeltaX=center.x-anchor.x,centerDeltaY=center.y-anchor.y;
        const scaledCenter={x:anchor.x+factor*centerDeltaX,y:anchor.y+factor*centerDeltaY};
        const scalePoint=(p:Point):Point=>({x:anchor.x+(p.x-anchor.x)*factor,y:anchor.y+(p.y-anchor.y)*factor});
        props.onBeginWallDragHistory();
        // ✅ استخدام filteredWalls بدلاً من props.walls
        props.onWallsChange(filteredWalls.map(w=>w.rasterImageId===currentImage.id?{...w,start:scalePoint(w.start),end:scalePoint(w.end)}:w));
        props.setPlanImage({...currentImage,x:scaledCenter.x-width/2,y:scaledCenter.y-height/2,width,height,scaleCalibrated:true});
        props.onEndWallDragHistory();
        setCalibrationPoints([]);
        studioNotify(`تمت معايرة الصورة. طول الضلع المحدد الآن ${actualLength.toFixed(2)} م.`);
      }catch(error){setImageToolMode(null);setCalibrationPoints([]);studioNotify(error instanceof Error?error.message:'تعذر اكتشاف الضلع لمعايرة الصورة.');}
      finally{setCalibratingImageScale(false);}
    })();
  };
    const startImageCalibration = () => {
    if (!props.planImage) return studioNotify('استورد صورة أولاً.');
    if (activeFloor !== 0) return studioNotify('انتقل إلى الدور الأرضي أولاً لمعايرة صورة الموقع.');
    if (!props.walls.some(w=>w.rasterImageId===props.planImage!.id&&w.rasterPathId)) return studioNotify('استخرج الخطوط واختر الخطوط المطلوبة أولاً، ثم عاير المقياس.');
    setVectorPreview(null); setCalibrationPoints([]); setBoundaryTracePoints([]); setImageToolMode('calibrate');
    studioNotify('انقر مرة واحدة على منتصف خط مستقيم أبقيته من المعاينة، ثم أدخل طوله الحقيقي.');
  };
  const startBoundaryTrace = () => {
    if (!props.planImage) return studioNotify('استورد صورة أولاً.');
    if (activeFloor !== 0) return studioNotify('انتقل إلى الدور الأرضي أولاً؛ حدود الأرض مرتبطة بهذا الدور.');
    setVectorPreview(null); setCalibrationPoints([]); setBoundaryTracePoints([]); setImageToolMode('trace');
    studioNotify('انقر زوايا حدود الأرض بالترتيب حول القطعة، ثم اعتمدها لإنتاج خطوط حدود قابلة للتحرير.');
  };
  const startRasterBoundarySelection = () => {
    const image=props.planImage;
    if(!image)return studioNotify('استورد صورة الأرض أولاً.');
    if(!image.scaleCalibrated)return studioNotify('عاير مقياس الصورة أولاً.');
    if(activeFloor!==0)return studioNotify('انتقل إلى الدور الأرضي أولاً؛ حدود الأرض مرتبطة بهذا الدور.');
    if(!props.walls.some(w=>w.kind==='helper-line'&&w.rasterImageId===image.id))return studioNotify('لا توجد خطوط مستخرجة من هذه الصورة.');
    setVectorPreview(null);setSelectedRasterBoundaryPathIds(new Set());setImageToolMode('boundary-select');
    studioNotify('اضغط على أضلاع حدود القطعة واحداً تلو الآخر؛ سيتم ربطها عند الاعتماد.');
  };
  // ✅ دالة جديدة: استخراج المنطقة المحددة بواسطة OpenCV
const extractSelectedRegion = async () => {
  if (!selectionBox || !props.planImage) return;

  // 1. تحميل الصورة للحصول على أبعادها الأصلية
  const img = new Image();
  img.src = props.planImage.url;
  await new Promise((resolve) => { img.onload = resolve; });

  // 2. تحويل إحداثيات الشاشة (العالم) إلى بكسلات في الصورة الأصلية
  const image = props.planImage;
  const rotation = image.rotation ?? 0;
  const cos = Math.cos(-rotation);
  const sin = Math.sin(-rotation);
  const centerX = image.x + image.width / 2;
  const centerY = image.y + image.height / 2;

  const toPixel = (wx: number, wy: number) => {
    const dx = wx - centerX;
    const dy = wy - centerY;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    return {
      px: (lx / image.width + 0.5) * img.naturalWidth,
      py: (ly / image.height + 0.5) * img.naturalHeight,
    };
  };

  const p1 = toPixel(selectionBox.x, selectionBox.y);
  const p2 = toPixel(selectionBox.x + selectionBox.w, selectionBox.y + selectionBox.h);

  const region = {
    x: Math.max(0, Math.min(p1.px, p2.px)),
    y: Math.max(0, Math.min(p1.py, p2.py)),
    width: Math.abs(p2.px - p1.px),
    height: Math.abs(p2.py - p1.py),
  };

  if (region.width < 20 || region.height < 20) {
    studioNotify('المنطقة المحددة صغيرة جداً، يرجى رسم مستطيل أكبر.');
    setSelectionBox(null);
    return;
  }

  setExtractingImageLines(true);
  
  try {
    // ✅ استدعاء خوارزمية OpenCV الخاصة بك مع تمرير المنطقة
    const extraction = await extractRasterLinePaths(image.url, { region });
    
    // 3. تحويل النقاط المستخرجة من بكسلات الصورة إلى إحداثيات العالم (المسقط)
    const paths = extraction.paths.map(path => path.map(p => {
      const localX = (p.x / img.naturalWidth - 0.5) * image.width;
      const localY = (p.y / img.naturalHeight - 0.5) * image.height;
      
      const wx = centerX + localX * Math.cos(rotation) - localY * Math.sin(rotation);
      const wy = centerY + localX * Math.sin(rotation) + localY * Math.cos(rotation);
      
      return { x: wx, y: wy };
    }));

    if (paths.length === 0) {
      studioNotify('لم يتم العثور على حدود مغلقة في المنطقة المحددة.');
      return;
    }

    setVectorPreview(paths);
    setSelectedPreviewPathIds(new Set([0])); 
    setImageToolMode(null); 
    studioNotify('تم استخراج حدود الأرض بنجاح. يمكنك الآن اعتمادها.');
  } catch (error) {
    studioNotify(error instanceof Error ? error.message : 'تعذر استخراج المنطقة المحددة.');
  } finally {
    setExtractingImageLines(false);
    setSelectionBox(null);
  }
};

const extractAllImageLines = async () => {
    const image=props.planImage;
    if(!image)return studioNotify('استورد صورة أولاً.');
    if(activeFloor!==0)return studioNotify('انتقل إلى الدور الأرضي أولاً لاستخراج خطوط الموقع.');
    if(props.walls.some(w=>w.rasterImageId===image.id&&w.rasterPathId))return studioNotify('خطوط هذه الصورة مستخرجة بالفعل. احذف خطوطها المساعدة أولاً إذا أردت استخراجها من جديد.');
    setExtractingImageLines(true);setVectorPreview(null);setImageToolMode(null);
    try{
      const extraction=await extractRasterLinePaths(image.url);
      const rotation=image.rotation??0,cos=Math.cos(rotation),sin=Math.sin(rotation);
      const centerX=image.x+image.width/2,centerY=image.y+image.height/2;
      const paths=extraction.paths.map(path=>path.map(pixel=>{
        const localX=(pixel.x/extraction.sourceWidth-.5)*image.width;
        const localY=(pixel.y/extraction.sourceHeight-.5)*image.height;
        return{x:centerX+cos*localX-sin*localY,y:centerY+sin*localX+cos*localY};
      }));
      if(!paths.length){studioNotify('لم تُكتشف خطوط طويلة واضحة. جرّب صورة أوضح أو ارفع دقتها.');return;}
      setVectorPreview(paths);
      setSelectedPreviewPathIds(new Set());
      const segmentCount=paths.reduce((sum,path)=>sum+Math.max(0,path.length-1),0);
      studioNotify(`تم استخراج ${paths.length} مساراً (${segmentCount} مقطعاً). لم يتم تحديد أي خط؛ اختر ما تريد الاحتفاظ به ثم اعتمده.`);
    }catch(error){studioNotify(error instanceof Error?error.message:'تعذر استخراج الخطوط من الصورة.');}
    finally{setExtractingImageLines(false);}
  };
  const acceptVectorPreview = () => {
    if(!vectorPreview?.length)return;
    if(!selectedPreviewPathIds.size)return studioNotify('حدد الخطوط التي تريد الاحتفاظ بها أولاً.');
    const lines:Wall[]=[];
    vectorPreview.forEach((path,pathIndex)=>{
      if(!selectedPreviewPathIds.has(pathIndex))return;
      const rasterPathId=crypto.randomUUID();
      for(let index=1;index<path.length&&lines.length<12000;index++){
        const start=path[index-1],end=path[index];
        if(Math.hypot(end.x-start.x,end.y-start.y)<.025)continue;
        lines.push({id:crypto.randomUUID(),start,end,thickness:.04,type:'interior',normalSign:1,lockDirection:false,lockLength:false,lockMove:false,kind:'helper-line',floor:0,rasterImageId:props.planImage?.id,rasterPathId});
      }
    });
    if(!lines.length)return studioNotify('لم تتبق مقاطع صالحة للاعتماد.');
    // ✅ استخدام filteredWalls بدلاً من props.walls
    props.onBeginWallDragHistory();props.onWallsChange([...filteredWalls,...lines]);props.onEndWallDragHistory();
    const kept=selectedPreviewPathIds.size,total=vectorPreview.length;
    setVectorPreview(null);setSelectedPreviewPathIds(new Set());
    studioNotify(`احتُفظ بـ ${kept} مساراً وحُذفت المسارات غير المحددة (${total-kept}) تلقائياً. الخطوط المساعدة لا تدخل في حساب الكميات.`);
  };
  const finishBoundaryTrace = () => {
    const points = boundaryTracePoints.filter((point,index) => index === 0 || Math.hypot(point.x-boundaryTracePoints[index-1].x,point.y-boundaryTracePoints[index-1].y) > .03);
    if (points.length < 3) return studioNotify('حدد ثلاث زوايا على الأقل لإغلاق حدود الأرض.');
    const boundaries: Wall[] = points.map((start,index) => ({
      id: crypto.randomUUID(), start, end: points[(index+1)%points.length], thickness: .12,
      type: 'exterior', normalSign: 1, lockDirection: false, lockLength: false, lockMove: false,
      kind: 'land-boundary', floor: 0,
    }));
    props.onBeginWallDragHistory();
    // ✅ استخدام filteredWalls بدلاً من props.walls
    props.onWallsChange([...filteredWalls,...boundaries]);
    props.onEndWallDragHistory();
    setBoundaryTracePoints([]); setImageToolMode(null);
    studioNotify(`تم إنشاء ${boundaries.length} ضلعاً لحدود الأرض. يمكنك تعديلها من أدوات الرسم.`);
  };
  const finishRasterBoundarySelection = () => {
    const image=props.planImage;
    if(!image||!selectedRasterBoundaryPathIds.size)return studioNotify('حدد أضلاع حدود الأرض أولاً.');
    const selected=filteredWalls.filter(w=>w.kind==='helper-line'&&w.rasterImageId===image.id&&w.rasterPathId&&selectedRasterBoundaryPathIds.has(w.rasterPathId));
    if(selected.length<3)return studioNotify('يلزم اختيار ثلاثة أضلاع مستقيمة على الأقل لتكوين مضلع.');
    type Node={x:number;y:number;count:number};
    const tolerance=Math.max(.08,Math.min(.25,Math.min(image.width,image.height)*.015)),grid=new Map<string,Node[]>();
    const bucketKey=(x:number,y:number)=>`${Math.floor(x/tolerance)},${Math.floor(y/tolerance)}`;
    const getNode=(point:Point):Node=>{
      const cellX=Math.floor(point.x/tolerance),cellY=Math.floor(point.y/tolerance);
      let nearest:Node|null=null,best=tolerance;
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const node of grid.get(`${cellX+dx},${cellY+dy}`)??[]){
        const distance=Math.hypot(point.x-node.x,point.y-node.y);
        if(distance<best){nearest=node;best=distance;}
      }
      if(nearest){nearest.x=(nearest.x*nearest.count+point.x)/(nearest.count+1);nearest.y=(nearest.y*nearest.count+point.y)/(nearest.count+1);nearest.count++;return nearest;}
      const node={x:point.x,y:point.y,count:1},key=bucketKey(node.x,node.y),bucket=grid.get(key)??[];bucket.push(node);grid.set(key,bucket);return node;
    };
    const snapped=selected.map(w=>({wall:w,start:getNode(w.start),end:getNode(w.end)}));
    const contourId=crypto.randomUUID();
    const boundaries=snapped.map(({wall,start,end})=>({...wall,start:{x:start.x,y:start.y},end:{x:end.x,y:end.y},thickness:.05,type:'exterior' as const,kind:'land-boundary' as const,contourId,contourLockMove:false}));
    const measurements=computeContourProps(boundaries);
    if(!measurements.areaValid||measurements.polygon.length<3){
      return studioNotify(measurements.areaReason||'الأضلاع المختارة لا تكوّن مضلعاً مغلقاً. راجع اتصال الزوايا ثم حاول مجدداً.');
    }
    const replacements=new Map(boundaries.map(w=>[w.id,w]));
    props.onBeginWallDragHistory();
    // ✅ استخدام filteredWalls بدلاً من props.walls
    props.onWallsChange(filteredWalls.map(w=>replacements.get(w.id)??w));
    props.onEndWallDragHistory();
    props.onContourSelect?.(contourId);
    setSelectedRasterBoundaryPathIds(new Set());setImageToolMode(null);
    studioNotify(`تم ربط ${boundaries.length} ضلعاً بحدود الأرض. المساحة ${measurements.area.toFixed(2)} م² والمحيط ${measurements.perimeter.toFixed(2)} م.`);
  };
    const fittedRequest = React.useRef<number | undefined>(undefined);
  React.useEffect(() => {
    if (!size.w || !size.h || fittedRequest.current === props.fitRequest) return;
    fittedRequest.current = props.fitRequest;
    const points = props.walls.filter(w => (w.floor ?? 0) === activeFloor).flatMap(w => [w.start, w.end]);
    const minX = points.length ? Math.min(...points.map(p => p.x)) : -10;
    const maxX = points.length ? Math.max(...points.map(p => p.x)) : 10;
    const minY = points.length ? Math.min(...points.map(p => p.y)) : -10;
    const maxY = points.length ? Math.max(...points.map(p => p.y)) : 10;
    const margin = points.length ? 0.85 : 1;
    const zoom = Math.min(3, Math.max(0.05, margin * Math.min(size.w / (100 * Math.max(1, maxX-minX)), size.h / (100 * Math.max(1, maxY-minY)))));
    setup.setView({zoom, offsetX: -(minX+maxX)/2, offsetY: -(minY+maxY)/2});
  }, [props.fitRequest, size.w, size.h, props.walls, activeFloor, setup.setView]);
  const moveSelectedByOffset = (dx: number, dy: number): boolean => {
    const shift = (p: Point): Point => ({
      x: p.x + dx,
      y: p.y + dy,
    });
    switch (selectedType) {
      case 'wall':
        edit.moveSelectedBy(dx, dy);
        return true;
      case 'column': {
        if (elementEdit.selected?.type !== 'column') return false;
        const column = filteredColumns.find(
          c => c.id === elementEdit.selected.id
        );
        if (!column) return false;
        props.updateColumn(column.id, {
          position: shift(column.position),
          ...(column.center
            ? { center: shift(column.center) }
            : {}),
        });
        return true;
      }
      case 'text': {
        const id = textEdit.selectedTextId;
        const text = filteredTexts.find(t => t.id === id);
        if (!text) return false;
        props.onUpdateText(text.id, {
          position: shift(text.position),
        });
        return true;
      }
      case 'stair': {
        const stair = filteredStairs.find(
          s => s.id === selectedStairId
        );
        if (!stair) return false;
        props.onUpdateStair(stair.id, {
          center: shift(stair.center),
          polygon: stair.polygon.map(shift),
        });
        return true;
      }
      case 'stairElement': {
        const id = props.selectedStairElementId;
        const element = filteredStairElements.find(
          el => el.id === id
        );
        if (!element) return false;
        if (element.locked) return false;
        props.onUpdateStairElement(element.id, {
          position: shift(element.position),
        });
        return true;
      }
      case 'dimension': {
        const id = setup.dimensionEdit.selectedDimId;
        const dimension = filteredDimensions.find(
          d => d.id === id
        );
        if (!dimension) return false;
        props.onDimensionsChange(
          filteredDimensions.map(d =>
            d.id === dimension.id
              ? {
                  ...d,
                  start: shift(d.start),
                  end: shift(d.end),
                  ...(d.curveCenter
                    ? { curveCenter: shift(d.curveCenter) }
                    : {}),
                }
              : d
          )
        );
        return true;
      }
      case 'axis': {
        const id = setup.axisEdit.selectedAxisId;
        const axis = filteredAxes.find(a => a.id === id);
        if (!axis) return false;
        props.onUpdateAxis(axis.id, {
          position: axis.position +
            (axis.type === 'vertical' ? dx : dy),
          center: axis.center +
            (axis.type === 'vertical' ? dy : dx),
        });
        return true;
      }
      case 'window':
      case 'door':
      case 'opening': {
        const selected = elementEdit.selected;
        if (!selected || selected.type !== selectedType) {
          return false;
        }
        return props.onOffsetHostedElement(
          selected.type,
          selected.id,
          dx,
          dy,
          'move'
        );
      }
      default:
        return false;
    }
  };
  const copySelectedByOffset = (
  dx: number,
  dy: number
): boolean => {
  switch (selectedType) {
    case 'wall':
      edit.copySelected(dx, dy);
      return true;
    case 'column':
      return elementEdit.selected?.type === 'column'
        ? props.onCopyElementByOffset(
            'column', elementEdit.selected.id, dx, dy
          )
        : false;
    case 'text':
      return textEdit.selectedTextId
        ? props.onCopyElementByOffset(
            'text', textEdit.selectedTextId, dx, dy
          )
        : false;
    case 'stair':
      return selectedStairId
        ? props.onCopyElementByOffset(
            'stair', selectedStairId, dx, dy
          )
        : false;
    case 'stairElement':
      return props.selectedStairElementId
        ? props.onCopyElementByOffset(
            'stairElement',
            props.selectedStairElementId,
            dx,
            dy
          )
        : false;
    case 'dimension':
      return setup.dimensionEdit.selectedDimId
        ? props.onCopyElementByOffset(
            'dimension',
            setup.dimensionEdit.selectedDimId,
            dx,
            dy
          )
        : false;
    case 'axis':
      return setup.axisEdit.selectedAxisId
        ? props.onCopyElementByOffset(
            'axis',
            setup.axisEdit.selectedAxisId,
            dx,
            dy
          )
        : false;
    case 'window':
    case 'door':
    case 'opening': {
      const selected = elementEdit.selected;
      if (!selected || selected.type !== selectedType) {
        return false;
      }
      return props.onOffsetHostedElement(
        selected.type,
        selected.id,
        dx,
        dy,
        'copy'
      );
    }
    default:
      return false;
  }
};
// ==========================================
// تجهيز مساحة رسم مستقلة لتصدير PDF
// ==========================================
const [pdfRender, setPdfRender] =
  React.useState<PDFRenderRequest | null>(null);
const pdfStageRef =
  React.useRef<HTMLDivElement>(null);
React.useEffect(() => {
  const onRequest = (event: Event) => {
    const request = (
      event as CustomEvent<PDFRenderRequest>
    ).detail;
    if (!request) return;
    // الاستجابة لطلب تصدير مساحة الرسم الحالية فقط.
    if (request.stage !== containerRef.current) return;
    setPdfRender(request);
  };
  const onRelease = (event: Event) => {
    const detail = (
      event as CustomEvent<{ requestId: string }>
    ).detail;
    setPdfRender(current =>
      current?.requestId === detail?.requestId
        ? null
        : current
    );
  };
  window.addEventListener(
    'pdf-export-render-request',
    onRequest
  );
  window.addEventListener(
    'pdf-export-render-release',
    onRelease
  );
  return () => {
    window.removeEventListener(
      'pdf-export-render-request',
      onRequest
    );
    window.removeEventListener(
      'pdf-export-render-release',
      onRelease
    );
  };
}, [containerRef]);
React.useEffect(() => {
  if (!pdfRender) return;
  let frame1 = 0;
  let frame2 = 0;
  frame1 = requestAnimationFrame(() => {
    frame2 = requestAnimationFrame(() => {
      if (!pdfStageRef.current) return;
      window.dispatchEvent(
        new CustomEvent('pdf-export-render-ready', {
          detail: {
            requestId: pdfRender.requestId,
            stage: pdfStageRef.current
          }
        })
      );
    });
  });
  return () => {
    cancelAnimationFrame(frame1);
    cancelAnimationFrame(frame2);
  };
}, [pdfRender]);
// ✅ كشف قرب نهاية الجدار قيد الرسم/التعديل من جدار آخر → عرض العدسة
const loupeTarget = React.useMemo(() => {
  const THRESHOLD = 1.0; // متر — المسافة التي تُظهر العدسة عند الاقتراب من جدار آخر
  // --- حالة الرسم ---
if (drawing.isDrawing && drawing.tempEnd) {
  const t = drawing.tempEnd;
  // ✅ للخطوط المساعدة وحدود الأرض: اقبل جميع أنواع الجدران كأهداف
  // ✅ للجدران العادية: اقبل الجدران العادية فقط (السلوك الحالي)
  const isHelperOrBoundary =
    props.drawingType === 'helper-line' ||
    props.drawingType === 'land-boundary';

  let best: { pt: Point; dist: number } | null = null;
  for (const w of filteredWalls) {
    // في وضع رسم الخطوط المساعدة/حدود الأرض: لا نستثني أي نوع
    // في وضع رسم الجدران: نستثني كل ما ليس جداراً عادياً
    if (!isHelperOrBoundary && w.kind && w.kind !== 'wall') continue;
    for (const ep of [w.start, w.end]) {
      const d = Math.hypot(t.x - ep.x, t.y - ep.y);
      if (d < THRESHOLD && (!best || d < best.dist)) {
        best = { pt: ep, dist: d };
      }
    }
    // أيضاً: المسافة من خط الجدار نفسه (وليس فقط الأطراف)
    const cp = closestPointOnSegment(t, w.start, w.end);
    const dLine = Math.hypot(t.x - cp.x, t.y - cp.y);
    if (dLine < THRESHOLD && (!best || dLine < best.dist)) {
      best = { pt: cp, dist: dLine };
    }
  }
  return best;
}
  // --- حالة تعديل جدار (سحب طرف أو تحريك) ---
  if (edit.isEditing && edit.editType !== 'none' && edit.selectedWall) {
    const sel = edit.selectedWall;
    // النقطة المتحركة هي الطرف الذي يتم سحبه
    const movingPt = edit.editType === 'extendStart' ? sel.start : edit.editType === 'extendEnd' ? sel.end : null;
    if (!movingPt) return null;
    let best: { pt: Point; dist: number } | null = null;
    for (const w of filteredWalls) {
      
      if (w.id === sel.id) continue; // تخطّي الجدار نفسه
      for (const ep of [w.start, w.end]) {
        const d = Math.hypot(movingPt.x - ep.x, movingPt.y - ep.y);
        if (d < THRESHOLD && (!best || d < best.dist)) {
          best = { pt: ep, dist: d };
        }
      }
      const cp = closestPointOnSegment(movingPt, w.start, w.end);
      const dLine = Math.hypot(movingPt.x - cp.x, movingPt.y - cp.y);
      if (dLine < THRESHOLD && (!best || dLine < best.dist)) {
        best = { pt: cp, dist: dLine };
      }
    }
    return best;
  }
  return null;
}, [drawing.isDrawing, drawing.tempEnd, filteredWalls, edit.isEditing, edit.editType, edit.selectedWall, props.drawingType]);
const loupeWorldPt = drawing.isDrawing
  ? drawing.tempEnd
  : (edit.isEditing && edit.selectedWall
      ? (edit.editType === 'extendStart' ? edit.selectedWall.start : edit.selectedWall.end)
      : null);
const loupeTempWall: {
  start: Point;
  end: Point;
  thickness?: number;
  normalSign?: 1 | -1;
  curveRadius?: number;
  curveSide?: 1 | -1;
} | null =
  drawing.isDrawing && drawing.tempStart && drawing.tempEnd
    ? {
        start: drawing.tempStart,
        end: drawing.tempEnd,
        // ✅ السماكة الفعلية من نفس دالة useDrawing التي تحدد جدار الحفظ
        thickness: props.drawingType ? getThickness(props.drawingType) : 0.3,
        normalSign: 1,
        curveRadius: drawing.curveRadius || undefined,
        curveSide: 1,
      }
    : (edit.isEditing && edit.selectedWall
        ? {
            start: edit.selectedWall.start,
            end: edit.selectedWall.end,
            thickness: edit.selectedWall.thickness,
            normalSign: edit.selectedWall.normalSign,
            curveRadius: edit.selectedWall.curveRadius,
            curveSide: edit.selectedWall.curveSide,
          }
        : null);
const toolActive = [
  'drawing',
  'column',
  'window',
  'door',
  'opening',
  'kitchen',
  'bathroom',
  'room',
  'hall',
  'text',
  'stair',
  'dimension',
  'curved-dimension',
].includes(props.mode);
const curvedWallChord = (drawing.tempStart && drawing.tempEnd)
  ? Math.hypot(drawing.tempEnd.x - drawing.tempStart.x, drawing.tempEnd.y - drawing.tempStart.y)
  : 0;
const curvedWallMinRadius = curvedWallChord / 2 + 0.01;
  
const previousClipId = useRef<string | null>(null);

useEffect(() => {
  const id = props.clipFrame?.id ?? null;

  if (id && props.layers.clipFrame && id !== previousClipId.current) {
    setup.clipFrameEdit.select(
      id,
      {
        x: props.clipFrame!.x,
        y: props.clipFrame!.y
      },
      null
    );
  } else if (!id && previousClipId.current) {
    setup.clipFrameEdit.deselect();
  }

  previousClipId.current = id;
}, [props.clipFrame?.id, props.layers.clipFrame]);
  
    return (
    <div className="studio-canvas-container">
      {offsetOperation && (
        <OffsetDialog
          operation={offsetOperation}
          onCancel={() => setOffsetOperation(null)}
          onConfirm={(dx, dy) => {
            if (offsetOperation === 'copy') {
              const copied = copySelectedByOffset(dx, dy);
              if (copied) {
                setOffsetOperation(null);
              } else {
                studioNotify(
                  'تعذر نسخ العنصر المحدد. تحقق من نوع العنصر وارتباطاته.'
                );
              }
              return;
            }
            const moved = moveSelectedByOffset(dx, dy);
            if (moved) {
              setOffsetOperation(null);
            } else {
              studioNotify(
                'التحريك بالمسافة غير متاح لهذا العنصر حالياً.'
              );
            }
          }}
        />
      )}
      {drawing.awaitingCurveRadius && (
        <CurvedWallDialog
          initialRadius={drawing.curveRadius}
          minRadius={curvedWallMinRadius}
          wallStart={drawing.tempStart!}
          wallEnd={drawing.tempEnd!}
          onRadiusChange={drawing.updateCurveRadius}
          onConfirm={drawing.confirmCurvedWallRadius}
          onCancel={drawing.cancelCurveRadius}
        />
      )}
      
{toolActive && (

<div
  className="studio-tool-overlay"
  style={{
    position: 'absolute',
    top: 4,
    right: 48,
    zIndex: 150,
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: 7,
    padding: '4px 5px',
    maxWidth: 'calc(100% - 40px)',
    boxSizing: 'border-box',
    pointerEvents: 'auto',
  }}
>

    
        
          <button onClick={() => { drawing.cancel(); props.onModeChange('view'); props.onCancelTool(); }} style={{ padding: '8px 14px', borderRadius: 8, border: '2px solid #f44', background: '#f44', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 14, boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }}>✖ إلغاء الأداة</button>
          {drawing.lastWallId && props.mode === 'drawing' && (() => {
            // ✅ حساب الطول الحي (المسافة بين tempStart و tempEnd)
            const liveLength = (drawing.tempStart && drawing.tempEnd)
              ? Math.hypot(drawing.tempEnd.x - drawing.tempStart.x, drawing.tempEnd.y - drawing.tempStart.y)
              : 0;
            const dynamicDisplay = isEditingLength
              ? editLengthValue
              : (liveLength > 0.01 ? liveLength.toFixed(2) : '');
            return (
              <input
                type="text"
                inputMode="decimal"
                dir="ltr"
                placeholder="القياس الديناميكي"
                value={dynamicDisplay}
                onChange={(e) => {
                  setIsEditingLength(true);
                  setEditLengthValue(e.target.value);
                }}
                onFocus={(e) => {
                  const target = e.currentTarget;
                  setEditLengthValue(target.value);
                  setIsEditingLength(true);
                  setTimeout(() => target.select(), 0);
                }}
                onBlur={() => {
                  setIsEditingLength(false);
                  setEditLengthValue('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const raw = e.currentTarget.value.replace(',', '.');
                    const val = parseFloat(raw);
                    if (!isNaN(val) && val > 0.01) {
                      const wall = props.walls.find(w => w.id === drawing.lastWallId);
                      if (wall) {
                        const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
                        if (len > 0) {
                          const dirX = (wall.end.x - wall.start.x) / len;
                          const dirY = (wall.end.y - wall.start.y) / len;
                          const newEnd = { x: wall.start.x + dirX * val, y: wall.start.y + dirY * val };
                          // ✅ استخدام filteredWalls بدلاً من props.walls
                          props.onWallsChange(filteredWalls.map(w => w.id === wall.id ? { ...w, end: newEnd } : w));
                          drawing.updateLastWallEnd(newEnd);
                        }
                      }
                    }
                    setIsEditingLength(false);
                    setEditLengthValue('');
                    e.currentTarget.blur();
                  }
                }}
                style={{
                  width: '130px',
                  padding: '8px',
                  borderRadius: 8,
                  border: '2px solid #06f',
                  fontSize: 14,
                  textAlign: 'center',
                  direction: 'ltr',
                }}
              />
            );
          })()}
        </div>
      )}
            {loupeTarget && loupeWorldPt && loupeTempWall && (
        <div style={{ position: 'absolute', top: 4, left: 8, zIndex: 200, pointerEvents: 'none' }}>
          <DrawingLoupe
  worldPt={loupeWorldPt}
  walls={filteredWalls}
  tempWall={loupeTempWall}
  // ✅ استثناء الجدار المحدد فقط أثناء التعديل (ليس أثناء الرسم)
  excludeWallId={edit.isEditing ? edit.selectedWallId : null}
/>
        </div>
      )}
      {!props.frozen && edit.selectedWallId && edit.selectedWall && (
        <FloatingProperties title="الجدار" identity={`wall-${edit.selectedWallId}`}>
          <WallProperties
            wall={edit.selectedWall}
            onChangeLength={edit.changeLength}
            onChangeRadius={edit.changeRadius}
            onFlipCurveSide={edit.flipCurveSide}
            onChangeHeight={(h) => {
  if (!edit.selectedWallId) return;
  props.onWallsChange(filteredWalls.map(w =>
    w.id === edit.selectedWallId ? { ...w, height: h } : w
  ));
}}
onChangeBaseElevation={(e) => {
  if (!edit.selectedWallId) return;
  props.onWallsChange(filteredWalls.map(w =>
    w.id === edit.selectedWallId ? { ...w, baseElevation: e } : w
  ));
}}
            onChangeThickness={edit.changeThickness}
            contourWalls={
              edit.selectedWall.contourId ? props.selectedContourWalls : undefined
            }
            contourPerimeter={
              edit.selectedWall.contourId ? props.selectedContourProps?.perimeter : undefined
            }
            contourArea={
              edit.selectedWall.contourId ? props.selectedContourProps?.area : undefined
            }
            onUnlinkContour={
              edit.selectedWall.contourId && props.onUnlinkContour
                ? () => props.onUnlinkContour!(edit.selectedWall!.contourId!)
                : undefined
            }
          />
        </FloatingProperties>
      )}
      {elementEdit.selected && (
        <FloatingProperties title="العنصر" identity={`element-${JSON.stringify(elementEdit.selected)}`}>
          <ElementProperties
            selected={elementEdit.selected}
            columns={props.columns}
            windows={props.windows}
            doors={props.doors}
            openings={props.openings}
            walls={props.walls}
            updateColumn={props.updateColumn}
            updateWindow={props.updateWindow}
            updateDoor={props.updateDoor}
            updateOpening={props.updateOpening}
          />
        </FloatingProperties>
      )}
      {selectedStairId && (
        <FloatingProperties title="السلم" identity={`stair-${selectedStairId}`}><StairProperties stair={props.stairs.find(s => s.id === selectedStairId) ?? null} onChangeWidth={(w) => { const s = props.stairs.find(s => s.id === selectedStairId); if (s) props.onUpdateStair(selectedStairId, rebuildStairPolygon({ ...s, width: w })); }} onChangeTotalLength={(l) => { const s = props.stairs.find(s => s.id === selectedStairId); if (s) props.onUpdateStair(selectedStairId, rebuildStairPolygon({ ...s, totalLength: l })); }} onChangeLandingLength={(l) => props.onUpdateStair(selectedStairId, { landingLength: l })} onChangeTreadDepth={(d) => props.onUpdateStair(selectedStairId, { treadDepth: d })} onChangeRiserHeight={(h) => props.onUpdateStair(selectedStairId, { riserHeight: h })} onRotate={() => { const s = props.stairs.find(s => s.id === selectedStairId); if (s) { props.onUpdateStair(selectedStairId, rebuildStairPolygon({ ...s, rotation: (s.rotation || 0) + Math.PI / 2 })); } }} /></FloatingProperties>
      )}
      {setup.axisEdit.selectedAxisId && (
        <FloatingProperties title="المحور" identity={`axis-${setup.axisEdit.selectedAxisId}`}><AxisProperties
          axis={props.axes.find(a => a.id === setup.axisEdit.selectedAxisId) ?? null}
          onChangeLength={(len) => props.onUpdateAxis(setup.axisEdit.selectedAxisId!, { length: len })}
          onChangeOffset={(off) => props.onUpdateAxis(setup.axisEdit.selectedAxisId!, { offset: off })}
        /></FloatingProperties>
      )}
      {props.selectedStairElementId && (
        <FloatingProperties title="عنصر السلم" identity={`stair-element-${props.selectedStairElementId}`}><StairElementProperties
          element={props.stairElements.find(el => el.id === props.selectedStairElementId) ?? null}
          onUpdate={props.onUpdateStairElement}
          onRotate={props.onRotateStairElement}
          onDelete={props.onDeleteStairElement}
        /></FloatingProperties>
      )}
      {props.selectedRoundedCornerId && props.roundedCorners && (() => {
        const rc = props.roundedCorners.find(c => c.id === props.selectedRoundedCornerId);
        if (!rc) return null;
        return (
          <FloatingProperties title="الزاوية المقوسة" identity={`corner-${rc.id}`}><RoundedCornerProperties
            corner={rc}
            walls={props.walls}
            onUpdate={props.onUpdateRoundedCorner!}
            onCommit={props.onCommitRoundedCorner!}
            onDelete={props.onDeleteRoundedCorner!}
            onDeselect={() => props.onSelectRoundedCorner!(null)}
          /></FloatingProperties>
        );
      })()}
      
{props.clipFrame &&
  props.layers.clipFrame &&
  setup.clipFrameEdit.selectedClipFrameId === props.clipFrame.id && (
  
    <div
      className="studio-object-actions"
      dir="rtl"
      onPointerDown={e => e.stopPropagation()}
      onPointerUp={e => e.stopPropagation()}
    >
      <strong>الكليشة</strong>

      <button
        type="button"
        onClick={() =>
          props.setClipFrame({
            ...props.clipFrame!,
            locked: !props.clipFrame!.locked
          })
        }
      >
        {props.clipFrame.locked ? '🔓 فك القفل' : '🔒 قفل'}
      </button>

      <button
        type="button"
        className="is-danger"
        onClick={async () => {
          if (await studioConfirm('حذف الكليشة؟')) {
            setup.clipFrameEdit.deselect();
            props.setClipFrame(null);
          }
        }}
      >
        🗑 حذف
      </button>

      <button
        type="button"
        onClick={() => setup.clipFrameEdit.deselect()}
      >
        ✕ إلغاء التحديد
      </button>
    </div>
  )}
      
      <div className="studio-canvas-workspace">
        {/* ✅ أزرار التحكم بالصورة المستوردة (تظهر عند التحديد) */}
        {props.layers.planImage && props.planImage?.isSelected && (
          <div
            style={{
              position: 'absolute',
              top: 8,
              left: 8,
              right: 8,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 6,
              zIndex: 200,
              maxWidth: 'calc(100% - 16px)',
              maxHeight: '35vh',
              overflowY: 'auto',
              alignContent: 'flex-start',
              boxSizing: 'border-box',
            }}
            onPointerDown={e => e.stopPropagation()}
            onPointerUp={e => e.stopPropagation()}
          >
            <button 
  type="button" 
  onClick={() => { 
    setImageToolMode('select-region'); 
    setVectorPreview(null); 
    setSelectionBox(null);
  }} 
  style={{
    padding:'8px 10px', 
    borderRadius:8, 
    border:'1px solid #0ea5e9', 
    background: imageToolMode === 'select-region' ? '#0ea5e9' : '#10283d', 
    color:'#fff', 
    fontWeight:700
  }}
>
  📐 تحديد منطقة الأرض
</button>
            <button type="button" onClick={()=>void extractAllImageLines()} disabled={extractingImageLines} style={{padding:'8px 10px',borderRadius:8,border:'1px solid #c89cff',background:'#30204a',color:'#edddff',fontWeight:700,opacity:extractingImageLines ? .6 : 1}}>{extractingImageLines?'جارٍ استخراج الخطوط…':'✳ استخراج الخطوط'}</button>
            <button type="button" onClick={startImageCalibration} style={{padding:'8px 10px',borderRadius:8,border:'1px solid #22d3ee',background:'#10283d',color:'#67e8f9',fontWeight:700}}>📏 معايرة المقياس</button>
            <button type="button" onClick={startRasterBoundarySelection} disabled={!props.planImage.scaleCalibrated} style={{padding:'8px 10px',borderRadius:8,border:'1px solid #79c89c',background:'#173a31',color:'#c9f7d8',fontWeight:700,opacity:props.planImage.scaleCalibrated?1:.55}}>⬡ اختيار أضلاع الأرض</button>
            <button type="button" onClick={startBoundaryTrace} style={{padding:'8px 10px',borderRadius:8,border:'1px solid #79c89c',background:'#173a31',color:'#c9f7d8',fontWeight:700}}>⬡ رسم الحدود يدوياً</button>
            <button
              onClick={() => {
                const currentRotation = props.planImage!.rotation || 0;
                const newRotation = (currentRotation + Math.PI / 2) % (Math.PI * 2);
                
if (!props.planImage!.locked) {
  props.setPlanImage({
    ...props.planImage!,
    rotation: newRotation
  });
}
                
              }}
              style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #22d3ee', background: '#10283d', color: '#67e8f9', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}
            >🔄 تدوير 90°</button>
            

<button
  type="button"
  onClick={() =>
    props.setPlanImage({
      ...props.planImage!,
      locked: !props.planImage!.locked
    })
  }
  style={{
    padding: '8px 12px',
    borderRadius: 8,
    border: '1px solid #22d3ee',
    background: props.planImage.locked
      ? '#134e4a'
      : '#10283d',
    color: '#67e8f9',
    cursor: 'pointer',
    fontWeight: 700,
    fontSize: 13
  }}
>
  {props.planImage.locked ? '🔓 فك القفل' : '🔒 قفل'}
</button>
            
    
            <button
              onClick={async () => {
                if (await studioConfirm('حذف الصورة المستوردة؟')) {
                  props.setPlanImage(null);
                }
              }}
              style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #ef4444', background: '#3b1725', color: '#fca5a5', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}
            >🗑️ حذف الصورة</button>
            <button
              onClick={() => {
                props.setPlanImage({ ...props.planImage!, isSelected: false });
              }}
              style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #334155', background: '#17263a', color: '#e2e8f0', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}
            >✖</button>
          </div>
        )}
        <CanvasSidebars
          showRightSidebar={showRightSidebar}
          showFloorsPanel={props.showFloorsPanel}
          showLeftSidebar={showLeftSidebar}
          lockOptions={{ direction: edit.lockOptions.direction, length: edit.lockOptions.length, move: edit.lockOptions.move }}
          onToggleLockDirection={edit.toggleLockDirection}
          onToggleLockLength={edit.toggleLockLength}
          onToggleLockMove={edit.toggleLockMove}
          onDeleteWall={edit.deleteSelected}
          onCopyWall={() => setOffsetOperation('copy')}
          onMoveWall={() => setOffsetOperation('move')}
          onCopySelected={() => setOffsetOperation('copy')}
          onMoveSelected={() => setOffsetOperation('move')}
          onDeleteColumn={() => props.onDeleteColumn(elementEdit.selected?.id ?? '')}
          onDeleteWindow={() => props.onDeleteWindow(elementEdit.selected?.id ?? '')}
          onDeleteDoor={() => props.onDeleteDoor(elementEdit.selected?.id ?? '')}
          onDeleteDimension={setup.dimensionEdit.deleteSelected}
          onCopyText={() => { const t = props.texts.find(x => x.id === textEdit.selectedTextId); if (t) props.onCopyText(t); }}
          onDeleteText={() => { if (textEdit.selectedTextId) props.onDeleteText(textEdit.selectedTextId); textEdit.deselect(); }}
          onDeleteRegion={() => { if (selectedRegionId) props.onDeleteRegion(selectedRegionId); setSelectedRegionId(null); }}
          onDeleteOpening={() => { if (elementEdit.selected?.id) props.onDeleteOpening(elementEdit.selected.id); elementEdit.deselect(); }}
          onDeleteStair={() => { if (selectedStairId) props.onDeleteStair(selectedStairId); setSelectedStairId(null); }}
          onDeleteStairElement={() => { if (props.selectedStairElementId) props.onDeleteStairElement(props.selectedStairElementId); props.stairElementEdit.deselect(); }}
          onCopyStairElement={() => { if (props.selectedStairElementId) props.onCopyStairElement(props.selectedStairElementId); }}
          onDeleteAxis={() => { if (setup.axisEdit.selectedAxisId) props.onDeleteAxis(setup.axisEdit.selectedAxisId); setup.axisEdit.deselect(); }}
          onDeselectAll={() => { deselectAll(); props.onContourSelect?.(null); }}
          selectedType={selectedType === 'northArrow' || selectedType === 'clipFrame' ? null : selectedType}
          onCopyAxis={() => { if (setup.axisEdit.selectedAxisId) props.onCopyAxis(setup.axisEdit.selectedAxisId); }}
          activeFloor={props.activeFloor}
          maxFloor={props.maxFloor}
          showPreviousFloor={props.showPreviousFloor}
          onSetActiveFloor={props.onSetActiveFloor}
          onAddFloor={props.onAddFloor}
          onCopyFloor={props.onCopyFloor}
          onDeleteFloor={props.onDeleteFloor}
          onTogglePreviousFloor={props.onTogglePreviousFloor}
          floorHeights={props.floorHeights}
          onSetFloorHeight={props.onSetFloorHeight}
        />
        <div 
  ref={containerRef} 
  data-floor-plan-stage="true" 
  data-zoom={view.zoom} 
  data-offset-x={view.offsetX} 
  data-offset-y={view.offsetY} 
  style={{ width: '100%', height: '100%', touchAction: 'none', overflow: 'hidden', position: 'relative', cursor: imageToolMode ? 'crosshair' : toolActive ? 'crosshair' : props.mode === 'edit' ? 'move' : 'grab' }} 
  onPointerDown={onDrawingStagePointerDown} 
  
  onPointerMove={imageToolMode === 'select-region' ? (e) => {
    if (!selectionStartRef.current) return;
    const point = pointFromPointer(e);
    if (!point) return;
    setSelectionBox({
      x: Math.min(selectionStartRef.current.x, point.x),
      y: Math.min(selectionStartRef.current.y, point.y),
      w: Math.abs(selectionStartRef.current.x - point.x),
      h: Math.abs(selectionStartRef.current.y - point.y),
    });
  } : (imageToolMode ? undefined : events.onPointerMove)} 
  
  onPointerUp={imageToolMode === 'select-region' ? () => {
    if (!selectionStartRef.current) return;
    selectionStartRef.current = null;
    if (selectionBox && selectionBox.w > 0.1 && selectionBox.h > 0.1) { 
      void extractSelectedRegion(); 
    } else {
      setSelectionBox(null); 
    }
  } : (imageToolMode ? undefined : events.onPointerUp)} 
  
  onPointerCancel={imageToolMode ? undefined : events.onPointerUp} 
>
          <CanvasLayers
            darkCanvas={darkCanvas}
            walls={props.walls}
            view={view}
            width={size.w}
            height={size.h}
            theme={props.theme}
            selectedWallId={edit.selectedWallId}
            tempStart={drawing.tempStart}
            tempEnd={drawing.tempEnd}
            columns={props.columns}
            windows={props.windows}
            doors={props.doors}
            openings={props.openings}
            texts={props.texts}
            regions={props.regions}
            stairs={props.stairs}
            northArrows={props.northArrows}
            selectedNorthArrowId={setup.northArrowEdit.selectedNorthArrowId}
            selectedClipFrameId={setup.clipFrameEdit.selectedClipFrameId}
            selectedStairId={selectedStairId}
            selectedElement={elementEdit.selected}
            selectedTextId={textEdit.selectedTextId}
            dimensions={props.dimensions}
            dimensionFontSize={props.dimensionFontSize}
            selectedDimId={setup.dimensionEdit.selectedDimId}
            clipFrames={props.clipFrame ? [props.clipFrame] : []}
            planImage={props.planImage}
            axes={props.axes}
            selectedAxisId={setup.axisEdit.selectedAxisId}
            showGrid={props.showGrid}
            scale={renderScale}
            axisBubbleSize={props.axisBubbleSize}
            snapIndicators={props.snapIndicators}
            stairElements={props.stairElements}
            selectedStairElementId={props.selectedStairElementId}
            activeFloor={props.activeFloor}
            showPreviousFloor={props.showPreviousFloor}
            mode={props.mode}
            roundCornerFirstWallId={props.roundCornerFirstWallId}
            roundedCorners={props.roundedCorners}
            pendingRoundedCorner={props.pendingRoundedCorner}
            selectedRoundedCornerId={props.selectedRoundedCornerId}
            joinWallsPendingIds={props.joinWallsPending}
            contourHighlightIds={props.selectedContourWalls?.map(w => w.id) ?? []}
          />
          {(imageToolMode||vectorPreview) && <svg aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none',overflow:'visible'}}>
            {/* ✅ رسم مستطيل التحديد أثناء السحب */}
{selectionBox && (
  <rect 
    x={worldToScreen(selectionBox.x, selectionBox.y, size.w, size.h, view.zoom, view.offsetX, view.offsetY).x}
    y={worldToScreen(selectionBox.x, selectionBox.y, size.w, size.h, view.zoom, view.offsetX, view.offsetY).y}
    width={selectionBox.w * PX_PER_METER * view.zoom}
    height={selectionBox.h * PX_PER_METER * view.zoom}
    fill="rgba(75, 213, 237, 0.2)"
    stroke="#4bd5ed"
    strokeWidth="2"
    strokeDasharray="5 5"
  />
)}
            {imageToolMode==='calibrate'&&calibrationPoints.length>0&&<>
              <circle cx={worldToScreen(calibrationPoints[0].x,calibrationPoints[0].y,size.w,size.h,view.zoom,view.offsetX,view.offsetY).x} cy={worldToScreen(calibrationPoints[0].x,calibrationPoints[0].y,size.w,size.h,view.zoom,view.offsetX,view.offsetY).y} r="7" fill="#fbbf24" stroke="#fff" strokeWidth="2"/>
            </>}
            {imageToolMode==='trace'&&<>
              {boundaryTracePoints.length>1&&<polyline points={boundaryTracePoints.map(point=>{const p=worldToScreen(point.x,point.y,size.w,size.h,view.zoom,view.offsetX,view.offsetY);return `${p.x},${p.y}`;}).join(' ')} fill="none" stroke="#20d2a0" strokeWidth="3" strokeDasharray="8 4"/>}
              {boundaryTracePoints.map((point,index)=>{const p=worldToScreen(point.x,point.y,size.w,size.h,view.zoom,view.offsetX,view.offsetY);return <g key={index}><circle cx={p.x} cy={p.y} r="7" fill="#20d2a0" stroke="#fff" strokeWidth="2"/><text x={p.x+9} y={p.y-8} fill="#06211b" stroke="#d9fff3" strokeWidth=".4" fontSize="12" fontWeight="bold">{index+1}</text></g>;})}
            </>}
            {imageToolMode==='boundary-select'&&filteredWalls.filter(w=>w.kind==='helper-line'&&w.rasterImageId===props.planImage?.id&&w.rasterPathId&&selectedRasterBoundaryPathIds.has(w.rasterPathId)).map(w=>{const a=worldToScreen(w.start.x,w.start.y,size.w,size.h,view.zoom,view.offsetX,view.offsetY),b=worldToScreen(w.end.x,w.end.y,size.w,size.h,view.zoom,view.offsetX,view.offsetY);return <line key={`boundary-choice-${w.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fbbf24" strokeWidth="6" strokeLinecap="round"/>;})}
            {vectorPreview?.map((path,index)=><polyline key={`detected-${index}`} points={path.map(point=>{const p=worldToScreen(point.x,point.y,size.w,size.h,view.zoom,view.offsetX,view.offsetY);return `${p.x},${p.y}`;}).join(' ')} fill="none" stroke={selectedPreviewPathIds.has(index)?'#00e0c5':'#8793a3'} opacity={selectedPreviewPathIds.has(index)?1:.58} strokeWidth={selectedPreviewPathIds.has(index)?4:3} strokeLinejoin="round" strokeLinecap="round" style={{pointerEvents:'stroke',cursor:'pointer'}} onPointerDown={event=>event.stopPropagation()} onClick={event=>{event.stopPropagation();setSelectedPreviewPathIds(current=>{const next=new Set(current);if(next.has(index))next.delete(index);else next.add(index);return next;});}}/>)}
          </svg>}
          {(imageToolMode||vectorPreview)&&<div dir="rtl" role="status" style={{position:'absolute',top:'auto',bottom:'max(72px, env(safe-area-inset-bottom))',right:'50%',transform:'translateX(50%)',zIndex:220,display:'flex',alignItems:'center',gap:6,flexWrap:'wrap',justifyContent:'center',maxWidth:'calc(100% - 16px)',padding:'8px 10px',borderRadius:10,border:'1px solid #32c5d7',background:'#0c2538ee',color:'#eafaff',fontSize:13}}>
                 <span>{vectorPreview?`المسارات المختارة ${selectedPreviewPathIds.size}/${vectorPreview.length}؛ اضغط على أي مسار لإضافته أو إزالته` : imageToolMode==='calibrate'?(calibratingImageScale?'جارٍ تحديد الضلع…':'انقر مرة واحدة فوق خط مستقيم محفوظ'):imageToolMode==='boundary-select'?`الأضلاع المختارة ${selectedRasterBoundaryPathIds.size}؛ اضغط على كل ضلع لتحديده أو إلغائه`:`زوايا محددة: ${boundaryTracePoints.length}`}</span>
            {vectorPreview&&<button type="button" onPointerDown={e=>e.stopPropagation()} onClick={()=>setSelectedPreviewPathIds(new Set(vectorPreview.map((_,index)=>index)))}>تحديد الكل</button>}
            {vectorPreview&&<button type="button" onPointerDown={e=>e.stopPropagation()} onClick={()=>setSelectedPreviewPathIds(new Set())}>إلغاء التحديد</button>}
            {vectorPreview&&<button type="button" onPointerDown={e=>e.stopPropagation()} onClick={acceptVectorPreview}>إبقاء المحدد وحذف غير المحدد</button>}
            {imageToolMode==='boundary-select'&&<button type="button" onPointerDown={e=>e.stopPropagation()} onClick={finishRasterBoundarySelection}>ربط المختار بحدود الأرض</button>}
            {imageToolMode==='boundary-select'&&<button type="button" onPointerDown={e=>e.stopPropagation()} onClick={()=>setSelectedRasterBoundaryPathIds(new Set())}>مسح الأضلاع</button>}
            {imageToolMode==='trace'&&<><button type="button" onPointerDown={e=>e.stopPropagation()} onClick={()=>setBoundaryTracePoints(points=>points.slice(0,-1))}>تراجع نقطة</button><button type="button" onPointerDown={e=>e.stopPropagation()} onClick={finishBoundaryTrace}>اعتماد الحدود</button></>}
            <button type="button" onPointerDown={e=>e.stopPropagation()} onClick={()=>{setVectorPreview(null);setSelectedPreviewPathIds(new Set());setSelectedRasterBoundaryPathIds(new Set());setImageToolMode(null);setCalibrationPoints([]);setBoundaryTracePoints([]);}}>إلغاء</button>
          </div>}
    {/* شريط سفلي أيسر: تكبير/تصغير + اسم الدور المعروض */}
<div
  className="studio-bottom-left-panels"
  style={{
    position: 'absolute',
    bottom: 16,
    left: 16,
    display: 'flex',
    alignItems: 'stretch',
    gap: 8,
    zIndex: 5,
  }}
>
  <CanvasZoomControls
    onZoomIn={() => events.zoomAtPoint(size.w / 2, size.h / 2, 1.2)}
    onZoomOut={() => events.zoomAtPoint(size.w / 2, size.h / 2, 1 / 1.2)}
    onReset={reset}
    showZoom={true}
    orthogonalMode={props.orthogonalMode}
    onToggleOrthogonal={props.onToggleOrthogonal}
    onUndo={props.onUndo}
    onRedo={props.onRedo}
    canUndo={props.canUndo}
    canRedo={props.canRedo}
  />

  {/* مؤشر الدور المعروض */}
  <div
    className="studio-floor-indicator"
    title="الدور المعروض على شاشة الرسم"
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '0 16px',
      minWidth: 110,
      minHeight: 44,
      border: '2px solid #20b8c0',
      borderRadius: 12,
      background: '#0b2438',
      color: '#f3fbff',
      fontWeight: 700,
      fontSize: 14,
      fontFamily: 'inherit',
      whiteSpace: 'nowrap',
      boxSizing: 'border-box',
      boxShadow: '0 4px 16px rgba(0,0,0,0.35)',
      userSelect: 'none',
    }}
  >
    {props.activeFloor === 0
      ? 'الدور الأرضي'
      : `الدور ${props.activeFloor}`}
  </div>
</div>
          
        </div>
      </div>
      {/* ==========================================
          مساحة الرسم المؤقتة الخاصة بتصدير PDF
          ========================================== */}
      {pdfRender && (
        <div
          ref={pdfStageRef}
          style={{
            position: 'fixed',
            left: '-100000px',
            top: 0,
            width: pdfRender.width,
            height: pdfRender.height,
            overflow: 'hidden',
            pointerEvents: 'none',
            background: '#ffffff'
          }}
        >
          <CanvasLayers
            walls={props.walls}
            windows={props.windows}
            doors={props.doors}
            openings={props.openings}
            columns={props.columns}
            texts={props.texts}
            regions={props.regions}
            stairs={props.stairs}
            northArrows={props.northArrows}
            clipFrames={[]}
            axes={props.axes}
            dimensions={props.dimensions}
            dimensionFontSize={props.dimensionFontSize}
            stairElements={props.stairElements}
            planImage={props.planImage}
            view={{
              ...view,
              zoom: pdfRender.zoom,
              offsetX: -pdfRender.clipFrame.x,
              offsetY: -pdfRender.clipFrame.y
            }}
            width={pdfRender.width}
            height={pdfRender.height}
            scale={1}
            selectedWallId={null}
            tempStart={null}
            tempEnd={null}
            selectedStairId={null}
            selectedElement={null}
            selectedTextId={null}
            selectedNorthArrowId={null}
            selectedClipFrameId={null}
            selectedAxisId={null}
            selectedDimId={null}
            selectedStairElementId={null}
            showGrid={false}
            axisBubbleSize={props.axisBubbleSize}
            activeFloor={props.activeFloor}
            showPreviousFloor={false}
            mode="view"
            roundCornerFirstWallId={null}
            roundedCorners={props.roundedCorners}
            pendingRoundedCorner={null}
            selectedRoundedCornerId={null}
            joinWallsPendingIds={[]}
            contourHighlightIds={[]}
            snapIndicators={null}
            theme={props.theme}
          />
        </div>
      )}
    </div>
  );
};
