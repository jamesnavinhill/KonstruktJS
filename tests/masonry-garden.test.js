import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3,Raycaster} from 'three'
import {buildStructure,describePlacement,createAssemblyRig} from 'konstruktjs'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)
const grade=(x,z)=>2+x*.047-z*.086
const line=[{x:2,z:5},{x:5,z:9}]
const square=[{x:0,z:0},{x:4,z:0}]

test('alternating through stones own every corner exactly once on each course',()=>{
  for(const shape of ['corner','bed','backed'])for(const detail of ['full','low']){
    const model=buildStructure('bondedWall',square,{shape,detail,height:1.55,bedHeight:.45,width:.28,depth:1.65},grade)
    try{
      const {parts,bond,planting}=model.plan
      const {courses}=bond
      assert.equal(courses[0].through,'length')
      for(let j=1;j<courses.length;j++)near(courses[j-1].topY,courses[j].bottomY)
      for(const [j,c] of courses.entries()){
        const blocks=parts.filter(b=>b.course===j)
        const end=blocks.filter(b=>b.side==='end')
        const back=blocks.filter(b=>b.side==='back')
        if(!end.length)continue
        const check=c.through==='length'
        near(back.at(-1).toStation,check?4:4-.28)
        near(end[0].fromStation,check?.28:0)
        if(shape!=='corner'){
          near(end.at(-1).toStation,check?1.65-.28:1.65)
          near(back[0].fromStation,check?0:.28)
        }
      }
      if(shape!=='corner'){
        assert.equal(planting.role,'planting')
        assert.ok(planting.points.every(p=>p.y<bond.rimY))
        near(bond.inside[0].x,.28)
        near(bond.inside[2].z,1.65-.28)
      }
      assert.equal(model.stats.batches,planting?2:1)
      assert.ok(model.plan.footings.every(p=>p.embed>=.059))
    }finally{model.dispose()}
  }
})

test('open beds have an unobstructed centre and installed levels follow the placement',()=>{
  const m=buildStructure('bondedWall',square,{soil:false,width:.29,depth:1.3,shape:'bed'})
  try{
    m.group.updateMatrixWorld(true)
    const probe=new Raycaster(new Vector3(2,7,.6),new Vector3(0,-1,0))
    assert.equal(probe.intersectObject(m.group).length,0)
    const matrix=new Matrix4().makeRotationY(.8).setPosition(5,6,7)
    const {bond}=describePlacement(m.plan,matrix)
    near(bond.topY,m.plan.bond.topY+6)
    for(const [i,p] of m.plan.bond.inside.entries())near(new Vector3().copy(p).applyMatrix4(matrix).distanceTo(bond.inside[i]),0)
    assert.equal(m.plan.planting,undefined)
  }finally{m.dispose()}
})

test('three-cell beds and backed beds have bonded dividers and separate measured planting floors',()=>{
  const planterPoints=[{x:-2,z:4},{x:4,z:4}]
  const sloped=(x,z)=>1.3+.08*x+.04*z
  for(const shape of ['bed','backed'])for(const detail of ['full','low']){
    const model=buildStructure('bondedWall',planterPoints,{shape,cells:3,detail,width:.28,depth:1.55,
      height:shape==='bed'?.76:1.55,bedHeight:.46,coping:true},sloped)
    try{
      const {parts,bond,surfaces,planting}=model.plan,cells=bond.cells
      assert.equal(cells.length,3)
      assert.equal(surfaces.filter(surface=>surface.role==='planting').length,3)
      assert.equal(planting.cell,0)
      assert.deepEqual(planting.points,cells[0].outline)
      assert.ok(cells.every(cell=>cell.outline.length===4&&Number.isFinite(cell.soilY)&&cell.floor.length===4))
      assert.ok(new Set(cells.map(cell=>cell.soilY.toFixed(5))).size>1)
      for(const cell of cells){
        const fill=parts.find(part=>part.role==='soil'&&part.cell===cell.index)
        assert.ok(fill)
        near(fill.topY,cell.soilY)
        assert.ok(fill.bottomY.every(Number.isFinite))
        for(const [i,p] of cell.floor.entries())near(p.y,sloped(p.x,p.z)-.04)
        assert.ok(cell.outline.every(p=>p.y===cell.soilY))
      }
      const bondedCourses=bond.courses.filter(course=>course.dividerThrough)
      assert.ok(bondedCourses.length>3)
      for(let i=0;i<bondedCourses.length;i++){
        assert.equal(bondedCourses[i].dividerThrough,i%2?'depth':'return')
        const courseIndex=bond.courses.indexOf(bondedCourses[i])
        const dividers=parts.filter(part=>part.side==='divider'&&part.course===courseIndex)
        for(let divider=0;divider<2;divider++){
          const members=dividers.filter(part=>part.divider===divider)
          assert.ok(members.length>0)
          near(Math.min(...members.map(part=>part.fromStation)),i%2?0:.28)
          near(Math.max(...members.map(part=>part.toStation)),i%2?1.55:1.55-.28)
          if(i%2){
            const x=members[0].center.x-planterPoints[0].x,left=x-.14,right=x+.14
            for(const side of ['back','front'])for(const wall of parts.filter(part=>part.course===courseIndex&&part.side===side))
              assert.ok(wall.toStation<=left+1e-5||wall.fromStation>=right-1e-5,'long wall clears the through divider')
          }
        }
      }
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
      model.group.updateMatrixWorld(true)
      for(const cell of cells){
        const center=cell.outline.reduce((sum,p)=>sum.add(new Vector3(p.x,0,p.z)),new Vector3()).multiplyScalar(.25)
        ray.set(new Vector3(center.x,cell.soilY+1,center.z),new Vector3(0,-1,0))
        const hit=ray.intersectObject(model.group,true).find(item=>Math.abs(item.point.y-cell.soilY)<1e-5)
        assert.ok(hit,'cell '+cell.index+' has a real planting floor')
      }
      const rimCourse=bond.courses.findIndex(course=>Math.abs(course.topY-bond.rimY)<1e-6)
      const dividerTop=parts.find(part=>part.side==='divider'&&part.divider===0&&part.course===rimCourse)
      assert.ok(dividerTop)
      const dividerX=dividerTop.center.x
      ray.set(new Vector3(dividerX,bond.rimY+1,4.775),new Vector3(0,-1,0))
      const dividerHit=ray.intersectObject(model.group,true).find(item=>Math.abs(item.point.y-bond.rimY)<1e-5)
      assert.ok(dividerHit,'coping closes the top of each divider')
      if(shape==='backed')assert.ok(bond.topY>bond.rimY)
    }finally{model.dispose()}
  }
})

test('cell bounds are limited to beds, soil-free cells report no plantable level, and one cell stays compatible',()=>{
  const defaultBed=buildStructure('bondedWall',square,{shape:'bed'})
  const explicitBed=buildStructure('bondedWall',square,{shape:'bed',cells:1})
  const empty=buildStructure('bondedWall',square,{shape:'bed',cells:3,soil:false})
  try{
    assert.equal(defaultBed.plan.bond.cells.length,1)
    assert.deepEqual(defaultBed.plan.bond.cells,explicitBed.plan.bond.cells)
    assert.deepEqual(defaultBed.plan.planting,explicitBed.plan.planting)
    assert.equal(empty.plan.bond.cells.length,3)
    assert.ok(empty.plan.bond.cells.every(cell=>cell.soilY===null&&cell.floor===null))
    assert.equal(empty.plan.parts.some(part=>part.role==='soil'),false)
    assert.equal(empty.plan.planting,undefined)
    for(const shape of ['run','corner'])assert.throws(()=>buildStructure('bondedWall',square,{shape,cells:2}),/cells only/)
    for(const cells of [0,7,2.5,NaN])assert.throws(()=>buildStructure('bondedWall',square,{shape:'bed',cells}))
    assert.throws(()=>buildStructure('bondedWall',square,{shape:'bed',cells:6,width:.52}),/0.25 m/)
  }finally{defaultBed.dispose();explicitBed.dispose();empty.dispose()}
})

test('the lime coat exposes real masonry through gaps in both detail levels',()=>{
  for(const detail of ['full','low']){
    const model=buildStructure('bondedWall',square,{shape:'run',width:.32,height:1.8,finish:'brick',render:.4,detail})
    try{
      const lime=model.plan.parts.find(p=>p.role==='lime-patch')
      assert.ok(lime.triangleCount>30)
      const brick=model.plan.parts.find(p=>p.role==='brick')
      assert.ok(lime.bounds.max.z>brick.bounds.max.z+.01)
      assert.ok(lime.bounds.min.z<brick.bounds.max.z)
      const rig=createAssemblyRig(model)
      try{rig.setProgress(1);assert.equal(rig.placed,model.stats.members)}finally{rig.dispose()}
    }finally{model.dispose()}
  }
})

test('the labyrinth route makes every cut in order, preserves clear lane width and ends at the centre',()=>{
  for(const o of [{hand:'left',circuits:4},{hand:'right',laneWidth:.38,width:.38,blockLength:.7,detail:'low'}]){
    const model=buildStructure('labyrinth',line,o,grade)
    try{
      const {labyrinth:l,parts,footings}=model.plan
      assert.equal(l.turns.length,l.circuits+1)
      near(l.route.at(-1).x,line[0].x)
      near(l.route.at(-1).z,line[0].z)
      assert.ok(parts.every(p=>p.triangleCount>0))
      assert.equal(footings.length,parts.length)
      assert.equal(parts.filter(p=>p.role==='gate-stone').length,2)
      const side=new Vector3(-l.direction.z,0,l.direction.x)
      let sign=o.hand==='left'?-1:1, index=-1
      for(const p of l.turns){
        const next=l.route.findIndex(q=>q.x===p.x&&q.z===p.z)
        assert.ok(next>index)
        index=next
        assert.equal(Math.sign(new Vector3().copy(p).sub(l.center).dot(side)),sign)
        sign*=-1
      }
      for(const p of l.route)near(p.y,grade(p.x,p.z))
      // Check the corners and chord midpoints of every stone against
      // the surveyed centreline, including both entrance markers.
      const mesh=model.group.children[0]
      const pos=mesh.geometry.attributes.position
      for(const part of parts){
        const {min,max}=part.bounds, r=l.laneWidth/2
        for(const q of l.route){
          if(q.x<min.x-r||q.z<min.z-r||q.x>max.x+r||q.z>max.z+r)continue
          for(let i=part.triangleStart*3;i<(part.triangleStart+part.triangleCount)*3;i+=3){
            for(let k=0;k<3;k++){
              const a=i+k,b=i+(k+1)%3
              const x=pos.getX(a)+mesh.position.x,z=pos.getZ(a)+mesh.position.z
              const dx=pos.getX(b)-pos.getX(a), dz=pos.getZ(b)-pos.getZ(a)
              const u=Math.max(0,Math.min(1,((q.x-x)*dx+(q.z-z)*dz)/(dx*dx+dz*dz||1)))
              assert.ok(Math.hypot(x+dx*u-q.x,z+dz*u-q.z)>=r-1e-4,part.id+' intrudes on route')
            }
          }
        }
      }
      const placement=describePlacement(model.plan,new Matrix4().makeTranslation(3,8,7))
      near(placement.labyrinth.route.at(-1).y,l.center.y+8)
      near(placement.labyrinth.length,l.length)
    }finally{model.dispose()}
  }
})

test('masonry rejects boxes without soil space and impossible labyrinth dimensions',()=>{
  for(const o of [{shape:'garden'},{render:2},{depth:.82,width:.45},{height:.52,shape:'backed',bedHeight:.61}])
    assert.throws(()=>buildStructure('bondedWall',line,o))
  for(const o of [{hand:'both'},{circuits:4.5},{circuits:9,laneWidth:1.8}])
    assert.throws(()=>buildStructure('labyrinth',line,o))
})
