import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildStructure, createAssemblyRig, createCoverRig, createGateRig,
  createMotionRig, createRainBarrelRig
} from 'konstruktjs'

const examples = [
  ['pergola', 5, {}, createAssemblyRig, rig => rig.setProgress(.62)],
  ['yardFence', 8, {gate:'double'}, createGateRig, rig => rig.setAngles(45, 70)],
  ['playFrame', 4, {mode:'swing'}, createMotionRig, rig => rig.set({[rig.channels[0].id]:30})],
  ['pool', 7, {cover:'slatted'}, createCoverRig, rig => rig.setProgress(.83)],
  ['rainBarrel', .74, {fill:0}, createRainBarrelRig, rig => rig.setFill(.72)]
]

for (const [kind, length, options, create, move] of examples) {
  test(kind + ' keeps the finished model cacheable and the rig dynamic', () => {
    const model = buildStructure(kind, [{x:0,z:0}, {x:length,z:0}], options)
    const source = model.group
    source.userData.plot = {id:42}
    // A host can also mark individual batches when it caches a model.
    const batch = source.children[0]
    batch.userData.staticSubtree = batch.userData.staticShadow = true
    const snapshot = structuredClone(source.userData)
    assert.equal(snapshot.staticSubtree, true)
    assert.equal(snapshot.staticShadow, true)
    const rig = create(model)
    try {
      assert.deepEqual(rig.group.userData.plot, snapshot.plot)
      assert.notEqual(rig.group.userData.plot, source.userData.plot)
      move(rig)
      assert.equal(rig.group.userData.animated, true)
      assert.equal(rig.group.userData.dynamicShadow, true)
      // Some hosts classify a branch, others classify each caster directly.
      let meshes = 0
      rig.group.traverse(node => {
        assert.equal(node.userData.staticSubtree, undefined)
        assert.equal(node.userData.staticShadow, undefined)
        if (node.isMesh) {
          meshes++
          assert.equal(node.userData.dynamicShadow, true, node.name)
        }
      })
      assert.ok(meshes > 0)
    } finally {
      rig.dispose()
      assert.deepEqual(source.userData, snapshot)
      assert.equal(batch.userData.staticSubtree, true)
      assert.equal(batch.userData.staticShadow, true)
      source.traverse(node => assert.equal(node.userData.dynamicShadow, undefined))
      model.dispose()
    }
  })
}
