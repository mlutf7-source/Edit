import type { BlockEdit } from './FacadeDrag';
import { Pickable, type PickTarget } from './Pickable';
import { FacadeRelief } from './FacadeRelief';
import { FacadeDecorations, type FacadePath } from './FacadeDecorations';
import { getCurvedWallGeometry } from '../../core/curvedWallGeometry';
import { computeCorner } from '../Canvas/canvasRenderer/computeCorner';
import type { RoundedCorner } from '../../core/types';
import type { WallBox } from '../../core/wallSegments3D';
import React from 'react';
import * as THREE from 'three';
import type {
  Wall,
  Window as WindowType,
  Door,
  Opening,
  Column,
  Stair,
  StairElement,
} from '../../core/types';
import { splitWallByOpenings, SILL_HEIGHT } from '../../core/wallSegments3D';
import { Door3D } from './Door3D';
import { Window3D } from './Window3D';
import { WindowCornice } from './WindowCornice';
import { lightTemperatureToHex } from './lightingUtils';
import { Column3D } from './Column3D';
import { Stair3D, StairElement3D } from './Stair3D';
import { RoundedCornerMesh } from './RoundedCornerMesh';
import { WallMesh } from './WallMesh';
import { CurvedWallMesh } from './CurvedWallMesh';
import { ArchWallFiller } from './ArchWallFiller';
import { MainDoorWallFiller } from './MainDoorWallFiller';
import { MainDoorCornice } from './MainDoorCornice';
import { getWallMaterialProps } from './helpers/wallHelpers';
import { getTextureRepeatScale } from '../../core/wallTextures';
import type { WallMaterialType, View3DSettings } from './view3dTypes';

interface Props {
  floorIndex: number;
  onBlockEdit?:BlockEdit;
  lockDrag?:(v:boolean)=>void;
  selected?: PickTarget | null;
  onPick?: (target: PickTarget) => void;
  roundedCorners?: RoundedCorner[];
  normalWalls: Wall[];
  windows: WindowType[];
  doors: Door[];
  openings: Opening[]; // ✅ جديد
  columns: Column[];
  stairs: Stair[];
  stairElements: StairElement[];
  floorHeight: number;
  viewHeight: number;
  settings: View3DSettings;
  matProps: any;
  texture: THREE.Texture | null;
  repeatScale: number;
  wallTextures?: Partial<Record<WallMaterialType, THREE.Texture | null>>;
  hiddenWindowIds?: Set<string>;
}

export const FloorContent: React.FC<Props> = ({
  floorIndex, selected, onPick, onBlockEdit, lockDrag,
  roundedCorners = [],
  normalWalls,
  windows,
  doors,
  openings = [], // ✅ قيمة افتراضية لمنع انهيار التطبيق إذا لم تُمرر
  columns,
  stairs,
  stairElements,
  floorHeight,
  viewHeight,
  settings,
  matProps,
  texture,
  repeatScale,
  wallTextures,
  hiddenWindowIds,
}) => {
  const isCut = viewHeight < floorHeight - 0.001;

  const fWalls = React.useMemo(() => normalWalls.filter(w => (w.floor ?? 0) === floorIndex), [normalWalls, floorIndex]);
  const fWindows = React.useMemo(() => windows.filter(w => (w.floor ?? 0) === floorIndex), [windows, floorIndex]);
  const windowGroups = React.useMemo(() => {
    if (!settings.mergeAdjacentWindows) return fWindows.map(w => ({ window: w, ids: [w.id] }));
    const gapLimit = Math.max(0, Math.min(0.5, settings.windowMergeGap ?? 0.18));
    const byWall = new Map<string, WindowType[]>();
    for (const w of fWindows.filter(w=>!hiddenWindowIds?.has(w.id))) byWall.set(w.wallId, [...(byWall.get(w.wallId) ?? []), w]);
    const groups: { window: WindowType; ids: string[] }[] = fWindows.filter(w=>hiddenWindowIds?.has(w.id)).map(w=>({window:w,ids:[w.id]}));
    for (const [wallId, items] of byWall) {
      const wall = fWalls.find(w => w.id === wallId);
      if (!wall) { groups.push(...items.map(w => ({ window: w, ids: [w.id] }))); continue; }
      const startOf = (w: WindowType) => {
        if (!w.center) return w.position;
        const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, len = Math.hypot(dx, dy) || 1;
        return (w.center.x - wall.start.x) * dx / len + (w.center.y - wall.start.y) * dy / len - w.width / 2;
      };
      const sorted = [...items].sort((a,b) => startOf(a)-startOf(b));
      let current: WindowType[] = [];
      const flush = () => {
        if (!current.length) return;
        if (current.length === 1) groups.push({ window: current[0], ids: [current[0].id] });
        else {
          const first = current[0], left = Math.min(...current.map(startOf));
          const right = Math.max(...current.map(w => startOf(w) + w.width));
          groups.push({ window: { ...first, center: undefined, position: left, width: right-left }, ids: current.map(w=>w.id) });
        }
        current = [];
      };
      for (const w of sorted) {
        if (!current.length) { current = [w]; continue; }
        const previous = current[current.length-1], gap = startOf(w) - (startOf(previous)+previous.width);
        if (gap <= gapLimit && gap >= -0.01 && Math.abs(w.height-previous.height)<0.01) current.push(w);
        else { flush(); current = [w]; }
      }
      flush();
    }
    return groups;
  }, [fWindows, fWalls, settings.mergeAdjacentWindows, settings.windowMergeGap, hiddenWindowIds]);
  const visibleWindowGroups = windowGroups.filter(g => !g.ids.some(id => hiddenWindowIds?.has(id)));
  const fDoors = React.useMemo(() => doors.filter(d => (d.floor ?? 0) === floorIndex), [doors, floorIndex]);
  const fOpenings = React.useMemo(() => openings.filter(o => (o.floor ?? 0) === floorIndex), [openings, floorIndex]); // ✅ جديد
  const fColumns = columns.filter(c => (c.floor ?? 0) === floorIndex);
  const fStairs = stairs.filter(s => (s.floor ?? 0) === floorIndex);
  const fStairElements = stairElements.filter(el => (el.floor ?? 0) === floorIndex);
  const corners = React.useMemo(() => roundedCorners.flatMap(rc => {
    const a = fWalls.find(w=>w.id===rc.wallAId), b = fWalls.find(w=>w.id===rc.wallBId);
    if (!a || !b || a.curveRadius || b.curveRadius) return [];
    const g = computeCorner(a,b,rc.radius,p=>p,1,1);
    return g ? [{rc,a,b,g}] : [];
  }), [roundedCorners, fWalls]);
  // Trim only the rendered boxes; original wall and opening coordinates stay unchanged.
  const trimBox = (wall:Wall, box:WallBox):WallBox[] => {
    const len=Math.hypot(wall.end.x-wall.start.x,wall.end.y-wall.start.y);
    if(len<1e-8)return [box];
    const ux=(wall.end.x-wall.start.x)/len, uz=(wall.end.y-wall.start.y)/len;
    const along=(p:{x:number;y:number})=>(p.x-wall.start.x)*ux+(p.y-wall.start.y)*uz;
    let lo=0,hi=len, affected=false;
    for(const c of corners){
      const tangent=c.a.id===wall.id?c.g.tangentA:c.b.id===wall.id?c.g.tangentB:null;
      if(!tangent)continue;
      affected=true;
      if(along(tangent)<len/2)lo=Math.max(lo,along(tangent));else hi=Math.min(hi,along(tangent));
    }
    if(!affected)return [box];
    const mid=along({x:box.position[0],y:box.position[2]});
    const l=Math.max(lo,mid-box.size[0]/2),r=Math.min(hi,mid+box.size[0]/2);
    if(r-l<1e-6)return [];
    const shift=(l+r)/2-mid;
    return [{...box,position:[box.position[0]+ux*shift,box.position[1],box.position[2]+uz*shift],size:[r-l,box.size[1],box.size[2]]}];
  };
  const buildingCentroid = React.useMemo(() => {
  if (fWalls.length === 0) return { x: 0, y: 0 };
  let sx = 0, sy = 0, count = 0;
  for (const w of fWalls) {
    sx += w.start.x + w.end.x;
    sy += w.start.y + w.end.y;
    count += 2;
  }
  return { x: sx / count, y: sy / count };
}, [fWalls]);

  const openingDoors = fDoors;
  const doorElevations = React.useMemo(() => Object.fromEntries(fDoors.map(door=>[door.id, (door.doorType ?? 'regular') === 'shop' ? settings.shopDoorElevation ?? 0.15 : (door.doorType ?? 'regular') === 'main' ? settings.mainDoorElevation ?? 0.15 : 0])), [fDoors,settings.shopDoorElevation,settings.mainDoorElevation]);
  const getDoorElevation = (door:Door):number => doorElevations[door.id] ?? 0;

  const appearance = (wall: Wall) => {
    const patch = wall.type === 'exterior' ? settings.wallOverrides?.[wall.id] : undefined;
    if (!patch || !wallTextures) return {matProps, texture, repeatScale};
    const effective = {...settings, ...patch};
    const props = getWallMaterialProps(effective.wallMaterial, effective.wallColor);
    return {matProps:{...props,roughness:effective.wallRoughness==null?props.roughness:Math.max(.05,Math.min(1,effective.wallRoughness)),metalness:effective.wallMetalness==null?props.metalness:Math.max(0,Math.min(1,effective.wallMetalness)),bumpScale:effective.wallBumpStrength??.025}, texture: wallTextures[effective.wallMaterial] ?? null, repeatScale: getTextureRepeatScale() / Math.max(0.5, Math.min(3, effective.wallPatternScale ?? 1))};
  };
  const facadePaths = React.useMemo(() => {
    const paths: FacadePath[] = [];
    const arc = (center:{x:number;y:number}, radius:number, start:number, span:number, clear:boolean, wallId?:string, corner=false) => {
      const count=Math.max(2,Math.ceil(Math.abs(span)*24));
      const normals=Array.from({length:count+1},(_,i)=>({x:Math.cos(start+span*i/count),y:Math.sin(start+span*i/count)}));
      paths.push({points:normals.map(n=>({x:center.x+n.x*radius,y:center.y+n.y*radius})),normals,length:Math.abs(span)*radius,clear,wallId,corner});
    };
    for(const w of fWalls.filter(w=>w.type==='exterior')){
      const clear=![...fWindows,...fDoors,...fOpenings].some(o=>o.wallId===w.id);
      const g=getCurvedWallGeometry(w);
      const dx0=w.end.x-w.start.x,dy0=w.end.y-w.start.y,len0=Math.hypot(dx0,dy0)||1;
      const holes=[...windowGroups.map(g=>g.window).filter(o=>o.wallId===w.id).map(o=>({o,bottom:SILL_HEIGHT})),...openingDoors.filter(o=>o.wallId===w.id).map(o=>({o,bottom:doorElevations[o.id]??0})),...fOpenings.filter(o=>o.wallId===w.id).map(o=>({o,bottom:o.elevation??0}))].map(({o,bottom})=>{
        const mid=o.center?((o.center.x-w.start.x)*dx0+(o.center.y-w.start.y)*dy0)/len0:o.position+o.width/2;
        let center=mid,half=o.width/2+.002;
        if(g){const span=Math.abs(g.arcSpan);center=(span/2+Math.asin(Math.max(-1,Math.min(1,(2*mid/len0-1)*Math.sin(span/2)))))*g.outerRadius;half=half/g.radius*g.outerRadius;}
        return {left:center-half,right:center+half,bottom,top:bottom+o.height};
      });
      if(g){arc(g.center,g.outerRadius,g.startAngle,g.arcSpan,clear,w.id);paths[paths.length-1].holes=holes;continue;}
      const dx=w.end.x-w.start.x,dy=w.end.y-w.start.y,len=Math.hypot(dx,dy);if(len<.01)continue;
      const ux=dx/len,uy=dy/len,normal={x:uy*w.normalSign,y:-ux*w.normalSign};
      let lo=0,hi=len;
      for(const c of corners){const t=c.a.id===w.id?c.g.tangentA:c.b.id===w.id?c.g.tangentB:null;if(!t)continue;const d=(t.x-w.start.x)*ux+(t.y-w.start.y)*uy;if(d<len/2)lo=Math.max(lo,d);else hi=Math.min(hi,d);}
      if(hi<=lo)continue;
      const at=(d:number)=>({x:w.start.x+ux*d,y:w.start.y+uy*d});
      paths.push({points:[at(lo),at(hi)],normals:[normal,normal],length:hi-lo,clear,wallId:w.id,holes:holes.map(h=>({...h,left:h.left-lo,right:h.right-lo}))});
    }
    for(const {g,a,b} of corners){if(a.type!=='exterior'||b.type!=='exterior')continue;const span=Math.atan2(Math.sin(g.endAngle-g.startAngle),Math.cos(g.endAngle-g.startAngle));arc(g.center,g.radius,g.startAngle,span,false,undefined,true);}
    // Shared straight-wall endpoints use a common offset intersection (miter).
    const straight=paths.filter(p=>p.points.length===2 && !p.corner);
    for(let i=0;i<straight.length;i++)for(let j=i+1;j<straight.length;j++){
      const a=straight[i],b=straight[j];
      for(const ai of [0,1])for(const bi of [0,1]){
        if(Math.hypot(a.points[ai].x-b.points[bi].x,a.points[ai].y-b.points[bi].y)>.001)continue;
        const n=a.normals[ai],m=b.normals[bi],den=1+n.x*m.x+n.y*m.y;
        if(den<.25)continue;
        const shared={x:(n.x+m.x)/den,y:(n.y+m.y)/den};
        a.normals[ai]=shared;b.normals[bi]=shared;
      }
    }
    return paths;
  },[fWalls,fWindows,fDoors,fOpenings,corners,doorElevations,windowGroups,openingDoors]);
  return (
    <>
      {/* 1 — الجدران */}
{(() => {
  return fWalls.flatMap((wall) => {
    const hasCustomHeight = (wall.height !== undefined) || ((wall.baseElevation ?? 0) > 0);

    // ✅ جدار مستقيم — مخصص (ارتفاع/منسوب)
    if (hasCustomHeight && !wall.curveRadius) {
      const wallHeight = wall.height ?? floorHeight;
      const wallBase = wall.baseElevation ?? 0;
      if (isCut && wallBase >= viewHeight) return [];
      const visibleBase = wallBase;
      const visibleTop = isCut ? Math.min(wallBase + wallHeight, viewHeight) : wallBase + wallHeight;
      const visibleHeight = visibleTop - visibleBase;
      if (visibleHeight <= 0.001) return [];
      // ✅ استخدام splitWallByOpenings للتموضع الصحيح + ثقوب النوافذ/الأبواب
      const boxes = splitWallByOpenings(
        wall, windowGroups.map(g=>g.window), openingDoors, visibleHeight, visibleHeight,
        doorElevations, fOpenings,
      );
      return boxes.flatMap(box => trimBox(wall, box)).map((box, idx) => {
        const shiftedBox: WallBox = {
          ...box,
          position: [box.position[0], box.position[1] + visibleBase, box.position[2]],
        };
        return (
          <Pickable key={`${wall.id}-custom-${idx}`} target={{kind:'wall',id:wall.id,floor:floorIndex}} selected={selected} onPick={onPick}>
            <WallMesh
              wall={wall}
              box={shiftedBox}
              windowSill={false}
              {...appearance(wall)}
              isCut={false}
            />
          </Pickable>
        );
      });
    }

    // ✅ جدار منحني (مخصص أو عادي)
    if (wall.curveRadius) {
      const wallHeight = wall.height ?? floorHeight;
      const wallBase = wall.baseElevation ?? 0;
      const hasCustom = (wall.height !== undefined) || (wallBase > 0);
      if (hasCustom) {
        if (isCut && wallBase >= viewHeight) return [];
        const visibleBase = wallBase;
        const visibleTop = isCut ? Math.min(wallBase + wallHeight, viewHeight) : wallBase + wallHeight;
        const visibleHeight = visibleTop - visibleBase;
        if (visibleHeight <= 0.001) return [];
        return [(
          <Pickable key={`curved-${wall.id}`} target={{kind:'wall',id:wall.id,floor:floorIndex}} selected={selected} onPick={onPick}>
            <group position={[0, visibleBase, 0]}>
              <CurvedWallMesh
                wall={wall}
                height={visibleHeight}
                {...appearance(wall)}
                isCut={false}
                cutColor={settings.cutSectionColor ?? '#B0B0B0'}
                windows={fWindows}
                openings={fOpenings}
                doors={openingDoors}
                doorElevations={doorElevations}
              />
            </group>
          </Pickable>
        )];
      }
      return [(
        <Pickable key={`curved-${wall.id}`} target={{kind:'wall',id:wall.id,floor:floorIndex}} selected={selected} onPick={onPick}>
          <CurvedWallMesh
            wall={wall}
            height={viewHeight}
            {...appearance(wall)}
            isCut={isCut}
            cutColor={settings.cutSectionColor ?? '#B0B0B0'}
            windows={fWindows}
            openings={fOpenings}
            doors={openingDoors}
            doorElevations={doorElevations}
          />
        </Pickable>
      )];
    }

    // ✅ جدار مستقيم عادي
    const boxes = splitWallByOpenings(
      wall, windowGroups.map(g=>g.window), openingDoors, floorHeight, viewHeight,
      doorElevations, fOpenings,
    );

    return boxes.flatMap(box=>trimBox(wall,box)).map((box, idx) => (
      <Pickable key={`${wall.id}-${idx}`} target={{kind:'wall',id:wall.id,floor:floorIndex}} selected={selected} onPick={onPick}>
        <WallMesh
          wall={wall}
          box={box}
          windowSill={Math.abs(box.position[1]+box.size[1]/2-SILL_HEIGHT)<.0001 && windowGroups.some(({window:o})=>{
            if(o.wallId!==wall.id)return false;
            const dx=wall.end.x-wall.start.x,dy=wall.end.y-wall.start.y,len=Math.hypot(dx,dy)||1;
            const along=(p:{x:number;y:number})=>((p.x-wall.start.x)*dx+(p.y-wall.start.y)*dy)/len;
            const mid=o.center?along(o.center):o.position+o.width/2;
            return Math.abs(along({x:box.position[0],y:box.position[2]})-mid)+box.size[0]/2<=o.width/2+.001;
          })}
          {...appearance(wall)}
          isCut={isCut}
          cutColor={settings.cutSectionColor ?? '#B0B0B0'}
        />
      </Pickable>
    ));
  });
})()}
        
      {corners.map(({rc,g,a,b})=><RoundedCornerMesh key={rc.id} g={g} uvStart={((g.tangentA.x-a.start.x)*(a.end.x-a.start.x)+(g.tangentA.y-a.start.y)*(a.end.y-a.start.y))/(Math.hypot(a.end.x-a.start.x,a.end.y-a.start.y)||1)} uvDirection={((g.tangentA.x-a.start.x)*(a.end.x-a.start.x)+(g.tangentA.y-a.start.y)*(a.end.y-a.start.y))<Math.pow(Math.hypot(a.end.x-a.start.x,a.end.y-a.start.y),2)/2?-1:1} height={viewHeight} exterior={a.type==='exterior'||b.type==='exterior'} {...appearance(a.type==='exterior' ? a : b)} isCut={isCut} cutColor={settings.cutSectionColor ?? '#B0B0B0'}/>)}
      <FacadeRelief paths={facadePaths} settings={settings} height={viewHeight} floor={floorIndex} selected={selected} onPick={onPick} onBlockEdit={onBlockEdit} lockDrag={lockDrag} />
      <FacadeDecorations paths={facadePaths} settings={settings} height={viewHeight} fullHeight={floorHeight}/>
      {/* 2 — حشو القوس للنوافذ */}
{visibleWindowGroups.map(({window:win}) => {
  const wall = fWalls.find((w) => w.id === win.wallId);
  if (!wall) return null;
  
  // ✅ قراءة التخصيصات الفردية للنافذة
  const winSettings = settings.windowOverrides?.[win.id] 
    ? { ...settings, ...settings.windowOverrides[win.id] } 
    : settings;
  if (winSettings.windowStyle !== 'arch') return null;

  return (
          <ArchWallFiller
            key={`arch-filler-${win.id}`}
            wall={wall}
            win={win}
            viewHeight={viewHeight}
            {...appearance(wall)}
            isInterior={wall.type === 'interior'}
          />
        );
      })}

      {/* 3 — الكورنيش للنوافذ */}
{visibleWindowGroups.map(({window:win}) => {
  const wall = fWalls.find((w) => w.id === win.wallId);
  if (!wall) return null;
  
  const winSettings = settings.windowOverrides?.[win.id] 
    ? { ...settings, ...settings.windowOverrides[win.id] } 
    : settings;
  if (!winSettings.showCornice) return null;

  return (
    <WindowCornice
      key={`cornice-${win.id}`}
      wall={wall}
      window={win}
      color={winSettings.corniceColor}
      style={getCurvedWallGeometry(wall) && winSettings.windowStyle !== 'arch' ? 'rect' : winSettings.windowStyle}
      visible={winSettings.showCornice}
      width={winSettings.windowCorniceWidth}
      depth={winSettings.windowCorniceDepth}
      layers={winSettings.windowCorniceLayers}
      ornament={winSettings.windowCorniceOrnament}
      sillOrnament={winSettings.windowSillOrnament}
      buildingCentroid={buildingCentroid}
      roughness={appearance(wall).matProps.roughness}
      metalness={appearance(wall).matProps.metalness}
    />
  );
})}

      {/* 4 — النوافذ */}
{visibleWindowGroups.map(({window:win,ids}) => {
  const wall = fWalls.find((w) => w.id === win.wallId);
  if (!wall) return null;
  
  const winSettings = settings.windowOverrides?.[win.id] 
    ? { ...settings, ...settings.windowOverrides[win.id] } 
    : settings;

  return (
    <Pickable key={win.id} target={{kind:'window',id:ids[0],floor:floorIndex}} selected={selected} onPick={onPick}><Window3D
      wall={wall}
      window={win}
      frameColor={winSettings.windowFrameColor}
      glassColor={winSettings.windowGlassColor}
      glassOpacity={winSettings.windowGlassOpacity}
      glassReflection={winSettings.windowGlassReflection}
      glassRoughness={winSettings.windowGlassRoughness}
      frameDepth={winSettings.windowFrameDepth}
      mullionWidth={winSettings.windowMullionWidth}
      interiorGlow={winSettings.lightingMode === "night" ? winSettings.windowInteriorGlow ?? 0.45 : 0}
      interiorLightColor={winSettings.windowInteriorColor ?? lightTemperatureToHex(winSettings.lightTemperature ?? 3200)}
      style={winSettings.windowStyle}
      sashCols={winSettings.windowSashCols}
      sashRows={winSettings.windowSashRows}
      frameWidth={winSettings.windowFrameWidth}
      grille={winSettings.windowGrille}
      grilleColor={winSettings.windowGrilleColor}
      windowBackgroundColor={winSettings.wallOverrides?.[wall.id]?.wallColor ?? winSettings.wallColor}
    /></Pickable>
  );
})}

      {/* 5 — الأبواب */}
{fDoors.map((door) => {
  const wall = fWalls.find((w) => w.id === door.wallId);
  if (!wall) return null;
  
  const doorSettings = settings.doorOverrides?.[door.id] 
    ? { ...settings, ...settings.doorOverrides[door.id] } 
    : settings;

  return (
    <Pickable key={door.id} target={{kind:'door',id:door.id,floor:floorIndex}} selected={selected} onPick={onPick}><Door3D
      wall={wall}
      door={door}
      color={doorSettings.doorColor}
      doorModel={doorSettings.doorModel}
      doorHandleColor={doorSettings.doorHandleColor}
      mainDoorModel={doorSettings.mainDoorModel}
      shopDoorModel={doorSettings.shopDoorModel}
      openAngleDeg={doorSettings.doorOpenAngle}
      mainDoorFrameColor={doorSettings.mainDoorFrameColor}
      mainDoorSheetColor={doorSettings.mainDoorSheetColor}
      mainDoorPatternColor={doorSettings.mainDoorPatternColor}
      shopDoorColor={doorSettings.shopDoorColor}
      shopDoorSlatCount={doorSettings.shopDoorSlatCount}
      shopBaseColor={doorSettings.shopBaseColor}
      shopSettings={doorSettings} // ✅ نمرر الإعدادات المخصصة للمحل
      windowFrameColor={doorSettings.windowFrameColor}
      windowGlassColor={doorSettings.windowGlassColor}
      windowGlassOpacity={doorSettings.windowGlassOpacity}
      elevation={getDoorElevation(door)}
    /></Pickable>
  );
})}

      {/* 5b — حشو الجدار حول الأبواب الرئيسية */}
      {fDoors
        .filter(d => (d.doorType ?? 'regular') === 'main')
        .map((door) => {
          const wall = fWalls.find((w) => w.id === door.wallId);
          if (!wall) return null;
          return (
            <MainDoorWallFiller
              key={`main-filler-${door.id}`}
              wall={wall}
              door={door}
              {...appearance(wall)}
              isInterior={wall.type === 'interior'}
              elevation={getDoorElevation(door)}
            />
          );
        })}

      {/* 5c — كورنيش الباب الرئيسي فقط */}
      {settings.showCornice && fDoors
        .filter(d => (d.doorType ?? 'regular') === 'main')
        .map((door) => {
          const wall = fWalls.find((w) => w.id === door.wallId);
          if (!wall) return null;
          return (
            <MainDoorCornice
              key={`main-cornice-${door.id}`}
              wall={wall}
              door={door}
              color={settings.corniceColor}
              visible={settings.showCornice}
              elevation={getDoorElevation(door)}
            />
          );
        })}

      {/* 6 — الأعمدة */}
{fColumns.map((col) => {
  const colSettings = settings.columnOverrides?.[col.id] 
    ? { ...settings, ...settings.columnOverrides[col.id] } 
    : settings;
    
  return (
    <Column3D
      key={col.id}
      column={col}
      height={viewHeight}
      bodyColor={colSettings.wallColor}
      cutColor={colSettings.cutSectionColor ?? '#B0B0B0'}
      isCut={isCut}
    />
  );
})}

      {/* 7 — السلالم القديمة */}
      {fStairs.map((s) => (
        <Stair3D key={s.id} stair={s} floorHeight={floorHeight} settings={settings} />
      ))}

      {/* 8 — عناصر السلم المتعدد */}
      {fStairElements.map((el) => (
        <StairElement3D key={el.id} element={el} settings={settings} />
      ))}
    </>
  );
};
