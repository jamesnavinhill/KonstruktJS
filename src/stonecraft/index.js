import { Vector3 } from 'three';
import { preparePath } from '../stone/path.js';
import { assembler, dimension } from './solid.js';
import { dryStone, polygonal } from './masonry.js';
import { boulders } from './boulders.js';
import { gabion } from './gabion.js';
import { courtWall } from './court.js';

const profiles = {
  dryStone: [dryStone, [0.56, 0.30, 1.2], [1.12, 0.45, 2.2]],
  gabion: [gabion, [0.55, 0.35, 1.0], [1.0, 0.4, 1.8]],
  boulders: [boulders, [0.88, 0.30, 1.8], [0.58, 0.15, 1.4]],
  polygonal: [polygonal, [0.42, 0.22, 1.0], [1.45, 0.50, 2.6]],
  courtWall: [courtWall, [0.34, 0.22, 0.70], [1.55, 0.65, 2.6]],
};

export function build(kind, points, options = {}, heightAt = () => 0) {
  if (!Object.hasOwn(profiles, kind)) throw new RangeError('Unknown stonecraft profile.');
  const [generate, widths, heights] = profiles[kind];
  const width = dimension(options.width, ...widths), height = dimension(options.height, ...heights);
  const detail = options.detail ?? 'full';
  if (!['low', 'full'].includes(detail)) throw new RangeError('Choose low or full stone detail.');
  const { anchors, closed, length, at } = preparePath(points, width);
  const plan = { kind, width, height, detail, length, anchors, closed, seed: options.seed ?? 1, parts: [] };
  function ground({ x, z }) {
    const y = heightAt(x, z);
    if (!Number.isFinite(y)) throw new TypeError('heightAt(x, z) must return a finite height in metres.');
    return y;
  }
  const start = at(0);
  const builder = assembler(plan, new Vector3(start.x, ground(start), start.z));
  generate({ plan, at, ground, member: builder.member }, options);
  return builder.finish();
}
