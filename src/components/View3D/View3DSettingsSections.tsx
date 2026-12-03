import React from 'react';
import {
  ColorPicker,
  FormRow,
  SliderRow,
  ToggleRow,
  ButtonGroup,
} from './View3DSettingsComponents';
import {
  type View3DSettings,
  type WallMaterialType,
  type WindowStyleType,
  type StreetSide,
  type GroundTileStyle,
  type ArchitecturalElement,
  type ArchitecturalColumnProfile,
  type ArchitecturalCapital,
  type ArchitecturalCorniceStyle,
  type OutdoorElement,
  type OutdoorElementKind,
  type LightingMode,
} from './view3dTypes';
import { getWallActualLength } from '../../core/curvedWallGeometry';
import { lightTemperatureToHex } from './lightingUtils';
import { getShopDoorGeometryLimits } from './shopDoorGeometry';
const sectionLabelStyle: React.CSSProperties = { fontSize: 12, fontWeight: 700, color: '#c5e4f0' };
const numericInputStyle: React.CSSProperties = {
  width: 96, maxWidth: '100%', padding: '8px 10px', boxSizing: 'border-box',
  border: '1px solid #31566c', borderRadius: 8, background: '#10283b',
  color: '#e7f7ff', fontSize: 13, fontWeight: 700, textAlign: 'center', direction: 'ltr',
};
/** Local dark-mode section chrome; keeps settings updates and child controls intact. */
const SectionShell: React.FC<{ title: string; defaultOpen?: boolean; children: React.ReactNode }> =
  ({ title, defaultOpen = true, children }) => {
    const [open, setOpen] = React.useState(defaultOpen);
    return (
      <section dir="rtl" style={{ background: '#102338', border: '1px solid #29445a', borderRadius: 12, marginBottom: 10, overflow: 'hidden', color: '#e7f7ff' }}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%',
            padding: '12px 14px', border: 0, background: open ? '#17344a' : '#102338',
            color: '#8ee8f5', fontSize: 14, fontWeight: 750, textAlign: 'right', cursor: 'pointer' }}>
          <span>{title}</span><span aria-hidden="true" style={{ fontSize: 11 }}>{open ? '▲' : '▼'}</span>
        </button>
        {open && <div style={{ padding: '8px 12px 12px', minWidth: 0 }}>{children}</div>}
      </section>
    );
  };
interface SectionProps {
  settings: View3DSettings;
  update: (patch: Partial<View3DSettings>) => void;
  shopDoorDimensions?: {width:number;height:number}[];
}

export const ArchitecturalElementsSection: React.FC<SectionProps & {walls?:import('../../core/types').Wall[];floor?:number}> = ({settings,update,walls=[],floor=0}) => {
  const [profile,setProfile]=React.useState<ArchitecturalColumnProfile>('round');
  const [capital,setCapital]=React.useState<ArchitecturalCapital>('ionic');
  const [corniceStyle,setCorniceStyle]=React.useState<ArchitecturalCorniceStyle>('stepped');
  const [fluted,setFluted]=React.useState(true);
  const [wallPlacement,setWallPlacement]=React.useState<'free'|'all'>('free');
  const bounds=React.useMemo(()=>{
    const pts=walls.flatMap(w=>[{x:w.start.x,z:w.start.y},{x:w.end.x,z:w.end.y}]);
    if(!pts.length)return {x:0,z:0,width:5,zWidth:5};
    const minX=Math.min(...pts.map(p=>p.x)),maxX=Math.max(...pts.map(p=>p.x)),minZ=Math.min(...pts.map(p=>p.z)),maxZ=Math.max(...pts.map(p=>p.z));
    return {x:(minX+maxX)/2,z:(minZ+maxZ)/2,width:Math.max(1,maxX-minX),zWidth:Math.max(1,maxZ-minZ)};
  },[walls]);
  const add=(kind:ArchitecturalElement['kind'])=>{
    const id=globalThis.crypto?.randomUUID?.()??`arch-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const column=kind==='column';
    const targetWalls=!column&&wallPlacement==='all'?walls.filter(w=>(w.floor??0)===floor&&w.type==='exterior'&&w.kind!=='helper-line'):[];
    const created:ArchitecturalElement[]=targetWalls.length?targetWalls.map(w=>{const dx=w.end.x-w.start.x,dz=w.end.y-w.start.y,len=getWallActualLength(w);return{id:id+`-${w.id}`,kind,floor,x:(w.start.x+w.end.x)/2,z:(w.start.y+w.end.y)/2,y:.08,width:len,height:.28,depth:Math.max(.3,w.thickness),rotation:Math.atan2(-dz,dx),color:'#eee4d4',material:'marble',profile,capital,baseSteps:2,fluted,mounting:'wall-mounted',corniceStyle,wallId:w.id,along:0,length:len,spanFloors:1};}):[{id,kind,floor,x:bounds.x,z:bounds.z,y:.08,width:column ? .48 : Math.min(5,bounds.width),height:column?Math.max(2.5,settings.floorHeight-.12):.28,depth:column ? .48 : .3,rotation:0,color:'#eee4d4',material:'marble',profile,capital,baseSteps:2,fluted,mounting:'free',corniceStyle,length:column?undefined:Math.min(5,bounds.width),spanFloors:1}];
    update({architecturalElements:[...(settings.architecturalElements??[]),...created]});
  };
  const card=(label:string,kind:ArchitecturalElement['kind'])=><button type="button" key={label} onClick={()=>add(kind)} style={{background:'#0b1b2b',border:'1px solid #31566c',borderRadius:9,color:'#dff8ff',padding:8,textAlign:'center',font:'inherit',cursor:'pointer',minHeight:76}}><svg aria-hidden="true" viewBox="0 0 42 38" width="42" height="38" style={{display:'block',margin:'0 auto 4px',color:'#9ce8f1'}}><path d="M7 34h28M10 31h22M14 9h14M11 6h20M16 10v20m10-20v20M13 30h16" fill="none" stroke="currentColor" strokeWidth="2.4"/><path d="M18 10h6v20h-6z" fill="currentColor" opacity=".2"/></svg>{label}</button>;
  return <SectionShell title="مكتبة العناصر المعمارية">
    <p style={{margin:'0 0 8px',fontSize:12,lineHeight:1.7,color:'#aac8d8'}}>عناصر زخرفية ثلاثية الأبعاد محفوظة مع المشروع، ولا تدخل في الكميات الإنشائية.</p>
    <FormRow label="وضع إضافة الكرانيش"><select style={numericInputStyle} value={wallPlacement} onChange={e=>setWallPlacement(e.target.value as 'free'|'all')}><option value="free">عنصر حر</option><option value="all" disabled={!walls.some(w=>(w.floor??0)===floor&&w.type==='exterior')}>تثبيت على جميع الجدران الخارجية لهذا الدور</option></select></FormRow>
    {wallPlacement==='all'&&<small style={{display:'block',marginBottom:8,color:'#a9dce7'}}>تُتبع مسارات الجدران المستقيمة والمقوسة، مع وصلات تغطي التقاء المسارات عند الأركان.</small>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(82px,1fr))',gap:6}}>{card('عمود معماري','column')}{card('كرنيش علوي','roof-cornice')}{card('حزام دور','belt')}{card('كرنيش بلكونة','balcony-cornice')}</div>
    <FormRow label="شكل العمود"><select style={numericInputStyle} value={profile} onChange={e=>setProfile(e.target.value as ArchitecturalColumnProfile)}><option value="round">دائري</option><option value="square">مربع</option><option value="hexagonal">سداسي</option><option value="octagonal">مثمن</option><option value="half-round">نصف دائري جداري</option><option value="pilaster">كتف جداري</option></select></FormRow>
    <FormRow label="التاج"><select style={numericInputStyle} value={capital} onChange={e=>setCapital(e.target.value as ArchitecturalCapital)}><option value="none">بدون</option><option value="doric">دوري</option><option value="ionic">أيوني</option><option value="corinthian">كورنثي</option><option value="modern">حديث</option></select></FormRow>
    <FormRow label="نمط الكرنيش"><select style={numericInputStyle} value={corniceStyle} onChange={e=>setCorniceStyle(e.target.value as ArchitecturalCorniceStyle)}><option value="straight">مستقيم</option><option value="arched">مقوس</option><option value="stepped">متدرج</option><option value="ornate">مزخرف</option></select></FormRow>
    <ToggleRow label="تخديد العمود" checked={fluted} onChange={setFluted}/>
  </SectionShell>;
};
// ============================================================
// قسم الأبعاد
// ============================================================
export const DimensionsSection: React.FC<SectionProps> = ({ settings, update }) => {
  const [floorStr, setFloorStr] = React.useState(String(settings.floorHeight));
  React.useEffect(() => {
    setFloorStr(String(settings.floorHeight));
  }, [settings.floorHeight]);
  const commitFloor = () => {
    const v = parseFloat(floorStr.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0)).replace(/[،,]/g, '.'));
    if (!isNaN(v) && v > 0.5 && v <= 20) {
      update({
        floorHeight: v,
        sectionHeight: settings.sectionHeight > v ? v : settings.sectionHeight,
      });
    } else {
      setFloorStr(String(settings.floorHeight));
    }
  };
  return (
    <SectionShell title="الأبعاد">
      <FormRow label="ارتفاع الدور (م)">
        <input
          type="text"
          inputMode="decimal"
          dir="ltr"
          value={floorStr}
          onChange={(e) => setFloorStr(e.target.value)}
          onBlur={commitFloor}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitFloor();
              (e.target as HTMLInputElement).blur();
            }
          }}
          style={numericInputStyle} onFocus={(e) => e.currentTarget.select()}
        />
      </FormRow>
      <SliderRow
        label="ارتفاع القطاع (م)"
        value={settings.sectionHeight}
        min={0}
        max={settings.floorHeight}
        step={0.1}
        display={
          settings.sectionHeight === 0
            ? 'كامل'
            : settings.sectionHeight.toFixed(2)
        }
        onChange={(v) => update({ sectionHeight: v })}
      />
      <ToggleRow
        label="إظهار الشبكة"
        checked={settings.showGrid}
        onChange={(v) => update({ showGrid: v })}
      />
      <ToggleRow
        label="إظهار الأرضية"
        checked={settings.showFloor}
        onChange={(v) => update({ showFloor: v })}
      />
      <ColorPicker
        label="لون مقطع الجدران (عند القص)"
        value={settings.cutSectionColor}
        onChange={(v) => update({ cutSectionColor: v })}
      />
    </SectionShell>
  );
};
// ============================================================
// قسم الجدران
// ============================================================
export const WallsSection: React.FC<SectionProps> = ({ settings, update }) => (
  <SectionShell title="تشطيب الجدران والخامة">
    <ColorPicker
      label="لون الجدار"
      value={settings.wallColor}
      onChange={(v) => update({ wallColor: v })}
    />
    <ButtonGroup
      label="نوع التشطيب الخارجي"
      options={[
        { value: 'plain', label: 'ملس' },
        { value: 'marble', label: 'رخام' },
        { value: 'block', label: 'بلوك' },
        { value: 'stone', label: 'حجر' },
        { value: 'granite', label: 'جرانيت' },
        { value: 'brick', label: 'طوب' },
        { value: 'concrete', label: 'خرسانة مكشوفة' },
        { value: 'wood', label: 'خشب' },
        { value: 'porcelain', label: 'بورسلان' },
        { value: 'cladding', label: 'كلادينج' },
        { value: 'glass', label: 'زجاج معماري (معتم)' },
      ]}
      selected={settings.wallMaterial}
      onChange={(v) => update({ wallMaterial: v as WallMaterialType })}
    />
    <ButtonGroup label="نقش الرخام المجسم" selected={settings.marbleRelief??'none'} options={[{value:'none',label:'بدون بروز'},{value:'bands',label:'أحزمة بارزة'},{value:'alternating',label:'قطع متبادلة'},{value:'quoins',label:'أركان بارزة'},{value:'pilasters',label:'إطارات رأسية'}]} onChange={v=>update({marbleRelief:v as View3DSettings['marbleRelief']})}/>
    {settings.marbleRelief && settings.marbleRelief!=='none' && <>
      <ColorPicker label="لون نقش الرخام" value={settings.marbleReliefColor??settings.wallColor} onChange={v=>update({marbleReliefColor:v})}/>
      <SliderRow label="ارتفاع الصف" value={settings.marbleCourse??.3} min={.15} max={.6} step={.05} display={`${Math.round((settings.marbleCourse??.3)*100)} سم`} onChange={v=>update({marbleCourse:v})}/>
      <SliderRow label="بروز الرخام" value={settings.marbleDepth??.04} min={.01} max={.15} step={.01} display={`${Math.round((settings.marbleDepth??.04)*100)} سم`} onChange={v=>update({marbleDepth:v})}/>
      <SliderRow label="عرض منطقة الركن" value={settings.marbleCornerWidth??.5} min={.2} max={1.2} step={.05} display={`${Math.round((settings.marbleCornerWidth??.5)*100)} سم`} onChange={v=>update({marbleCornerWidth:v})}/>
    </>}
    <p style={{margin:'0 0 6px',fontSize:12,lineHeight:1.6,color:'#a9c1d0'}}>حرك المؤشرات للتجربة؛ تُطبّق القيمة بعد ترك المؤشر. خشونة أعلى تعني سطحاً أطفأ، وبروز أعلى يعني تفاصيل سطحية أوضح.</p>
    <SliderRow label="حجم تكرار نقش الخامة" value={settings.wallPatternScale ?? 1} min={0.5} max={3} step={0.1} display={`${(settings.wallPatternScale ?? 1).toFixed(1)}×`} onChange={v => update({wallPatternScale:v})}/>
    <SliderRow label="خشونة السطح (مطفي إلى لامع)" value={settings.wallRoughness ?? 0.6} min={0.05} max={1} step={0.05} display={settings.wallRoughness == null ? 'حسب الخامة' : `${Math.round(settings.wallRoughness*100)}%`} onChange={v=>update({wallRoughness:v})}/>
    <SliderRow label="قوة اللمعان المعدني" value={settings.wallMetalness ?? 0.05} min={0} max={1} step={0.05} display={settings.wallMetalness==null?'حسب الخامة':`${Math.round(settings.wallMetalness*100)}%`} onChange={v=>update({wallMetalness:v})}/>
    <SliderRow label="قوة تفاصيل سطح الخامة" value={settings.wallBumpStrength ?? 0.025} min={0} max={0.12} step={0.005} display={`${Math.round((settings.wallBumpStrength ?? 0.025)*100)} سم`} onChange={v=>update({wallBumpStrength:v})}/>
    <button type="button" onClick={()=>update({wallRoughness:null,wallMetalness:null,wallBumpStrength:0.025,wallPatternScale:1})} style={{...numericInputStyle,width:'100%'}}>استعادة خصائص الخامة الافتراضية</button>
  </SectionShell>
);
// ============================================================
// قسم الأبواب
// ============================================================
export const DoorsSection: React.FC<SectionProps> = ({ settings, update }) => (
  <SectionShell title="الأبواب">
    {/* ✅ الباب العادي */}
    <div style={{ fontSize: 12, fontWeight: 700, color: '#67e8f9', padding: '8px 4px 4px' }}>
      الباب العادي
    </div>
    <ColorPicker
      label="لون الباب"
      value={settings.doorColor}
      onChange={(v) => update({ doorColor: v })}
    />
    <SliderRow
      label="زاوية فتح الباب"
      value={settings.doorOpenAngle}
      min={0}
      max={90}
      step={5}
      display={`${settings.doorOpenAngle}°`}
      onChange={(v) => update({ doorOpenAngle: v })}
    />
    <ButtonGroup label="نموذج الباب الداخلي" selected={settings.doorModel ?? 'plain'} options={[{value:'plain',label:'سادة'},{value:'panel',label:'حشوات بارزة'},{value:'modern',label:'خطوط عصرية'}]} onChange={v=>update({doorModel:v})}/>
    <ColorPicker label="لون المقبض" value={settings.doorHandleColor ?? '#FFD700'} onChange={v=>update({doorHandleColor:v})}/>
    {/* ✅ الباب الرئيسي (ليزر كت) */}
    <div style={{ fontSize: 12, fontWeight: 700, color: '#67e8f9', padding: '12px 4px 4px', borderTop: '1px solid #29445a', marginTop: 8 }}>
      الباب الرئيسي (ليزر كت)
    </div>
    <ColorPicker
      label="لون الإطار"
      value={settings.mainDoorFrameColor}
      onChange={(v) => update({ mainDoorFrameColor: v })}
    />
    <ColorPicker
      label="لون الصفيحة"
      value={settings.mainDoorSheetColor}
      onChange={(v) => update({ mainDoorSheetColor: v })}
    />
    <ButtonGroup label="نموذج الباب الرئيسي" selected={settings.mainDoorModel ?? 'laser'} options={[{value:'laser',label:'ليزر كت'},{value:'plain',label:'سادة'},{value:'geometric',label:'هندسي'}]} onChange={v=>update({mainDoorModel:v})}/>
    <ColorPicker
      label="لون النقش"
      value={settings.mainDoorPatternColor}
      onChange={(v) => update({ mainDoorPatternColor: v })}
    />
  </SectionShell>
);
// ============================================================
// قسم النوافذ
// ============================================================
export const WindowsSection: React.FC<SectionProps> = ({ settings, update }) => (
  <SectionShell title="النوافذ والزجاج">
    <p style={{margin:'0 0 8px',fontSize:12,lineHeight:1.6,color:'#a9c1d0'}}>يغيّر شكل النافذة كل النوافذ في الدور أو النطاق المختار. اختر «مستطيلة» للشكل الرأسي المعتاد.</p>
    <ButtonGroup
      label="الشكل المعماري للنافذة"
      options={[
        { value: 'rect', label: 'مستطيلة رأسية' },
        { value: 'arch', label: 'مقوسة' },
        { value: 'triangle', label: 'مثلثة' },
        { value: 'slanted-left', label: 'مائلة يساراً' },
        { value: 'slanted-right', label: 'مائلة يميناً' },
      ]}
      selected={settings.windowStyle}
      onChange={(v) => update({ windowStyle: v as WindowStyleType })}
    />

    <ColorPicker
      label="لون الإطار"
      value={settings.windowFrameColor}
      onChange={(v) => update({ windowFrameColor: v })}
    />
    <ColorPicker
      label="لون الزجاج"
      value={settings.windowGlassColor}
      onChange={(v) => update({ windowGlassColor: v })}
    />
    <SliderRow
      label="شفافية الزجاج"
      value={1 - settings.windowGlassOpacity}
      min={0}
      max={1}
      step={0.05}
      display={`${Math.round((1 - settings.windowGlassOpacity) * 100)}%`}
      onChange={(v) => update({ windowGlassOpacity: 1 - v })}
    />
    <ToggleRow label="دمج النوافذ المتجاورة بزجاج واحد" checked={!!settings.mergeAdjacentWindows} onChange={v=>update({mergeAdjacentWindows:v})}/>
    {settings.mergeAdjacentWindows && <SliderRow label="أقصى فراغ للدمج (م)" value={settings.windowMergeGap??.18} min={0} max={.5} step={.02} display={`${Math.round((settings.windowMergeGap??.18)*100)} سم`} onChange={v=>update({windowMergeGap:v})}/>}
    <ToggleRow label="زجاج ممتد عبر الأدوار" checked={!!settings.continuousGlazing} onChange={v=>update({continuousGlazing:v})}/>
    <SliderRow label="عرض الإطار" value={settings.windowFrameWidth ?? 0.06} min={0.03} max={0.12} step={0.01}
      display={`${Math.round((settings.windowFrameWidth ?? 0.06)*100)} سم`} onChange={v=>update({windowFrameWidth:v})}/>
    <ButtonGroup label="شبكة حماية خارجية" options={[{value:'none',label:'بدون'},{value:'vertical',label:'قضبان رأسية'},{value:'grid',label:'شبكة مربعة'}]}
      selected={settings.windowGrille ?? 'none'} onChange={v=>update({windowGrille:v})}/>
    {(settings.windowGrille ?? 'none') !== 'none'&&<p style={{margin:'0 0 6px',fontSize:12,color:'#a9c1d0'}}>تُثبت الشبكة على الوجه الخارجي للزجاج.</p>}
    {(settings.windowGrille ?? 'none') !== 'none' && <ColorPicker label="لون شبك الحماية" value={settings.windowGrilleColor ?? '#333333'} onChange={v=>update({windowGrilleColor:v})}/>}
    <ButtonGroup
      label="عدد أقسام الزجاج أفقياً"
      options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))}
      selected={settings.windowSashCols}
      onChange={(v) => update({ windowSashCols: v })}
      compact
    />
    <ButtonGroup
      label="عدد أقسام الزجاج رأسياً"
      options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
      selected={settings.windowSashRows}
      onChange={(v) => update({ windowSashRows: v })}
      compact
    />
    <details><summary>خيارات الزجاج والإطار المتقدمة</summary>
    <SliderRow label="قوة انعكاس الزجاج" value={settings.windowGlassReflection ?? 0.65} min={0} max={1} step={0.05} display={`${Math.round((settings.windowGlassReflection ?? 0.65)*100)} %`} onChange={v=>update({windowGlassReflection:v})}/>
    <SliderRow label="خشونة الزجاج" value={settings.windowGlassRoughness ?? 0.12} min={0.02} max={1} step={0.02} display={`${Math.round((settings.windowGlassRoughness ?? 0.12)*100)} %`} onChange={v=>update({windowGlassRoughness:v})}/>
    <SliderRow label="عمق إطار الألمنيوم" value={settings.windowFrameDepth ?? 0.08} min={0.03} max={0.25} step={0.01} display={`${Math.round((settings.windowFrameDepth ?? 0.08)*100)} سم`} onChange={v=>update({windowFrameDepth:v})}/>
    <SliderRow label="عرض فواصل الألمنيوم" value={settings.windowMullionWidth ?? 0.03} min={0.015} max={0.12} step={0.005} display={`${Math.round((settings.windowMullionWidth ?? 0.03)*100)} سم`} onChange={v=>update({windowMullionWidth:v})}/>
    </details>
  </SectionShell>
);
// ============================================================
// قسم الكورنيش
// ============================================================
export const CorniceSection: React.FC<SectionProps> = ({ settings, update }) => (
  <SectionShell title="كرانيش النوافذ والأبواب والواجهة">
    <p style={{margin:'0 0 8px',fontSize:12,lineHeight:1.6,color:'#a9c1d0'}}>هذا المفتاح يُظهر أو يخفي الإطارات البارزة حول النوافذ والأبواب الرئيسية.</p>
    <ToggleRow
      label="إظهار كرانيش الفتحات"
      checked={settings.showCornice}
      onChange={(v) => update({ showCornice: v })}
    />
    <ColorPicker
      label="لون الكورنيش"
      value={settings.corniceColor}
      onChange={(v) => update({ corniceColor: v })}
    />
    {settings.showCornice && <>
    <SliderRow label="سماكة إطار النافذة الحجري" value={settings.windowCorniceWidth ?? 0.1} min={0.03} max={0.35} step={0.01} display={`${Math.round((settings.windowCorniceWidth ?? 0.1)*100)} سم`} onChange={v=>update({windowCorniceWidth:v})}/>
    <SliderRow label="بروز الإطار عن الجدار" value={settings.windowCorniceDepth ?? 0.15} min={0.02} max={0.35} step={0.01} display={`${Math.round((settings.windowCorniceDepth ?? 0.15)*100)} سم`} onChange={v=>update({windowCorniceDepth:v})}/>
    <ButtonGroup label="طبقات إطار الرخام" options={[1,2,3].map(n=>({value:n,label:String(n)}))} selected={settings.windowCorniceLayers ?? 1} onChange={v=>update({windowCorniceLayers:v})}/>
    <ButtonGroup label="حزام زخرفي أعلى النافذة" options={[{value:'off',label:'بدون'},{value:'on',label:'ظاهر'}]} selected={settings.windowCorniceOrnament?'on':'off'} onChange={v=>update({windowCorniceOrnament:v==='on'})}/>
    <ButtonGroup label="زخرفة أسفل النافذة" options={[{value:'none',label:'بدون'},{value:'balusters',label:'درابزين'},{value:'lattice',label:'شبكي'},{value:'panels',label:'حشوات'}]} selected={settings.windowSillOrnament??'balusters'} onChange={v=>update({windowSillOrnament:v as View3DSettings['windowSillOrnament']})}/>
    </>}
      <ButtonGroup label="كورنيش أفقي" selected={settings.facadeCornice || 'none'} options={[{value:'none',label:'بدون'},{value:'simple',label:'بسيط'},{value:'stepped',label:'متدرج'}]} onChange={v=>update({facadeCornice:v==='none'?false:v})}/>
    <ToggleRow label="حزام أفقي زخرفي" checked={!!settings.facadeBelt} onChange={v=>update({facadeBelt:v})}/>
    <ColorPicker label="لون زخارف الواجهة" value={settings.facadeColor??'#eee8dc'} onChange={v=>update({facadeColor:v})}/>
    <SliderRow label="ارتفاع الحزام (م)" value={settings.facadeBandHeight??.16} min={.04} max={.4} step={.01} display={`${Math.round((settings.facadeBandHeight??.16)*100)} سم`} onChange={v=>update({facadeBandHeight:v})}/>
    <SliderRow label="بروز الزخارف (م)" value={settings.facadeDepth??.08} min={.02} max={.3} step={.01} display={`${Math.round((settings.facadeDepth??.08)*100)} سم`} onChange={v=>update({facadeDepth:v})}/>
  </SectionShell>
);
export const SolidWallDecorationsSection: React.FC<SectionProps> = ({settings,update}) => (
  <SectionShell title="زخارف الجدران المصمتة">
    <p style={{fontSize:12}}>تعمل بصورة مستقلة عن كرانيش النوافذ والأبواب، على الجدران الخالية من الفتحات.</p>
    <ButtonGroup label="زخارف الجدران المصمتة (مستقلة عن كرانيش الفتحات)" selected={settings.facadeScreen || 'none'} options={[{value:'none',label:'بدون'},{value:'fins',label:'شرائح رأسية'},{value:'lattice',label:'شبكية'}]} onChange={v=>update({facadeScreen:v==='none'?false:v})}/>
    <p style={{fontSize:12}}>لون وبروز زخارف الواجهة مشتركان مع الأحزمة الأفقية.</p>
    <ColorPicker label="لون زخارف الواجهة" value={settings.facadeColor??'#eee8dc'} onChange={v=>update({facadeColor:v})}/>
    <SliderRow label="بروز الزخارف" value={settings.facadeDepth??.08} min={.02} max={.3} step={.01} display={`${Math.round((settings.facadeDepth??.08)*100)} سم`} onChange={v=>update({facadeDepth:v})}/>
  </SectionShell>
);
// ============================================================
// قسم سور محيط الأرض
// ============================================================
export const FenceSection: React.FC<SectionProps> = ({ settings, update }) => (
  <SectionShell title="سور محيط الأرض">
    <ToggleRow
      label="إظهار السور"
      checked={settings.showFence}
      onChange={(v) => update({ showFence: v })}
    />
    {settings.showFence && (
      <>
        <SliderRow
          label="ارتفاع السور (م)"
          value={settings.fenceHeight}
          min={0.5}
          max={6}
          step={0.1}
          display={`${settings.fenceHeight.toFixed(1)} م`}
          onChange={(v) => update({ fenceHeight: v })}
        />
        <ButtonGroup
          label="نوع البناء"
          options={[
            { value: 'plain', label: 'ملس' },
            { value: 'marble', label: 'رخام' },
            { value: 'block', label: 'بلوك' },
            { value: 'stone', label: 'حجر' },
        { value: 'granite', label: 'جرانيت' },
        { value: 'brick', label: 'طوب' },
        { value: 'concrete', label: 'خرسانة مكشوفة' },
        { value: 'wood', label: 'خشب' },
        { value: 'porcelain', label: 'بورسلان' },
        { value: 'cladding', label: 'كلادينج' },
        { value: 'glass', label: 'زجاج معماري (معتم)' },
          ]}
          selected={settings.fenceMaterial}
          onChange={(v) => update({ fenceMaterial: v as WallMaterialType })}
        />
        <ColorPicker
          label="لون السور"
          value={settings.fenceColor}
          onChange={(v) => update({ fenceColor: v })}
        />
      </>
    )}
  </SectionShell>
);
// ============================================================
// قسم نطاق العرض (كل الأدوار / دور محدد)
// ============================================================
export const ViewScopeSection: React.FC<SectionProps & { maxFloor: number }> = ({
  settings,
  update,
  maxFloor,
}) => {
  const options = [
    { value: 'all', label: '🏢 الكل' },
    ...Array.from({ length: maxFloor + 1 }, (_, i) => ({
      value: i,
      label: i === 0 ? '🏠 الأرضي' : `🏢 ${i}`,
    })),
  ];
  return (
    <SectionShell title="نطاق العرض">
      <ButtonGroup
        label="اعرض (إعداد عام للمشهد)"
        options={options}
        selected={settings.displayFloor ?? 'all'}
        onChange={(v) => update({ displayFloor: v })}
        compact
      />
      {settings.displayFloor !== 'all' && (
        <div style={{ fontSize: 11, color: '#9fb5c8', textAlign: 'center', paddingTop: 6 }}>
          ⚠️ سيظهر الدور {settings.displayFloor} فقط في المنظور
        </div>
      )}
    </SectionShell>
  );
};
// ============================================================
// قسم الأرضية والشوارع
// ============================================================
export const StreetsSection: React.FC<SectionProps> = ({ settings, update }) => {
  const toggleSide = (s: StreetSide) => {
    const arr = settings.streetSides ?? [];
    const next = arr.includes(s) ? arr.filter(x => x !== s) : [...arr, s];
    update({ streetSides: next });
  };
  const sides: { key: StreetSide; label: string }[] = [
    { key: 'north', label: '⬆️ شمال' },
    { key: 'south', label: '⬇️ جنوب' },
    { key: 'east', label: '➡️ شرق' },
    { key: 'west', label: '⬅️ غرب' },
  ];
  return (
    <SectionShell title="الأرضية والشوارع">
      <ToggleRow label="خطوط الشوارع" checked={settings.showStreetMarkings ?? true} onChange={v => update({showStreetMarkings: v})} />
      <ToggleRow label="البردورات" checked={settings.showStreetCurbs ?? true} onChange={v => update({showStreetCurbs: v})} />
      <ToggleRow label="أشجار الرصيف" checked={settings.showStreetTrees ?? false} onChange={v => update({showStreetTrees: v})} />
      <ToggleRow label="أعمدة الإنارة" checked={settings.showStreetLights ?? false} onChange={v => update({showStreetLights: v})} />
      <ToggleRow label="المساحات الخضراء" checked={settings.showStreetGreenery ?? false} onChange={v => update({showStreetGreenery: v})} />
      <ToggleRow label="سحب خفيفة في السماء" checked={settings.showSkyClouds ?? true} onChange={v => update({showSkyClouds: v})} />

      <ColorPicker
        label="لون بلاط الرصيف"
        value={settings.groundTileColor}
        onChange={(v) => update({ groundTileColor: v })}
      />
      <ButtonGroup label="نمط بلاط الرصيف" selected={settings.groundTileStyle ?? 'square'} options={[{value:'square',label:'مربعات'},{value:'running-bond',label:'متداخل'},{value:'stone',label:'حجر طبيعي'}]} onChange={v=>update({groundTileStyle:v as GroundTileStyle})}/>
      <ColorPicker
        label="لون الأسفلت"
        value={settings.streetColor}
        onChange={(v) => update({ streetColor: v })}
      />
      <div style={{ padding: '10px 4px' }}>
        <span style={sectionLabelStyle}>الجهات المطلة على شوارع:</span>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          {sides.map((s) => {
            const active = (settings.streetSides ?? []).includes(s.key);
            return (
              <button
                key={s.key}
                onClick={() => toggleSide(s.key)}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: active ? '#00509e' : '#f0f0f0',
                  color: active ? '#fff' : '#333',
                }}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
      <SliderRow
        label="عرض الرصيف (م)"
        value={settings.sidewalkWidth ?? 2}
        min={1}
        max={5}
        step={0.25}
        display={`${(settings.sidewalkWidth ?? 2).toFixed(2)} م`}
        onChange={(v) => update({ sidewalkWidth: v })}
      />
      <SliderRow
        label="ارتفاع الرصيف (م)"
        value={settings.sidewalkRaised ?? 0.15}
        min={0.05}
        max={0.5}
        step={0.01}
        display={`${((settings.sidewalkRaised ?? 0.15) * 100).toFixed(0)} سم`}
        onChange={(v) => update({ sidewalkRaised: v })}
      />
      <SliderRow
        label="عرض الشارع (م)"
        value={settings.streetWidth ?? 6}
        min={3}
        max={20}
        step={0.5}
        display={`${(settings.streetWidth ?? 6).toFixed(1)} م`}
        onChange={(v) => update({ streetWidth: v })}
      />
      <SliderRow
        label="ارتفاع باب المحل عن الشارع"
        value={settings.shopDoorElevation ?? 0.15}
        min={0}
        max={0.6}
        step={0.01}
        display={`${((settings.shopDoorElevation ?? 0.15) * 100).toFixed(0)} سم`}
        onChange={(v) => update({ shopDoorElevation: v })}
      />
      <SliderRow
        label="ارتفاع الباب الرئيسي عن الشارع"
        value={settings.mainDoorElevation ?? 0.15}
        min={0}
        max={0.6}
        step={0.01}
        display={`${((settings.mainDoorElevation ?? 0.15) * 100).toFixed(0)} سم`}
        onChange={(v) => update({ mainDoorElevation: v })}
      />
    </SectionShell>
  );
};

const OUTDOOR_ASSETS: {kind:OutdoorElementKind;label:string;emoji:string;color:string;secondaryColor?:string;size:[number,number,number]}[] = [
  {kind:'tree',label:'شجرة',emoji:'🌳',color:'#765235',secondaryColor:'#4b853c',size:[2.5,4.5,2.5]},
  {kind:'palm',label:'نخلة',emoji:'🌴',color:'#9a7046',secondaryColor:'#39824a',size:[3,5.5,3]},
  {kind:'shrub',label:'شجيرة',emoji:'🌿',color:'#477b38',secondaryColor:'#477b38',size:[1.2,.9,1.2]},
  {kind:'flowers',label:'حوض زهور',emoji:'🌷',color:'#554333',size:[1.8,.65,1]},
  {kind:'grass',label:'رقعة عشب',emoji:'🌱',color:'#54813f',secondaryColor:'#54813f',size:[2,.25,2]},
  {kind:'car',label:'سيارة',emoji:'🚘',color:'#263d53',size:[4.4,1.65,2]},
  {kind:'fence',label:'سياج',emoji:'🪵',color:'#d4c7ac',size:[3,1.8,.2]},
  {kind:'gate',label:'بوابة',emoji:'🚪',color:'#343d42',size:[3.5,2.3,.28]},
  {kind:'pool',label:'مسبح',emoji:'🏊',color:'#e5dfd0',size:[5,.65,3.2]},
  {kind:'fountain',label:'نافورة',emoji:'⛲',color:'#d8d2c4',size:[2,1.8,2]},
  {kind:'pergola',label:'برجولة',emoji:'🏡',color:'#9a7654',size:[4,2.8,3]},
  {kind:'bench',label:'جلسة / مقعد',emoji:'🪑',color:'#876445',size:[2,1.1,.8]},
  {kind:'streetlight',label:'إنارة شارع',emoji:'💡',color:'#424c52',size:[.6,5,.6]},
  {kind:'paving',label:'بلاط خارجي',emoji:'▦',color:'#aaa69d',size:[3,.18,3]},
];

export const OutdoorElementsSection: React.FC<SectionProps & {walls?:import('../../core/types').Wall[]}> = ({settings,update,walls=[]}) => {
  const bounds=React.useMemo(()=>{
    const points=walls.filter(w=>w.kind!=='helper-line').flatMap(w=>[{x:w.start.x,z:w.start.y},{x:w.end.x,z:w.end.y}]);
    if(!points.length)return{x:0,z:0};
    const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x));
    const minZ=Math.min(...points.map(p=>p.z)),maxZ=Math.max(...points.map(p=>p.z));
    return{x:(minX+maxX)/2,z:maxZ+1.5};
  },[walls]);
  const add=(asset:typeof OUTDOOR_ASSETS[number])=>{
    const [width,height,depth]=asset.size;
    const element:OutdoorElement={id:globalThis.crypto?.randomUUID?.()??`site-${Date.now()}-${Math.random().toString(36).slice(2)}`,kind:asset.kind,x:bounds.x,z:bounds.z,y:0,width,height,depth,rotation:0,color:asset.color,secondaryColor:asset.secondaryColor};
    update({outdoorElements:[...(settings.outdoorElements??[]),element]});
  };
  return <SectionShell title="مكتبة البيئة الخارجية">
    <p style={{margin:'0 0 9px',fontSize:12,lineHeight:1.7,color:'#aac8d8'}}>أضف العنصر ثم فعّل «تحديد عنصر» وانقره في المنظور لتحريكه وتعديل أبعاده ودورانه ونسخه أو حذفه. تحفظ العناصر مع المشروع ولا تدخل في حساب الكميات.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(78px,1fr))',gap:7}}>
      {OUTDOOR_ASSETS.map(asset=><button key={asset.kind} type="button" onClick={()=>add(asset)} aria-label={`إضافة ${asset.label}`} style={{minHeight:82,padding:7,borderRadius:10,border:'1px solid #31566c',background:'linear-gradient(145deg,#193c52,#0b1b2b)',color:'#e6f7ff',cursor:'pointer',fontFamily:'inherit'}}>
        <span aria-hidden="true" style={{display:'grid',placeItems:'center',height:40,marginBottom:3,borderRadius:7,background:'radial-gradient(ellipse at center,#35768a66,transparent 75%)',fontSize:26}}>{asset.emoji}</span><span style={{fontSize:11,fontWeight:700}}>{asset.label}</span>
      </button>)}
    </div>
    <div style={{marginTop:9,fontSize:12,color:'#8ee8f5'}}>العناصر المضافة: {(settings.outdoorElements??[]).length}</div>
  </SectionShell>;
};
// ============================================================
// قسم إضاءة البلكونات
// ============================================================
export const BalconyLightSection: React.FC<SectionProps> = ({ settings, update }) => (
  <SectionShell title="إضاءة البلكونات">
    <ToggleRow
      label="إظهار شريط الإضاءة تحت السقف"
      checked={settings.showBalconyLight}
      onChange={(v) => update({ showBalconyLight: v })}
    />
    {settings.showBalconyLight && (
      <>
        <ColorPicker
          label="لون الإضاءة"
          value={settings.balconyLightColor}
          onChange={(v) => update({ balconyLightColor: v })}
        />
        <SliderRow
          label="شدة الإضاءة"
          value={settings.balconyLightIntensity}
          min={0.5}
          max={6}
          step={0.1}
          display={settings.balconyLightIntensity.toFixed(1)}
          onChange={(v) => update({ balconyLightIntensity: v })}
        />
        <SliderRow label="بعد الإضاءة عن الجدار" value={settings.balconyLightOffset ?? 0.10} min={0.05} max={0.50} step={0.01} display={`${Math.round((settings.balconyLightOffset ?? 0.10)*100)} سم`} onChange={v=>update({balconyLightOffset:v})}/>
      </>
    )}
  </SectionShell>
);

// Existing slab settings, exposed without changing scene geometry logic.
export const SlabsSection: React.FC<SectionProps> = ({settings, update}) => (
  <SectionShell title="الأسقف الخرسانية">
    <ColorPicker label="لون الدرج" value={settings.stairColor ?? '#f5f0e8'} onChange={v=>update({stairColor:v})}/>
    <ColorPicker label="لون البسطات" value={settings.stairLandingColor ?? '#f5f0e8'} onChange={v=>update({stairLandingColor:v})}/>
    <SliderRow label="سماكة البسطة (م)" value={settings.stairLandingThickness ?? 0.2} min={0.1} max={0.4} step={0.01} display={String(settings.stairLandingThickness ?? 0.2)} onChange={v=>update({stairLandingThickness:v})}/>
    <ButtonGroup label="درابزين السلم" selected={settings.stairRailing ?? 'none'} options={[{value:'none',label:'بدون'},{value:'metal',label:'معدني'},{value:'glass',label:'زجاجي'}]} onChange={v=>update({stairRailing:v})}/>
    {(settings.stairRailing ?? 'none') !== 'none' && <>
      <ButtonGroup label="جانب الدرابزين" selected={settings.stairRailingSide ?? 'both'} options={[{value:'left',label:'يسار'},{value:'right',label:'يمين'},{value:'both',label:'الجانبان'}]} onChange={v=>update({stairRailingSide:v})}/>
      <SliderRow label="ارتفاع درابزين السلم (م)" value={settings.stairRailingHeight ?? 1} min={0.8} max={1.3} step={0.05} display={String(settings.stairRailingHeight ?? 1)} onChange={v=>update({stairRailingHeight:v})}/>
      <ColorPicker label="لون درابزين السلم" value={settings.stairRailingColor ?? '#526575'} onChange={v=>update({stairRailingColor:v})}/>
    </>}
    <ToggleRow label="إظهار الأسقف" checked={settings.showSlab} onChange={v => update({showSlab:v})} />
    <SliderRow label="سماكة السقف (م)" value={settings.slabThickness} min={0.05} max={1} step={0.01} display={String(settings.slabThickness)} onChange={v => update({slabThickness:v})} />
    <ColorPicker label="لون السقف" value={settings.slabColor} onChange={v => update({slabColor:v})} />
    <ButtonGroup label="تشطيب حافة السقف" selected={settings.slabEdgeStyle ?? 'stone'} options={[{value:'stone',label:'حجر متناوب'},{value:'smooth',label:'مصمت'},{value:'none',label:'بدون'}]} onChange={v=>update({slabEdgeStyle:v})}/>
    <ColorPicker label="لون الحافة" value={settings.slabBorderColor} onChange={v=>update({slabBorderColor:v})}/>
    <ButtonGroup label="درابزين البروزات المكشوفة" selected={settings.balconyRailing ?? 'none'} options={[{value:'none',label:'بدون'},{value:'metal',label:'معدني'},{value:'glass',label:'زجاجي'},{value:'solid',label:'مصمت'},{value:'marble',label:'رخامي'},{value:'mashrabiya',label:'مشربية'},{value:'marble-glass',label:'رخام + ألمنيوم + زجاج'}]} onChange={v=>update({balconyRailing:v as View3DSettings['balconyRailing']})}/>
    {(settings.balconyRailing ?? 'none') !== 'none' && <>
      <SliderRow label="ارتفاع الدرابزين (م)" value={settings.balconyRailingHeight ?? 1.1} min={0.8} max={1.5} step={0.05} display={String(settings.balconyRailingHeight ?? 1.1)} onChange={v=>update({balconyRailingHeight:v})}/>
      <ColorPicker label="لون الدرابزين" value={settings.balconyRailingColor ?? '#526575'} onChange={v=>update({balconyRailingColor:v})}/>
    </>}
  </SectionShell>
);

export const SceneLightingSection: React.FC<SectionProps> = ({settings, update}) => (
  <SectionShell title="الإضاءة والسماء والظلال">
    <ButtonGroup label="جودة عرض المشهد" selected={settings.renderQuality??'fast'} options={[{value:'fast',label:'اقتصادية'},{value:'balanced',label:'متوازنة'},{value:'high',label:'عالية'}]} onChange={v=>update({renderQuality:v as 'fast'|'balanced'|'high'})}/>
    <ButtonGroup label="وقت الشمس" selected={settings.lightingMode ?? 'day'} options={[{value:'morning',label:'صباح'},{value:'noon',label:'ظهر'},{value:'afternoon',label:'عصر'},{value:'sunset',label:'غروب'},{value:'night',label:'ليل'},{value:'day',label:'نهار'}]} onChange={v=>{const mode=v as LightingMode;const presets:Record<LightingMode,{sunAzimuth:number;sunElevation:number}>={morning:{sunAzimuth:105,sunElevation:18},noon:{sunAzimuth:45,sunElevation:68},afternoon:{sunAzimuth:255,sunElevation:30},sunset:{sunAzimuth:270,sunElevation:8},night:{sunAzimuth:45,sunElevation:20},day:{sunAzimuth:45,sunElevation:52}};update({lightingMode:mode,skyColor:undefined,...presets[mode]});}}/>
    <SliderRow label="شدة إضاءة المشهد" value={settings.sceneLightStrength ?? 1} min={0.2} max={2} step={0.1} display={`${Math.round((settings.sceneLightStrength ?? 1)*100)}%`} onChange={v=>update({sceneLightStrength:v})}/>
    <SliderRow label="شدة انعكاسات البيئة على المواد" value={settings.environmentIntensity ?? .35} min={0} max={1.5} step={.05} display={`${Math.round((settings.environmentIntensity ?? .35)*100)}%`} onChange={v=>update({environmentIntensity:v})}/>
    <SliderRow label="سطوع الصورة" value={settings.toneExposure ?? 1} min={.5} max={1.5} step={.05} display={`${Math.round((settings.toneExposure ?? 1)*100)}%`} onChange={v=>update({toneExposure:v})}/>
    <SliderRow label="اتجاه الشمس حول المبنى" value={settings.sunAzimuth ?? 45} min={0} max={360} step={5} display={`${settings.sunAzimuth ?? 45}°`} onChange={v=>update({sunAzimuth:v})}/>
    <SliderRow label="ارتفاع الشمس عن الأفق" value={settings.sunElevation ?? 52} min={2} max={88} step={1} display={`${settings.sunElevation ?? 52}°`} onChange={v=>update({sunElevation:v})}/>
    <SliderRow label="حرارة لون الإضاءة" value={settings.lightTemperature ?? 3200} min={1800} max={7500} step={100} display={`${settings.lightTemperature ?? 3200} K`} onChange={v=>update({lightTemperature:v,windowInteriorColor:undefined,facadeLightColor:undefined})}/>
    <small style={{display:'block',margin:'-3px 4px 5px',color:'#a9c1d0'}}>من 1800 كلفن دافئ إلى 7500 كلفن بارد؛ تستخدمها إضاءة النوافذ والواجهة ما لم تختر لوناً خاصاً.</small>
    <SliderRow label="توهج الإضاءة الداخلية ليلاً" value={settings.windowInteriorGlow ?? 0.45} min={0} max={1.5} step={0.05} display={`${Math.round((settings.windowInteriorGlow ?? 0.45)*100)} %`} onChange={v=>update({windowInteriorGlow:v})}/>
    <ColorPicker label="لون الإضاءة الداخلية للنوافذ" value={settings.windowInteriorColor ?? lightTemperatureToHex(settings.lightTemperature ?? 3200)} onChange={v=>update({windowInteriorColor:v})}/>
    <ToggleRow label="إضاءة مخفية أسفل كرانيش الواجهة" checked={settings.showCorniceLights ?? false} onChange={v=>update({showCorniceLights:v})}/>
    <ToggleRow label="مصابيح جدارية خارجية" checked={settings.showWallSconces ?? false} onChange={v=>update({showWallSconces:v})}/>
    <ToggleRow label="سبوتات موجهة على الواجهة" checked={settings.showFacadeSpots ?? false} onChange={v=>update({showFacadeSpots:v})}/>
    {(settings.showCorniceLights || settings.showWallSconces || settings.showFacadeSpots) && <>
      <ColorPicker label="لون إضاءة الواجهة" value={settings.facadeLightColor ?? lightTemperatureToHex(settings.lightTemperature ?? 3200)} onChange={v=>update({facadeLightColor:v})}/>
      <SliderRow label="شدة إضاءة الواجهة" value={settings.facadeLightIntensity ?? 2} min={0.2} max={5} step={0.1} display={`${(settings.facadeLightIntensity ?? 2).toFixed(1)}`} onChange={v=>update({facadeLightIntensity:v})}/>
    </>}
    <SliderRow label="شدة إنارة الحديقة ليلاً" value={settings.gardenLightIntensity ?? 1.4} min={0.1} max={4} step={0.1} display={`${(settings.gardenLightIntensity ?? 1.4).toFixed(1)}`} onChange={v=>update({gardenLightIntensity:v})}/>
    <ToggleRow label="تشغيل مصابيح الحديقة ليلاً" checked={settings.showGardenLights ?? true} onChange={v=>update({showGardenLights:v})}/>
    <ColorPicker label="لون السماء" value={settings.skyColor || (settings.lightingMode === 'night' ? '#101b35' : settings.lightingMode === 'sunset' ? '#e9a184' : settings.lightingMode === 'morning' ? '#b9d9f2' : '#87CEEB')} onChange={v=>update({skyColor:v})}/>
    <ToggleRow label="إظهار الظلال (نهاراً وغروباً)" checked={settings.sceneShadows ?? true} onChange={v=>update({sceneShadows:v})}/>
    <ToggleRow label="ظلال تماس ناعمة أسفل المبنى" checked={settings.contactShadows ?? true} onChange={v=>update({contactShadows:v})}/>
    <ButtonGroup label="دقة الظلال" selected={settings.shadowQuality ?? 'low'} options={[{value:'low',label:'اقتصادية'},{value:'high',label:'عالية'}]} onChange={v=>update({shadowQuality:v})}/>
  </SectionShell>
);

export const ShopDoorsSection: React.FC<SectionProps> = ({settings,update,shopDoorDimensions=[]}) => {
  const limits=shopDoorDimensions.map(d=>getShopDoorGeometryLimits(d.width,d.height,settings));
  const maxTransomHeight=limits.length?Math.max(...limits.map(l=>l.maxTransomHeight)):Math.max(.2,settings.shopTransomHeight??.4);
  const maxArchRise=limits.length?Math.max(...limits.map(l=>l.maxArchRise)):Math.max(.01,settings.shopArchHeight??.2);
  const transomValue=Math.min(settings.shopTransomHeight??.4,maxTransomHeight);
  const archValue=Math.min(settings.shopArchHeight??.2,maxArchRise);
  return (
<SectionShell title="أبواب المحلات التجارية">
    {/* ✅ باب المحل */}
    <div style={{ fontSize: 12, fontWeight: 700, color: '#67e8f9', padding: '12px 4px 4px', borderTop: '1px solid #29445a', marginTop: 8 }}>
      باب المحل (شتر)
    </div>
    <ColorPicker
      label="لون شرائح الشتر"
      value={settings.shopDoorColor}
      onChange={(v) => update({ shopDoorColor: v })}
    />
    <SliderRow
      label="عدد شرائح الشتر"
      value={settings.shopDoorSlatCount}
      min={8}
      max={60}
      step={1}
      display={`${settings.shopDoorSlatCount}`}
      onChange={(v) => update({ shopDoorSlatCount: Math.round(v) })}
    />
    <ColorPicker
      label="لون البناء والأعمدة"
      value={settings.shopBaseColor}
      onChange={(v) => update({ shopBaseColor: v })}
    />
    <ButtonGroup label="نموذج الشتر" selected={settings.shopDoorModel ?? 'slats'} options={[{value:'slats',label:'شرائح'},{value:'solid',label:'مصمت'}]} onChange={v=>update({shopDoorModel:v})}/>
<ButtonGroup label="شكل الكورنيش" selected={settings.shopCorniceStyle ?? 'legacy'} options={[{value:'legacy',label:'التصميم الأصلي'},{value:'straight',label:'مستقيم'},{value:'stepped',label:'متدرج'},{value:'classic',label:'كلاسيكي'},{value:'bold',label:'بارز'},{value:'arched',label:'مقوس'},{value:'none',label:'بدون كورنيش'}]} onChange={v=>update({shopCorniceStyle:v, ...(v==='arched'?{shopTransomShape:'arch' as const}:{})})}/>
<>
<ToggleRow label="إظهار النافذة العلوية" checked={settings.shopTransomVisible ?? true} onChange={v=>update({shopTransomVisible:v})}/>
{settings.shopTransomVisible !== false && <>
<ButtonGroup label="شكل النافذة العلوية" selected={settings.shopTransomShape ?? 'rect'} options={[{value:'rect',label:'مستطيلة'},{value:'arch',label:'مقوسة'}]} onChange={v=>update({shopTransomShape:v})}/>
{shopDoorDimensions.length===0&&<small style={{display:'block',margin:'0 4px 8px',color:'#a8c2d2'}}>أضف باب محل إلى المشروع ليُحسب الحد الهندسي من أبعاده الفعلية.</small>}
<SliderRow label="ارتفاع النافذة العلوية" value={transomValue} min={Math.min(.2,maxTransomHeight)} max={maxTransomHeight} step={.01} display={`${Math.round(transomValue*100)} سم`} onChange={v=>update({shopTransomHeight:Math.min(v,maxTransomHeight)})}/>{settings.shopTransomShape==='arch' && <SliderRow label="ارتفاع القوس (الحد الهندسي للأبواب)" value={archValue} min={Math.min(.01,maxArchRise)} max={maxArchRise} step={.01} display={`${Math.round(archValue*100)} سم`} onChange={v=>update({shopArchHeight:Math.min(v,maxArchRise)})}/>}<ColorPicker label="لون زجاج النافذة العلوية" value={settings.shopTransomColor ?? settings.windowGlassColor} onChange={v=>update({shopTransomColor:v})}/>
<SliderRow label="عدد أقسام الزجاج" value={settings.shopTransomDivisions ?? 4} min={1} max={8} step={1} display={`${settings.shopTransomDivisions ?? 4}`} onChange={v=>update({shopTransomDivisions:v})}/>
</>}
{settings.shopCorniceStyle !== 'none' && <>
<SliderRow label="سماكة شريط الكورنيش" value={settings.shopCorniceWidth ?? 0.2} min={0.05} max={0.4} step={.01} display={`${Math.round((settings.shopCorniceWidth ?? 0.2)*100)} سم`} onChange={v=>update({shopCorniceWidth:v})}/>
<SliderRow label="البروز عن وجه الجدار" value={settings.shopCorniceDepth ?? 0.08} min={0.01} max={0.4} step={.01} display={`${Math.round((settings.shopCorniceDepth ?? 0.08)*100)} سم`} onChange={v=>update({shopCorniceDepth:v})}/>
<SliderRow label="ارتفاع الشريط الإنشائي الفاصل" value={settings.shopSeparatorHeight ?? 0.4} min={0.05} max={0.6} step={.01} display={`${Math.round((settings.shopSeparatorHeight ?? 0.4)*100)} سم`} onChange={v=>update({shopSeparatorHeight:v})}/>
<ToggleRow label="الكرانيش الجانبية" checked={settings.shopSideCornice ?? true} onChange={v=>update({shopSideCornice:v})}/>
<ToggleRow label="الكورنيش العلوي" checked={settings.shopTopCornice ?? true} onChange={v=>update({shopTopCornice:v})}/>
<ToggleRow label="الكورنيش الزخرفي للشريط الفاصل" checked={settings.shopSeparatorCornice ?? true} onChange={v=>update({shopSeparatorCornice:v})}/>
<ColorPicker label="لون الكورنيش" value={settings.shopCorniceColor ?? settings.shopBaseColor} onChange={v=>update({shopCorniceColor:v})}/>
<ButtonGroup label="تشطيب الكورنيش" selected={settings.shopCorniceMaterial ?? 'stone'} options={[{value:'marble',label:'رخام'},{value:'stone',label:'حجر'},{value:'paint',label:'دهان'}]} onChange={v=>update({shopCorniceMaterial:v})}/>
</>}
</>
</SectionShell>);
};
