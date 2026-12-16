# Masonry end joints

Use `plan.endPlanes.start` and `.end` on a `vineyardWall`, `gardenPortal`, `arcade` or `balustrade` to align the masonry. Each plane gives an `axisPoint` at bearing height, an `outwardTangent` of unit length, `leftFaceDistance`, `rightFaceDistance` and `bearingY`. The two planes are `null` on a closed path. A [placed copy](placement.md) reports these values in its new frame.

### Choosing an end treatment

- A free end defaults to `{ flushCut: false, support: 'terminal', copingInset: 0 }`. Set each end independently under `ends.start` or `ends.end`.
- A `terminal` end owns its pier or post. Use `shared` at the matching end of the neighbour so the joint has just one support. Use `none` where no support is needed. The corresponding `supportOwner` is `piece`, `assembly` or `none`.
- `flushCut: true` trims the local end members at the plane and closes their cut faces. An owned terminal remains whole. A distant bend that crosses the same plane stays intact. The reported `decorativeOverhang` measures the projection before trimming.
- `copingInset` shortens only the coping, in metres. Leave at least 0.12 m of coping on the affected section. The wall body still meets the joint.

### A portal with a right-angle return

The left wall carries an iron rail. The portal and the right wall have bare coping. Align both straight joints by the path endpoints, then start the return on the near face of the right wall. This example runs along +X and turns toward −Z with equal wall widths.

```js
import { Matrix4 } from 'three'
import { prepareStructure } from 'konstruktjs'

const run = (x0, x1) => [{ x: x0, z: 0 }, { x: x1, z: 0 }]
const wall = { width: .63, height: 2.55, finish: 'rubble', buttresses: false,
  niches: 'none', parapet: 'none' }
const owner = { flushCut: true, support: 'terminal' }
const shared = { flushCut: true, support: 'shared' }
const left = prepareStructure('vineyardWall', run(-5.4, -1.7), {
  ...wall, parapet: 'iron', ends: { end: owner }
})
const portal = prepareStructure('gardenPortal', run(-1.7, 1.7), {
  ...wall, finish: 'sandstone', openingWidth: 1.68, openingHeight: 2.11,
  gate: 'double', door: 'green', ends: { start: shared, end: owner }
})
const right = prepareStructure('vineyardWall', run(1.7, 5.4), {
  ...wall, ends: { start: shared, end: owner }
})

const joint = right.plan.endPlanes.end
const x = joint.axisPoint.x - wall.width / 2
const z = joint.axisPoint.z - joint.leftFaceDistance
const copingInset = right.plan.crowns.at(-1).width / 2 - joint.leftFaceDistance
const corner = prepareStructure('vineyardWall', [{ x: 0, z: 0 }, { x: 0, z: -3 }], {
  ...wall, ends: { start: { ...shared, copingInset } }
})

const pieces = { left, portal, right, corner }
const rows = Object.entries(pieces).map(([id, kit]) => {
  const matrix = new Matrix4()
  if (kit === corner) matrix.makeTranslation(x, 0, z)
  return kit.instantiate([{ id, matrix }])
})
scene.add(...rows.map(row => row.group))

// After removing the assembly, dispose the kits and their rows.
function dispose() {
  for (const kit of Object.values(pieces)) kit.dispose()
}
```

Open the [terrace study](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=terrace&survey=1) to view the three joints. Use **Reverse** to inspect the inner face of the return.
