# Garden, furniture, play and household fixtures

Give a rigid object two endpoints in the XZ plane. The distance between them sets its length. From the first point, +X runs toward the second and local +Z runs to the right. Height is measured along Y. Reverse the endpoints to face the other way. The model stays level while feet and embedded edges follow the survey. A steep site can leave a high step on the low side.

Call `axisLimits(kind)` to read the accepted length range in metres. It returns `undefined` for path-based kinds. In the studio, a **Length** or **Diameter** slider resizes a rigid footprint around its centre. Drag either handle in **Edit path** to rotate or reposition it.

## Garden

| Kind | Axis | Options and output |
| --- | --- | --- |
| `roseArch` | 0.5–12 m of passage | `width` 1.6, `height` 2.55, `finish` green, ivory or black. `plan.guides` follows each bent rib. The straight sides have a minimum height of 1.48 m. Select `frame: 'timber'` for timber ribs, curved ties, a side `trellis` (grid, diamond or none) and adjustable `lattice` and `tieSpacing`. |
| `pavilion` | 1.6–12 m | `width` 3.4, `height` 2.35, `deckRise` 0.28, `freeboard` 0.45 above [water](terrain.md), `rise` 1.0, `roof` verdigris, clay or slate. `railing` both, left, right or none. Read the fitted level from `plan.deckY`. |
| `gazebo` | Centre and direction | The entrance faces the second point. Choose a square, hexagonal or octagonal frame. `plan.gazebo.entrance` records the landing, clear width, clear height and two jambs. The stair count adapts to terrain and freeboard. |
| `greenhouse` | 3–20 m | Space the frames with `bay`. Choose a gable, arched glass roof or film tunnel. Read section ribs, glazing, threshold and vent hinges from `plan.greenhouse`. A hinged leaf surveys the entire outward swing before setting a level sill. [Operate the door and vent](placement.md#moving-parts). |
| `shelter` | 2.4–18 m | A cycle shelter can include `racks` at a chosen `rackSpacing`. Switch to `stop`, `shed` or `market` for other wall and access arrangements. `plan.shelter` reports usable entrances, floor panels and rack anchors. |
| `shadeSail` | 1.5–10 m | `width` 3.7, `height` 2.4, `rise` 0.85 and `sag` 0.23. Four corner sockets identify the high and low ties. Set `mount: 'wall'` for a ledger at the back edge, two masts and guy ropes. `plan.wallAnchors` locates each bolt at the host wall. |
| `raisedBed` | 0.5–10 m | `width` 1.28, `height` 0.72. Sides extend to the low point of the plot. |
| `planter` | 0.5–5 m | `width` 0.62, `height` 0.59. A raised base rests on feet. Both boxes accept `finish` cedar, green or charcoal and `soil` true or false. Add a `trellis` (grid or diamond), `trellisHeight` and `lattice` pitch. Each lath has a world-space segment in `plan.guides`. |
| `poolCoping` | 1.3–25 m inside length | Inside `width` 3.1, slab `depth` 0.36, corner `radius` 0.52, `height` 0.15, `slabLength` 0.62. Choose `stone` limestone, slate or sandstone. `plan.waterline` supplies an ordered polygon for the host water surface. |

The studio fills the pool with a display surface. The exported structure contains edge stones and lining. A host should cut the terrain inside the polygon. Filled planters supply a usable rectangle in `plan.planting.points`. Here is a placement grid in the same frame as the structure.

```js
import { Vector3 } from 'three'
import { buildStructure } from 'konstruktjs'

const bed = buildStructure('raisedBed', [{x: 0, z: 0}, {x: 3, z: 1}])
const [a, b, , d] = bed.plan.planting.points.map(p => new Vector3(p.x, p.y, p.z))
const points = []
for (let i = 0; i < 6; i++) {
  for (let j = 0; j < 2; j++) {
    points.push(a.clone().lerp(b, (i + .5) / 6)
      .addScaledVector(d.clone().sub(a), (j + .5) / 2))
  }
}
```

## Outdoor furniture

| Kind | Axis | Options |
| --- | --- | --- |
| `bench` | 0.65–5 m | Seat `width` 0.49, `height` 0.45, `frame` iron or wood. Toggle `back` and `arms`. Faces local +Z. |
| `table` | 0.65–5 m | `width` 0.89, `height` 0.76, `frame` wood or iron. The top has a `tabletop` surface. |
| `lounge` | 0.62–8 m | `width` 0.92, `height` 0.39, `back`, `frame` wood or charcoal and `fabric`. The cushion count follows the length. End sockets let you continue a row. |
| `parasol` | 1.2–6 m diameter | `height` 2.3, `rise` 0.68, `ribs` 6–16, `stripes`, `valance` and `fabric`. |

Fabric colours are `sand`, `sage` and `rust`. Both seating kinds return a surface labelled `seat`. The host supplies any characters or interactions.

## Play

| Kind | Axis | Options |
| --- | --- | --- |
| `playTower` | 1.05–4 m | `width` 1.8, platform `height` 1.35, `headroom` 2.03 to the top of the roof frame, `railingHeight` 0.91. Choose `roof` clay, slate, verdigris or none. `openings` defaults to `['start','end']` and also accepts `left` and `right`. |
| `playFrame` | Swing 2.4–6 m, net 1.8–8 m, arch 2–12 m | Call `axisLimits('playFrame', {mode})` for the working range. Choose `mode` and `width`. For a swing set `seatCount` to 1 or 2 and `angle` from −45° to 45°. Each seat has a pivot, a unit axis and an array of moving part IDs in `plan.playFrame.seats`. Set the seat angles independently with [`createMotionRig`](placement.md#moving-parts). |
| `ladder` | 0.5–3 m horizontal run | `width` 0.68, `spacing` 0.24, `handles` and `rungs` round or flat. |
| `climbingNet` | 0.5–5 m run | `width` 1.52, `spacing` 0.235 and `sag` 0.13. The two sets of ropes use the same displaced intersection points. |
| `slide` | 1.1–7 m run | `width` 0.76, `color` teal, rust or honey. Returns slide strips and a landing clearance polygon. |
| `balanceBeam` | 0.6–8 m | `width` 0.19, `height` 0.41, `section` round or flat. |
| `sandbox` | 1–6 m | `width` 2.3, `height` 0.28. Choose `shape` box, round or boat. Set `shade: true`, `shadeHeight` and `fabric` for a canopy. Sand surfaces are queryable. |

For a tower, ladder, net or slide, `endY` sets an absolute deck elevation and overrides the relative `height`. Access modules run from the ground to the platform. Connectors are `{ id, position, direction, width }` in local metres. Both helpers below return plain input recipes, so you can inspect them or defer compilation.

```js
import { buildStructure, spanBetween, approachTo } from 'konstruktjs'

const terrain = (x, z) => .04 * x
const tower = x => buildStructure('playTower',
  [{x: x-1, z: 0}, {x: x+1, z: 0}],
  {width: 2, roof: 'none'}, terrain)
const left = tower(-3)
const right = tower(3)
const [entry, from] = left.plan.connectors
const [to] = right.plan.connectors
const span = spanBetween('suspensionBridge', from, to, {width: 1.1, sag: .22})
const approach = approachTo('ladder', entry, .8)
const build = r => buildStructure(r.kind, r.points, r.options, terrain)
const models = [left, right, build(span), build(approach)]
for (const model of models) scene.add(model.group)
```

For a covered span, use `spanBetween('timberBridge', from, to, {style:'covered'})`. Timber spans run from 1.8 to 80 m. The helper reserves 0.36 m of total width for the two eaves, 0.09 m for open trusses and 0.05 m for a plain deck. The host supplies bearings at fixed ends. Stairs and abutments only fit at free ends. A fixed landing that conflicts with water, a hillside or a rock shelf raises a `RangeError`. Test clearances above the span when joining two roofed structures.
The sockets must face each other along one straight line. The span helper reserves 0.38 m for suspension portals or 0.05 m for arch rail trim across the total width. Check overhead space and surrounding clearances in the host. A deck supplies bearing at a connected end. See the [complete assembly](../demo/playground.js) for a roofed lookout, two approaches, a slide and a balance course. This is a visual construction kit for scenes and games.

## Household fixtures

| Kind | Axis | Options and output |
| --- | --- | --- |
| `rainBarrel` | 0.5–1.3 m diameter | `style` oak or steel, `height` 0.98, `pipe` true, `fill` 0–0.94. [Water ports and changing the level](#rainwater) |
| `compostBin` | 0.6–6 m | `width` 1.06, `height` 0.97, `bays` 1–5, `open` for the first bay, `fill` 0–0.91. Each bay reserves working space at the front. |
| `clothesline` | 1.2–12 m | `width` 1.22, `height` 1.83, `rows` 1–8 and `sag` 0.13. Use `plan.guides` for the lines and `plan.connectors` for the eyelets. |
| `bedEdge` | Open or closed path | Rolled steel in `corten`, `zinc` or `black` finish. `height` 0.125, peg `spacing` 0.86. |

All kinds accept a seed and an optional `detail` setting. Simple rectilinear assemblies can have identical triangle counts at both levels. The studio exposes the controls that affect the chosen example.

## Rainwater

The supply connects at `inlet`. A stream from the downpipe starts at `discharge`
and ends on the water surface. The tap opens at `outlet`. With `pipe: false`
the top inlet and tap remain, and there is no discharge port. Each spout
reports its outside `width` and clear `boreDiameter` in metres. The diameters
across the inner flats are 0.074 m at the downpipe and 0.028 m at the tap in
both detail levels. The short recesses model the visible ends of the fittings.

```js
import { buildStructure, createRainBarrelRig } from 'konstruktjs'

const barrel = buildStructure('rainBarrel', [{x: 0, z: 0}, {x: .78, z: 0}], { fill: 0 })
const pipe = barrel.plan.connectors.find(c => c.id === 'discharge')
const tank = createRainBarrelRig(barrel)
scene.add(tank.group)
tank.setFill(.65)
console.log(pipe.position, pipe.direction, pipe.boreDiameter, tank.waterCenter)
// When the view is removed
tank.dispose()
barrel.dispose()
```

`fill` measures height from the base as a fraction of the barrel height.
`setFill` accepts 0 through 0.94. At or below 0.06 the surface is hidden,
`waterCenter` is null and `waterline` is empty. The view moves and scales one
water mesh, even for an initially empty barrel. It shares the stationary
geometry and leaves the original plan intact. The host owns the clock,
stream geometry and flow rates. [Try filling and draining the barrel](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=rain).

For static placement, `plan.barrel` describes the base, axis, height, fill
and inside radii at evenly spaced levels. `describePlacement` transforms
the water centre, waterline, ports and up direction into the host frame.
