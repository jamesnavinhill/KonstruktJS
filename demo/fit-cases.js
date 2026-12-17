import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { approachTo, buildStructure, buildWireRun, createGateRig, roadOnBridge } from '../src/index.js'
import { plantModels, random } from './garden.js'
import { rainwater } from './fit-water.js'

const point=(x,y,z)=>({x,y,z})
const line=(a,b,z=0)=>[{x:a,z},{x:b,z}]
const stone=0xc9bb9e, soil=0x9b8165, path=0xe0d4bd, lawn=0x899957, plaster=0xe5d6b7, trim=0x356658

// The context belongs to the host. Only the returned models take part in
// assembly and the triangle counters. All measurements come from their plans.
function site(detail) {
  const group=new T.Group(),context=new T.Group(),marks=new T.Group(),models=[],labels=[],infill=[]
  group.add(context,marks)
  const materials=new Map(),rand=random(4381),plants=new Map()
  function model(kind,points,options,terrain) {
    const m=typeof kind==='string'?buildStructure(kind,points,{...options,detail},terrain):kind
    models.push(m);group.add(m.group)
    return m.plan
  }
  function box(x,y,z,w,h,d,color,grade=0) {
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.89}))
    const field=color===lawn||color===soil||color===path
    const g=field?new T.BoxGeometry(w,h,d,Math.ceil(w*4),1,Math.ceil(d*4)):new T.BoxGeometry(w,h,d)
    if(field) {
      const pos=g.attributes.position, tints=new Float32Array(pos.count*3)
      for(let i=0;i<pos.count;i++){
        const u=x+pos.getX(i),v=z+pos.getZ(i)
        const light=.94+(Math.sin(u*3.54+v)*Math.sin(v*4.8-u*.36)+Math.cos(v*17+u*5.2)*.46)*(color===lawn?.108:.038)
        tints.fill(light,i*3,i*3+3)
      }
      g.setAttribute('color',new T.BufferAttribute(tints,3))
      materials.get(color).vertexColors=true
    }
    if(grade)g.applyMatrix4(new T.Matrix4().makeShear(grade,0,0,0,0,0))
    const m=new T.Mesh(g,materials.get(color))
    m.position.set(x,y,z);m.castShadow=m.receiveShadow=true
    context.add(m)
    return m
  }
  function ground(x,z,w,d,grade=0,base=0,depth=.32) {
    box(x,base-depth*.5-.055,z,w-.003,depth,d-.003,soil,grade)
    box(x,base-.028,z,w,.056,d,lawn,grade)
  }
  function patch(x,y,z,w,d,count=28,grade=0) {
    for(let i=0;i<count;i++){
      const name=['lawn','bracken','lavender','oxeyeDaisy','cornflower','lawn','lawn'][i%7]
      if(!plantModels.has(name))continue
      const dx=(rand()-.5)*w,obj=new T.Object3D()
      obj.position.set(x+dx,y+grade*dx-.013,z+(rand()-.5)*d)
      obj.rotation.y=rand()*6.28
      obj.scale.setScalar((name==='bracken'?.36:.7)*(.6+rand()*.65))
      obj.updateMatrix()
      if(!plants.has(name))plants.set(name,[])
      plants.get(name).push(obj.matrix)
    }
  }
  function plant() {
    if(!plants.size)return
    const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95})
    for(const [name,list] of plants){
      const mesh=new T.InstancedMesh(plantModels.get(name),m,list.length)
      list.forEach((p,i)=>mesh.setMatrixAt(i,p))
      mesh.receiveShadow=mesh.castShadow=true;context.add(mesh)
    }
  }
  const dotGeo=new T.SphereGeometry(1,10,7)
  const marker=new T.MeshBasicMaterial({color:0xd86020,depthTest:false,depthWrite:false,transparent:true})
  const stroke=new T.LineBasicMaterial({color:0xb94c1c,depthTest:false,depthWrite:false,transparent:true})
  function pin(p,label,r=.036){
    const m=new T.Mesh(dotGeo,marker)
    m.position.copy(p);m.scale.setScalar(r);m.renderOrder=10;marks.add(m)
    if(label)labels.push({point:m.position,label})
    return m
  }
  function trace(points){
    const line=new T.Line(new T.BufferGeometry().setFromPoints(points),stroke)
    line.renderOrder=9;marks.add(line)
    return line
  }
  function dispose() {
    group.removeFromParent()
    for(const m of models)m.dispose()
    const mats=new Set([stroke,marker]),geos=new Set([dotGeo])
    group.traverse(o=>{
      if(o.isInstancedMesh)o.dispose()
      else if(o.geometry)geos.add(o.geometry)
      if(o.isReflector)o.dispose()
      else if(o.material)mats.add(o.material)
    })
    for(const m of mats)m.dispose()
    for(const g of geos)g.dispose()
  }
  return {detail,group,context,models,marks,labels,infill,model,box,ground,plant,patch,pin,trace,dispose}
}

// A still waterline makes different arch profiles directly comparable.
// One clipped reflection of the assembled geometry, rendered only on demand.
function canalSurface(width) {
  const water=new Reflector(new T.PlaneGeometry(width,5.4),{
    textureWidth:768,textureHeight:448,multisample:0,clipBias:.0001,color:0x508079,
    shader:{
      name:'CanalSurface',uniforms:{...Reflector.ReflectorShader.uniforms,mode:{value:0}},
      vertexShader:`
        varying vec4 projected;
        varying vec3 world;
        uniform mat4 textureMatrix;
        void main(){
          projected=textureMatrix*vec4(position,1.);
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }
      `,
      fragmentShader:`
        uniform sampler2D tDiffuse;
        uniform vec3 color;
        uniform int mode;
        varying vec4 projected;
        varying vec3 world;
        vec2 slope(vec2 k,float a){
          float phase=dot(k,world.xz);
          return k*a*cos(phase)*(1.-smoothstep(.7,2.4,fwidth(phase)));
        }
        void main(){
          vec2 ripple=slope(vec2(5.,16.),.0024)+slope(vec2(7.,-34.),.0009)
                     +slope(vec2(23.,26.),.0012)+slope(vec2(46.,-81.),.00042);
          vec3 n=normalize(vec3(-ripple.x,1.,-ripple.y));
          vec3 view=normalize(cameraPosition-world);
          vec3 ray=refract(-view,n,1./1.333);
          float path=.72/max(.01,-ray.y);
          vec3 transmission=exp(-path*vec3(2.4,.95,.81));
          vec3 body=mix(vec3(.016,.14,.12),color,transmission);
          body*=.65+.35*smoothstep(.72,1.52,abs(world.z));
          vec2 uv=projected.xy/projected.w+ripple*.062;
          vec4 mirror=texture2D(tDiffuse,clamp(uv,vec2(.002),vec2(.998)));
          vec3 reflected=mirror.rgb+(1.-mirror.a)*vec3(.69,.81,.88);
          float f=.021+.979*pow(1.-clamp(dot(n,view),0.,1.),5.);
          float glint=pow(max(0.,dot(reflect(-view,n),normalize(vec3(-5.3,9.,5.1)))),450.);
          vec3 result=mix(body,reflected+glint*3.,f);
          if(mode==1)result=n*.5+.5;
          if(mode==2)result=reflected;
          if(mode==3)result=vec3(f);
          gl_FragColor=vec4(result,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    }
  })
  water.rotation.x=-Math.PI/2
  water.position.y=-.08
  return water
}

function canal({model,box,ground,patch,pin,trace,context},parapet) {
  const terrain={heightAt:x=>Math.abs(x)<1.8?-.8:0,waterAt:x=>Math.abs(x)<1.8?-.08:null}
  const road=parapet==='Road'
  const p=road?model('archBridge',line(-4.3,4.3),{profile:'masonry',width:5.373,clearSpan:3.78,
    clearRise:1.621,startY:.09,endY:.09,springYStart:-4.17,springYEnd:-4.17,paving:false})
    :model('archBridge',line(-3,3),{profile:'masonry',width:2,clearSpan:3.6,
      clearRise:.55,deckRise:.1,parapet,seed:1979},terrain)
  // Cut the bank behind the inward face of each abutment. Cover the
  // recess with water even before the first stones have been placed.
  const bank=p.arch.clearSpan/2+.022,waterWidth=2*bank+.024
  const bed=road?-4.19:0,depth=road?8.64:5.4,front=p.width/2+.056
  if(road){
    const wearing=roadOnBridge(p)
    model(wearing.kind,wearing.points,wearing.options)
    const across=[-1,1].map(s=>point(-4.78,p.arch.deckLine[0].y,s*p.width/2))
    trace(p.arch.deckLine);trace(across);pin(across[0]);pin(across[1],p.width+' m road')
  }
  for(const s of [-1,1]){
    const socket=p.connectors[s===1?1:0],rise=socket.position.y-.035
    const end=road?5.78:3+Math.max(1.65,rise/.19)
    ground(s*(end+.035+bank)/2,0,end+.035-bank,depth,0,bed,.8)
    if(road){
      const lane=approachTo('road',socket,end-Math.abs(socket.position.x),{
        profile:'street',startY:socket.position.y,shoulderWidth:.24,gutterWidth:.25
      })
      const street=model(lane.kind,lane.points,lane.options,()=>.016)
      ground(s*4.99,0,1.52,street.road.overallWidth+.09,0,.016,4.28)
    }
    else model('ramp',line(s*end,socket.position.x),{rise,width:1.82,rows:3,slabLength:.55,seed:1979})
    for(const z of [-1,1])patch(s*(end+bank)/2,bed,z*(road?3.54:1.84),end-2.1,1.15,61)
  }
  const volume=box(0,bed-.441,0,waterWidth,.718,depth,0x437773)
  const water=canalSurface(waterWidth)
  water.position.y+=bed;water.scale.y=depth/5.4
  context.add(water)
  const lip=p.arch.clearOutline.map(v=>({...v,z:front}))
  trace(lip)
  pin(lip[0]);pin({...p.arch.springEnd,z:front},p.arch.clearSpan.toFixed(2)+' m span')
  pin(point(0,p.arch.crownY,front),p.arch.clearRise.toFixed(road?3:2)+' m rise')
  if(road)return {water,volume,view:[.46,.26,1],target:[0,-1.98,0],width:14,
    near:[[.62,-3.96,4.11],[0,-3.06,0],54]}
  return {water,volume,view:[.48,.24,1],target:[0,.24,0],width:11.2,near:[[.26,.025,2.5],[0,.26,0],58]}
}

function vineyard({model,ground,box,patch,pin,trace},door) {
  const at={flushCut:true},borrow={flushCut:true,support:'shared'}
  const common={height:2.55,width:.63,finish:'rubble',niches:'none',buttresses:false,seed:4381}
  const a=model('vineyardWall',line(-5.4,-1.7),{...common,parapet:'iron',ends:{end:at}})
  const p=model('gardenPortal',line(-1.7,1.7),{...common,finish:'sandstone',parapet:'none',gate:'double',door,
    gateAngle:34,secondAngle:26,openingWidth:1.68,openingHeight:2.11,ends:{start:borrow,end:at}})
  const b=model('vineyardWall',line(1.7,5.4),{...common,niches:'single',ends:{start:borrow,end:at}})
  const joint=b.endPlanes.end
  const x=joint.axisPoint.x-common.width/2
  const copingInset=b.crowns.at(-1).width/2-joint.leftFaceDistance
  model('vineyardWall',[{x,z:-joint.leftFaceDistance},{x,z:-3.24}],
    {...common,ends:{start:{...borrow,copingInset}}})
  ground(0,-.9,12.4,6.6)
  box(0,.01,-.9,1.64,.02,6.6,path)
  for(const s of [-1,1])patch(s*3.35,0,1.04,4.2,1.14,86)
  for(const [end,label] of [[a.endPlanes.end,'Rail stop'],[p.endPlanes.end,'Flush joint'],[joint,'Return']]){
    const q={...end.axisPoint,z:common.width/2+.02}
    trace([q,{...q,y:0}]);pin(q,label,.06)
  }
  return {view:[-.42,.42,1],target:[0,1.3,-.24],width:13.9,near:[[2.24,2.97,2.1],[1.7,2.2,0],42]}
}

function roadside({model,box,patch,ground,pin,trace},grade) {
  const slope=grade/100
  const p=model('wall',line(-7,7),{profile:'parapet',height:.608,width:.316,blockLength:.783,courseHeight:.209,
    pierCapWidth:.41,pierHeight:.72,endPierHeight:.82,bay:5.6,seed:1979},x=>x*slope)
  ground(0,0,14.8,3.2,slope)
  box(0,.009,1.01,14.8,.018,1.18,0xb6ab99,slope)
  for(const x of [-5,-1,4])patch(x,x*slope,-.86,3.3,1,65,slope)
  for(const [i,s] of p.piers.entries()){
    pin({...s.position,y:s.topY},i<2?s.height.toFixed(2)+' m':null,.044)
    trace([s.position,{...s.position,y:s.topY}])
  }
  for(const c of p.crowns)trace([c.from,c.to])
  return {view:[-.68,.38,1],target:[0,.3,0],width:15.5,near:[[.3,1.28,1.3],[2.28,.97,0],40]}
}

function fieldEdge({model,box,patch,ground,pin,trace},finish) {
  const measured=finish==='Five slabs'||finish==='Nine slabs'
  const half=measured?3:2.5,grade=measured?0:.084,bed=x=>(x+half)*grade
  const coping=measured||finish==='Flat slabs'?'flat':finish==='Upright stones'
  const wall=model('dryStone',line(-half,half),{courseHeight:.24,coping,
    ...(measured?{height:.59,width:.435,seed:413,blockLength:.754,capThickness:.11,capOverhang:.0605}
      :{height:.66,width:.46,seed:1979}),
    ...(finish==='Nine slabs'?{capStations:[2/3,4/3,2,8/3,10/3,4,14/3,16/3]}:{})},bed)
  const turf=bed(0)-(measured?.006:0)
  ground(0,-.08,half*2+.84,2.68,grade,turf,.43)
  box(0,turf+.009,.95,half*2+.84,.018,.62,path,grade)
  for(const x of [-1.72,0,1.72])patch(x,bed(x),-.85,1.56,.86,37,grade)
  for(const x of [-2.12,-.49,1.8])patch(x,bed(x),.46,.74,.28,10,grade)
  for(const c of wall.crowns??[])trace([c.from,c.to])
  if(coping==='flat'&&wall.crowns?.length){
    const first=wall.crowns[0],last=wall.crowns.at(-1),x=first.from.x,y=first.from.y
    const width=last.width/2
    const front=point(x,y,width),base=point(x,bed(x),width)
    trace([base,front]);pin(base)
    trace([-width,width].map(z=>point(last.to.x,last.to.y,z)))
    pin(last.to,Number((last.width*100).toFixed(1))+' cm wide')
    const slab=wall.parts.find(p=>p.role==='coping')
    if(slab){
      const a=point(-half+slab.stationEnd,slab.topY,width)
      trace([a,{...a,y:slab.bottomY}])
      pin(a,measured?((slab.stationEnd-slab.stationStart)*100).toFixed(1)+' cm long'
        :Math.round((slab.topY-slab.bottomY)*100)+' cm slab')
    }
    pin(front,(y-bed(x)).toFixed(2)+' m high')
  }else for(const section of wall.sections){
    const x=(section.from+section.to)/2-half
    const a=point(x,section.topY,.23)
    trace([a,{...a,y:bed(x)}]);pin(a,section.topY.toFixed(2)+' m bed')
  }
  return {view:[-.59,.38,1],target:[0,measured?.29:.43,0],width:2*half+1.34,
    near:[[-half-1.23,1.24,1.95],[.55-half,.49,0],39]}
}

function sections({model,box,ground,pin,patch,infill,models,group,context},boards) {
  const x=[-3.12,-1.4,-.14,3.1]
  ground(0,-1.05,7.36,4.54)
  const gates=[]
  let mortises
  for(const [i,a] of x.entries()){
    const b=x[i+1]
    if(b===undefined)break
    const gate=i>0
    const p=model('post-rail',line(a,b),{layout:gate?'gate':'bay',height:gate?1.04:.803,posts:'none'})
    const fit=p.joinery
    if(!gate)mortises=fit.mortises
    if(gate)box((a+b)/2,.009,-1.05,b-a-.222,.018,4.54,path)
    const f=fit.infill
    const first=infill.length
    if(boards==='Boards'){
      const width=f.to.x-f.from.x,n=Math.floor(width/.116)
      for(let j=0;j<n;j++)infill.push(box(f.from.x+(j+.5)*width/n,f.from.y+f.height/2,f.from.z+.012*f.normal.z,
        width/n-.019,f.height,.024,0xab7747))
    }
    if(gate)gates.push({model:models.at(-1),boards:infill.slice(first)})
    for(const h of [...fit.mortises,...fit.hinges,...(fit.latch?[fit.latch]:[])])pin(h.position,null,.026)
    pin(point((a+b)*.5,gate?1.2:.81,0),fit.clearWidth.toFixed(2)+' m clear',.025)
  }
  for(const [i,a] of x.entries()){
    const h=i?1.36:.97
    const start=a-(i<2?.1:.08),end=a+(i===0?.1:.08)
    const cheek=(lo,hi,z=0,d=.16)=>box((start+end)/2,(lo+hi)/2,z,end-start,hi-lo,d,stone)
    let base=.116
    for(const m of mortises.filter(m=>m.position.x===a)){
      const lo=m.position.y-m.height/2,hi=lo+m.height
      cheek(base,lo)
      for(const s of [-1,1])cheek(lo,hi,s*(.16+m.width)/4,(.16-m.width)/2)
      base=hi
    }
    cheek(base,h)
    box(a,h+.047,0,.237,.094,.246,path)
    box(a,.058,0,.214,.116,.208,path)
  }
  patch(-2.2,0,-.65,2.25,.78,40)
  let angle=0
  function reset(){
    angle=0
    for(const item of gates)if(item.rig){
      item.rig.setAngles(0)
      for(const board of item.boards)context.attach(board)
      item.rig.dispose();item.rig=null
      item.model.group.visible=true
    }
  }
  const motion={
    names:['Open','Close'],allowed:i=>i?angle>0:angle<90,
    reset,
    step(i,dt){
      angle=T.MathUtils.clamp(angle+(i?-1:1)*dt*76,0,90)
      for(const item of gates){
        if(!item.rig){
          const r=item.rig=createGateRig(item.model)
          group.add(r.group)
          item.model.group.visible=false
          for(const board of item.boards)r.leaves[0].group.attach(board)
        }
        item.rig.setAngles(angle)
      }
      return this.allowed(i)
    }
  }
  return {motion,view:[-.39,.61,1],target:[0,.52,-.65],width:8.1,near:[[-2.65,1.24,-1.52],[-1.28,1.04,0],37]}
}

function lines({detail,model,box,ground,patch,pin,trace},height) {
  const roof={x:-5,y:3.24,z:-2},wall=y=>point(5.2,y,-.65)
  const run=buildWireRun([
    {id:'roof',mount:'roof',position:roof,normal:{x:0,y:1,z:.48}},
    {id:'corner',mount:'pole',position:point(0,0,.9),height:4.7},
    {id:'wall',mount:'wall',position:wall(height),normal:point(-1,0,0)}
  ],{detail,strands:3,spacing:.26,sag:[.36,.42],wireDiameter:.021})
  const p=model(run)
  ground(0,-.6,12.8,5.3,0,0,.51)
  const gable=box(-5,1.25,-2,2.12,2.5,2.1,plaster)
  const pos=gable.geometry.attributes.position
  for(let i=0;i<pos.count;i++)pos.setY(i,(pos.getY(i)>0?3.141-pos.getZ(i)*.48:.28)-1.25)
  gable.geometry.computeVertexNormals()
  const slab=box(-5,3.19,-2,2.34,.09,2.61,0x995032)
  slab.rotation.x=Math.atan(.48)
  for(let i=0;i<8;i++){
    const z=-3.05+i*.299
    const batten=box(-5,3.245-(z+2)*.48,z,2.35,.032,.046,0x713b29)
    batten.rotation.x=slab.rotation.x
  }
  box(-5,.14,-2,2.23,.28,2.2,stone)
  box(-5,1.53,-.92,1.23,1.41,.077,trim)
  box(-5,1.53,-.87,1.06,1.24,.058,0x3c5156)
  box(-5,1.53,-.835,.046,1.28,.031,path)
  box(-5,1.66,-.832,1.1,.048,.03,path)
  box(-5,.77,-.853,1.38,.114,.213,stone)
  box(5.5,3.33,-.65,.6,5.94,3.9,plaster)
  box(5.5,6.35,-.65,.76,.10,4.04,stone)
  box(5.5,.18,-.65,.72,.36,4.01,stone)
  box(5.5,3.06,-.65,.68,.113,4.01,stone)
  for(const z of [-1.52,.23]){
    box(5.185,1.64,z,.052,1.6,1.22,trim)
    box(5.15,1.64,z,.038,1.46,1.06,0x40545b)
    box(5.1,1.64,z,.04,1.5,.044,path)
    box(5.105,1.77,z,.043,.039,1.12,path)
    box(5.12,.8,z,.21,.115,1.34,stone)
  }
  box(-1.85,.005,-.6,2.67,.01,5.3,path)
  for(const x of [-3.23,-.47])box(x,.013,-.6,.083,.026,5.3,stone)
  patch(-4.91,0,.39,1.46,1.73,54)
  patch(3.55,0,.65,2.55,1.44,62)
  const pins=p.attachments.map(a=>pin(a.position,null,.046))
  const lows=p.spans.map(s=>pin(s.lowest,s.lowest.y.toFixed(2)+' m',.05))
  const paths=p.guides.map(g=>trace(g.points))
  function update(value){
    run.moveAnchor('wall',wall(value))
    for(let i=6;i<9;i++)pins[i].position.copy(p.attachments[i].position)
    const low=p.spans[1].lowest
    lows[1].position.copy(low)
    for(let i=3;i<6;i++) {
      paths[i].geometry.setFromPoints(p.guides[i].points)
      paths[i].geometry.computeBoundingSphere()
    }
    return low.y.toFixed(2)+' m'
  }
  return {view:[-.46,.22,1],target:[0,3.05,-.65],width:15.1,near:[[.96,5.25,2.23],[0,4.64,.92],40],update}
}

function vines({model,ground,box,pin,trace,patch},mode) {
  if(mode==='Wall canopy'||mode==='Window rows'){
    ground(0,.74,6.1,3)
    box(0,3.08,-.15,5.72,5.44,.30,plaster)
    box(0,.18,-.12,5.84,.36,.39,stone)
    box(0,5.88,-.14,5.96,.16,.51,stone)
    for(const x of [-1.18,1.18])for(const y of [1.73,4.06]){
      box(x,y,.012,1.35,1.47,.038,trim)
      box(x,y,.044,1.15,1.27,.048,0x435865)
      box(x,y,.08,.046,1.3,.032,path)
      for(const side of [-1,1])box(x+side*.309,y+.13,.081,.572,.042,.034,path)
      box(x,y-.78,.078,1.54,.102,.2,stone)
    }
    patch(.25,0,.72,5,1.13,71)
    const canopy=mode==='Wall canopy'
    const p=canopy?model('vineArbor',line(-2.5,2.5),{mount:'wall',mountHeight:2.84,projection:.82,
      bracketStations:[.2,2.5,4.8],rows:4}):model('wireTrellis',line(-2.5,2.5),{mount:'wall',
        side:'right',standOff:.23,bay:2.5,rowHeights:[.83,3.02,5.24],rowSags:[.04,.08,.06]})
    for(const g of p.guides)trace(g.points)
    for(const a of p.wallAnchors)pin(a.position,null,.032)
    if(canopy)for(const s of p.bracketStations)pin(point(-2.5+s,2.84,.08),s.toFixed(2)+' m')
    else for(const g of p.guides)pin(g.points.at(-1),g.points[0].y.toFixed(2)+' m')
    return {view:[.58,.2,1],target:[0,2.78,.42],width:8.2,near:[[3.48,3.54,2.4],[2.14,2.82,.4],41]}
  }
  const timber=mode==='Timber sockets', narrow=mode!=='Open sides'
  const half=narrow?1.55:4, width=narrow?1.16:1.76
  ground(0,0,2*half+1.16,3.4)
  box(0,.0045,0,2*half+1.16,.009,width-.26,path)
  const p=timber?model('pergola',line(-half,half),{supportWidth:1.16,bay:3.1,trellis:'none',plinth:'none'}):
    model('vineArbor',line(-half,half),{width:1.4,height:2.446,bay:narrow?3.1:8/3,postWidth:.12,
      sideRows:0,rows:3,overhang:.18,...(narrow?{supportWidth:1.16}:{})})
  for(const g of p.guides??[])trace(g.points)
  const axis=[point(-half,.04,-width/2),point(-half,.04,width/2)]
  trace(axis);pin(axis[0]);pin(axis[1],width.toFixed(2)+' m centres')
  patch(.25,0,-1.4,half*1.52,.38,26)
  return {view:[-.7,.38,1],target:[0,1.26,0],width:narrow?6.2:10.4,
    near:[[-half-.7,2.98,2.38],[-half,2.48,.57],42]}
}

export const studies=[
  ['canal','Bridge','The canal crossing','Compare parapets along the towpath or choose Road to fit the arch beneath an existing street.',canal,['Layout',['stone','balusters','none','Road']]],
  ['terrace','Terrace','The garden entrance','Independent wall, portal and return pieces meet along their masonry faces. Only the left section carries a rail.',vineyard,['Gate',['green','iron','oak']]],
  ['verge','Verge','A wall on a slope','Follow the coping across 14 m of changing elevation. Even the widest pier cap fits the 41 cm strip.',roadside,['Grade',12.5,-14,14,.5,'%']],
  ['caps','Dry stone','The field edge','Compare coping on a slope, or switch between five and nine slabs on the same 31 stones.',fieldEdge,['Coping',['Flat slabs','Upright stones','None','Five slabs','Nine slabs']]],
  ['gates','Gates','Between stone piers','Open the wicket and carriage gate on their own hinges. Switch on the boards to see the infill move with each leaf.',sections,['Infill',['Bare rails','Boards']]],
  ['wires','Wires','Across the lane','Move the last wall fitting. The first span keeps its shape and all three wires stay seated at the bend.',lines,['Wall anchor',5.12,3.3,5.9,.01,' m']],
  ['vines','Vines','Courtyard vines','Fit a canopy between windows or switch to an open passage on measured post centres.',vines,['Layout',['Wall canopy','Window rows','Open sides','Narrow sockets','Timber sockets']]],
  ['rain','Rainwater','From pipe to tap','Fill the barrel from the downpipe or drain it to the tap intake. Choose Tap or Pipe for a closer look.',rainwater,['Water level',64,0,94,1,'%']]
]

export function buildStudy(study,setting,detail) {
  const s=site(detail)
  try {
    const view=study[4](s,setting)
    const envelope=[]
    s.group.updateMatrixWorld(true)
    for(const part of s.context.children){
      const pos=part.geometry.attributes.position
      for(let i=0;i<pos.count;i++)envelope.push(new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld))
    }
    for(const m of s.models)for(const p of m.plan.parts){
      const {min,max}=p.bounds
      for(const x of [min.x,max.x])for(const z of [min.z,max.z])
        envelope.push(new T.Vector3(x,max.y,z))
    }
    s.plant()
    return {...s,...view,envelope,dispose(){view.motion?.reset?.();s.dispose()}}
  } catch(error) {
    s.dispose()
    throw error
  }
}
