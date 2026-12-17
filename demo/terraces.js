const range=(key,label,value,min,max,step=.05,unit='m')=>({key,label,value,min,max,step,unit})
const choice=(key,label,value,...values)=>({key,label,value,values})
const options=[range('seed','Seed',17,1,255,1,''),choice('detail','Detail','full','full','low')]

export const parapets=(value='none')=>[
  choice('parapet','Wall top',value,'none','iron','pipe','turned','panel','cross','lattice','rails','picket'),
  range('railingHeight','Rail height',1.0,.68,1.5,.01),
  range('railBay','Rail bay',2.45,1.2,3.8,.05)
]
export const terraces=[
  ['terraceStairs','Terrace stairs','Stonecraft',3.65,[
    choice('layout','Layout','single','single','double'),range('courtWidth','Court width',2.8,1.6,5,.05),
    range('width','Clear width',1.9,.9,4.2),
    range('rise','Rise',1.44,.5,3,.01),
    {...range('wings','Wing walls',1.6,0,4,.05),minimumOn:.35},
    choice('railing','Railing','iron','none','iron','pipe','cross'),
    choice('stone','Stone','sandstone','sandstone','limestone'),
    range('railingHeight','Rail height',.87,.62,1.3,.01),
    range('targetRiser','Target riser',.16,.12,.22,.01),
    ...options
  ]],
  ['gardenPortal','Garden portal','Stonecraft',8.4,[
    choice('gate','Gate','double','none','single','double'),
    choice('door','Door','iron','iron','oak','green'),
    range('openingPosition','Arch position',50,0,100,1,'%'),
    choice('wingProfile','Side walls','level','level','stepped'),range('wingDrop','Wall drop',.65,.2,1.2),
    choice('roof','Roof','none','none','clay'),
    range('gateAngle','First leaf',0,-90,90,5,'°'),
    range('secondAngle','Second leaf',0,-90,90,5,'°'),
    parapets('turned')[0],
    range('openingWidth','Opening width',1.55,.8,2.5,.05),
    range('openingHeight','Arch height',2.52,1.8,3,.01),
    range('height','Wall height',2.95,1.35,4.2),
    range('width','Wall thickness',.58,.4,1.1,.02),
    choice('finish','Masonry','rubble','sandstone','rubble'),
    choice('side','Show face','right','right','left'),
    {key:'buttresses',label:'Buttresses',value:false},
    ...parapets().slice(1),...options
  ]],
  ['terraceRail','Terrace railing','Boundaries',6.8,[
    choice('style','Infill','lattice','iron','pipe','cross','lattice','rails','picket'),
    range('height','Rail height',.94,.55,1.65,.01),
    range('bay','Post spacing',2.25,1.2,3.8,.01),
    range('spacing','Infill pitch',.18,.09,.38,.01),
    ...options
  ],.45]
]
