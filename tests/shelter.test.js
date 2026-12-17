import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { buildShelter } from '../src/workshop/shelter.js'

const axis = [{ x: -3.1, z: 1.6 }, { x: 4.2, z: 4.3 }]
const terrain = (x, z) => .058 * x + .036 * z + .018 * Math.sin(x * 1.2 + z * .7)
const close = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`)

function dispose(model) {
  for (const mesh of model.group.children) {
    mesh.geometry.dispose()
    mesh.material.dispose()
  }
}

function audit(model) {
  const { group, plan } = model
  assert.ok(group.children.length > 0)
  assert.equal(new Set(plan.parts.map(part => part.id)).size, plan.parts.length)
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3()
  let triangles = 0
  for (const part of plan.parts) {
    assert.ok(part.id && part.role && part.material, 'semantic part fields')
    assert.ok(part.triangleCount > 0, part.id + ' emitted triangles')
    assert.ok(Number.isFinite(part.bounds.min.x) && part.bounds.min.x <= part.bounds.max.x, part.id)
    assert.ok(Number.isFinite(part.bounds.min.y) && part.bounds.min.y <= part.bounds.max.y, part.id)
    assert.ok(Number.isFinite(part.bounds.min.z) && part.bounds.min.z <= part.bounds.max.z, part.id)
  }
  for (const mesh of group.children) {
    const { geometry, material } = mesh
    const { position, normal, color, uv } = geometry.attributes
    for (const attr of [position, normal, color, uv]) assert.ok(attr.array.every(Number.isFinite), mesh.name)
    let start = 0
    for (const part of plan.parts.filter(candidate => candidate.material === material.name)) {
      assert.equal(part.triangleStart, start, part.id + ' batch offset')
      start += part.triangleCount
    }
    assert.equal(geometry.index.count, start * 3, mesh.name + ' batch count')
    triangles += start
    for (let i = 0; i < geometry.index.count; i += 3) {
      const i0 = geometry.index.getX(i), i1 = geometry.index.getX(i + 1), i2 = geometry.index.getX(i + 2)
      p.fromBufferAttribute(position, i0)
      a.fromBufferAttribute(position, i1).sub(p)
      b.fromBufferAttribute(position, i2).sub(p)
      const face = a.clone().cross(b)
      assert.ok(face.lengthSq() > 1e-18, mesh.name + ' non-degenerate face')
      n.fromBufferAttribute(normal, i0)
        .add(new Vector3().fromBufferAttribute(normal, i1))
        .add(new Vector3().fromBufferAttribute(normal, i2))
      assert.ok(face.dot(n) > 0, mesh.name + ' winding and normals agree')
    }
  }
  for (const footing of plan.footings) {
    close(footing.position.y, terrain(footing.position.x, footing.position.z))
    const part = plan.parts.find(candidate => candidate.id === footing.id)
    assert.ok(part, footing.id + ' is a named footing')
    assert.ok(part.bounds.min.y <= footing.position.y - footing.embed + 1e-5)
    assert.ok(part.bounds.max.y >= footing.position.y - 1e-5)
  }
  return triangles
}

function roleAt(model, hit) {
  return model.plan.parts.find(part => part.material === hit.object.name
    && hit.faceIndex >= part.triangleStart && hit.faceIndex < part.triangleStart + part.triangleCount)?.role
}

function checkRoofSupports(model) {
  const [a, b] = model.plan.anchors
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length
  const rx = -dz, rz = dx
  const { shelter } = model.plan
  const halfRoofWidth = shelter.width / 2 + shelter.roof.overhang
  const supportRoles = new Set(['rafter', 'hip-rafter'])
  const roofRoles = new Set(['roof-cover', 'roof-board', 'roof-tile', 'roof-slate', 'ridge-cap', 'hip-cap', 'hip-trim', 'gable-trim'])
  const supports = model.plan.parts.filter(part => supportRoles.has(part.role))
  assert.ok(supports.length > 0)
  model.group.updateMatrixWorld(true)
  for (const support of supports) {
    const center = new Vector3(support.from.x, support.from.y, support.from.z)
      .lerp(new Vector3(support.to.x, support.to.y, support.to.z), .52)
    const across = (center.x - a.x) * rx + (center.z - a.z) * rz
    const skinY = shelter.eaveY + (shelter.crownY - shelter.eaveY)
      * (1 - Math.abs(across) / halfRoofWidth) + .025
    const origin = new Vector3(center.x, skinY + .2, center.z)
    const hit = new Raycaster(origin, new Vector3(0, -1, 0)).intersectObjects(model.group.children)[0]
    assert.ok(hit, support.id + ' should meet the roof from above')
    const role = roleAt(model, hit)
    assert.ok(roofRoles.has(role), support.id + ' is beneath a roof surface, got ' + role)
    assert.ok(hit.point.y >= skinY - .01 && hit.point.y <= skinY + .09,
      support.id + ' roof contact is measured: ' + hit.point.y + ' near ' + skinY)
  }
}

function checkRoofUnderside(model, expectedRole) {
  model.group.updateMatrixWorld(true)
  for (const part of model.plan.parts.filter(item => item.role === expectedRole)) {
    const mesh = model.group.children.find(item => item.name === part.material)
    const first = (part.triangleStart + part.topTriangles) * 3
    const points = [0, 1, 2].map(i => {
      const index = mesh.geometry.index.getX(first + i)
      return new Vector3().fromBufferAttribute(mesh.geometry.attributes.position, index).applyMatrix4(mesh.matrixWorld)
    })
    const center = points.reduce((sum, p) => sum.add(p), new Vector3()).multiplyScalar(1 / 3)
    const origin = center.clone().add(new Vector3(0, -.06, 0))
    const hit = new Raycaster(origin, new Vector3(0, 1, 0)).intersectObjects(model.group.children)[0]
    if (hit && roleAt(model, hit) === expectedRole) return
  }
  assert.fail('A physical ' + expectedRole + ' should be visible from beneath')
}

function checkHipCaps(model) {
  const [a, b] = model.plan.anchors
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length
  const rx = -dz, rz = dx
  const { shelter } = model.plan
  const overhang = shelter.roof.overhang, half = shelter.width / 2 + overhang
  const start = -overhang, end = length + overhang
  const ridgeStart = Math.min(end, start + half), ridgeEnd = Math.max(start, end - half)
  const u = .53
  for (const endIndex of [0, 1]) for (const side of [-1, 1]) {
    const eave = endIndex ? end : start, ridge = endIndex ? ridgeEnd : ridgeStart
    const station = eave + (ridge - eave) * u
    const across = side * half * (1 - u)
    const x = a.x + station * dx + across * rx, z = a.z + station * dz + across * rz
    const y = shelter.eaveY + (shelter.crownY - shelter.eaveY) * u + .2
    const hit = new Raycaster(new Vector3(x, y, z), new Vector3(0, -1, 0))
      .intersectObjects(model.group.children)[0]
    assert.ok(hit && roleAt(model, hit) === 'hip-cap',
      'hip seam ' + endIndex + '/' + side + ' is capped; first role was ' + (hit && roleAt(model, hit)))
  }
}

test('all shelter profiles build measured structure, roof and walkable paving on a slope', () => {
  for (const profile of ['cycle', 'stop', 'shed', 'market']) {
    const model = buildShelter('shelter', axis, { profile }, terrain, { meshes: [] })
    try {
      audit(model)
      const shelter = model.plan.shelter
      assert.equal(shelter.profile, profile)
      assert.equal(shelter.sections.length, shelter.bayCount + 1)
      assert.ok(shelter.sections.every(section => [section.leftFoot, section.rightFoot,
        section.leftEave, section.crown, section.rightEave].flatMap(point => [point.x, point.y, point.z].every(Number.isFinite))))
      assert.ok(model.plan.parts.some(part => part.role === 'rafter' || part.role === 'hip-rafter'))
      assert.ok(model.plan.parts.some(part => part.role === 'roof-cover'))
      assert.ok(model.plan.surfaces.length > 0)
      assert.ok(model.plan.connectors.length > 0)
      assert.equal(model.plan.shelter.entrances.length, model.plan.connectors.length)
      for (const surface of model.plan.surfaces) {
        assert.equal(surface.points.length, 4)
        for (const point of surface.points) {
          close(point.y, terrain(point.x, point.z) + model.plan.shelter.padRaise)
        }
      }
      for (const connector of model.plan.connectors)
        close(connector.position.y, terrain(connector.position.x, connector.position.z) + model.plan.shelter.padRaise)
      for (const entrance of shelter.entrances) {
        assert.ok(entrance.clearWidth > 1.5)
        assert.ok(entrance.clearHeight > 1.7)
        assert.ok(entrance.obstructionIds.length >= 2 || entrance.side === 'start' || entrance.side === 'end')
      }
      if (profile === 'market') {
        assert.equal(shelter.roof.shape, 'hipped')
        assert.ok(model.plan.parts.some(part => part.role === 'stone-plinth'))
      }
      if (profile === 'cycle') {
        assert.ok(shelter.racks.length > 0)
        assert.equal(shelter.racks.length * 2, model.plan.parts.filter(part => part.role === 'rack-anchor').length)
      }
      assert.ok(!model.plan.parts.some(part => part.role === 'bench' || part.role === 'seat'))
    } finally { dispose(model) }
  }
})

test('supports, sill height and threshold points follow the surveyed terrain', () => {
  const model = buildShelter('shelter', axis, { profile: 'shed', sideWalls: true }, terrain)
  try {
    const { shelter, parts } = model.plan
    for (const footing of model.plan.footings) {
      const post = parts.find(part => part.role === 'post' &&
        Math.abs(part.from.x - footing.position.x) < 1e-5 && Math.abs(part.from.z - footing.position.z) < 1e-5)
      assert.ok(post, 'each footing carries a measured post')
      assert.ok(post.from.y >= footing.position.y - 1e-5)
      close(post.to.y, shelter.eaveY - .15)
    }
    const boards = parts.filter(part => part.role === 'weatherboard')
    assert.ok(boards.some(part => part.wall === 'back'))
    assert.ok(boards.some(part => part.wall === 'start' || part.wall === 'end'))
    for (const opening of shelter.entrances) {
      close(opening.threshold.y, terrain(opening.threshold.x, opening.threshold.z) + shelter.padRaise)
      assert.equal(opening.corners.length, 4)
      assert.ok(opening.corners[0].y <= opening.corners[2].y)
    }
  } finally { dispose(model) }
})

test('bicycle racks are rounded, integrated and stable across detail tiers', () => {
  const full = buildShelter('shelter', axis, { profile: 'cycle', detail: 'full', seed: 70 }, terrain)
  const low = buildShelter('shelter', axis, { profile: 'cycle', detail: 'low', seed: 70 }, terrain)
  try {
    const fullTriangles = audit(full), lowTriangles = audit(low)
    assert.ok(lowTriangles < fullTriangles)
    assert.deepEqual(low.plan.parts.map(part => [part.id, part.role]), full.plan.parts.map(part => [part.id, part.role]))
    assert.deepEqual(low.plan.shelter.sections, full.plan.shelter.sections)
    assert.deepEqual(low.plan.shelter.entrances, full.plan.shelter.entrances)
    assert.deepEqual(low.plan.shelter.racks, full.plan.shelter.racks)
    assert.deepEqual(low.plan.footings, full.plan.footings)
    for (const rack of full.plan.shelter.racks) {
      assert.equal(rack.anchorIds.length, 2)
      assert.ok(rack.clearHeight > .8)
      const part = full.plan.parts.find(item => item.id === rack.id)
      assert.equal(part.role, 'bike-rack')
      assert.ok(part.length > 1.4)
    }
  } finally { dispose(full); dispose(low) }
})

test('roof shapes and bounded options reject invalid placements', () => {
  const gable = buildShelter('shelter', axis, { profile: 'market', roofShape: 'gabled', roof: 'slate' }, terrain)
  try {
    assert.equal(gable.plan.shelter.roof.shape, 'gabled')
    assert.ok(gable.plan.parts.some(part => part.role === 'ridge-beam'))
    audit(gable)
  } finally { dispose(gable) }
  assert.throws(() => buildShelter('greenhouse', axis), /kind/)
  assert.throws(() => buildShelter('shelter', [{ x: 0, z: 0 }, { x: 2, z: 0 }]), /2.4 and 18/)
  assert.throws(() => buildShelter('shelter', axis, { profile: 'pavilion' }), /profile/)
  assert.throws(() => buildShelter('shelter', axis, { width: 9 }), /width/)
  assert.throws(() => buildShelter('shelter', axis, { roof: 'green' }), /roof/)
  assert.throws(() => buildShelter('shelter', axis, { roofShape: 'shed' }), /roofShape/)
  assert.throws(() => buildShelter('shelter', axis, { height: 2.5, eaveHeight: 2.2 }), /0.35/)
  assert.throws(() => buildShelter('shelter', axis, { racks: true }), /cycle profile/)
  assert.throws(() => buildShelter('shelter', [{ x: -1, z: 0 }, { x: 1.5, z: 0 }], { profile: 'market', width: 2.45 }), /narrower/)
  assert.throws(() => buildShelter('shelter', axis, { sideWalls: 1 }), /boolean/)
  assert.throws(() => buildShelter('shelter', axis, {}, () => Number.NaN), /finite elevations/)
  assert.throws(() => buildShelter('shelter', [{ x: 0, z: 0 }, { x: 2.4, z: 0 }],
    { profile: 'shed', roofShape: 'hipped', width: 2.3 }), /0.12 m narrower/)
})

test('roof finishes form physical courses and every rafter remains below the measured roof', () => {
  const roofRoles = { timber: 'roof-board', clay: 'roof-tile', slate: 'roof-slate' }
  for (const roofShape of ['gabled', 'hipped']) for (const roof of ['timber', 'clay', 'slate'])
    for (const detail of ['full', 'low']) {
      const model = buildShelter('shelter', axis,
        { profile: 'market', width: 4.7, roofShape, roof, detail }, terrain)
      try {
        audit(model)
        const finishParts = model.plan.parts.filter(part => part.role === roofRoles[roof])
        assert.ok(finishParts.length > 20, roof + ' has separate physical courses')
        assert.ok(finishParts.every(part => part.thickness > .015))
        assert.ok(model.plan.parts.some(part => part.role === 'eave-fascia'))
        assert.ok(model.plan.parts.some(part => part.role === 'ridge-cap'))
        if (roofShape === 'gabled') assert.ok(model.plan.parts.some(part => part.role === 'gable-trim'))
        if (roofShape === 'hipped') assert.ok(model.plan.parts.some(part => part.role === 'hip-trim'))
        if (roofShape === 'hipped' && roof !== 'timber') checkHipCaps(model)
        checkRoofUnderside(model, roofRoles[roof])
        checkRoofSupports(model)
      } finally { dispose(model) }
    }
})

test('a hip cuts through the side courses and the entire ridge sits above the roof',()=>{
  const axis=[{x:0,z:0},{x:10.5,z:0}]
  for(const detail of ['full','low'])for(const roof of ['clay','slate','timber']){
    const m=buildShelter('shelter',axis,{width:5,height:4.35,eaveHeight:2.75,profile:'market',roof,detail})
    try{
      m.group.updateMatrixWorld(true)
      const {parts,shelter}=m.plan
      const hit=(x,z)=>new Raycaster(new Vector3(x,9,z),new Vector3(0,-1,0)).intersectObjects(m.group.children)[0]
      const caps=parts.filter(p=>p.role==='ridge-cap')
      assert.ok(caps.length)
      for(const cap of caps){
        const x=(cap.from.x+cap.to.x)/2
        const top=hit(x,.019)
        assert.equal(roleAt(m,top),'ridge-cap')
        assert.ok(top.point.y>shelter.crownY+.025)
      }
      const sheets=parts.filter(p=>p.surfaceCorners&&p.side)
      assert.ok(sheets.some(p=>p.surfaceCorners!==4))
      for(const side of [-1,1])for(const end of [0,1]){
        let hits=0
        for(let i=1;i<=38;i++){
          const across=.19+i*.059
          const station=2.5-across+.19
          if(roleAt(m,hit(end?10.5-station:station,side*across))!=='roof-cover')hits++
        }
        assert.ok(hits>30,'missing tiles along the hip: '+hits+'/38')
      }
    }finally{dispose(m)}
  }
})

test('short, steep and minimum-width roofs keep non-degenerate hip and gable joints', () => {
  const short = [{ x: 0, z: 0 }, { x: 2.4, z: 0 }]
  for (const [roofShape, width, detail] of [['gabled', 1.8, 'low'], ['hipped', 2.28, 'full']]) {
    const model = buildShelter('shelter', short, { profile: 'market', width, roofShape,
      eaveHeight: 4, height: 5.9, roof: 'slate', detail, paving: false }, terrain)
    try {
      audit(model)
      checkRoofSupports(model)
      assert.ok(model.plan.parts.some(part => part.role === 'roof-slate'))
    } finally { dispose(model) }
  }
})
