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

Each `plan.guides` entry supplies the wire ID, ordered 3D points and physical radius. A fastener's `guideId` and `sampleIndex` recover its exact point on that curve. `mountPoint` locates the base on the host. `plan.wallAnchors` contains the separate bolt positions and outward normals. `plan.passages` contains four corners per clear arbor opening in bottom-left, bottom-right, top-right, top-left order along the path. All dimensions use metres with Y up.
