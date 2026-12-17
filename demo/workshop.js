const range=(key,label,value,min,max,step=.05,unit='m')=>({key,label,value,min,max,step,unit})
const choice=(key,label,value,...values)=>({key,label,value,values})
const toggle=(key,label,value=true)=>({key,label,value})
const width=(v,min,max)=>range('width','Width',v,min,max,.01)
const height=(v,min,max)=>range('height','Height',v,min,max,.01)
const load=(v,max)=>range('fill','Fill level',v,0,max,.01,'')
const roof=(v,...more)=>choice('roof','Roof',v,'clay','verdigris','slate',...more)
const cloth=v=>choice('fabric','Fabric',v,'rust','sand','sage')
const frame=v=>choice('frame','Frame',v,'iron','wood')
const spacing=range('spacing','Spacing',.24,.15,.36,.01)
const back=[choice('trellis','Trellis','none','none','grid','diamond'),range('trellisHeight','Trellis height',1.32,.45,2.8,.01),range('lattice','Lath spacing',.19,.1,.45,.01)]
const planters=[choice('finish','Boards','cedar','cedar','charcoal','green'),toggle('soil','Fill with soil')]
const level=height(1.35,.45,2.8)
const decoration=choice('detail','Detail','full','full','low')

export const workshop=[
 ['roseArch','Rose arch','Garden',1.45,[width(1.6,.8,4),height(2.55,1.9,4),choice('frame','Frame','metal','metal','timber'),choice('trellis','Trellis','grid','none','grid','diamond'),range('tieSpacing','Tie spacing',.34,.2,.65,.01),range('lattice','Lath spacing',.19,.1,.45,.01),choice('finish','Metalwork','green','green','ivory','black'),decoration]],
 ['pavilion','Pavilion','Garden',4.6,[width(3.4,1.6,7),height(2.35,1.95,3.8),roof('verdigris'),range('rise','Roof rise',1,.45,2),range('deckRise','Deck lift',.28,.21,1.5,.01),choice('railing','Railings','both','both','left','right','none'),decoration]],
 ['shadeSail','Shade sail','Garden',5.2,[choice('mount','Supports','masts','masts','wall'),width(3.7,1.5,9),height(2.4,1.9,4),cloth('rust'),range('rise','Twist',.85,.1,2.1),range('sag','Sag',.23,0,.7,.01),decoration]],
 ['raisedBed','Raised bed','Garden',3.3,[width(1.28,.38,4),height(.72,.26,1.5),...planters,...back,decoration]],
 ['planter','Planter','Garden',1.24,[width(.62,.38,4),height(.59,.26,1.5),{...planters[0],value:'green'},planters[1],...back,decoration]],
 ['pool','Swimming pool','Garden',8,[
   width(3.8,2,10),
   choice('entry','Entry','wide','wide','ledge','corner','none'),
   choice('finish','Lining','mosaic','mosaic','sand','basalt','terracotta'),
   choice('cover','Cover','slatted','slatted','none'),
   range('progress','Closed',.12,0,1,.01,'%'),
   choice('floor','Floor','slope','flat','slope'),
   range('depth','Depth',1.65,.9,2.6,.01),
   range('shallowDepth','Shallow end',1.05,.65,2.6,.01),
   choice('stone','Coping','limestone','limestone','slate','sandstone'),
   range('copingWidth','Stone width',.34,.25,.65,.01),decoration
 ]],
 ['poolCoping','Pool coping','Garden',5.85,[width(3.1,1.3,12),range('depth','Stone width',.36,.15,.85,.01),range('radius','Corner radius',.52,.08,1.5,.01),range('height','Height',.15,.095,.55,.005),range('slabLength','Stone length',.62,.24,1.6,.01),choice('stone','Stone','limestone','limestone','slate','sandstone')]],
 ['bench','Garden bench','Furniture',2.24,[width(.49,.37,.76),height(.45,.32,.65),frame('iron'),toggle('back','Backrest'),toggle('arms','Armrests'),decoration]],
 ['table','Trestle table','Furniture',2.36,[width(.89,.55,1.5),height(.76,.55,1.15),frame('wood')]],
 ['parasol','Parasol','Furniture',3.6,[height(2.3,1.75,3.8),cloth('sage'),range('rise','Canopy rise',.68,.22,1.2,.01),range('ribs','Ribs',10,6,16,1,''),toggle('stripes','Stripes'),toggle('valance','Scalloped edge'),decoration]],
 ['lounge','Modular lounge','Furniture',2.52,[width(.92,.74,1.45),height(.39,.31,.59),cloth('sand'),choice('frame','Frame','charcoal','charcoal','wood'),toggle('back','Backrest'),decoration]],
 ['playTower','Play tower','Play',1.85,[width(1.8,1.05,4),level,roof('clay','none'),range('railingHeight','Guard height',.91,.56,1.25,.01),decoration]],
 ['ladder','Ladder','Play',.86,[width(.68,.37,1.45),level,spacing,choice('rungs','Rungs','round','round','flat'),toggle('handles','Hand grips'),decoration]],
 ['climbingNet','Climbing net','Play',1.72,[width(1.52,.62,3.5),level,spacing,range('sag','Sag',.13,0,.4,.01),decoration]],
 ['slide','Slide','Play',3.2,[width(.76,.46,1.45),level,choice('color','Sides','teal','teal','rust','honey'),decoration]],
 ['balanceBeam','Balance beam','Play',3.6,[width(.19,.10,.35),height(.41,.2,1.2),choice('section','Section','round','round','flat'),decoration]],
 ['sandbox','Sandpit','Play',2.85,[choice('shape','Plan','box','box','round','boat'),width(2.3,1,5),height(.28,.16,.62),toggle('shade','Shade sail',false),range('shadeHeight','Mast height',2.25,1.9,3.8),cloth('sand'),decoration]],
 ['rainBarrel','Rain barrel','Homestead',.78,[height(.98,.52,1.55),choice('style','Barrel','oak','oak','steel'),toggle('pipe','Downpipe'),load(.78,.94),decoration]],
 ['compostBin','Compost bays','Homestead',2.52,[width(1.06,.62,2.4),height(.97,.46,1.62),range('bays','Bays',2,1,5,1,''),toggle('open','Open front'),load(.57,.91),decoration]],
 ['clothesline','Clothesline','Homestead',4.6,[width(1.22,.42,2.25),height(1.83,1.35,2.55),range('rows','Lines',4,1,8,1,''),range('sag','Sag',.13,.01,.46,.01),decoration]],
 ['bedEdge','Steel edging','Homestead',5.3,[range('height','Height',.125,.045,.36,.005),choice('finish','Metal','corten','corten','zinc','black'),range('spacing','Stake spacing',.86,.34,1.65,.01),decoration],1.45]
]
