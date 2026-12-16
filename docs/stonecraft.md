# Stonecraft

Pass one of these kinds to `buildStructure(kind, points, options, heightAt)`.
Use local XZ points and metres. The optional terrain callback returns Y.
All five builders accept an unsigned `seed` (default 1) and `detail` (`'full'` or
`'low'`). Low detail keeps the same layout, member IDs and terrain samples.

| Kind | Defaults | Assembly |
| --- | --- | --- |
| `dryStone` | `width: 0.56, height: 1.12, blockLength: 0.44, courseHeight: 0.17, batter: 0.18, coping: true` | Irregular beds, wedged packing stones and upright caps. Batter is the fraction of base width removed at the crown. |
| `polygonal` | `width: 0.42, height: 1.45, stoneSize: 0.48, gap: 0.012, coping: true` | Fitted elevation cells and slab caps. The joint opens at the face while the inner bearing surfaces meet. |
| `gabion` | `width: 0.55, height: 1, bay: 1.8, stoneSize: 0.18, meshSize: 0.10` | Six welded faces around each independently levelled basket. Wire pitch is limited to 80% of target stone size. |
| `boulders` | `width: 0.88, height: 0.58, spacing: 0.82, sizeVariation: 0.74, geology: 'granite'` | Individually seated rocks. Granite has broad lobes, limestone has intersecting cuts and sandstone has eroded beds. |
| `courtWall` | `width: 0.34, height: 1.55, bay: 2.2, plinthHeight: 0.38, capOverhang: 0.06, coping: true` | Lime plaster on both faces, stepped red sandstone plinths, projecting capstones and solid end piers. |

```js
import { buildStructure } from 'konstruktjs'

const wall = buildStructure('dryStone',
  [{ x: -3, z: 0 }, { x: 0, z: -0.8 }, { x: 3, z: 0 }],
  { height: 1.2, batter: 0.22, seed: 17 },
  (x, z) => 0.09 * x + 0.04 * z
)
scene.add(wall.group)
// When removing the assembly, call wall.dispose().
```

The two exposed stone walls store the fitted elevation contour of each stone
in `part.polygon`, with arc station `s` and elevation `y`. A wrapped member may
run past `plan.length` on a closed loop. Gabions expose `plan.baskets` with
terrain extrema, wire divisions and fill counts. Boulder records include
the surveyed ground range and the horizontal fit between their neighbours.

For `courtWall`, the target height is measured from the higher side of each
panel, rounded to the coursing grid. `plan.sections[i].left` and `.right` each
report `groundY`, `groundMin`, `groundMax`, `exposedHeight`, `plinthTopY` and
`samples` along the actual plinth edge. Left of a path heading toward +X is −Z.
The cap bridges both faces. Free ends are tagged in `plan.piers[].end` as
`'start'` or `'end'`. Closed paths have no terminal pier. The generator samples
existing terrain and leaves earthwork and collisions to the host application.

Use `part.material` to find the corresponding mesh. `triangleStart` and
`triangleCount` refer to triangles in that batch. The gabion uses stone and
metal. The courtyard wall uses stone and plaster. Dense baskets are more expensive to generate
than walls. Increase `stoneSize` or split long runs if the mesh budget is reached.
