// Each row is a construction pass. Parts within one pass follow the drawn
// path, a masonry course or the order in which the plan packed the material.
const roof = ['long-header cross-header gable-post', 'knee-brace', 'rafter', 'roof-plane hip-plane',
  'end-fascia eaves-board', 'hip-rib standing-seam', 'ridge-cap']
const rail = ['rail-shoe socket rail-post', 'rail', 'iron-bar lath cross-brace', 'bar-collar ferrule post-cap']
const gate = ['hinge-bracket hinge-pin hinge-head hinge', 'gate-stile door-stile',
  'gate-rail door-rail gate-brace gate-diagonal gate-foot', 'gate-picket gate-stake gate-bar gate-board kick-plate door-board door-bar gate-crown',
  'hinge-barrel hinge-neck hinge-strap strap-bolt door-collar door-ring raised-bead brace-bolt',
  'latch-plate latch-spindle gate-latch keeper-plate gate-keeper keeper handle']
const panels = ['post gate-post', 'rail rope', 'picket board brace', 'picket-tip post-cap', ...gate]
const railing = ['railing:post','railing:rail railing:rope','railing','railing:post-cap']
const lattice = ['post','block','coping crossbeam','beam','brace','panel-frame','lattice','rafter']
const training = ['stone-pad wall-plate pier-plate','post-shoe shoe-bolt wall-bolt pier-anchor','upright bracket-gusset wall-ledger','post-pin lintel wall-knee-brace','carrier post-cap eaves-ledger','knee-brace wall-rafter',
  'stand-off wire-eye washer','training-wire','tension-sleeve']
const bed = ['corner-stile base','plank end-plank','rim rim-end bolt','soil']
const stoneSpan = ['abutment','abutment-stone','arch-voussoir','keystone','spandrel','spandrel-stone','deck-core','paving','cornice','parapet','baluster','coping-cap']
const walls = ['packing wall-stone niche-backing buttress niche-sill jamb impost voussoir spandrel keystone arch-moulding',
  'coping buttress-cap','plinth pier-step pilaster','baluster recessed-panel','handrail pier-cap','lining-bead hinge-lining transom',
  'fan-rim fan-ray fan-arc fan-boss', ...rail]
const stages = {
  boardwalk:['pile','tie brace','bearer','joist','sleeper','board',...railing],
  shoreRamp:['shore-sill pile','support-seat end-seat','stringer','deck-plank','guard-post','lower-rail','baluster','handrail'],
  road:['roadbed','kerb','gutter','carriageway','shoulder'],
  roadJunction:['carriageway','gutter','kerb','shoulder'],
  drain:['channel-bed','channel-wall','grate slot-cover'],
  revetment:['pile','lagging','wale','bolt','cap'],
  culvert:['channel-bed','jamb','headwall','wing-wall','lintel','carriageway','wing-cap coping'],
  stairs:['upright','tie brace','stringer','riser tread board',...railing],
  pergola:lattice, trellis:lattice,
  pavilion:['column','joist','deck-board','column-base','rail tie','saltire',...roof],
  playTower:['tower-post','deck-brace joist rim-joist end-joist','deck-board','safety-rail','guard-slat post-cap',...roof],
  archBridge:['abutment','arch-rib lamination','cross-tie','plank','guard-post post-collar',
    'lower-rail','baluster','handrail bolt','post-cap finial'],
  suspensionBridge:['ground-anchor landing-beam','tower','lintel saddle knee-brace post-collar',
    'backstay anchor-band main-cable','hanger hanger-shoe','deck-rope bearer','plank',
    'guard-rope','guard-binding cable-tie post-cap finial'],
  ropeRail:['post','post-wrap','rail-rope','net-cord edge-cord','net-knot whipping seizing rope-tail'],
  rotunda:['step','deck','column-base','shaft','capital','cornice','soffit','dome','roof-cap'],
  terraceStairs:['cheek wing','riser tread landing','cheek-cap wing-cap',...rail],
  terraceRail:rail,
  balustrade:['plinth pier-step','pilaster','baluster recessed-panel','handrail','pier-cap finial'],
  courtWall:['pier sandstone-plinth','water-table','core mortar brick','plaster tile-bed','coping pier-cap'],
  vineyardWall:walls, gardenPortal:[...walls,...gate],
  estateFence:['plinth-core pier-base pier post','pier-block pier-brick ashlar brick','coping rail',
    'bar board','collar scroll leaf-tip petal','pier-cap ball pyramid',...gate],
  yardFence:['post gate-post','rail kickboard','picket stake board rail-pin','cap-band post-cap',...gate],
  picket:panels, pointed:panels, ranch:panels, rope:panels, privacy:panels, horizontal:panels, cross:panels,
  worm:['footing gate-post','rail return-rail',...gate],
  stake:['footing gate-post','rail return-rail','stake','rider',...gate],
  'post-rail':['post gate-post','rail',...gate],
  skigard:['post gate-post','rail','binding',...gate],
  hybrid:['footing transition-post post gate-post','rail return-rail','binding',...gate],
  chestnut:['post','pale','wire rail rope'], palisade:['foundation','pile'],
  gabion:['frame','wire','rubble'], deadHedge:['stake','branch'], wattle:['post','weaver'],
  hurdle:['post','rail','upright','weaver'], fascine:['pin','bundle-rod','tie knot'],
  livingWillow:['stool','willow side-shoot','shoot','tie','leaves'],
  wireTrellis:training, vineArbor:training, bedEdge:['peg','steel-band','rolled-top'],
  wireRun:['pole mount-plate','saddle riser','bracket crossarm','insulator','wire'],
  pool:['foundation','shell-wall floor-bed','floor lining','riser tread ledge','waterline-band nosing','lining:top',
    'drain light-bezel return-ring','drain-slot lens return-port','coping',
    'cover-foot cover-stand cover-guide guide-pin','cover-axle cover-bearing bearing-cap mount-bolt cover-drum',
    'cover-slat','cover-leader'],
  poolCoping:['liner','pool-surround','coping radius-slab'],
  raisedBed:bed, planter:bed, sandbox:['sleeper return','seat-board cap','sand'],
  rainBarrel:['block runner','bottom','stave drum groove','hoop','downpipe ferrule bibcock stem handle','water'],
  compostBin:['stile divider','back-board lift-out-board','mulch cutting'],
  clothesline:['concrete-shoe','standard','crossarm brace','eye','line'],
  roseArch:['shoe','bow','collar arch-tie','transom diamond'],
  shadeSail:['mast','shackle turnbuckle','tension-membrane','edge-binding'],
  ladder:['stringer socket','rung step','pin handgrip'],
  climbingNet:['side-spar end-spar','tie-down','warp','weft','knot'],
  slide:['slide-leg','chute runner','cheeks rolled-edge'],
  balanceBeam:['saddle','balance-log balance-rail','dowel'],
  bench:['foot leg','seat-bearer back-stile','seat-tie arm-post','seat-slat','backrest arm-rest'],
  table:['splayed-leg','stretcher','apron table-bearer','table-slat'],
  lounge:['leg crosspiece','seat-rail back-stile','seat-slat head-rail','cushion piping'],
  parasol:['stone-base','socket pole','runner','strut rib','gore','scallop binding cap']
}

// Project centres on the authored polyline once, including return bends and
// closed paths. A world-axis sort would reverse half a circular fence.
function stationAt(anchors) {
  let total=0
  const lines=[]
  for(let i=1;i<anchors.length;i++){
    const a=anchors[i-1], b=anchors[i], x=b.x-a.x, z=b.z-a.z
    const length=Math.hypot(x,z)
    if(!length)continue
    lines.push({a,x:x/length,z:z/length,length,at:total})
    total+=length
  }
  return (x,z)=>{
    let best=Infinity, station=0
    for(const s of lines){
      const dx=x-s.a.x, dz=z-s.a.z
      const t=Math.max(0,Math.min(s.length,dx*s.x+dz*s.z))
      const d=(dx-t*s.x)**2+(dz-t*s.z)**2
      if(d<best){best=d;station=s.at+t}
    }
    return station/(total||1)
  }
}

function checked(step) {
  const {start,duration,lift}=step
  if(![start,duration,lift].every(Number.isFinite)||!Number.isFinite(Math.fround(lift))||start<0||start>=1||duration<=0||
    start+duration>1+1e-12||start+duration===start)
    throw new RangeError('Use finite lift and a positive assembly interval inside [0, 1].')
  return Object.freeze({start,duration:Math.min(duration,1-start),lift})
}

export function assemblyOrder({plan,bounds},{lift,timing}) {
  const {kind,parts,anchors}=plan
  const rows=plan.arch ? stoneSpan : kind==='wall' && plan.piers ? ['pier block','coping pier-cap'] : stages[kind]??[]
  const pass=new Map()
  rows.forEach((roles,i)=>{for(const r of roles.split(' '))if(!pass.has(r))pass.set(r,i)})
  const station=stationAt(anchors)
  const groundPath=['paving','stepping','edging','road','roadJunction','drain'].includes(kind)
  const height=Math.max(.001,bounds.max.y-bounds.min.y)
  const base=Math.min(.76,Math.max(.15,height*.25))
  const parents=new Map()
  const schedule=parts.map((p,i)=>{
    const {min,max}=p.bounds
    const along=station((min.x+max.x)/2,(min.z+max.z)/2)
    const up=(min.y-bounds.min.y)/height
    // Fit the band before the tile course above it, so it never sweeps
    // down across an already seated lining on the same vertical face.
    const role=plan.arch&&p.role==='cornice'&&p.corniceKind!=='edge'?'coping-cap':
      p.role==='railing'?'railing:'+p.component:
      p.role==='lining'&&plan.pool&&min.y>plan.pool.waterY?'lining:top':p.role
    const row=pass.get(role)??pass.get(p.role)??rows.length
    const vertical=(p.material==='stone'&&!groundPath)||p.role==='weaver'||p.role==='brick'
    let within=vertical?.91*up+.085*along:.92*along+.07*up
    if((kind==='deadHedge'&&p.role==='branch')||p.role==='cover-slat'||kind==='wireRun')within=i/parts.length
    const order=row+within
    // Lay the curved part of a pool cover directly along its winding path.
    // Dropping those slats vertically would drive their coplanar end caps
    // through earlier turns. The flat run can still descend from above.
    const wound=p.role==='cover-slat'&&p.from.y>plan.cover.tip.y+1e-6
    const offset=wound?0:kind==='hedge'?-height:kind==='deadHedge'||p.role==='weaver'?.16:
      p.material==='stone'?Math.min(.2,base):p.role==='lattice'?.075:p.role==='brace'?-.18:base
    // A cut disc or fork must travel with the timber it belongs to.
    const parent=['cut-end','fork','twig','leaves'].includes(p.role)?parents.get(p.parent):undefined
    const entry=parent??{order,lift:lift??offset,part:p}
    parents.set(p.id,entry)
    return entry
  })
  // Give dense runs more time, retain simultaneous fits and skip any empty
  // passes (e.g. a fence without a gate). Bound pauses between distant bays.
  const sorted=[...new Set(schedule)].sort((a,b)=>a.order-b.order)
  let span=0,longest=0,previous=sorted[0].order
  for(const entry of sorted){
    const gap=Math.sqrt(Math.min(.25,entry.order-previous))
    span+=gap
    longest=Math.max(longest,gap)
    entry.at=span
    previous=entry.order
  }
  // Even a sparse, uneven row of stepping stones should have no dead time.
  const duration=span===0?1:Math.max(.1+.22/Math.sqrt(sorted.length),longest/(span+longest))
  return Object.freeze(schedule.map(entry=>{
    if(entry.step)return entry.step
    const start=entry.at/(span||1)*(1-duration)
    const proposed=checked({start,duration,lift:entry.lift})
    const overrides=timing?.(entry.part,proposed)
    if(overrides!==undefined&&(!overrides||typeof overrides!=='object'||Array.isArray(overrides)))
      throw new TypeError('Expected an assembly timing object.')
    entry.step=overrides===undefined?proposed:checked({...proposed,...overrides})
    return entry.step
  }))
}
