import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { approachTo, buildStructure, createRadialSite, createWalkSurface, drainAlongRoad, roadOnBridge } from 'konstruktjs'

const radius = 900
const near = (a, b, epsilon = 1e-7) =>
  assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)
const unit = value => new Vector3(value.x, value.y, value.z).normalize()

test('radial fields project exactly onto a local vertical cut', () => {
  for (const height of [0, 7.5, -12]) {
    const site = createRadialSite({
      radius,
      up: { x: 0, y: 1, z: 0 },
      forward: { x: 1, y: 0, z: 0 },
      heightAt: () => height
    })
    for (const [x, z] of [[0, 0], [24, 0], [-13, 9], [80, -35]]) {
      near(site.heightAt(x, z), Math.sqrt((radius + height) ** 2 - x ** 2 - z ** 2) - radius)
    }
  }
})

test('rotated translated frame maps normalized world directions and round-trips points', () => {
  const center = new Vector3(137, -24, 81)
  const up = unit({ x: .36, y: .8, z: -.48 })
  const forward = new Vector3(.9, -.1, .32)
  const field = direction => {
    near(Math.hypot(direction.x, direction.y, direction.z), 1, 1e-12)
    return 3 + 18 * direction.x - 7 * direction.z
  }
  const site = createRadialSite({
    radius,
    center,
    up,
    forward,
    heightAt: field
  })

  const origin = new Vector3().setFromMatrixPosition(site.localToWorld)
  near(origin.distanceTo(center.clone().addScaledVector(up, radius)), 0)
  const axes = [0, 1, 2].map(i => new Vector3().setFromMatrixColumn(site.localToWorld, i))
  for (const axis of axes) near(axis.length(), 1)
  near(axes[0].dot(axes[1]), 0)
  near(axes[1].dot(axes[2]), 0)
  near(axes[0].dot(axes[2]), 0)
  const arbitrary = new Vector3(44, 2, -27)
  near(site.toLocal(site.toWorld(arbitrary)).distanceTo(arbitrary), 0, 1e-8)

  for (const [x, z] of [[0, 0], [44, -27], [-72, 39]]) {
    const y = site.heightAt(x, z)
    const world = site.toWorld({ x, y, z })
    const restored = site.toLocal(world)
    near(restored.distanceTo(new Vector3(x, y, z)), 0, 1e-8)

    const relative = world.clone().sub(center)
    const direction = relative.clone().normalize()
    near(relative.length() - radius, field(direction), 2e-7)
    near(y, Math.sqrt((radius + field(direction)) ** 2 - x ** 2 - z ** 2) - radius, 2e-7)
  }
})

test('a water mask returns dry nulls and exact 24 m radial channel edges', () => {
  const site = createRadialSite({
    radius,
    up: { x: 0, y: 1, z: 0 },
    forward: { x: 1, y: 0, z: 0 },
    heightAt: () => 0,
    waterAt: direction => Math.abs(direction.x) <= 12 / radius ? 0 : null
  })

  near(site.waterAt(0, 0), 0)
  near(site.waterAt(12, 0), Math.sqrt(radius ** 2 - 12 ** 2) - radius)
  near(site.waterAt(-12, 0), Math.sqrt(radius ** 2 - 12 ** 2) - radius)
  assert.equal(site.waterAt(12.001, 0), null)
  assert.equal(site.waterAt(-12.001, 0), null)
  const constant = createRadialSite({
    radius, up: { x: 0, y: 1, z: 0 }, forward: { x: 1, y: 0, z: 0 },
    heightAt: () => 0, waterAt: 2
  })
  near(constant.waterAt(24, 7), Math.sqrt((radius + 2) ** 2 - 24 ** 2 - 7 ** 2) - radius)
  assert.equal(createRadialSite({ radius, up: { x: 0, y: 1, z: 0 }, forward: { x: 1, y: 0, z: 0 }, heightAt: () => 0 }).waterAt, undefined)
})

test('a masonry arch bridge clears a 24 m water band on a 900 m sphere', () => {
  const site = createRadialSite({
    radius,
    up: { x: 0, y: 1, z: 0 },
    forward: { x: 1, y: 0, z: 0 },
    heightAt: () => -2,
    waterAt: direction => Math.abs(direction.x) <= 12 / radius ? 0 : null
  })
  const bridge = buildStructure('archBridge', [{ x: -16, z: 0 }, { x: 16, z: 0 }], {
    profile: 'masonry', width: 3.7, clearRise: 1.2,
    deckRise: .1, parapet: 'none', detail: 'low'
  }, site)

  assert.equal(bridge.plan.connectors.length, 2)
  assert.ok(bridge.plan.surfaces.length > 0)
  let wetVertices = 0
  for (const surface of bridge.plan.surfaces) for (const point of surface.points) {
    const water = site.waterAt(point.x, point.z)
    if (water === null) continue
    wetVertices++
    assert.ok(point.y >= water + .45 - 1e-6, `${point.y} is below water clearance at ${point.x}`)
  }
  assert.ok(wetVertices > 0)
  near(bridge.plan.arch.clearSpan,24,1e-5)
  bridge.dispose()
})

test('raised rivers intersect the water shell before testing the bank mask', () => {
  const options = {radius, up:{x:0,y:1,z:0}, forward:{x:1,y:0,z:0},heightAt:()=>-20}
  const wet = d => Math.abs(d.x) <= 12/radius
  for (const spec of [{waterAt:5,waterMask:wet},{waterAt:d=>wet(d)?5:null}]){
    const site = createRadialSite({...options,...spec})
    near(site.waterAt(12.05,0),Math.sqrt(905**2-12.05**2)-radius)
    assert.equal(site.waterAt(12.08,0),null)
  }
  const side = createRadialSite({...options,waterAt:()=>5,waterMask:d=>d.x>0&&wet(d)})
  assert.equal(side.waterAt(0,0),null)
  near(side.waterAt(12.05,0),Math.sqrt(905**2-12.05**2)-radius)
  assert.throws(()=>createRadialSite({...options,waterMask:wet}),/waterAt/)
  assert.throws(()=>createRadialSite({...options,waterAt:5,waterMask:()=>0}).waterAt(0,0),/boolean/)
})

test('a radial bridge, external pavement and both road drains share one walk frame',()=>{
  const plot=createRadialSite({
    radius,up:{x:0,y:1,z:0},forward:{x:1,y:0,z:0},
    heightAt:d=>Math.min(1.05,-2+1.02*Math.max(0,Math.abs(d.x*radius)-11)),
    waterAt:0,waterMask:d=>Math.abs(d.x*radius)<=12
  })
  const walk=createWalkSurface(plot)
  const items=[]
  const add=(id,recipe)=>{
    const m=buildStructure(recipe.kind,recipe.points,recipe.options,plot)
    items.push(m)
    walk.add(id,m.plan)
    return m.plan
  }
  try{
    const span=add('arch',{kind:'archBridge',points:[{x:-16,z:0},{x:16,z:0}],
      options:{profile:'masonry',width:3.7,clearRise:2.2,deckRise:.09,paving:false,parapet:'balusters'}})
    near(span.arch.clearSpan,24,1e-5)
    add('deck',roadOnBridge(span))
    for (const socket of span.connectors){
      const lane=add(socket.id,approachTo('road',socket,6,{profile:'country'}))
      for (const side of ['left','right']){
        const id=socket.id+'-'+side
        const drain=add(id,drainAlongRoad(lane,side,{cover:'grate'}))
        const p=drain.drain.sections[2].center
        const grate=walk.sample(p.x,p.z)
        assert.equal(grate.id,id)
        near(grate.floorY,p.y)
      }
    }
    let feet=walk.sample(-21,0).floorY
    for(let i=-420;i<=420;i++){
      const x=i/20,hit=walk.sample(x,0,feet)
      assert.equal(hit.role,'carriageway')
      assert.equal(hit.blocked,false)
      assert.ok(Math.abs(hit.floorY-feet)<.03)
      const p=plot.toWorld({x,y:hit.floorY,z:0})
      near(plot.toLocal(p).y,hit.floorY)
      feet=hit.floorY
    }
    const swimmer=walk.sample(0,0,-2)
    assert.equal(swimmer.mode,'swim')
    assert.equal(swimmer.blocked,false)
    assert.ok(swimmer.headroom>3.3)
  }finally{for(const m of items)m.dispose()}
})

test('radial direction sampling stays continuous through a longitude seam', () => {
  const site = createRadialSite({
    radius,
    up: { x: -1, y: 0, z: 0 },
    forward: { x: 0, y: 0, z: 1 },
    heightAt: direction => 40 * direction.y
  })
  const left = site.heightAt(0, -.01)
  const seam = site.heightAt(0, 0)
  const right = site.heightAt(0, .01)
  assert.ok(Math.abs(left - seam) < .001)
  assert.ok(Math.abs(right - seam) < .001)
})

test('invalid inputs, missing intersections, and non-convergent fields are rejected', () => {
  const base = {
    radius,
    up: { x: 0, y: 1, z: 0 },
    forward: { x: 1, y: 0, z: 0 },
    heightAt: () => 0
  }
  assert.throws(() => createRadialSite({ ...base, radius: 0 }), RangeError)
  assert.throws(() => createRadialSite({ ...base, heightAt: undefined }), TypeError)
  assert.throws(() => createRadialSite({ ...base, up: { x: 0, y: 0, z: 0 } }), RangeError)
  assert.throws(() => createRadialSite({ ...base, forward: { x: 0, y: 2, z: 0 } }), RangeError)
  assert.throws(() => createRadialSite({ ...base, heightAt: () => NaN }), TypeError)
  assert.throws(() => createRadialSite({ ...base, heightAt: () => -radius }), RangeError)
  assert.throws(() => createRadialSite({ ...base, waterAt: true }), TypeError)

  const site = createRadialSite(base)
  assert.throws(() => site.heightAt(NaN, 0), TypeError)
  assert.throws(() => site.heightAt(radius + 1, 0), RangeError)
  const invalidWater = createRadialSite({ ...base, waterAt: () => Infinity })
  assert.throws(() => invalidWater.waterAt(0, 0), TypeError)

  const discontinuous = createRadialSite({
    ...base,
    heightAt: direction => direction.y > .99 ? 0 : 1000
  })
  assert.throws(() => discontinuous.heightAt(200, 0), /did not converge/)
})
