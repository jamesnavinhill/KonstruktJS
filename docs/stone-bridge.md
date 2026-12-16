# Masonry arch bridge

`archBridge` keeps its timber profile by default. Choose `profile: 'masonry'` for a dressed-stone segmental arch with tapered voussoirs, a separate keystone, spandrels, edge cornice and a continuous paved deck. [Inspect it from the waterline](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=canal&view=close) or [edit it in the studio](https://maxliebscher.github.io/KonstruktJS/?kind=archBridge&preset=canal).

```js
import { buildStructure } from 'konstruktjs'

const canal = {
  heightAt: x => Math.abs(x) < 1.8 ? -0.8 : 0,
  waterAt: x => Math.abs(x) < 1.8 ? -0.08 : null
}
const bridge = buildStructure('archBridge', [{ x: -3, z: 0 }, { x: 3, z: 0 }], {
  profile: 'masonry', width: 2, deckRise: 0.1, clearRise: 0.55,
  parapet: 'stone'
}, canal)

scene.add(bridge.group)
```

`clearSpan` defaults to the widest contiguous water interval on the route. With a global water level, terrain at or above the surface counts as dry land. A callback can also mask dry areas with `null`. On a dry route the opening leaves a short landing at each end. Set `clearSpan` explicitly to choose another opening.

`clearRise` sets the rise from the spring line to the underside at the keystone. It must stay below half the clear span. `deckRise` sets the requested rise at each bank connector independently of the opening. The solver raises free ends as needed to keep the paved deck within a 20% grade. Read the actual socket heights from `plan.connectors`. The largest end adjustment is `plan.profile.fitLift`.

Fix one bank with `startY` or `endY`, or supply both for two existing landing sockets. In the example above, `startY: .48` keeps the left socket at 0.48 m and lets the opposite bank fit. A fixed socket that cannot meet the arch, freeboard or headroom raises a `RangeError`.

With a terrain object, the bridge uses `freeboard` (0.45 m by default) and `headroom` (1.90 m) through the shared crossing clearance solver. Any additional lift of the whole deck appears in `plan.clearance.lift`. The stone ring stays seated on the banks. This clearance applies to the walking surface. Check the returned underside against the water level for passage below the arch. The abutments must have dry footing positions on both banks.

- `parapet` accepts `stone` (default), `balusters` or `none`; `parapetHeight` defaults to 0.52 m. `railing` selects both sides, left, right or none.
- `plan.arch.clearOutline` is a closed XYZ polyline along the underside, including both spring points and the crown. `springStart` and `springEnd` identify the clear opening ends; `keystoneId` points to the separate keystone part.
- `plan.arch.soffit` contains the underside quads across the bridge width. The same samples are used at full and low detail.
- `plan.surfaces` contains the uninterrupted walkable deck polygons. Their `id` is the individual paving slab ID. The staggered rows retain their IDs and exact contact edges in both detail levels. A walk query can tell which slab is underfoot.

See [terrain and walkable surfaces](terrain.md) for site sampling, water masks, clearance and traversal queries.
