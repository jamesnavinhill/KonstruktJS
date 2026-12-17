// Short, shareable studio recipes. These are ordinary editable inputs to the
// public builders. No dependent scenery or model files are stored in a preset.
const straight=l=>[{x:-l/2,z:0},{x:l/2,z:0}]
const circle=Array.from({length:65},(_,i)=>{
  const a=i%64*Math.PI/32+.40
  return {x:+(5.2*Math.sin(a)).toFixed(3),z:+(-5.2*Math.cos(a)).toFixed(3)}
})
export const presets={
  roadJunction:[
    ['original','Gravel path'],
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
    ['open','Open channel',{cover:'open',width:.64,depth:.18,minFall:.025},-6],
    ['slot','Slot drain',{cover:'slot',width:.32,depth:.26,blockLength:.5},2]
  ],
  road:[
    ['original','Kerbed street'],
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
    ['elbe','Riverside rail',{niches:'none',buttresses:false,parapet:'iron',height:2.05,railingHeight:.94,railBay:2.25,courseHeight:.16},8],
    ['vines','Vineyard fence',{niches:'none',buttresses:false,parapet:'lattice',height:1.55,railingHeight:.82,railBay:2.15},6],
    ['embankment','Buttressed bank',{niches:'none',finish:'rubble',bay:2.4,height:3.1},12],
    ['niches','Recessed bays',{niches:'each',finish:'rubble',parapet:'pipe'},0]
  ],
  gardenPortal:[
    ['original','Villa terrace'],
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
