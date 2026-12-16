# Credits and redistribution

Sandstone Gorge generates its cliffs in a worker using the planner and V10 field compiler from [Procedural Rock & Cliff Lab](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs/tree/94629eade34721599755b22243a5b3766f59fa98), copyright (c) 2026 Max Liebscher. The demo module `demo/cliffs.js` is distributed under the [MIT license](LICENSE). Regenerate it with `node tools/cliffs.mjs /path/to/threejs-procedural-rocks-cliffs`. It stays outside the library package. The banks also use the WeedsJS plant meshes described below.

KonstruktJS includes construction routines adapted from the author's Garden Designer project. The split-rail joinery and terrain routines in `src/fences` include code from [Split Rail Fence Lab](https://github.com/maxliebscher/SplitRailFenceThreejs), copyright © 2026 Split Rail Fence contributors, used under the [MIT license](docs/SPLIT-RAIL-LICENSE.txt).

The studio garden uses a small set of mesh templates generated with [WeedsJS](https://github.com/maxliebscher/WeedsJS) 0.19.1, copyright © 2026 maxliebscher, MIT. Its license text is identical to [LICENSE](LICENSE). To regenerate `demo/plants.glb`, run `node tools/plants.mjs /path/to/WeedsJS` with that checkout and its dependencies installed. Add `--trail` to regenerate the extra plants in `demo/brook.glb`. Both files belong to the demonstration gardens and carry the full MIT license in `asset.extras.license`.

The brook garden uses original models and motion routines from [animaJS](https://github.com/maxliebscher/animaJS) 0.3.0, copyright © 2026 maxliebscher, MIT. The robin, blackbird, peacock butterfly and brimstone are the four scenes in `demo/wildlife.glb`. The GLB retains the full license in its asset metadata. The motion bundle in `demo/animajs.js` uses the same [MIT license](LICENSE). Regenerate both with `node tools/wildlife.mjs /path/to/animaJS` from the source checkout. The package and exported structures omit the plant and animal assets.

The lab and minimal scene use [Three.js](https://github.com/mrdoob/three.js), including OrbitControls and glTF tools, under its [MIT license](https://github.com/mrdoob/three.js/blob/dev/LICENSE). A copy is included in the static build under `docs/THREE-LICENSE.txt`. The library uses the host's Three.js as a peer dependency.

The screenshots in this repository are renders of the included examples. Wood and stone textures are generated in JavaScript. No reference photos, downloaded texture packs, external fonts or remote asset servers are used.
