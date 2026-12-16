# Crossings

For a shallow arch in dressed stone, see the [masonry bridge profile](stone-bridge.md).

Build a span between two deck elevations in world metres.

```js
import { buildStructure } from 'konstruktjs'

const bridge = buildStructure('suspensionBridge',
  [{ x: -3, z: 1 }, { x: 4, z: 1 }],
  { width: 1.25, startY: 1.8, endY: 2.1, sag: 0.38, detail: 'low' }
)
scene.add(bridge.group)
const [start, end] = bridge.plan.connectors
// When the span is removed, call bridge.dispose().
```

All four kinds accept `seed` and `detail` (`'full'` or `'low'`). Low detail preserves the layout, support positions and connector IDs. It reduces curve subdivisions and omits small fittings. Values below are defaults in metres unless marked otherwise.

| Kind | Controls |
| --- | --- |
| `archBridge` | `width` 1.55, `rise` 0.88, `deckRise` 0.28, `bay` 1.2, `plankWidth` 0.18, `gap` 0.012, `railingHeight` 0.95, `railing` both, left, right or none |
| `suspensionBridge` | `width` 1.25, `sag` 0.48, `deckRise` 1.15, `towerHeight` 2.45, `bay` 0.7, `plankWidth` 0.18, `gap` 0.032, `railingHeight` 0.95 |
| `steppingLogs` | `diameter` 0.38, `spacing` 0.56, `height` 0.27, `heightVariation` 0.09, `scatter` 0.48 and `sizeVariation` 0.42 on a 0–1 scale |
| `ropeRail` | `height` 1.05, `bay` 1.6, `diameter` 0.16, `ropeDiameter` 0.032, `sag` 0.1, `rows` 2–4, `infill` net or rails |

Both bridges require an open path. The default landing height is the highest terrain sample across each end plus `deckRise`. Set `startY` or `endY` independently to attach that end to a host deck. The host then supplies the foundation at that end. `plan.connectors` gives the start and end IDs, positions at the walking surface, outward horizontal unit directions and full deck widths. `plan.profile` reports the fitted rise or sag after span and terrain limits.

Pass a [terrain object](terrain.md) to check the deck against banks, water and overhangs. Both bridges accept `freeboard` (0.45 m above water) and `headroom` (1.90 m above deck). A free span can rise by `plan.clearance.lift`. A conflicting fixed landing raises a `RangeError`. Give the landing elevation to a rising `stoneStairs` flight as `endY` for a flush approach.

Logs and rope rails also accept closed paths. Each model exposes `plan.footings` with terrain positions and embed depths. `plan.surfaces` contains the plank or log-top polygons for host-side traversal. Each part's triangle range refers to its material batch. The rope and cable geometry represents a static pose.
