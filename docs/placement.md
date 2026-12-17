# Games and repeated structures

KonstruktJS uses metres, a right-handed coordinate system and local +Y up. Keep small features near the origin. For a village on a curved surface, choose a local tangent frame for each plot. A distant world origin is fine for placement, but building tiny hinges or twigs at coordinates of tens of kilometres can lose detail in Float32 buffers.

## One survey, many placements

```js
import { Matrix4 } from 'three'
import { prepareStructure } from 'konstruktjs'

const run = [{ x: -3, z: 0 }, { x: 3, z: 0 }]
const sampleGround = (x, z) => .04 * x - .012 * z
const kit = prepareStructure('yardFence', run, {
  style: 'stake', gate: 'double', gateWidth: 2.8,
  gateAngle: 85, secondAngle: 68, seed: 56
}, sampleGround)

const placements = Array.from({ length: 10 }, (_, i) => ({
  id: 'garden-' + i,
  matrix: new Matrix4().makeRotationY(.2).setPosition(7 * i, 0, 0)
}))
const row = kit.instantiate(placements)
scene.add(row.group)
console.log(row.stats)
const first = row.describe(0, p => p.role === 'post' || p.parent != null)
console.log(first.id, first.openings, first.colliders)

// When this row leaves the world
row.dispose()
// After the last row using this kit
kit.dispose()
```

- `prepareStructure(kind, points, options?, terrain?)` returns `plan`, `bounds` and `stats` without creating a scene, renderer or animation loop. For a height function, the second detail level is compiled on first use. Keep the function stable for both. Passing a [terrain object](terrain.md) captures both levels immediately, so a change in water level or the displayed cliff after construction cannot move a footing. Rebuild the prototype to change the design.
- `kit.resources(detail?)` exposes borrowed `{name, geometry, material, matrix}` entries for your own renderer. The matrix includes any internal origin shift. Keep the vertex colours if replacing a material. For example, a host with separate sandstone and plaster shaders can route the courtyard wall's `stone` and `plaster` batches accordingly.
- `kit.instantiate(placements, detail?)` creates one Three.js instanced mesh per source batch. Each placement needs a unique string ID and a finite rigid `Matrix4`. Yaw, pitch and roll are supported. Scaling, shear, reflection and perspective would change the physical frame and are rejected. The input matrices are copied.
- Use one batch per spatial cell and detail level. The host chooses distances, culling and transitions. Use `'full'` and `'low'` for Wildwood, Stonecraft, Crossings and detailed fixtures. Simple boxes and the classic generators retain their original mesh at either setting. A second level can omit small members, so use a consistent plan for gameplay.
- If a player can move the gates independently, add a [separate gate rig](yardFence.md) for each interactive fence. Instance static rows with the same pose.
- A batch shares the template's geometry and materials. Applying finishes to one such batch also affects its siblings at that detail. `row.dispose()` detaches the row and releases its instance buffers. `kit.dispose()` also releases remaining batches and the cached geometries and materials. The host retains its own textures and material replacements.

## Keep the survey local

The callback is `sampleGround(x,z) → y` in the same frame used by the control points. Survey the centre **and** offset supports. The placement matrix maps local coordinates into the host. A rotation about the origin cannot conform one foundation to several different height fields. Generate a separate prototype for each distinct site profile.

## Spherical worlds

Use `createRadialSite` when the host describes ground and water as elevations over a reference sphere. Both callbacks receive a normalised XYZ direction in world axes. Return metres above the reference radius. For water, return `null` on dry land or supply a single radial elevation. A constant radial elevation still curves away from the local tangent plane.

```js
import { buildStructure, createRadialSite, createWalkSurface } from 'konstruktjs'

const plot = createRadialSite({
  radius:900, center:{x:0,y:0,z:0},
  up:{x:0,y:1,z:0}, forward:{x:1,y:0,z:0},
  heightAt:direction => .7 * direction.x,
  waterAt:.22
})
const pier = buildStructure('boardwalk', [{x:-4,z:0},{x:4,z:0}], {
  width:1.75, deckRise:.65
}, plot)
pier.group.applyMatrix4(plot.localToWorld)
scene.add(pier.group)

const walk = createWalkSurface(plot)
walk.add('landing', pier.plan)
const feet = walk.sample(2,0)
const worldPoint = plot.toWorld({x:2,y:feet.floorY,z:0})
console.log(plot.toLocal(worldPoint), feet.mode)
```

The origin is on the reference sphere, directly below the chosen radial `up` direction. Local Y points outwards. The tangent component of `forward` sets +X. Local Z completes a right-handed frame. Use a single plot for connected structures, snap sockets and query movement in its local frame, then apply `localToWorld` once. The conversion helpers return Three.js vectors.

For precise shorelines on an elevated stream, give the level and the bank mask separately. With `waterAt:5` and `waterMask:d=>Math.abs(d.x)<=12/900`, the mask runs at the actual water surface. A combined callback that returns `null` on both the initial probe and the plot origin cannot locate an isolated wet patch beyond that probe.

Ground and water use separate intersections with the same vertical line. Keep the host's mask and its visible river in the same coordinate system. Supplying a unit direction to both avoids mixing coordinates from a flat map projection and a radial surface. Missing intersections or fields that do not converge raise a range error. Use [terrain meshes and wet materials](terrain.md#tilted-plots-and-spherical-worlds) with this same `localToWorld` for steep cliffs, caves or overhangs.

## Picking, openings and collision

For an `InstancedMesh` raycast, use `row.ids[hit.instanceId]` for the plot ID. Call `row.describe(hit.instanceId, include?)` on demand. A standalone structure uses `describePlacement(model.plan, matrix?, include?)`. If it is already attached, update its world matrix before passing `model.group.matrixWorld`. For a batch, the supplied placements define the reporting frame. An extra parent transform belongs to the host.

| Output | Meaning |
| --- | --- |
| `colliders` | One conservative member box per included solid. Its matrix maps a centred unit cube into the placement frame. `center` is placed, `size` uses local axes. Thin, zero-volume faces are skipped. The optional predicate receives each part. Flat-capped dry stone uses the shared `colliderBounds` of both detail levels for its chipped stones. |
| `openings` | Gate or arch thresholds with placed `position` and unit `direction`. Arches add placed `spring` and `crown`. Dimensions, station distances and scalar Y fields remain local. Yard gates include placed leaf hinges and tips, opening width and measured clearance. |
| `connectors` | Placement positions, outward directions, widths and IDs of compatible attachments. |
| `fasteners`, `wallAnchors` | Positions and directions of bolts, gate pins and guide eyes. The `mountPoint` of a wire fastener is also transformed. |
| `guides` | Ordered climbing, vine or clothesline points, radius and ID. Local training-plane details stay on the original plan. |
| `cover` | When fitted, the static pool cover's drum centre, leading edge and travel direction in the placement frame. Use [the moving rig](pool.md) for a live pose. |
| `footings`, `surfaces`, `passages`, `waterline` | Ground contacts, polygons by role, open portals and the pool boundary. Surface roles include `deck`, `planting`, `clearance`, `slide` and `climb`. |
| `gazebo`, `radialSteps`, `terrace` | Entrance direction, stairs, landings and clearances in the placed frame. On sloping plots, use the fitted heights. |
| `portalWings`, `bond`, `planting` | Coping corners, bed cells and the first planting surface. `bond.cells[i].floor` holds the four surveyed bottom corners of each fill. When soil is off, the cell retains its outline with `soilY` and `floor` set to `null`. |
| `timberBridge`, `vault` | Placed deck centreline or channel portals, overhead polygons and gate blocking planes. Register the placement with [the floor probe](terrain.md#vaults-and-sluices) to select a level. |
| `greenhouse`, `shelter`, `playFrame` | Section points, openings, hardware locations and swing pivots. A swing's `axis` rotates with the placement. |
| `plaza`, `labyrinth`, `stonePath` | Courtyard boundary, planting cutout, continuous maze route or channel frame. Use [the rill sampler](terrain.md#stone-paths-and-rills) on an upright placement. |

Only applicable arrays have entries. These queries are for broad-phase selection, navigation and placement. A diagonal rail's box also contains empty space. Use the actual opening, tread polygons or your own collision mesh for precise movement. Geometry, controls and saved input recipes remain local. See [the playable example assembly](../demo/playground.js) for cross-module joins.

For an animated gate, call [`rig.describe(matrix, include)`](yardFence.md#moving-a-gate-in-a-game) after changing the angles. A static `describePlacement` call always describes the original survey.

## Moving parts

Build the initial pose once. Show `rig.group` in place of `model.group`. The two share materials, so apply any finishes to the source before creating the rig.

```js
import { buildStructure, createMotionRig } from 'konstruktjs'

const house = buildStructure('greenhouse', [{x:-3,z:0},{x:3,z:0}], {
  profile:'gable', door:'leaf', doorAt:'end', roofVents:true
})
const rig = createMotionRig(house)
scene.add(rig.group)
rig.set({door:85, 'vent-0':30})
rig.group.updateWorldMatrix(true, false)
const pose = rig.describe(rig.group.matrixWorld)
console.log(pose.greenhouse.door.clearance.clearWidth)
```

| Build options | Channels | Travel |
| --- | --- | --- |
| `greenhouse` with `door:'leaf'` or `roofVents:true` | `door`, `vent-0` when present | 0–95° outwards and 0–45° above the roof |
| `playFrame` with `mode:'swing'` | `seat-0` and, with two seats, `seat-1` | −45° to 45° with four ropes per seat |
| `vault` with `mode:'sluice'` | `gate-0`, `gate-1` | Metres from the floor to each shutter's lower edge, up to its measured `maxLift` |

Read `rig.channels` for the available IDs, `unit` (`'deg'` or `'m'`), `min`, `max`, `initial`, live `value` and `partIds`. Set absolute values from your own input or animation clock. Omitted channels keep their values. If a command names an unknown channel or puts any value outside its range, the entire command fails. `rig.reset()` restores the built pose, including any initial angles or lifts.

Use `rig.describe(matrix?, include?)` when the game needs an updated snapshot. The optional rigid matrix puts the data in the host frame. The predicate filters member boxes. Door and vent corners, hinge axes, swing pivots and [shutter headroom](terrain.md#vaults-and-sluices) follow the current pose. `model.plan` always describes the original build.

The rig starts no timers. Call `rig.set` as the pose changes and use the game's own physics or easing. For construction playback, switch to a separate [assembly rig](API.md#assembly-animation) built from the same model. Keep a single view visible. On teardown remove the rig group, call `rig.dispose()` to release its buffers, then `house.dispose()` when the source is no longer needed. For hinged garden gates use [`createGateRig`](yardFence.md#moving-a-gate-in-a-game).

## Snap to a survey

`createSnapIndex` helps a host editor find attachment points without picking triangles or rebuilding a mesh on pointer movement. The input and result use one Y-up survey frame in metres.

```js
import { approachTo, buildStructure, createSnapIndex } from 'konstruktjs'

const bank = { heightAt: x => x <= -3.5 ? 0 : -.9, waterAt: -.15 }
const pier = buildStructure('boardwalk', [{x: 0, z: 0}, {x: 7, z: 0}],
  { width: 1.75, railing: 'both' }, bank)
const snap = createSnapIndex()
snap.add('pier', pier.plan)
const hit = snap.nearest({ x: .06, y: .30, z: .04 }, { types: ['connector'] })
if (hit) {
  const entry = approachTo('shoreRamp', hit.connector, 4)
  const ramp = buildStructure(entry.kind, entry.points, entry.options, bank)
  scene.add(pier.group, ramp.group)
}
```

Add a plan, [placed survey](#one-survey-many-placements) or array of XYZ points under a unique string ID. The index takes a snapshot. Replace an edited source with `remove(id)` followed by `add(id, source)`, or empty the index with `clear()`. The next query rebuilds the search tree. A host can release the original meshes after registration.

| Target | Source | Extra fields on a hit |
| --- | --- | --- |
| `connector` | Measured socket | `connector` with its width and outward direction |
| `endpoint` | Free end of a surveyed line or masonry end plane | `end` (`start` or `end`) |
| `crossing` | Intersection between two different sources | `otherId`, `segment`, `otherSegment` |
| `segment` | Closest point on a surveyed line | Zero-based `segment` and fraction `t` along it |

Within `radius` (0.25 m), the table gives the priority from highest to lowest. Use `types` to restrict the search or `exclude` to skip the source being dragged. A hit includes `type`, `id`, XYZ `position` and horizontal `distance`. A miss returns `null`.

Pass the cursor height `y` to restrict results to its level. The default `heightTolerance` is 0.15 m. Without a height, a tie in horizontal distance favours the upper target. The index interpolates both elevations at a projected crossing and compares them with `crossingTolerance` (default 0.02 m). A path below a bridge stays separate even when viewed straight down.

Roads supply measured centre sections. An unpaved arch supplies its deck line. Ordered deck quads supply board centres. For other curves, add a surveyed XYZ polyline explicitly. The index leaves unrelated sockets unconnected and never modifies a route.

## Measured connections

A [single rail bay or gate](measured.md#one-fence-section) exposes its bearing centres and fittings through `describe(i).joinery`. [Masonry ends](masonry-joints.md) expose the transformed axis point, outward tangent and bearing elevation in `endPlanes`. A closed path has no free end planes. The [roadside parapet](measured.md#roadside-parapet) also returns `piers` and `crowns`. Use `supportAxes` and `clearWidth` for a [narrow pergola](vines.md#measured-layouts).

## Repeat a rotunda

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=rotunda"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/rotunda.webp" width="49%" alt="A limestone rotunda with eight columns and a copper roof"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=rotunda&amp;preset=lookout"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/rotunda-preset-lookout.webp" width="49%" alt="A six-column sandstone lookout, with three steps and a slate roof"></a>
</p>

```js
import { Matrix4 } from 'three'
import { prepareStructure } from 'konstruktjs'

const kit = prepareStructure('rotunda', [{x: 0, z: 0}, {x: 0, z: 2}], {
  radius: 2.25, steps: 2, columns: 8, roof: 'verdigris'
})
const row = kit.instantiate([-10, 0, 10].map((x, i) => ({
  id: 'lookout-' + i,
  matrix: new Matrix4().makeRotationY((i - 1) * .4).setPosition(x, 0, 0)
})), 'low')
scene.add(row.group)
const placed = row.describe(0)
const entrance = placed.connectors.find(c => c.id === 'entrance')
console.log(entrance.width, placed.rotunda.steps, placed.columns, placed.guides)

// On removal
row.dispose()
kit.dispose()
```

The entrance lies halfway between two column axes, even when the column count changes. Use `columns` for solid shaft locations and conservative radii. `connectors` mark the clear bay centres. Each column has a matching guide with three points on the shaft for climbing plants. Both detail levels preserve the footprint and anchors.

The placed `rotunda` contains a transformed centre, entrance direction, up direction and step centres. Its `stepRadii` give the corresponding horizontal extents in the local deck plane. Read the `deck` and `step` polygons in `surfaces` for navigation. A single conservative collider around a circular cornice or annular step can fill its empty interior. Filter those roles when building precise movement geometry.

For a vineyard wall, `crowns` contains transformed coping spans. Each garden portal reports one opening with its arch and any moving leaves. An arcade reports one opening per arch. A raised sill needs an explicit navigation decision in the host.
