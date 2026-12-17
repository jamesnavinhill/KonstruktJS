import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3 } from 'three'
import { approachTo, buildStructure, createWalkSurface } from 'konstruktjs'

const near = (a, b, tolerance = 1e-7, message = '') =>
  assert.ok(Math.abs(a - b) <= tolerance, message || `${a} differs from ${b}`)

function fixture(side) {
  const angle = .37
  const forward = new Vector3(Math.cos(angle), 0, Math.sin(angle))
  const across = new Vector3(-forward.z, 0, forward.x)
  const center = { x: 17, z: -9 }
  return {
    center, forward, across,
    points: [-3.2, 3.2].map(distance => ({
      x: center.x + forward.x * distance,
      z: center.z + forward.z * distance
    })),
    branchSign: side === 'right' ? 1 : -1
  }
}

function rayHits(model, x, z) {
  model.group.updateMatrixWorld(true)
  const ray = new Raycaster(new Vector3(x, 5, z), new Vector3(0, -1, 0))
  return ray.intersectObject(model.group, true)
}

function visibleTop(model, x, z) {
  const hits = rayHits(model, x, z)
  assert.ok(hits.length, `No road surface under (${x.toFixed(3)}, ${z.toFixed(3)}).`)
  const y = hits[0].point.y
  const coincident = hits.filter(hit => Math.abs(hit.point.y - y) < 1e-6)
  assert.equal(coincident.length, 1, 'The same upper road point is covered by more than one triangle.')
  return y
}

for (const detail of ['full', 'low']) {
  for (const side of ['right', 'left']) {
    for (const branchProfile of ['path', 'country']) {
      test(`${detail} ${side} ${branchProfile} junction keeps road sockets, walking grades and one top surface`, () => {
        const { center, forward, across, points, branchSign } = fixture(side)
        const options = {
          width: 3.4, branchWidth: 1.8, branchProfile, side,
          kerbHeight: .135, gutterWidth: .22, shoulderWidth: .32,
          crossfall: .02, cornerRadius: .75, branchLength: 3,
          detail, seed: 31
        }
        const junction = buildStructure('roadJunction', points, options, () => 0)
        const extensions = []
        try {
          const slots = junction.plan.connectors
          assert.deepEqual(slots.map(slot => slot.id), ['start', 'end', 'branch'])
          const start = slots.find(slot => slot.id === 'start')
          const end = slots.find(slot => slot.id === 'end')
          const branch = slots.find(slot => slot.id === 'branch')
          assert.ok(start && end && branch)
          near(start.width, options.width)
          near(end.width, options.width)
          near(branch.width, options.branchWidth)
          assert.equal(start.road.profile, 'street')
          assert.equal(end.road.profile, 'street')
          assert.equal(branch.road.profile, branchProfile)
          for (const slot of [start, end, branch]) near(slot.road.crossfall, options.crossfall)

          for (const [index, slot] of [start, end, branch].entries()) {
            const recipe = approachTo('road', slot, 2.4)
            assert.equal(recipe.kind, 'road')
            assert.equal(recipe.options.width, slot.width)
            assert.equal(recipe.options.profile, slot.road.profile)
            assert.equal(recipe.options.crossfall, slot.road.crossfall)
            near(recipe.options.endY, slot.position.y)
            const model = buildStructure(recipe.kind, recipe.points, recipe.options)
            extensions.push({ slot, recipe, model, id: `approach-${index}` })
            const socket = model.plan.connectors.find(connector => connector.id === 'end')
            assert.ok(socket)
            for (const axis of ['x', 'y', 'z']) near(socket.position[axis], slot.position[axis])

            const junctionWalk = createWalkSurface()
            const approachWalk = createWalkSurface()
            junctionWalk.add('junction', junction.plan)
            approachWalk.add('approach', model.plan)
            const normal = new Vector3(-slot.direction.z, 0, slot.direction.x)
            for (const fraction of [-.45, -.23, 0, .23, .45]) {
              const x = slot.position.x + normal.x * slot.width * fraction
              const z = slot.position.z + normal.z * slot.width * fraction
              const a = junctionWalk.sample(x, z)
              const b = approachWalk.sample(x, z)
              assert.equal(a.id, 'junction', `${slot.id} junction profile is missing at offset ${fraction}.`)
              assert.equal(b.id, 'approach', `${slot.id} approach profile is missing at offset ${fraction}.`)
              assert.equal(a.role, 'carriageway')
              assert.equal(b.role, 'carriageway')
              assert.equal(a.blocked, false)
              assert.equal(b.blocked, false)
              near(a.floorY, b.floorY, 1e-7, `${slot.id} seam differs at offset ${fraction}.`)
            }
            // Compare both verges as well, including the low point of
            // each gutter and the raised return of the opposite kerb.
            const lateral = slot.width / 2
            const { gutterWidth:g = 0, shoulderWidth:w } = slot.road
            const samples = g ? [[g*.64,'gutter'],[g+.05,'kerb'],[g+.155+w/2,'shoulder']]
              : [[w/2,'shoulder']]
            for (const sign of [-1,1]) for (const [extra,role] of samples) {
              const x = slot.position.x + normal.x * sign * (lateral + extra)
              const z = slot.position.z + normal.z * sign * (lateral + extra)
              const a = junctionWalk.sample(x,z), b = approachWalk.sample(x,z)
              assert.equal(a.role,role)
              assert.equal(b.role,role)
              near(a.floorY,b.floorY)
            }
          }

          const combinedWalk = createWalkSurface()
          combinedWalk.add('junction', junction.plan)
          for (const extension of extensions) combinedWalk.add(extension.id, extension.model.plan)
          const branchDirection = new Vector3(branch.direction.x, 0, branch.direction.z)
          const branchAcross = new Vector3(-branchDirection.z, 0, branchDirection.x)
          const origin = junction.plan.junction.branchOrigin
          const endOffset = new Vector3(
            branch.position.x - origin.x, 0, branch.position.z - origin.z
          )
          near(endOffset.dot(branchDirection), options.branchLength)
          near(Math.abs(endOffset.dot(branchAcross)), 0)
          near(branch.direction.x, across.x * branchSign)
          near(branch.direction.z, across.z * branchSign)

          let previousCenterY
          for (let distance = .15; distance <= options.branchLength + 2.25 + 1e-8; distance += .3) {
            const centerPoint = {
              x: origin.x + branchDirection.x * distance,
              z: origin.z + branchDirection.z * distance
            }
            const sampleY = []
            for (const offset of [-.85, 0, .85]) {
              const x = centerPoint.x + branchAcross.x * offset
              const z = centerPoint.z + branchAcross.z * offset
              const floor = combinedWalk.sample(x, z)
              assert.ok(floor.id === 'junction' || floor.id === 'approach-2',
                `The 1.8 m branch has a walk-surface gap at ${distance.toFixed(2)} m, offset ${offset}.`)
              assert.equal(floor.role, 'carriageway')
              assert.equal(floor.mode, 'walk')
              assert.equal(floor.blocked, false)
              assert.ok(Number.isFinite(floor.floorY))
              sampleY.push(floor.floorY)
              if (offset === 0 && previousCenterY !== undefined) {
                assert.ok(Math.abs(floor.floorY - previousCenterY) < .02,
                  `The branch has a step near ${distance.toFixed(2)} m.`)
              }
              if (offset === 0) previousCenterY = floor.floorY
            }
            assert.ok(Math.abs(sampleY[0] - sampleY[2]) < .04,
              'The branch crossfall creates a step across the walking width.')
          }

          const centerFloor = combinedWalk.sample(center.x, center.z)
          const oppositeCurbOffset = -branchSign * (options.width / 2 + options.gutterWidth + .07)
          const curbPoint = {
            x: center.x + across.x * oppositeCurbOffset,
            z: center.z + across.z * oppositeCurbOffset
          }
          const oppositeCurb = combinedWalk.sample(curbPoint.x, curbPoint.z)
          assert.equal(oppositeCurb.id, 'junction')
          assert.equal(oppositeCurb.role, 'kerb')
          assert.ok(oppositeCurb.floorY > centerFloor.floorY + options.kerbHeight * .6,
            'The street kerb opposite the branch was lowered or removed.')

          const junctionCenter = junction.plan.junction.center
          const probes = [[-.443, .627], [.217, 1.113], [.731, .391], [-.719, 1.29]]
          // A dressed joint across a warped drop kerb used to change the
          // diagonal of its rendered top independently of the walk surface.
          for (const sign of [-1,1]) for (const t of [.29,.56,.81]) {
            const width = .22 + .155 + .32
            const scale = 1 - t + t*.15/width
            probes.push([sign*(.9+.227*scale),1.7+.75+width+.62*t])
          }
          for (const [along, sideOffset] of probes) {
            const x = junctionCenter.x + forward.x * along + across.x * branchSign * sideOffset
            const z = junctionCenter.z + forward.z * along + across.z * branchSign * sideOffset
            const top = visibleTop(junction, x, z)
            near(top, combinedWalk.sample(x, z).floorY, 1e-5)
          }
        } finally {
          for (const extension of extensions) extension.model.dispose()
          junction.dispose()
        }
      })
    }
  }
}
