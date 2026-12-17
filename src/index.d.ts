import type { Box3, BufferGeometry, ColorRepresentation, Group, Material, Matrix4, Object3D, Vector3 } from 'three'

/** Local plan coordinates in metres. Y is elevation. */
export interface Point { x: number; z: number }
export interface Position extends Point { y: number }
export type HeightAt = (x: number, z: number) => number
/** Absolute water elevation in local metres. Return null for dry ground. */
export type WaterAt = number | ((x:number, z:number) => number | null)
export interface CollisionMesh { readonly positions:Float32Array; readonly indices:Uint32Array }
export interface SurfaceHit { y:number; normal:Position; triangle:number; inside:boolean }
export interface Clearance { below?:number; above?:number }
export interface TerrainMesh extends CollisionMesh {
  hitsAt(x:number,z:number):SurfaceHit[]
  heightAt(x:number,z:number,ceiling?:number):number|null
  intersects(points:readonly Position[],options?:Clearance):boolean
  lift(points:readonly Position[],options?:Clearance):number
}
export interface Terrain {
  heightAt:HeightAt
  waterAt?:WaterAt
  meshes?:readonly TerrainMesh[]
  /** Highest rock surface eligible as ground. All layers are still tested for clearance. */
  ceiling?:number
}
/** Optional fixed rigid transform from a Y-up plot in metres into the host scene. */
export interface SurveyFrame { localToWorld?:Matrix4 }
export interface RadialSite extends Terrain {
  localToWorld: Matrix4
  waterAt?: (x:number,z:number)=>number|null
  toWorld(point:Position):Vector3
  toLocal(point:Position):Vector3
}
/** Radial callbacks take a world-space unit direction and return metres above the reference sphere. */
export function createRadialSite(options:{
  radius:number; center?:Position; up:Position; forward:Position
  heightAt:(direction:Position)=>number
  waterAt?:number|((direction:Position)=>number|null)
  waterMask?:(direction:Position)=>boolean
}):RadialSite
export function createTerrainMesh(source:BufferGeometry|Object3D,options?:SurveyFrame):TerrainMesh
export interface FloorSample {
  id:string|null; partId:string|null; role:string; source:'terrain'|'mesh'|'structure'
  floorY:number; groundY:number; waterY:number|null; depth:number; headroom:number
  blocked:boolean; mode:'walk'|'wade'|'swim'
}
export interface WalkSurface {
  add(id:string,plan:Plan|SiteData|{surfaces:readonly Surface[];arch?:StoneArch;culvert?:CulvertProfile}):CollisionMesh
  remove(id:string):boolean
  clear():void
  sample(x:number,z:number,feetY?:number):FloorSample
}
export function createWalkSurface(terrain?:HeightAt|Terrain, options?:{
  stepHeight?:number; bodyHeight?:number; swimDepth?:number
}):WalkSurface
export interface Wetness {
  update(waterAt?:WaterAt):Wetness
  dispose():void
}
export function createWetness(root:Object3D,waterAt:WaterAt,options?:SurveyFrame & {band?:number;strength?:number}):Wetness
export type Side = 'left' | 'right' | 'both' | 'none'
interface Seed { seed?: number }
export type Detail = 'low'|'full'
interface Seeded extends Seed { detail?: Detail }
interface Size extends Seeded { width?: number; height?: number }
interface Rods extends Seeded { diameter?: number; height?: number; spacing?: number }
interface Masonry extends Size { coping?: boolean }
interface Bridge extends Seeded {
  width?: number; startY?: number; endY?: number; deckRise?: number
  freeboard?:number; headroom?:number
  plankWidth?: number; gap?: number; railingHeight?: number; bay?: number
}
interface Access extends Size { endY?: number }
interface Bed extends Size { finish?: 'cedar'|'green'|'charcoal'; soil?: boolean }
interface Wires extends Seeded {
  height?: number; bay?: number; rows?: number; sag?: number; postWidth?: number; wireDiameter?: number
}
type Fabric='sand'|'sage'|'rust'
type Roof='verdigris'|'clay'|'slate'
export type PortName='start'|'end'|'left'|'right'
interface Lattice extends Seed {
  bay?: number; trellisHeight?: number; lattice?: number; plinthHeight?: number
}
interface Railings extends Seed {
  width?: number; bay?: number; railing?: Side; railingHeight?: number
  railStyle?: 'rail' | 'cross' | 'rope' | 'picket' | 'horizontal'; railCount?: number
}
interface SplitRail extends Seed {
  gate?: boolean; gateWidth?: number; height?: number; section?: 'split' | 'round' | 'half' | 'square'
  bay?: number
}
export interface FenceSectionOptions extends Seeded {
  layout?:'bay'|'gate'; posts?:'both'|'start'|'end'|'none'
  height?:number; rows?:2|3|4; section?:SplitRail['section']
}
export interface FenceFitting { id:string; support:string; position:Position; mountPoint:Position }
export interface FenceJoinery {
  layout:'bay'|'gate'; span:number; clearWidth:number; tangent:Position; normal:Position
  bearings:{id:string; end:'start'|'end'; external:boolean; position:Position; width:number; depth:number; bottomY:number; topY:number}[]
  mortises:{member:string;support:string;external:boolean;position:Position;width:number;height:number;depth:number}[]
  contacts:{member:string;support:string;external:boolean;position:Position;gap:number}[]
  hinges:FenceFitting[]; latch?:FenceFitting
  swing?:{hinge:Position;direction:Position;maxAngle:number;span:number;depth:number;strapDepth:number}
  infill?:{from:Position;to:Position;height:number;normal:Position}
  diagnostics:{valid:boolean;contactCount:number;maxGap:number;minimumGroundGapM:number;triangles:number}
}
export function planFenceSection(points:readonly Point[],options?:FenceSectionOptions,terrain?:HeightAt|Terrain):FenceJoinery
interface Panels extends Seed {
  height?: number; bay?: number; rows?: number; postWidth?: number
  picketWidth?: number; gap?: number
  gate?: boolean; gateWidth?: number; gateAngle?: number
  openings?: readonly { atM?: number; widthM?: number; leafMode?: 'open' | 'closed' | 'none'; swingDeg?: number }[]
}
interface Slabs extends Seed { width?: number; rows?: number; slabLength?: number }
export interface PoolOptions extends Seeded {
  width?: number
  floor?: 'flat'|'slope'
  depth?: number
  shallowDepth?: number
  entry?: 'wide'|'ledge'|'corner'|'none'
  finish?: 'mosaic'|'sand'|'basalt'|'terracotta'
  stone?: 'limestone'|'slate'|'sandstone'
  copingWidth?: number
  cover?: 'none'|'slatted'
  /** Fraction closed, from 0 to 1. */
  progress?: number
}
export interface PoolPlan {
  length:number; width:number; rimY:number; waterY:number; copingWidth:number; wallWidth:number
  foundationY:number; entryLength:number; stepCount:number
  floor:'flat'|'slope'; depth:number; shallowDepth:number; slopeStart:number
  entry:NonNullable<PoolOptions['entry']>; finish:NonNullable<PoolOptions['finish']>
  stone:NonNullable<PoolOptions['stone']>; area:number; volume:number
}
export interface PoolCover {
  type:'slatted'; progress:number; radius:number; coreRadius:number; pitch:number; count:number
  width:number; tip:Position; drum:Position; direction:Position
}
export interface EstateFenceOptions extends Seeded {
  style?:'scroll'|'plain'|'timber'
  masonry?:'stone'|'brick'|'none'
  finial?:'flat'|'ball'|'pyramid'
  height?:number; plinth?:number; bay?:number; spacing?:number
  gate?:'none'|'single'|'double'; gateWidth?:number; gateAt?:number; gateAngle?:number; secondAngle?:number
}
export type RailStyle = 'iron' | 'pipe' | 'cross' | 'lattice'
export interface MasonryEnd {
  flushCut?:boolean
  copingInset?:number
  support?:'terminal'|'shared'|'none'
}
interface Jointed extends Size { ends?:{start?:MasonryEnd; end?:MasonryEnd} }
export interface VineyardWallOptions extends Jointed {
  finish?: 'sandstone'|'rubble'; niches?: 'none'|'single'|'each'
  side?: 'left'|'right'; buttresses?:boolean; courseHeight?:number; bay?:number
  passage?:boolean; openingWidth?:number; openingHeight?:number
  parapet?: 'none'|RailStyle|'turned'|'panel'; railingHeight?:number; railBay?:number
}
export interface OptionsByKind {
  roadJunction: Seeded & {width?:number; side?:'left'|'right'; branchProfile?:'path'|'country'
    branchWidth?:number; branchLength?:number; cornerRadius?:number; levelY?:number
    shoulderWidth?:number; gutterWidth?:number; kerbHeight?:number; crossfall?:number
    branchCrossfall?:number; branchShoulderWidth?:number; blockLength?:number; headroom?:number}
  culvert: Seeded & {width?:number; clearSpan?:number; clearHeight?:number
    wingLength?:number; skew?:number; inlet?:'left'|'right'; startY?:number; endY?:number; paving?:boolean}
    & ({inletY:number; outletY:number; fall?:never}|{fall?:number; inletY?:number; outletY?:never}|{fall?:number; inletY?:never; outletY?:number})
  revetment: Seeded & {bay?:number; waterSide?:'left'|'right'; pileShape?:'round'|'square'
    freeboard?:number; embedDepth?:number} & ({height?:number; topY?:never}|{topY:number; height?:never})
  drain: Seeded & {width?:number; depth?:number; blockLength?:number; minFall?:number
    cover?:'grate'|'open'|'slot'; outlet?:'auto'|'start'|'end'
    sections?:readonly {center:Position; across:Position}[]}
  road: Seeded & ({
    profile?:'street'|'country'|'path'; width?:number; startY?:number; endY?:number
    crossfall?:number; maxGrade?:number; shoulderWidth?:number; gutterWidth?:number
    kerbHeight?:number; blockLength?:number; headroom?:number
  } | { profile:'bridge'; width:number; sections:readonly (readonly [Position,Position])[] })
  gardenPortal: Omit<VineyardWallOptions,'passage'> & {
    gate?: 'none'|'single'|'double'; door?: 'iron'|'oak'|'green'; gateAngle?: number; secondAngle?: number
  }
  terraceStairs: Size & { rise?: number; wings?:number; targetRiser?:number; railingHeight?:number; railing?: 'none'|'iron'|'pipe'|'cross'; stone?:'limestone'|'sandstone' }
  rotunda: Seeded & { radius?:number; height?:number; columns?:6|8|10; steps?:1|2|3; stone?:'limestone'|'sandstone'; roof?:'none'|'verdigris'|'slate' }
  arcade: Jointed & { bay?:number; shape?:'round'|'pointed'; condition?:'intact'|'ruin'; finish?:'sandstone'|'rubble'; sill?:number }
  vineyardWall: VineyardWallOptions
  balustrade: Jointed & { style?:'turned'|'panel'; bay?:number; spacing?:number; stone?:'limestone'|'sandstone'|'travertine'; spheres?:boolean }
  terraceRail: Seeded & { style?: RailStyle; bay?: number; height?: number; spacing?: number }
  deadHedge: Size & { style?: 'brush'|'prunings'; stakes?: 'wood'|'metal'; spacing?: number; density?: number }
  wattle: Rods
  hurdle: Omit<Rods,'spacing'> & { bay?: number }
  livingWillow: Rods & { sprouts?: boolean }
  fascine: Omit<Rods,'height'> & { layers?: number }
  dryStone: Size & { blockLength?: number; courseHeight?: number; batter?: number
    coping?: boolean | 'flat'; capThickness?: number; capOverhang?: number
    /** Interior flat coping joints in metres, measured along the path. */
    capStations?: readonly number[]
    /** Target flat slab length in metres, as an alternative to capStations. */
    capLength?: number }
  gabion: Size & { bay?: number; stoneSize?: number; meshSize?: number }
  boulders: Size & { spacing?: number; sizeVariation?: number; geology?: 'granite'|'limestone'|'sandstone' }
  polygonal: Masonry & { stoneSize?: number; gap?: number }
  courtWall: Masonry & { field?: 'plaster'|'brick'; capStyle?: 'stone'|'tile'; bay?: number; plinthHeight?: number; capOverhang?: number }
  archBridge: Bridge & { rise?: number; railing?: Side; profile?:'timber'|'masonry'
    springYStart?:number; springYEnd?:number; paving?:boolean
    clearSpan?:number; clearRise?:number; parapet?:'none'|'stone'|'balusters'; parapetHeight?:number }
  suspensionBridge: Bridge & { sag?: number; towerHeight?: number }
  steppingLogs: Rods & { scatter?: number; sizeVariation?: number; heightVariation?: number }
  ropeRail: Omit<Rods,'spacing'> & { bay?: number; ropeDiameter?: number; sag?: number; rows?: number; infill?: 'net'|'rails' }
  roseArch: Size & { finish?: 'green'|'black'|'ivory' }
  pavilion: Size & { deckRise?: number; freeboard?:number; rise?: number; railing?: Side; roof?: Roof }
  shadeSail: Size & { sag?: number; rise?: number; fabric?: Fabric }
  raisedBed: Bed
  planter: Bed
  pool: PoolOptions
  poolCoping: Size & { depth?: number; radius?: number; slabLength?: number; stone?: 'limestone'|'slate'|'sandstone' }
  bench: Size & { frame?: 'wood'|'iron'; arms?: boolean; back?: boolean }
  table: Size & { frame?: 'wood'|'iron' }
  lounge: Size & { frame?: 'charcoal'|'wood'; back?: boolean; fabric?: Fabric }
  parasol: Seeded & { height?: number; rise?: number; ribs?: number; fabric?: Fabric; stripes?: boolean; valance?: boolean }
  playTower: Access & { roof?: Roof|'none'; headroom?: number; railingHeight?: number; openings?: readonly PortName[] }
  ladder: Access & { spacing?: number; rungs?: 'flat'|'round'; handles?: boolean }
  climbingNet: Access & { spacing?: number; sag?: number }
  slide: Access & { color?: 'rust'|'honey'|'teal' }
  balanceBeam: Size & { section?: 'flat'|'round' }
  sandbox: Size
  rainBarrel: Seeded & { height?: number; fill?: number; pipe?: boolean; style?: 'oak'|'steel' }
  compostBin: Size & { fill?: number; open?: boolean; bays?: number }
  clothesline: Size & { rows?: number; sag?: number }
  bedEdge: Seeded & { height?: number; spacing?: number; finish?: 'corten'|'black'|'zinc' }
  wireTrellis: Wires & { mount?: 'posts'|'wall'; standOff?: number; side?: 'left'|'right'
    rowHeights?:readonly number[]; rowSags?:readonly number[] }
  vineArbor: Wires & { width?: number; sideRows?:number; overhang?:number; supportWidth?:number
    mount?:'posts'|'wall'; projection?:number; mountHeight?:number; bracketStations?:readonly number[]; side?:'left'|'right' }
  estateFence: EstateFenceOptions
  yardFence: Seeded & { style?: 'picket'|'stake'|'board'|'paddock'; rows?: 2|3|4; height?: number; bay?: number; gap?: number; gate?: 'none'|'single'|'double'; gateWidth?: number; gateAt?: number; gateAngle?: number; secondAngle?: number }
  pergola: Lattice & { width?: number; supportWidth?: number; postWidth?:number; height?: number; spacing?: number; trellis?: Side; plinth?: Side; braces?: 'all' | 'alternate' | 'ends' | 'none' }
  trellis: Lattice & { plinth?: 'left' | 'none' }
  boardwalk: Railings & { deckRise?: number; freeboard?: number; maxGrade?: number; headroom?:number; plankWidth?: number; plankGap?: number; pattern?: 'across' | 'along' }
  shoreRamp: Seeded & { width?:number; startY?:number; endY?:number; maxGrade?:number; headroom?:number; railing?:Side; railingHeight?:number }
  stairs: Railings & { rise?: number; targetRiser?: number }
  wall: Masonry & { courseHeight?: number; blockLength?: number; openingWidth?: number
    profile?:'coursed'|'parapet'; bay?:number; pierCapWidth?:number; pierHeight?:number; endPierHeight?:number }
  paving: Slabs & { gap?: number }
  stoneStairs: Seed & { width?: number; steps?: number } & ({rise?:number;endY?:never}|{rise?:never;endY:number})
  platform: Slabs & { height?: number }
  ramp: Slabs & { rise?: number }
  hillside: Slabs & { targetRiser?: number }
  stepping: Seed & { width?: number; spacing?: number; height?: number; scatter?: number; sizeVariation?: number }
  edging: Seed & { width?: number; blockLength?: number; height?: number; gap?: number }
  worm: SplitRail & { layers?: number; spread?: number }
  stake: SplitRail & { layers?: number; spread?: number }
  'post-rail': (SplitRail & { rows?: number; layout?:never; posts?:never }) |
    (FenceSectionOptions & {layout:'bay'|'gate'; gate?:never; gateWidth?:never; bay?:never})
  skigard: SplitRail & { spacing?: number; height?: number; density?: number; direction?: 1 | -1 }
  hybrid: SplitRail & { layers?: number; height?: number; transition?: number }
  picket: Panels
  pointed: Panels
  ranch: Panels
  privacy: Panels
  horizontal: Panels
  cross: Panels
  rope: Panels
  palisade: Seed & { style?: 'border' | 'retaining' | 'pointed' | 'roll' | 'split'; height?: number; diameter?: number; foundation?: boolean }
  chestnut: Seed & { height?: number; bay?: number; rows?: number; gap?: number; binding?: 'rope' | 'wood' | 'wire' }
  hedge: Seed & { species?: 'hornbeam' | 'yew' | 'boxwood' | 'cherry-laurel'; width?: number; height?: number; growth?: number; trim?: number }
}
export type Kind = keyof OptionsByKind
export const kinds: readonly Kind[]
export interface Part {
  id: string
  role: string
  material: string
  bounds: {min: Position; max: Position}
  /** Shared envelope when collision must stay stable across detail levels. */
  colliderBounds?: {min: Position; max: Position}
  triangleStart?: number
  triangleCount?: number
  /** Optional second range in the endgrain batch, in triangles. */
  cutStart?: number
  cutCount?: number
  /** Clear aperture across the flats of an open spout, in metres. */
  boreDiameter?: number
  from?: Position
  to?: Position
  stationStart?: number
  stationEnd?: number
  bottomY?: number
  topY?: number
  jointEnd?: 'start'|'end'
  jointEnds?: ('start'|'end')[]
  terminalSupport?: boolean
  [key: string]: unknown
}
export interface Connector {
  id:string; position:Position; direction:Position; width:number; boreDiameter?:number
  road?:{profile:'street'|'country'|'path'; crossfall:number; shoulderWidth:number; gutterWidth?:number; kerbHeight?:number}
}
export interface Footing { id?:string; position:Position; embed:number; waterY?:number|null }
export interface Surface { id?:string; role:string; points:Position[]; joint?:boolean; below?:number }
export interface Guide { id:string; points:Position[]; radius:number; rowHeight?:number; sag?:number; location?:string; row?:number }
export interface SupportAxis {station:number; left:Position; right:Position}
/** Pole positions are at grade, wall and roof positions on the mount face,
 * socket positions at the existing wire seat. Optional across fixes strand order. */
export type WireAnchor = { id:string; position:Position; across?:Position } & (
  {mount:'pole'; height?:number} |
  {mount:'roof'; normal:Position; height?:number} |
  {mount:'wall'|'socket'; normal:Position}
)
export interface WireOptions {
  up?:Position; detail?:Detail; strands?:number; spacing?:number; wireDiameter?:number
  /** Maximum departure below each straight chord, in metres. */
  sag?:number|readonly number[]
}
export interface WireAttachment {
  id:string; supportId:string; strand:number; position:Position; mountPoint:Position; direction:Position
}
export interface WireGuide extends Guide {
  spanId:string; strand:number; startId:string; endId:string; sag:number; lowest:Position; bounds:Part['bounds']
}
export interface WireSupport {
  id:string; mount:WireAnchor['mount']; position:Position; normal:Position; across:Position
  center:Position; attachments:WireAttachment[]; bounds:Part['bounds']
}
export interface WireSpan {
  id:string; startId:string; endId:string; guides:WireGuide[]; bounds:Part['bounds']; lowest:Position
}
export interface WireSurvey {
  up:Position; supports:WireSupport[]; attachments:WireAttachment[]; spans:WireSpan[]; guides:WireGuide[]
}
export interface WireRun extends Omit<Structure,'plan'> {
  plan:WireSurvey & {kind:'wireRun';closed:false;anchors:Position[];parts:(Part & {instanceIndex?:number})[]}
  /** Translate a mount, keeping its orientation. Returns the changed span IDs. */
  moveAnchor(id:string,position:Position):string[]
}
export function planWireRun(anchors:readonly WireAnchor[],options?:WireOptions):WireSurvey
export function buildWireRun(anchors:readonly WireAnchor[],options?:WireOptions):WireRun
export interface WillowGuide extends Guide {
  origin:[number,number,number]; normal:[number,number,number]; path:[number,number][]; depth:number[]
}
export interface Fastener extends Omit<Connector,'width'> {
  partId:string; guideId:string; sampleIndex:number; mountPoint:Position; hostId:string; stemId:string
}
export interface WallAnchor extends Omit<Connector,'width'> { plate:string; bracket?:number }
export interface VineBracket {
  id:string; station:number; plateId:string; braceId:string; wallLedgerId:string; eavesLedgerId:string; anchorIds:string[]
}
export interface Passage { id:string; station:number; width:number; height:number; points:Position[]; direction:Position }
export interface Hinge extends Omit<Connector,'width'> {
  member:string; support:string; bracket:string; barrel:string; neck:string; strap:string
}
export interface WallFace {
  groundY:number; groundMin:number; groundMax:number; exposedHeight:number
  samples:(Point & {station:number; groundY:number; exposedHeight:number})[]
}
export interface WallSection<F extends WallFace=WallFace & {plinthTopY:number; brickCourses?:number; brickHeight?:number}> {
  index:number; fromStation:number; toStation:number; topY:number; left:F; right:F
}
export interface CrownSpan { from:Position; to:Position; width:number; stationStart?:number; stationEnd?:number }
export interface ParapetPier {
  id:string; end:'start'|'end'|null; station:number; position:Position; width:number; height:number
  capWidth:number; topY:number
}
export interface EndPlane {
  axisPoint:Position; outwardTangent:Position; leftFaceDistance:number; rightFaceDistance:number
  bearingY:number; decorativeOverhang:number; supportOwner:'piece'|'assembly'|'none'
  flushCut:boolean; support:'terminal'|'shared'|'none'; copingInset:number
}
export interface StoneArch {
  profile:'masonry'; clearSpan:number; clearRise:number; paving:boolean; springY:number; crownY:number; springStart:Position; springEnd:Position
  /** Finished road centreline for a host supplying its own paving. */
  deckLine?:Position[]
  /** Finished road sections on an unpaved arch. Only walkable when supplied as surfaces. */
  deckPanels?:(Surface & {a:number;b:number})[]
  clearOutline:Position[]; soffit:Position[][]; keystoneId:string; fitLift:number; clearanceLift:number; deckCrownY:number
  startStation:number;endStation:number;springYStart:number;springYEnd:number;footingStations:{start:number;end:number}
}
export interface RoadProfile {
  profile:'street'|'country'|'path'|'bridge'
  width:number; overallWidth:number; shoulderWidth:number; gutterWidth:number
  kerbHeight:number; kerbWidth:number; crossfall:number; maxGrade:number; blockLength:number; headroom:number
  sections:{station:number; center:Position; across:Position}[]
}
export interface DrainProfile {
  width:number; clearWidth:number; cover:'grate'|'open'|'slot'; depth:number; minFall:number
  bedThickness:number; outlet:'start'|'end'; fall:number
  sections:{station:number; center:Position; across:Position; invert:Position}[]
}
export interface RoadJunction {
  center:Position; branchOrigin:Position; branchCrown:Position; side:'left'|'right'
  branchLength:number; cornerRadius:number; streetWidth:number; branchWidth:number
}
export interface CulvertProfile {
  width:number; clearSpan:number; clearHeight:number; skew:number; wingLength:number
  paving:boolean; deckLine:Position[]; deckPanels:Surface[]; soffit:Position[][]; cover:{points:Position[]}[]
  inlet:'left'|'right'; grade:number; fall:number; bedThickness:number
  sections:{station:number; center:Position; across:Position; invert:Position; width:number}[]
}
export interface RailRun {
  style:RailStyle; height:number; bays:{from:Position;to:Position}[]
  posts:{position:Position;base:number;top:number}[]
}
export interface Balustrade {
  style:'turned'|'panel'; stone:'limestone'|'sandstone'|'travertine'
  height:number; width:number; bay:number; spacing:number; spheres:boolean
  bays:(CrownSpan & {count:number})[]
}
export interface Arch {
  position:Position; direction:Position; width:number; center:number; springY:number; crownY:number
}
export interface Portal extends Arch {
  section:number; from:Position; to:Position; depth:number; sillY:number; radius:number; centerY:number
}
export interface ArcadeOpening extends Portal { shape:'round'|'pointed'; centerOffset:number }
export interface Column { id:string; position:Position; radius:number; height:number }
export interface Rotunda {
  center:Position; entrance:Position; radius:number; deckRadius:number; outerRadius:number
  stepRadii:number[]; height:number; roof:'none'|'verdigris'|'slate'; stone:'limestone'|'sandstone'
}
export interface FencePost extends Point {
  id:string; groundY:number; station:number; topY:number; footY:number; size:number; jamb:boolean
}
export interface FenceBay {
  id:string; from:string; to:string; length:number; slope:number; rails:string[]; members:string[]
  plinthTop?:number; courses?:number
}
export interface Leaf { id:string; partIds:string[]; hinge:Position; angle:number; tip:Position; width:number }
export interface YardGate { id:string; mode:'single'|'double'; position:Position; direction:Position; clearWidth:number; lift:number; width:number; at:number; leaves:Leaf[]; clearance:number; maxAngle?:number }
export interface Plan<K extends Kind = Kind> {
  kind: K
  anchors: Point[]
  closed: boolean
  parts: Part[]
  connectors?: Connector[]
  footings?: Footing[]
  guides?: K extends 'livingWillow' ? WillowGuide[] : Guide[]
  fasteners?: K extends 'yardFence'|'estateFence'|'gardenPortal' ? Hinge[] : Fastener[]
  wallAnchors?: WallAnchor[]
  surfaces?: Surface[]
  clearance?:{lift:number;headroom:number;freeboard:number}
  profile?: K extends 'revetment' ?
    {topMode:'relative'|'absolute';height?:number;topY?:number;bay:number;waterSide:'left'|'right';pileShape:'round'|'square';freeboard:number;embedDepth:number} :
    {startY:number;endY:number;rise?:number;sag?:number;grade?:number;type?:'masonry';clearSpan?:number;clearRise?:number;maxGrade?:number;deckRise?:number;fitLift?:number}
  shoreSill?:string
  startY?:number
  endY?:number
  deckRise?:number
  planting?: Surface
  waterline?: Position[]
  barrel?: RainBarrelPlan
  pool?: PoolPlan
  cover?: PoolCover
  passages?: Passage[]
  gates?: K extends 'yardFence'|'estateFence'|'gardenPortal'|'post-rail' ? YardGate[] : {atM:number; widthM:number; leafMode:string; swingDeg:number; position:Position; direction:Position}[]
  deckY?: number
  rotunda?:Rotunda
  columns?:Column[]
  stepHeights?:number[]
  stair?:{steps:number; riser:number; going:number; landing:number; rise:number; wings:number; run:number}
  crowns?:CrownSpan[]
  endPlanes?:{start:EndPlane|null;end:EndPlane|null}
  arch?:StoneArch
  road?:RoadProfile
  drain?:DrainProfile
  junction?:RoadJunction
  culvert?:CulvertProfile
  supportWidth?:number
  supportAxes?:SupportAxis[]
  clearWidth?:number
  projection?:number
  mountHeight?:number
  bracketStations?:number[]
  brackets?:VineBracket[]
  joinery?:FenceJoinery
  balustrade?:Balustrade
  rail?:RailRun
  rails?:K extends 'terraceStairs' ? (RailRun & {side:1|-1})[] : unknown
  portal?:Portal
  niches?:Portal[]
  arches?:ArcadeOpening[]
  buttresses?:{station:number; width:number; projection:number; baseY:number; topY:number}[]
  posts?:K extends 'yardFence'|'estateFence' ? FencePost[] : unknown
  bays?:K extends 'yardFence'|'estateFence' ? FenceBay[] : unknown
  courseHeight?:number
  copingStyle?:'flat'
  capThickness?:number
  capOverhang?:number
  capStations?:number[]
  capLength?:number
  copingWidth?:number
  field?:'plaster'|'brick'
  capStyle?:'stone'|'tile'
  piers?: K extends 'wall' ? ParapetPier[] : (WallSection<WallFace> & {end:'start'|'end'|null})[]
  sections?: K extends 'courtWall' ? WallSection[] :
    K extends 'vineyardWall'|'gardenPortal'|'arcade' ? (WallSection<WallFace> & {baseY:number; fieldTopY:number})[] :
    K extends 'dryStone'|'polygonal' ?
    {from:number; to:number; low:number; high:number; value:number; topY:number; baseY?:number}[] : { profileId: 'stairs' | 'ramp' | 'platform'; fromStation: number; toStation: number; startY: number; endY: number; steps?: number; riser?: number; going?: number }[]
  opening?: Arch
  [key: string]: unknown
}
export interface Structure<K extends Kind = Kind> {
  group: Group
  plan: Plan<K>
  stats: { triangles: number; vertices: number; batches: number; members: number; pathLength: number }
  bounds: Box3
  dispose(): void
}
export function buildStructure<K extends Kind>(kind: K, points: readonly Point[], options?: OptionsByKind[K], terrain?: HeightAt|Terrain): Structure<K>
export function axisLimits(kind:Kind): [number,number] | undefined
export interface AssemblyStep {
  /** Normalised time. The part is seated at start + duration. */
  readonly start: number
  readonly duration: number
  /** Initial offset along local Y, in metres. */
  readonly lift: number
}
export interface AssemblyOptions {
  progress?: number
  lift?: number
  /** Override selected steps once when the rig is created. */
  timing?: (part: Readonly<Part>, proposed: AssemblyStep) => Partial<AssemblyStep> | void
}
export interface AssemblyRig {
  group: Group
  readonly progress: number
  readonly placed: number
  readonly total: number
  /** One entry per member, in plan.parts order. */
  readonly steps: readonly AssemblyStep[]
  setProgress(progress: number): void
  dispose(): void
}
export function createAssemblyRig(model: Structure|WireRun, options?: AssemblyOptions): AssemblyRig
export interface CoverRig {
  group:Group
  readonly progress:number
  readonly radius:number
  readonly tip:Position
  setProgress(progress:number):void
  dispose():void
}
export function createCoverRig(model:Structure<'pool'>):CoverRig
export interface RainBarrelPlan {
  base:Position; axis:Position; height:number; fill:number; waterCenter:Position|null
  sides:number; innerRadii:number[]
}
export interface RainBarrelRig {
  group:Group
  readonly fill:number
  readonly waterCenter:Position|null
  readonly waterline:readonly Position[]
  setFill(fill:number):void
  dispose():void
}
export function createRainBarrelRig(model:Structure<'rainBarrel'>):RainBarrelRig
export interface GateRig {
  group: Group
  readonly clearWidth: number
  readonly leaves: readonly {
    id:string; group: Group; readonly angle:number; hinge:Position; tip:Position
  }[]
  setAngles(first:number,second?:number):void
  /** Current leaf and collider positions in the supplied survey frame. */
  describe(matrix?:Matrix4,include?:Filter):SiteData
  dispose():void
}
export function createGateRig(model:Structure<'yardFence'|'estateFence'|'gardenPortal'|'post-rail'>):GateRig
export interface Placement { id:string; matrix:Matrix4 }
export interface Collider {
  id:string; role:string; material:string
  /** Maps a centred unit cube to the member's conservative bounds. */
  matrix:Matrix4; center:Position; size:Position
}
export interface SiteData {
  barrel?:RainBarrelPlan & {up:Position}
  matrix:Matrix4; colliders:Collider[]; waterline:Position[]; cover?:PoolCover
  connectors:Connector[]; guides:Guide[]; footings:Footing[]; surfaces:Surface[]
  passages:Passage[]; fasteners:(Fastener|Hinge)[]; wallAnchors:WallAnchor[]
  rotunda?:Rotunda & {up:Position; steps:Position[]}
  columns?:Column[]
  crowns?:CrownSpan[]
  endPlanes?:{start:EndPlane|null;end:EndPlane|null}
  arch?:StoneArch
  road?:RoadProfile
  drain?:DrainProfile & {up:Position}
  junction?:RoadJunction
  culvert?:CulvertProfile & {up:Position}
  piers?:ParapetPier[]
  supportWidth?:number
  clearWidth?:number
  supportAxes?:SupportAxis[]
  joinery?:FenceJoinery & {up:Position}
  openings:(YardGate | ((Arch|Portal|ArcadeOpening) & {spring:Position; crown:Position}) | {atM:number; widthM:number; leafMode:string; swingDeg:number; position:Position; direction:Position})[]
}
type Filter=(part:Part)=>boolean
export function describePlacement(plan:Plan, matrix?:Matrix4, include?:Filter):SiteData
export type SnapHit = { id:string; position:Position; distance:number } & (
  {type:'connector'; connector:Connector} |
  {type:'endpoint'; end:'start'|'end'} |
  {type:'segment'; segment:number; t:number} |
  {type:'crossing'; otherId:string; segment:number; otherSegment:number}
)
export interface SnapIndex {
  add(id:string,source:Plan|SiteData|readonly Position[]):void
  nearest(target:Point & {y?:number}, options?:{
    radius?:number; heightTolerance?:number; exclude?:string; types?:readonly SnapHit['type'][]
  }):SnapHit|null
  remove(id:string):boolean
  clear():void
}
export function createSnapIndex(options?:{crossingTolerance?:number}):SnapIndex
export interface Batch<K extends Kind=Kind> {
  group:Group; plan:Plan<K>; detail:Detail; ids:string[]; bounds:Box3
  stats:{instances:number; batches:number; triangles:number}
  describe(index:number, include?:Filter):SiteData & {id:string}
  dispose():void
}
export interface Prototype<K extends Kind=Kind> {
  plan:Plan<K>; bounds:Box3; stats:Structure<K>['stats']
  instantiate(placements:readonly Placement[], detail?:Detail):Batch<K>
  resources(detail?:Detail):{name:string; geometry:BufferGeometry; material:Material; matrix:Matrix4}[]
  dispose():void
}
export function prepareStructure<K extends Kind>(kind:K, points:readonly Point[], options?:OptionsByKind[K], terrain?:HeightAt|Terrain):Prototype<K>
export interface Recipe<K extends Kind> { kind:K; points:Point[]; options:OptionsByKind[K] }
export function roadOnBridge(plan:Plan<'archBridge'|'culvert'>|SiteData, options?:Seeded):Recipe<'road'>
export function createDrainCut(source:Plan<'drain'|'culvert'>|SiteData, heightAt:HeightAt):HeightAt
export function drainAlongRoad(source:Plan<'road'>|SiteData, side:'left'|'right', options?:Omit<OptionsByKind['drain'],'sections'>):Recipe<'drain'>
export function spanBetween<K extends 'archBridge'|'suspensionBridge'>(kind:K,start:Connector,end:Connector,options?:Omit<OptionsByKind[K],'startY'|'endY'>):Recipe<K>
export function approachTo<K extends 'ladder'|'climbingNet'|'slide'|'shoreRamp'>(kind:K,slot:Connector,run:number,options?:Omit<OptionsByKind[K],'endY'>):Recipe<K>
export function approachTo(kind:'road',slot:Connector,run:number,options?:Omit<Exclude<OptionsByKind['road'],{profile:'bridge'}>,'endY'|'crossfall'>):Recipe<'road'>
export interface Finishes {
  apply(group: Group, options?: {wood?: ColorRepresentation; stone?: ColorRepresentation; relief?: number}): Group
  dispose(): void
}
export function createFinishes(options?: {size?: 128 | 256 | 512 | 1024; seed?: number}): Finishes
