export type WallMaterialType = 'plain' | 'marble' | 'block' | 'stone' | 'granite' | 'brick' | 'concrete' | 'wood' | 'porcelain' | 'cladding' | 'glass';
export type WindowStyleType = 'rect' | 'arch' | 'triangle' | 'slanted-left' | 'slanted-right';
export type StreetSide = 'north' | 'south' | 'east' | 'west';
export type GroundTileStyle = 'square' | 'running-bond' | 'stone';
export type LightingMode = 'day' | 'morning' | 'noon' | 'afternoon' | 'sunset' | 'night';
export type WallAppearance = Partial<Pick<View3DSettings, "wallColor" | "wallMaterial" | "wallPatternScale" | "wallRoughness" | "wallMetalness" | "wallBumpStrength" | "marbleRelief" | "marbleReliefColor" | "marbleCourse" | "marbleDepth" | "marbleCornerWidth">>;
export type MarbleRelief = 'none' | 'bands' | 'alternating' | 'quoins' | 'pilasters';
export type FacadeBlockKind = 'squares' | 'diamonds' | 'flutes' | 'frame' | 'dentils' | 'crosses' | 'arches' | 'meander' | 'stepped' | 'lattice' | 'pilaster' | 'chevrons';
export interface FacadeBlock { id:string; kind:FacadeBlockKind; x:number; y:number; width:number; height:number; depth:number; color:string; repeatX?:number; repeatY?:number }
export type ArchitecturalColumnProfile = 'round' | 'square' | 'hexagonal' | 'octagonal' | 'half-round' | 'pilaster';
export type ArchitecturalCapital = 'none' | 'doric' | 'ionic' | 'corinthian' | 'modern';
export type ArchitecturalCorniceStyle = 'straight' | 'arched' | 'stepped' | 'ornate';
export type ArchitecturalElementKind = 'column' | 'cornice' | 'belt' | 'balcony-cornice' | 'roof-cornice';
/** Project-saved 3D decoration. Kept separate from structural columns and quantity inputs. */
export interface ArchitecturalElement {
  id: string;
  kind: ArchitecturalElementKind;
  floor: number;
  x: number;
  z: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  rotation: number;
  color: string;
  material: 'marble' | 'stone' | 'plaster' | 'concrete';
  profile?: ArchitecturalColumnProfile;
  mounting?: 'free' | 'wall-mounted';
  fluted?: boolean;
  capital?: ArchitecturalCapital;
  baseSteps?: 1 | 2 | 3;
  spanFloors?: number;
  corniceStyle?: ArchitecturalCorniceStyle;
  wallId?: string;
  along?: number;
  length?: number;
}
export type OutdoorElementKind = 'tree' | 'palm' | 'shrub' | 'flowers' | 'grass' | 'car' | 'fence' | 'gate' | 'pool' | 'fountain' | 'pergola' | 'bench' | 'streetlight' | 'paving';
/** Project-saved site objects; independent from structural takeoffs and floor quantities. */
export interface OutdoorElement {
  id: string;
  kind: OutdoorElementKind;
  x: number;
  z: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  rotation: number;
  color: string;
  secondaryColor?: string;
}
export interface SavedCameraView {
  id: string;
  name: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}
export interface View3DSettings {
  shopCorniceStyle?: 'legacy' | 'straight' | 'stepped' | 'classic' | 'bold' | 'arched' | 'none';
  shopCorniceWidth?: number;
  shopCorniceDepth?: number;
  shopSeparatorHeight?: number;
  shopTransomHeight?: number;
  shopArchHeight?: number;
  shopTransomShape?: 'rect' | 'arch';
  shopTransomVisible?: boolean;
  shopSideCornice?: boolean;
  shopTopCornice?: boolean;
  shopSeparatorCornice?: boolean;
  shopCorniceColor?: string;
  shopTransomColor?: string;
  shopTransomDivisions?: number;
  shopCorniceMaterial?: 'marble' | 'stone' | 'paint';

  marbleRelief?: MarbleRelief;
  /** Color of raised marble details; omitted means use the wall color. */
  marbleReliefColor?: string;
  marbleCourse?: number;
  marbleDepth?: number;
  marbleCornerWidth?: number;
  facadeBlocks?: Record<string, FacadeBlock[]>;
  architecturalElements?: ArchitecturalElement[];
  outdoorElements?: OutdoorElement[];
  /** Project-persisted camera views for architectural presentation. */
  savedCameraViews?: SavedCameraView[];
  cameraFov?: number;
  balconyLightOffset?: number;
  lightingMode?: LightingMode;
  sceneLightStrength?: number;
  sunAzimuth?: number;
  sunElevation?: number;
  lightTemperature?: number;
  windowInteriorColor?: string;
  showWallSconces?: boolean;
  showCorniceLights?: boolean;
  showFacadeSpots?: boolean;
  facadeLightColor?: string;
  facadeLightIntensity?: number;
  gardenLightIntensity?: number;
  showGardenLights?: boolean;
  sceneShadows?: boolean;
  shadowQuality?: 'low' | 'high';
  skyColor?: string;
  facadeCornice?: false | 'simple' | 'stepped';
  facadeBelt?: boolean;
  facadeScreen?: false | 'fins' | 'lattice';
  facadeColor?: string;
  facadeBandHeight?: number;
  facadeDepth?: number;
  showStreetMarkings?: boolean;
  showStreetCurbs?: boolean;
  showStreetTrees?: boolean;
  showStreetLights?: boolean;
  showStreetGreenery?: boolean;
  showSkyClouds?: boolean;
  groundTileStyle?: GroundTileStyle;

  stairColor?: string;
  stairLandingColor?: string;
  stairLandingThickness?: number;
  stairRailing?: 'none' | 'metal' | 'glass';
  stairRailingSide?: 'left' | 'right' | 'both';
  stairRailingHeight?: number;
  stairRailingColor?: string;
  windowFrameWidth?: number;
  windowFrameDepth?: number;
  windowMullionWidth?: number;
  windowGlassReflection?: number;
  windowGlassRoughness?: number;
  windowInteriorGlow?: number;
  windowCorniceWidth?: number;
  windowCorniceDepth?: number;
  windowCorniceLayers?: number;
  windowCorniceOrnament?: boolean;
  windowSillOrnament?: 'none' | 'balusters' | 'lattice' | 'panels';
  mergeAdjacentWindows?: boolean;
  windowMergeGap?: number;
  continuousGlazing?: boolean;
  windowGrille?: "none" | "vertical" | "grid";
  windowGrilleColor?: string;
  windowOverrides?: Record<string, Partial<View3DSettings>>; // ✅ تخصيصات فردية للنوافذ
doorOverrides?: Record<string, Partial<View3DSettings>>;   // ✅ تخصيصات فردية للأبواب
openingOverrides?: Record<string, Partial<View3DSettings>>; // ✅ تخصيصات فردية للفتحات
columnOverrides?: Record<string, Partial<View3DSettings>>;  // ✅ تخصيصات فردية للأعمدة
  wallOverrides?: Record<string, WallAppearance>;
  floorHeight: number;
    sectionHeight: number;
      showGrid: boolean;
        showFloor: boolean;
          wallColor: string;
            wallMaterial: WallMaterialType;
  wallPatternScale?: number;
  wallRoughness?: number | null;
  wallMetalness?: number | null;
  wallBumpStrength?: number;
  renderQuality?: 'fast' | 'balanced' | 'high';
  toneExposure?: number;
  contactShadows?: boolean;
  environmentIntensity?: number;
              doorColor: string;
  doorModel?: 'plain' | 'panel' | 'modern';
  doorHandleColor?: string;
  mainDoorModel?: 'laser' | 'plain' | 'geometric';
  shopDoorModel?: 'slats' | 'solid';
                doorOpenAngle: number;
                  windowFrameColor: string;
                    windowGlassColor: string;
                      windowGlassOpacity: number;
                        windowStyle: WindowStyleType;
                          windowSashCols: number;
                            windowSashRows: number;
                              showCornice: boolean;
                                corniceColor: string;
                                  // ✅ لون مقطع الجدران والأعمدة عند القص
                                    cutSectionColor: string;
                                      // ✅ نطاق العرض: 'all' = كل الأدوار، أو رقم دور محدد
                                        displayFloor: 'all' | number;
                                          // ✅ إعدادات لكل دور (تجاوزات)
                                            floorOverrides: Record<number, Partial<View3DSettings>>;
                                              // ✅ إعدادات الأبواب — باب المحل (شتر)
                                                shopDoorColor: string;
                                                  shopDoorSlatCount: number;
                                                    shopBaseColor: string;
                                                      // ✅ إعدادات الأبواب — الباب الرئيسي (ليزر كت)
                                                        mainDoorFrameColor: string;
                                                          mainDoorSheetColor: string;
                                                            mainDoorPatternColor: string;
                                                              // ✅ إعدادات السقف (المرد)
                                                                showSlab: boolean;
                                                                  slabThickness: number;
                                                                    slabColor: string;
                                                                      slabBorderColor: string;
  slabEdgeStyle?: 'stone' | 'smooth' | 'none';
  balconyRailing?: 'none' | 'metal' | 'glass' | 'solid' | 'marble' | 'mashrabiya' | 'marble-glass';
  balconyRailingHeight?: number;
  balconyRailingColor?: string;
                                                                        slabBorderJointSpacing: number;
                                                                          slabBorderProtrusion: number;
                                                                            // ✅ إعدادات سور محيط الأرض
                                                                              showFence: boolean;
                                                                                fenceHeight: number;
                                                                                  fenceMaterial: WallMaterialType;
                                                                                    fenceColor: string;
                                                                                      // ✅ الأعمدة
                                                                                        columnColor: string;
                                                                                          columnRoughness: number;
                                                                                            columnMetalness: number;
                                                                                              // ✅ الأرضية والشوارع
                                                                                                groundTileColor: string;
                                                                                                  streetColor: string;
                                                                                                    streetSides: StreetSide[];
                                                                                                      sidewalkWidth: number;
                                                                                                        sidewalkRaised: number;
                                                         streetWidth: number;   // ✅ عرض الشارع
                                                                                                          // ✅ ارتفاع الأبواب عن منسوب الشارع
                                                                                                            shopDoorElevation: number;
                                                                                                              mainDoorElevation: number;
                                                                                                              // ✅ إضاءة تحت السقف (لإبراز البلكونات والبروز)
                                                                                                              showBalconyLight: boolean;
                                                                                                              balconyLightColor: string;
                                                                                                              balconyLightIntensity: number;
                                                                                                              }
                                                                                                              export const LEGACY_VIEW3D_SETTINGS: View3DSettings = {
  wallOverrides: {},
                                                                                                                floorHeight: 3,
                                                                                                                  sectionHeight: 0,
                                                                                                                    showGrid: true,
                                                                                                                      showFloor: true,
                                                                                                                        wallColor: '#FFFFFF',
                                                                                                                          wallMaterial: 'plain',
  wallBumpStrength: 0.025,
  renderQuality: 'fast',
  toneExposure: 1,
  contactShadows: true,
  environmentIntensity: 0.35,
  sunElevation: 52,
  lightTemperature: 3200,
  windowInteriorGlow: 0.45,
  showWallSconces: false,
  showCorniceLights: false,
  showFacadeSpots: false,
  facadeLightIntensity: 2,
  gardenLightIntensity: 1.4,
  showGardenLights: true,
                                                                                                                            doorColor: '#8B5A2B',
                                                                                                                              doorOpenAngle: 80,
                                                                                                                                windowFrameColor: '#000000',
                                                                                                                                  windowGlassColor: '#87CEEB',
                                                                                                                                    windowGlassOpacity: 0.90,
                                                                                                                                      windowStyle: 'rect',
                                                                                                                                      windowSillOrnament: 'balusters',
                                                                                                                                      mergeAdjacentWindows: false,
                                                                                                                                      windowMergeGap: 0.18,
                                                                                                                                      continuousGlazing: false,
                                                                                                                                        windowSashCols: 2,
                                                                                                                                          windowSashRows: 2,
                                                                                                                                            showCornice: true,
                                                                                                                                              corniceColor: '#F5F0E8',
                                                                                                                                                cutSectionColor: '#B0B0B0',
                                                                                                                                                  displayFloor: 'all',
                                                                                                                                                    floorOverrides: {},
  outdoorElements: [],
                                                                                                                                                      // ✅ افتراضيات باب المحل (شتر)
                                                                                                                                                        shopDoorColor: '#9a9a9a',
                                                                                                                                                          shopDoorSlatCount: 20,
                                                                                                                                                            shopBaseColor: '#E8E4DC',
                                                                                                                                                              // ✅ افتراضيات الباب الرئيسي (ليزر كت)
                                                                                                                                                                mainDoorFrameColor: '#9a9a9a',
                                                                                                                                                                  mainDoorSheetColor: '#1a1a1a',
                                                                                                                                                                    mainDoorPatternColor: '#e8e8e8',
                                                                                                                                                                      // ✅ افتراضيات السقف (المرد)
                                                                                                                                                                        showSlab: true,
                                                                                                                                                                          slabThickness: 0.30,
                                                                                                                                                                            slabColor: '#d9d4c8',
                                                                                                                                                                              slabBorderColor: '#f5f0e8',
                                                                                                                                                                                slabBorderJointSpacing: 0.20,
                                                                                                                                                                                  slabBorderProtrusion: 0.03,
                                                                                                                                                                                    // ✅ افتراضيات السور
                                                                                                                                                                                      showFence: true,
                                                                                                                                                                                        fenceHeight: 2.5,
                                                                                                                                                                                          fenceMaterial: 'plain',
                                                                                                                                                                                            fenceColor: '#E8E4DC',
                                                                                                                                                                                              // ✅ افتراضيات الأعمدة
                                                                                                                                                                                                columnColor: '#9a9a9a',
                                                                                                                                                                                                  columnRoughness: 0.6,
                                                                                                                                                                                                    columnMetalness: 0.05,
                                                                                                                                                                                                      // ✅ افتراضيات الأرضية والشوارع
                                                                                                                                                                                                        groundTileColor: '#c8c4bc',
  groundTileStyle: 'square',
  showSkyClouds: true,
                                                                                                                                                                                                          streetColor: '#3a3a3a',
                                                                                                                                                                                                            streetSides: [],
                                                                                                                                                                                                              sidewalkWidth: 2.0,
                                                                                                                                                                                                                sidewalkRaised: 0.15,
                                                           streetWidth: 6.0,    
                                                                                                                                                                                                              // ✅ افتراضيات ارتفاع الأبواب
                                                                                                                                                                                                                    shopDoorElevation: 0.15,
                                                                                                                                                                                                                      mainDoorElevation: 0.15,
                                                                                                                                                                                                                      showBalconyLight: true,
                                                                                                                                                                                                                      balconyLightColor: '#FFE6A8',
                                                                                                                                                                                                                      balconyLightIntensity: 2.5,
                                                                                                                                                                                                                      };
                                                                                                                                                                                                                      
export const DEFAULT_VIEW3D_SETTINGS: View3DSettings = {
 ...LEGACY_VIEW3D_SETTINGS,
 renderQuality:'balanced', showGrid:false, showFence:false, showStreetMarkings:false, showStreetCurbs:false, toneExposure:1, environmentIntensity:.45, contactShadows:true, wallColor:'#F2EEE5', wallMaterial:'marble', wallRoughness:.4, wallMetalness:.2, marbleRelief:'none',
 windowFrameColor:'#363B40', windowGlassColor:'#8DB7C5', windowGlassOpacity:.65, windowGlassReflection:.45, windowGlassRoughness:.12,
 windowCorniceWidth:.12, windowCorniceDepth:.05, windowCorniceLayers:1, windowSillOrnament:'none', windowCorniceOrnament:false,
 corniceColor:'#F2EEE5', doorColor:'#D2B48C', mainDoorSheetColor:'#594233',
 shopDoorColor:'#9A9A9A', shopCorniceStyle:'legacy', shopCorniceWidth:.20, shopCorniceDepth:.08, shopCorniceMaterial:'stone', shopSeparatorHeight:.4, shopTransomHeight:.4, shopTransomShape:'rect', shopTransomVisible:true, shopSideCornice:true, shopTopCornice:true, shopSeparatorCornice:true, shopTransomDivisions:4, shopDoorModel:'slats', shopDoorSlatCount:20,
 facadeCornice:'simple', facadeBandHeight:.2, facadeDepth:.1, facadeBelt:false, facadeScreen:false, facadeBlocks:{}, architecturalElements:[],
 balconyRailing:'glass', balconyRailingHeight:1.1, balconyRailingColor:'#363B40', stairColor:'#F2EEE5', stairLandingColor:'#F2EEE5', stairRailing:'metal',
 lightingMode:'day', sceneLightStrength:1, sunElevation:45, sunAzimuth:45, lightTemperature:3000, showBalconyLight:false, balconyLightColor:'#FFD6A0', showGardenLights:false, sceneShadows:true, shadowQuality:'low', cameraFov:40, skyColor:'#B9D9F2', groundTileColor:'#D9D9D9', showStreetTrees:false, showStreetGreenery:false, showStreetLights:false,
};
export function getNewView3DSettings(): View3DSettings {
 try { const raw=localStorage.getItem('view3d-user-defaults'); if(raw) { const saved=JSON.parse(raw); if(saved && typeof saved==='object' && !Array.isArray(saved)) return {...DEFAULT_VIEW3D_SETTINGS,...saved,floorOverrides:{},wallOverrides:{},facadeBlocks:{},architecturalElements:[],outdoorElements:[],savedCameraViews:[]}; } } catch {}
 return {...DEFAULT_VIEW3D_SETTINGS,floorOverrides:{},wallOverrides:{},facadeBlocks:{},architecturalElements:[],outdoorElements:[],savedCameraViews:[]};
}
// ✅ ألوان جاهزة للاختيار السريع
                                                                                                                                                                                                                      export const COLOR_PALETTE = [
                                                                                                                                                                                                                        '#FFFFFF', '#F5F0E8', '#FFF8DC', '#EDE9E0',
                                                                                                                                                                                                                          '#F0F0F0', '#D9D9D9', '#B0B0B0', '#808080',
                                                                                                                                                                                                                            '#4A4A4A', '#1A1A1A', '#000000', '#1A2A4A',
                                                                                                                                                                                                                              '#8B5A2B', '#A0522D', '#D2B48C', '#F5DEB3',
                                                                                                                                                                                                                                '#87CEEB', '#A0C8E0', '#B0D4E8', '#E8F0F5',
                                                                                                                                                                                                                                  '#F5E6D3', '#E8E0D0', '#D4C5B0', '#C4A57B',
                                                                                                                                                                                                                                  ];
                                                                                                                                                                                                                                  // ============================================================
                                                                                                                                                                                                                                  // ✅ دوال مساعدة لإعدادات كل دور (floorOverrides)
                                                                                                                                                                                                                                  // ============================================================
                                                                                                                                                                                                                                  /**
                                                                                                                                                                                                                                   * ✅ حلّ الإعدادات الفعلية لدور محدد:
                                                                                                                                                                                                                                    * يبدأ من الإعدادات العامة (global) ثم يطبّق تجاوزات الدور فوقها.
                                                                                                                                                                                                                                     */
                                                                                                                                                                                                                                     export function resolveSettingsForFloor(
                                                                                                                                                                                                                                       global: View3DSettings,
                                                                                                                                                                                                                                         floor: number,
                                                                                                                                                                                                                                         ): View3DSettings {
                                                                                                                                                                                                                                           const override = global.floorOverrides?.[floor];
                                                                                                                                                                                                                                             if (!override) return global;
                                                                                                                                                                                                                                               return { ...global, ...override, floorOverrides: global.floorOverrides };
                                                                                                                                                                                                                                               }
                                                                                                                                                                                                                                               /**
                                                                                                                                                                                                                                                * ✅ هل هذا الدور له تجاوزات خاصة؟
                                                                                                                                                                                                                                                 */
                                                                                                                                                                                                                                                 export function hasFloorOverride(
                                                                                                                                                                                                                                                   settings: View3DSettings,
                                                                                                                                                                                                                                                     floor: number,
                                                                                                                                                                                                                                                     ): boolean {
                                                                                                                                                                                                                                                       const o = settings.floorOverrides?.[floor];
                                                                                                                                                                                                                                                         return !!o && Object.keys(o).length > 0;
                                                                                                                                                                                                                                                         }
                                                                                                                                                                                                                                                         /**
                                                                                                                                                                                                                                                          * ✅ حذف تجاوزات دور محدد
                                                                                                                                                                                                                                                           */
                                                                                                                                                                                                                                                           export function clearFloorOverride(
                                                                                                                                                                                                                                                             settings: View3DSettings,
                                                                                                                                                                                                                                                               floor: number,
                                                                                                                                                                                                                                                               ): View3DSettings {
                                                                                                                                                                                                                                                                 const next = { ...settings.floorOverrides };
                                                                                                                                                                                                                                                                   delete next[floor];
                                                                                                                                                                                                                                                                     return { ...settings, floorOverrides: next };
                                                                                                                                                                                                                                                                     }
