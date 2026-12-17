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

On a sphere with a radial surface function returning a world point, start with a local basis whose Y axis is the radial up vector. Use a short fixed-point solve to intersect the local vertical with the surface.

```js
import { Vector3 } from 'three'

function localGround(localToWorld, radialSurface) {
  const inverse = localToWorld.clone().invert()
  const v = new Vector3()
  return (x, z) => {
    let y = 0
    for (let i = 0; i < 4; i++) {
      const direction = v.set(x, y, z).applyMatrix4(localToWorld).normalize()
      y = radialSurface(direction).clone().applyMatrix4(inverse).y
    }
    return y
  }
}
```

This example assumes the sphere is centred at world zero and the plot is small relative to its radius. Use your terrain's own intersection query for cliffs, overhangs or discontinuities. Keep the matrix outside the generator and apply it once. Snap connected modules in this shared local frame before projecting the group.

Pass the same `localToWorld` matrix to [terrain meshes and wet materials](terrain.md#tilted-plots-and-spherical-worlds) to keep the river, rock contacts and walking surfaces in that frame.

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

Only applicable arrays have entries. These queries are for broad-phase selection, navigation and placement. A diagonal rail's box also contains empty space. Use the actual opening, tread polygons or your own collision mesh for precise movement. Geometry, controls and saved input recipes remain local. See [the playable example assembly](../demo/playground.js) for cross-module joins.

For an animated gate, call [`rig.describe(matrix, include)`](yardFence.md#moving-a-gate-in-a-game) after changing the angles. A static `describePlacement` call always describes the original survey.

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
