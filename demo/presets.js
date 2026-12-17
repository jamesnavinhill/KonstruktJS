// Short, shareable studio recipes. These are ordinary editable inputs to the
// public builders. No dependent scenery or model files are stored in a preset.
const straight=l=>[{x:-l/2,z:0},{x:l/2,z:0}]
const circle=Array.from({length:65},(_,i)=>{
  const a=i%64*Math.PI/32+.40
  return {x:+(5.2*Math.sin(a)).toFixed(3),z:+(-5.2*Math.cos(a)).toFixed(3)}
})
export const presets={
  shadeSail:[
    ['original','Four masts'],
    ['wall','Wall ledger',{mount:'wall',fabric:'sand',rise:.9,sag:.16},3,straight(4.5)]
  ],
  sandbox:[
    ['original','Sleepers'],
    ['round','Shaded circle',{shape:'round',width:3.2,shade:true,fabric:'sand'},0,straight(3.2)],
    ['boat','Sand boat',{shape:'boat',width:1.75,height:.37},0,straight(3.6)],
    ['sail','Corner masts',{shade:true,shadeHeight:2.4,fabric:'sage'},2]
  ],
  pergola:[
    ['original','Timber bays'],
    ['cloth','Draped canopy',{canopy:'cloth',plinth:'none',trellis:'none',braces:'none',width:3.25,spacing:.72,clothSagM:.25},0,straight(5.2)],
    ['piers','Stone piers',{stonePiers:true,plinth:'none',trellis:'none',braces:'none',width:2.55,spacing:.84},4,straight(7.5)],
    ['garden','Trellis and plinth',{plinth:'both',trellis:'both',trellisHeight:1.15,canopy:'cloth',clothSagM:.16,fabricColor:'ivory',width:3.1},2,straight(5.6)]
  ],
  roseArch:[
    ['original','Iron bow'],
    ['timber','Wooden lattice',{frame:'timber',width:1.75,trellis:'grid',lattice:.22},0,straight(.95)],
    ['alley','Garden walk',{frame:'timber',trellis:'diamond',width:2.1,height:2.8,lattice:.27},4,straight(5.1)]
  ],
  planter:[
    ['original','Painted box'],
    ['diamond','Crested lattice',{finish:'cedar',trellis:'diamond',trellisHeight:1.52,lattice:.17},0,straight(1.38)],
    ['grid','Square trellis',{finish:'cedar',trellis:'grid',trellisHeight:1.35,lattice:.17},0,straight(1.64)]
  ],
  raisedBed:[
    ['original','Raised bed'],
    ['trained','Training screen',{trellis:'grid',trellisHeight:1.45,lattice:.22},3,straight(3.8)]
  ],
  vault:[
    ['original','Barrel passage'],
    ['long','Sandstone tunnel',{width:6.8,stone:'sandstone',rise:1.25},0,straight(4.4)],
    ['sluice','Twin sluice',{mode:'sluice',stone:'brick',width:3.2,wingLength:1.2,gateLift:0,rise:1.05},0,straight(6.4)],
    ['split','Independent gates',{mode:'sluice',stone:'brick',width:3.2,wingLength:1.2,gateLift:.52,splitGates:true,secondLift:.02,rise:1.05},0,straight(6.4)],
    ['lift','Raised shutters',{mode:'sluice',stone:'brick',width:3.2,wingLength:1.2,gateLift:.6,rise:1.05},0,straight(6.4)]
  ],
  labyrinth:[
    ['original','Three circuits'],
    ['reverse','Left entrance',{hand:'left',circuits:4,laneWidth:.62,width:.2,height:.13},3],
    ['long','Seven circuits',{circuits:7,laneWidth:.7,width:.23,blockLength:.46},0]
  ],
  bondedWall:[
    ['original','Stone bed'],
    ['triple','Three planting pockets',{shape:'bed',cells:3,depth:1.28,height:.44,width:.18,courseHeight:.14,blockLength:.46,soil:true},0,straight(4.5)],
    ['corner','Bonded return',{shape:'corner',depth:1.75,height:.75,width:.35,soil:false,coping:false},5],
    ['back','Backed border',{shape:'backed',depth:1.25,width:.23,height:1.52,bedHeight:.26,courseHeight:.14},0,straight(4.3)],
    ['lime','Patched lime',{shape:'run',width:.41,height:1.9,render:.48,courseHeight:.22,blockLength:.49},0,straight(4.9)],
    ['brick','Brick repair',{shape:'backed',finish:'brick',width:.26,courseHeight:.09,blockLength:.28,height:1.8,depth:1.35,bedHeight:.22,render:.36},0,straight(4.7)],
    ['low','Garden brick',{shape:'run',width:.24,height:1.02,finish:'brick',courseHeight:.09,blockLength:.28},0,straight(3.2)]
  ],
  gazebo:[
    ['original','Slate octagon'],
    ['square','Square pavilion',{shape:'square',baseRise:.76,roof:'clay',stairWidth:2,radius:2.55,infill:'baluster',steps:4},0],
    ['kiosk','Hexagonal canopy',{shape:'hexagon',roof:'shingle',infill:'none',stone:'sandstone',radius:2.25,baseRise:.45},3]
  ],
  stonePath:[
    ['original','Broken flags'],
    ['coursed','Split slabs',{profile:'coursed',width:1.2,stoneSize:.58},4],
    ['cobbles','River cobbles',{profile:'cobbles',width:1.35,stoneSize:.27,walls:'left',wallHeight:.42},-6],
    ['lane','Dry stone lane',{profile:'earth',width:1.1,walls:'both',wallHeight:.68,wallWidth:.42},6],
    ['rill','Stone-lined stream',{profile:'rill',width:1.15,stoneSize:.34,walls:'both',waterDepth:.11,wallHeight:.54},-8]
  ],
  plaza:[
    ['original','Diamond court'],
    ['parterre','Radial parterre',{shape:'parterre',width:5.4,sectors:4,pedestal:true,settSize:.12},0,straight(5.4)],
    ['spokes','Six garden paths',{shape:'parterre',width:6.4,sectors:6,pedestal:false,settSize:.22},0,straight(6.4)],
    ['rosette','Tiled rosette',{pattern:'medallion',width:5.2,settSize:.12},0,straight(5.2)],
    ['corner','Corner court',{shape:'corner',pattern:'chevron',width:4.8,settSize:.13},4,straight(7.5)],
    ['bond','Running bond',{pattern:'bond',width:3.4,settSize:.22},6],
    ['grate','Tree grate',{shape:'grate',width:2.6,openingRatio:.5},0,straight(2.6)],
    ['ring','Circular bed',{shape:'island',width:5.6,openingRatio:.54},0],
    ['island','Rounded triangle',{shape:'triangle',width:4.6,openingRatio:.47},0,straight(4.8)]
  ],
  shelter:[
    ['original','Bicycle shelter'],
    ['stop','Waiting shelter',{profile:'stop',sideWalls:true,roof:'timber',racks:false,bay:2.4,width:2.4},0,straight(4.8)],
    ['shed','Timber shed',{profile:'shed',racks:false,sideWalls:true,roof:'clay',width:3.6},4,straight(5.6)],
    ['market','Market hall',{profile:'market',width:5,roof:'clay',roofShape:'hipped',weatherboard:false,racks:false,stoneBases:true,plinthHeight:.4,height:4.35,eaveHeight:2.75,bay:2.8},0,straight(10.5)]
  ],
  playFrame:[
    ['original','Double swing'],
    ['single','Single swing',{seatCount:1,angle:18},0,straight(2.65)],
    ['net','Climbing net',{mode:'net',width:1.55,deckHeight:.75,railHeight:1.8},0,straight(4.9)],
    ['arch','Climbing arch',{mode:'arch',width:.95,rise:1.1},5,straight(3.1)]
  ],
  radialSteps:[
    ['original','Fan steps'],
    ['arena','Amphitheater',{mode:'amphitheater',radius:1.5,openingAngle:120,steps:3,tread:.54,rise:.75,landingDepth:.8},0],
    ['sandstone','Sandstone steps',{openingAngle:85,radius:1.1,tread:.36,rise:1.1,steps:6,stone:'sandstone'},-5]
  ],
  arborGate:[
    ['original','Board gate'],
    ['pair','Double leaves',{gate:'double',style:'picket',gateAngle:45,secondAngle:55,depth:1.1},5,straight(2.4)],
    ['walk','Open pergola',{gate:'none',depth:1.52,spacing:.34},0,straight(1.8)]
  ],
  timberBridge:[
    ['original','Covered arcade'],
    ['truss','Cross-braced span',{style:'truss',roof:false,bay:1.55,deckRise:.98,supportBents:2},0,straight(9.4)],
    ['deck','Open footbridge',{style:'deck',roof:false,railing:'none',deckRise:.46,supportBents:2},3,straight(5.2)],
    ['stairs','Stepped access',{style:'deck',roof:false,stairs:true,deckRise:.72,supportBents:1},0,straight(5.9)]
  ],
  greenhouse:[
    ['original','Gable roof'],
    ['arched','Arched glass',{profile:'arched',width:5.6,height:4.1,bay:1.1,plinthHeight:.36},0,straight(7.7)],
    ['tunnel','Polytunnel',{profile:'tunnel',skin:'film',width:4.4,height:2.7,bay:1.5,plinthHeight:.06},0,straight(8.9)],
    ['airy','Open glasshouse',{profile:'gable',width:3.6,height:3.45,bay:1.4,roofVents:true,ventAngle:32,door:'leaf',doorAngle:74},0,straight(4.2)],
    ['vent','Roof vent',{roofVents:true,door:'leaf',width:3.2,bay:1},0,straight(4.1)]
  ],
  basin:[
    ['original','Garden fountain'],
    ['wall','Wall fountain',{source:'wall',width:1,depth:.39,rimWidth:.14},0,straight(3.55)],
    ['round','Round basin',{shape:'round',source:'none',fill:.5},0,straight(3.25)],
    ['octagon','Octagonal fountain',{shape:'octagon',stone:'slate',depth:.28},0,straight(3.6)],
    ['tap','Drinking trough',{source:'tap',width:.9,rimWidth:.12,stone:'sandstone',fill:.34},0,straight(1.35)],
    ['trough','Stone water trough',{shape:'capsule',source:'tap',tapAt:'start',slotDrain:true,timberCoping:true,depth:.35,width:1.05,rimWidth:.19,courseHeight:.13,fill:0},0,straight(4.2)],
    ['mirror','Reflecting pool',{shape:'apse',source:'none',width:2.1,depth:.19,fill:.8},0,straight(6.7)],
    ['steps','Wading channel',{shape:'capsule',source:'none',entry:true,width:1.35,depth:.37,fill:.56},0,straight(4.65)]
  ],
  roundabout:[
    ['original','Four arms'],
    ['three','Three arms',{arms:3,island:'paved',islandRadius:2.4,markings:'none',width:3},0],
    ['open','Open centre',{island:'open',islandRadius:2.55,shoulderWidth:.6,laneWidth:3},0]
  ],
  driveway:[
    ['original','Garden drive'],
    ['farm','Farm access',{trackSpacing:1.74,trackWidth:.78,slabLength:1.8,jointGap:.022},6,straight(8.2)],
    ['short','Short slabs',{slabLength:.65,trackSpacing:1.38,trackWidth:.5,jointGap:.026},-4]
  ],
  roadJunction:[
    ['original','Gravel path'],
    ['crossroads','Four-way crossing',{arms:4,branchLength:3.5},0,straight(8.4)],
    ['diagonal','Diagonal crossroads',{arms:4,branchAngle:65,grade:.065,branchLength:4.5,branchProfile:'country'},6.5,straight(9.6)],
    ['grade','Six percent grade',{grade:.06,branchAngle:90},6,straight(8)],
    ['skew','Skew farm lane',{grade:.06,branchAngle:65,branchLength:4.5,branchProfile:'country'},6,straight(9)],
    ['downhill','Downhill left turn',{side:'left',grade:-.085,branchAngle:112,branchLength:4.6},-8.5,straight(9.2)],
    ['lane','Country lane',{width:4.2,branchWidth:3.2,branchProfile:'country',cornerRadius:1.1,branchLength:3.8},0,straight(8.6)],
    ['left','Left turn',{side:'left',branchWidth:1.4,cornerRadius:.5,crossfall:.01},0,straight(6.6)]
  ],
  culvert:[
    ['original','Creek crossing'],
    ['skew','Skew crossing',{skew:-24,width:3.2,clearSpan:1.75,clearHeight:1.25,wingLength:1.2},3],
    ['ditch','Field ditch',{width:2.6,clearSpan:.7,clearHeight:.65,wingLength:0,inlet:'right'},-4,straight(3.2)]
  ],
  revetment:[
    ['original','Timber bank'],
    ['quay','Quay wall',{height:1.75,pileShape:'square',bay:1.2,embedDepth:.9},0,straight(7.2)],
    ['creek','Creek edge',{height:.75,bay:.9},-3]
  ],
  drain:[
    ['original','Cast grate'],
    ['gravel','Gravel trench',{cover:'gravel',width:.62,depth:.19,blockLength:.9},-2,straight(3.6)],
    ['open','Open channel',{cover:'open',width:.64,depth:.18,minFall:.025},-6],
    ['slot','Slot drain',{cover:'slot',width:.32,depth:.26,blockLength:.5},2]
  ],
  road:[
    ['original','Kerbed street'],
    ['inlet','Cast street inlet',{streetEdge:'inlet',inletLength:.94,width:1.9,gutterWidth:.34,sidewalk:'right',sidewalkWidth:1,shoulderWidth:.4,blockLength:.46},-2,straight(2.55)],
    ['linear','Long drain grate',{streetEdge:'inlet',inletLength:1.46,width:1.6,gutterWidth:.14,sidewalk:'right',sidewalkWidth:1.2,shoulderWidth:.48,blockLength:.4},2,straight(1.9)],
    ['ramp','Tactile kerb ramp',{streetEdge:'crossing',sidewalk:'right',sidewalkWidth:1.4,width:1.8,blockLength:.5},0,straight(3.6)],
    ['crossing','Dropped kerb & inlet',{streetEdge:'both',width:2.8,gutterWidth:.34,shoulderWidth:.72},3,straight(5.2)],
    ['walk','Paved sidewalk',{streetEdge:'both',sidewalk:'right',sidewalkWidth:1.8,width:3.2,gutterWidth:.32},3,straight(6.4)],
    ['slabs','Slab sidewalks',{streetEdge:'inlet',sidewalk:'both',sidewalkWidth:1.8,sidewalkPattern:'slabs',width:3.6,gutterWidth:.32},-2,straight(6.2)],
    ['country','Country lane',{profile:'country',width:3.1,crossfall:.03,shoulderWidth:.56},5],
    ['path','Gravel path',{profile:'path',width:1.6,crossfall:.015,shoulderWidth:.16},-4]
  ],
  archBridge:[
    ['original','Timber arch'],
    ['canal','Stone canal bridge',{profile:'masonry',width:2,clearSpan:3.6,clearRise:.55,deckRise:.12},0,straight(6)]
  ],
  dryStone:[
    ['original','Upright stones'],
    ['slabs','Flat coping slabs',{coping:'flat',width:.46,height:.66,courseHeight:.24,capThickness:.11,capOverhang:.05},0,straight(5)]
  ],
  courtWall:[
    ['original','Lime render'],
    ['brick','Brick and tile',{field:'brick',capStyle:'tile',coping:true},4]
  ],
  vineyardWall:[
    ['original','Arched niche'],
    ['pickets','Timber pickets',{niches:'none',buttresses:false,finish:'rubble',parapet:'picket',width:.46,height:1.04,railingHeight:.86,railBay:2.55},0,straight(7.5)],
    ['rails','Twin timber rails',{niches:'none',buttresses:false,parapet:'rails',height:1.1,width:.48,railingHeight:.77,railBay:1.95},11,straight(7.8)],
    ['elbe','Riverside rail',{niches:'none',buttresses:false,parapet:'iron',height:2.05,railingHeight:.94,railBay:2.25,courseHeight:.16},8],
    ['vines','Vineyard fence',{niches:'none',buttresses:false,parapet:'lattice',height:1.55,railingHeight:.82,railBay:2.15},6],
    ['embankment','Buttressed bank',{niches:'none',finish:'rubble',bay:2.4,height:3.1},12],
    ['niches','Recessed bays',{niches:'each',finish:'rubble',parapet:'pipe'},0]
  ],
  gardenPortal:[
    ['original','Villa terrace'],
    ['stepped','Stepped side walls',{gate:'single',door:'iron',wingProfile:'stepped',wingDrop:.75,parapet:'none',openingWidth:1.55,openingHeight:2.52},0,straight(6.6)],
    ['side','Side passage',{gate:'none',openingPosition:0,finish:'rubble',parapet:'turned',height:2.6,openingWidth:1.25,openingHeight:2.22},0,straight(8.6)],
    ['clay','Clay tile canopy',{gate:'single',door:'iron',roof:'clay',parapet:'none',finish:'sandstone',height:2.55,openingHeight:2.3,openingWidth:1.4,width:.52},0,straight(5.4)],
    ['loschwitz','Loschwitz lane',{gate:'single',door:'green',openingWidth:1.25,openingHeight:2.38,parapet:'iron',height:2.8,finish:'sandstone'},5],
    ['cellar','Cellar doors',{gate:'double',door:'oak',openingWidth:2.3,openingHeight:2.55,parapet:'none',height:2.9},0],
    ['passage','Open arch',{gate:'none',parapet:'cross',finish:'sandstone',height:2.6,buttresses:true},-4]
  ],
  estateFence:[
    ['original','Villa gates'],
    ['orchard','Orchard wicket',{masonry:'brick',style:'timber',gate:'single',gateWidth:1.2,gateAngle:48,finial:'pyramid',height:1.52},4],
    ['park','Park railings',{masonry:'none',gate:'none',style:'plain',height:1.35},-3],
    ['garden','Garden entrance',{gate:'single',gateWidth:1.15,finial:'flat',gateAngle:35,masonry:'brick'},0,straight(6.6)]
  ],
  yardFence:[
    ['original','Garden fence'],
    ['round-pen','Round pen',{style:'paddock',gate:'single',gateWidth:2.15,gateAngle:0,height:1.38,bay:2.4,rows:3},0,circle],
    ['pasture','Pasture gate',{style:'paddock',gate:'double',gateWidth:3.6,height:1.4,bay:2.55,gateAngle:24,secondAngle:0,rows:4},4,straight(12)]
  ],
  balustrade:[
    ['original','Turned stone'],
    ['parade','Recessed panels',{style:'panel',spheres:false,stone:'sandstone',height:1.2,bay:2.75},0,straight(9)]
  ],
  terraceStairs:[
    ['original','Garden stair'],
    ['twin','Twin flights',{layout:'double',width:1.65,rise:1.92,courtWidth:3.6,wings:0,railing:'iron',stone:'limestone'},0,straight(4.5)],
    ['cut','Retaining wall cut',{railing:'none',wings:3.4,width:1.25,stone:'sandstone',rise:1.85},0,straight(3.9)],
    ['quay','Quayside steps',{stone:'limestone',railing:'pipe',wings:0,rise:1.8},10,straight(4.2)],
    ['formal','Broad landing',{railing:'none',width:3.6,wings:2,rise:1.2},0,straight(3.2)]
  ],
  arcade:[
    ['original','Round arches'],
    ['ruin','Gothic ruin',{shape:'pointed',condition:'ruin',finish:'rubble',height:3.8,seed:14},0,straight(6.1)],
    ['window','Lone window',{shape:'pointed',condition:'ruin',sill:.7,height:3.5,seed:61},4,straight(3.25)],
    ['cloister','Cloister walk',{shape:'pointed',sill:.45,bay:2.1,height:3.3},0]
  ],
  rotunda:[
    ['original','Copper dome'],
    ['lookout','Six columns',{roof:'slate',columns:6,stone:'sandstone',steps:3,radius:1.85},0],
    ['circle','Open circle',{roof:'none',columns:10,steps:1,radius:3.2,height:2.9},0]
  ]
}

export function variant(base,id) {
  if(!id||id==='original')return base
  const preset=presets[base.kind]?.find(row=>row[0]===id)
  if(!preset)throw new RangeError('Unknown studio preset.')
  const [,,options,slope,points]=preset
  Object.assign(base.options,options)
  base.slope=slope
  if(points)base.points=structuredClone(points)
  return base
}
