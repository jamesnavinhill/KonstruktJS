# Swimming pool

Use two points 4–25 metres apart for the centre of each short wall. The first point marks the shallow end and the second marks the deep end. Reversing the points also moves the steps and the roller.

```js
import { buildStructure } from 'konstruktjs'

const basin = buildStructure('pool', [{ x: -4, z: 0 }, { x: 4, z: 0 }], {
  width: 3.8, entry: 'corner', floor: 'slope', shallowDepth: 1.05, depth: 1.65,
  finish: 'mosaic', stone: 'limestone'
}, (x, z) => 0.035 * x + 0.01 * z)
scene.add(basin.group)
const { waterline, surfaces, pool } = basin.plan
const wetBed = surfaces.filter(s => ['floor', 'ledge', 'tread'].includes(s.role))
const litres = Math.round(pool.volume * 1000)
// Call basin.dispose() when the pool leaves the scene.
```

The model includes the foundation, walls, lining, steps, mitred coping and fittings. Use the four points of `plan.waterline` for a host water surface. For a terrain cut, project the `foundation` surface into XZ. The separate [poolCoping](workshop.md#garden) kind builds a rounded surround for an existing opening.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `width` | 3.8 | Clear width in metres, 2–10 |
| `floor` | `slope` | `flat` uses the full depth everywhere below the steps. `slope` starts after a shallow landing or at the first wall for an open entry. |
| `depth`, `shallowDepth` | 1.65, 1.05 | Metres below the waterline. The deep end spans 0.9–2.6. The shallow end spans 0.65 up to the deep depth. Equal depths produce a flat bed. |
| `entry` | `wide` | Full-width stairs, a submerged shelf followed by stairs (`ledge`), a flight along local +Z (`corner`), or `none` |
| `finish` | `mosaic` | `mosaic`, `sand`, `basalt`, `terracotta` |
| `stone` | `limestone` | `limestone`, `slate`, `sandstone` |
| `copingWidth` | 0.34 | Width of the rim outside the opening, 0.25–0.65 m |
| `cover`, `progress` | `none`, 0 | Choose `slatted` to fit a roller at the deep end. Progress runs from 0 (rolled up) to 1 (closed). |
| `detail`, `seed` | `full`, 13 | `low` simplifies edge profiles and fittings and uses a smaller lining map. The seed varies stone tones and glazing. |

## Levels and water capacity

The rim clears the highest sampled terrain by 0.12 m. The waterline stays 0.125 m below it. The foundation reaches below both the deep floor and the lowest site sample. `plan.footings` gives perimeter terrain contacts and their embed depths. The host owns grading and excavation.

- `plan.pool` gives the clear `length` and `width`, absolute `rimY`, `waterY` and `foundationY`, the fitted options, `wallWidth`, `stepCount` and `entryLength`. `slopeStart` measures distance from the first wall and equals the length for a flat bed. `plan.width` includes the coping.
- `plan.waterline` starts at the shallow wall on local −Z, follows that side to the deep end and returns along +Z. With the corners named A, B, C, D, use A–D–B and B–D–C for upward-facing triangles.
- `plan.surfaces` includes `waterline`, `foundation`, `coping` and the exposed `floor`, `tread` and `ledge` rectangles. These wet rectangles partition the entire opening, including the lane beside a corner flight.
- `plan.pool.area` is the horizontal water area in m². `volume` in m³ integrates each wet rectangle using its projected area and mean water depth. It accounts for every step and the shelf. Small fittings and the floating cover are excluded from displacement.
- The `tile` material owns a repeating linear RGBA map with metre-scale UVs. Disposing the model releases that texture.
- At distant coordinates, preserve each mesh's `position` when reading raw vertex buffers. The buffers use a shared local origin to keep millimetre details intact. Plan points and bounds stay in the original survey frame.

## Move a slatted cover

```js
import { buildStructure, createCoverRig } from 'konstruktjs'

const pool = buildStructure('pool', [{ x: -4, z: 0 }, { x: 4, z: 0 }],
  { cover: 'slatted', progress: 0.25 })
const rig = createCoverRig(pool)
scene.add(rig.group)
rig.setProgress(0.8) // absolute position, without rebuilding the basin

// When finished
scene.remove(rig.group)
rig.dispose()
pool.dispose()
```

Add the rig group alone. It includes the basin and shares the model's materials. The host schedules rendering. `plan.cover` records the baked slat count, pitch, width, winding radius, tip and travel direction. Read `rig.progress`, `rig.radius` and `rig.tip` for the live pose. Positions and radii use model-local metres. The source plan and bounds retain the baked pose.
