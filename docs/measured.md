# Measured layouts

Coordinates are local metres. The [live field studies](https://maxliebscher.github.io/KonstruktJS/demo/fits.html) and their [source](https://github.com/maxliebscher/KonstruktJS/blob/main/demo/fit-cases.js) show how the host supplies buildings, ground, water, piers and boards. In a source checkout, run `npm run dev` and open `/demo/fits.html` on the printed local server. **Survey** displays plan data. **Detail** and **Reverse** change the camera. The triangle and batch counters include only the generated structures.

Copy the address bar to share the selected study, setting, detail level, survey and preset camera. For example, `/demo/fits.html?case=canal&view=close` starts at the waterline and `/demo/fits.html?case=vines&setting=Narrow+sockets&survey=1` shows the 1.16 m centres. A manual orbit and the current assembly time are local to the session.

## One fence section

Two path points specify the actual bearing centres. Choose `layout: 'bay'` for one straight set of rails or `'gate'` for a closed braced leaf. The ordinary long-run fence keeps its original minimum length.

```js
import { planFenceSection, buildStructure } from 'konstruktjs'

const points = [{ x: 0, z: 0 }, { x: 1.72, z: 0 }]
const options = { layout: 'bay', height: .803, rows: 2, posts: 'none' }
const fit = planFenceSection(points, options)
if (fit.diagnostics.valid) {
  for (const seat of fit.mortises) console.log(seat.support, seat.position, seat.width)
}
const rails = buildStructure('post-rail', points, options)
scene.add(rails.group)
```

`planFenceSection` runs the joint and ground checks without constructing GPU resources. It defaults to a single bay. The mesh builder returns the same survey in `model.plan.joinery`. Both accept an optional final terrain callback or [terrain object](terrain.md).

- **Posts.** Keep `'both'` (default), `'start'`, `'end'` or `'none'`. An external support remains in `bearings` for alignment and contact checks. It contributes no mesh or footing. The host must provide equivalent bearing faces and mortises. The reported diagnostics describe those assumed contacts.
- **Bay.** Use 1.2–3 m between axes and 2–4 rails. Height is 0.65–1.5 m, with enough separation for the requested row count. The default square section has a flat side for vertical boards. Each mortise gives the centre, width, height and depth along the rail. Subtract half its height to get the tenon seat.
- **Gate.** Use 1.01–3.96 m between axes. The two 160 mm posts leave a clear width of 0.85–3.8 m. The leaf has a fixed diagonal and three rails. Each hinge and the latch expose the joint `position` and the bearing `mountPoint`. The swing axis runs through `swing.hinge` at the rear edge of the straps.
- **Boards.** A square bay or gate provides `infill.from`, `to`, `height` and an outward `normal`. Start boards on that face and extrude along the normal. The gate reserves space for the straps and keeper. Preserve the opposite face for the diagonal.

```js
const wicket = planFenceSection([{ x: 0, z: 0 }, { x: 1.26, z: 0 }],
  { layout: 'gate', posts: 'none' })
const carriage = planFenceSection([{ x: 0, z: 0 }, { x: 3.24, z: 0 }],
  { layout: 'gate', posts: 'none' })
// Clear widths in metres
console.log(wicket.clearWidth, carriage.clearWidth) // 1.10, 3.08
```

Use [prepareStructure](placement.md) to instance a section. A batch's `describe(i).joinery` gives the transformed bearings, contacts and board face.

### Moving the leaf

```js
import { buildStructure, createGateRig } from 'konstruktjs'

const wicket = buildStructure('post-rail', [{x: 0, z: 0}, {x: 1.26, z: 0}],
  {layout: 'gate', posts: 'none'})
const rig = createGateRig(wicket)
scene.add(rig.group)
// Attach host boards in their closed world positions before opening.
// for (const board of boards) rig.leaves[0].group.attach(board)
rig.setAngles(wicket.plan.joinery.swing.maxAngle)
console.log(rig.clearWidth) // 0.94 m fully open on level ground
```

The hinge is on the first bearing. Positive angles open toward the board face.
The latch retracts by 1 mm in the first two degrees. Use boards up to 24 mm
thick within the supplied infill rectangle. Their full thickness belongs
on the indicated side. The braces, straps, timber and end grain turn together.
The keeper and hinge mounts stay on the posts. `joinery.clearWidth` measures
between the bare piers. `rig.clearWidth` accounts for the moving leaf and fittings.

Use angles from zero through `joinery.swing.maxAngle` (up to 90°). A terrain
snapshot limits the swing at the first whole degree with less than 10 mm of
sampled ground clearance. This uses the section's 32 cm ground grid. Check
smaller obstacles, external masonry and traffic in the host. A larger wall or
an overhanging pier cap can further restrict the opening.

Detach your boards when switching back to the static section and dispose of
the rig before the source. [Open both gates](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=gates&setting=Boards).

## Roadside parapet

```js
import { buildStructure } from 'konstruktjs'

const wall = buildStructure('wall', [{ x: 0, z: 0 }, { x: 14, z: 0 }], {
  profile: 'parapet', width: .316, height: .608, blockLength: .783,
  courseHeight: .209, bay: 5.6, pierCapWidth: .41,
  pierHeight: .72, endPierHeight: .82, seed: 1979
}, x => .125 * x)
scene.add(wall.group)
```

`height` is measured to the top of the coping along the path centreline. `bay` is a target length. The builder distributes whole bays and keeps both end caps inside the path. On a closed path it shares the seam pier. `pierCapWidth` includes the projecting edges and must exceed the body width by 0.06–0.24 m. The profile requires continuous coping, a height of 0.32–1.6 m and a continuous grade. Split the route at a cliff or gate.

Read `plan.piers` for stations, contact positions, heights and cap widths. `plan.crowns` gives the sampled crest. Both survive [rigid placements](placement.md). The example uses one stone batch, 1,400 triangles in full detail and 456 in low detail. At distance, squared caps and continuous panels replace the bevels and staggered courses. The pier locations and crest line stay fixed.

## Suspended wires

Use `planWireRun` for a data-only survey or `buildWireRun` for the same survey and a renderable group. Each run uses a single wire mesh and instances the support hardware. The host chooses the route and checks its own path, building and vegetation clearances.

```js
import { buildWireRun } from 'konstruktjs'

const run = buildWireRun([
  { id: 'roof', mount: 'roof', position: { x: -5, y: 3.24, z: -2 },
    normal: { x: 0, y: 1, z: .48 } },
  { id: 'bend', mount: 'pole', position: { x: 0, y: 0, z: .9 }, height: 4.7 },
  { id: 'wall', mount: 'wall', position: { x: 5.2, y: 5.12, z: -.65 },
    normal: { x: -1, y: 0, z: 0 } }
], { strands: 3, spacing: .26, sag: [.36, .42] })

scene.add(run.group)
console.log(run.plan.spans[0].lowest)
const changed = run.moveAnchor('wall', { x: 5.2, y: 4.63, z: -.65 })
// ['bend~wall']
```

Use 2–128 ordered anchors. Each ID must be unique and omit `:` and `~`. Supply the roof or wall surface point and its outward normal. A pole starts at ground level. A `socket` takes the exact point where the wire meets an existing support. Two sockets can carry a vine across a lane without posts or wall brackets.

```js
const vine = buildWireRun([
  { id: 'a', mount: 'socket', position: { x: -2, y: 4, z: 0 },
    normal: { x: 1, y: 0, z: .2 } },
  { id: 'b', mount: 'socket', position: { x: 2, y: 4.34, z: .6 },
    normal: { x: -1, y: 0, z: 0 } }
], { sag: .27 })
```

- **Frame.** `up` defaults to +Y. Pass a nonzero vector for other scene conventions. Set `across` on an anchor to fix the positive strand direction along its arm. Once surveyed, the arms retain their orientations during translation.
- **Spans.** Choose 1–8 strands, spacing 0.105–0.65 m and diameter 0.004–0.032 m. Horizontal spans are 0.35–200 m. `sag` is a single value or one per span, up to 10 m or 45% of that span. It specifies the midpoint drop below the straight chord. With unequal endpoint heights, the lowest point of the parabola moves away from the midpoint.
- **Clearance.** `plan.guides` contains centre lines and stable start/end IDs referencing `plan.attachments`. Each span and guide reports its analytic `lowest` point. Subtract the wire radius along the up axis for the lower envelope. The axis-aligned `bounds` of each support, guide and span include the hardware or cable thickness. Both detail levels share this data.
- **Editing.** `moveAnchor(id, position)` translates the support and updates the adjacent wire ranges in place. It returns their span IDs. Invalid edits leave the current run intact. Rebuild to change route topology, normals or strand count. An [assembly rig](API.md#assembly-animation) captures a pose of the run. Recreate it after moving a support.

Call `dispose()` on rigs before their source model. Data-only surveys own no scene resources.
