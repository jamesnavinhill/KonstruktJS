import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { buildStructure, prepareStructure } from 'konstruktjs'
import { build as buildVines } from '../src/homestead/vines.js'
import { build as buildTimber } from '../src/timber/index.js'

const near = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)
const line8 = [{ x: -4, z: 0 }, { x: 4, z: 0 }]
const line31 = [{ x: -1.55, z: 0 }, { x: 1.55, z: 0 }]

function verifyGeometry({ group }) {
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()
  assert.ok(group.children.length > 0)
  for (const { geometry, material } of group.children) {
    for (const attribute of Object.values(geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite))
    }
    const position = geometry.attributes.position, normal = geometry.attributes.normal, indices = geometry.index.array
    for (let i = 0; i < indices.length; i += 3) {
      a.fromBufferAttribute(position, indices[i])
      b.fromBufferAttribute(position, indices[i + 1]).sub(a)
      c.fromBufferAttribute(position, indices[i + 2]).sub(a)
      n.fromBufferAttribute(normal, indices[i])
      assert.ok(b.cross(c).dot(n) > 1e-10, 'mesh contains a collapsed or reversed face')
    }
    geometry.dispose()
    material.dispose()
  }
}

test('wall trellis uses explicit row heights and row sags beyond the legacy height limit', () => {
  const options = { mount: 'wall', side: 'right', standOff: .19,
    rowHeights: [.83, 3.02, 5.24], rowSags: [0, .025, .06] }
  const fullBuild = buildVines('wireTrellis', line8, options, () => .31)
  const lowBuild = buildVines('wireTrellis', line8, { ...options, detail: 'low' }, () => .31)
  verifyGeometry(fullBuild)
  verifyGeometry(lowBuild)
  const full = fullBuild.plan, low = lowBuild.plan
  assert.equal(full.guides.length, 3)
  assert.deepEqual(full.guides.map(guide => guide.rowHeight), options.rowHeights)
  assert.deepEqual(full.guides.map(guide => guide.sag), options.rowSags)
  assert.ok(full.guides[2].points.some(point => point.y > 5.5), 'the third row clears the former 3.2 m clamp')
  assert.equal(full.wallAnchors.length, full.fasteners.length * 2)
  const wallPlates = new Map(full.parts.filter(part => part.role === 'wall-plate').map(part => [part.id, part]))
  const anchorsPerRow = full.fasteners.length / options.rowHeights.length
  for (let station = 0; station < anchorsPerRow; station++) for (let row = 1; row < options.rowHeights.length; row++) {
    const lower = wallPlates.get(full.fasteners[(row - 1) * anchorsPerRow + station].hostId)
    const upper = wallPlates.get(full.fasteners[row * anchorsPerRow + station].hostId)
    assert.ok(upper.bounds.min.y > lower.bounds.max.y, 'adjacent wall plates keep vertical clearance')
  }
  for (const fastener of full.fasteners) {
    near(fastener.position.y, .31 + fastener.rowHeight)
    assert.ok(full.parts.some(part => part.id === fastener.hostId && part.role === 'wall-plate'))
  }
  for (const key of ['guides', 'fasteners', 'wallAnchors']) assert.deepEqual(low[key], full[key])
  assert.throws(() => buildVines('wireTrellis', line8, { ...options, rowHeights: [3, 2, 5] }), RangeError)
  assert.throws(() => buildVines('wireTrellis', line8, { ...options, rowHeights: [.83, .87, 5.24] }), RangeError)
  assert.throws(() => buildVines('wireTrellis', line8, { ...options, rowSags: [0, .02] }), RangeError)
  const holes = [.83, , 5.24]
  assert.throws(() => buildVines('wireTrellis', line8, { ...options, rowHeights: holes }), RangeError)
  assert.throws(() => buildVines('wireTrellis', line8, { ...options, rowSags: [0, , .06] }), RangeError)
})

test('sideRows zero removes only the arbor flank wires and all their attachments', () => {
  const result = buildVines('vineArbor', line8, {
    width: 1.4, height: 2.446, bay: 8 / 3, postWidth: .12, rows: 3,
    sideRows: 0, overhang: .18
  })
  const { plan } = result
  assert.equal(plan.guides.filter(guide => guide.location === 'canopy').length, 3)
  assert.equal(plan.guides.filter(guide => guide.location === 'left' || guide.location === 'right').length, 0)
  assert.ok(plan.fasteners.every(fastener => fastener.location === 'canopy'))
  assert.ok(plan.parts.some(part => part.role === 'upright'))
  assert.ok(plan.parts.some(part => part.role === 'post-shoe'))
  assert.ok(plan.parts.some(part => part.role === 'post-pin'))
  assert.ok(plan.parts.some(part => part.role === 'knee-brace'))
  assert.ok(plan.parts.some(part => part.role === 'lintel'))
  const endPosts = plan.parts.filter(part => part.role === 'upright')
  const carriers = plan.parts.filter(part => part.role === 'carrier')
  const leftPost = endPosts.find(part => part.from.x < -3.9)
  const rightPost = endPosts.find(part => part.from.x > 3.9)
  assert.ok(carriers.filter(part => part.bounds.min.x < -3.9).every(part => part.bounds.min.x <= leftPost.bounds.min.x - .019))
  assert.ok(carriers.filter(part => part.bounds.max.x > 3.9).every(part => part.bounds.max.x >= rightPost.bounds.max.x + .019))
  assert.equal(plan.sideRows, 0)
  assert.equal(plan.overhang, .18)
  const lintels = plan.parts.filter(part => part.role === 'lintel')
  assert.ok(lintels.every(part => part.length <= 2.20))
  assert.ok(lintels.every(part => part.bounds.max.z - part.bounds.min.z <= 2.20))
})

test('supportWidth places post axes independently from clear opening and eaves', () => {
  const arbor = buildVines('vineArbor', line31, {
    width: 1.16, supportWidth: 1.16, postWidth: .12, bay: 3.1, rows: 3, sideRows: 0
  }).plan
  assert.equal(arbor.passages.length, 2)
  for (const passage of arbor.passages) near(passage.width, 1.04)
  near(arbor.clearWidth, 1.04)
  const arborPosts = arbor.parts.filter(part => part.role === 'upright')
  assert.equal(arborPosts.length, 4)
  for (const post of arborPosts) near(Math.abs(post.from.z), .58)
  const arborLintels = arbor.parts.filter(part => part.role === 'lintel')
  const arborCanopy = arbor.fasteners.filter(fastener => fastener.location === 'canopy')
  assert.ok(arborCanopy.every(fastener => Math.abs(fastener.position.z) <= .52 + 1e-5))
  assert.ok(arborLintels.every(lintel => arborCanopy.every(fastener =>
    Math.abs(fastener.position.z) <= lintel.bounds.max.z && Math.abs(fastener.position.z) >= lintel.bounds.min.z)))

  const pergola = buildTimber('pergola', line31, { supportWidth: 1.16, postWidth: .12, bay: 3.1 }).plan
  assert.equal(pergola.frame.supportAxes.length, 2)
  for (const frame of pergola.frame.supportAxes) {
    near(Math.abs(frame.left.z), .58)
    near(Math.abs(frame.right.z), .58)
  }
  near(pergola.frame.settings.breiteM, 2.2)
  near(pergola.frame.clearWidthM, 1.04)
  near(pergola.frame.eavesWidthM, 2.68)
})

test('closed arbor carriers keep their shared seam without open-end extensions', () => {
  const ring = Array.from({ length: 65 }, (_, i) => ({
    x: 4 * Math.cos(i * Math.PI / 32), z: 4 * Math.sin(i * Math.PI / 32)
  }))
  const { plan } = buildVines('vineArbor', ring, { width: 1.4, postWidth: .12, rows: 3, sideRows: 0, overhang: .18 })
  assert.equal(plan.closed, true)
  const posts = plan.parts.filter(part => part.role === 'upright')
  const carriers = plan.parts.filter(part => part.role === 'carrier')
  for (const carrier of carriers) for (const endpoint of [carrier.from, carrier.to]) {
    assert.ok(posts.some(post => Math.hypot(post.from.x - endpoint.x, post.from.z - endpoint.z) < 1e-5))
  }
})

test('wall mounted arbor has pier brackets, ledgers and rafters but no uprights or foundations', () => {
  const wallPath = [{ x: 0, z: 0 }, { x: 5, z: 0 }]
  const options = { mount: 'wall', projection: .84, mountHeight: 2.55, bracketStations: [.22, 2.4, 4.78], rows: 4 }
  const fullBuild = buildVines('vineArbor', wallPath, options)
  const lowBuild = buildVines('vineArbor', wallPath, { ...options, detail: 'low' })
  verifyGeometry(fullBuild)
  verifyGeometry(lowBuild)
  const full = fullBuild.plan, low = lowBuild.plan
  assert.equal(full.footings.length, 0)
  assert.deepEqual(full.bracketStations, options.bracketStations)
  assert.equal(full.brackets.length, options.bracketStations.length)
  assert.deepEqual(full.brackets.map(bracket => {
    const anchors = full.wallAnchors.filter(anchor => anchor.bracket === full.brackets.indexOf(bracket))
    return anchors.reduce((sum, anchor) => sum + anchor.position.x, 0) / anchors.length
  }), options.bracketStations)
  for (const role of ['wall-ledger', 'eaves-ledger', 'wall-rafter', 'wall-knee-brace', 'pier-plate', 'pier-anchor']) {
    assert.ok(full.parts.some(part => part.role === role), role)
  }
  assert.ok(full.parts.every(part => !['upright', 'stone-pad', 'post-shoe'].includes(part.role)))
  assert.equal(full.guides.length, 4)
  assert.ok(full.fasteners.every(fastener => full.parts.find(part => part.id === fastener.hostId)?.role === 'wall-rafter'))
  assert.equal(full.wallAnchors.length, full.brackets.length * 4)
  const memberById = new Map(full.parts.map(part => [part.id, part]))
  for (const bracket of full.brackets) {
    const plate = memberById.get(bracket.plateId), ledger = memberById.get(bracket.wallLedgerId)
    near(plate.bounds.min.z, 0)
    assert.ok(plate.bounds.max.z >= ledger.bounds.min.z, 'pier plate must join the wall to the ledger')
    assert.ok(bracket.anchorIds.every(id => memberById.get(id).bounds.max.z > plate.bounds.max.z),
      'pier anchors pass through the plate')
  }
  for (const key of ['guides', 'fasteners', 'wallAnchors', 'brackets', 'bracketStations']) assert.deepEqual(low[key], full[key])
  near(full.projection, .84)
  near(full.mountHeight, 2.55)
})

test('public measured frames keep their surveyed side, terrain contact and placement transforms',()=>{
  const ground=(x,z)=>1.4+.12*z
  for(const kind of ['pergola','vineArbor']){
    const proto=prepareStructure(kind,line31,{supportWidth:1.16,postWidth:.12,bay:3.1},ground)
    for(const detail of ['full','low']){
      const batch=proto.instantiate([{id:'bay',matrix:new Matrix4().makeTranslation(7,3,2)}],detail)
      const data=batch.describe(0)
      near(data.supportWidth,1.16)
      for(const s of data.supportAxes){
        near(s.left.z,2-.58);near(s.right.z,2+.58)
        near(s.left.y,3+ground(0,-.58));near(s.right.y,3+ground(0,.58))
      }
    }
    proto.dispose()
    assert.throws(()=>buildStructure(kind,line31,{supportWidth:.3}),/supportWidth/)
  }
})

test('brackets follow either wall face, preserve custom piers near nominal rafters and leave room for every eye',()=>{
  const positions=[.22,2.49,4.78]
  for(const side of ['left','right']){
    const sign=side==='left'?-1:1
    const model=buildStructure('vineArbor',[{x:0,z:0},{x:5,z:0}],
      {mount:'wall',projection:.84,mountHeight:2.55,bracketStations:positions,side,rows:4})
    const {plan}=model
    assert.equal(plan.parts.filter(p=>p.role==='wall-rafter').length,5)
    assert.deepEqual(plan.bracketStations,positions)
    assert.ok(plan.wallAnchors.every(a=>a.direction.z===sign))
    assert.ok(plan.fasteners.every(a=>a.position.z*sign>.055 && a.position.z*sign<.81))
    model.dispose()
  }
  assert.throws(()=>buildStructure('wireTrellis',line31,{rowHeights:[.8,5.24]}),/wall-mounted/)
  assert.throws(()=>buildStructure('wireTrellis',line31,{mount:'wall',rowHeights:[.8,.91],rowSags:[0,.14]}),/Separate/)
  assert.throws(()=>buildStructure('vineArbor',line31,{postWidth:.22,overhang:.09}),/overhang/)
})
