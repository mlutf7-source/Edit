import React from 'react';
import type { Wall } from '../../core/types';
import { WallAppearanceSection } from './WallAppearanceSection';
import { StudioIcon } from '../Toolbar/StudioIcon';
import { DEFAULT_VIEW3D_SETTINGS, getNewView3DSettings, type View3DSettings } from './view3dTypes';
import {
  DimensionsSection, SlabsSection, WallsSection, DoorsSection, ShopDoorsSection, WindowsSection,
  CorniceSection, SolidWallDecorationsSection, FenceSection, ViewScopeSection, StreetsSection,
  BalconyLightSection, SceneLightingSection, OutdoorElementsSection,
  ArchitecturalElementsSection,
} from './View3DSettingsSections';
interface Props {
  walls?: Wall[];
  shopDoorDimensions?: {width:number;height:number}[];
  settings: View3DSettings;
  onChange: (settings: View3DSettings) => void;
  onUpdateFloorOverride?: (floor: number, patch: Partial<View3DSettings>) => void;
  onClearFloorOverride?: (floor: number) => void;
  maxFloor?: number;
  onClose: () => void;
  onStartPlacement?: (kind: string) => void;
}
const palette = {
  surface: '#0c1b2d', panel: '#132940', border: '#2b5068',
  accent: '#4bd5ed', text: '#e7f4fb', muted: '#a8c2d2',
};
const View3DSettingsDialogComponent: React.FC<Props> = ({
  settings, onChange, onUpdateFloorOverride, onClearFloorOverride,
  maxFloor = 0, onClose, walls = [], shopDoorDimensions = [],
   onStartPlacement,
}) => {
  const [editingTarget, setEditingTarget] = React.useState<'global' | number>('global');
  const [confirmReset, setConfirmReset] = React.useState(false);
  const [category, setCategory] = React.useState('');
  const [isCollapsed, setIsCollapsed] = React.useState(false); // ✅ حالة طي اللوحة
  const safeMax = Number.isFinite(maxFloor) ? Math.max(0, Math.floor(maxFloor)) : 0;
  React.useEffect(() => { if (editingTarget !== 'global' && editingTarget > safeMax) setEditingTarget('global'); }, [editingTarget, safeMax]);
  const hasOverride = (floor: number) => {
    const override = settings.floorOverrides?.[floor];
    return !!override && Object.keys(override).length > 0;
  };
  const displayedSettings = React.useMemo<View3DSettings>(() => {
    if (editingTarget === 'global') return settings;
    const override = settings.floorOverrides?.[editingTarget];
    return override ? { ...settings, ...override, floorOverrides: settings.floorOverrides } : settings;
  }, [settings, editingTarget]);
  const update = (patch: Partial<View3DSettings>) => {
    if (editingTarget === 'global') onChange({ ...settings, ...patch });
    else onUpdateFloorOverride?.(editingTarget, patch);
  };
  const reset = () => {
    if (editingTarget === 'global') {
      onChange({ ...DEFAULT_VIEW3D_SETTINGS, floorOverrides: settings.floorOverrides, wallOverrides: settings.wallOverrides, facadeBlocks: settings.facadeBlocks, architecturalElements: settings.architecturalElements, outdoorElements: settings.outdoorElements, savedCameraViews: settings.savedCameraViews });
    } else {
      onClearFloorOverride?.(editingTarget);
    }
    setConfirmReset(false);
  };
  const resetAvailable = editingTarget === 'global' || !!onClearFloorOverride;
  const sectionProps = { settings: displayedSettings, update, shopDoorDimensions };
  return (
  <div 
    role="presentation" 
    style={{ 
      ...overlayStyle, 
      // ✅ عند الطي: اذهب لأعلى الشاشة واجعل الخلفية شفافة
      alignItems: isCollapsed ? 'flex-start' : 'center',
      background: isCollapsed ? 'transparent' : 'rgba(2, 8, 18, .78)',
      pointerEvents: isCollapsed ? 'none' : 'auto' // يسمح بالتفاعل مع المنظور عند الطي
    }}
  >
    <div 
      role="dialog" 
      aria-modal="true" 
      aria-label="إعدادات المنظور ثلاثي الأبعاد" 
      dir="rtl" 
      style={{ ...dialogStyle, pointerEvents: 'auto' }} // اللوحة نفسها تبقى قابلة للنقر
    >
        <header style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <StudioIcon name="settings" size={21} />
            <strong style={{ fontSize: 16 }}>إعدادات المنظور ثلاثي الأبعاد</strong>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
  <button type="button" disabled={!resetAvailable} onClick={() => setConfirmReset(true)} style={secondaryButton} title="استعادة الإعدادات الافتراضية">
    <StudioIcon name="rotate" size={16} /> <span>إعدادات المصنع</span>
  </button>
  
  {/* ✅ زر الطي الجديد */}
  <button 
    type="button" 
    onClick={() => setIsCollapsed(v => !v)} 
    style={iconButton} 
    title={isCollapsed ? "توسيع الإعدادات" : "طي الإعدادات"} 
    aria-label={isCollapsed ? "توسيع الإعدادات" : "طي الإعدادات"}
  >
    <StudioIcon name={isCollapsed ? 'chevron-down' : 'chevron-up'} size={19} />
  </button>

  <button type="button" onClick={onClose} style={iconButton} aria-label="إغلاق الإعدادات" title="إغلاق">
    <StudioIcon name="close" size={19} />
  </button>
</div>
        </header>
        <main style={{ 
  padding: 10, 
  paddingRight: 45, // 👈 مساحة فارغة 45 بكسل على اليمين للتمرير الآمن
  overflowY: 'auto', 
  minHeight: 0, 
  flex: 1, 
  overscrollBehavior: 'contain', 
  display: isCollapsed ? 'none' : 'block', // 👈 الحفاظ على ميزة الطي
  position: 'relative' // 👈 ضروري لكي تظهر المنطقة الفارغة بشكل صحيح
}}>
  {/* ✅ 1. منطقة التمرير الشفافة على اليمين */}
  <div style={{
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '35px',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderLeft: '1px solid rgba(255, 255, 255, 0.08)',
    pointerEvents: 'none', 
    zIndex: 10
  }} />
  
  {/* ✅ 2. شريط التمرير البصري (شكل جمالي) */}
  <div style={{
    position: 'absolute',
    top: '15%',
    right: '12px',
    width: '8px',
    height: '100px',
    backgroundColor: 'rgba(75, 213, 237, 0.4)',
    borderRadius: '4px',
    pointerEvents: 'none',
    zIndex: 11
  }} />
  
  {/* 👇 (باقي محتوى الأقسام يبدأ من هنا ويبقى كما هو) 👇 */}
          <section style={selectorPanel}>
            {editingTarget==='global' && <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
              <button style={secondaryButton} onClick={()=>{try{localStorage.setItem('view3d-user-defaults',JSON.stringify({...settings,floorOverrides:{},wallOverrides:{},facadeBlocks:{},architecturalElements:[],outdoorElements:[],savedCameraViews:[]}));}catch{window.alert('تعذر حفظ الإعدادات الافتراضية');}}}>اعتماد كإعدادات افتراضية</button>
              <button style={secondaryButton} onClick={()=>onChange({...getNewView3DSettings(),floorOverrides:settings.floorOverrides,wallOverrides:settings.wallOverrides,facadeBlocks:settings.facadeBlocks,architecturalElements:settings.architecturalElements,outdoorElements:settings.outdoorElements,savedCameraViews:settings.savedCameraViews})}>استعادة الإعدادات المعتمدة</button>
            </div>}
            <label htmlFor="view3d-edit-target" style={{ fontSize: 13, fontWeight: 700, color: palette.text }}>نطاق تطبيق الإعدادات</label>
            <select id="view3d-edit-target" value={editingTarget === 'global' ? 'global' : String(editingTarget)}
              onChange={(e) => { const value = e.target.value; setEditingTarget(value === 'global' ? 'global' : Number(value)); setConfirmReset(false); }}
              style={selectStyle}>
              <option value="global">الإعدادات العامة (جميع الأدوار)</option>
              {Array.from({ length: safeMax + 1 }, (_, floor) => (
                <option key={floor} value={String(floor)}>{floor === 0 ? 'الدور الأرضي' : `الدور ${floor}`}{hasOverride(floor) ? ' — إعدادات خاصة' : ''}</option>
              ))}
            </select>
            {editingTarget !== 'global' && (
              <div style={{ color: palette.muted, fontSize: 12, lineHeight: 1.7 }}>
                {hasOverride(editingTarget)
                  ? 'لهذا الدور إعدادات خاصة تتجاوز الإعدادات العامة.'
                  : 'هذا الدور يرث الإعدادات العامة. تعديل أي قيمة ينشئ إعداداً خاصاً به.'}
                {!onUpdateFloorOverride && <div>تعديل إعدادات الدور غير متاح في هذه الشاشة.</div>}
              </div>
            )}
          </section>
          {confirmReset && (
            <section role="alertdialog" aria-label="تأكيد استعادة الإعدادات" style={confirmPanel}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700 }}><StudioIcon name="warning" size={17} /> تأكيد الاستعادة</div>
              <p style={{ margin: '8px 0 12px', lineHeight: 1.7, fontSize: 13 }}>
                {editingTarget === 'global'
                  ? 'هل تريد إعادة الإعدادات العامة إلى القيم الافتراضية؟ ستبقى إعدادات الأدوار الخاصة دون تغيير.'
                  : `هل تريد إزالة إعدادات الدور ${editingTarget} الخاصة ليعود إلى وراثة الإعدادات العامة؟`}
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={reset} style={confirmButton}>نعم، استعادة</button>
                <button type="button" onClick={() => setConfirmReset(false)} style={secondaryButton}>إلغاء</button>
              </div>
            </section>
          )}
          <nav aria-label="أقسام الإعدادات" style={{display:"grid",gap:8}}>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='view'} onClick={()=>setCategory(v=>v==='view'?'':'view')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>العرض</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>تحديد الأدوار الظاهرة في المشهد</small></span><span aria-hidden="true">{category==='view'?'▲':'▼'}</span></button>
              {category==='view' && <ViewScopeSection settings={settings} update={patch => onChange({...settings,...patch})} maxFloor={safeMax} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='dimensions'} onClick={()=>setCategory(v=>v==='dimensions'?'':'dimensions')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>الأبعاد</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>ارتفاعات وسماكات العناصر</small></span><span aria-hidden="true">{category==='dimensions'?'▲':'▼'}</span></button>
              {category==='dimensions' && <DimensionsSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='walls'} onClick={()=>setCategory(v=>v==='walls'?'':'walls')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>الجدران والخامات</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>ألوان الجدران وأنماط البناء</small></span><span aria-hidden="true">{category==='walls'?'▲':'▼'}</span></button>
              {category==='walls' && <WallsSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='blocks'} onClick={()=>setCategory(v=>v==='blocks'?'':'blocks')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>تخصيص الجدران والزخارف</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>اختيار جدار وإضافة بلوكات عليه</small></span><span aria-hidden="true">{category==='blocks'?'▲':'▼'}</span></button>
              {category==='blocks' && <WallAppearanceSection walls={walls} settings={settings} onChange={onChange} floor={editingTarget} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='slabs'} onClick={()=>setCategory(v=>v==='slabs'?'':'slabs')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>الأسقف والبلكونات</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>سماكات وبروزات البلاطات</small></span><span aria-hidden="true">{category==='slabs'?'▲':'▼'}</span></button>
              {category==='slabs' && <SlabsSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='windows'} onClick={()=>setCategory(v=>v==='windows'?'':'windows')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>النوافذ والزجاج</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>الشكل والتقسيمات والحماية</small></span><span aria-hidden="true">{category==='windows'?'▲':'▼'}</span></button>
              {category==='windows' && <WindowsSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='doors'} onClick={()=>setCategory(v=>v==='doors'?'':'doors')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>الأبواب</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>نماذج وألوان الأبواب</small></span><span aria-hidden="true">{category==='doors'?'▲':'▼'}</span></button>
              {category==='doors' && <DoorsSection {...sectionProps} />}
<button type="button" aria-expanded={category==='shop'} onClick={()=>setCategory(v=>v==='shop'?'':'shop')} style={{...secondaryButton,width:'100%',textAlign:'right'}}>أبواب المحلات التجارية – الشتر والكرانيش والنافذة العلوية</button>
{category==='shop' && <ShopDoorsSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='cornice'} onClick={()=>setCategory(v=>v==='cornice'?'':'cornice')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>كرانيش الفتحات وأحزمة الواجهة</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>إطارات الفتحات وأحزمة الواجهة</small></span><span aria-hidden="true">{category==='cornice'?'▲':'▼'}</span></button>
              {category==='cornice' && <CorniceSection {...sectionProps} />}
              <button type="button" aria-expanded={category==='solidDecor'} onClick={()=>setCategory(v=>v==='solidDecor'?'':'solidDecor')} style={{...secondaryButton,width:'100%',textAlign:'right'}}>زخارف الجدران المصمتة – شرائح وشبك مستقل عن الفتحات</button>
              {category==='solidDecor' && <SolidWallDecorationsSection {...sectionProps} />}

            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='architecture'} onClick={()=>setCategory(v=>v==='architecture'?'':'architecture')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>العناصر المعمارية</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>الأعمدة والتيجان والعناصر البارزة</small></span><span aria-hidden="true">{category==='architecture'?'▲':'▼'}</span></button>
              {category==='architecture' && <ArchitecturalElementsSection {...sectionProps} walls={walls} floor={editingTarget==='global'?0:editingTarget} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='lighting'} onClick={()=>setCategory(v=>v==='lighting'?'':'lighting')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>الإضاءة وجودة العرض</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>الشمس والظلال وسطوع المشهد</small></span><span aria-hidden="true">{category==='lighting'?'▲':'▼'}</span></button>
              {category==='lighting' && <SceneLightingSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='balcony'} onClick={()=>setCategory(v=>v==='balcony'?'':'balcony')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>إضاءة البلكونات</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>مصابيح أسفل البلكونات</small></span><span aria-hidden="true">{category==='balcony'?'▲':'▼'}</span></button>
              {category==='balcony' && <BalconyLightSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='fence'} onClick={()=>setCategory(v=>v==='fence'?'':'fence')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>السور</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>حدود الأرض والسور</small></span><span aria-hidden="true">{category==='fence'?'▲':'▼'}</span></button>
              {category==='fence' && <FenceSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='streets'} onClick={()=>setCategory(v=>v==='streets'?'':'streets')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>الأرضية والشوارع</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>تشطيب الأرض والطرق</small></span><span aria-hidden="true">{category==='streets'?'▲':'▼'}</span></button>
              {category==='streets' && <StreetsSection {...sectionProps} />}
            </section>
            <section style={{...selectorPanel,marginBottom:0,padding:8}}>
              <button type="button" aria-expanded={category==='outdoor'} onClick={()=>setCategory(v=>v==='outdoor'?'':'outdoor')} style={{...secondaryButton,width:'100%',textAlign:'right',justifyContent:'space-between'}}><span><strong>البيئة الخارجية</strong><small style={{display:'block',color:palette.muted,fontWeight:400,marginTop:4}}>الحدائق والعناصر الخارجية</small></span><span aria-hidden="true">{category==='outdoor'?'▲':'▼'}</span></button>
              {category==='outdoor' && <OutdoorElementsSection {...sectionProps} walls={walls} onStartPlacement={onStartPlacement} />}
            </section>
          </nav>
        </main>
      </div>
    </div>
  );
};

export const View3DSettingsDialog = React.memo(View3DSettingsDialogComponent);
const overlayStyle: React.CSSProperties = { position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(2, 8, 18, .78)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, boxSizing: 'border-box' };
const dialogStyle: React.CSSProperties = { background: palette.surface, color: palette.text, border: `1px solid ${palette.border}`, boxShadow: '0 24px 70px rgba(0,0,0,.45)', borderRadius: 16, width: '100%', maxWidth: 420, boxSizing: 'border-box', maxHeight: 'min(92dvh, 900px)', display: 'flex', flexDirection: 'column', overflow: 'hidden', fontFamily: 'inherit' };
const headerStyle: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '13px 16px', borderBottom: `1px solid ${palette.border}`, background: palette.panel, color: palette.accent };
const iconButton: React.CSSProperties = { background: 'transparent', border: `1px solid ${palette.border}`, borderRadius: 8, color: palette.text, padding: 8, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };
const secondaryButton: React.CSSProperties = { background: '#19364e', border: `1px solid ${palette.border}`, borderRadius: 8, color: palette.text, padding: '8px 11px', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600 };
const selectorPanel: React.CSSProperties = { background: palette.panel, border: `1px solid ${palette.border}`, borderRadius: 10, padding: 12, marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 8 };
const selectStyle: React.CSSProperties = { width: '100%', background: '#0a1a2b', color: palette.text, border: `1px solid ${palette.border}`, borderRadius: 8, padding: '10px 12px', fontSize: 14, outlineColor: palette.accent, direction: 'rtl' };
const confirmPanel: React.CSSProperties = { background: '#352a23', color: '#ffe5c4', border: '1px solid #9c7548', borderRadius: 10, padding: 12, marginBottom: 14 };
const confirmButton: React.CSSProperties = { background: '#a7652e', border: '1px solid #cf8b4f', borderRadius: 8, color: '#fff', padding: '8px 12px', cursor: 'pointer', fontWeight: 700 };
