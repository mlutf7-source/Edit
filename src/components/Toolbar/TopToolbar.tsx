import { drawingFonts, loadDrawingFont } from '../../utils/drawingFonts';
import { createPortal } from 'react-dom';
import React, {
  useState,
  useRef,
  useEffect,
  useCallback
} from 'react';
import './editStudio.css';
import {StudioIcon} from './StudioIcon';

import {ColorPickerMenu} from './ColorPickerMenu';

import {LayersPanel} from './LayersPanel';
import type {LayersState} from './LayersPanel';
import type {AppMode,DrawingType,Axis,Wall} from '../../core/types';
import {AxisDialog} from '../Axis/AxisDialog';
import type {ColorTheme} from '../../core/colorTheme';

interface Props{
mode:AppMode;drawingType:DrawingType;onStartDrawing:(type:DrawingType)=>void;
onUndo:()=>void;onRedo:()=>void;historyLength:number;futureLength:number;
onAddAllDimensions:()=>void;onModeChange:(mode:AppMode)=>void;
layers:LayersState;onToggleLayer:(layer:keyof LayersState)=>void;
onToggleAllLayers:()=>void;allUnlocked:boolean;
dimensionFontSize:number;onDimensionFontSizeChange:(size:number)=>void;
onAddNorthArrow:()=>void;onAddAxes:(axes:Axis[])=>void;
onAddAxesFromWalls:()=>void;onDeleteAllAxes:()=>void;axes:Axis[];
showGrid:boolean;onToggleGrid:()=>void;onDeleteAllDimensions:()=>void;
globalTextSize:number;onGlobalTextSizeChange:(v:number)=>void;
globalFontFamily:string;onGlobalFontFamilyChange:(v:string)=>void;
axisBubbleSize:number;onAxisBubbleSizeChange:(v:number)=>void;
onOpenMultiStairDialog:()=>void;
onSetDoorType:(type:'regular'|'main'|'shop')=>void;
onSetColumnShape:(shape:'rect'|'circle')=>void;
onStartCurvedWall:()=>void;onStartDrawingBoundary:()=>void;
onStartCurvedLandBoundary?:()=>void;
onStartBalconyMode?:()=>void;
onStartDrawingHelperLine:()=>void;onBuildFenceOnBoundaries:()=>void;
onDeleteAllHelperLines:()=>void;onStartRoundCornerMode:()=>void;
onStartJoinWallsMode:()=>void;joinWallsMode?:boolean;joinWallsCount?:number;
onConfirmJoinWalls?:()=>void;onCancelJoinWalls?:()=>void;
onCurvedDimWallClick?:(wall:Wall)=>void;
theme:ColorTheme;onColorChange:(key:keyof ColorTheme,value:string)=>void;
onResetColors:()=>void;
}

type MenuItem={label:string;action:()=>void;danger?:boolean};

const btn:React.CSSProperties={
padding:'8px 7px',
border:'1px solid #c5d9ed',
borderRadius:8,
background:'#f0f8ff',
color:'#18395b',
fontSize:12,
fontWeight:700,
cursor:'pointer',
whiteSpace:'nowrap',
minWidth:0
};

const menu:React.CSSProperties={
position:'absolute',
top:'calc(100% + 6px)',
right:0,
zIndex:99999,
minWidth:215,
maxWidth:'min(90vw,300px)',
maxHeight:'min(65vh,420px)',
overflowY:'auto',
padding:6,
border:'1px solid var(--studio-menu-border,#315b74)',
borderRadius:10,
background:'var(--studio-menu-bg,#0b2438)',
boxShadow:'0 12px 30px #0008',
color:'var(--studio-menu-text,#f0faff)',
direction:'rtl'
};

const item:React.CSSProperties={
width:'100%',
display:'flex',
alignItems:'center',
gap:9,
padding:'10px',
border:0,
borderRadius:7,
background:'transparent',
color:'var(--studio-menu-text,#f0faff)',
fontSize:12,
textAlign:'right',
cursor:'pointer'
};

const field:React.CSSProperties={
width:65,
padding:'5px',
border:'1px solid #cbd5e1',
borderRadius:6,
fontSize:12,
textAlign:'center',
background:'#fff',
color:'var(--studio-menu-text,#f0faff)'
};

const cleanMenuLabel=(label:string)=>
label.replace(/[\p{Extended_Pictographic}\uFE0E\uFE0F\u200D]/gu,'')
.replace(/^[\s↪↩✓✕]+/u,'')
.trim();

const menuIconName=(label:string):React.ComponentProps<typeof StudioIcon>['name']=>{
const s=cleanMenuLabel(label);
if(/حذف|إزالة/.test(s))return 'trash';
if(/نسخ/.test(s))return 'copy';
if(/تحريك|نقل/.test(s))return 'move';
if(/قفل/.test(s))return 'lock';
if(/جدار|سور/.test(s))return 'wall';
if(/منحن|تقويس/.test(s))return 'arc';
if(/باب/.test(s))return 'door';
if(/نافذة/.test(s))return 'window';
if(/عمود/.test(s))return 'column';
if(/سلم|درج/.test(s))return 'stairs';
if(/محور|محاور/.test(s))return 'grid';
if(/بعد|أبعاد|قياس/.test(s))return 'ruler';
if(/غرفة|مطبخ|حمام|صالة/.test(s))return 'home';
if(/نص|كتابة/.test(s))return 'type';
if(/شمال|اتجاه/.test(s))return 'compass';
if(/طبقة|طبقات/.test(s))return 'layers';
if(/عرض|إظهار|إخفاء/.test(s))return 'eye';
if(/لون|ألوان/.test(s))return 'palette';
if(/رسم|خط|حدود/.test(s))return 'pencil';
return 'square';
};

const parseNumber=(value:string,fallback:number)=>{
const n=parseFloat(value.replace(',','.'));
return Number.isFinite(n)?n:fallback;
};

export const TopToolbar:React.FC<Props>=p=>{
const [fontSearch,setFontSearch]=useState('');
const [openMenu,setOpenMenu]=useState<string|null>(null);
const [showAxisDialog,setShowAxisDialog]=useState(false);
const [confirmation,setConfirmation]=useState<{message:string;action:()=>void}|null>(null);
const [menuPosition,setMenuPosition]=useState({top:0,left:0,width:240});
const menuPopupRef=useRef<HTMLDivElement>(null);
const toolbarRef=useRef<HTMLDivElement>(null);
const ribbonRef = useRef<HTMLDivElement>(null);

const [ribbonEdges, setRibbonEdges] = useState({
  left: false,
  right: false
});

const updateRibbonEdges = useCallback(() => {
  const ribbon = ribbonRef.current;

  if (!ribbon) return;

  const tabs = Array.from(ribbon.children) as HTMLElement[];

  if (tabs.length === 0) {
    setRibbonEdges({ left: false, right: false });
    return;
  }

  const viewport = ribbon.getBoundingClientRect();
  const tolerance = 2;

  const hasHiddenLeft = tabs.some(tab => {
    const rect = tab.getBoundingClientRect();
    return rect.left < viewport.left - tolerance;
  });

  const hasHiddenRight = tabs.some(tab => {
    const rect = tab.getBoundingClientRect();
    return rect.right > viewport.right + tolerance;
  });

  setRibbonEdges(previous => {
    if (
      previous.left === hasHiddenLeft &&
      previous.right === hasHiddenRight
    ) {
      return previous;
    }

    return {
      left: hasHiddenLeft,
      right: hasHiddenRight
    };
  });
}, []);

useEffect(() => {
  const ribbon = ribbonRef.current;

  if (!ribbon) return;

  updateRibbonEdges();

  const observer = new ResizeObserver(() => {
    updateRibbonEdges();
  });

  observer.observe(ribbon);

  Array.from(ribbon.children).forEach(child => {
    observer.observe(child);
  });

  window.addEventListener('resize', updateRibbonEdges);

  return () => {
    observer.disconnect();
    window.removeEventListener('resize', updateRibbonEdges);
  };
}, [updateRibbonEdges]);

// Menus render in a document-level layer so horizontal ribbon overflow cannot clip them.
const updateMenuPosition=useCallback(()=>{
  if(!openMenu)return;
  const trigger=Array.from(toolbarRef.current?.querySelectorAll<HTMLElement>('[data-studio-menu]')??[])
    .find(el=>el.dataset.studioMenu===openMenu);
  if(!trigger)return;
  const rect=trigger.getBoundingClientRect();
  const width=Math.min(300,Math.max(215,window.innerWidth-16));
  const left=Math.max(8,Math.min(rect.right-width,window.innerWidth-width-8));
  const estimatedHeight=menuPopupRef.current?.getBoundingClientRect().height??300;
  const below=window.innerHeight-rect.bottom;
  const top=below>=Math.min(estimatedHeight,260)||below>=rect.top
    ?Math.min(rect.bottom+6,window.innerHeight-60)
    :Math.max(8,rect.top-Math.min(estimatedHeight,window.innerHeight-16)-6);
  setMenuPosition(old=>old.top===top&&old.left===left&&old.width===width?old:{top,left,width});
},[openMenu]);

useEffect(()=>{
  if(!openMenu)return;
  updateMenuPosition();
  const closeOnOutside=(event:PointerEvent)=>{
    const target=event.target as Node;
    if(menuPopupRef.current?.contains(target))return;
    if((target as Element).closest?.('[data-studio-menu]'))return;
    setOpenMenu(null);
  };
  const closeOnEscape=(event:KeyboardEvent)=>{
    if(event.key==='Escape')setOpenMenu(null);
  };
  document.addEventListener('pointerdown',closeOnOutside);
  document.addEventListener('keydown',closeOnEscape);
  window.addEventListener('resize',updateMenuPosition);
  window.addEventListener('scroll',updateMenuPosition,true);
  return()=>{
    document.removeEventListener('pointerdown',closeOnOutside);
    document.removeEventListener('keydown',closeOnEscape);
    window.removeEventListener('resize',updateMenuPosition);
    window.removeEventListener('scroll',updateMenuPosition,true);
  };
},[openMenu,updateMenuPosition]);

const popup=(id:string,contents:React.ReactNode)=>openMenu===id&&createPortal(
  <div ref={menuPopupRef} role="menu" dir="rtl"
    className="studio-toolbar-floating-menu"
    style={{...menu,position:'fixed',top:menuPosition.top,left:menuPosition.left,
      right:'auto',width:menuPosition.width,maxHeight:`${Math.max(120,window.innerHeight-menuPosition.top-12)}px`,
      zIndex:100000}}>
    {contents}
  </div>,document.body
);
const requestConfirmation=(message:string,action:()=>void)=>setConfirmation({message,action});
const toggle=(id:string)=>setOpenMenu(v=>v===id?null:id);
const run=(action:()=>void)=>()=>{action();setOpenMenu(null);};

const menuItems=(items:MenuItem[])=>
items.map((x,i)=>
<button
key={i}
type="button"
className={'studio-menu-command'+(x.danger?' is-danger':'')}
onClick={run(x.action)}
>
<StudioIcon name={menuIconName(x.label)} size={17}/>
<span>{cleanMenuLabel(x.label)}</span>
</button>
);

const group=(id:string,title:string,items:MenuItem[],background='#102b40')=>
<div
className="edit-studio-menu-group"
style={{position:'relative',flex:'0 0 auto',minWidth:0}}
>
<button
type="button"
aria-expanded={openMenu===id}
data-studio-menu={id}
aria-haspopup="menu"
onClick={()=>toggle(id)}
style={{
...btn,
width:'100%',
background,
display:'flex',
alignItems:'center',
justifyContent:'center',
gap:7
}}
>
<StudioIcon
name={
id==='elements'?'layers':
id==='regions'?'home':
id==='dimensions'?'ruler':
id==='axes'?'grid':
id==='edit'?'wrench':
id==='view'?'eye':'pencil'
}
size={18}
/>
{title}
</button>
{popup(id,menuItems(items))}
</div>;

const numberField=(
label:string,
value:number,
onChange:(n:number)=>void,
min?:number,
max?:number,
integer=false
)=>
<label style={{
display:'flex',
alignItems:'center',
justifyContent:'space-between',
gap:8,
padding:'7px 9px',
fontSize:12,
color:'var(--studio-menu-text,#f0faff)'
}}>
<span>{label}</span>
<input
type="text"
inputMode={integer ? "numeric" : "decimal"}
dir="ltr"
key={`${label}-${value}`}
defaultValue={Number.isFinite(value) ? String(value) : ""}
placeholder={Number.isFinite(value) ? undefined : "أحجام متعددة"}
onFocus={e=>e.target.select()}
onKeyDown={e=>{
if(e.key==='Enter')e.currentTarget.blur();
}}
onBlur={e=>{
if (!e.target.value.trim()) return;
let n=parseNumber(e.target.value,value);
if (!Number.isFinite(n)) return;
if(integer)n=Math.round(n);
if(min!==undefined)n=Math.max(min,n);
if(max!==undefined)n=Math.min(max,n);
onChange(n);
e.target.value=String(n);
}}
style={field}
/>
</label>;

const drawing:MenuItem[]=[
{label:'رسم جدار خارجي',action:()=>p.onStartDrawing('exterior')},
{label:'رسم جدار داخلي',action:()=>p.onStartDrawing('interior')},
{label:'رسم جدار منحني',action:p.onStartCurvedWall},
{label:'رسم حدود الأرض',action:p.onStartDrawingBoundary},
{label:'رسم حدود أرض منحنية',action:()=>p.onStartCurvedLandBoundary?.()},
{label:'رسم خط مساعد',action:p.onStartDrawingHelperLine},
{label:'إنشاء سور على الحدود',action:p.onBuildFenceOnBoundaries},
{label:'رسم البلكونات',action:()=>p.onStartBalconyMode?.()},
{label:'حذف الخطوط المساعدة',action:()=>{
requestConfirmation('هل تريد حذف جميع الخطوط المساعدة؟',p.onDeleteAllHelperLines);
},danger:true}
];

const elements:MenuItem[]=[
{label:'📌 عمود مستطيل',action:()=>p.onSetColumnShape('rect')},
{label:'⚫ عمود دائري',action:()=>p.onSetColumnShape('circle')},
{label:'🪟 نافذة',action:()=>p.onModeChange('window')},
{label:'🕳 فتحة',action:()=>p.onModeChange('opening')},
{label:'🚪 باب عادي',action:()=>p.onSetDoorType('regular')},
{label:'🚪 باب رئيسي',action:()=>p.onSetDoorType('main')},
{label:'🏪 باب محل',action:()=>p.onSetDoorType('shop')},
{label:'🪜 سلم سحبتين',action:()=>p.onModeChange('stair')},
{label:'🪜 سلم متعدد',action:p.onOpenMultiStairDialog}
];

const regions:MenuItem[]=[
{label:'🍳 مطبخ',action:()=>p.onModeChange('kitchen')},
{label:'🛁 حمام',action:()=>p.onModeChange('bathroom')},
{label:'🛏 غرفة',action:()=>p.onModeChange('room')},
{label:'🛋 صالة',action:()=>p.onModeChange('hall')}
];

const dimensions:MenuItem[]=[
{label:'📏 إضافة جميع الأبعاد',action:p.onAddAllDimensions},
{label:'📐 إضافة بعد يدوي',action:()=>p.onModeChange('dimension')},
{label:'↪ أبعاد جدار منحني',action:()=>p.onModeChange('curved-dimension')},
{label:'📝 إضافة نص',action:()=>p.onModeChange('text')},
{label:'🧭 إضافة سهم الشمال',action:p.onAddNorthArrow},
{label:'🗑 حذف جميع الأبعاد',action:()=>{
requestConfirmation('هل تريد حذف جميع الأبعاد؟',p.onDeleteAllDimensions);
},danger:true}
];

const axes:MenuItem[]=[
{label:'📐 إنشاء المحاور يدوياً',action:()=>setShowAxisDialog(true)},
{label:'🔄 إنشاء المحاور تلقائياً',action:p.onAddAxesFromWalls},
{label:'🗑 حذف جميع المحاور',action:()=>{
requestConfirmation('هل تريد حذف جميع المحاور؟',p.onDeleteAllAxes);
},danger:true}
];

return <div
ref={toolbarRef}
className={
  'edit-studio-toolbar' +
  (ribbonEdges.left ? ' has-scroll-left' : '') +
  (ribbonEdges.right ? ' has-scroll-right' : '')
}
dir="rtl"
style={{
width:'100%',
boxSizing:'border-box',
position:'relative',
zIndex:500,
padding:6,
border:'1px solid #dce5ef',
borderRadius:12,
background:'#f8fafc',
boxShadow:'0 2px 10px #00000012'
}}
>

{p.joinWallsMode&&
<div style={{
display:'flex',
alignItems:'center',
gap:6,
flexWrap:'wrap',
marginBottom:6,
padding:7,
border:'1px solid #86c991',
borderRadius:8,
background:'#e8f5e9'
}}>
<strong style={{fontSize:12,color:'#166534'}}>
اختر الجدران ({p.joinWallsCount??0})
</strong>
<div style={{flex:1}}/>
<button
type="button"
disabled={(p.joinWallsCount??0)<2}
onClick={p.onConfirmJoinWalls}
style={{
...btn,
background:'#dcfce7',
opacity:(p.joinWallsCount??0)<2?.5:1
}}
>تم</button>
<button
type="button"
onClick={p.onCancelJoinWalls}
style={{...btn,background:'#fee2e2',color:'#b91c1c'}}
>إلغاء</button>
</div>}

{/* مؤشر الطرف الأيمن */}
<div
  className="studio-ribbon-edge-indicator is-right"
  aria-hidden="true"
>
  <span className="studio-ribbon-edge-chevron">
    ‹
  </span>
</div>

{/* مؤشر الطرف الأيسر */}
<div
  className="studio-ribbon-edge-indicator is-left"
  aria-hidden="true"
>
  <span className="studio-ribbon-edge-chevron">
    ›
  </span>
</div>

{/* الشريط الأفقي الثاني */}
<div
  ref={ribbonRef}
  className="studio-reference-ribbon"
  onScroll={updateRibbonEdges}
  aria-label="تبويبات أدوات الرسم القابلة للتمرير"
  style={{
display:'flex',
alignItems:'stretch',
gap:5,
width:'100%',
minWidth:0,
flexWrap:'nowrap',
overflowX:'auto',
overflowY:'hidden',
touchAction:'pan-x',
WebkitOverflowScrolling:'touch'
}}
>
{group('drawing','رسم',drawing)}
{group('elements','عناصر',elements)}
{group('regions','الغرف والمناطق',regions,'#102b40')}

<div className="edit-studio-menu-group" style={{
position:'relative',
flex:'0 0 auto',
minWidth:0
}}>
<button
type="button"
data-studio-menu="dimensions"
aria-haspopup="menu"
aria-expanded={openMenu==='dimensions'}
onClick={()=>toggle('dimensions')}
style={{...btn,width:'100%'}}
>
<StudioIcon name="ruler" size={18}/>
قياسات وتوضيحات
</button>
{popup('dimensions',<>
{menuItems(dimensions)}
<div style={{
borderTop:'1px solid #e2e8f0',
marginTop:5,
paddingTop:5
}}>
{numberField('حجم الأبعاد',p.dimensionFontSize,p.onDimensionFontSizeChange,1,100,true)}
{numberField('حجم النصوص',p.globalTextSize,p.onGlobalTextSizeChange,1,100,true)}
<label style={{
display:'flex',
flexDirection:'column',
gap:5,
padding:'7px 9px',
fontSize:12,
color:'var(--studio-menu-text,#f0faff)'
}}>
نوع الخط
<input style={{...field,width:'100%'}} placeholder="البحث عن خط" value={fontSearch} onChange={e=>setFontSearch(e.target.value)}/>
<select
value={p.globalFontFamily}
onChange={e=>{const family=e.target.value; void loadDrawingFont(family); p.onGlobalFontFamilyChange(family);}}
style={{...field,width:'100%',textAlign:'right'}}
>
<option value={'"Traditional Arabic", "Noto Naskh Arabic", serif'}>Traditional Arabic</option>
<option value={'"Cairo", sans-serif'}>Cairo</option>
<option value={'"Tajawal", sans-serif'}>Tajawal</option>
<option value={'"Amiri", serif'}>Amiri</option>
<option value={'"Arial", sans-serif'}>Arial</option>
<option value={'"Times New Roman", serif'}>Times New Roman</option>
{drawingFonts.filter(([ar,en])=>`${ar} ${en}`.toLowerCase().includes(fontSearch.toLowerCase())).filter(([,en])=>!['Cairo','Tajawal','Amiri'].includes(en)).map(([ar,en])=><option key={en} value={`"${en}", sans-serif`}>{ar} — {en}</option>)}
</select>
<span style={{fontFamily:p.globalFontFamily,fontSize:18,textAlign:'center'}}>المخطط المعماري</span>
</label>
</div>
</>)}
</div>

<div className="edit-studio-menu-group" style={{
position:'relative',
flex:'0 0 auto',
minWidth:0
}}>
<button
type="button"
data-studio-menu="axes"
aria-haspopup="menu"
aria-expanded={openMenu==='axes'}
onClick={()=>toggle('axes')}
style={{...btn,width:'100%',background:'#f0fff0'}}
>
<StudioIcon name="grid" size={18}/>المحاور
</button>
{popup('axes',<>
{menuItems(axes)}
{numberField('حجم الفقاعات',p.axisBubbleSize,p.onAxisBubbleSizeChange,5,30)}
</>)}
</div>

<div className="edit-studio-menu-group" style={{
position:'relative',
flex:'0 0 auto',
minWidth:0
}}>
<button
type="button"
data-studio-menu="edit"
aria-haspopup="menu"
aria-expanded={openMenu==='edit'}
onClick={()=>toggle('edit')}
style={{...btn,width:'100%',background:'#f1f5f9'}}
>
<StudioIcon name="wrench" size={18}/>تعديل
</button>
{popup('edit',<>
{menuItems([
{label:'🔗 ربط الجدران',action:p.onStartJoinWallsMode},
{label:'🔘 تقويس الأركان',action:p.onStartRoundCornerMode}
])}
</>)}
</div>

<div className="edit-studio-menu-group" style={{
position:'relative',
flex:'0 0 auto',
minWidth:0
}}>
<button
type="button"
data-studio-menu="view"
aria-haspopup="menu"
aria-expanded={openMenu==='view'}
onClick={()=>toggle('view')}
style={{...btn,width:'100%',background:'#f1f5f9'}}
>
<StudioIcon name="eye" size={18}/>العرض
</button>
{popup('view',<>
<button type="button" onClick={run(p.onToggleGrid)} style={item}>
<StudioIcon name="grid" size={17}/>
<span>{p.showGrid?'إخفاء الشبكة':'إظهار الشبكة'}</span>
</button>
</>)}
</div>

<div className="edit-studio-menu-group" style={{
flex:'0 0 auto',
minWidth:0,
position:'relative'
}}>
<LayersPanel
layers={p.layers}
onToggleLayer={p.onToggleLayer}
onToggleAll={p.onToggleAllLayers}
allUnlocked={p.allUnlocked}
/>
</div>
  
<div
  className="edit-studio-menu-group"
  style={{
    flex: '0 0 auto',
    minWidth: 0,
    position: 'relative'
  }}
>
  <ColorPickerMenu
    theme={p.theme}
    onColorChange={p.onColorChange}
    onReset={p.onResetColors}
  />
</div>
  
</div>

{confirmation&&createPortal(
  <div className="studio-toolbar-confirm-backdrop" role="presentation"
    style={{position:'fixed',inset:0,zIndex:100010,background:'rgba(2,12,24,.72)',display:'grid',placeItems:'center',padding:16}}
    onPointerDown={e=>{if(e.target===e.currentTarget)setConfirmation(null);}}>
    <div role="alertdialog" aria-modal="true" aria-labelledby="studio-toolbar-confirm-title"
      style={{width:'min(100%,390px)',padding:20,borderRadius:14,
        background:'var(--studio-menu-bg,#102b40)',color:'var(--studio-menu-text,#f0faff)',
        border:'1px solid var(--studio-menu-border,#315b74)',boxShadow:'0 20px 60px #0009'}}>
      <h3 id="studio-toolbar-confirm-title" style={{margin:'0 0 14px'}}>تأكيد العملية</h3>
      <p style={{lineHeight:1.8}}>{confirmation.message}</p>
      <div style={{display:'flex',gap:10,justifyContent:'flex-end',marginTop:20}}>
        <button type="button" style={btn} onClick={()=>setConfirmation(null)}>إلغاء</button>
        <button type="button" style={{...btn,background:'#b91c1c',color:'#fff'}}
          onClick={()=>{const action=confirmation.action;setConfirmation(null);action();}}>تأكيد الحذف</button>
      </div>
    </div>
  </div>,document.body
)}
{showAxisDialog&&
<AxisDialog
onClose={()=>setShowAxisDialog(false)}
onCreateAxes={p.onAddAxes}
existingAxes={p.axes}
/>}
</div>;
};
