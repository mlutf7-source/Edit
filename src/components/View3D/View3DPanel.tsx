import type { PickTarget } from './Pickable';
import { WallsSection, WindowsSection, DoorsSection, CorniceSection } from './View3DSettingsSections';
import { resolveSettingsForFloor, type FacadeBlock } from './view3dTypes';
import React, { useCallback, useDeferredValue, useRef, useState } from 'react';
import { Scene3D, type Scene3DHandle, type CameraPreset, type CaptureOptions } from './Scene3D';
import { View3DSettingsDialog } from './View3DSettingsDialog';
import { StudioIcon, type StudioIconName } from '../Toolbar/StudioIcon';
import type { ArchitecturalElement, OutdoorElement, SavedCameraView, View3DSettings } from './view3dTypes';
import type { RoundedCorner, Wall, Window as WindowType, Door, Opening, Column, Stair, StairElement } from '../../core/types';
import { getWallActualLength } from '../../core/curvedWallGeometry';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Capacitor } from '@capacitor/core';
interface Props {
  walls: Wall[];
  roundedCorners?: RoundedCorner[];
  windows: WindowType[];
  doors: Door[];
  openings: Opening[];
  columns: Column[];
  stairs: Stair[];
  stairElements: StairElement[];
  floorHeights: number[];
  maxFloor: number;
  settings: View3DSettings;
  onChange: (settings: View3DSettings) => void;
    onUpdateFloorOverride: (floor: number, patch: Partial<View3DSettings>) => void;
  onClearFloorOverride: (floor: number) => void;
  onClose: () => void;
  // ✅ دوال تحديث العناصر 2D
  onUpdateWindow?: (id: string, patch: Partial<WindowType>) => void;
  onUpdateDoor?: (id: string, patch: Partial<Door>) => void;
  onUpdateOpening?: (id: string, patch: Partial<Opening>) => void;
  onUpdateColumn?: (id: string, patch: Partial<Column>) => void;
}
const CAMERA_BUTTONS: { preset: CameraPreset; label: string; icon: StudioIconName }[] = [
  { preset: 'top', label: 'أعلى', icon: 'eye' },
  { preset: 'front', label: 'أمام', icon: 'home' },
  { preset: 'back', label: 'خلف', icon: 'home' },
  { preset: 'right', label: 'يمين', icon: 'chevron-right' },
  { preset: 'left', label: 'يسار', icon: 'chevron-left' },
  { preset: '3d', label: 'زاوية', icon: 'cube' },
];
const buttonBase: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  gap: 7, minHeight: 38, padding: '8px 12px', borderRadius: 9,
  border: '1px solid rgba(79, 202, 226, .42)', background: '#123149',
  color: '#e7f8ff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
  fontFamily: 'inherit', whiteSpace: 'nowrap',
};
// ✅ مكوّن فرعي جديد للوحة خصائص العنصر المحدد
const SelectedElementEditor = ({
  selected, windows, doors, openings, columns, settings, onChange, onUpdateWindow, onUpdateDoor, onUpdateOpening, onUpdateColumn, onClose
}: any) => {
  if (!selected) return null;

  let element: any = null;
  let type = '';
  if (selected.kind === 'window') { element = windows.find((w: any) => w.id === selected.id); type = 'نافذة'; }
  else if (selected.kind === 'door') { element = doors.find((d: any) => d.id === selected.id); type = 'باب'; }
  else if (selected.kind === 'opening') { element = openings.find((o: any) => o.id === selected.id); type = 'فتحة'; }
  else if (selected.kind === 'column') { element = columns.find((c: any) => c.id === selected.id); type = 'عمود'; }
  else if (selected.kind === 'outdoorElement') { element = settings.outdoorElements?.find((e: any) => e.id === selected.id); type = 'عنصر خارجي'; }

  if (!element) return null;

  const inputStyle: React.CSSProperties = { width: '100%', background: '#0a1a2b', color: '#e7f4fb', border: '1px solid #2b5068', borderRadius: 6, padding: '6px 8px', fontSize: 13 };

  const updateOutdoor = (patch: any) => {
    onChange({ 
      ...settings, 
      outdoorElements: settings.outdoorElements.map((el: any) => el.id === element.id ? { ...el, ...patch } : el) 
    });
  };

  // ✅ دوال تحديث العناصر 2D
  const update2D = (patch: any) => {
    if (selected.kind === 'window') onUpdateWindow?.(element.id, patch);
    else if (selected.kind === 'door') onUpdateDoor?.(element.id, patch);
    else if (selected.kind === 'opening') onUpdateOpening?.(element.id, patch);
    else if (selected.kind === 'column') onUpdateColumn?.(element.id, patch);
  };

  // ✅ دوال تحديث خصائص العرض 3D
  const overrideKey = `${selected.kind}Overrides`;
  const overrides = (settings as any)[overrideKey]?.[element.id] || {};
  const displaySettings = { ...settings, ...overrides };

  const updateOverride = (patch: Partial<View3DSettings>) => {
    onChange({
      ...settings,
      [overrideKey]: {
        ...((settings as any)[overrideKey] || {}),
        [element.id]: { ...((settings as any)[overrideKey]?.[element.id] || {}), ...patch }
      }
    });
  };

  return (
    <div dir="rtl" style={{position:'absolute', top: 100, right: 8, width:'min(340px, 90vw)', maxHeight:'65%', overflowY:'auto', background:'#102338', padding:12, zIndex:15, border:'1px solid #31566c', borderRadius:10, color:'#e7f4fb', boxShadow: '0 8px 24px rgba(0,0,0,0.4)'}}>
      
      {/* رأس اللوحة (زر الإغلاق) */}
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12, borderBottom:'1px solid #2b5068', paddingBottom:8}}>
        <strong style={{fontSize:15, color:'#4bd5ed'}}>تعديل {type} منفرداً</strong>
        <button style={{background:'transparent', border:'none', color:'#e7f4fb', fontSize:24, cursor:'pointer'}} onClick={onClose}>×</button>
      </div>

      {/* =========================================
          خصائص العنصر الخارجي (البيئة)
          ========================================= */}
      {selected.kind === 'outdoorElement' ? (
        <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12}}>
          <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>الموقع X<input type="number" step="0.1" value={element.x} onChange={e => updateOutdoor({ x: Number(e.target.value) })} style={inputStyle} /></label>
          <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>الموقع Z<input type="number" step="0.1" value={element.z} onChange={e => updateOutdoor({ z: Number(e.target.value) })} style={inputStyle} /></label>
          <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>العرض<input type="number" step="0.1" value={element.width} onChange={e => updateOutdoor({ width: Number(e.target.value) })} style={inputStyle} /></label>
          <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>الارتفاع<input type="number" step="0.1" value={element.height} onChange={e => updateOutdoor({ height: Number(e.target.value) })} style={inputStyle} /></label>
          <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>العمق<input type="number" step="0.1" value={element.depth} onChange={e => updateOutdoor({ depth: Number(e.target.value) })} style={inputStyle} /></label>
          <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>الدوران<input type="number" step="5" value={Math.round(element.rotation*180/Math.PI)} onChange={e => updateOutdoor({ rotation: Number(e.target.value)*Math.PI/180 })} style={inputStyle} /></label>
          
          <label style={{display:'flex', justifyContent:'space-between', alignItems:'center', gridColumn:'span 2', marginTop:8}}>
            اللون الرئيسي
            <input type="color" value={element.color} onChange={e => updateOutdoor({ color: e.target.value })} />
          </label>

          <div style={{gridColumn:'span 2', marginTop:15}}>
            <button style={{width:'100%', background:'#512532', borderColor:'#a35b68', border:'1px solid', padding:8, borderRadius:8, color:'#fff', cursor:'pointer'}} onClick={() => {
              onChange({ ...settings, outdoorElements: settings.outdoorElements.filter((el: any) => el.id !== element.id) });
              onClose();
            }}>حذف العنصر نهائياً</button>
          </div>
        </div>
      ) : (
        /* =========================================
           خصائص النوافذ والأبواب والأعمدة والفتحات
           ========================================= */
        <>
          <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12}}>
            <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>العرض<input type="number" step="0.1" value={element.width} onChange={e => update2D({ width: Number(e.target.value) })} style={inputStyle} /></label>
            <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>الارتفاع<input type="number" step="0.1" value={element.height} onChange={e => update2D({ height: Number(e.target.value) })} style={inputStyle} /></label>
            <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>المنسوب<input type="number" step="0.1" value={element.elevation ?? 0.8} onChange={e => update2D({ elevation: Number(e.target.value) })} style={inputStyle} /></label>
            <label style={{display:'flex', flexDirection:'column', gap:4, fontSize:12}}>السماكة<input type="number" step="0.05" value={element.thickness} onChange={e => update2D({ thickness: Number(e.target.value) })} style={inputStyle} /></label>
          </div>

          <div style={{borderTop:'1px solid #2b5068', paddingTop:12, marginBottom:12}}>
            <strong style={{fontSize:13, color:'#4bd5ed'}}>خصائص العرض والمواد (3D)</strong>
            <p style={{fontSize:11, color:'#a8c2d2', margin:'4px 0 0'}}>هذه التعديلات تخص هذا العنصر فقط ولن تؤثر على بقية العناصر.</p>
          </div>

          {selected.kind === 'window' && <WindowsSection settings={displaySettings} update={updateOverride} shopDoorDimensions={[]} />}
          {selected.kind === 'window' && <CorniceSection settings={displaySettings} update={updateOverride} shopDoorDimensions={[]} />}
          {selected.kind === 'door' && <DoorsSection settings={displaySettings} update={updateOverride} shopDoorDimensions={[]} />}
          
          <div style={{marginTop:10}}>
            <button style={{width:'100%', background:'#512532', borderColor:'#a35b68', padding:8, borderRadius:8, color:'#fff', cursor:'pointer', border:'1px solid'}} onClick={() => {
               const newOverrides = { ...((settings as any)[overrideKey] || {}) };
               delete newOverrides[element.id];
               onChange({ ...settings, [overrideKey]: newOverrides });
            }}>استعادة الإعدادات العامة لهذا العنصر</button>
          </div>
        </>
      )}
    </div>
  );
};
export const View3DPanel: React.FC<Props> = ({
  roundedCorners = [], walls, windows, doors, openings, columns, stairs, stairElements, floorHeights,
  maxFloor, settings, onChange, onUpdateFloorOverride, onClearFloorOverride, onClose,
  onUpdateWindow, onUpdateDoor, onUpdateOpening, onUpdateColumn // ✅ أضفناها هنا
}) => {
  const [selected,setSelected] = useState<PickTarget | null>(null);
  const [picking,setPicking] = useState(false);
  const [viewMode,setViewMode] = useState<"normal"|"transparent"|"wireframe">("normal");
  const [axis,setAxis] = useState<"none"|"x"|"z"|"y">("none");
  const [position,setPosition] = useState(50);
  const [editWall,setEditWall] = useState(false);
  const wall = selected?.kind === "wall" ? walls.find(w=>w.id===selected.id && w.type==="exterior") : undefined;
  const blockWallId=selected?.kind==='facadeBlock'?selected.wallId:undefined;
  const block=blockWallId?settings.facadeBlocks?.[blockWallId]?.find(b=>b.id===selected?.id):undefined;
  const saveBlock=(items:NonNullable<View3DSettings['facadeBlocks']>[string])=>{if(blockWallId)onChange({...settings,facadeBlocks:{...settings.facadeBlocks,[blockWallId]:items}});};
  const architecturalElement=selected?.kind==='architecturalElement'?settings.architecturalElements?.find(e=>e.id===selected.id):undefined;
  const outdoorElement=selected?.kind==='outdoorElement'?settings.outdoorElements?.find(e=>e.id===selected.id):undefined;
  const attachedWall=architecturalElement?.wallId?walls.find(w=>w.id===architecturalElement.wallId):undefined;
  const saveArchitectural=(id:string,patch:Partial<ArchitecturalElement>)=>onChange({...settings,architecturalElements:(settings.architecturalElements??[]).map(e=>e.id===id?{...e,...patch}:e)});
  const saveOutdoor=(id:string,patch:Partial<OutdoorElement>)=>onChange({...settings,outdoorElements:(settings.outdoorElements??[]).map(e=>e.id===id?{...e,...patch}:e)});
  const [showSettings, setShowSettings] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportOptions, setExportOptions] = useState<CaptureOptions>({resolution:'fullhd',aspect:'scene',format:'png',background:'scene'});
  const captureLock = useRef(false);
  // ✅ دالة إضافة عنصر خارجي جديد
const handleAddOutdoorElement = useCallback((kind: string) => {
  // حساب مركز المبنى لوضع العنصر مبدئياً
  const centerX = walls.length > 0 ? walls[0].start.x : 0;
  const centerZ = walls.length > 0 ? walls[0].start.y : 0;

  const newElement: any = {
    id: crypto.randomUUID(),
    kind, 
    x: centerX, 
    z: centerZ, 
    y: 0,
    width: 1, 
    height: 1, 
    depth: 1,
    rotation: 0,
    color: kind === 'tree' ? '#477b38' : kind === 'car' ? '#24475a' : '#c8c4bc',
    secondaryColor: '#5c9e46'
  };

  // 1. إضافة العنصر إلى الإعدادات
  onChange({ ...settings, outdoorElements: [...(settings.outdoorElements || []), newElement] });
  
  // 2. تحديد العنصر فوراً لفتح لوحة الخصائص
  setSelected({ kind: 'outdoorElement', id: newElement.id, floor: -1 });
  
  // 3. تغيير زاوية الكاميرا للعرض من الأعلى
  sceneRef.current?.setView('top');
  
  // 4. إغلاق نافذة الإعدادات (إذا كانت مفتوحة) لرؤية العنصر
  setShowSettings(false);
  
  setNotice('تمت إضافة العنصر. يمكنك سحبه بإصبعك لتحديد موقعه.');
}, [walls, settings, onChange]);
  const [activeCamera, setActiveCamera] = useState<CameraPreset>('3d');
  const [cameraName, setCameraName] = useState('زاوية مخصصة');
  const [notice, setNotice] = useState('');
  const sceneRef = useRef<Scene3DHandle>(null);
  const closeSettings = useCallback(() => setShowSettings(false), []);
  // Keep controls responsive while the large Three.js scene catches up to rapid setting changes.
  const deferredSceneSettings = useDeferredValue(settings);
  const handleBlockEdit = useCallback((wallId:string,id:string,patch:Partial<FacadeBlock>) => {
    onChange({...settings,facadeBlocks:{...settings.facadeBlocks,[wallId]:(settings.facadeBlocks?.[wallId]??[]).map(block=>block.id===id?{...block,...patch}:block)}});
  },[settings,onChange]);
  const handleElementMove = useCallback((id:string,x:number,z:number) => {
    onChange({...settings,architecturalElements:(settings.architecturalElements??[]).map(element=>element.id===id?{...element,x,z}:element)});
  },[settings,onChange]);
  const handleOutdoorElementMove = useCallback((id:string,x:number,z:number) => {
    onChange({...settings,outdoorElements:(settings.outdoorElements??[]).map(element=>element.id===id?{...element,x,z}:element)});
  },[settings,onChange]);
  const handleCameraPreset = (preset: CameraPreset) => {
    sceneRef.current?.setView(preset);
    setActiveCamera(preset);
  };
  const saveCameraView = () => {
    const name = cameraName.trim();
    if (!name) { setNotice('اكتب اسماً لزاوية التصوير أولاً.'); return; }
    const view = sceneRef.current?.getCameraView(name);
    if (!view) { setNotice('الكاميرا غير جاهزة للحفظ بعد.'); return; }
    const saved = settings.savedCameraViews ?? [];
    onChange({...settings,savedCameraViews:[...saved.filter(item=>item.name!==name),view]});
    setNotice(`تم حفظ زاوية التصوير: ${name}`);
  };
  const applySavedCameraView = (view: SavedCameraView) => {
    sceneRef.current?.applyCameraView(view);
    sceneRef.current?.setFov(view.fov);
    setActiveCamera('3d');
    onChange({...settings,cameraFov:view.fov});
  };
  const handleCapture = async (action: 'save' | 'share') => {
    if (captureLock.current) return;
    captureLock.current = true;
    setCapturing(true);
    setNotice('');
    setSelected(null);
    setEditWall(false);
    try {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const dataUrl = sceneRef.current?.captureImage(exportOptions) ?? '';
      if (!dataUrl.startsWith(`data:image/${exportOptions.format};`)) throw new Error('تعذر التقاط الصورة بالصيغة المطلوبة.');
      const fileName = `scene3d_${Date.now()}.${exportOptions.format === 'jpeg' ? 'jpg' : 'png'}`;
      const base64 = dataUrl.split(',')[1];
      if (!base64) throw new Error('تعذر تجهيز الصورة.');
      if (Capacitor.isNativePlatform()) {
        const result = await Filesystem.writeFile({path:fileName,data:base64,directory:action === 'share' ? Directory.Cache : Directory.Documents});
        if (action === 'share') await Share.share({title:'صورة المنظور ثلاثي الأبعاد',files:[result.uri],dialogTitle:'مشاركة الصورة'});
        else setNotice(`تم حفظ الصورة في مستندات التطبيق: ${fileName}`);
      } else {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob],fileName,{type:blob.type});
        if (action === 'share' && navigator.canShare?.({files:[file]})) await navigator.share({files:[file],title:'صورة المنظور ثلاثي الأبعاد'});
        else {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a'); link.href=url; link.download=fileName;
          document.body.appendChild(link); link.click(); link.remove();
          setTimeout(()=>URL.revokeObjectURL(url), 30000);
          setNotice('تم طلب تنزيل الصورة من المتصفح.');
        }
      }
      setExportOpen(false);
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setNotice(error instanceof Error ? error.message : 'تعذر حفظ أو مشاركة الصورة.');
    } finally { captureLock.current=false; setCapturing(false); }
  };
  return (
    <section
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="المنظور ثلاثي الأبعاد"
      style={{ position: 'fixed', inset: 0, zIndex: 9999, background: '#061522', display: 'flex', flexDirection: 'column', color: '#e7f8ff', fontFamily: 'inherit' }}
    >
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: '#0b2538', borderBottom: '1px solid #246078', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 16, fontWeight: 800 }}>
          <StudioIcon name="cube" size={21} />
          <span>المنظور ثلاثي الأبعاد</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setExportOpen(true)} disabled={capturing || walls.length === 0} style={{ ...buttonBase, opacity: capturing || walls.length === 0 ? .5 : 1, cursor: capturing ? 'wait' : 'pointer' }} title="حفظ صورة عالية الدقة">
            <StudioIcon name="download" size={17} /> {capturing ? 'جارٍ التجهيز…' : 'حفظ صورة'}
          </button>
          <button type="button" onClick={() => setShowSettings(true)} style={buttonBase} title="إعدادات المنظور">
            <StudioIcon name="settings" size={17} /> الإعدادات
          </button>
          <button type="button" onClick={onClose} style={{ ...buttonBase, background: '#512532', borderColor: '#a35b68' }} title="إغلاق المنظور">
            <StudioIcon name="close" size={17} /> إغلاق
          </button>
        </div>
      </header>
      {exportOpen && <div style={{position:'absolute',inset:0,zIndex:30,background:'#0009',display:'grid',placeItems:'center',padding:12}}>
        <div role="dialog" aria-modal="true" aria-label="تصدير صورة المنظور" style={{background:'#102338',border:'1px solid #40c8ed',borderRadius:12,padding:16,width:'min(360px,100%)',maxHeight:'90%',overflow:'auto',display:'grid',gap:12}}>
          <strong style={{textAlign:'center',color:'#8ee8f5'}}>تصدير صورة المنظور</strong>
          <label>الدقة <select disabled={capturing} style={buttonBase} value={exportOptions.resolution} onChange={e=>setExportOptions(v=>({...v,resolution:e.target.value as CaptureOptions['resolution']}))}><option value="screen">حسب الشاشة</option><option value="hd">HD</option><option value="fullhd">Full HD</option><option value="2k">2K</option><option value="4k">4K (حسب الجهاز)</option></select></label>
          <label>نسبة الصورة <select disabled={capturing} style={buttonBase} value={exportOptions.aspect} onChange={e=>setExportOptions(v=>({...v,aspect:e.target.value as CaptureOptions['aspect']}))}><option value="scene">مثل نافذة العرض</option><option value="16:9">16:9 أفقي</option><option value="4:3">4:3</option><option value="1:1">مربعة 1:1</option><option value="9:16">9:16 عمودي</option></select></label>
          <label>الصيغة <select disabled={capturing} style={buttonBase} value={exportOptions.format} onChange={e=>setExportOptions(v=>({...v,format:e.target.value as CaptureOptions['format'],background:e.target.value==='jpeg'&&v.background==='transparent'?'white':v.background}))}><option value="png">PNG</option><option value="jpeg">JPEG</option></select></label>
          <label>الخلفية <select disabled={capturing} style={buttonBase} value={exportOptions.background} onChange={e=>setExportOptions(v=>({...v,background:e.target.value as CaptureOptions['background']}))}><option value="scene">خلفية المشهد</option><option value="white">بيضاء</option>{exportOptions.format==='png'&&<option value="transparent">شفافة</option>}</select></label>
          <small>تُصدّر زاوية العرض والإضاءة والقطاع الحاليان دون أدوات التحكم. قد يخفض الجهاز أبعاد 4K عند بلوغ حدوده.</small>
          {notice&&<small role="status">{notice}</small>}
          <div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button style={buttonBase} disabled={capturing} onClick={()=>void handleCapture('save')}>حفظ</button><button style={buttonBase} disabled={capturing} onClick={()=>void handleCapture('share')}>مشاركة</button><button style={buttonBase} disabled={capturing} onClick={()=>setExportOpen(false)}>إلغاء</button></div>
        </div>
      </div>}
      {notice && <div role="status" style={{ padding: '9px 14px', background: '#15354b', color: '#b8edff', fontSize: 13, borderBottom: '1px solid #246078' }}>{notice}</div>}
      <main style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        {walls.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', height: '100%', textAlign: 'center', gap: 12, padding: 20 }}>
            <StudioIcon name="wall" size={40} />
            <strong>لا توجد جدران لعرضها</strong>
            <span style={{ color: '#9fc2d2' }}>ارسم مخططاً أولاً ثم افتح المنظور.</span>
          </div>
        ) : (
          <>
            <Scene3D
              ref={sceneRef}
              selected={picking ? selected : null}
              onPick={picking ? setSelected : undefined}
              onBlockEdit={handleBlockEdit}
              onElementMove={handleElementMove}
              onOutdoorElementMove={handleOutdoorElementMove}
              viewMode={viewMode} sectionAxis={axis} sectionPosition={position}
              walls={walls}
              roundedCorners={roundedCorners}
              windows={windows}
              doors={doors}
              openings={openings}
              columns={columns}
              stairs={stairs}
              stairElements={stairElements}
              floorHeights={floorHeights}
              settings={showSettings ? deferredSceneSettings : settings}
            />
            <div style={{position:'absolute',top:8,right:8,left:8,zIndex:6,display:'flex',gap:5,flexWrap:'wrap',alignItems:'center'}}>
              <button style={buttonBase} onClick={()=>{setPicking(!picking);setSelected(null);setEditWall(false)}} aria-pressed={picking}>{picking?'إنهاء التحديد':'تحديد عنصر'}</button>
              <select style={buttonBase} aria-label="وضع العرض" value={viewMode} onChange={e=>setViewMode(e.target.value as typeof viewMode)}><option value="normal">معماري</option><option value="transparent">شفاف</option><option value="wireframe">شبكي</option></select>
              <label style={buttonBase}>مجال الرؤية {settings.cameraFov??40}° <input aria-label="مجال رؤية الكاميرا" type="range" min={24} max={60} value={settings.cameraFov??40} onChange={e=>{const fov=Number(e.target.value);sceneRef.current?.setFov(fov);onChange({...settings,cameraFov:fov});}}/></label>
              <select style={buttonBase} aria-label="القطاع" value={axis} onChange={e=>setAxis(e.target.value as typeof axis)}><option value="none">بدون قطاع</option><option value="y">أفقي</option><option value="x">رأسي X</option><option value="z">رأسي Z</option></select>
              {axis!=='none'&&<label style={buttonBase}>{position}% <input aria-label="موضع القطاع" type="range" min={0} max={100} value={position} onChange={e=>setPosition(Number(e.target.value))}/></label>}
              {picking&&selected&&<div style={buttonBase}>{selected.kind==='wall'?'جدار':selected.kind==='window'?'نافذة':selected.kind==='facadeBlock'?'بلوك زخرفي':selected.kind==='architecturalElement'?'عنصر معماري':selected.kind==='outdoorElement'?'عنصر خارجي':'باب'}{selected.kind!=='outdoorElement'&&` — دور ${selected.floor}`} {wall&&<button style={buttonBase} onClick={()=>setEditWall(true)}>خصائص الجدار</button>}<button style={buttonBase} onClick={()=>setSelected(null)}>إلغاء</button></div>}
            </div>
            {/* ✅ لوحة تحرير العنصر المحدد (نوافذ، أبواب، أعمدة، فتحات) */}
{picking && selected && !['wall', 'facadeBlock', 'architecturalElement', 'outdoorElement'].includes(selected.kind) && (
  <SelectedElementEditor
    selected={selected}
    walls={walls}
    windows={windows}
    doors={doors}
    openings={openings}
    columns={columns}
    settings={settings}
    onChange={onChange}
    onUpdateWindow={onUpdateWindow}
    onUpdateDoor={onUpdateDoor}
    onUpdateOpening={onUpdateOpening}
    onUpdateColumn={onUpdateColumn}
    onClose={() => setSelected(null)}
  />
)}
            {picking&&block&&blockWallId&&<div dir="rtl" style={{position:'absolute',top:100,right:8,width:'min(300px,85vw)',maxHeight:'55%',overflow:'auto',background:'#102338',padding:10,zIndex:8,border:'1px solid #40d5e8',borderRadius:10}}>
              <strong>خصائص البلوك المحدد</strong><small style={{display:"block"}}>اسحب البلوك لتحريكه أو المقبض الفيروزي لتغيير أبعاده.</small>
              {(['x','y','width','height','depth'] as const).map((k,i)=><label key={k} style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>{['الموقع الأفقي','الموقع الرأسي','الطول','الارتفاع','البروز'][i]} (م)<input style={{width:90}} type="number" step="0.01" min={i<2?0:.01} value={block[k]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))saveBlock((settings.facadeBlocks?.[blockWallId]??[]).map(b=>b.id===block.id?{...b,[k]:Math.max(i<2?0:.01,Math.min(k==='depth'?.3:100,n))}:b));}}/></label>)}
              <button style={buttonBase} onClick={()=>{const copy={...block,id:crypto.randomUUID(),x:block.x+.05};saveBlock([...(settings.facadeBlocks?.[blockWallId]??[]),copy]);setSelected({...selected!,id:copy.id});}}>نسخ</button>
              <button style={buttonBase} onClick={()=>{saveBlock((settings.facadeBlocks?.[blockWallId]??[]).filter(b=>b.id!==block.id));setSelected(null);}}>حذف</button>
            </div>}
            {picking&&architecturalElement&&<div dir="rtl" style={{position:'absolute',top:100,right:8,width:'min(330px,88vw)',maxHeight:'58%',overflow:'auto',background:'#102338',padding:10,zIndex:8,border:'1px solid #40d5e8',borderRadius:10}}>
              <strong>{architecturalElement.kind==='column'?'خصائص العمود الزخرفي':'خصائص الكرنيش / الحزام'}</strong>
              <small style={{display:'block',margin:'4px 0 8px',color:'#b9d9e7'}}>هذه العناصر زخرفية مستقلة عن الأعمدة الإنشائية والكميات. حرّكها بتعديل الموقع.</small>
              {(['x','z','y','width','height','depth','rotation'] as const).map((k,i)=><label key={k} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'5px 0'}}>{attachedWall&&k==='width'?'طول الكرنيش على الجدار':['الموقع X','الموقع Z','الارتفاع عن الدور','العرض','الارتفاع','البروز','الدوران'][i]}{k==='rotation'?' (°)':' (م)'}<input style={{width:92}} type="number" step={k==='rotation'?5:.05} disabled={!!attachedWall&&(k==='x'||k==='z'||k==='rotation')} value={k==='rotation'?Math.round(architecturalElement.rotation*180/Math.PI):k==='width'&&attachedWall?(architecturalElement.length??architecturalElement.width):architecturalElement[k]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n)){const value=k==='rotation'?n*Math.PI/180:Math.max(k==='x'||k==='z'? -1000:.03,Math.min(1000,n));if(k==='width'&&attachedWall)saveArchitectural(architecturalElement.id,{width:value,length:value});else saveArchitectural(architecturalElement.id,{[k]:value} as Partial<ArchitecturalElement>);}}}/></label>)}
              {attachedWall&&<label style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'5px 0'}}>بداية الكرنيش على الجدار (م)<input style={{width:92}} type="number" min={0} max={getWallActualLength(attachedWall)} step={.05} value={architecturalElement.along??0} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))saveArchitectural(architecturalElement.id,{along:Math.max(0,Math.min(getWallActualLength(attachedWall),n))});}}/></label>}
              {architecturalElement.kind==='column'&&<>
                <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>الشكل<select style={buttonBase} value={architecturalElement.profile??'round'} onChange={e=>saveArchitectural(architecturalElement.id,{profile:e.target.value as ArchitecturalElement['profile']})}><option value="round">دائري</option><option value="square">مربع</option><option value="hexagonal">سداسي</option><option value="octagonal">مثمن</option><option value="half-round">نصف دائري</option><option value="pilaster">كتف جداري</option></select></label>
                <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>التاج<select style={buttonBase} value={architecturalElement.capital??'modern'} onChange={e=>saveArchitectural(architecturalElement.id,{capital:e.target.value as ArchitecturalElement['capital']})}><option value="none">بدون</option><option value="doric">دوري</option><option value="ionic">أيوني</option><option value="corinthian">كورنثي</option><option value="modern">حديث</option></select></label>
                <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>امتداد الأدوار<input style={{width:92}} type="number" min={1} max={20} step={1} value={architecturalElement.spanFloors??1} onChange={e=>saveArchitectural(architecturalElement.id,{spanFloors:Math.max(1,Math.min(20,e.target.valueAsNumber||1))})}/></label>
                <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>تخديد<input type="checkbox" checked={!!architecturalElement.fluted} onChange={e=>saveArchitectural(architecturalElement.id,{fluted:e.target.checked})}/></label>
              </>}
              {architecturalElement.kind!=='column'&&<label style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>النمط<select style={buttonBase} value={architecturalElement.corniceStyle??'straight'} onChange={e=>saveArchitectural(architecturalElement.id,{corniceStyle:e.target.value as ArchitecturalElement['corniceStyle']})}><option value="straight">مستقيم</option><option value="arched">مقوس</option><option value="stepped">متدرج</option><option value="ornate">مزخرف</option></select></label>}
              <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>الخامة<select style={buttonBase} value={architecturalElement.material} onChange={e=>saveArchitectural(architecturalElement.id,{material:e.target.value as ArchitecturalElement['material']})}><option value="marble">رخام</option><option value="stone">حجر</option><option value="plaster">لياسة</option><option value="concrete">خرسانة</option></select></label>
              <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',margin:'5px 0'}}>اللون<input type="color" value={architecturalElement.color} onChange={e=>saveArchitectural(architecturalElement.id,{color:e.target.value})}/></label>
              <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}}><button style={buttonBase} onClick={()=>{const copy={...architecturalElement,id:crypto.randomUUID(),x:architecturalElement.x+.5};onChange({...settings,architecturalElements:[...(settings.architecturalElements??[]),copy]});setSelected({...selected!,id:copy.id});}}>نسخ</button><button style={{...buttonBase,background:'#512532',borderColor:'#a35b68'}} onClick={()=>{onChange({...settings,architecturalElements:(settings.architecturalElements??[]).filter(e=>e.id!==architecturalElement.id)});setSelected(null);}}>حذف</button></div>
            </div>}
            {picking&&outdoorElement&&<div dir="rtl" style={{position:'absolute',top:100,right:8,width:'min(330px,88vw)',maxHeight:'58%',overflow:'auto',background:'#102338',padding:10,zIndex:8,border:'1px solid #40d5e8',borderRadius:10,color:'#e7f7ff'}}>
              <strong>خصائص العنصر الخارجي</strong>
              <small style={{display:'block',margin:'4px 0 8px',color:'#b9d9e7'}}>اسحبه في المنظور للتحريك، أو أدخل إحداثيات دقيقة. هذه إضافة بصرية مستقلة عن الكميات.</small>
              {(['x','z','y','width','height','depth','rotation'] as const).map((key,index)=>{
                const label=['الموقع X','الموقع Z','الارتفاع عن الأرض','العرض','الارتفاع','العمق','الدوران'][index];
                const value=key==='rotation'?Math.round(outdoorElement.rotation*180/Math.PI):outdoorElement[key];
                return <label key={key} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'6px 0'}}>{label}{key==='rotation'?' (°)':' (م)'}<input aria-label={label} style={{width:92}} type="number" step={key==='rotation'?5:.1} min={['width','height','depth'].includes(key) ? .05 : undefined} value={value} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))saveOutdoor(outdoorElement.id,{[key]:key==='rotation'?n*Math.PI/180:key==='width'||key==='height'||key==='depth'?Math.max(.05,n):n} as Partial<OutdoorElement>);}}/></label>;
              })}
              <label style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,margin:'6px 0'}}>اللون<input type="color" value={outdoorElement.color} onChange={e=>saveOutdoor(outdoorElement.id,{color:e.target.value})}/></label>
              <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}}>
                <button style={buttonBase} onClick={()=>{const copy={...outdoorElement,id:crypto.randomUUID(),x:outdoorElement.x+outdoorElement.width+0.5};onChange({...settings,outdoorElements:[...(settings.outdoorElements??[]),copy]});setSelected({...selected!,id:copy.id});}}>نسخ</button>
                <button style={{...buttonBase,background:'#512532',borderColor:'#a35b68'}} onClick={()=>{onChange({...settings,outdoorElements:(settings.outdoorElements??[]).filter(e=>e.id!==outdoorElement.id)});setSelected(null);}}>حذف</button>
              </div>
            </div>}
            {editWall&&wall&&<div style={{position:'absolute',top:65,right:8,width:'min(340px,90vw)',maxHeight:'65%',overflow:'auto',background:'#102338',padding:12,zIndex:8,border:'1px solid #31566c',borderRadius:10}}><button style={buttonBase} onClick={()=>setEditWall(false)}>إغلاق الخصائص</button><WallsSection settings={{...resolveSettingsForFloor(settings,wall.floor??0),...settings.wallOverrides?.[wall.id]}} update={patch=>{const current=settings.wallOverrides?.[wall.id]??{};const next={...current};if(patch.wallColor!==undefined)next.wallColor=patch.wallColor;if(patch.wallMaterial!==undefined)next.wallMaterial=patch.wallMaterial;if(patch.wallPatternScale!==undefined)next.wallPatternScale=patch.wallPatternScale;if(patch.wallRoughness!==undefined)next.wallRoughness=patch.wallRoughness;if(patch.wallMetalness!==undefined)next.wallMetalness=patch.wallMetalness;if(patch.wallBumpStrength!==undefined)next.wallBumpStrength=patch.wallBumpStrength;onChange({...settings,wallOverrides:{...settings.wallOverrides,[wall.id]:next}})}}/></div>}
            <nav aria-label="زوايا عرض الكاميرا" style={{ position: 'absolute', bottom: 'max(16px, env(safe-area-inset-bottom))', left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 6, padding: 7, borderRadius: 12, border: '1px solid rgba(87, 200, 222, .38)', background: 'rgba(7, 30, 46, .94)', zIndex: 5, maxWidth: 'calc(100vw - 24px)', overflowX: 'auto', scrollbarWidth: 'thin', direction: 'rtl', boxShadow: '0 8px 24px rgba(0, 0, 0, .35)' }}>
              {CAMERA_BUTTONS.map(button => (
                <button
                  type="button"
                  key={button.preset}
                  onClick={() => handleCameraPreset(button.preset)}
                  aria-pressed={activeCamera === button.preset}
                  title={`عرض ${button.label}`}
                  style={{ ...buttonBase, flexDirection: 'column', gap: 3, minWidth: 57, minHeight: 52, padding: '6px 9px', background: activeCamera === button.preset ? '#12617c' : '#123149', borderColor: activeCamera === button.preset ? '#68e9ff' : 'rgba(79, 202, 226, .3)', color: activeCamera === button.preset ? '#fff' : '#c8e6f2', fontSize: 11 }}
                >
                  <StudioIcon name={button.icon} size={18} />
                  {button.label}
                </button>
              ))}
              <input aria-label="اسم زاوية التصوير" value={cameraName} onChange={e=>setCameraName(e.target.value)} maxLength={32} placeholder="اسم الزاوية" style={{...buttonBase,width:135,minWidth:110}} />
              <button type="button" style={buttonBase} onClick={saveCameraView}>حفظ الزاوية</button>
              {(settings.savedCameraViews?.length??0)>0&&<select aria-label="استعادة زاوية محفوظة" style={buttonBase} value="" onChange={e=>{const view=settings.savedCameraViews?.find(item=>item.id===e.target.value);if(view)applySavedCameraView(view);}}><option value="">الزوايا المحفوظة</option>{settings.savedCameraViews?.map(view=><option key={view.id} value={view.id}>{view.name}</option>)}</select>}
            </nav>
          </>
        )}
      </main>
      {showSettings && (
        <View3DSettingsDialog
          walls={walls}
          shopDoorDimensions={doors.filter(door=>(door.doorType??'regular')==='shop').map(({width,height})=>({width,height}))}
          settings={settings}
          onChange={onChange}
          onUpdateFloorOverride={onUpdateFloorOverride}
          onClearFloorOverride={onClearFloorOverride}
          maxFloor={maxFloor}
          onClose={closeSettings}
          onStartPlacement={handleAddOutdoorElement}
        />
      )}
    </section>
  );
};
