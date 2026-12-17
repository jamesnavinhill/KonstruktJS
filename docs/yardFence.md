# Yard fences and gates

`yardFence` follows a garden boundary in local metres. Its posts stay plumb, each rail spans one bay at the local grade and two adjoining runs share their corner post. A closed path reuses its first post at the seam.

```js
import { buildStructure } from 'konstruktjs'

const fence = buildStructure('yardFence', [
  { x: -4, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 2 }
], {
  style: 'picket', height: 1.15, bay: 1.8,
  gate: 'double', gateWidth: 2.8, gateAt: 4,
  gateAngle: 65, secondAngle: 90
}, (x, z) => .06 * x)

scene.add(fence.group)
const [opening] = fence.plan.gates
console.log(opening.clearWidth, opening.leaves.map(leaf => leaf.hinge))
// Call fence.dispose() after removing it.
```

| Option | Meaning |
| --- | --- |
| `style` | `'picket'` (default), `'stake'` for round pales, `'board'` for chamfered planks or `'paddock'` for open rails |
| `height`, `bay`, `gap` | Height 0.7–1.8 m, target bay 1–2.8 m, clear gap 0.005–0.12 m. Defaults are 1.15, 1.8 and 0.04 m (0.012 for boards). |
| `gate` | `'none'` (default), `'single'` for a garden wicket, or `'double'` for a driveway |
| `gateWidth` | Clear width between jamb faces, 0.75–4.2 m. Defaults to 1.05 m for a single leaf and 2.8 m for two. |
| `gateAt` | Desired centre station in metres from the start. Defaults to the midpoint. The planner fits the gate to a nearby straight run. Read `opening.at` for the actual station. |
| `gateAngle`, `secondAngle` | Angles from −105° to 105°. Both default to zero. An omitted second angle follows the first. Both positive angles open toward the same side, positive Z for a path going along positive X. |
| `seed`, `detail` | Reproducible finish variation. `'low'` retains pins and hinge straps and drops small bolt heads and trim. Default `'full'`. |

The slope of a gate belongs to its closed pose. Rotating a leaf leaves that rake and its two pins fixed. The planner samples the ground across the full swing in both directions. Steep grades may therefore leave a larger gap under the closed gate. Use the same height callback and path for every pose.

`opening.position` is the surveyed centre of the passage at ground level. `opening.direction` points through the opening. `opening.width` measures the unobstructed distance between posts. `opening.clearWidth` estimates the remaining projected width at the current angles. `opening.clearance` measures the lowest emitted leaf vertex above the sampled terrain. These are geometry measurements. Check nearby buildings, planting and other obstacles in your host scene.

`plan.posts`, `plan.bays` and `plan.footings` identify the support layout. `plan.fasteners` records each pin, bracket, sleeve, strap and the fixed post. Pass the plan and a rigid placement matrix to `describePlacement` to obtain transformed openings, hinge axes and footings.

## Moving a gate in a game

`createGateRig(model)` accepts a standalone `yardFence`, `estateFence` or `gardenPortal` with a gate, or a [measured post-and-rail gate](measured.md#moving-the-leaf). It copies the root transform and splits the geometry once, keeping the pins, posts and fixed brackets in place. A double yard gate uses at most six meshes. Masonry and parapets can add fixed batches. The host controls timing and scene attachment.

```js
import { createGateRig } from 'konstruktjs'

// Use the fence from above. Draw only the moving version.
const rig = createGateRig(fence)
scene.remove(fence.group)
scene.add(rig.group)

// Call when the pose changes, in degrees.
rig.setAngles(72, 90)
const [left, right] = rig.leaves
console.log(left.hinge, left.tip, right.tip, rig.clearWidth)

// Refresh the physics boxes when the gate moves.
const pose = rig.describe()
for (const { id, matrix } of pose.colliders) {
  physics.setUnitBoxTransform(id, matrix)
}

// When the gate leaves the scene
scene.remove(rig.group)
rig.dispose()
fence.dispose()
```

`setAngles(first, second = first)` accepts absolute angles up to ±105° on yard and estate fences, or ±90° inside a portal, even if the original gate was built open. It changes only the leaf transforms and pose data. Each leaf exposes `id`, `group`, `angle`, `hinge` and `tip`. For a collision segment, read the current `hinge` and `tip` in fence coordinates. Transform both by `rig.group.matrixWorld` for world coordinates after updating the world matrices. The tip record updates in place. Read `rig.clearWidth` for the projected gap at the current angles. The source plan retains the original pose.

`rig.describe(matrix?, include?)` returns a fresh [placement snapshot](placement.md#picking-openings-and-collision). The opening, leaf tips and member boxes follow the current angles. The optional matrix maps survey coordinates into your world. Pass a part filter as the second argument to limit the boxes. For example, `rig.describe(undefined, part => !!part.parent)` selects parts with a parent. The boxes are conservative. Use the clear width and hinge-to-tip segments for finer checks. The `physics` adapter above belongs to the host.

For a measured gate, the infill rectangle and `joinery.latch.position` move with the leaf. The keeper's `mountPoint`, bearing positions, joint survey and construction diagnostics stay on the original frame. Read `openings[0].clearWidth` for the live gap.

The rig owns its geometry and borrows materials from the model. Remove the rig from the scene and dispose it before disposing the source model.

## Masonry and paddocks

<p align="center">
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=estateFence"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/estateFence.webp" width="32%" alt="Iron scrollwork on a stone plinth with a pair of swing gates"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=estateFence&amp;preset=orchard"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/estateFence-preset-orchard.webp" width="32%" alt="Timber slats, fired brick and an orchard wicket"></a>
  <a href="https://maxliebscher.github.io/KonstruktJS/?kind=yardFence&amp;preset=round-pen"><img src="https://maxliebscher.github.io/KonstruktJS/docs/media/yardFence-preset-round-pen.webp" width="32%" alt="Closed round pen with a braced gate"></a>
</p>

Use `estateFence` for an iron or timber boundary. Choose `style` of `'scroll'`, `'plain'` or `'timber'`, `masonry` of `'stone'`, `'brick'` or `'none'`, and `finial` of `'ball'`, `'pyramid'` or `'flat'`. Its default height is 1.65 m (1.15–2.4), plinth 0.46 m (0.18–0.65), bay 2.45 m (1.3–3.2) and bar spacing 0.15 m (0.1–0.22). Masonry steps in courses between the piers. Each masonry bay reports `plinthTop` and `courses`.

The same gate controls apply. Clear widths range from 0.9 to 4.8 m and default to 1.2 for one leaf or 3.2 for two. Set `gate: 'double'` explicitly for the driveway shown in the studio.

For a [round pen](https://maxliebscher.github.io/KonstruktJS/?kind=yardFence&preset=round-pen), select `yardFence` with `style: 'paddock'`. The rails replace the pickets, so `rows` (2, 3 or 4) replaces `gap`. The defaults are 3 rails, 1.35 m height and 2.4 m bay length. A single gate defaults to 1.8 m width. A closed run also has a low kickboard.

```js
const points = Array.from({length: 33}, (_, i) => {
  const angle = 2 * Math.PI * (i % 32) / 32
  return {x: 5.2 * Math.sin(angle), z: -5.2 * Math.cos(angle)}
})
const pen = buildStructure('yardFence', points, {
  style: 'paddock', rows: 3, gate: 'single', gateWidth: 2.15
})
```
