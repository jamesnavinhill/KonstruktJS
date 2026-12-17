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

## Under an existing road

The road below is 5.373 m wide. Its two ends sit at 0.09 m. The two
spring points sit at −4.17 m, so the underside reaches −2.549 m at the crown.
The host supplies the road mesh and walking surface.

```js
const crossing = buildStructure('archBridge', [{ x: -4.3, z: 0 }, { x: 4.3, z: 0 }], {
  profile: 'masonry', width: 5.373, clearSpan: 3.78, clearRise: 1.621,
  startY: .09, endY: .09, springYStart: -4.17, springYEnd: -4.17,
  paving: false
}, () => 0)
scene.add(crossing.group)
console.log(crossing.plan.arch.soffit, crossing.plan.connectors)
```

- Masonry accepts exact widths from 0.8 to 6 m and rejects values outside
  that interval. Both connectors report the requested width. Timber keeps
  its original width range.
- `springYStart` and `springYEnd` are independent absolute local elevations.
  An omitted side samples its own dry bank. A supplied spring seats the
  abutment at least 20 mm below the spring, with 360 mm of embedment.
  The arch must fit between the banks and below the deck within the 20% grade limit.
- `paving: false` omits all paving stones and generated walking surfaces.
  Follow `plan.arch.deckLine` for the finished centreline of the host road,
  including any rise needed over the crown. The structural core ends 80 mm
  below that profile.
  The kerbs bear on the core outside the road. `spanBetween` needs
  sockets 460 mm wider than this clear lane for the two parapet caps.
  With the default paving the allowance is 270 mm.
- With a surveyed spring or host paving, the ground sampler may describe
  the road level itself. The core can enter the ground. Terrain objects
  still check the deck against higher ground, water and rock meshes.
- High surveyed abutments and spandrels have separate facing stones at
  full detail. The courses follow the opening and animate with the bridge.
  Low detail keeps the same footings, road profile and soffit samples.
  Both versions use a single stone batch.
  Supply the road yourself or use the bridge recipe below. The cutout through the banks belongs to the host.
  Set vertical earth faces back from the inward stone faces to avoid flicker.
  The canal scene uses a 22 mm setback and extends water into that recess.

### Moving above and below the road

`plan.arch.deckPanels` gives the full-width top quads for an unpaved bridge. Use them as the road surface if your mesh follows the surveyed profile. A custom road can supply its own walk polygons instead. Give the walk query the actual riverbed elevation, even when the construction survey used the road datum.

```js
import { createWalkSurface } from 'konstruktjs'

const walk = createWalkSurface({ heightAt: () => -4.9, waterAt: -4.27 })
walk.add('arch', crossing.plan)  // ceiling and abutments only
walk.add('road', { surfaces: crossing.plan.arch.deckPanels })
walk.sample(0, 0).id                  // 'road'
walk.sample(0, 0, -4.9).headroom     // 2.351 m at the crown
walk.sample(1.7, 0, -4.9).blocked    // true near the spring
```

### Generate the road

The [canal study](https://maxliebscher.github.io/KonstruktJS/demo/fits.html?case=canal&setting=Road&survey=1) places a separate 80 mm wearing course on the unpaved bridge. Use this recipe in place of your own paving. Register the resulting road once, leaving the underlying arch as a separate clearance query.

```js
import { approachTo, roadOnBridge } from 'konstruktjs'

const channel = createWalkSurface({ heightAt: () => -4.9, waterAt: -4.27 })
channel.add('arch', crossing.plan)
const recipe = roadOnBridge(crossing.plan)
const wearing = buildStructure(recipe.kind, recipe.points, recipe.options)
scene.add(wearing.group)
channel.add('road', wearing.plan)

for (const socket of crossing.plan.connectors) {
  const approach = approachTo('road', socket, 3, {
    profile: 'street', startY: socket.position.y, gutterWidth: .25
  })
  const street = buildStructure(approach.kind, approach.points, approach.options, () => .016)
  scene.add(street.group)
  channel.add(socket.id, street.plan)
}
```

`roadOnBridge(plan, {detail, seed})` copies the measured sections in the survey frame. The bridge controls width and height at every station, including the crown. A paved or timber bridge rejects this extra layer. A road approach uses the connector width and elevation with a level cross section so the whole lane meets the deck. The kerbs and gutters lie outside that width. See [road profiles](terrain.md#roads-and-paths).
