# Vineyard supports

Use the wire guides for host-side vine growth. The generated structure contains bare timber, wire and mounting hardware.

```js
import { buildStructure } from 'konstruktjs'

const wall = buildStructure('wireTrellis',
  [{ x: -3, z: 0 }, { x: 3, z: 0 }],
  { mount: 'wall', side: 'right', rows: 5, standOff: 0.12 }
)
scene.add(wall.group)
const { guides, fasteners, wallAnchors } = wall.plan
```

- **Wire trellis** uses the path as the upright centreline with `mount: 'posts'` or as the façade surface with `mount: 'wall'`. The host supplies the wall. Along +X, `side: 'right'` places the wire toward +Z. `standOff` measures from the post or wall face to the cable axis. Defaults are 1.85 m to the top wire, 2.1 m bays, 0.14 m posts, five rows and 0.12 m brackets.
- **Vine arbor** uses the path as the middle of the access lane. `width` and `height` reserve a clear opening, by default 3.2 × 2.65 m. Defaults are 2.4 m bays, 0.18 m posts and six overhead wire rows. Three training wires run along each side.
- Both accept `wireDiameter` (0.012 m), `sag` (0.045 m per bay), `seed` and `detail` (`'full'` or `'low'`). Small bays limit the sag. Switching detail preserves guide coordinates and attachment IDs.

## Measured layouts

For a wall trellis, `rowHeights` sets 2–10 wire elevations above the path's
ground-level mounting line. Each must be 0–20 m and at least 0.08 m above the
previous row. These values replace the regular `rows` and `height` settings.
Use `rowSags` for one sag per row (0–0.15 m) or `sag` for the whole wall.
Choose sags that keep adjacent wires apart.

```js
const wallPath = [{ x: 0, z: 0 }, { x: 5, z: 0 }]
const facade = buildStructure('wireTrellis', wallPath, {
  mount: 'wall', side: 'right', standOff: 0.12,
  rowHeights: [0.83, 3.02, 5.24],
  rowSags: [0.02, 0.035, 0.05]
})
```

Set `supportWidth` to fit a pergola or arbor to existing post sockets. The
3.1 m path below has post centres at ±0.58 m, leaving 1.04 m between the
posts. Read `plan.supportAxes` and `plan.clearWidth`, or use the same fields
on a [transformed placement](placement.md). On a timber pergola the roof keeps
its own width. On an arbor the available opening is limited to the smaller of
`width` and `supportWidth - postWidth`.

```js
const sockets = [{ x: -1.55, z: 0 }, { x: 1.55, z: 0 }]
const dimensions = { bay: 3.1, supportWidth: 1.16, postWidth: .12 }
const frame = buildStructure('pergola', sockets, dimensions)
const passage = buildStructure('vineArbor', sockets, {
  ...dimensions, rows: 3, sideRows: 0, overhang: .18
})
```

For a post-mounted arbor, `sideRows` sets the number of flank wires on each side
(default 3). `sideRows: 0` removes both flank runs and their attachments while
keeping the arbor frame and canopy. `overhang` measures each lintel extension
from the post axis. It defaults to 0.25 m and must reach at least 0.01 m past
the post face.

A wall-mounted canopy only needs solid mounting points at the chosen stations.

```js
const arbor = buildStructure('vineArbor', wallPath, {
  mount: 'wall', projection: 0.84, mountHeight: 2.55,
  bracketStations: [0.22, 2.4, 4.78], rows: 4
})
```

The wall path follows the façade. Use `side: 'left'` to face the other way.
`projection` (0.68–0.90 m) measures from the
wall face to the outer ledger. `mountHeight` is the minimum clear height from
the highest sampled ground to the rafter underside. `bracketStations` are exact,
strictly increasing arc-length stations in metres where solid pier plates,
through-anchors and knee braces are placed. The first and last brackets must be
within 35% of a bay (at most 0.8 m) of the path ends. Adjacent brackets must
be 0.35 m to 1.35 times the bay length apart. Ledgers extend to the path ends
without adding end brackets. When
`bracketStations` is omitted, generated bay stations, including both ends, are
used. This mount has no uprights or footings.

The wall-arbor plan exposes `bracketStations` and `brackets`. Each bracket entry
has its station, plate and brace IDs, both ledger IDs, and anchor IDs. Canopy
fasteners name the rafter that carries them. These positions and IDs stay the
same at full and low detail.

For a [suspended guide across a lane](measured.md#suspended-wires), supply
two existing socket positions and their independent mounting normals.

Each `plan.guides` entry supplies the wire ID, ordered 3D points and physical radius. A fastener's `guideId` and `sampleIndex` recover its exact point on that curve. `mountPoint` locates the base on the host. `plan.wallAnchors` contains the separate bolt positions and outward normals. `plan.passages` contains four corners per clear arbor opening in bottom-left, bottom-right, top-right, top-left order along the path. All dimensions use metres with Y up.
