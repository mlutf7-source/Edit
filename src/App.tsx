import { studioFields, studioNotify } from './utils/studioDialogs';
import { useState, useEffect, useRef } from 'react';
import { useAppState } from './hooks/useAppState';
import { CanvasContainer } from './components/Canvas/CanvasContainer';
import {StudioDrawingRail} from './components/Canvas/StudioDrawingRail';
import { TopToolbar } from './components/Toolbar/TopToolbar';
import {StudioIcon} from './components/Toolbar/StudioIcon';
import { QuantitiesPanel } from './components/Calculator/QuantitiesPanel';
import { exportToPDF } from './core/pdfExport';
import './App.css';
import { StairSettingsDialog } from './components/Stair/StairSettingsDialog';
import { RoundedCornerDialog } from './components/Canvas/RoundedCornerDialog';
import { View3DPanel } from './components/View3D/View3DPanel';
import { ProjectFolderPicker } from './components/Common/ProjectFolderPicker';
import {
  extractRasterLinePaths,
  type RasterLineExtraction,
} from './core/rasterLineVectorizer';
import type { Point, Wall } from './core/types';

const handleError = (msg: string) => studioNotify(msg);

// 🔧 خروج آمن يعمل في المتصفح والهاتف
const exitAppSafely = async () => {
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const { App: CapApp } = await import('@capacitor/app');
    await CapApp.exitApp();
  } catch (e) {
    console.warn('[ExitApp] failed:', e);
  }
};

export default function App() {
  const state = useAppState();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showFloorsPanel, setShowFloorsPanel] = useState(false);
  const [showStudioSettings,setShowStudioSettings]=useState(false);
  const [studioDark,setStudioDark]=useState(()=>{try{return localStorage.getItem('edit-studio-appearance')==='dark';}catch{return false;}});
  const changeStudioAppearance=()=>{const next=!studioDark;setStudioDark(next);document.documentElement.dataset.editStudioTheme=next?'dark':'light';try{localStorage.setItem('edit-studio-appearance',next?'dark':'light');}catch{}window.dispatchEvent(new CustomEvent('edit-studio-appearance-change',{detail:next?'dark':'light'}));};
  const [showGrid, setShowGrid] = useState(true);
  const [exitPromptVisible, setExitPromptVisible] = useState(false);
  const [exitProjectName, setExitProjectName] = useState('');
  // 🔧 اختيار ملف مشروع من داخل التطبيق
  const [showProjectPicker, setShowProjectPicker] = useState(false);
  const [showView3D, setShowView3D] = useState(false);
  const [showBalconyFloorPicker, setShowBalconyFloorPicker] = useState(false);
    // نافذة مستقلة لتحديد حدود الأرض؛ لا تستخدم مسار استيراد الصور القديم.
  const [showBoundaryWindow, setShowBoundaryWindow] = useState(false);
  const [boundaryImageUrl, setBoundaryImageUrl] = useState<string | null>(null);
  const [boundaryImageName, setBoundaryImageName] = useState('');
  // نتائج محرك اكتشاف الخطوط والتقاطعات
const [boundaryExtraction, setBoundaryExtraction] =
  useState<RasterLineExtraction | null>(null);

const [boundaryAnalyzing, setBoundaryAnalyzing] =
  useState(false);
    // التحكم في التكبير والتحريك داخل نافذة تحديد الحدود
  const [boundaryZoom, setBoundaryZoom] = useState(1);

  const [boundaryPan, setBoundaryPan] = useState({
    x: 0,
    y: 0,
  });
type BoundaryDrawingMode =
  | 'pan'
  | 'polygon'
  | 'open-path'
  | 'calibrate';

const [boundaryDrawingMode, setBoundaryDrawingMode] =
  useState<BoundaryDrawingMode>('pan');

const [boundaryDraftPoints, setBoundaryDraftPoints] =
  useState<Point[]>([]);

const [boundaryPolygons, setBoundaryPolygons] =
  useState<Point[][]>([]);

const [boundaryOpenPaths, setBoundaryOpenPaths] =
  useState<Point[][]>([]);

const [boundaryCalibrationPoints, setBoundaryCalibrationPoints] =
  useState<Point[]>([]);

const [boundaryCalibrationDistance, setBoundaryCalibrationDistance] =
  useState('');

const [boundaryCalibration, setBoundaryCalibration] = useState<{
  pixelDistance: number;
  realDistance: number;
  pixelsPerMeter: number;
} | null>(null);
  
const [boundaryCalibrationCollapsed, setBoundaryCalibrationCollapsed] =
  useState(false);

const [boundaryCalibrationPosition, setBoundaryCalibrationPosition] =
  useState({ x: 12, y: 66 });

const boundaryCalibrationDragRef = useRef<{
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
} | null>(null);

type BoundaryPointMode = 'select-points' | 'edit-points';

const [boundaryPointMode, setBoundaryPointMode] =
  useState<BoundaryPointMode | null>(null);

const [boundaryRetainedJunctions, setBoundaryRetainedJunctions] =
  useState<number[] | null>(null);

const [boundarySelectedJunctions, setBoundarySelectedJunctions] =
  useState<number[]>([]);

// سجل التغييرات في اختيار النقاط لاستخدامه عند التراجع.
const [boundarySelectionHistory, setBoundarySelectionHistory] =
  useState<number[][]>([]);

// حالات نافذة إدارة النقاط المرجعية العائمة.
const [boundaryPointManagerCollapsed, setBoundaryPointManagerCollapsed] =
  useState(false);

const [boundaryPointManagerPosition, setBoundaryPointManagerPosition] =
  useState({ x: 12, y: 12 });

const boundaryPointManagerDragRef = useRef<{
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
} | null>(null);

const [boundaryEditedJunctions, setBoundaryEditedJunctions] =
  useState<Record<number, Point>>({});

const boundaryJunctionDragRef = useRef<{
  pointerId: number;
  index: number;
} | null>(null);
  
// === حالة تصدير المضلعات والمسارات إلى شاشة الرسم ===
type BoundaryExportMode = null | 'select-land' | 'select-adjacent';
const [boundaryExportMode, setBoundaryExportMode] =
  useState<BoundaryExportMode>(null);

// فهرس مضلع أرض البناء المختار (في boundaryPolygons)
const [boundarySelectedLandPolygon, setBoundarySelectedLandPolygon] =
  useState<number | null>(null);

// فهارس المضلعات المجاورة المختارة (في boundaryPolygons)
const [boundarySelectedAdjacentPolygons, setBoundarySelectedAdjacentPolygons] =
  useState<number[]>([]);

// فهارس المسارات المفتوحة المجاورة المختارة (في boundaryOpenPaths)
const [boundarySelectedAdjacentPaths, setBoundarySelectedAdjacentPaths] =
  useState<number[]>([]);

// نافذة إدارة التصدير العائمة (للطي والتحريك)
const [boundaryExportPanelCollapsed, setBoundaryExportPanelCollapsed] =
  useState(false);

const [boundaryExportPanelPosition, setBoundaryExportPanelPosition] =
  useState({ x: 12, y: 12 });

const boundaryExportPanelDragRef = useRef<{
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
} | null>(null);
  
// === نافذة إنهاء رسم المسار المفتوح العائمة ===
const [boundaryFinishPathCollapsed, setBoundaryFinishPathCollapsed] =
  useState(false);

const [boundaryFinishPathPosition, setBoundaryFinishPathPosition] =
  useState({ x: 12, y: 12 });

const boundaryFinishPathDragRef = useRef<{
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
} | null>(null);
  

const boundaryImageStageRef = useRef<HTMLDivElement | null>(null);
  const boundaryDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

const activePointersRef = useRef(
  new Map<number, { x: number; y: number }>()
);

const boundaryPinchRef = useRef<{
  startDistance: number;
  startZoom: number;
  startPan: { x: number; y: number };
  startMidpoint: { x: number; y: number };
  centerClient: { x: number; y: number };
} | null>(null);

  const handleBoundaryImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      handleError('يرجى اختيار ملف صورة صالح');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => handleError('تعذر قراءة صورة تحديد الحدود');

    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        handleError('تعذر فتح الصورة');
        return;
      }

            setBoundaryImageUrl(reader.result);
setBoundaryImageName(file.name);

// إلغاء نتائج تحليل الصورة السابقة.
setBoundaryExtraction(null);
setBoundaryAnalyzing(false);

// تصفير بيانات الرسم والمعايرة للصورة الجديدة.
setBoundaryDraftPoints([]);
setBoundaryPolygons([]);
setBoundaryOpenPaths([]);
setBoundaryCalibrationPoints([]);
setBoundaryCalibrationDistance('');
setBoundaryCalibration(null);

// إعادة وضع العرض إلى الوضع الافتراضي.
setBoundaryZoom(1);
setBoundaryPan({ x: 0, y: 0 });
setBoundaryDrawingMode('pan');

setBoundaryPointMode(null);
setBoundaryRetainedJunctions(null);
setBoundarySelectedJunctions([]);
setBoundarySelectionHistory([]);
setBoundaryPointManagerCollapsed(false);
setBoundaryEditedJunctions({});
boundaryJunctionDragRef.current = null;
boundaryPointManagerDragRef.current = null;
      setBoundaryExportMode(null);
setBoundarySelectedLandPolygon(null);
setBoundarySelectedAdjacentPolygons([]);
setBoundarySelectedAdjacentPaths([]);
setBoundaryExportPanelCollapsed(false);
boundaryExportPanelDragRef.current = null;
      setBoundaryFinishPathCollapsed(false);
boundaryFinishPathDragRef.current = null;
    };

    reader.readAsDataURL(file);
  };
  // حذف صورة الحدود ونتائج التحليل وإعادة ضبط مساحة العمل
const clearBoundaryImage = () => {
  setBoundaryImageUrl(null);
  setBoundaryImageName('');
  setBoundaryExtraction(null);
  setBoundaryAnalyzing(false);

  setBoundaryZoom(1);
  setBoundaryPan({ x: 0, y: 0 });

  setBoundaryDrawingMode('pan');

  setBoundaryDraftPoints([]);
  setBoundaryPolygons([]);
  setBoundaryOpenPaths([]);

  setBoundaryCalibrationPoints([]);
  setBoundaryCalibrationDistance('');
  setBoundaryCalibration(null);

  setBoundaryPointMode(null);
setBoundaryRetainedJunctions(null);
setBoundarySelectedJunctions([]);
setBoundarySelectionHistory([]);
setBoundaryPointManagerCollapsed(false);
setBoundaryEditedJunctions({});
boundaryJunctionDragRef.current = null;
boundaryPointManagerDragRef.current = null;
  setBoundaryExportMode(null);
setBoundarySelectedLandPolygon(null);
setBoundarySelectedAdjacentPolygons([]);
setBoundarySelectedAdjacentPaths([]);
setBoundaryExportPanelCollapsed(false);
boundaryExportPanelDragRef.current = null;
  setBoundaryFinishPathCollapsed(false);
boundaryFinishPathDragRef.current = null;

  activePointersRef.current.clear();

  boundaryPinchRef.current = null;
  boundaryDragRef.current = null;
};
  // تحليل صورة الحدود باستخدام المحرك المستقل
const handleAnalyzeBoundary = async () => {
  if (!boundaryImageUrl || boundaryAnalyzing) return;

  setBoundaryAnalyzing(true);
  setBoundaryExtraction(null);

  try {
    const result = await extractRasterLinePaths(
      boundaryImageUrl,
      {
        maxSide: 1500,
        gapClosingPx: 1,
        minComponentPixels: 12,
        sensitivity: 65,
      }
    );

    setBoundaryExtraction(result);

    studioNotify(
      `اكتمل التحليل: ${result.paths.length} مسار، و${result.junctions.length} نقطة مرشحة.`
    );
  } catch (error) {
    console.error('[Boundary Analysis]', error);

    handleError(
      error instanceof Error
        ? error.message
        : 'تعذر تحليل صورة الحدود'
    );
  } finally {
    setBoundaryAnalyzing(false);
  }
};

// تحويل إحداثيات الشاشة إلى إحداثيات الصورة الأصلية.
const boundaryClientToImage = (
  clientX: number,
  clientY: number
): Point | null => {
  const stage = boundaryImageStageRef.current;

  if (!stage || !boundaryExtraction) return null;

  const rect = stage.getBoundingClientRect();

  if (!rect.width || !rect.height) return null;

  const sourceWidth = boundaryExtraction.sourceWidth;
  const sourceHeight = boundaryExtraction.sourceHeight;

  // حساب مقياس الصورة الفعلي داخل الحاوية.
  const scale = Math.min(
    rect.width / sourceWidth,
    rect.height / sourceHeight
  );

  const renderedWidth = sourceWidth * scale;
  const renderedHeight = sourceHeight * scale;

  const offsetX = (rect.width - renderedWidth) / 2;
  const offsetY = (rect.height - renderedHeight) / 2;

  const imageX =
    (clientX - rect.left - offsetX) / scale;

  const imageY =
    (clientY - rect.top - offsetY) / scale;

  if (
    imageX < 0 ||
    imageY < 0 ||
    imageX > sourceWidth ||
    imageY > sourceHeight
  ) {
    return null;
  }

  return {
    x: imageX,
    y: imageY,
  };
};


// تحويل إحداثيات الصورة الأصلية إلى إحداثيات الشاشة.
const boundaryImageToClient = (
  point: Point
): Point | null => {
  const stage = boundaryImageStageRef.current;

  if (!stage || !boundaryExtraction) return null;

  const rect = stage.getBoundingClientRect();

  if (!rect.width || !rect.height) return null;

  const sourceWidth = boundaryExtraction.sourceWidth;
  const sourceHeight = boundaryExtraction.sourceHeight;

  const scale = Math.min(
    rect.width / sourceWidth,
    rect.height / sourceHeight
  );

  const renderedWidth = sourceWidth * scale;
  const renderedHeight = sourceHeight * scale;

  const offsetX = (rect.width - renderedWidth) / 2;
  const offsetY = (rect.height - renderedHeight) / 2;

  return {
    x: rect.left + offsetX + point.x * scale,
    y: rect.top + offsetY + point.y * scale,
  };
};

const findNearestBoundaryJunction = (
  clientX: number,
  clientY: number
): number | null => {
  if (!boundaryExtraction) return null;

  let nearestIndex: number | null = null;
  let nearestDistance = Infinity;

  boundaryExtraction.junctions.forEach((originalPoint, index) => {
    if (
      boundaryRetainedJunctions !== null &&
      !boundaryRetainedJunctions.includes(index)
    ) {
      return;
    }

    const point =
      boundaryEditedJunctions[index] ?? originalPoint;

    const screenPoint = boundaryImageToClient(point);
    if (!screenPoint) return;

    const distance = Math.hypot(
      clientX - screenPoint.x,
      clientY - screenPoint.y
    );

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });

  return nearestDistance <= 24 ? nearestIndex : null;
};
// اختبار إذا كانت النقطة داخل مضلع
const isPointInPolygon = (point: Point, polygon: Point[]): boolean => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect = ((yi > point.y) !== (yj > point.y)) &&
      (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

// المسافة من نقطة إلى قطعة مستقيمة
const boundaryDistanceToSegment = (p: Point, a: Point, b: Point): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

// تحويل إحداثيات الصورة (بكسل) إلى إحداثيات العالم (متر)
const boundaryPixelToWorld = (pixelPoint: Point): Point => {
  if (!boundaryCalibration) return pixelPoint;
  const metersPerPixel = 1 / boundaryCalibration.pixelsPerMeter;
  return {
    x: pixelPoint.x * metersPerPixel,
    y: pixelPoint.y * metersPerPixel,
  };
};
const handleBoundaryDrawingClick = (
  clientX: number,
  clientY: number
) => {
  if (
    !boundaryExtraction ||
    !boundaryImageStageRef.current ||
    boundaryDrawingMode === 'pan'
  ) {
    return;
  }

  const clickedPoint = boundaryClientToImage(
    clientX,
    clientY
  );

  if (!clickedPoint) return;

  // إغلاق المضلع عند الاقتراب من نقطة البداية.
  if (
    boundaryDrawingMode === 'polygon' &&
    boundaryDraftPoints.length >= 3
  ) {
    const firstScreenPoint = boundaryImageToClient(
      boundaryDraftPoints[0]
    );

    if (firstScreenPoint) {
      const distanceToFirst = Math.hypot(
        clientX - firstScreenPoint.x,
        clientY - firstScreenPoint.y
      );

      if (distanceToFirst <= 20) {
        setBoundaryPolygons(previous => [
          ...previous,
          [...boundaryDraftPoints],
        ]);

        setBoundaryDraftPoints([]);

        studioNotify('تم إغلاق المضلع بنجاح.');
        return;
      }
    }
  }

  // البحث عن أقرب نقطة مستخرجة.
  let nearestPoint: Point | null = null;
  let nearestDistance = Infinity;

  boundaryExtraction.junctions.forEach((originalPoint, index) => {
    if (
      boundaryRetainedJunctions !== null &&
      !boundaryRetainedJunctions.includes(index)
    ) {
      return;
    }

    const junction =
      boundaryEditedJunctions[index] ?? originalPoint;

    const screenPoint = boundaryImageToClient(junction);
    if (!screenPoint) return;

    const distance = Math.hypot(
      clientX - screenPoint.x,
      clientY - screenPoint.y
    );

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestPoint = junction;
    }
  });

  if (!nearestPoint || nearestDistance > 20) {
    studioNotify('اقترب أكثر من إحدى النقاط المرشحة.');
    return;
  }

  // وضع المعايرة.
  if (boundaryDrawingMode === 'calibrate') {
    setBoundaryCalibrationPoints(previous => {
      if (previous.length >= 2) return previous;

      if (
        previous.length === 1 &&
        previous[0].x === nearestPoint!.x &&
        previous[0].y === nearestPoint!.y
      ) {
        return previous;
      }

      return [
        ...previous,
        {
          x: nearestPoint!.x,
          y: nearestPoint!.y,
        },
      ];
    });

    setBoundaryCalibration(null);
    return;
  }

  // إضافة نقطة للرسم.
  setBoundaryDraftPoints(previous => {
    const lastPoint = previous[previous.length - 1];

    if (
      lastPoint &&
      lastPoint.x === nearestPoint!.x &&
      lastPoint.y === nearestPoint!.y
    ) {
      return previous;
    }

    return [
      ...previous,
      {
        x: nearestPoint!.x,
        y: nearestPoint!.y,
      },
    ];
  });
};
  const finishBoundaryOpenPath = () => {
  if (boundaryDraftPoints.length < 2) {
    studioNotify('يجب اختيار نقطتين على الأقل للمسار المفتوح.');
    return;
  }

  setBoundaryOpenPaths(previous => [
    ...previous,
    [...boundaryDraftPoints],
  ]);

  setBoundaryDraftPoints([]);
  studioNotify('تم حفظ المسار المفتوح.');
};

const undoBoundaryPoint = () => {

  // التراجع عن آخر تغيير في اختيار النقاط المرجعية.
  if (boundaryPointMode === 'select-points') {
    if (boundarySelectionHistory.length > 0) {
      const previousSelection =
        boundarySelectionHistory[
          boundarySelectionHistory.length - 1
        ];

      setBoundarySelectedJunctions(previousSelection);

      setBoundarySelectionHistory(previous =>
        previous.slice(0, -1)
      );

      return;
    }

    studioNotify('لا توجد تغييرات في تحديد النقاط للتراجع عنها.');
    return;
  }

  // التراجع عن آخر نقطة في الرسم الجاري.
  if (boundaryDraftPoints.length > 0) {
    setBoundaryDraftPoints(previous => previous.slice(0, -1));
    return;
  }

  // التراجع عن آخر مسار مفتوح مكتمل.
  if (boundaryOpenPaths.length > 0) {
    const lastPath =
      boundaryOpenPaths[boundaryOpenPaths.length - 1];

    setBoundaryOpenPaths(previous => previous.slice(0, -1));

    if (lastPath.length > 1) {
      setBoundaryDraftPoints(lastPath.slice(0, -1));
      setBoundaryDrawingMode('open-path');
    }

    return;
  }

  // التراجع عن آخر مضلع مكتمل.
  if (boundaryPolygons.length > 0) {
    setBoundaryPolygons(previous => previous.slice(0, -1));
    return;
  }

  // التراجع عن نقاط المعايرة.
  if (boundaryCalibrationPoints.length > 0) {
    setBoundaryCalibrationPoints(previous => previous.slice(0, -1));
    setBoundaryCalibration(null);
    return;
  }

  studioNotify('لا توجد نقطة أو عنصر للتراجع عنه.');
};


const cancelBoundaryDraft = () => {
  const confirmed = window.confirm(
    'هل تريد حذف جميع المضلعات والمسارات التي قمت برسمها؟'
  );

  if (!confirmed) {
    return;
  }

  // حذف جميع المضلعات المحفوظة
  setBoundaryPolygons([]);

  // حذف جميع المسارات المفتوحة المحفوظة
  setBoundaryOpenPaths([]);

  // حذف الرسم الجاري
  setBoundaryDraftPoints([]);

  studioNotify('تم حذف جميع المضلعات والمسارات المرسومة.');
};


const saveBoundaryCalibration = () => {
  if (boundaryCalibrationPoints.length !== 2) {
    studioNotify('اختر نقطتي بداية ونهاية الضلع أولاً.');
    return;
  }

  const realDistance = Number(boundaryCalibrationDistance);

  if (!Number.isFinite(realDistance) || realDistance <= 0) {
    handleError('أدخل طولاً صحيحاً بالمتر.');
    return;
  }

  const [first, second] = boundaryCalibrationPoints;

  const pixelDistance = Math.hypot(
    second.x - first.x,
    second.y - first.y
  );

  if (!pixelDistance) {
    handleError('المسافة بين النقطتين غير صالحة.');
    return;
  }

  setBoundaryCalibration({
    pixelDistance,
    realDistance,
    pixelsPerMeter: pixelDistance / realDistance,
  });
setBoundaryCalibrationPoints([]);
  studioNotify('تم ضبط مقياس الرسم بنجاح.');
};
  // === دالة الاعتماد والتصدير إلى شاشة الرسم ===
const exportBoundaryToCanvas = () => {
  if (!boundaryCalibration) {
    studioNotify('يجب معايرة المقياس أولاً قبل التصدير.');
    return;
  }
  if (boundarySelectedLandPolygon === null ||
      boundarySelectedLandPolygon >= boundaryPolygons.length) {
    studioNotify('اختر مضلع أرض البناء أولاً.');
    return;
  }
  if (state.activeFloor !== 0) {
    studioNotify('انتقل إلى الدور الأرضي أولاً للتصدير.');
    return;
  }

  const landPolygon = boundaryPolygons[boundarySelectedLandPolygon];
  if (!landPolygon || landPolygon.length < 3) {
    studioNotify('مضلع أرض البناء غير صالح.');
    return;
  }

  const newWalls: Wall[] = [];

  // 1) مضلع أرض البناء → kind: 'land-boundary' + contourId واحد
  const landContourId = `boundary-land-${Date.now()}`;
  landPolygon.forEach((pixelPoint, i) => {
    const next = landPolygon[(i + 1) % landPolygon.length];
    newWalls.push({
      id: crypto.randomUUID(),
      start: boundaryPixelToWorld(pixelPoint),
      end: boundaryPixelToWorld(next),
      thickness: 0.05,
      type: 'exterior',
      normalSign: 1,
      lockDirection: false,
      lockLength: false,
      lockMove: false,
      kind: 'land-boundary',
      contourId: landContourId,
      contourLockMove: false,
      floor: 0,
    });
  });

  // 2) المضلعات المجاورة المختارة → kind: 'helper-line' + rasterPathId لكل مضلع
  boundarySelectedAdjacentPolygons.forEach((polyIndex) => {
    if (polyIndex === boundarySelectedLandPolygon) return;
    const polygon = boundaryPolygons[polyIndex];
    if (!polygon || polygon.length < 2) return;
    const rasterPathId = crypto.randomUUID();
    polygon.forEach((pixelPoint, i) => {
      const next = polygon[(i + 1) % polygon.length];
      newWalls.push({
        id: crypto.randomUUID(),
        start: boundaryPixelToWorld(pixelPoint),
        end: boundaryPixelToWorld(next),
        thickness: 0.02,
        type: 'interior',
        normalSign: 1,
        lockDirection: false,
        lockLength: false,
        lockMove: false,
        kind: 'helper-line',
        floor: 0,
        rasterPathId,
      });
    });
  });

  // 3) المسارات المفتوحة المجاورة المختارة → kind: 'helper-line'
  boundarySelectedAdjacentPaths.forEach((pathIndex) => {
    const path = boundaryOpenPaths[pathIndex];
    if (!path || path.length < 2) return;
    const rasterPathId = crypto.randomUUID();
    for (let i = 0; i < path.length - 1; i++) {
      newWalls.push({
        id: crypto.randomUUID(),
        start: boundaryPixelToWorld(path[i]),
        end: boundaryPixelToWorld(path[i + 1]),
        thickness: 0.02,
        type: 'interior',
        normalSign: 1,
        lockDirection: false,
        lockLength: false,
        lockMove: false,
        kind: 'helper-line',
        floor: 0,
        rasterPathId,
      });
    }
  });

  if (newWalls.length === 0) {
    studioNotify('لم يُنتج التصدير أي جدران.');
    return;
  }

  // تأكيد
  const confirmed = window.confirm(
    `سيتم تصدير ${newWalls.length} جداراً إلى شاشة الرسم:\n` +
    `• مضلع أرض البناء (${landPolygon.length} ضلعاً)\n` +
    `• ${boundarySelectedAdjacentPolygons.length} مضلعاً مجاوراً\n` +
    `• ${boundarySelectedAdjacentPaths.length} مساراً مفتوحاً\n\n` +
    `سيتم تجاهل كل ما لم يتم اختياره والصورة.\n\nمتابعة؟`
  );
  if (!confirmed) return;

  // كتابة الجدران إلى state.walls (callback لإضافة الجدران الجديدة فقط)
  state.handleWallsChange(prev => [...prev, ...newWalls]);

  // مسح كل شيء في النافذة (يشمل الصورة والتحليل والرسومات والحالات الجديدة)
  clearBoundaryImage();

  // إغلاق النافذة
  setShowBoundaryWindow(false);

  // تمركز الرسم على الجدران الجديدة
  setTimeout(() => requestFit(), 100);

  studioNotify(`تم تصدير ${newWalls.length} جداراً إلى شاشة الرسم بنجاح.`);
};
    const canvasRef = useRef<HTMLDivElement>(null);
  const headerActionsRef = useRef<HTMLElement>(null);
  const [headerScrollEdges, setHeaderScrollEdges] = useState({
    left: false,
    right: false,
  });

  useEffect(() => {
    const nav = headerActionsRef.current;
    if (!nav) return;
    const updateEdges = () => {
      const bounds = nav.getBoundingClientRect();
      const children = Array.from(nav.children) as HTMLElement[];
      const tolerance = 2;
      const left = children.some(
        child =>
          child.getBoundingClientRect().left <
          bounds.left - tolerance
      );
      const right = children.some(
        child =>
          child.getBoundingClientRect().right >
          bounds.right + tolerance
      );
      setHeaderScrollEdges(previous =>
        previous.left === left && previous.right === right
          ? previous
          : { left, right }
      );
    };
    const observer = new ResizeObserver(updateEdges);
    observer.observe(nav);
    Array.from(nav.children).forEach(child => {
      observer.observe(child);
    });
    window.addEventListener('resize', updateEdges);
    nav.addEventListener('scroll', updateEdges, { passive: true });
    updateEdges();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateEdges);
      nav.removeEventListener('scroll', updateEdges);
    };
  }, []);

  const [savePromptVisible, setSavePromptVisible] = useState(false);
  const [savePromptValue, setSavePromptValue] = useState('');
  const saveResolverRef = useRef<((v: string | null) => void) | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setShowGrid(detail !== false);
    };
    window.addEventListener('pdf-export-grid', handler);
    return () => window.removeEventListener('pdf-export-grid', handler);
  }, []);

// ✅ طلب أذونات التخزين عند التشغيل الأول (Android 10 وأقل)
useEffect(() => {
  let cancelled = false;
  void (async () => {
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (!Capacitor.isNativePlatform()) return;
      const { Filesystem } = await import('@capacitor/filesystem');
      // طلب الأذونات
      try {
        await Filesystem.requestPermissions();
      } catch (e) {
        console.warn('Permission request failed:', e);
      }
      // اختبار الكتابة
      try {
        await Filesystem.writeFile({
          path: 'FinalplanProjects/.probe',
          data: 'ok',
          directory: 'EXTERNAL_STORAGE' as any,
          encoding: 'utf8' as any,
          recursive: true,
        });
        await Filesystem.deleteFile({
          path: 'FinalplanProjects/.probe',
          directory: 'EXTERNAL_STORAGE' as any,
        });
      } catch {
        if (cancelled) return;
        try {
          const mod: any = await import('capacitor-native-settings');
          await mod.NativeSettings.openAndroid({
            option: mod.AndroidSettings.ApplicationDetails,
          });
          studioNotify('يرجى تفعيل "الوصول إلى كل الملفات" لهذا التطبيق');
        } catch {
          studioNotify('يرجى تفعيل إذن التخزين من إعدادات التطبيق');
        }
      }
    } catch { /* تجاهل */ }
  })();
  return () => { cancelled = true; };
}, []);

  const [fitRequest, setFitRequest] = useState(0);
  const requestFit = () => setFitRequest(n => n + 1);
  const handleStartBalconyPicker = () => {
  if (state.balconyMode) {
    state.handleEndBalconyMode();
  } else {
    setShowBalconyFloorPicker(true);
  }
};

const handleStartBalconyMode = (floor: number) => {
  state.handleStartBalconyMode(floor);
  setShowBalconyFloorPicker(false);
  requestFit();
};
  const addTextDirect = async () => {
    state.setMode('view'); state.setDrawingType(null);
    const values = await studioFields('إضافة نص', [{label: 'أدخل النص'}]);
    const stage = canvasRef.current?.querySelector<HTMLElement>('[data-floor-plan-stage="true"]');
    if (!values?.[0] || !stage) return;
    state.handleAddText({x: -Number(stage.dataset.offsetX || 0), y: -Number(stage.dataset.offsetY || 0)}, values[0]);
  };
  // All project decisions use an in-app dialog instead of browser prompts.
  type StudioDecision = 'confirm' | 'input' | 'three-way';
  const [studioDialog, setStudioDialog] = useState<{
    kind: StudioDecision; title: string; message: string; value: string;
    confirmLabel: string; destructive: boolean;
    cancelLabel?: string; tertiaryLabel?: string; tertiaryDestructive?: boolean;
  } | null>(null);
  const studioDialogResolver = useRef<((value: string | boolean | null) => void) | null>(null);

  const requestStudioDialog = (options: {
    kind: StudioDecision; title: string; message: string;
    value?: string; confirmLabel?: string; destructive?: boolean;
    cancelLabel?: string; tertiaryLabel?: string; tertiaryDestructive?: boolean;
  }): Promise<string | boolean | null> => new Promise(resolve => {
    studioDialogResolver.current = resolve;
    setStudioDialog({
      ...options,
      value: options.value ?? '',
      confirmLabel: options.confirmLabel ?? 'تأكيد',
      destructive: options.destructive ?? false,
      cancelLabel: options.cancelLabel,
      tertiaryLabel: options.tertiaryLabel,
      tertiaryDestructive: options.tertiaryDestructive,
    });
  });

  const closeStudioDialog = (result: string | boolean | null) => {
    studioDialogResolver.current?.(result);
    studioDialogResolver.current = null;
    setStudioDialog(null);
  };

  const askName = (title: string, initial: string) =>
    requestStudioDialog({ kind: 'input', title, message: '', value: initial, confirmLabel: 'متابعة' }) as Promise<string | null>;

  const askConfirm = (title: string, message: string, destructive = false) =>
    requestStudioDialog({ kind: 'confirm', title, message,
      confirmLabel: destructive ? 'حذف' : 'متابعة', destructive }) as Promise<boolean>;

  // 🔧 حوار بثلاثة خيارات (حفظ / إلغاء / خروج بدون حفظ)
  const askThreeWay = (title: string, message: string): Promise<'save' | 'cancel' | 'discard'> =>
    requestStudioDialog({
      kind: 'three-way',
      title,
      message,
      confirmLabel: 'حفظ',
      cancelLabel: 'إلغاء',
      tertiaryLabel: 'خروج بدون حفظ',
      tertiaryDestructive: true,
    }) as Promise<'save' | 'cancel' | 'discard'>;

  const askNameAsync = (title: string, initial: string): Promise<string | null> => {
    return new Promise((resolve) => {
      setSavePromptValue(initial);
      saveResolverRef.current = resolve;
      setSavePromptVisible(true);
    });
  };

  const handleSavePromptConfirm = () => {
    const val = savePromptValue.trim();
    saveResolverRef.current?.(val || null);
    saveResolverRef.current = null;
    setSavePromptVisible(false);
  };

  const handleSavePromptCancel = () => {
    saveResolverRef.current?.(null);
    saveResolverRef.current = null;
    setSavePromptVisible(false);
  };

  // الحفظ داخل قائمة المشاريع فقط؛ لا تُفتح نافذة مشاركة الملفات.
  const saveLocally = (name: string): boolean => {
    const finalName = name.trim();
    if (!finalName) return false;
    try {
      state.handleSaveProject(finalName);
      return true;
    } catch (error) {
      console.error('فشل حفظ المشروع:', error);
      studioNotify('تعذر حفظ المشروع.');
      return false;
    }
  };
  const save = async (): Promise<boolean> => {
  const name = await askNameAsync('أدخل اسم المشروع:',
    state.currentProjectName || state.projectManager.getNextProjectName());
  return name ? saveLocally(name) : false;
};

const handleSaveClick = async () => {
  const saved = await save();
  if (saved) studioNotify('تم الحفظ بنجاح!');
  setIsSidebarOpen(false);
};

// 🔧 مستمع زر الرجوع — يستخدم Capacitor الحقيقي عبر dynamic import
const backHandlerRef = useRef<() => void>(() => {});
backHandlerRef.current = () => {
  if (isSidebarOpen) { setIsSidebarOpen(false); return; }
  if (state.isDirty) {
    setExitProjectName(state.currentProjectName || state.projectManager.getNextProjectName());
    setExitPromptVisible(true);
  } else {
    void exitAppSafely();
  }
};

useEffect(() => {
  let unregister: (() => void) | null = null;
  let cancelled = false;

  void (async () => {
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (!Capacitor.isNativePlatform()) return;
      const { App: CapApp } = await import('@capacitor/app');
      if (cancelled) return;
      const handle = await CapApp.addListener('backButton', () => {
        backHandlerRef.current();
      });
      unregister = () => { void handle.remove(); };
    } catch (e) {
      console.warn('[BackButton] Capacitor not available:', e);
    }
  })();

  return () => {
    cancelled = true;
    unregister?.();
  };
}, []);

const handleExitWithSave = async () => {
  if (!saveLocally(exitProjectName)) return;
  setExitPromptVisible(false);
  await new Promise(r => setTimeout(r, 300));
  await exitAppSafely();
};

const handleExitWithoutSave = async () => {
  setExitPromptVisible(false);
  await exitAppSafely();
};

const handleCancelExit = () => {
  setExitPromptVisible(false);
};

// 🔧 فتح مشروع — يعرض خيارات ثلاثة عند وجود تغييرات
const load = async (id: string) => {
  if (state.isDirty) {
    const choice = await askThreeWay(
      'فتح مشروع',
      'توجد تعديلات غير محفوظة. ماذا تريد أن تفعل؟'
    );
    if (choice === 'cancel') return;
    if (choice === 'save') {
      const name = await askName('حفظ التعديلات', state.currentProjectName || 'مشروع جديد');
      if (!name?.trim()) return;
      state.handleSaveProject(name.trim());
    }
  }
  state.handleLoadProject(id);

// عدم الاحتفاظ بصورة الحدود الخاصة بالمشروع السابق
clearBoundaryImage();

state.setAllLayersLocked(true);
setIsSidebarOpen(false);
requestFit();
};

const del = async (id: string) => {
  if (await askConfirm('حذف المشروع', 'هل تريد حذف المشروع المحدد نهائياً؟', true)) {
    state.handleDeleteProject(id);
    setIsSidebarOpen(false);
  }
};

// 🔧 مشروع جديد — يعرض خيارات ثلاثة عند وجود تغييرات
const newProject = async () => {
  if (state.isDirty) {
    const choice = await askThreeWay(
      'مشروع جديد',
      'توجد تعديلات غير محفوظة. ماذا تريد أن تفعل؟'
    );
    if (choice === 'cancel') return;
    if (choice === 'save') {
      const name = await askName('حفظ التعديلات', state.currentProjectName || 'مشروع جديد');
      if (!name?.trim()) return;
      state.handleSaveProject(name.trim());
    }
  }
  state.handleNewProject();

// كل مشروع جديد يبدأ دون صورة حدود سابقة
clearBoundaryImage();

setIsSidebarOpen(false);
requestFit();
};

const toggleClip = () => {
  state.setClipFrame(state.clipFrame ? null : {
    id: 'clip-main',
    x: state.walls[0] ? (state.walls[0].start.x + state.walls[0].end.x) / 2 : 5,
    y: state.walls[0] ? (state.walls[0].start.y + state.walls[0].end.y) / 2 : 5,
    width: 6,
    height: 6 * 1.414,
    rotation: 0,
  });
  setIsSidebarOpen(false);
};

const pdf = async () => {
  if (!state.clipFrame) return handleError('يرجى تفعيل الكليشة أولاً');
  const stage = document.querySelector('[data-floor-plan-stage="true"]') as HTMLElement;
  if (!stage) return handleError('تعذر العثور على منطقة الرسم');
  await exportToPDF(stage, state.clipFrame, state.view);
  setIsSidebarOpen(false);
};
    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
  const input = e.currentTarget;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    handleError('يرجى اختيار ملف صورة صالح');
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => { handleError('تعذر قراءة ملف الصورة'); };
  reader.onload = () => {
    if (typeof reader.result !== 'string') {
      handleError('تعذر فتح الصورة');
      return;
    }
    const dataUrl = reader.result;
    const img = new Image();
    img.onerror = () => { handleError('الصورة غير صالحة أو غير مدعومة'); };
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        handleError('تعذر معرفة أبعاد الصورة');
        return;
      }
      const baseWidth = 10;
      const baseHeight = baseWidth * img.naturalHeight / img.naturalWidth;
      state.setPlanImage({
        id: crypto.randomUUID(),
        url: dataUrl,
        x: 0, y: 0,
        width: baseWidth,
        height: baseHeight,
        opacity: 0.5,
        locked: false,
        isSelected: true,
        rotation: 0,
        scaleCalibrated: false,
      });
      setIsSidebarOpen(false);
    };
    img.src = dataUrl;
  };
  reader.readAsDataURL(file);
};

  const handleLockImage = () => {
    if (state.planImage) state.setPlanImage({ ...state.planImage, locked: !state.planImage.locked });
  };

  const handleDeleteImage = () => { state.setPlanImage(null); };

  // 🔧 منطق استيراد موحّد
  const applyImportedProject = (jsonText: string) => {
  try {
    const raw = JSON.parse(jsonText);
    
    // ✅ كشف التنسيق تلقائياً:
    // - التنسيق A (من projectFileStorage): { id, name, data: { walls, ... } }
    // - التنسيق B (تصدير يدوي): { name, walls, ... }
    const isStoredFormat = raw && typeof raw === 'object' && raw.data && typeof raw.data === 'object' && Array.isArray(raw.data.walls);
    const projectData = isStoredFormat ? raw.data : raw;
    const projectName = raw.name || projectData.name || 'مشروع مستورد';
    
    // ✅ تحقق من وجود جدران قبل الاستيراد
    const hasWalls = Array.isArray(projectData.walls) && projectData.walls.length > 0;
    if (!hasWalls) {
      console.warn('[Import] الملف لا يحتوي على جدران:', raw);
      studioNotify('المشروع المستورد فارغ أو غير صالح (لا يحتوي على جدران).');
      return;
    }
    
    // ✅ تمرير البيانات والاسم للدالة
    state.handleImportProject({ ...projectData, name: projectName });
    
    // ✅ انتظار قصير لضمان تحديث الحالة قبل تمركز الرسم
    setTimeout(() => requestFit(), 200);
    
    studioNotify('تم استيراد المشروع بنجاح!');
  } catch (err) {
    console.error('[Import] failed:', err);
    studioNotify('ملف غير صالح!');
  }
};

  // 🔧 فحص isDirty قبل الاستيراد
  const guardBeforeImport = async (): Promise<boolean> => {
    if (!state.isDirty) return true;
    const choice = await askThreeWay(
      'استيراد مشروع',
      'توجد تعديلات غير محفوظة. ماذا تريد أن تفعل قبل الاستيراد؟'
    );
    if (choice === 'cancel') return false;
    if (choice === 'save') {
      const name = await askName('حفظ التعديلات', state.currentProjectName || 'مشروع جديد');
      if (!name?.trim()) return false;
      state.handleSaveProject(name.trim());
    }
    return true;
  };

  const openProjectPicker = () => { setShowProjectPicker(true); };

  const importFromProjectsFolder = async (relativePath: string) => {
    if (!(await guardBeforeImport())) return;
    const { readProjectFileAtPath } = await import('./core/projectFileStorage');
    const txt = await readProjectFileAtPath(relativePath);
    if (!txt) {
      studioNotify('تعذر قراءة الملف');
      return;
    }
    setShowProjectPicker(false);
    applyImportedProject(txt);
  };

  const importFromElsewhere = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) { setShowProjectPicker(false); return; }
    if (!(await guardBeforeImport())) { setShowProjectPicker(false); return; }
    const reader = new FileReader();
    reader.onload = () => {
      setShowProjectPicker(false);
      if (typeof reader.result === 'string') applyImportedProject(reader.result);
    };
    reader.readAsText(file);
  };

    const canvas = (
    <CanvasContainer
      fitRequest={fitRequest}
      onUndo={state.handleUndo}
      onRedo={state.handleRedo}
      canUndo={state.history.length > 0}
      canRedo={state.future.length > 0}
      walls={state.walls}
      onWallsChange={state.handleWallsChange}
      onBeginWallDragHistory={state.beginWallDragHistory}
      onEndWallDragHistory={state.endWallDragHistory}
      mode={state.mode}
      showFloorsPanel={showFloorsPanel}
      drawingType={state.drawingType}
      onModeChange={state.setMode}
      onCancelTool={() => { state.setMode('view'); state.setDrawingType(null); }}
      dimensions={state.dimensions}
      onAddDimension={state.handleAddDimension}
      onDimensionsChange={state.handleDimensionsChange}
      dimensionFontSize={state.dimensionFontSize}
      layers={state.layers}
      columns={state.elements.columns}
      windows={state.elements.windows}
      doors={state.elements.doors}
      texts={state.textManager.texts}
      regions={state.regionsManager.regions}
      stairs={state.stairManager.stairs}
      northArrows={state.elements.northArrows}
      updateNorthArrow={state.handleUpdateNorthArrow}
      frozen={false}
      onAddStairAtPoint={state.handleAddStairAtPoint}
      onUpdateStair={state.handleUpdateStair}
      onDeleteStair={state.handleDeleteStair}
      onPlaceColumn={state.handlePlaceColumn}
      onPlaceWindow={state.handlePlaceWindow}
      onPlaceDoor={state.handlePlaceDoor}
      onPlaceOpening={state.handlePlaceOpening}
      onDeleteOpening={state.handleDeleteOpening}
      updateOpening={state.handleUpdateOpening}
      onPlaceRegion={state.handlePlaceRegion}
      onDeleteRegion={state.handleDeleteRegion}
      updateColumn={state.handleUpdateColumn}
      updateWindow={state.handleUpdateWindow}
      updateDoor={state.handleUpdateDoor}
      onDeleteColumn={state.handleDeleteColumn}
      onDeleteWindow={state.handleDeleteWindow}
      onDeleteDoor={state.handleDeleteDoor}
      onAddText={state.handleAddText}
      onUpdateText={state.handleUpdateText}
      onDeleteText={state.handleDeleteText}
      onCopyText={state.handleCopyText}
      onOffsetHostedElement={state.handleOffsetHostedElement}
      onCopyElementByOffset={state.handleCopyElementByOffset}
      clipFrame={state.clipFrame}
      setClipFrame={state.setClipFrame}
      planImage={state.planImage}
      setPlanImage={state.setPlanImage}
      axes={state.axes}
      selectedAxisId={null}
      onUpdateAxis={state.handleUpdateAxis}
      onDeleteAxis={state.handleDeleteAxis}
      showGrid={showGrid}
      onToggleGrid={()=>setShowGrid(v=>!v)}
      axisBubbleSize={state.axisBubbleSize}
      onCopyAxis={state.handleCopyAxis}
      stairElements={state.stairElementManager.stairElements}
      selectedStairElementId={state.stairElementEdit.selectedId}
      onUpdateStairElement={state.stairElementManager.updateElement}
      onRotateStairElement={state.stairElementManager.rotateElementById}
      onDeleteStairElement={state.stairElementManager.removeElement}
      onCopyStairElement={state.handleCopyStairElement}
      stairElementEdit={state.stairElementEdit}
      orthogonalMode={state.orthogonalMode}
      onToggleOrthogonal={state.handleToggleOrthogonal}
      openings={state.elements.openings}
      activeFloor={state.activeFloor}
      maxFloor={state.maxFloor}
      showPreviousFloor={state.showPreviousFloor}
      onSetActiveFloor={state.handleSetActiveFloor}
      onAddFloor={state.handleAddFloor}
      onCopyFloor={state.handleCopyFloor}
      onDeleteFloor={state.handleDeleteFloor}
      onTogglePreviousFloor={state.handleTogglePreviousFloor}
      floorHeights={state.floorHeights}
      onSetFloorHeight={state.handleSetFloorHeight}
      roundCornerFirstWallId={state.roundCornerFirstWallId}
      roundedCorners={state.roundedCorners}
      pendingRoundedCorner={state.pendingRoundedCorner}
      onRoundCornerWallClick={state.handleRoundCornerWallClick}
      selectedRoundedCornerId={state.selectedRoundedCornerId}
      onSelectRoundedCorner={state.handleSelectRoundedCorner}
      onUpdateRoundedCorner={state.handleUpdateRoundedCorner}
      onCommitRoundedCorner={state.handleCommitRoundedCorner}
      onDeleteRoundedCorner={state.handleRemoveRoundedCorner}
      joinWallsPending={state.joinWallsPending}
      onJoinWallClick={state.handleJoinWallClick}
      onContourSelect={state.handleSelectContour}
      selectedContourId={state.selectedContourId}
      selectedContourWalls={state.selectedContourWalls}
      selectedContourProps={state.selectedContourProps}
      onUnlinkContour={state.handleUnlinkContour}
      contours={state.allContours}
      snapIndicators={state.snapIndicators}
      onCurvedDimWallClick={state.handleCurvedDimWallClick}
      setSnapIndicators={state.setSnapIndicators}
      balconyMode={state.balconyMode}
balconyFloor={state.balconyFloor}
contourHighlightIds={
  state.balconyMode && state.balconyFloor !== null
    ? state.walls
        .filter(w => (w.floor ?? 0) === state.balconyFloor && w.type === 'exterior' && (!w.kind || w.kind === 'wall'))
        .map(w => w.id)
    : (state.selectedContourWalls?.map(w => w.id) ?? [])
}
      theme={state.colorTheme}
    />
  );

  const quantities = {
    showQuantities: state.showQuantities,
    onToggle: () => state.setShowQuantities(prev => !prev),
    activeTab: state.activeTab,
    onTabChange: state.setActiveTab,
    walls: state.walls,
    columns: state.elements.columns,
    windows: state.elements.windows,
    doors: state.elements.doors,
    regions: state.regionsManager.regions,
    stairs: state.stairManager.stairs,
    stairElements: state.stairElementManager.stairElements,
    results: state.results,
    canShowQuantities: !!state.projectManager.currentProjectId,
    floorHeights: state.floorHeights,
    activeFloor: state.activeFloor,
    projectId: String(state.projectManager.currentProjectId ?? ""),
  };

  const topbar = (
    <TopToolbar
      mode={state.mode}
      drawingType={state.drawingType}
      onStartDrawing={t => { state.setDrawingType(t); state.setMode('drawing'); }}
      onUndo={state.handleUndo}
      onRedo={state.handleRedo}
      historyLength={state.history.length}
      futureLength={state.future.length}
      onAddAllDimensions={state.handleAddAllDimensions}
      onModeChange={m => { if (m === 'text') void addTextDirect(); else state.setMode(m); }}
      layers={state.layers}
      onToggleLayer={state.toggleLayer}
      onToggleAllLayers={state.toggleAllLayers}
      allUnlocked={state.allUnlocked}
      dimensionFontSize={state.dimensionFontSize}
      onDimensionFontSizeChange={state.setDimensionFontSize}
      onAddNorthArrow={state.handleAddNorthArrow}
      onAddAxes={state.handleAddAxes}
      axes={state.axes}
      onAddAxesFromWalls={state.handleAddAxesFromWalls}
      onDeleteAllAxes={state.handleDeleteAllAxes}
      showGrid={showGrid}
      onToggleGrid={() => setShowGrid(prev => !prev)}
      onDeleteAllDimensions={state.handleDeleteAllDimensions}
      globalTextSize={state.textManager.texts.length ? (state.textManager.texts.every(t => t.fontSize === state.textManager.texts[0].fontSize) ? Math.max(1, Math.min(100, Math.round(state.textManager.texts[0].fontSize * 100))) : NaN) : Math.round(state.globalTextSize * 100)}
      onGlobalTextSizeChange={v => state.handleApplyGlobalTextSize(v / 100)}
      globalFontFamily={state.globalFontFamily}
      onGlobalFontFamilyChange={state.handleApplyGlobalFontFamily}
      axisBubbleSize={state.axisBubbleSize}
      onAxisBubbleSizeChange={state.setAxisBubbleSize}
      onOpenMultiStairDialog={state.handleOpenMultiStairDialog}
      onSetDoorType={state.handleSetDoorType}
      onSetColumnShape={state.handleSetColumnShape}
      onStartCurvedWall={state.handleStartCurvedWall}
      onStartDrawingBoundary={state.handleStartDrawingBoundary}
      onStartCurvedLandBoundary={state.handleStartCurvedLandBoundary}
onStartBalconyMode={handleStartBalconyPicker}
      onStartDrawingHelperLine={state.handleStartDrawingHelperLine}
      onBuildFenceOnBoundaries={state.handleBuildFenceOnBoundaries}
      onDeleteAllHelperLines={state.handleDeleteAllHelperLines}
      onStartRoundCornerMode={state.handleStartRoundCornerMode}
      onStartJoinWallsMode={state.handleStartJoinWallsMode}
      joinWallsMode={state.mode === 'join-walls'}
      joinWallsCount={state.joinWallsPending.length}
      onConfirmJoinWalls={state.handleConfirmJoinWalls}
      onCancelJoinWalls={state.handleCancelJoinWallsMode}
      theme={state.colorTheme}
      onColorChange={state.updateColor}
      onResetColors={state.resetColorTheme}
    />
  );
  const sidebar = isSidebarOpen && (
  <div
    className="studio-project-modal-backdrop"
    onClick={() => setIsSidebarOpen(false)}
  >
    <section
      className="studio-project-modal"
      role="dialog"
      aria-modal="true"
      aria-label="إدارة المشاريع"
      dir="rtl"
      onClick={e => e.stopPropagation()}
    >
      <header className="studio-project-modal-header">
        <h3>📁 إدارة المشاريع</h3>
        <button type="button" aria-label="إغلاق" onClick={() => setIsSidebarOpen(false)}>✕</button>
      </header>

      <div className="studio-project-modal-body">
        <div className="studio-project-actions">
          <button type="button" onClick={newProject}>
            ➕ مشروع جديد
          </button>
          <button type="button" onClick={handleSaveClick}>
            💾 حفظ في الهاتف
          </button>
          {/* 🔧 زر الاستيراد — يفتح نافذة اختيار من مجلد المشاريع */}
          <button type="button" onClick={openProjectPicker}>
            📂 استيراد مشروع
          </button>

          <select
            aria-label="اختر مشروعاً"
            defaultValue=""
            onChange={e => e.target.value && load(e.target.value)}
          >
            <option value="">📂 اختر مشروعاً محفوظاً</option>
            {state.projectManager.projects.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          {state.projectManager.currentProjectId && (
            <button
              type="button"
              className="studio-project-danger"
              onClick={() => del(state.projectManager.currentProjectId!)}
            >
              🗑️ حذف المشروع المحدد
            </button>
          )}
        </div>

        <div className="studio-project-image-section">
          <h4>الصورة المستوردة</h4>
          <label className="studio-project-file-label">
            🖼️ استيراد صورة من الهاتف
            <input
              type="file"
              accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp"
              onChange={handleImageUpload}
            />
          </label>
          {state.planImage && (
            <div className="studio-project-image-actions">
              <p>حدد الصورة في مساحة الرسم، عاير ضلعاً معروفاً، ثم استخدم «استخراج كل الخطوط» لمعاينة تحويل الخطوط المرسومة إلى عناصر قابلة للتحرير.</p>
              <button type="button" onClick={handleLockImage}>
                {state.planImage.locked ? '🔓 فك قفل الصورة' : '🔒 قفل الصورة'}
              </button>
              <button type="button" className="studio-project-danger" onClick={handleDeleteImage}>
                🗑️ حذف الصورة
              </button>
            </div>
          )}
        </div>
      </div>

      <footer className="studio-project-modal-footer">
        <button type="button" onClick={() => setIsSidebarOpen(false)}>إغلاق</button>
      </footer>
    </section>
  </div>
);
  const getBoundaryLengthLabel = (
  first: Point,
  second: Point
) => {
  const pixelLength = Math.hypot(
    second.x - first.x,
    second.y - first.y
  );

  if (boundaryCalibration) {
    const realLength =
      pixelLength / boundaryCalibration.pixelsPerMeter;

    return `${realLength.toFixed(2)} م`;
  }

  return `${pixelLength.toFixed(1)} px`;
};

          return (
    <div className="app edit-studio-app" style={{height:'100dvh',overflow:'hidden',display:'flex',flexDirection:'column',minWidth:0,position:'relative'}}>

      <header className="header edit-studio-app-header" dir="ltr">
        
<div className="studio-brand" dir="rtl">
  
          <svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <path d="M3 44h42M9 44V18L24 5l15 13v26M16 44V12M32 44V12M21 44V30h6v14M9 26l7-5m16 0 7 5M12 33h4m16 0h4M12 39h4m16 0h4"/>
          </svg>
          
<div dir="rtl">
  <strong>البرنامج الشامل</strong>
  <small>المسقط - المنظور - حساب الكميات</small>
</div>
          
        </div>
        <div
          className={
            'studio-header-scroll-shell' +
            (headerScrollEdges.left ? ' has-scroll-left' : '') +
            (headerScrollEdges.right ? ' has-scroll-right' : '')
          }
        >
          <nav
            ref={headerActionsRef}
            className="studio-header-actions"
            dir="rtl"
            aria-label="أوامر المشروع"
          >
            <button type="button" onClick={()=>setIsSidebarOpen(true)}><StudioIcon name="file"/>جديد</button>
            <button type="button" onClick={()=>setIsSidebarOpen(true)}><StudioIcon name="folder"/>فتح</button>
            
<button
  type="button"
  onClick={handleSaveClick}
  style={{
    opacity: state.isDirty ? 1 : 0.4,
    transition: 'opacity 0.2s ease',
  }}
>
  <StudioIcon name="save" />
  حفظ
</button>
            
            
<div
  className="studio-current-project-tab"
  title="اسم المشروع الجاري العمل عليه"
  style={{
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '8px 14px',
    border: '1px solid #20b8c0',
    borderRadius: 11,
    whiteSpace: 'nowrap',
    background: 'rgba(32,184,192,0.08)',
    fontSize: 13,
    fontWeight: 700,
  }}
>
  {state.currentProjectName || 'لا يوجد مشروع حالي'}
</div>
                        <button
              type="button"
              onClick={() => setShowBoundaryWindow(true)}
              title="فتح أداة مستقلة لتحديد حدود الأرض"
              aria-haspopup="dialog"
            >
              <span aria-hidden="true">⌖</span>
              تحديد الحدود
            </button>

            <button
              type="button"
              onClick={toggleClip}
              title="إضافة الكليشة أو إزالتها"
              aria-pressed={!!state.clipFrame}
            >
              <StudioIcon name="square" />
              الكليشة
            </button>

            <button
              type="button"
              onClick={pdf}
              title="تصدير المخطط إلى PDF"
              disabled={!state.clipFrame}
            >
              <StudioIcon name="print" />
              PDF
            </button>

            <button type="button" onClick={()=>setShowView3D(true)}><StudioIcon name="cube"/>عرض 3D</button>
            <button type="button" aria-expanded={showStudioSettings} onClick={()=>setShowStudioSettings(v=>!v)}><StudioIcon name="settings"/>الإعدادات</button>
          </nav>
        </div>
      </header>

      {sidebar}
      {showBoundaryWindow && (
        <div
          className="studio-ui-modal-backdrop"
          role="presentation"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setShowBoundaryWindow(false);
          }}
          style={{
            position: 'fixed', inset: 0, zIndex: 12000,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 12, boxSizing: 'border-box', background: 'rgba(0,0,0,0.72)',
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="تحديد حدود الأرض"
            dir="rtl"
            onMouseDown={e => e.stopPropagation()}
            style={{
              position: 'relative',
              width: 'min(1100px, 100%)', height: 'min(850px, 94dvh)',
              minHeight: 0, display: 'flex', flexDirection: 'column',
              overflow: 'hidden', borderRadius: 16, background: 'var(--sd-bg, #fff)',
              color: 'var(--sd-text, #173247)', boxShadow: '0 18px 60px rgba(0,0,0,.4)',
            }}
          >
            
{/* عنوان نافذة تحديد حدود الأرض */}
<header
  style={{
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '10px 12px',
    borderBottom: '1px solid rgba(128,128,128,.25)',
  }}
>
  <strong
    style={{
      flex: 1,
      minWidth: 0,
      fontSize: 16,
      whiteSpace: 'nowrap',
    }}
  >
    تحديد حدود الأرض
  </strong>

  <label
    title="استيراد صورة"
    style={{
      flex: '0 1 auto',
      minWidth: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '8px 10px',
      borderRadius: 7,
      background: '#087f8c',
      color: '#fff',
      fontSize: 12,
      fontWeight: 700,
      whiteSpace: 'nowrap',
      cursor: 'pointer',
    }}
  >
    🖼️ استيراد صورة
    <input
      type="file"
      accept="image/*"
      onChange={handleBoundaryImageUpload}
      style={{ display: 'none' }}
    />
  </label>

  {boundaryImageUrl && (
    <button
      type="button"
      onClick={() => {
        if (
          window.confirm(
            'هل تريد حذف صورة الحدود ونتائج التحليل والرسومات المرتبطة بها؟'
          )
        ) {
          clearBoundaryImage();
        }
      }}
      title="حذف الصورة"
      style={{
        flex: '0 0 auto',
        padding: '8px 10px',
        border: '1px solid #dc3545',
        borderRadius: 7,
        background: '#fff',
        color: '#dc3545',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
    >
      🗑️ حذف الصورة
    </button>
  )}

  <button
    type="button"
    onClick={() => setShowBoundaryWindow(false)}
    aria-label="إغلاق نافذة تحديد الحدود"
    style={{
      flex: '0 0 34px',
      height: 34,
      border: '1px solid #888',
      borderRadius: 7,
      background: '#fff',
      color: '#333',
      fontSize: 22,
      cursor: 'pointer',
    }}
  >
    ×
  </button>
</header>

{/* شريط الأدوات — ثلاثة صفوف */}
<div
  style={{
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    padding: 8,
    borderBottom: '1px solid rgba(128,128,128,.2)',
    minWidth: 0,
  }}
>
  {/* تنسيق موحد للأزرار الرئيسية */}

  {/* الصف الأول */}
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '1.35fr 1fr 1fr 1fr',
      gap: 5,
      width: '100%',
      minWidth: 0,
    }}
  >
    {/* تحليل ومعايرة */}
    <details style={{ position: 'relative', minWidth: 0 }}>
      <summary
        style={{
          listStyle: 'none',
          boxSizing: 'border-box',
          width: '100%',
          minHeight: 38,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '7px 3px',
          border: '1px solid #087f8c',
          borderRadius: 7,
          background:
            boundaryDrawingMode === 'calibrate'
              ? '#087f8c'
              : '#fff',
          color:
            boundaryDrawingMode === 'calibrate'
              ? '#fff'
              : '#087f8c',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        ⚙ تحليل ومعايرة ▾
      </summary>

      <div
        style={{
          position: 'absolute',
          top: 'calc(100% + 5px)',
          right: 0,
          zIndex: 100,
          width: 220,
          maxWidth: '85vw',
          padding: 5,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          border: '1px solid #bbb',
          borderRadius: 8,
          background: '#fff',
          boxShadow: '0 4px 14px rgba(0,0,0,.2)',
        }}
      >
        <button
          type="button"
          disabled={!boundaryImageUrl || boundaryAnalyzing}
          onClick={e => {
            handleAnalyzeBoundary();
            e.currentTarget.closest('details')?.removeAttribute('open');
          }}
          style={{
            width: '100%',
            padding: 10,
            border: 'none',
            borderRadius: 6,
            background: '#fff',
            color: '#333',
            textAlign: 'right',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            opacity: boundaryImageUrl ? 1 : 0.5,
          }}
        >
          {boundaryAnalyzing
            ? 'جارٍ التحليل...'
            : '⌕ استخراج نقاط التقاطعات والخطوط'}
        </button>

        <button
          type="button"
          disabled={!boundaryExtraction}
          onClick={e => {
            setBoundaryPointMode(null);
            setBoundaryDrawingMode('calibrate');
            e.currentTarget.closest('details')?.removeAttribute('open');
          }}
          style={{
            width: '100%',
            padding: 10,
            border: 'none',
            borderRadius: 6,
            background:
              boundaryDrawingMode === 'calibrate'
                ? '#e0f2f1'
                : '#fff',
            color: '#333',
            textAlign: 'right',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            opacity: boundaryExtraction ? 1 : 0.5,
          }}
        >
          📏 ضبط مقياس الرسم
        </button>
      </div>
    </details>

    {/* رسم مضلع */}
    <button
      type="button"
      disabled={!boundaryExtraction}
      onClick={() => {
        setBoundaryPointMode(null);
        setBoundaryDrawingMode('polygon');
      }}
      style={{
        minWidth: 0,
        minHeight: 38,
        padding: '7px 3px',
        border: '1px solid #087f8c',
        borderRadius: 7,
        background:
          boundaryDrawingMode === 'polygon'
            ? '#087f8c'
            : '#fff',
        color:
          boundaryDrawingMode === 'polygon'
            ? '#fff'
            : '#087f8c',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        opacity: boundaryExtraction ? 1 : 0.5,
        whiteSpace: 'nowrap',
      }}
    >
      ▱ رسم مضلع
    </button>

    {/* رسم مسار */}
    <button
      type="button"
      disabled={!boundaryExtraction}
      onClick={() => {
  setBoundaryPointMode(null);
  setBoundaryDrawingMode('open-path');
  setBoundaryFinishPathCollapsed(false);
  setBoundaryFinishPathPosition({ x: 12, y: 12 });
}}
      style={{
        minWidth: 0,
        minHeight: 38,
        padding: '7px 3px',
        border: '1px solid #087f8c',
        borderRadius: 7,
        background:
          boundaryDrawingMode === 'open-path'
            ? '#087f8c'
            : '#fff',
        color:
          boundaryDrawingMode === 'open-path'
            ? '#fff'
            : '#087f8c',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        opacity: boundaryExtraction ? 1 : 0.5,
        whiteSpace: 'nowrap',
      }}
    >
      ／ رسم مسار
    </button>

    {/* إلغاء الرسم */}
    <button
      type="button"
      onClick={() => {
        if (
          window.confirm(
            'هل تريد حذف جميع المضلعات والمسارات التي قمت برسمها؟'
          )
        ) {
          setBoundaryPolygons([]);
          setBoundaryOpenPaths([]);
          setBoundaryDraftPoints([]);
          setBoundaryDrawingMode('pan');

          studioNotify('تم حذف جميع المضلعات والمسارات المرسومة.');
        }
      }}
      style={{
        minWidth: 0,
        minHeight: 38,
        padding: '7px 3px',
        border: '1px solid #dc3545',
        borderRadius: 7,
        background: '#fff',
        color: '#dc3545',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
    >
      ✕ إلغاء الرسم
    </button>
  </div>

  {/* الصف الثاني */}
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '0.9fr 0.9fr 1.3fr',
      gap: 5,
      width: '100%',
      minWidth: 0,
    }}
  >
    {/* اختيار النقاط */}
    <button
      type="button"
      disabled={!boundaryExtraction}
      onClick={() => {
        setBoundaryDrawingMode('pan');
        setBoundaryPointMode(
          boundaryPointMode === 'select-points'
            ? null
            : 'select-points'
        );
      }}
      style={{
        minWidth: 0,
        minHeight: 38,
        padding: '6px 2px',
        border: '1px solid #087f8c',
        borderRadius: 7,
        background:
          boundaryPointMode === 'select-points'
            ? '#087f8c'
            : '#fff',
        color:
          boundaryPointMode === 'select-points'
            ? '#fff'
            : '#087f8c',
        fontSize: 11,
        fontWeight: 700,
        cursor: 'pointer',
        opacity: boundaryExtraction ? 1 : 0.5,
        whiteSpace: 'nowrap',
      }}
    >
      ✓ اختيار النقاط
    </button>

    {/* تعديل النقاط */}
    <button
      type="button"
      disabled={!boundaryExtraction}
      onClick={() => {
        setBoundaryDrawingMode('pan');
        setBoundaryPointMode(
          boundaryPointMode === 'edit-points'
            ? null
            : 'edit-points'
        );
        setBoundarySelectedJunctions([]);
        setBoundarySelectionHistory([]);
      }}
      style={{
        minWidth: 0,
        minHeight: 38,
        padding: '6px 2px',
        border: '1px solid #087f8c',
        borderRadius: 7,
        background:
          boundaryPointMode === 'edit-points'
            ? '#087f8c'
            : '#fff',
        color:
          boundaryPointMode === 'edit-points'
            ? '#fff'
            : '#087f8c',
        fontSize: 11,
        fontWeight: 700,
        cursor: 'pointer',
        opacity: boundaryExtraction ? 1 : 0.5,
        whiteSpace: 'nowrap',
      }}
    >
      ✥ تعديل النقاط
    </button>

    {/* التصدير — قائمة واجهة فقط، دون تنفيذ الوظائف حالياً */}
    <details style={{ position: 'relative', minWidth: 0 }}>
      <summary
        style={{
          listStyle: 'none',
          boxSizing: 'border-box',
          width: '100%',
          minHeight: 38,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '7px 3px',
          border: '1px solid #087f8c',
          borderRadius: 7,
          background: '#087f8c',
          color: '#fff',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        ⇧ تصدير إلى شاشة الرسم ▾
      </summary>

      <div
        style={{
          position: 'absolute',
top: 'calc(100% + 5px)',
left: 0,
right: 'auto',
zIndex: 100,
width: 'min(220px, calc(100vw - 24px))',
maxWidth: 'none',
          padding: 5,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          border: '1px solid #bbb',
          borderRadius: 8,
          background: '#fff',
          boxShadow: '0 4px 14px rgba(0,0,0,.2)',
        }}
      >
        <button
  type="button"
  disabled={!boundaryCalibration || boundaryPolygons.length === 0}
  onClick={e => {
    setBoundaryPointMode(null);
    setBoundaryDrawingMode('pan');
    setBoundaryExportMode('select-land');
    studioNotify('انقر على المضلع الذي يمثل أرض البناء.');
    e.currentTarget.closest('details')?.removeAttribute('open');
  }}
  style={{
    padding: 10,
    border: 'none',
    borderRadius: 6,
    background:
      boundarySelectedLandPolygon !== null ? '#e0f2f1' : '#fff',
    color: '#333',
    textAlign: 'right',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    opacity: (!boundaryCalibration || boundaryPolygons.length === 0) ? 0.5 : 1,
  }}
>
  ▱ اختيار مضلع أرض البناء
  {boundarySelectedLandPolygon !== null && ' ✓'}
</button>

        <button
  type="button"
  disabled={!boundaryCalibration || boundarySelectedLandPolygon === null}
  onClick={e => {
    setBoundaryPointMode(null);
    setBoundaryDrawingMode('pan');
    setBoundaryExportMode('select-adjacent');
    setBoundaryExportPanelCollapsed(false);
    studioNotify('انقر على المضلعات والمسارات المجاورة لتحديدها، ثم اضغط «حفظ الاختيار».');
    e.currentTarget.closest('details')?.removeAttribute('open');
  }}
  style={{
    padding: 10,
    border: 'none',
    borderRadius: 6,
    background:
      (boundarySelectedAdjacentPolygons.length > 0 ||
       boundarySelectedAdjacentPaths.length > 0)
        ? '#e0f2f1'
        : '#fff',
    color: '#333',
    textAlign: 'right',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    opacity: (!boundaryCalibration || boundarySelectedLandPolygon === null) ? 0.5 : 1,
  }}
>
  ▱ اختيار مضلعات ومسارات مجاورة
  {(boundarySelectedAdjacentPolygons.length > 0 ||
    boundarySelectedAdjacentPaths.length > 0) &&
    ` (${boundarySelectedAdjacentPolygons.length + boundarySelectedAdjacentPaths.length})`}
</button>

        <button
  type="button"
  disabled={!boundaryCalibration || boundarySelectedLandPolygon === null}
  onClick={e => {
    exportBoundaryToCanvas();
    e.currentTarget.closest('details')?.removeAttribute('open');
  }}
  style={{
    padding: 10,
    border: 'none',
    borderRadius: 6,
    background:
      (boundaryCalibration && boundarySelectedLandPolygon !== null)
        ? '#087f8c'
        : '#e0f2f1',
    color:
      (boundaryCalibration && boundarySelectedLandPolygon !== null)
        ? '#fff'
        : '#087f8c',
    textAlign: 'right',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
    opacity: (!boundaryCalibration || boundarySelectedLandPolygon === null) ? 0.5 : 1,
  }}
>
  ✓ اعتماد وتصدير إلى شاشة الرسم
</button>
      </div>
    </details>
  </div>

  {/* الصف الثالث */}
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: '1.05fr 0.55fr 0.65fr 0.55fr 0.85fr 1.35fr',
      gap: 5,
      width: '100%',
      minWidth: 0,
    }}
  >
    {/* تحريك */}
    <button
  type="button"
  onClick={() => {
    setBoundaryPointMode(null);
    setBoundaryDrawingMode('pan');
    setBoundaryExportMode(null);
  }}
  style={{
    minWidth: 0,
    minHeight: 38,
    padding: '7px 2px',
    border: '1px solid #087f8c',
    borderRadius: 7,
    background:
      boundaryDrawingMode === 'pan' &&
      boundaryPointMode === null &&
      boundaryExportMode === null
        ? '#087f8c'
        : '#fff',
    color:
      boundaryDrawingMode === 'pan' &&
      boundaryPointMode === null &&
      boundaryExportMode === null
        ? '#fff'
        : '#087f8c',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  }}
>
  ✋ تحريك
</button>

    {/* تكبير */}
    <button
      type="button"
      onClick={() =>
        setBoundaryZoom(v => Math.min(5, v * 1.25))
      }
      title="تكبير الصورة"
      style={{
        minWidth: 0,
        minHeight: 38,
        border: '1px solid #087f8c',
        borderRadius: 7,
        background: '#fff',
        color: '#087f8c',
        fontSize: 19,
        fontWeight: 700,
        cursor: 'pointer',
      }}
    >
      +
    </button>

    {/* نسبة التكبير */}
    <div
      style={{
        minWidth: 0,
        minHeight: 38,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid rgba(128,128,128,.35)',
        borderRadius: 7,
        background: 'rgba(128,128,128,.07)',
        fontSize: 11,
        fontWeight: 700,
        direction: 'ltr',
      }}
    >
      {Math.round(boundaryZoom * 100)}%
    </div>

    {/* تصغير */}
    <button
      type="button"
      onClick={() =>
        setBoundaryZoom(v => Math.max(0.25, v / 1.25))
      }
      title="تصغير الصورة"
      style={{
        minWidth: 0,
        minHeight: 38,
        border: '1px solid #087f8c',
        borderRadius: 7,
        background: '#fff',
        color: '#087f8c',
        fontSize: 19,
        fontWeight: 700,
        cursor: 'pointer',
      }}
    >
      −
    </button>

    {/* رجوع */}
    <button
      type="button"
      onClick={undoBoundaryPoint}
      disabled={
        boundaryPointMode === 'select-points'
          ? boundarySelectionHistory.length === 0
          : (
              boundaryDraftPoints.length === 0 &&
              boundaryOpenPaths.length === 0 &&
              boundaryPolygons.length === 0 &&
              boundaryCalibrationPoints.length === 0
            )
      }
      style={{
        minWidth: 0,
        minHeight: 38,
        padding: '7px 2px',
        border: '1px solid #888',
        borderRadius: 7,
        background: '#fff',
        color: '#333',
        fontSize: 11,
        fontWeight: 700,
        cursor: 'pointer',
        opacity: (
          boundaryPointMode === 'select-points'
            ? boundarySelectionHistory.length > 0
            : (
                boundaryDraftPoints.length > 0 ||
                boundaryOpenPaths.length > 0 ||
                boundaryPolygons.length > 0 ||
                boundaryCalibrationPoints.length > 0
              )
        ) ? 1 : 0.5,
        whiteSpace: 'nowrap',
      }}
    >
      ↶ رجوع
    </button>

    {/* إعادة الضبط */}
    <button
      type="button"
      onClick={() => {
        setBoundaryZoom(1);
        setBoundaryPan({ x: 0, y: 0 });
        activePointersRef.current.clear();
        boundaryPinchRef.current = null;
        boundaryDragRef.current = null;
      }}
      title="إعادة ضبط العرض"
      style={{
        minWidth: 0,
        minHeight: 38,
        padding: '7px 2px',
        border: '1px solid #087f8c',
        borderRadius: 7,
        background: '#fff',
        color: '#087f8c',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      }}
    >
      ↺ إعادة ضبط
    </button>
  </div>
</div>

            
{boundaryDrawingMode === 'calibrate' && (
  <div
    style={{
      position: 'absolute',
      top: boundaryCalibrationPosition.y,
      left: boundaryCalibrationPosition.x,
      zIndex: 30,
      width: 'min(520px, calc(100% - 24px))',
      borderRadius: 10,
      background: 'rgba(255,255,255,0.97)',
      border: '1px solid #087f8c',
      boxShadow: '0 4px 16px rgba(0,0,0,0.22)',
      color: '#173247',
      overflow: 'hidden',
    }}
  >
    {/* شريط العنوان القابل للسحب */}
    <div
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);

        boundaryCalibrationDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          originX: boundaryCalibrationPosition.x,
          originY: boundaryCalibrationPosition.y,
        };
      }}
      onPointerMove={e => {
        const drag = boundaryCalibrationDragRef.current;

        if (!drag || drag.pointerId !== e.pointerId) return;

        setBoundaryCalibrationPosition({
          x: Math.max(
            0,
            Math.min(
              e.currentTarget.parentElement!.parentElement!.clientWidth - 100,
              drag.originX + e.clientX - drag.startX
            )
          ),
          y: Math.max(
            0,
            Math.min(
              e.currentTarget.parentElement!.parentElement!.clientHeight - 45,
              drag.originY + e.clientY - drag.startY
            )
          ),
        });
      }}
      onPointerUp={e => {
        if (
          boundaryCalibrationDragRef.current?.pointerId === e.pointerId
        ) {
          boundaryCalibrationDragRef.current = null;
        }
      }}
      onPointerCancel={() => {
        boundaryCalibrationDragRef.current = null;
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        padding: '10px 12px',
        background: '#087f8c',
        color: '#fff',
        cursor: 'grab',
        touchAction: 'none',
        userSelect: 'none',
        fontWeight: 700,
      }}
    >
      <span>📏 معايرة المقياس — اسحب لتحريك النافذة</span>

      <button
        type="button"
        onPointerDown={e => e.stopPropagation()}
        onClick={() =>
          setBoundaryCalibrationCollapsed(v => !v)
        }
        style={{
          border: '1px solid rgba(255,255,255,0.6)',
          borderRadius: 6,
          background: 'transparent',
          color: '#fff',
          padding: '4px 10px',
          cursor: 'pointer',
          fontWeight: 700,
        }}
      >
        {boundaryCalibrationCollapsed ? '＋' : '−'}
      </button>
    </div>

    {/* محتوى المعايرة القابل للطي */}
    {!boundaryCalibrationCollapsed && (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          padding: 10,
        }}
      >
        <span>
          اختر نقطتي طرف الضلع على الصورة، ثم أدخل طوله الحقيقي بالمتر:
        </span>

        <input
          type="number"
          min="0"
          step="any"
          value={boundaryCalibrationDistance}
          onChange={e =>
            setBoundaryCalibrationDistance(e.target.value)
          }
          placeholder="طول الضلع بالمتر"
        />

        <button
          type="button"
          onClick={saveBoundaryCalibration}
          disabled={
            boundaryCalibrationPoints.length !== 2 ||
            !boundaryCalibrationDistance ||
            Number(boundaryCalibrationDistance) <= 0
          }
        >
          اعتماد المعايرة
        </button>

        <button
          type="button"
          onClick={() => {
            setBoundaryCalibrationPoints([]);
            setBoundaryCalibrationDistance('');
            setBoundaryCalibration(null);
          }}
        >
          إعادة اختيار النقطتين
        </button>
      </div>
    )}
  </div>
)}
                                               <div
              onPointerDown={e => {
  if (!boundaryImageUrl) return;

  // وضع اختيار النقاط المرجعية أو تعديل مواقعها.
  if (boundaryPointMode !== null) {
    if (activePointersRef.current.size > 0) return;

    const index = findNearestBoundaryJunction(
      e.clientX,
      e.clientY
    );

    if (index === null) {
      studioNotify('اقترب من إحدى النقاط المرشحة.');
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);

    if (boundaryPointMode === 'select-points') {

  // حفظ حالة الاختيار السابقة قبل تغييرها.
  setBoundarySelectionHistory(previous => [
    ...previous,
    [...boundarySelectedJunctions],
  ]);

  // إضافة النقطة أو إلغاء اختيارها.
  setBoundarySelectedJunctions(previous =>
    previous.includes(index)
      ? previous.filter(item => item !== index)
      : [...previous, index]
  );

} else {
      boundaryJunctionDragRef.current = {
        pointerId: e.pointerId,
        index,
      };

      activePointersRef.current.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
      });
    }

    return;
  }

  // أوضاع الرسم والمعايرة تسمح بإصبع واحد فقط.
  if (boundaryDrawingMode !== 'pan') {
    if (activePointersRef.current.size > 0) return;

    activePointersRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
    });

    e.currentTarget.setPointerCapture(e.pointerId);

    handleBoundaryDrawingClick(e.clientX, e.clientY);
    return;
  }

  activePointersRef.current.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY,
  });

  e.currentTarget.setPointerCapture(e.pointerId);

  const pointers = Array.from(
    activePointersRef.current.values()
  );

  if (pointers.length === 1) {
    boundaryDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: boundaryPan.x,
      originY: boundaryPan.y,
    };

    return;
  }

  if (pointers.length === 2) {
    boundaryDragRef.current = null;

    const [first, second] = pointers;

    const distance = Math.hypot(
      second.x - first.x,
      second.y - first.y
    );

    if (!distance) return;

    const midpoint = {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
    };

    const rect =
      boundaryImageStageRef.current?.getBoundingClientRect();

    if (!rect) return;

    const centerClient = {
      x: rect.left + rect.width / 2 - boundaryPan.x,
      y: rect.top + rect.height / 2 - boundaryPan.y,
    };

    boundaryPinchRef.current = {
      startDistance: distance,
      startZoom: boundaryZoom,
      startPan: { ...boundaryPan },
      startMidpoint: midpoint,
      centerClient,
    };
  }
}}

              onPointerMove={e => {
  // تحريك النقطة المحددة إلى الموقع الجديد.
  const junctionDrag = boundaryJunctionDragRef.current;

  if (
    junctionDrag &&
    junctionDrag.pointerId === e.pointerId
  ) {
    const newPoint = boundaryClientToImage(
      e.clientX,
      e.clientY
    );

    if (newPoint) {
      setBoundaryEditedJunctions(previous => ({
        ...previous,
        [junctionDrag.index]: newPoint,
      }));
    }

    return;
  }

  const active = activePointersRef.current;

  if (!active.has(e.pointerId)) return;

  active.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY,
  });

  const pointers = Array.from(active.values());

  if (pointers.length === 2 && boundaryPinchRef.current) {
    const pinch = boundaryPinchRef.current;

    const [first, second] = pointers;

    const distance = Math.hypot(
      second.x - first.x,
      second.y - first.y
    );

    if (!distance || !pinch.startDistance) return;

    const midpoint = {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
    };

    const nextZoom = Math.max(
      0.25,
      Math.min(
        5,
        pinch.startZoom * (distance / pinch.startDistance)
      )
    );

    // تحديد النقطة الأصلية تحت منتصف الإصبعين.
    const imageOffset = {
      x:
        (
          pinch.startMidpoint.x -
          pinch.centerClient.x -
          pinch.startPan.x
        ) / pinch.startZoom,

      y:
        (
          pinch.startMidpoint.y -
          pinch.centerClient.y -
          pinch.startPan.y
        ) / pinch.startZoom,
    };

    // الحفاظ على النقطة تحت منتصف الإصبعين.
    const nextPan = {
      x:
        midpoint.x -
        pinch.centerClient.x -
        imageOffset.x * nextZoom,

      y:
        midpoint.y -
        pinch.centerClient.y -
        imageOffset.y * nextZoom,
    };

    setBoundaryZoom(nextZoom);
    setBoundaryPan(nextPan);

    return;
  }

  // التحريك بإصبع واحد.
  if (pointers.length === 1 && boundaryDragRef.current) {
    const drag = boundaryDragRef.current;

    if (drag.pointerId !== e.pointerId) return;

    setBoundaryPan({
      x: drag.originX + (e.clientX - drag.startX),
      y: drag.originY + (e.clientY - drag.startY),
    });
  }
}}

              onPointerUp={e => {
  if (
    boundaryJunctionDragRef.current?.pointerId === e.pointerId
  ) {
    boundaryJunctionDragRef.current = null;
    activePointersRef.current.delete(e.pointerId);
    return;
  }

  activePointersRef.current.delete(e.pointerId);

  boundaryPinchRef.current = null;
  boundaryDragRef.current = null;

  const remaining = Array.from(
    activePointersRef.current.entries()
  );

  if (remaining.length === 1) {
    const [pointerId, position] = remaining[0];

    boundaryDragRef.current = {
      pointerId,
      startX: position.x,
      startY: position.y,
      originX: boundaryPan.x,
      originY: boundaryPan.y,
    };
  }
}}

              onPointerCancel={e => {
  if (
    boundaryJunctionDragRef.current?.pointerId === e.pointerId
  ) {
    boundaryJunctionDragRef.current = null;
    activePointersRef.current.delete(e.pointerId);
    return;
  }

  activePointersRef.current.delete(e.pointerId);

  boundaryPinchRef.current = null;
  boundaryDragRef.current = null;
}}

              onWheel={e => {
                if (!boundaryImageUrl) return;

                e.preventDefault();

                setBoundaryZoom(v =>
                  Math.max(
                    0.25,
                    Math.min(5, v * (e.deltaY < 0 ? 1.12 : 0.89))
                  )
                );
              }}

              style={{
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
                padding: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                touchAction: 'none',
                cursor: boundaryImageUrl ? 'grab' : 'default',

                background:
                  'repeating-conic-gradient(#e8edf0 0% 25%, #f5f7f8 0% 50%) 50% / 22px 22px',
              }}
            >

              {boundaryImageUrl ? (

<div
  ref={boundaryImageStageRef}
  style={{
    position: 'relative',
    display: 'block',
    width: 'fit-content',
    height: 'fit-content',
    maxWidth: '100%',
    maxHeight: '100%',
    flex: '0 1 auto',
    lineHeight: 0,
    transform: `translate(${boundaryPan.x}px, ${boundaryPan.y}px) scale(${boundaryZoom})`,
    transformOrigin: 'center center',
  }}
>

    <img
      src={boundaryImageUrl}
      alt="صورة المخطط المراد تحديد حدوده"
      draggable={false}
      
style={{
  display: 'block',
  width: '100%',
  height: '100%',
  maxWidth: '100%',
  maxHeight: '100%',
  objectFit: 'contain',
  userSelect: 'none',
  pointerEvents: 'none',
}}

    />

    {boundaryExtraction && (
      <svg
        viewBox={`0 0 ${boundaryExtraction.sourceWidth} ${boundaryExtraction.sourceHeight}`}
        preserveAspectRatio="xMidYMid meet"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        {boundaryExtraction.paths.map((path, index) => (
          <polyline
            key={`path-${index}`}
            points={path
              .map(point => `${point.x},${point.y}`)
              .join(' ')}
            fill="none"
            stroke="#00d084"
            strokeWidth={Math.max(
              2,
              boundaryExtraction.sourceWidth / 700
            )}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

        {boundaryExtraction.junctions.map((originalPoint, index) => {
          if (
            boundaryRetainedJunctions !== null &&
            !boundaryRetainedJunctions.includes(index)
          ) {
            return null;
          }

          const point =
            boundaryEditedJunctions[index] ?? originalPoint;

          const isSelected =
            boundarySelectedJunctions.includes(index);

          const isEdited =
            boundaryEditedJunctions[index] !== undefined;

          return (
            <circle
              key={`junction-${index}`}
              cx={point.x}
              cy={point.y}
              r={Math.max(4, boundaryExtraction.sourceWidth / 350)}
              fill={
                isSelected ? '#00c853'
                : isEdited ? '#9c27b0'
                : point.kind === 'intersection' ? '#ff3030'
                : point.kind === 'endpoint' ? '#ffb300'
                : '#2196f3'
              }
              stroke="#ffffff"
              strokeWidth={Math.max(1.5, boundaryExtraction.sourceWidth / 1500)}
            />
          );
        })}
                {/* المضلعات المكتملة */}
{boundaryPolygons.map((polygon, index) => {
  const isLand = boundarySelectedLandPolygon === index;
  const isAdjacent = boundarySelectedAdjacentPolygons.includes(index);
  const selectableLand = boundaryExportMode === 'select-land';
  const selectableAdjacent = boundaryExportMode === 'select-adjacent';
  const selectable = selectableLand || selectableAdjacent;

  return (
    <polygon
      key={`boundary-polygon-${index}`}
      points={polygon
        .map(point => `${point.x},${point.y}`)
        .join(' ')}
      fill={
        isLand
          ? 'rgba(46,125,50,0.30)'
          : isAdjacent
          ? 'rgba(33,150,243,0.25)'
          : 'rgba(46,125,50,0.12)'
      }
      stroke={
        isLand
          ? '#1b5e20'
          : isAdjacent
          ? '#1976d2'
          : '#2e7d32'
      }
      strokeWidth={Math.max(
        isLand || isAdjacent ? 5 : 3,
        boundaryExtraction.sourceWidth / (isLand || isAdjacent ? 400 : 600)
      )}
      strokeLinejoin="round"
      style={{
        pointerEvents: selectable ? 'auto' : 'none',
        cursor: selectable ? 'pointer' : 'default',
      }}
      onPointerDown={e => {
        if (!selectable) return;
        e.stopPropagation();
        if (selectableLand) {
          setBoundarySelectedLandPolygon(index);
          setBoundaryExportMode(null);
          studioNotify(`تم تحديد المضلع رقم ${index + 1} كمضلع أرض البناء.`);
        } else if (selectableAdjacent) {
          if (index === boundarySelectedLandPolygon) {
            studioNotify('هذا هو مضلع أرض البناء، لا يمكن اختياره كمجاور.');
            return;
          }
          setBoundarySelectedAdjacentPolygons(prev =>
            prev.includes(index)
              ? prev.filter(i => i !== index)
              : [...prev, index]
          );
        }
      }}
    />
  );
})}

        {/* أطوال أضلاع المضلعات */}
        {boundaryPolygons.map((polygon, polygonIndex) =>
          polygon.map((point, index) => {
            const nextPoint = polygon[
              (index + 1) % polygon.length
            ];

            const midX = (point.x + nextPoint.x) / 2;
            const midY = (point.y + nextPoint.y) / 2;

            return (
              <text
                key={`polygon-length-${polygonIndex}-${index}`}
                x={midX}
                y={midY}
                fill="#1565c0"
                fontSize={Math.max(
                  16,
                  boundaryExtraction.sourceWidth / 90
                )}
                fontWeight="bold"
                textAnchor="middle"
                dominantBaseline="middle"
                stroke="#ffffff"
                strokeWidth={Math.max(
                  4,
                  boundaryExtraction.sourceWidth / 350
                )}
                paintOrder="stroke"
              >
                {getBoundaryLengthLabel(point, nextPoint)}
              </text>
            );
          })
        )}

        {/* المسارات المفتوحة المكتملة */}
{boundaryOpenPaths.map((path, index) => {
  const isAdjacent = boundarySelectedAdjacentPaths.includes(index);
  const selectable = boundaryExportMode === 'select-adjacent';

  return (
    <polyline
      key={`boundary-open-${index}`}
      points={path
        .map(point => `${point.x},${point.y}`)
        .join(' ')}
      fill="none"
      stroke={isAdjacent ? '#1976d2' : '#2196f3'}
      strokeWidth={Math.max(
        isAdjacent ? 5 : 3,
        boundaryExtraction.sourceWidth / (isAdjacent ? 400 : 600)
      )}
      strokeLinejoin="round"
      strokeLinecap="round"
      style={{
        pointerEvents: selectable ? 'auto' : 'none',
        cursor: selectable ? 'pointer' : 'default',
      }}
      onPointerDown={e => {
        if (!selectable) return;
        e.stopPropagation();
        setBoundarySelectedAdjacentPaths(prev =>
          prev.includes(index)
            ? prev.filter(i => i !== index)
            : [...prev, index]
        );
      }}
    />
  );
})}

        {/* أطوال أضلاع المسارات المفتوحة */}
        {boundaryOpenPaths.map((path, pathIndex) =>
          path.slice(1).map((point, index) => {
            const previousPoint = path[index];

            const midX = (previousPoint.x + point.x) / 2;
            const midY = (previousPoint.y + point.y) / 2;

            return (
              <text
                key={`open-length-${pathIndex}-${index}`}
                x={midX}
                y={midY}
                fill="#1565c0"
                fontSize={Math.max(
                  16,
                  boundaryExtraction.sourceWidth / 90
                )}
                fontWeight="bold"
                textAnchor="middle"
                dominantBaseline="middle"
                stroke="#ffffff"
                strokeWidth={Math.max(
                  4,
                  boundaryExtraction.sourceWidth / 350
                )}
                paintOrder="stroke"
              >
                {getBoundaryLengthLabel(previousPoint, point)}
              </text>
            );
          })
        )}

        {/* المسار الجاري رسمه */}
        {boundaryDraftPoints.length > 0 && (
          <>
            <polyline
              points={boundaryDraftPoints
                .map(point => `${point.x},${point.y}`)
                .join(' ')}
              fill="none"
              stroke="#ff9800"
              strokeWidth={Math.max(
                3,
                boundaryExtraction.sourceWidth / 600
              )}
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {boundaryDraftPoints.map((point, index) => (
              <circle
                key={`draft-point-${index}`}
                cx={point.x}
                cy={point.y}
                r={Math.max(
                  6,
                  boundaryExtraction.sourceWidth / 250
                )}
                fill="#ff9800"
                stroke="#ffffff"
                strokeWidth={2}
              />
            ))}
          </>
        )}

        {/* أطوال أضلاع الرسم الجاري */}
        {boundaryDraftPoints.slice(1).map((point, index) => {
          const previousPoint = boundaryDraftPoints[index];

          const midX = (previousPoint.x + point.x) / 2;
          const midY = (previousPoint.y + point.y) / 2;

          return (
            <text
              key={`draft-length-${index}`}
              x={midX}
              y={midY}
              fill="#e65100"
              fontSize={Math.max(
                16,
                boundaryExtraction.sourceWidth / 90
              )}
              fontWeight="bold"
              textAnchor="middle"
              dominantBaseline="middle"
              stroke="#ffffff"
              strokeWidth={Math.max(
                4,
                boundaryExtraction.sourceWidth / 350
              )}
              paintOrder="stroke"
            >
              {getBoundaryLengthLabel(previousPoint, point)}
            </text>
          );
        })}

        {boundaryCalibrationPoints.length === 2 && (
          <line
            x1={boundaryCalibrationPoints[0].x}
            y1={boundaryCalibrationPoints[0].y}
            x2={boundaryCalibrationPoints[1].x}
            y2={boundaryCalibrationPoints[1].y}
            stroke="#e91e63"
            strokeWidth={4}
            strokeDasharray="10 6"
          />
        )}

        {boundaryCalibrationPoints.map((point, index) => (
          <circle
            key={`boundary-calibration-${index}`}
            cx={point.x}
            cy={point.y}
            r={9}
            fill="#e91e63"
            stroke="#ffffff"
            strokeWidth={3}
          />
        ))}
      </svg>
    )}
  </div>
) : (
                <div style={{
                  textAlign: 'center',
                  padding: 24,
                  maxWidth: 440,
                }}>

                  <div aria-hidden="true" style={{ fontSize: 42 }}>
                    ▧
                  </div>

                  <h3 style={{ margin: '12px 0 6px' }}>
                    مساحة عمل مستقلة
                  </h3>

                  <p style={{
                    margin: 0,
                    lineHeight: 1.8,
                    fontSize: 13,
                    opacity: .75,
                  }}>
                    استورد صورة المخطط هنا. هذه النافذة منفصلة عن استيراد الصورة المستخدم في مساحة الرسم الرئيسية.
                  </p>

                </div>

              )}
{/* نافذة إدارة النقاط المرجعية العائمة */}
{boundaryPointMode === 'select-points' && boundaryExtraction && (
  <div
    onPointerDown={e => {
      e.stopPropagation();
    }}
    onPointerMove={e => {
      e.stopPropagation();

      const drag = boundaryPointManagerDragRef.current;

      if (!drag || drag.pointerId !== e.pointerId) return;

      const parent = e.currentTarget.parentElement;
      if (!parent) return;

      const parentRect = parent.getBoundingClientRect();
      const panelRect = e.currentTarget.getBoundingClientRect();

      const maxX = Math.max(
        0,
        parentRect.width - panelRect.width - 8
      );

      const maxY = Math.max(
        0,
        parentRect.height - panelRect.height - 8
      );

      const nextX = Math.max(
        0,
        Math.min(
          maxX,
          drag.originX + e.clientX - drag.startX
        )
      );

      const nextY = Math.max(
        0,
        Math.min(
          maxY,
          drag.originY + e.clientY - drag.startY
        )
      );

      setBoundaryPointManagerPosition({
        x: nextX,
        y: nextY,
      });
    }}
    onPointerUp={e => {
      e.stopPropagation();

      if (
        boundaryPointManagerDragRef.current?.pointerId ===
        e.pointerId
      ) {
        boundaryPointManagerDragRef.current = null;
      }
    }}
    onPointerCancel={e => {
      e.stopPropagation();
      boundaryPointManagerDragRef.current = null;
    }}
    style={{
      position: 'absolute',
      left: boundaryPointManagerPosition.x,
      top: boundaryPointManagerPosition.y,
      zIndex: 40,
      width: 250,
      maxWidth: 'calc(100% - 24px)',
      boxSizing: 'border-box',
      direction: 'rtl',
      background: '#ffffff',
      color: '#222222',
      border: '1px solid #087f8c',
      borderRadius: 9,
      boxShadow: '0 4px 18px rgba(0,0,0,.25)',
      overflow: 'hidden',
      touchAction: 'none',
    }}
  >

    {/* رأس النافذة: منطقة السحب */}
    <div
      onPointerDown={e => {
        e.stopPropagation();

        if (e.button !== 0 && e.pointerType === 'mouse') return;

        e.preventDefault();

        boundaryPointManagerDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          originX: boundaryPointManagerPosition.x,
          originY: boundaryPointManagerPosition.y,
        };

        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        padding: '9px 10px',
        background: '#087f8c',
        color: '#ffffff',
        cursor: 'grab',
        userSelect: 'none',
        touchAction: 'none',
      }}
    >
      <strong style={{ fontSize: 12 }}>
        إدارة النقاط المرجعية
      </strong>

      <span style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
        {boundarySelectedJunctions.length} محددة
      </span>

      <button
        type="button"
        onPointerDown={e => e.stopPropagation()}
        onClick={e => {
          e.stopPropagation();

          setBoundaryPointManagerCollapsed(previous => !previous);
        }}
        title={
          boundaryPointManagerCollapsed
            ? 'توسيع النافذة'
            : 'طي النافذة'
        }
        style={{
          width: 25,
          height: 25,
          padding: 0,
          border: '1px solid rgba(255,255,255,.6)',
          borderRadius: 5,
          background: 'rgba(255,255,255,.15)',
          color: '#ffffff',
          fontSize: 17,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {boundaryPointManagerCollapsed ? '+' : '−'}
      </button>
    </div>

    {/* محتويات النافذة */}
    {!boundaryPointManagerCollapsed && (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          padding: 9,
        }}
      >

        <div
          style={{
            padding: '7px 8px',
            borderRadius: 6,
            background: '#eef6f7',
            color: '#333333',
            fontSize: 12,
            textAlign: 'center',
          }}
        >
          عدد النقاط المختارة:
          {' '}
          <strong>
            {boundarySelectedJunctions.length}
          </strong>
        </div>

        {/* الإبقاء على المحددة وحذف البقية */}
        <button
          type="button"
          disabled={boundarySelectedJunctions.length === 0}
          onClick={() => {
            if (!boundarySelectedJunctions.length) {
              studioNotify('اختر النقاط التي تريد الاحتفاظ بها أولاً.');
              return;
            }

            setBoundaryRetainedJunctions(
              [...boundarySelectedJunctions].sort(
                (a, b) => a - b
              )
            );

            setBoundarySelectedJunctions([]);
            setBoundarySelectionHistory([]);
            setBoundaryPointMode(null);

            studioNotify(
              'تم الاحتفاظ بالنقاط المحددة وإخفاء بقية النقاط.'
            );
          }}
          style={{
            padding: '9px 7px',
            border: 'none',
            borderRadius: 6,
            background: '#087f8c',
            color: '#ffffff',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            opacity: boundarySelectedJunctions.length ? 1 : 0.5,
          }}
        >
          ✓ الإبقاء على المحددة وحذف البقية
        </button>

        {/* إلغاء التحديد */}
        <button
          type="button"
          onClick={() => {
            setBoundarySelectedJunctions([]);
            setBoundarySelectionHistory([]);
          }}
          style={{
            padding: '9px 7px',
            border: '1px solid #bbbbbb',
            borderRadius: 6,
            background: '#ffffff',
            color: '#333333',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          إلغاء التحديد
        </button>

                {/* إظهار جميع النقاط */}
        {boundaryRetainedJunctions !== null && (
          <button
            type="button"
            onClick={() => {
              setBoundaryRetainedJunctions(null);
              setBoundarySelectedJunctions([]);
              setBoundarySelectionHistory([]);

              studioNotify('تم إظهار جميع النقاط المرشحة.');
            }}
            style={{
              padding: '9px 7px',
              border: '1px solid #087f8c',
              borderRadius: 6,
              background: '#ffffff',
              color: '#087f8c',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            إظهار جميع النقاط
          </button>
        )}

      </div>
    )}

  </div>
)}

{/* 🟢 نافذة إدارة التصدير العائمة — تم نقلها داخل الـ modal */}
{boundaryExportMode === 'select-adjacent' && boundaryExtraction && (
  <div
    onPointerDown={e => e.stopPropagation()}
    onPointerMove={e => {
      e.stopPropagation();
      const drag = boundaryExportPanelDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const parent = e.currentTarget.parentElement;
      if (!parent) return;
      const parentRect = parent.getBoundingClientRect();
      const panelRect = e.currentTarget.getBoundingClientRect();
      const maxX = Math.max(0, parentRect.width - panelRect.width - 8);
      const maxY = Math.max(0, parentRect.height - panelRect.height - 8);
      const nextX = Math.max(0, Math.min(maxX, drag.originX + e.clientX - drag.startX));
      const nextY = Math.max(0, Math.min(maxY, drag.originY + e.clientY - drag.startY));
      setBoundaryExportPanelPosition({ x: nextX, y: nextY });
    }}
    onPointerUp={e => {
      e.stopPropagation();
      if (boundaryExportPanelDragRef.current?.pointerId === e.pointerId) {
        boundaryExportPanelDragRef.current = null;
      }
    }}
    onPointerCancel={e => {
      e.stopPropagation();
      boundaryExportPanelDragRef.current = null;
    }}
    style={{
      position: 'absolute',
      left: boundaryExportPanelPosition.x,
      top: boundaryExportPanelPosition.y,
      zIndex: 40,
      width: 260,
      maxWidth: 'calc(100% - 24px)',
      boxSizing: 'border-box',
      direction: 'rtl',
      background: '#ffffff',
      color: '#222222',
      border: '1px solid #087f8c',
      borderRadius: 9,
      boxShadow: '0 4px 18px rgba(0,0,0,.25)',
      overflow: 'hidden',
      touchAction: 'none',
    }}
  >
    {/* رأس النافذة: منطقة السحب */}
    <div
      onPointerDown={e => {
        e.stopPropagation();
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        boundaryExportPanelDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          originX: boundaryExportPanelPosition.x,
          originY: boundaryExportPanelPosition.y,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        padding: '9px 10px',
        background: '#087f8c',
        color: '#ffffff',
        cursor: 'grab',
        userSelect: 'none',
        touchAction: 'none',
      }}
    >
      <strong style={{ fontSize: 12 }}>
        اختيار مضلعات ومسارات مجاورة
      </strong>
      <button
        type="button"
        onPointerDown={e => e.stopPropagation()}
        onClick={e => {
          e.stopPropagation();
          setBoundaryExportPanelCollapsed(prev => !prev);
        }}
        title={boundaryExportPanelCollapsed ? 'توسيع النافذة' : 'طي النافذة'}
        style={{
          width: 25,
          height: 25,
          padding: 0,
          border: '1px solid rgba(255,255,255,.6)',
          borderRadius: 5,
          background: 'rgba(255,255,255,.15)',
          color: '#ffffff',
          fontSize: 17,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {boundaryExportPanelCollapsed ? '+' : '−'}
      </button>
    </div>

    {/* محتوى النافذة */}
    {!boundaryExportPanelCollapsed && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: 9 }}>
        <div style={{
          padding: '7px 8px',
          borderRadius: 6,
          background: '#eef6f7',
          fontSize: 12,
          textAlign: 'center',
        }}>
          المضلعات المجاورة: <strong>{boundarySelectedAdjacentPolygons.length}</strong>
        </div>
        <div style={{
          padding: '7px 8px',
          borderRadius: 6,
          background: '#eef6f7',
          fontSize: 12,
          textAlign: 'center',
        }}>
          المسارات المفتوحة: <strong>{boundarySelectedAdjacentPaths.length}</strong>
        </div>

        {/* حفظ الاختيار */}
        <button
          type="button"
          onClick={() => {
            setBoundaryExportMode(null);
            setBoundaryExportPanelCollapsed(false);
            studioNotify(
              `تم حفظ ${boundarySelectedAdjacentPolygons.length} مضلعاً و${boundarySelectedAdjacentPaths.length} مساراً. اضغط «اعتماد وتصدير» للتصدير.`
            );
          }}
          style={{
            padding: '9px 7px',
            border: 'none',
            borderRadius: 6,
            background: '#087f8c',
            color: '#ffffff',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          ✓ حفظ الاختيار
        </button>

        {/* إلغاء تحديد الكل */}
        <button
          type="button"
          onClick={() => {
            setBoundarySelectedAdjacentPolygons([]);
            setBoundarySelectedAdjacentPaths([]);
          }}
          style={{
            padding: '9px 7px',
            border: '1px solid #bbbbbb',
            borderRadius: 6,
            background: '#ffffff',
            color: '#333333',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          إلغاء تحديد الكل
        </button>

        {/* إلغاء الوضع */}
        <button
          type="button"
          onClick={() => {
            setBoundaryExportMode(null);
            setBoundaryExportPanelCollapsed(false);
          }}
          style={{
            padding: '9px 7px',
            border: '1px solid #bbbbbb',
            borderRadius: 6,
            background: '#ffffff',
            color: '#333333',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          إغلاق
        </button>
      </div>
    )}
  </div>
)}

{/* 🟢 نافذة إنهاء رسم المسار المفتوح العائمة — تم نقلها داخل الـ modal */}
{boundaryDrawingMode === 'open-path' && (
  <div
    onPointerDown={e => e.stopPropagation()}
    onPointerMove={e => {
      e.stopPropagation();
      const drag = boundaryFinishPathDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const parent = e.currentTarget.parentElement;
      if (!parent) return;
      const parentRect = parent.getBoundingClientRect();
      const panelRect = e.currentTarget.getBoundingClientRect();
      const maxX = Math.max(0, parentRect.width - panelRect.width - 8);
      const maxY = Math.max(0, parentRect.height - panelRect.height - 8);
      const nextX = Math.max(0, Math.min(maxX, drag.originX + e.clientX - drag.startX));
      const nextY = Math.max(0, Math.min(maxY, drag.originY + e.clientY - drag.startY));
      setBoundaryFinishPathPosition({ x: nextX, y: nextY });
    }}
    onPointerUp={e => {
      e.stopPropagation();
      if (boundaryFinishPathDragRef.current?.pointerId === e.pointerId) {
        boundaryFinishPathDragRef.current = null;
      }
    }}
    onPointerCancel={e => {
      e.stopPropagation();
      boundaryFinishPathDragRef.current = null;
    }}
    style={{
      position: 'absolute',
      left: boundaryFinishPathPosition.x,
      top: boundaryFinishPathPosition.y,
      zIndex: 45,
      width: 250,
      maxWidth: 'calc(100% - 24px)',
      boxSizing: 'border-box',
      direction: 'rtl',
      background: '#ffffff',
      color: '#222222',
      border: '1px solid #087f8c',
      borderRadius: 9,
      boxShadow: '0 4px 18px rgba(0,0,0,.25)',
      overflow: 'hidden',
      touchAction: 'none',
    }}
  >
    {/* رأس النافذة: منطقة السحب */}
    <div
      onPointerDown={e => {
        e.stopPropagation();
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        boundaryFinishPathDragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          originX: boundaryFinishPathPosition.x,
          originY: boundaryFinishPathPosition.y,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        padding: '9px 10px',
        background: '#087f8c',
        color: '#ffffff',
        cursor: 'grab',
        userSelect: 'none',
        touchAction: 'none',
      }}
    >
      <strong style={{ fontSize: 12 }}>
        ／ إنهاء رسم المسار المفتوح
      </strong>
      <button
        type="button"
        onPointerDown={e => e.stopPropagation()}
        onClick={e => {
          e.stopPropagation();
          setBoundaryFinishPathCollapsed(prev => !prev);
        }}
        title={boundaryFinishPathCollapsed ? 'توسيع النافذة' : 'طي النافذة'}
        style={{
          width: 25,
          height: 25,
          padding: 0,
          border: '1px solid rgba(255,255,255,.6)',
          borderRadius: 5,
          background: 'rgba(255,255,255,.15)',
          color: '#ffffff',
          fontSize: 17,
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {boundaryFinishPathCollapsed ? '+' : '−'}
      </button>
    </div>

    {/* محتوى النافذة */}
    {!boundaryFinishPathCollapsed && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: 9 }}>
        <div style={{
          padding: '7px 8px',
          borderRadius: 6,
          background: '#eef6f7',
          fontSize: 12,
          textAlign: 'center',
        }}>
          عدد النقاط المختارة:
          {' '}
          <strong>{boundaryDraftPoints.length}</strong>
        </div>

        <div style={{
          fontSize: 11,
          color: '#555',
          textAlign: 'center',
          lineHeight: 1.5,
        }}>
          انقر على النقاط المرشحة لإضافتها، ثم اضغط «موافق» لإنهاء المسار.
        </div>

        {/* زر «موافق» — إنهاء المسار */}
        <button
          type="button"
          disabled={boundaryDraftPoints.length < 2}
          onClick={() => {
            finishBoundaryOpenPath();
            setBoundaryDraftPoints([]);
            setBoundaryDrawingMode('pan');
            setBoundaryFinishPathCollapsed(false);
          }}
          style={{
            padding: '10px 7px',
            border: 'none',
            borderRadius: 6,
            background:
              boundaryDraftPoints.length >= 2 ? '#087f8c' : '#b0b8bc',
            color: '#ffffff',
            fontSize: 12,
            fontWeight: 700,
            cursor: boundaryDraftPoints.length >= 2 ? 'pointer' : 'not-allowed',
            opacity: boundaryDraftPoints.length >= 2 ? 1 : 0.7,
          }}
        >
          ✓ موافق — إنهاء وحفظ المسار
        </button>

        {/* زر «إلغاء المسار الحالي» */}
        <button
          type="button"
          disabled={boundaryDraftPoints.length === 0}
          onClick={() => {
            setBoundaryDraftPoints([]);
            setBoundaryDrawingMode('pan');
            setBoundaryFinishPathCollapsed(false);
          }}
          style={{
            padding: '9px 7px',
            border: '1px solid #bbbbbb',
            borderRadius: 6,
            background: '#ffffff',
            color: '#333333',
            fontSize: 12,
            cursor: boundaryDraftPoints.length === 0 ? 'not-allowed' : 'pointer',
            opacity: boundaryDraftPoints.length === 0 ? 0.5 : 1,
          }}
        >
          ✕ إلغاء المسار الحالي
        </button>
      </div>
    )}
  </div>
)}

            </div>


          </section>
  </div>
)}
   
                  {showStudioSettings&&<div className="studio-settings-overlay" onClick={()=>setShowStudioSettings(false)}>
        <div className="studio-settings-panel" dir="rtl" role="dialog" aria-label="إعدادات التطبيق" onClick={e=>e.stopPropagation()}>
          <div className="studio-settings-heading"><strong><StudioIcon name="settings" size={20}/> إعدادات التطبيق</strong><button type="button" onClick={()=>setShowStudioSettings(false)} aria-label="إغلاق">×</button></div>
          <div className="studio-settings-row"><div><strong>الوضع الليلي</strong><small>تغيير مظهر الواجهة وشاشة الرسم</small></div><button type="button" className={'studio-settings-switch'+(studioDark?' is-on':'')} role="switch" aria-checked={studioDark} onClick={changeStudioAppearance}><span/></button></div>
          <div className="studio-settings-row"><div><strong>المظهر الحالي</strong><small>{studioDark?'داكن':'فاتح'}</small></div><StudioIcon name={studioDark?'moon':'sun'} size={21}/></div>
        </div>
      </div>}

      <div className="edit-studio-topbar-area" style={{flexShrink:0,minWidth:0,position:'relative',zIndex:100}}>{topbar}</div>

      <div ref={canvasRef} className="edit-studio-canvas-area" style={{flex:1,minHeight:0,minWidth:0,position:'relative',overflow:'hidden'}}>
        <div className="studio-canvas-host">{canvas}</div>
        {state.balconyMode && state.balconyFloor !== null && (
  <div style={{
    position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
    zIndex: 500, padding: '10px 16px', borderRadius: 10, background: '#087f8c',
    color: '#fff', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12,
    boxShadow: '0 6px 20px rgba(0,0,0,0.35)'
  }}>
    <span>
  🏗 وضع البلكونة — سقف الدور {state.balconyFloor === 0 ? 'الأرضي' : state.balconyFloor}
  {' — '}مسقط الدور {state.balconyFloor + 1}
</span>
    <button type="button" onClick={() => state.handleEndBalconyMode()}
      style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #fff',
        background: 'transparent', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>
      إنهاء
    </button>
  </div>
)}
        {!state.showQuantities && <QuantitiesPanel {...quantities} display="all" />}
        <StudioDrawingRail
          mode={state.mode}
          drawingType={state.drawingType}
          onStartDrawing={type=>{state.setDrawingType(type);state.setMode('drawing');}}
          onCurvedWall={state.handleStartCurvedWall}
          onBoundary={state.handleStartDrawingBoundary}
          balconyMode={state.balconyMode}
onStartBalconyMode={handleStartBalconyPicker}
onStartCurvedLandBoundary={state.handleStartCurvedLandBoundary}
          onHelperLine={state.handleStartDrawingHelperLine}
          onFence={state.handleBuildFenceOnBoundaries}
          onStairs={state.handleOpenMultiStairDialog}
          onDimensions={state.handleAddAllDimensions}
          onAxes={state.handleAddAxesFromWalls}
          showFloorsPanel={showFloorsPanel}
          onToggleFloorsPanel={() => setShowFloorsPanel(v => !v)}
          onCancel={()=>{
  if (state.balconyMode) state.handleEndBalconyMode();
  else { state.setMode('view'); state.setDrawingType(null); }
}}
        />
      </div>

      {state.showQuantities && <QuantitiesPanel {...quantities} display="all" />}

      {studioDialog && (
        
<div
  className="studio-ui-modal-backdrop"
  role="presentation"
  style={{
    position: 'fixed',
    inset: 0,
    zIndex: 10000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    boxSizing: 'border-box',
    background: 'rgba(0, 0, 0, 0.65)',
  }}
  onMouseDown={e => {
    if (e.target === e.currentTarget) {
      closeStudioDialog(studioDialog.kind === 'three-way' ? 'cancel' : null);
    }
  }}
>
  
        
          
<div
  className="studio-ui-modal"
  role="dialog"
  aria-modal="true"
  aria-label={studioDialog.title}
  dir="rtl"
  style={{
    position: 'relative',
    width: 'min(400px, 100%)',
    maxHeight: 'calc(100dvh - 32px)',
    overflowY: 'auto',
    boxSizing: 'border-box',
    background: '#ffffff',
    color: '#173247',
    borderRadius: 14,
    padding: 20,
    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.35)',
  }}
>
  
          
            <div className="studio-ui-modal-header">
              <strong>{studioDialog.title}</strong>
              <button type="button" aria-label="إغلاق النافذة" onClick={() => closeStudioDialog(studioDialog.kind === 'three-way' ? 'cancel' : null)}>×</button>
            </div>
            {studioDialog.message && <p className="studio-ui-modal-description">{studioDialog.message}</p>}
            {studioDialog.kind === 'input' && (
              <input className="studio-ui-modal-input" autoFocus
                value={studioDialog.value}
                onFocus={e => e.currentTarget.select()}
                onChange={e => setStudioDialog(d => d ? {...d, value: e.target.value} : d)}
                onKeyDown={e => {
                  if (e.key === 'Escape') closeStudioDialog(null);
                  if (e.key === 'Enter' && studioDialog.value.trim()) closeStudioDialog(studioDialog.value.trim());
                }} />
            )}
            <div className="studio-ui-modal-actions">
              {studioDialog.kind === 'three-way' ? (
                <>
                  <button type="button" className="is-primary"
                    onClick={() => closeStudioDialog('save')}>
                    {studioDialog.confirmLabel || 'حفظ'}
                  </button>
                  <button type="button"
                    onClick={() => closeStudioDialog('cancel')}>
                    {studioDialog.cancelLabel || 'إلغاء'}
                  </button>
                  <button type="button"
                    className={studioDialog.tertiaryDestructive ? 'is-danger' : ''}
                    onClick={() => closeStudioDialog('discard')}>
                    {studioDialog.tertiaryLabel || 'خروج بدون حفظ'}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className={studioDialog.destructive ? 'is-danger' : 'is-primary'}
                    disabled={studioDialog.kind === 'input' && !studioDialog.value.trim()}
                    onClick={() => closeStudioDialog(studioDialog.kind === 'input' ? studioDialog.value.trim() : true)}>
                    {studioDialog.confirmLabel}
                  </button>
                  <button type="button" onClick={() => closeStudioDialog(null)}>إلغاء</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {savePromptVisible && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
        }}>
          <div className="studio-project-compact" style={{
            background: 'var(--sd-bg)', borderRadius: 16, padding: 14, maxWidth: 280, width: '100%',
            boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
          }}>
            <h3 style={{ margin: '0 0 12px 0', color: 'var(--sd-text)', fontSize: 17, textAlign: 'center' }}>
              💾 حفظ المشروع
            </h3>
            <p style={{ margin: '0 0 12px 0', color: 'var(--sd-text)', fontSize: 13, textAlign: 'center' }}>
              أدخل اسم المشروع (نفس الاسم = تحديث، اسم جديد = إنشاء جديد)
            </p>
            <input
              type="text"
              value={savePromptValue}
              onChange={e => setSavePromptValue(e.target.value)}
              onFocus={e => e.target.select()}
              autoFocus
              dir="rtl"
              style={{
                width: '100%', padding: 12, borderRadius: 10, border: '2px solid #00509e',
                fontSize: 15, fontFamily: 'Cairo, sans-serif', textAlign: 'right',
                boxSizing: 'border-box', marginBottom: 16,
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') handleSavePromptConfirm();
                if (e.key === 'Escape') handleSavePromptCancel();
              }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={handleSavePromptConfirm}
                style={{
                  flex: 1, padding: '12px', borderRadius: 10, border: 'none',
                  background: '#102b45', color: '#fff', fontWeight: 700,
                  fontSize: 15, cursor: 'pointer',
                }}
              >
                💾 حفظ
              </button>
              <button
                onClick={handleSavePromptCancel}
                style={{
                  flex: 1, padding: '12px', borderRadius: 10,
                  border: '2px solid #ccc', background: 'var(--sd-field)',
                  color: 'var(--sd-text)', fontWeight: 700, fontSize: 15, cursor: 'pointer',
                }}
              >
                ✖ إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {exitPromptVisible && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div className="studio-project-compact"
            style={{
              background: 'var(--sd-bg)',
              borderRadius: 16,
              padding: 14,
              maxWidth: 280,
              width: '100%',
              boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 48, marginBottom: 12 }}>⚠️</div>
            <h3 style={{ margin: '0 0 12px 0', color: 'var(--sd-text)', fontSize: 18 }}>
              لديك تغييرات غير محفوظة
            </h3>
            <p style={{ margin: '0 0 20px 0', color: 'var(--sd-text)', fontSize: 14, lineHeight: 1.6 }}>
              هل تريد حفظ التعديلات قبل الخروج من التطبيق؟
            </p>
            <label style={{ display: 'block', marginBottom: 12, textAlign: 'right', color: 'var(--sd-text)', fontSize: 14 }}>
              اسم المشروع
              <input
                type="text"
                value={exitProjectName}
                onChange={e => setExitProjectName(e.target.value)}
                dir="rtl"
                style={{ display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6,
                  padding: 10, borderRadius: 8, border: '1px solid #8ba6bf', fontSize: 15 }}
              />
            </label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                disabled={!exitProjectName.trim()}
                onClick={handleExitWithSave}
                style={{
                  padding: '12px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#102b45',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 15,
                  cursor: 'pointer',
                }}
              >
                💾 حفظ وخروج
              </button>
              <button
                onClick={handleExitWithoutSave}
                style={{
                  padding: '12px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#dc3545',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: 15,
                  cursor: 'pointer',
                }}
              >
                🚪 خروج بدون حفظ
              </button>
              <button
                onClick={handleCancelExit}
                style={{
                  padding: '12px',
                  borderRadius: 10,
                  border: '2px solid #ccc',
                  background: 'var(--sd-field)',
                  color: 'var(--sd-text)',
                  fontWeight: 700,
                  fontSize: 15,
                  cursor: 'pointer',
                }}
              >
                ✖ إلغاء الخروج
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🔧 نافذة اختيار ملف من مجلد المشاريع */}
      <ProjectFolderPicker
        open={showProjectPicker}
        onClose={() => setShowProjectPicker(false)}
        onPickProject={importFromProjectsFolder}
        onPickElsewhere={() => {
          setShowProjectPicker(false);
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.json,application/json';
          input.style.display = 'none';
          document.body.appendChild(input);
          input.onchange = (ev) => {
            void importFromElsewhere(ev as unknown as React.ChangeEvent<HTMLInputElement>);
            document.body.removeChild(input);
          };
          input.click();
        }}
      />

      {state.showStairDialog && (
        <StairSettingsDialog
          onClose={state.handleCloseStairDialog}
          onInsertStep={(config) => {
            state.handleInsertStepMode(config);
          }}
          onInsertLanding={(config) => {
            state.handleInsertLandingMode(config);
          }}
        />
      )}

      {state.pendingRoundedCorner && (() => {
        const wallA = state.walls.find(w => w.id === state.pendingRoundedCorner!.wallAId);
        const wallB = state.walls.find(w => w.id === state.pendingRoundedCorner!.wallBId);
        if (!wallA || !wallB) return null;
        const lenA = Math.hypot(wallA.end.x - wallA.start.x, wallA.end.y - wallA.start.y);
        const lenB = Math.hypot(wallB.end.x - wallB.start.x, wallB.end.y - wallB.start.y);
        const maxRadius = Math.min(lenA, lenB) / 2;
        return (
          <RoundedCornerDialog
            initialRadius={state.pendingRoundedCorner!.radius}
            maxRadius={maxRadius}
            onRadiusChange={state.handleUpdatePendingRadius}
            onConfirm={state.handleConfirmPendingRoundedCorner}
            onCancel={state.handleCancelPendingRoundedCorner}
          />
        );
      })()}

      {showView3D && (
        <View3DPanel
          roundedCorners={state.roundedCorners}
          walls={state.walls}
          windows={state.elements.windows}
          doors={state.elements.doors}
          openings={state.elements.openings}
          columns={state.elements.columns}
          stairs={state.stairManager.stairs}
          stairElements={state.stairElementManager.stairElements}
          floorHeights={state.floorHeights}
          maxFloor={state.maxFloor}
          settings={state.view3dSettings}
          onUpdateWindow={state.handleUpdateWindow}
  onUpdateDoor={state.handleUpdateDoor}
  onUpdateOpening={state.handleUpdateOpening}
  onUpdateColumn={state.handleUpdateColumn}
          onChange={state.handleUpdate3DSettings}
          onUpdateFloorOverride={state.handleUpdateFloorOverride}
          onClearFloorOverride={state.handleClearFloorOverride}  
          onClose={() => setShowView3D(false)}
        />
      )}
      {/* نافذة اختيار سقف البلكونة */}
{showBalconyFloorPicker && (
  <div className="studio-ui-modal-backdrop" role="presentation"
    onMouseDown={e => { if (e.target === e.currentTarget) setShowBalconyFloorPicker(false); }}
    style={{ position: 'fixed', inset: 0, zIndex: 13000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, background: 'rgba(0,0,0,0.65)' }}>
    <div className="studio-ui-modal" role="dialog" aria-modal="true" aria-label="رسم البلكونات" dir="rtl"
      style={{ position: 'relative', width: 'min(420px, 100%)', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto',
        padding: 20, background: '#fff', color: '#173247', borderRadius: 14, boxShadow: '0 16px 48px rgba(0,0,0,.35)' }}>
      <div className="studio-ui-modal-header">
        <strong>🏗 رسم البلكونات</strong>
        <button type="button" aria-label="إغلاق" onClick={() => setShowBalconyFloorPicker(false)}>×</button>
      </div>
      <p className="studio-ui-modal-description">
        اختر سقف الدور الذي تريد إضافة البلكونة عليه. ثم استخدم «جدار خارجي» أو «جدار منحني» لرسم البلكونة.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
  {state.maxFloor === 0 ? (
    <p style={{ margin: 0, padding: 12, background: '#fff3cd', color: '#856404',
      border: '1px solid #ffeeba', borderRadius: 8, fontSize: 13, lineHeight: 1.7 }}>
      لا يمكن إضافة بلكونة — لا يوجد دور فوق أي سقف. أضف دوراً أولاً من زر «الأدوار».
    </p>
  ) : (
    Array.from({ length: state.maxFloor }, (_, i) => i).reverse().map(roofFloor => (
      <button key={roofFloor} type="button" onClick={() => handleStartBalconyMode(roofFloor)}
        style={{ padding: '12px 14px', borderRadius: 9, border: '1px solid #087f8c',
          background: '#fff', color: '#087f8c', fontWeight: 700, fontSize: 14,
          cursor: 'pointer', textAlign: 'right' }}>
        سقف الدور {roofFloor === 0 ? 'الأرضي' : `الـ ${roofFloor}`}
        <span style={{ fontSize: 11, color: '#666', marginRight: 8 }}>
          (رسم في مسقط الدور {roofFloor + 1})
        </span>
      </button>
    ))
  )}
</div>
      <div className="studio-ui-modal-actions" style={{ justifyContent: 'flex-end' }}>
        <button type="button" onClick={() => setShowBalconyFloorPicker(false)}>إلغاء</button>
      </div>
    </div>
  </div>
)}
    </div>
  );
}

const btnStyles = {
  btn: {
    padding: '10px',
    borderRadius: 6,
    border: '1px solid #ccc',
    background: '#f0f0f0',
    cursor: 'pointer',
    fontSize: 14,
    textAlign: 'center' as const,
  },
  btnPrimary: {
    padding: '10px',
    borderRadius: 6,
    border: '1px solid #00509e',
    background: '#00509e',
    color: '#fff',
    cursor: 'pointer',
    fontSize: 14,
  },
  btnDanger: {
    padding: '10px',
    borderRadius: 6,
    border: '1px solid #dc3545',
    background: '#dc3545',
    color: '#fff',
    cursor: 'pointer',
    fontSize: 14,
  },
};
            
