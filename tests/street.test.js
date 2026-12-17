import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { buildStructure, createWalkSurface } from 'konstruktjs'
import { buildRoad } from '../src/paths/road.js'

const line = [{ x: -7, z: 0 }, { x: 7, z: 0 }]
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`)
const roles = model => new Set(model.plan.parts.map(part => part.role))

function hitAt(model, station, offset) {
  const ray = new Raycaster(new Vector3(-7 + station, 2, offset), new Vector3(0, -1, 0))
  return ray.intersectObject(model.group, true)[0]
}

test('street details are optional and empty arrays preserve the base road', () => {
  const base = buildStructure('road', line)
  const empty = buildStructure('road', line, { inlets: [], crossings: [] })
  try {
    assert.equal(base.plan.streetDetails, undefined)
    assert.equal(empty.plan.streetDetails, undefined)
    assert.deepEqual(empty.plan.parts, base.plan.parts)
    assert.deepEqual(empty.plan.surfaces, base.plan.surfaces)
    assert.deepEqual(empty.stats, base.stats)
  } finally {
    base.dispose()
    empty.dispose()
  }
})

test('a recessed inlet cuts a real opening and retains its full measured sump footprint', () => {
  const model = buildStructure('road', line, { inlets: [{ at: 6.2, side: 'right' }] })
  const walk = createWalkSurface()
  model.group.updateMatrixWorld(true)
  try {
    assert.ok(roles(model).has('drain-frame'))
    assert.ok(roles(model).has('drain-grate'))
    assert.ok(roles(model).has('drain-sump'))
    const inlet = model.plan.streetDetails.inlets[0]
    assert.equal(inlet.length, .72)
    assert.equal(inlet.bottom.length > 0, true)
    const bottomPoints = inlet.bottom.flat()
    assert.ok(bottomPoints.every(p => [p.x, p.y, p.z].every(Number.isFinite)))
    near(Math.min(...bottomPoints.map(p => p.x)), -1.16)
    near(Math.max(...bottomPoints.map(p => p.x)), -.44)
    near(Math.min(...bottomPoints.map(p => p.z)), 1.64)
    near(Math.max(...bottomPoints.map(p => p.z)), 1.92)
    for (const quad of inlet.bottom) {
      assert.equal(quad.length, 4)
      const [a, b, c, d] = quad
      const area = Math.abs((b.z - a.z) * (d.x - a.x) - (b.x - a.x) * (d.z - a.z))
      assert.ok(area > 1e-8)
    }

    walk.add('street', model.plan)
    const barStation = 5.84 + .025 + 3.5 * ((.72 - .05) / 8)
    const grate = hitAt(model, barStation, 1.81)
    const grateFloor = walk.sample(-7 + barStation, 1.81)
    assert.equal(grate.object.name, 'metal')
    assert.equal(grateFloor.role, 'drain-cover')
    assert.equal(grateFloor.partId, 'drain-grate-0')
    near(grate.point.y, grateFloor.floorY, 1e-5)
    assert.ok(grate.face.normal.y > .9)

    const opening = hitAt(model, 6.2, 1.81)
    assert.equal(opening.object.name, 'stone')
    assert.ok(grateFloor.floorY - opening.point.y > .05)
  } finally {
    model.dispose()
  }
})

test('a long inlet has clear inner walls between the frame and the sump in both road directions',()=>{
  for(const detail of ['full','low'])for(const side of ['left','right']){
    const m=buildStructure('road',[{x:-.95,z:0},{x:.95,z:0}],{
      profile:'street',detail,width:1.6,gutterWidth:.14,shoulderWidth:.48,blockLength:.4,
      inlets:[{at:.95,length:1.46,side}]
    })
    try{
      m.group.updateMatrixWorld(true)
      const {inlets:[feature]}=m.plan.streetDetails
      const frame=m.plan.parts.find(p=>p.role==='drain-frame')
      const p=new Vector3(0,feature.bottom[0][0].y+.032,side==='left'?-.84:.84)
      for(const dir of [1,-1]){
        const ray=new Raycaster(p,new Vector3(dir,0,0))
        const hit=ray.intersectObject(m.group,true)[0]
        assert.ok(hit)
        near(hit.distance,.708)
        assert.ok(hit.faceIndex>=frame.triangleStart&&hit.faceIndex<frame.triangleStart+frame.triangleCount)
        assert.ok(hit.face.normal.x*dir<-.999)
      }
    }finally{m.dispose()}
  }
})

test('inlet order cannot alter the surveyed section centres on a bend',()=>{
  const points=[{x:0,z:0},{x:2,z:.42},{x:5,z:.7},{x:8,z:.17}]
  const inlets=[{side:'left',at:1.31},{side:'right',at:7.15,length:1.24},{side:'left',at:5.7,length:.95}]
  const a=buildStructure('road',points,{inlets},x=>.08*x)
  const b=buildStructure('road',points,{inlets:[...inlets].reverse()},x=>.08*x)
  try{
    assert.deepEqual(a.plan.road.sections,b.plan.road.sections)
    for(let i=1;i<a.plan.road.sections.length;i++)
      assert.ok(a.plan.road.sections[i].station>a.plan.road.sections[i-1].station)
  }finally{a.dispose();b.dispose()}
})

test('a curb crossing lowers only the selected side and replaces the shoulder patch with tactile paving', () => {
  const model = buildStructure('road', line, { crossings: [{ at: 8, side: 'right', width: 1.4 }] })
  const walk = createWalkSurface()
  model.group.updateMatrixWorld(true)
  try {
    const transition = model.plan.parts.filter(part => part.role === 'crossing-transition')
    assert.ok(transition.length > 0)
    assert.ok(model.plan.surfaces.some(surface => surface.role === 'crossing-transition'
      && transition.some(part => part.id === surface.id)))

    const lowered = hitAt(model, 8, 1.9975)
    const ordinary = hitAt(model, 10, 1.9975)
    assert.ok(lowered.face.normal.y > .9)
    assert.ok(lowered.point.y < ordinary.point.y - .1)

    walk.add('street', model.plan)
    const bump = hitAt(model, 8, 2.235)
    const tactileFloor = walk.sample(1, 2.235)
    assert.equal(tactileFloor.partId, 'crossing-tactile-0')
    near(bump.point.y, tactileFloor.floorY + .009, 1e-5)
    assert.ok(bump.face.normal.y > .99)

    const betweenBumps = hitAt(model, 8, 2.28)
    const padFloor = walk.sample(1, 2.28)
    assert.equal(padFloor.partId, 'crossing-tactile-0')
    near(betweenBumps.point.y, padFloor.floorY, 1e-5)
  } finally {
    model.dispose()
  }
})

test('full and low street details keep survey surfaces, part IDs, and collision geometry aligned on bends', () => {
  const arc = [-1, -.5, 0, .5, 1].map(t => ({ x: t * 7, z: 1.55 * (t * t - .5) }))
  const ground = (x, z) => .04 * x + .025 * z + .018 * Math.sin(x)
  const options = { seed: 33,
    inlets: [{ at: 4.5, side: 'left', length: .8 }],
    crossings: [{ at: 10, side: 'right', width: 1.3 }] }
  const full = buildStructure('road', arc, { ...options, detail: 'full' }, ground)
  const low = buildStructure('road', arc, { ...options, detail: 'low' }, ground)
  try {
    assert.deepEqual(low.plan.surfaces, full.plan.surfaces)
    assert.deepEqual(low.plan.connectors, full.plan.connectors)
    assert.deepEqual(low.plan.parts.map(part => part.id), full.plan.parts.map(part => part.id))
    assert.ok(low.stats.triangles < full.stats.triangles)
    assert.ok(low.plan.streetDetails.inlets[0].bottom.length > 0)
    assert.ok(low.plan.streetDetails.crossings.length === 1)
  } finally {
    full.dispose()
    low.dispose()
  }
})

test('street-detail options reject incompatible profiles, unsafe dimensions, and overlapping openings', () => {
  const invalid = [
    [{ profile: 'country', inlets: [{ at: 6, side: 'right' }] }, /profile street/],
    [{ profile: 'path', crossings: [{ at: 8, side: 'right' }] }, /profile street/],
    [{ inlets: [{ at: 6, side: 'center' }] }, /left or right/],
    [{ inlets: [{ at: 6, side: 'right', length: .2 }] }, /inlet length/],
    [{ profile: 'street', gutterWidth: .1, inlets: [{ at: 6, side: 'right' }] }, /gutter width/],
    [{ profile: 'street', shoulderWidth: .19, crossings: [{ at: 8, side: 'right' }] }, /shoulder width/],
    [{ crossings: [{ at: 8, side: 'right', width: 4.1 }] }, /crossing width/],
    [{ crossings: [{ at: .9, side: 'right' }] }, /road ends/],
    [{ inlets: [{ at: 6, side: 'right' }, { at: 6.5, side: 'right' }] }, /separated/],
    [{ inlets: [{ at: 6, side: 'right' }], crossings: [{ at: 6.8, side: 'right' }] }, /separated/]
  ]
  for (const [options, pattern] of invalid)
    assert.throws(() => buildStructure('road', line, options), pattern)
  assert.throws(() => buildRoad('roadJunction', line, { crossings: [] }), /profile street/)
})
