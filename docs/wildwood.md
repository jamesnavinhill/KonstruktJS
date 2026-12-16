# Wildwood

Five path-based assemblies share the [KonstruktJS API](API.md). Coordinates, elevations and dimensions use metres. Each build accepts `seed` (default 7) and `detail` (`'full'` or `'low'`). Low detail retains the supports and changes the number of facets, branch samples and small accessories.

```js
import { buildStructure } from 'konstruktjs'

const path = [{ x: -3, z: 0 }, { x: 0, z: .6 }, { x: 3, z: 0 }]
const hedge = buildStructure('deadHedge', path, {
  style: 'prunings', height: .9, width: .44, seed: 32
}, (x, z) => .08 * x - .03 * z)
scene.add(hedge.group)
// Call hedge.dispose() when removing it.
```

| Kind | Settings and defaults | What the plan records |
| --- | --- | --- |
| `deadHedge` | `style: 'brush'` holds fine forked brush between peeled timber stakes. `'prunings'` uses thicker open branches and steel. Override with `stakes: 'wood' \| 'metal'`. Fill `height: .96`, inside `width: .45`, pair `spacing: 1`, `density: 1` (0.6–1.4). | Paired `frames`, `branchCount`, `maximumFillHeight`, sampled bearings and fork roots. |
| `wattle` | `height: .95`, stake `spacing: .38`, rod `diameter: .026`. | Continuous alternating courses. A closed run uses an even number of bays. |
| `hurdle` | `height: 1.12`, target `bay: 1.8`, rod `diameter: .032`. | Level hazel `panels` step over the terrain and share end posts. |
| `livingWillow` | `height: 1.55`, root `spacing: .36`, rod `diameter: .028`, `sprouts: true`. | Rooted diagonals, interlaced crossings and individual `guides`. |
| `fascine` | Bundle `diameter: .3`, binding `spacing: .7`, `layers: 2` (1–3). | Concentric `bundles`, `tieStations`, lashings and driven pins. |

Each part has a material, bounds and a triangle range in its primary mesh. A wooden member's `cutStart` and `cutCount` refer to the separate `endgrain` mesh. `plan.contacts` records design connections. The brush solver limits sag over sampled bearing points. Real branches can still intersect between samples, especially on tight curves. This is a visual approximation of piled wood.

## Train an optional WeedsJS climber

`livingWillow` emits plain data and has no plant package dependency. Each guide has 3D `points` relative to the structure, a support `radius`, an `origin` and `normal` for the planting plane, local XY `path` coordinates and corresponding signed `depth` offsets. This example uses a rising guide on a gentle slope.

```js
import { createWallPlant } from 'weedsjs'

const willow = buildStructure('livingWillow', path, { sprouts: false })
const { origin, normal, path: guide, depth, radius } = willow.plan.guides[0]
function depthAt(x, y) {
  let i = 1
  while (i < guide.length - 1 && y > guide[i][1]) i++
  const a = guide[i - 1][1], b = guide[i][1]
  const t = Math.max(0, Math.min(1, (y - a) / (b - a)))
  return radius + depth[i - 1] + t * (depth[i] - depth[i - 1])
}
const ivy = createWallPlant({ species: 'ivy', origin, normal, path: guide, depthAt })
scene.add(willow.group, ivy.group)
// During your existing render pass
ivy.update(camera, seconds, .45)
// Dispose both objects when removing the planting.
```

For offline geometry, pass `{ path: guide, depthAt }` to `createPlantGeometry` from `weedsjs/geometry` and place that local mesh on the same plane. Rebuild the plant when the guide changes.
