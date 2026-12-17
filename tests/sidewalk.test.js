import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { buildStructure, createWalkSurface } from 'konstruktjs'

const line=[{x:-7,z:0},{x:7,z:0}]
const arc=[-1,-.5,0,.5,1].map(t=>({x:t*7,z:1.55*(t*t-.5)}))
const roles=model=>new Set(model.plan.parts.map(part=>part.role))
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<=tol,`${a} vs ${b}`)
const center=points=>points.reduce((p,q)=>({x:p.x+q.x/points.length,y:p.y+q.y/points.length,
  z:p.z+q.z/points.length}),{x:0,y:0,z:0})

function partYAt(model,id,x,z,upward=true) {
  model.group.updateMatrixWorld(true)
  const part=model.plan.parts.find(value=>value.id===id)
  const mesh=model.group.children.find(value=>value.name===part?.material)
  if(!part||!mesh)return null
  const position=mesh.geometry.attributes.position,index=mesh.geometry.index
  const vertices=triangle=>[0,1,2].map(j=>{
    const vertex=index.getX(triangle*3+j)
    return new Vector3().fromBufferAttribute(position,vertex).applyMatrix4(mesh.matrixWorld)
  })
  const ys=[]
  for(let i=part.triangleStart;i<part.triangleStart+part.triangleCount;i++){
    const [a,b,c]=vertices(i)
    const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    if(upward?normal.y<.9:normal.y>-.9)continue
    const den=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
    if(Math.abs(den)<1e-12)continue
    const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/den
    const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/den
    const w=1-u-v
    if(u>=-1e-7&&v>=-1e-7&&w>=-1e-7)ys.push(u*a.y+v*b.y+w*c.y)
  }
  return ys.length?Math.max(...ys):null
}

function rayFloor(model,x,z,originY=20) {
  model.group.updateMatrixWorld(true)
  const ray=new Raycaster(new Vector3(x,originY,z),new Vector3(0,-1,0))
  return ray.intersectObject(model.group,true)[0]??null
}

test('sidewalk options stay opt-in and reject incompatible profiles and values',()=>{
  const base=buildStructure('road',line)
  const explicit=buildStructure('road',line,{sidewalk:'none'})
  try{
    assert.deepEqual(explicit.plan.parts,base.plan.parts)
    assert.deepEqual(explicit.plan.surfaces,base.plan.surfaces)
    assert.deepEqual(explicit.stats,base.stats)
    assert.equal(base.plan.sidewalks,undefined)
    near(base.plan.road.overallWidth,4.79)
  }finally{base.dispose();explicit.dispose()}
  for(const options of [
    {sidewalk:'center'}, {sidewalk:'both',sidewalkPattern:'basket'},
    {sidewalk:'right',sidewalkWidth:.99}, {sidewalk:'left',sidewalkWidth:4.01},
    {profile:'country',sidewalk:'right'}, {profile:'path',sidewalkPattern:'slabs'}
  ])assert.throws(()=>buildStructure('road',line,options))
})

test('one-sided bounds use signed offsets while connectors retain the lane recipe',()=>{
  const left=buildStructure('road',line,{width:3.2,gutterWidth:.25,sidewalk:'left',sidewalkWidth:1.6})
  const both=buildStructure('road',line,{width:3.2,gutterWidth:.25,sidewalk:'both',sidewalkWidth:1.6})
  try{
    const {road}=left.plan
    near(road.sidewalkBounds.left.innerOffset,-2.005)
    near(road.sidewalkBounds.left.outerOffset,-3.605)
    near(road.overallWidth,5.93)
    near(road.safetyWidth,7.21)
    assert.deepEqual(roles(left).has('shoulder'),true)
    assert.deepEqual(left.plan.sidewalks.map(side=>side.side),['left'])
    assert.equal(left.plan.connectors[0].width,3.2)
    assert.deepEqual(left.plan.connectors[0].road.sidewalk,'left')
    assert.equal('safetyWidth' in left.plan.connectors[0].road,false)
    assert.equal('sidewalkBounds' in left.plan.connectors[0].road,false)
    near(both.plan.road.overallWidth,7.21)
    assert.equal(roles(both).has('shoulder'),false)
    assert.deepEqual(both.plan.sidewalks.map(side=>side.side),['left','right'])
  }finally{left.dispose();both.dispose()}
})

test('bond pavers and square slabs follow the surveyed curve in full and low detail',()=>{
  const ground=(x,z)=>.115*x+.065*z+.018*Math.sin(x*.9)
  for(const pattern of ['bond','slabs']){
    const options={sidewalk:'both',sidewalkPattern:pattern,sidewalkWidth:1.8,
      crossfall:.06,maxGrade:.2,seed:51}
    const full=buildStructure('road',arc,{...options,detail:'full'},ground)
    const low=buildStructure('road',arc,{...options,detail:'low'},ground)
    const walk=createWalkSurface(ground)
    try{
      assert.deepEqual(low.plan.surfaces,full.plan.surfaces)
      assert.deepEqual(low.plan.connectors,full.plan.connectors)
      assert.deepEqual(low.plan.parts.map(part=>part.id),full.plan.parts.map(part=>part.id))
      assert.ok(low.stats.triangles<full.stats.triangles)
      assert.deepEqual(full.plan.sidewalks.map(side=>side.pattern),[pattern,pattern])
      walk.add('street',full.plan)
      for(const side of full.plan.sidewalks){
        const surfaces=full.plan.surfaces.filter(surface=>surface.id===side.partId
          ||surface.id===side.jointPartId)
        assert.ok(surfaces.length>side.tileCount)
        const bedId=side.beddingId
        for(const surface of [surfaces[1],surfaces[Math.floor(surfaces.length/2)],surfaces.at(-1)]){
          const p=center(surface.points),floor=walk.sample(p.x,p.z)
          assert.equal(floor.role,'sidewalk')
          assert.equal(floor.partId,surface.id)
          const hit=rayFloor(full,p.x,p.z,p.y+2)
          assert.ok(hit)
          near(hit.point.y,floor.floorY,2e-5)
          if(surface.id===side.partId){
            const bedY=partYAt(full,bedId,p.x,p.z)
            assert.notEqual(bedY,null)
            near(bedY,floor.floorY-side.thickness,3e-4)
          }else near(floor.floorY,p.y,2e-5)
        }
        for(const surface of surfaces)for(const p of surface.points)
          assert.ok(p.y>=ground(p.x,p.z)+.02-1e-5)
      }
      for(let i=1;i<full.plan.road.sections.length;i++){
        const a=full.plan.road.sections[i-1],b=full.plan.road.sections[i]
        assert.ok(Math.abs(b.center.y-a.center.y)<=full.plan.road.maxGrade*(b.station-a.station)+1e-7)
      }
    }finally{full.dispose();low.dispose()}
  }
})

test('a millimetre remainder cannot leave an open strip at a road end or the outside edge',()=>{
  for(const detail of ['full','low'])for(const side of ['left','right'])for(const pattern of ['bond','slabs']){
    const length=4.803, sidewalkWidth=1.803
    const model=buildStructure('road',[{x:0,z:0},{x:length,z:0}],{sidewalk:side,sidewalkWidth,
      sidewalkPattern:pattern,detail,crossings:[{side,at:2.4}]})
    try{
      const s=model.plan.sidewalks[0],sign=Math.sign(s.outerOffset)
      const floor=createWalkSurface()
      floor.add('curb',model.plan)
      model.group.updateMatrixWorld(true)
      const edge=s.outerOffset
      for(const x of [.001,.2,.3,.92,2.4,3.54,length-.001]){
        const z=edge-.001*sign,hit=floor.sample(x,z)
        assert.equal(hit.role,'sidewalk',detail+' '+side+' '+pattern+' '+x)
        near(rayFloor(model,x,z).point.y,hit.floorY)
        const ray=new Raycaster(new Vector3(x,hit.floorY-s.thickness/2,edge+.3*sign),
          new Vector3(0,0,-sign),0,.31)
        const outer=ray.intersectObject(model.group,true)[0]
        near(outer.distance,.3)
        assert.ok(sign*outer.face.normal.z>.999)
      }
      for(let d=.001;d<s.width;d+=.013){
        const z=s.innerOffset+d*sign
        const hit=floor.sample(length-.001,z)
        assert.equal(hit.role,'sidewalk')
        const ray=new Raycaster(new Vector3(length+.2,hit.floorY-.055,z),new Vector3(-1,0,0))
        near(ray.intersectObject(model.group,true)[0].distance,.2)
      }
    }finally{model.dispose()}
  }
})

test('turning off a sidewalk keeps the tactile panel seated against each shoulder',()=>{
  for(const side of ['left','right']){
    const model=buildStructure('road',line,{crossings:[{side,at:7}],shoulderWidth:.6})
    try{
      model.group.updateMatrixWorld(true)
      const sign=side==='right'?1:-1,z=sign*model.plan.road.rightExtent
      const floor=createWalkSurface()
      floor.add('road',model.plan)
      const y=floor.sample(0,z-sign*.01).floorY
      const ray=new Raycaster(new Vector3(0,y-.045,z+sign*.2),new Vector3(0,0,-sign))
      near(ray.intersectObject(model.group,true)[0].distance,.2)
    }finally{model.dispose()}
  }
})
test('tactile ramps meet the kerb, clear the paver field, and stay above a sloped site in both directions',()=>{
  const ground=(x,z)=>.12*x+.055*z+.012*Math.sin(x)
  for(const reverse of [false,true])for(const side of ['left','right']){
    const points=reverse?[...line].reverse():line
    const other=side==='right'?'left':'right'
    const model=buildStructure('road',points,{sidewalk:side,sidewalkPattern:'bond',sidewalkWidth:1.65,
      crossfall:.055,inlets:[{at:3.8,side:other}],crossings:[{at:8,side}],seed:92},ground)
    const walk=createWalkSurface(ground)
    try{
      walk.add('street',model.plan)
      assert.ok(roles(model).has('drain-frame'))
      assert.ok(roles(model).has('drain-grate'))
      const tactile=model.plan.parts.find(part=>part.role==='crossing-tactile')
      assert.ok(tactile)
      near(tactile.bumpWidth,.32)
      assert.equal(tactile.bumpRows,3)
      const feature=model.plan.streetDetails.crossings[0]
      const section=model.plan.road.sections.find(row=>Math.abs(row.station-feature.at)<1e-8)
      assert.ok(section)
      const bounds=model.plan.road.sidewalkBounds[side]
      const sign=side==='right'?1:-1
      const d=bounds.outerOffset-sign*.01
      const x=section.center.x+section.across.x*d,z=section.center.z+section.across.z*d
      const expected=section.center.y-model.plan.road.width*model.plan.road.crossfall/2-.008
        -.02*(model.plan.road.sidewalkWidth-.01)
      const floor=walk.sample(x,z)
      assert.equal(floor.role,'sidewalk')
      assert.equal(floor.partId,tactile.id)
      near(floor.floorY,expected,2e-5)
      assert.ok(floor.floorY>=ground(x,z)+.02-1e-5)
      const ray=rayFloor(model,x,z,section.center.y+3)
      assert.ok(ray)
      near(ray.point.y,expected,2e-5)

      const tactileStart=feature.at-feature.tactileLength/2
      const tactileEnd=feature.at+feature.tactileLength/2
      const ids=new Set(model.plan.sidewalks.filter(item=>item.side===side)
        .flatMap(item=>[item.partId,item.jointPartId]))
      for(const surface of model.plan.surfaces.filter(value=>ids.has(value.id))){
        const stations=surface.points.map(p=>reverse?points[0].x-p.x:p.x-points[0].x)
        const offsets=surface.points.map(p=>(p.z-section.center.z)*section.across.z)
        const s0=Math.min(...stations),s1=Math.max(...stations)
        const d0=Math.min(...offsets),d1=Math.max(...offsets)
        assert.ok(!(Math.min(s1,tactileEnd)-Math.max(s0,tactileStart)>1e-6
          &&Math.min(d1,Math.max(bounds.innerOffset,bounds.outerOffset))
            -Math.max(d0,Math.min(bounds.innerOffset,bounds.outerOffset))>1e-6))
      }
    }finally{model.dispose()}
  }
})
