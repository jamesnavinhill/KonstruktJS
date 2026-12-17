import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Mesh } from 'three'
import { approachTo, buildStructure, createTerrainMesh, createWalkSurface } from 'konstruktjs'

test('both ends of a rotated wet boardwalk accept an approach with a continuous floor', () => {
  const center = {x: 89255, z: -17571}
  const at = (s,t=0) => ({x: center.x + .8*s - .6*t, z: center.z + .6*s + .8*t})
  const station = (x,z) => (x-center.x)*.8 + (z-center.z)*.6
  const site = {heightAt: (x,z) => Math.abs(station(x,z)) < 7 ? -.9 : 0, waterAt: -.15}
  for (const width of [.8, 1.75, 3.2]) {
    const pier = buildStructure('boardwalk', [at(-3.5),at(3.5)], {width,railing:'both'}, site)
    try {
      for (const [i,slot] of pier.plan.connectors.entries()) {
        const sign = i ? 1 : -1
        const r = approachTo('shoreRamp', slot, 4, {detail:i?'full':'low'})
        const ramp = buildStructure(r.kind, r.points, r.options, site)
        try {
          const join = ramp.plan.connectors[1]
          assert.ok(Math.abs(join.width-Math.min(width,3)) < 1e-8)
          for (const key of ['x','y','z']) {
            assert.ok(Math.abs(join.position[key]-slot.position[key]) < 1e-8)
            assert.ok(Math.abs(join.direction[key]+slot.direction[key]) < 1e-8)
          }
          const walk = createWalkSurface(site, {stepHeight:.06})
          walk.add('ramp',ramp.plan)
          walk.add('pier',pier.plan)
          for (const lane of [-.42,0,.42]) {
            let feet=0
            for (let j=0;j<=490;j++) {
              const {x,z}=at(sign*(7.5-j/100),lane*join.width)
              const hit=walk.sample(x,z,feet)
              assert.equal(hit.mode,'walk')
              assert.equal(hit.blocked,false)
              assert.ok(Math.abs(feet-hit.floorY)<.06)
              if (j!==400) assert.equal(hit.id,j<400?'ramp':'pier')
              feet=hit.floorY
            }
          }
        } finally { ramp.dispose() }
      }
    } finally { pier.dispose() }
  }
})

test('a narrow rock shelf between stations cannot push the ramp off its socket',()=>{
  const rock=new Mesh(new BoxGeometry(.009,.10,.12))
  rock.position.set(1.307,1.9,.37)
  const site={heightAt:()=>0,ceiling:.45,meshes:[createTerrainMesh(rock)]}
  const points=[{x:0,z:0},{x:4,z:0}]
  assert.throws(()=>buildStructure('shoreRamp',points,{endY:.44},site),/headroom/)
  const low=buildStructure('shoreRamp',points,{endY:.44,headroom:1.55},site)
  assert.equal(low.plan.profile.endY,.44)
  low.dispose()
  rock.geometry.dispose()
  rock.material.dispose()
})

test('shore approach validates socket, run and usable width before building', () => {
  const slot = {position:{x:1,y:.3,z:2},direction:{x:0,y:0,z:1},width:1.75}
  const r = approachTo('shoreRamp',slot,4,{width:1.2,startY:.08,railing:'right'})
  assert.deepEqual(r.points,[{x:1,z:6},{x:1,z:2}])
  assert.deepEqual(r.options,{width:1.2,startY:.08,railing:'right',endY:.3})
  for (const run of [0,.9,12.01,NaN]) assert.throws(()=>approachTo('shoreRamp',slot,run),RangeError)
  for (const width of [.79,1.76,Infinity]) assert.throws(()=>approachTo('shoreRamp',slot,4,{width}),RangeError)
  assert.throws(()=>approachTo('shoreRamp',{...slot,width:.7},4),RangeError)
  assert.throws(()=>approachTo('shoreRamp',{...slot,direction:{x:0,y:1,z:0}},4),TypeError)
})
