import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, Raycaster, Vector3 } from 'three'
import { axisLimits, buildStructure, describePlacement, prepareStructure } from 'konstruktjs'

const close = (x,y,eps=1e-6) => assert.ok(Math.abs(x-y)<eps, x+' differs from '+y)
const field = (x,z) => .18*x-.079*z+.04*Math.cos(2.4*z)
const axis = [{x:2,z:-1},{x:8.4,z:3.8}]
const vector = p => new Vector3(p.x,p.y,p.z)
const wet = p => ['tread','ledge','floor'].includes(p.role)

test('The survey partitions the whole waterline and matches actual wet geometry', () => {
  for (const entry of ['wide','ledge','corner','none']) {
    for (const floor of ['flat','slope']) {
      const m = buildStructure('pool',axis,{width:3.6,entry,floor,depth:1.75,shallowDepth:1},field)
      const {waterline, pool, surfaces} = m.plan
      const tile = m.group.getObjectByName('tile')
      const [a,b,c,d] = waterline.map(vector)
      assert.deepEqual(waterline,surfaces.find(s=>s.role==='waterline').points)
      close(a.distanceTo(b),8)
      close(c.distanceTo(d),8)
      close(a.distanceTo(d),3.6)
      close((a.x+d.x)/2,axis[0].x)
      close((a.z+d.z)/2,axis[0].z)
      assert.ok(waterline.every(p=>p.y===pool.waterY))
      let area=0, volume=0
      const patches = surfaces.filter(wet)
      for (const {points} of patches) {
        const [p,q,,s] = points.map(vector)
        const width = Math.hypot(s.x-p.x,s.z-p.z)
        const length = Math.hypot(q.x-p.x,q.z-p.z)
        area += width*length
        volume += width*length*(pool.waterY-(p.y+q.y)/2)
        for (const fraction of [.09,.51,.91]) {
          const point=p.clone().lerp(q,fraction).addScaledVector(s.clone().sub(p),.36)
          const origin=point.clone()
          origin.y=pool.waterY
          const hit=new Raycaster(origin,new Vector3(0,-1,0)).intersectObject(tile)[0]
          assert.ok(hit && hit.face.normal.y>0)
          close(hit.point.y,point.y,3e-6)
        }
      }
      close(area,8*3.6)
      close(pool.area,area)
      close(volume,pool.volume)
      close(pool.depth,1.75)
      close(pool.shallowDepth,floor==='flat'?1.75:1)
      if (entry==='none') close(volume,area*(pool.depth+pool.shallowDepth)/2)
      else {
        const treads=patches.filter(p=>p.role!=='floor')
        assert.equal(treads.length,pool.stepCount)
        assert.equal(treads[0].role,entry==='ledge'?'ledge':'tread')
        assert.ok(treads.every(({points},i)=>points[0].y<(i?treads[i-1].points[0].y:pool.waterY)))
        assert.ok(treads.at(-1).points[0].y>pool.waterY-pool.shallowDepth)
        assert.equal(patches.some(p=>p.role==='floor' && Math.abs(p.points[0].x-a.x)<1e-8),entry==='corner')
      }
      const moved=describePlacement(m.plan,new Matrix4().makeTranslation(3,2,-1))
      close(moved.waterline[0].y,pool.waterY+2)
      assert.equal(moved.surfaces.filter(wet).length,patches.length)
      m.dispose()
    }
  }
})

test('Rim, structural base and support samples bear on a rotated, uneven site',()=>{
  const m=buildStructure('pool',axis,{copingWidth:.4},field)
  const {pool,footings,parts,surfaces}=m.plan
  assert.ok(footings.length>=8)
  for(const {position:p,embed} of footings) {
    close(p.y,field(p.x,p.z))
    close(p.y-embed,pool.foundationY)
    assert.ok(embed>0 && pool.rimY>p.y)
  }
  close(m.bounds.min.y,pool.foundationY)
  close(m.bounds.max.y,pool.rimY)
  close(pool.rimY-pool.waterY,.125)
  const coping=parts.filter(p=>p.role==='coping')
  assert.equal(coping.length,surfaces.filter(s=>s.role==='coping').length)
  assert.ok(coping.every(s=>s.bounds.max.y===pool.rimY))
  assert.ok(parts.some(p=>p.role==='shell-wall' && Math.abs(p.bounds.max.y-coping[0].bounds.min.y)<1e-7))
  const deep=pool.waterY-pool.depth
  assert.ok(pool.foundationY<deep && surfaces.some(s=>s.role==='floor' && s.points.some(p=>Math.abs(p.y-deep)<1e-7)))
  const drain=parts.find(p=>p.role==='drain')
  const [shallowEdge,deepEdge,,corner]=surfaces.filter(s=>s.role==='floor').at(-1).points.map(vector)
  const along=deepEdge.clone().sub(shallowEdge).normalize()
  const across=corner.clone().sub(shallowEdge).normalize()
  const normal=across.cross(along).normalize()
  close(vector(drain.from).sub(deepEdge).dot(normal),0)
  close(vector(drain.to).sub(vector(drain.from)).normalize().dot(normal),1)
  m.dispose()
})

test('All finishes have metric repeat maps in both detail levels and release the owned map',()=>{
  for(const finish of ['mosaic','sand','basalt','terracotta']) {
    const build=detail=>buildStructure('pool',axis,{detail,finish,entry:'ledge'},field)
    const full=build('full'), low=build('low')
    assert.deepEqual(full.plan.pool,low.plan.pool)
    assert.deepEqual(full.plan.surfaces.filter(wet),low.plan.surfaces.filter(wet))
    assert.ok(full.stats.batches<=5 && low.stats.triangles<full.stats.triangles)
    for (const m of [full,low]){
      const {geometry,material}=m.group.getObjectByName('tile')
      assert.ok(material.map.isDataTexture && material.map.repeat.x>0)
      assert.ok(material.map.image.data instanceof Uint8Array)
      assert.ok(geometry.attributes.uv.array.every(Number.isFinite))
      let releases=0
      material.map.addEventListener('dispose',()=>releases++)
      m.dispose()
      m.dispose()
      assert.equal(releases,1)
    }
  }
})

test('Short, deep pools retain a usable bed and reject ambiguous input',()=>{
  assert.deepEqual(axisLimits('pool'),[4,25])
  const m=buildStructure('pool',[{x:-2,z:0},{x:2,z:0}],{entry:'ledge',width:2,depth:2.6,floor:'flat'})
  assert.ok(m.plan.pool.entryLength<2.7)
  assert.ok(m.plan.pool.volume>0 && m.plan.pool.volume<4*2*2.6)
  m.dispose()
  for (const o of [{entry:'unknown'},{floor:'deep'},{finish:'fakes'},{stone:'bad'},{cover:'invalid'},
    {copingWidth:'wide'},{shallowDepth:null}]) assert.throws(()=>buildStructure('pool',axis,o))
  assert.throws(()=>buildStructure('pool',[...axis,{x:2,z:4}]),/two distinct/)
  assert.throws(()=>buildStructure('pool',[axis[0],{x:3,z:-1}]),/axis/)
})

test('A remote site preserves bevels, member bounds and UVs when placed back at the origin',()=>{
  const delta=new Vector3(90000,70000,-80000)
  const points=axis.map(({x,z})=>({x:x+delta.x,z:z+delta.z}))
  const options={entry:'corner',finish:'mosaic'}
  const near=buildStructure('pool',axis,options)
  const far=buildStructure('pool',points,options,()=>delta.y)
  const p=new Vector3(),u=new Vector3(),v=new Vector3(),normal=new Vector3()
  for(const mesh of far.group.children) {
    const ref=near.group.getObjectByName(mesh.name)
    assert.equal(ref.position.length(),0)
    assert.ok(mesh.position.distanceTo(delta)<20)
    const {index,attributes}=mesh.geometry
    const {position,uv}=attributes
    const local=ref.geometry.attributes.uv.array
    assert.ok(uv.array.every((value,i)=>Math.abs(value-local[i])<3e-6))
    for (const part of far.plan.parts.filter(part=>part.material===mesh.name)) {
      const bounds=new Box3()
      for (let j=3*part.triangleStart;j<3*(part.triangleStart+part.triangleCount);j+=3) {
        p.fromBufferAttribute(position,index.getX(j))
        u.fromBufferAttribute(position,index.getX(j+1))
        v.fromBufferAttribute(position,index.getX(j+2))
        bounds.expandByPoint(p).expandByPoint(u).expandByPoint(v)
        normal.fromBufferAttribute(attributes.normal,index.getX(j))
        assert.ok(u.sub(p).cross(v.sub(p)).dot(normal)>1e-10,part.id)
      }
      bounds.translate(mesh.position)
      for(const key of ['min','max']) close(bounds[key].distanceTo(vector(part.bounds[key])),0,2e-6)
    }
  }
  const prototype=prepareStructure('pool',points,options,()=>delta.y)
  const batch=prototype.instantiate([{id:'pool',matrix:new Matrix4().makeTranslation(-delta.x,-delta.y,-delta.z)}])
  const placed=batch.describe(0)
  close(vector(placed.waterline[0]).distanceTo(vector(near.plan.waterline[0])),0)
  for(const key of ['min','max']) close(batch.bounds[key].distanceTo(near.bounds[key]),0,3e-6)
  batch.dispose()
  prototype.dispose()
  near.dispose()
  far.dispose()
})
