import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh,
  LOD, Matrix4, Mesh, PlaneGeometry, Vector3
} from 'three'
import { createTerrainMesh } from '../src/terrain/mesh.js'

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const box = (x, y, z, w, h, d) => {
  const mesh = new Mesh(new BoxGeometry(w, h, d))
  mesh.position.set(x, y, z)
  return mesh
}
const deck = (y, slope = 0, size = 1) =>
  [[-size, -size], [size, -size], [size, size], [-size, size]].map(([x, z]) => ({ x, y: y + slope * x, z }))
const raise = (points, dy) => points.map(p => ({ ...p, y: p.y + dy }))

test('A remote inclined survey keeps millimetre detail before rounding to Float32',()=>{
  const root = new Group()
  root.rotation.set(.37, .1, 1.24)
  root.position.set(6e6, -1.7e6, 9.4e5)
  root.updateMatrixWorld()
  const localToWorld = root.matrixWorld.clone()
  const surface = box(.123, .008, -.3, .04, .02, .05)
  const piers = new InstancedMesh(surface.geometry,surface.material,1)
  piers.setMatrixAt(0,new Matrix4().makeTranslation(3.2, .38, 4))
  root.add(surface,piers)
  const t = createTerrainMesh(root,{localToWorld})
  assert.ok(root.matrixWorld.equals(localToWorld))
  localToWorld.identity()
  near(t.heightAt(.123,-.3), .018)
  near(t.heightAt(3.2,4), .39)
  assert.equal(t.heightAt(.15,-.3),null)
  assert.throws(()=>createTerrainMesh(root,{localToWorld:localToWorld.makeScale(2,1,1)}),/rigid/)
  piers.dispose()
  surface.geometry.dispose()
  surface.material.dispose()
})

test('a static plot can be surveyed before the first frame without visiting siblings',()=>{
  const plot = new Group(), parent = new Group(), other = new Group()
  other.updateWorldMatrix = () => assert.fail('touched an unrelated tile')
  const localToWorld = new Matrix4().makeRotationZ(.3).setPosition(120,450,-72)
  plot.matrixAutoUpdate = false
  plot.matrix.copy(localToWorld)
  plot.add(parent,other)
  const surface=box(0,2,0,2,1,2)
  parent.add(surface)
  near(createTerrainMesh(surface,{localToWorld}).heightAt(0,0),2.5)
  plot.matrixWorldAutoUpdate = false
  plot.matrixWorld.makeTranslation(0,20,0)
  near(createTerrainMesh(surface).heightAt(0,0),22.5)
  surface.geometry.dispose()
  surface.material.dispose()
})

test('Vertical columns preserve all floors and ceilings, merging shared edges and vertices', () => {
  const scene = new Group().add(box(0, -1, 0, 5, 2, 5), box(0, 3, 0, 2, 1, 2))
  const t = createTerrainMesh(scene)
  for (const [x, z] of [[0, 0], [.2, -.3], [1, 1]]) {
    const hits = t.hitsAt(x, z)
    assert.deepEqual(hits.map(h => h.y), [-2, 0, 2.5, 3.5])
    assert.deepEqual(hits.map(h => h.normal.y), [-1, 1, -1, 1])
    assert.equal(t.heightAt(x, z), 3.5)
    assert.equal(t.heightAt(x, z, 2.6), 0)
    assert.equal(t.heightAt(x, z, -1), null)
  }
  assert.equal(t.heightAt(1.01, 0), 0)
  assert.deepEqual(t.hitsAt(3, 0), [])
  assert.equal(t.heightAt(3, 0), null)
})

test('Mirrored instances and nested poses produce independent world-space collision buffers', () => {
  const root = new Group()
  root.position.set(13, 4, 10)
  root.rotation.y = Math.PI / 2
  const group = new Group()
  group.scale.set(-1, 2, 1)
  root.add(group)
  const geometry = new BoxGeometry(2, 1, 2).toNonIndexed()
  const instances = new InstancedMesh(geometry, undefined, 2)
  group.add(instances)
  instances.setMatrixAt(0, new Matrix4().makeTranslation(3, .5, 0))
  instances.setMatrixAt(1, new Matrix4().makeTranslation(-3, 1.5, 0))
  const t = createTerrainMesh(group)
  assert.ok(t.positions instanceof Float32Array && t.indices instanceof Uint32Array)
  assert.equal(t.indices.length, 2 * 36)
  geometry.attributes.position.array.fill(0)
  instances.setMatrixAt(0, new Matrix4())
  geometry.dispose()
  instances.dispose()
  root.clear()
  assert.equal(t.heightAt(13, 13), 6)
  assert.equal(t.heightAt(13, 7), 8)
  assert.equal(t.heightAt(13, 10), null)
  const hit = t.hitsAt(13, 13).at(-1)
  const tri = [0, 1, 2].map(j => new Vector3().fromArray(t.positions, 3 * t.indices[hit.triangle * 3 + j]))
  const [a, b, c] = tri
  near(b.sub(a).cross(c.sub(a)).normalize().y, 1)
})

test('A snapshot fixes one LOD and samples a sloped, open mesh at its draw range', () => {
  const lod = new LOD()
  lod.addLevel(box(0, 0, 0, 2, 2, 2), 0)
  lod.addLevel(box(0, 0, 0, 2, 4, 2), 10)
  const t = createTerrainMesh(lod)
  lod.levels[0].object.position.y += .12
  assert.equal(t.heightAt(0, 0), 1)
  near(createTerrainMesh(lod).heightAt(0, 0), 1.12)
  const g = new PlaneGeometry(4, 4).rotateX(-Math.PI / 2).rotateZ(Math.atan(.5))
  g.setDrawRange(3, 3)
  const plane = createTerrainMesh(g)
  const hit = plane.hitsAt(.5, .5)[0]
  near(hit.y, .25)
  near(hit.normal.y, 1 / Math.sqrt(1.25))
  assert.equal(plane.heightAt(-.5, -.5), null)
  assert.equal(plane.intersects(deck(-5)), false)
})

test('Inside a solid, lift clears the next exit, respects headroom and preserves underpasses', () => {
  const rocks = new Group().add(box(0, 0, 0, 8, 2, 8), box(0, 3, 0, 8, 1, 8))
  const t = createTerrainMesh(rocks)
  const p = deck(0, .125)
  const delta = t.lift(p, { below: .05 })
  near(delta, 1.175, .00002)
  assert.equal(t.intersects(p), true)
  assert.equal(t.intersects(raise(p, delta), { below: .05 }), false)
  assert.equal(t.intersects(raise(p, delta - .0001), { below: .05 }), true)
  const clear = t.lift(p.slice().reverse(), { below: .05, above: 1.8 })
  near(clear, 3.675, .00002)
  assert.equal(t.intersects(raise(p, clear), { above: 1.8, below: .05 }), false)
  assert.equal(t.lift(deck(1.2), { below: .1, above: 1.2 }), 0)
  assert.equal(t.intersects(deck(-1.5), { above: .5 }), true)
  assert.equal(t.intersects(deck(-1.5), { above: .49 }), false)
})

test('Exact sloped prism catches a narrow spike and a vertical face missed by point samples', () => {
  const t = createTerrainMesh(box(.631, 0, -.44, .002, 2, .003))
  const p = deck(.6, .3)
  for (const { x, z } of [...p, { x: 0, z: 0 }]) assert.equal(t.heightAt(x, z), null)
  const lift = t.lift(p)
  near(lift, 1 - .6 - .3 * .63, .00002)
  assert.equal(t.intersects(raise(p, lift)), false)
  const wall = createTerrainMesh(new PlaneGeometry(.01, 2).translate(.54, 0, .2))
  assert.equal(wall.heightAt(.54, .2), null)
  assert.equal(wall.intersects(deck(0)), true)
  assert.equal(wall.intersects(deck(1.01)), false)
})

test('A hole remains open and overlapping closed rock volumes are treated as a union', () => {
  const stone = new Group()
  for (const side of [-1, 1])
    stone.add(box(side * 2, 0, 0, 2, 2, 6), box(0, 0, side * 2, 6, 2, 2))
  const open = createTerrainMesh(stone)
  assert.equal(open.lift(deck(.1, 0, .95)), 0)
  assert.equal(open.intersects(deck(.1)), true)
  stone.add(box(0, 0, 0, 5, 4, 5), box(0, .5, 0, 4, 4, 4))
  const closed = createTerrainMesh(stone)
  near(closed.lift(deck(-.7, 0, .5)), 3.2, .00002)
})

test('A terrain sheet through a rock cannot close it or become a footing inside it', () => {
  const ground = new Mesh(new PlaneGeometry(16, 16).rotateX(-Math.PI / 2))
  const rock = box(0, 0, 0, 8, 4, 8)
  for (const children of [[ground, rock], [rock, ground]]) {
    const terrain = createTerrainMesh(new Group().add(...children))
    assert.deepEqual(terrain.hitsAt(0, 0).map(h => h.inside), [true, true, false])
    assert.equal(terrain.heightAt(0, 0, .7), null)
    assert.equal(terrain.heightAt(0, 0), 2)
    near(terrain.lift(deck(.7)), 1.3, .00002)
    assert.equal(terrain.intersects(deck(.7)), true)
    assert.equal(terrain.hitsAt(6, 0)[0].inside, false)
    near(terrain.heightAt(6, 0), 0)
  }
})

test('A buried upper face stays inside the union even when the next face is a ceiling', () => {
  const rocks = new Group().add(
    box(0, 0, 0, 8, 4, 8), box(0, 2, 0, 8, 6, 8), box(0, 4.5, 0, 8, .1, 8),
    box(0, 9, 0, 8, 2, 8))
  const t = createTerrainMesh(rocks)
  for (const [x, z] of [[0, 0], [.45, -.25]]) {
    const hits = t.hitsAt(x, z)
    assert.deepEqual(hits.map(h => h.inside), [true, true, true, true, true, false, true, false])
    assert.equal(t.heightAt(x, z, 2.3), null)
    assert.equal(t.heightAt(x, z, 5), 5)
    assert.equal(t.heightAt(x, z), 10)
  }
  near(t.lift(deck(2)), 3, .00002)
  assert.equal(t.intersects(deck(5.5), { above: 2 }), false)
})

test('Terrain rejects corrupt coordinates, buffers, projections and dimensions', () => {
  assert.throws(() => createTerrainMesh({}), TypeError)
  assert.throws(() => createTerrainMesh(new Group()), RangeError)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, 1, 1, 0, 0], 3))
  g.setIndex([0, 1, 5])
  assert.throws(() => createTerrainMesh(g), /index/)
  g.setIndex(null)
  g.attributes.position.setY(0, NaN)
  assert.throws(() => createTerrainMesh(g), /finite/)
  const t = createTerrainMesh(new BoxGeometry())
  assert.throws(() => t.hitsAt(NaN, 0), TypeError)
  assert.throws(() => t.heightAt(0, 0, '5'), TypeError)
  assert.throws(() => t.intersects([]), TypeError)
  assert.throws(() => t.intersects(deck(NaN)), TypeError)
  assert.throws(() => t.lift(deck(0, 0, 0)), RangeError)
  assert.throws(() => t.lift(deck(0), { below: -.5 }), RangeError)
})
