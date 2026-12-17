import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Vector3 } from 'three'
import { approachTo, buildStructure, createSnapIndex, createWalkSurface, describePlacement, drainAlongRoad } from 'konstruktjs'

const v=p=>new Vector3().copy(p)
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const move=new Matrix4().makeRotationY(.86).setPosition(6185,17,-835)
const origin=new Vector3(3.1,0,-.8),axis=new Vector3(.8,0,.6)
const ends=[-6.2,6.2].map(x=>origin.clone().addScaledVector(axis,x))
const gradeAt=g=>(x,z)=>1+g*((x-origin.x)*axis.x+(z-origin.z)*axis.z)

for(const detail of ['low','full'])for(const side of ['left','right']){
  test('four grade-matched arms cross at a single crown – '+side+' '+detail,()=>{
    const grade=side==='right'?.065:-.085,terrain=gradeAt(grade)
    for(const branchAngle of [50,65,90,115,130]){
      const model=buildStructure('roadJunction',ends,{arms:4,side,grade,detail,branchAngle,branchLength:5.25,
        branchProfile:'country',branchCrossfall:branchAngle===90?0:.025},terrain)
      const {plan}=model, j=plan.junction, c=v(j.center)
      const walk=createWalkSurface(terrain)
      try{
        walk.add('junction',plan)
        assert.deepEqual(plan.connectors.map(s=>s.id),['start','end','branch','opposite'])
        assert.equal(j.arms,4)
        assert.equal(j.branches.length,2)
        assert.equal(j.branches[0].side,side)
        near(j.branches[1].branchAngle,180-branchAngle)
        for(let i=1;i<j.sections.length;i++)assert.ok(j.sections[i].station>j.sections[i-1].station)
        const [,,first,last]=plan.connectors
        near(v(first.direction).dot(last.direction),-1)
        near(v(first.direction).dot(axis),Math.cos(branchAngle*Math.PI/180))
        const snap=createSnapIndex(),site=describePlacement(plan,move)
        snap.add('node',site)
        for(const [i,b] of j.branches.entries()){
          const slot=plan.connectors[2+i]
          near(v(slot.position).setY(0).distanceTo(v(b.origin).setY(0)),5.25)
          for(const k of ['origin','crown','transition']){
            const p=b[k],r=v(p).applyMatrix4(move)
            near(r.distanceTo(site.junction.branches[i][k]),0)
            near(r.distanceTo(snap.nearest(r,{types:['segment']}).position),0)
            near(walk.sample(p.x,p.z).floorY,p.y)
          }
          // The two arms have to line up, even on an oblique crossing.
          const run=v(slot.position).sub(c).setY(0)
          near(run.clone().cross(slot.direction).length(),0)
          for(let a=0;a<=160;a++){
            const p=c.clone().addScaledVector(run,a/160)
            const floor=walk.sample(p.x,p.z)
            assert.equal(floor.role,'carriageway')
            assert.equal(floor.blocked,false)
            assert.ok(floor.floorY>terrain(p.x,p.z))
          }
        }
        // Every rendered top matches the walking mesh. A second road across
        // the centre would produce two hits at the same elevation.
        const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
        model.group.updateMatrixWorld(true)
        for(const s of plan.surfaces){
          const q=v(s.points[0]).multiplyScalar(.33).addScaledVector(s.points[1],.38).addScaledVector(s.points[2],.29)
          ray.ray.origin.set(q.x,20,q.z)
          const hits=ray.intersectObject(model.group)
          assert.equal(hits.filter(h=>Math.abs(h.point.y-q.y)<1e-5).length,1)
          near(walk.sample(q.x,q.z).floorY,q.y)
        }
        for(const socket of plan.connectors){
          const r=approachTo('road',socket,2.4),arm=buildStructure(r.kind,r.points,r.options,terrain)
          try{
            const next=createWalkSurface(terrain)
            next.add('road',arm.plan)
            const n=new Vector3(-socket.direction.z,0,socket.direction.x)
            const {gutterWidth:g,shoulderWidth:w}=socket.road
            const offsets=[0,.21,socket.width/2-.003,...(g?[.64*g,g+.05,g+.155+w/2]:[w/2]).map(d=>socket.width/2+d)]
            for(const sign of [-1,1])for(const d of offsets){
              const {x,z}=v(socket.position).addScaledVector(n,sign*d)
              const a=walk.sample(x,z),b=next.sample(x,z)
              assert.equal(a.id,'junction')
              assert.equal(b.id,'road')
              assert.equal(a.role,b.role)
              near(a.floorY,b.floorY)
            }
          }finally{arm.dispose()}
        }
      }finally{model.dispose()}
    }
  })
}

test('the opposite arm participates in the terrain survey and both fixed end locks',()=>{
  const ends=[{x:-5,z:0},{x:5,z:0}],soil=(x,z)=>z< -3?.67:0
  const tee=buildStructure('roadJunction',ends,{},soil)
  const cross=buildStructure('roadJunction',ends,{arms:4},soil)
  try {
    near(cross.plan.junction.center.y-tee.plan.junction.center.y,.67)
    assert.throws(()=>buildStructure('roadJunction',ends,{arms:4,startY:.2,endY:.3},soil),/level/)
    const fixed=buildStructure('roadJunction',ends,{arms:4,startY:1,endY:1.55},soil)
    try{
      near(fixed.plan.connectors[0].position.y,1)
      near(fixed.plan.connectors[1].position.y,1.55)
    }finally{fixed.dispose()}
    for(const arms of [0,2,3.5,5,'4',NaN])assert.throws(()=>buildStructure('roadJunction',ends,{arms}),/arms/)
  } finally {tee.dispose();cross.dispose()}
})

test('one-sided paving follows the same physical verge through either approach',()=>{
  for(const side of ['left','right']){
    const model=buildStructure('road',ends,{sidewalk:side,sidewalkWidth:1.65,sidewalkPattern:'slabs'})
    try{
      const data=describePlacement(model.plan,move)
      const b=model.plan.road.sidewalkBounds[side]
      assert.deepEqual(data.sidewalks,model.plan.sidewalks)
      assert.notEqual(data.sidewalks[0],model.plan.sidewalks[0])
      assert.notEqual(data.road.sidewalkBounds[side],b)
      const index=createSnapIndex()
      index.add('street',data)
      const walk=createWalkSurface()
      walk.add('street',data)
      for(const [i,s] of data.connectors.entries()){
        const connector=index.nearest(s.position).connector
        const recipe=approachTo('road',connector,3)
        assert.equal(recipe.options.sidewalk,i?(side==='right'?'left':'right'):side)
        assert.equal(recipe.options.sidewalkPattern,'slabs')
        assert.equal(recipe.options.sidewalkWidth,1.65)
        const atLevel=()=>17
        const extension=buildStructure(recipe.kind,recipe.points,recipe.options,atLevel)
        try{
          const approach=createWalkSurface()
          approach.add('extension',extension.plan)
          const across= v(data.road.sections.at(i?-1:0).across)
          for(const f of [.09,.27,.54,.88]){
            const p=v(s.position).addScaledVector(across,b.innerOffset+(b.outerOffset-b.innerOffset)*f)
            const a=walk.sample(p.x,p.z),c=approach.sample(p.x,p.z)
            assert.equal(a.role,'sidewalk')
            assert.equal(c.role,'sidewalk')
            near(a.floorY,c.floorY)
          }
        }finally{extension.dispose()}
      }
    }finally{model.dispose()}
  }
})

test('longitudinal drains follow the chosen outer edge through both ramp transitions',()=>{
  for(const detail of ['full','low'])for(const side of ['left','right']){
    const road=buildStructure('road',ends,{sidewalk:side,sidewalkWidth:1.75,sidewalkPattern:'slabs',
      crossings:[{side,at:6.2,width:1.36}],detail},gradeAt(.032))
    try{
      const data=describePlacement(road.plan,move),r=data.road
      for(const edge of ['left','right']){
        const b=r.sidewalkBounds[edge],sign=edge==='left'?-1:1
        const recipe=drainAlongRoad(data,edge,{width:.42,detail})
        const channel=buildStructure(recipe.kind,recipe.points,recipe.options)
        try{
          const walk=createWalkSurface()
          walk.add('lane',data)
          walk.add('drain',channel.plan)
          for(const [i,s] of channel.plan.drain.sections.entries()){
            const row=r.sections[i],q=v(row.center).addScaledVector(row.across,b.outerOffset)
            const c=v(s.center).addScaledVector(s.across,-sign*channel.plan.drain.width/2)
            near(c.x,q.x)
            near(c.z,q.z)
            const edgeHeight=row.center.y-r.width*r.crossfall/2
            if(edge===side){
              const d=Math.abs(row.station-6.2)
              const lift=Math.max(0,Math.min(1,(d-.68)/.42))*r.kerbHeight
              near(c.y,edgeHeight+lift-.008-.02*r.sidewalkWidth)
            }else near(c.y,edgeHeight-.04*r.shoulderWidth)
            near(walk.sample(q.x,q.z).floorY,c.y,1e-5)
          }
        }finally{channel.dispose()}
      }
      const tilted=describePlacement(road.plan,new Matrix4().makeRotationZ(.23))
      assert.throws(()=>drainAlongRoad(tilted,side),/upright/)
    }finally{road.dispose()}
  }
})
test('radial snap segments stop at the central plinth and leave beds open',()=>{
  const m=buildStructure('plaza',ends,{shape:'parterre',width:5.4,pedestal:true,sectors:6},gradeAt(.05))
  try{
    const site=describePlacement(m.plan,move),index=createSnapIndex()
    index.add('square',site)
    assert.equal(site.plaza.beds.length,6)
    assert.equal(index.nearest(site.plaza.center,{types:['segment'],radius:.15}),null)
    for(const [i,b] of site.plaza.beds.entries()){
      near(v(m.plan.plaza.beds[i].outline[0]).applyMatrix4(move).distanceTo(b.outline[0]),0)
      const socket=site.connectors[i],mid=v(socket.position).lerp(site.plaza.center,.25)
      near(index.nearest(mid,{types:['segment']}).distance,0)
      assert.equal(index.nearest(socket.position).connector.id,socket.id)
    }
  }finally{m.dispose()}
})
