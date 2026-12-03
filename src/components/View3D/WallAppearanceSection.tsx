import React from 'react';
import type { Wall } from '../../core/types';
import { resolveSettingsForFloor, type View3DSettings, type WallAppearance, type FacadeBlock, type FacadeBlockKind } from './view3dTypes';
import { WallsSection } from './View3DSettingsSections';

export function WallAppearanceSection({walls, settings, onChange, floor}: {walls: Wall[]; settings: View3DSettings; onChange: (s: View3DSettings)=>void; floor: 'global' | number}) {
  const [id,setId] = React.useState('');
  const eligible = walls.filter(w=>w.type==='exterior' && (!w.kind || w.kind==='wall') && (floor==='global' || (w.floor??0)===floor));
  const wall = eligible.find(w=>w.id===id);
  const overrides = settings.wallOverrides ?? {};
  const update = (patch: Partial<View3DSettings>) => {
    if(!wall) return;
    const next: WallAppearance = {...overrides[wall.id]};
    if(patch.wallColor !== undefined) next.wallColor=patch.wallColor;
    if(patch.wallMaterial !== undefined) next.wallMaterial=patch.wallMaterial;
    if(patch.wallPatternScale !== undefined) next.wallPatternScale=patch.wallPatternScale;
    if(patch.wallRoughness !== undefined) next.wallRoughness=patch.wallRoughness;
    if(patch.marbleRelief !== undefined) next.marbleRelief=patch.marbleRelief;
    if(patch.marbleReliefColor !== undefined) next.marbleReliefColor=patch.marbleReliefColor;
    if(patch.marbleCourse !== undefined) next.marbleCourse=patch.marbleCourse;
    if(patch.marbleDepth !== undefined) next.marbleDepth=patch.marbleDepth;
    if(patch.marbleCornerWidth !== undefined) next.marbleCornerWidth=patch.marbleCornerWidth;
    onChange({...settings,wallOverrides:{...overrides,[wall.id]:next}});
  };
  const reset=()=>{if(!wall)return; const next={...overrides}; delete next[wall.id]; onChange({...settings,wallOverrides:next});};
  const field:React.CSSProperties={width:'100%',background:'#102338',color:'#e7f4fb',border:'1px solid #31566c',borderRadius:8,padding:8,boxSizing:'border-box'};
  const blocks=wall?settings.facadeBlocks?.[wall.id]??[]:[];
  const saveBlocks=(items:FacadeBlock[])=>{if(wall)onChange({...settings,facadeBlocks:{...settings.facadeBlocks,[wall.id]:items}});};
  const kinds: {value:FacadeBlockKind;label:string}[]=[{value:'squares',label:'مربعات بارزة'},{value:'diamonds',label:'معينات'},{value:'flutes',label:'شرائح رأسية'},{value:'frame',label:'إطار'},{value:'dentils',label:'أسنان زخرفية'},{value:'crosses',label:'زخرفة متقاطعة'},{value:'arches',label:'أقواس زخرفية'},{value:'meander',label:'زخرفة متعرجة'},{value:'stepped',label:'أحزمة متدرجة'},{value:'lattice',label:'شبكة معينات'},{value:'pilaster',label:'عمود جداري'},{value:'chevrons',label:'زخرفة متشابكة'}];
  return <details style={{...field,margin:'6px 0'}}><summary style={{cursor:'pointer',color:'#8ee8f5'}}>تخصيص جدار خارجي</summary>
    <label style={{display:'block',margin:'8px 0'}}>اختر الجدار</label>
    <select aria-label="اختر الجدار الخارجي" style={field} value={wall?.id??''} onChange={e=>setId(e.target.value)}>
      <option value="">اختر من الجدران ({eligible.length})</option>
      {eligible.map((w,i)=><option key={w.id} value={w.id}>{`دور ${w.floor??0} — جدار ${i+1} — (${w.start.x.toFixed(2)}, ${w.start.y.toFixed(2)}) ← (${w.end.x.toFixed(2)}, ${w.end.y.toFixed(2)})${overrides[w.id]?' • مخصص':''}`}</option>)}
    </select>
    {wall && <><p style={{fontSize:12}}>تطبق الخصائص على الوجه الخارجي فقط. لا تتغير أبعاد الجدار.</p><WallsSection settings={{...resolveSettingsForFloor(settings,wall.floor??0),...overrides[wall.id]}} update={update}/><button type="button" style={field} onClick={reset}>إلغاء تخصيص الجدار والعودة لإعدادات الدور</button></>}
    {wall && <div dir="rtl"><h4>بلوكات الواجهة</h4><p style={{fontSize:12}}>الموقع بالمتر من بداية الجزء الظاهر للجدار ومن أرضية الدور. تُقص الزخارف عند حدود الفتحات.</p>
    {blocks.map(b=><div key={b.id} style={{...field,marginBottom:8}}>
      <select style={field} value={b.kind} onChange={e=>saveBlocks(blocks.map(a=>a.id===b.id?{...a,kind:e.target.value as FacadeBlockKind}:a))}>{kinds.map(k=><option key={k.value} value={k.value}>{k.label}</option>)}</select>
      {(['x','y','width','height','depth'] as const).map((k,i)=><label key={k} style={{display:'block',marginTop:5}}>{['الموقع الأفقي','الارتفاع عن الأرض','الطول','العرض الرأسي','البروز'][i]} (م)<input style={field} type="number" min={i<2?0:.01} max={k==='depth'?.3:100} step="0.01" value={b[k]} onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))saveBlocks(blocks.map(a=>a.id===b.id?{...a,[k]:Math.max(i<2?0:.01,Math.min(k==='depth'?.3:100,n))}:a));}}/></label>)}
      {(['repeatX','repeatY'] as const).map((k,i)=><label key={k} style={{display:'block'}}>{i===0?'التكرار الأفقي':'التكرار الرأسي'}<input style={field} type="number" min={1} max={24} placeholder="تلقائي" value={b[k]??''} onChange={e=>{const n=e.target.valueAsNumber;saveBlocks(blocks.map(a=>a.id===b.id?{...a,[k]:Number.isFinite(n)?Math.max(1,Math.min(24,Math.round(n))):undefined}:a));}}/></label>)}
      <button type="button" style={field} onClick={()=>saveBlocks([...blocks,{...b,id:crypto.randomUUID(),x:b.x+b.width+.05}])}>نسخ البلوك</button>
      <label>اللون <input type="color" value={b.color} onChange={e=>saveBlocks(blocks.map(a=>a.id===b.id?{...a,color:e.target.value}:a))}/></label>
      <button type="button" style={field} onClick={()=>saveBlocks(blocks.filter(a=>a.id!==b.id))}>حذف البلوك</button>
    </div>)}
    <button type="button" style={field} onClick={()=>saveBlocks([...blocks,{id:crypto.randomUUID(),kind:'squares',x:0,y:1,width:1,height:.5,depth:.04,color:'#eee8dc'}])}>+ إضافة بلوك</button></div>}
  </details>;
}
