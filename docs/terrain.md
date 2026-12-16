# Terrain, water and walkable surfaces

[Walk through Sandstone Gorge](https://maxliebscher.github.io/KonstruktJS/gorge.html) · [Site recipe](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/gorge-site.js) · [Placement and instances](placement.md)

A pier has three relevant elevations. Its piles meet the riverbed. Its boards sit above a design water level. A character moving underneath can still reach the water. Keep all three in the same local, Y-up frame, in metres.

## Build for one level and play through another

```js
import { buildStructure, createWalkSurface, createWetness } from 'konstruktjs'

let level = 0
const reach = {
  heightAt: (x, z) => Math.max(-3, 0.3 - 0.6 * x) + 0.04 * z,
  waterAt: (x, z) => x > 0.5 ? level : null
}
const pier = buildStructure('boardwalk', [{ x: 0, z: 0 }, { x: 8, z: 0 }], {
  width: 1.6, deckRise: 0.18, freeboard: 0.63, maxGrade: 0.12
}, reach)
scene.add(pier.group)

const wet = createWetness(pier.group, reach.waterAt)
const walk = createWalkSurface(reach)
const { positions, indices } = walk.add('pier', pier.plan)

walk.sample(7, 0).mode       // 'walk' on the boards
walk.sample(7, 2).mode       // 'swim' beside the pier
const under = walk.sample(7, 0, -1)
under.mode                   // 'swim' underneath
under.blocked                // true, the framing is too low for a swimmer
level = -0.72
wet.update()
walk.sample(7, 0, -1).blocked // false, the water has dropped
level = 0.85
wet.update()                 // resample the water field
walk.sample(7, 0).mode       // 'wade' on the flooded deck
```

The two typed arrays form an upward-facing, indexed triangle collider for the walking surface. Supply them to your physics engine if it needs its own ground queries. Changing the live gauge leaves the built model and its collider fixed. To change the design, build a replacement and swap the model and its registration together. When removing it, call `walk.remove('pier')`, `wet.dispose()`, then `pier.dispose()`.

Try [Refit pier](https://maxliebscher.github.io/KonstruktJS/gorge.html?level=1.71) in Sandstone Gorge. The demo first surveys the replacement at the requested gauge. It removes the two lower walking surfaces during the [assembly](API.md#assembly-animation), then registers both finished decks in the same frame. The bridge stays open. Moving the slider mid-build changes the water and wetness while the new pile lengths stay fixed. **Rebuild pier** repeats the sequence at the same design level. Skip with the arrow button or Escape. Reduced motion uses the immediate swap.

The [site recipe](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/gorge-site.js) owns the walk surfaces. The [refit sequence](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/refit.js) shows how two assembly rigs can share one clock.

### Construction survey

`buildStructure(kind, points, options, terrain)` accepts the original height callback or an object. All kinds can use the surveyed ground. A fence can pass through water with every post planted in the bed.

| Terrain input | Contract |
| --- | --- |
| `heightAt(x,z)` | Required for an object. Return the elevation of the soil or bed, including dry banks. Sample outside the centreline too. |
| `waterAt` | Optional constant elevation or synchronous function returning an absolute elevation. Return `null` outside the water mask. Zero and negative levels are valid. |
| `meshes` | Optional array of fixed [terrain meshes](#cliffs-and-overhangs). The highest exposed upward surface wins over lower soil. |
| `ceiling` | Optional absolute upper limit when choosing a mesh as ground. Use it to author a path under a shelf. The overhead geometry still participates in clearance checks. |

Use pure, synchronous callbacks while building. Values must be finite within ±100 km of the local origin. `prepareStructure` captures both detail levels immediately for a terrain object. An immutable height-only function keeps the original lazy compilation. Build a separate prototype per distinct ground profile.

| Structure | Behaviour |
| --- | --- |
| `boardwalk` | The top clears both the high side of the bed by `deckRise` and the water by `freeboard` (0.45 m). On wet paths and mesh terrain, the upper limit on rise per horizontal metre defaults to `maxGrade: 0.14`. Set it to zero for a level pier. Supply it explicitly to smooth a dry height field. |
| `archBridge`, `suspensionBridge` | A terrain object enables a survey across the span, including the spaces between boards. `freeboard` defaults to 0.45 m. The fitted deck protects the ribs or bearers. `startY` and `endY` lock their respective connectors. If the span needs to rise with a fixed connector, the build throws a `RangeError`. |
| `pavilion` | The entire floor stays level at the higher of the bank plus `deckRise` and the sampled water plus `freeboard` (0.45 m). The posts meet the bed. Read `plan.deckY`. |
| `stoneStairs` | To meet a bridge, draw from the bank toward the socket and pass its top elevation as `endY`. The fitted flight climbs to that elevation in equal steps. Choose `rise` for relative or descending stairs. |

For a boardwalk, the planner surveys both rims, the centre, intermediate lanes and the actual board ends. Its grade limit propagates heights back toward the shore and around closed paths. The two sides of a bent bay can have different pile lengths. A timber support longer than 30 m including embedment is rejected. For abrupt details narrower than the sampling interval, supply the obstacle as a triangle mesh.

## Cliffs and overhangs

```js
import { createTerrainMesh, buildStructure } from 'konstruktjs'

// A static Mesh, Group, InstancedMesh, LOD or BufferGeometry.
const rock = createTerrainMesh(cliffGroup)
const terrain = { heightAt: groundHeight, waterAt: riverHeight, meshes: [rock] }
const bridge = buildStructure('suspensionBridge', banks, {
  width: 1.55, headroom: 1.9, freeboard: 0.52
}, terrain)
const top = rock.heightAt(x, z)
const tunnelFloor = rock.heightAt(x, z, tunnelRoofY - 0.01)
const layers = rock.hitsAt(x, z)
```

The snapshot bakes world transforms once, including parent transforms and instances. A raw geometry supplies world coordinates directly. For an LOD the snapshot reads the current child. Keep this collider for the lifetime of the placement. You can refine or dispose of the visible cliff independently. When switching to a very different surface, check that each `plan.footings` position still has enough embedment to reach it. A changed landscape needs a new survey.

- `positions` and `indices` are read-only by convention. They are packed Float32 XYZ and Uint32 triangle indices. The snapshot owns no GPU resources.
- `hitsAt` returns the vertical intersections in ascending order, with `y`, outward `normal`, `triangle` index and `inside` for the interval immediately above the hit. `heightAt` selects the highest exposed upward hit under the optional ceiling and returns `null` on a miss.
- `intersects(points, { below, above })` tests an ordered convex XYZ polygon and a vertical clearance in metres on either side. `lift` returns the upward offset to the next clear position, including a small contact tolerance. Both distances default to zero. A projected footprint must have area in XZ.
- The volume test requires closed, outward-wound solids. Keep a separate open ground sheet in its own mesh. Open faces support height and direct intersection queries. Bake animated, skinned or batched terrain to static geometry first.

Both bridges and the boardwalk test their connected deck polygons against mesh obstacles, allowing 1.9 m of `headroom` by default. A route that already fits under an overhang keeps its height. An obstructed route can move upward as a unit. The solver repeats the check for stacked ledges. Read the extra offset from `plan.clearance?.lift`. The clearance envelope covers travel and under-deck framing. Check towers, cables, side rails and any wider approaches separately when space is tight. The planner follows the authored route and never cuts terrain or invents a detour.

### Tilted plots and spherical worlds

On a hillside in a flat game world, keep Y vertical and pass the slope to `heightAt`. On a planet, use a [local tangent frame](placement.md#keep-the-survey-local) for each plot. A Three.js group can hold that frame. With the plot already in the scene, use the same matrix to survey existing world meshes and shade the local waterline.

```js
plot.updateWorldMatrix(true, false, true)
const localToWorld = plot.matrixWorld.clone()
const worldToLocal = localToWorld.clone().invert()
const rock = createTerrainMesh(worldCliff, { localToWorld })
const site = { heightAt: localGroundHeight, waterAt: localRiverHeight, meshes: [rock] }
const span = buildStructure('archBridge', localBanks, { freeboard: 0.6 }, site)
plot.add(span.group)
const wet = createWetness(span.group, site.waterAt, { localToWorld })
const floors = createWalkSurface(site)
floors.add('crossing', span.plan)
const localFeet = worldFeet.clone().applyMatrix4(worldToLocal)
const hit = floors.sample(localFeet.x, localFeet.z, localFeet.y)
```

Both helpers copy the rigid transform. The rock vertices and the shader’s model transform enter plot space before conversion to single precision. Keep geometry and instance translations small within the plot. A water callback receives plot XZ and returns plot Y. A constant is a plane in that same frame. If the host rebases the world, reinstall the wet effect with the new plot matrix. The local collider remains valid while the cliff stays fixed relative to the plot.

## Game queries

```js
const floors = createWalkSurface(terrain, {
  stepHeight: 0.32, bodyHeight: 1.8, swimDepth: 1.05
})
floors.add('crossing', bridge.plan)
const hit = floors.sample(nextX, nextZ, player.feetY)
if (!hit.blocked) {
  player.mode = hit.mode
  player.groundY = hit.floorY
}
```

Register a plan in its own survey frame or pass the result of `describePlacement(plan, matrix)` or `batch.describe(index)` for a placed model. Use unique string IDs. `remove(id)` deletes one registration and `clear()` removes all of them. Keep one set for the active region of a large world.

On a [dressed-stone arch](stone-bridge.md), `plan.arch.soffit` supplies an independent ceiling beneath the path. A sample at the riverbed has more headroom at the crown than near a springing. A sample inside a solid abutment is blocked. The returned walking mesh includes only the upper surface.

Omit the third coordinate for a top-down spawn. During movement pass the current foot elevation. This lets a character pass below a bridge without snapping to its deck. `stepHeight` limits upward reach. A height field steeper than that reach or a ceiling too low for the character sets `blocked`. For swimmers the occupied height rises with the water column. Respect `blocked` before moving.

| Result | Meaning |
| --- | --- |
| `source`, `role`, `id`, `partId` | Terrain, mesh or structure and the selected surface. Member IDs are available where a polygon has one physical owner. |
| `floorY`, `groundY`, `waterY` | Selected floor, underlying exposed ground and absolute water elevation. Dry areas have `waterY: null`. |
| `depth`, `mode` | Water depth **above the selected floor**. Dry feet give `walk`, shallow water gives `wade`, and the default swimming threshold is 1.05 m. |
| `headroom`, `blocked` | Clearance above the floor, or infinity under open sky. Overhead decks reserve the depth of their framing. |

The probe uses explicit deck, stair, landing, ramp, slab, balance beam, stepping stone, stump, coping, pool floor, ledge and sand surfaces. It spans small drainage joints between bridge boards and preserves open water between separate stepping stones. A ladder, table, planting bed or abstract clearance zone cannot become a walking floor. For an excavated pool, supply the cut ground and its water mask in the same frame.

This is a vertical point query. The host still controls lateral sweeps, body radius, gravity, jumping, fall distance, buoyancy and navigation. Use [member boxes](placement.md) for a broad phase or snapshot a static structure with `createTerrainMesh(model.group)` for a triangle collider. Keep walls, handrails and roofs out of the list of walkable floors.

## Wet materials

Apply any finishes first. Use `createWetness` from `konstruktjs` with Three.js WebGLRenderer. For WebGPURenderer, use the optional node material entry instead.

```js
import { createWetness } from 'konstruktjs/webgpu'

const wet = createWetness(model.group, 0, { band: 0.23, strength: 1 })
wet.update(0.35)
wet.dispose()
```

The effect darkens the surface and reduces roughness up to the waterline, then fades over `band` metres. Strength runs from 0 to 1. A fixed level updates uniforms. A callback is sampled over each transformed mesh’s XZ bounds at a target spacing of 10.5 cm, with finer spacing on narrow members. The limits are 512 samples per axis and 65,536 per mesh. Call `update()` after moving a mesh or changing a callback’s field. Subdivide very large regions if a narrow bank matters.

The effect clones standard and physical materials, shares their existing maps and restores the original material references on disposal. Keep the rig alive until you remove it. Material changes are visual, so a GLB export needs its own wetness treatment. The [river shader](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/gorge-river.js) belongs to the WebGL demo. It uses an above-water camera, scene depth, approximate screen-space refraction and a clipped reflection. The package starts no render loop and supplies no water simulation.
