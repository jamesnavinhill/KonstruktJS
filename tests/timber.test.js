import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { build } from '../src/timber/index.js';

const line = [{ x: -3.9, z: 0 }, { x: 3.9, z: 0 }];
const arc = Array.from({ length: 121 }, (_, i) => ({
  x: (i - 60) / 10, z: 1.8 * Math.sin(i / 120 * Math.PI) + 0.008 * (i % 3)
}));
const ring = Array.from({ length: 81 }, (_, i) => ({
  x: 6 * Math.cos(i * Math.PI / 40), z: 6 * Math.sin(i * Math.PI / 40)
}));
const slope = (x, z) => x * 0.08 + z * 0.11;
const parts = (plan, role) => plan.parts.filter(p => p.role === role);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' != ' + b);

function inspect({ group, plan }) {
  assert.ok(group.children.length > 0 && group.children.length <= 2);
  assert.equal(new Set(plan.parts.map(p => p.id)).size, plan.parts.length);
  for (const p of plan.parts) {
    assert.ok(p.role && p.id);
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(Number.isFinite(p.bounds.min[axis]) && Number.isFinite(p.bounds.max[axis]));
      assert.ok(p.bounds.min[axis] < p.bounds.max[axis], p.id);
    }
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3();
  for (const { geometry, material } of group.children) {
    const { position, normal, color, uv } = geometry.attributes;
    for (const attr of [position, normal, color, uv]) {
      assert.equal(attr.count, position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    const indices = geometry.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      const x = indices[i], y = indices[i + 1], z = indices[i + 2];
      a.fromBufferAttribute(position, x);
      b.fromBufferAttribute(position, y).sub(a);
      c.fromBufferAttribute(position, z).sub(a);
      n.fromBufferAttribute(normal, x);
      near(n.length(), 1);
      assert.ok(b.cross(c).dot(n) > 1e-9, 'collapsed or inverted triangle');
      const area = (uv.getX(y) - uv.getX(x)) * (uv.getY(z) - uv.getY(x))
        - (uv.getY(y) - uv.getY(x)) * (uv.getX(z) - uv.getX(x));
      assert.ok(Math.abs(area) > 1e-10, 'collapsed UV triangle');
    }
    geometry.dispose();
    material.dispose();
  }
  return plan;
}

test('pergola preserves anchors, samples each footing, and seats rafters on a level roof', () => {
  const plan = inspect(build('pergola', arc, { trellis: 'both', seed: 12 }, slope));
  assert.deepEqual(plan.anchors[0], arc[0]);
  assert.deepEqual(plan.anchors.at(-1), arc.at(-1));
  assert.ok(plan.anchors.length < arc.length / 2);
  for (const post of parts(plan, 'post')) {
    near(post.bounds.min.y, slope(post.from.x, post.from.z));
    assert.ok(post.zapfen && post.schulterY < post.to.y);
  }
  const rafters = plan.frame.mitglieder.filter(p => p.rolle === 'dachlamelle');
  assert.equal(rafters.filter(p => p.querbalkenAuflager != null).length, plan.bays + 1);
  assert.ok(rafters.every(p => p.ausklinkungen.length === 2));
  const top = parts(plan, 'rafter')[0].bounds.max.y;
  for (const r of parts(plan, 'rafter')) near(r.bounds.max.y, top);
  assert.deepEqual(plan, build('pergola', arc, { trellis: 'both', seed: 12 }, slope).plan);
});

test('open beam ends cover the entire post shoulder and terminal rafter seats', () => {
  const plan = inspect(build('pergola', line));
  const beams = parts(plan, 'beam');
  for (const sign of [-1, 1]) {
    const end = sign < 0 ? 'min' : 'max';
    const posts = parts(plan, 'post').filter(p => sign * p.x > 3.8);
    assert.equal(posts.length, 2);
    for (const post of posts) {
      const beam = beams.find(p => Math.abs(p.z - post.z) < .001 && sign * p.x > 0);
      assert.ok(sign * (beam.bounds[end].x - post.bounds[end].x) > .08);
      near(beam.bounds.min.y, post.schulterY);
      near(beam.bounds[end].x, (sign < 0 ? beam.from : beam.to).x);
    }
  }
});

test('standalone trellis uses one post row and a removable, stepped plinth', () => {
  const on = inspect(build('trellis', line, { plinth: 'left' }, slope));
  const off = inspect(build('trellis', line, { plinth: 'none' }, slope));
  assert.equal(parts(on, 'post').length, on.bays + 1);
  assert.equal(parts(on, 'rafter').length, 0);
  assert.equal(parts(off, 'block').length, 0);
  assert.ok(parts(off, 'lattice').length);
  assert.ok(parts(on, 'coping').length === on.bays);
  for (const p of parts(on, 'block')) near(p.from.y, p.to.y);
  for (let i = 0; i < on.bays; i++) {
    const rail = on.parts.find(p => p.id === 'gitterrahmen-links-' + i + '-unten');
    near(rail.bounds.min.y - parts(on, 'coping')[i].bounds.max.y, 0.06);
  }
});

for (const kind of ['boardwalk', 'stairs']) {
  test(kind + ' maps five infills and four sides to actual railing parts', () => {
    const counts = {};
    for (const railStyle of ['rail', 'cross', 'rope', 'picket', 'horizontal']) {
      const plan = inspect(build(kind, line, { railStyle, railing: 'left' }));
      const rails = parts(plan, 'railing');
      counts[railStyle] = rails.length;
      assert.ok(rails.length && rails.every(p => p.side === 'left' && p.bounds.max.z < 0));
      for (const p of rails.filter(p => p.component === 'post')) near(p.spanneX, p.spanneZ);
      const key = { rope: 'rope', cross: 'cross-brace', picket: 'picket' }[railStyle] ?? 'rail';
      assert.ok(rails.some(p => p.component === key));
    }
    assert.ok(counts.horizontal > counts.rail);
    for (const railing of ['none', 'right', 'both']) {
      const plan = inspect(build(kind, line, { railing }));
      const rails = parts(plan, 'railing');
      assert.equal(rails.length, counts.rail * ({ none: 0, right: 1, both: 2 })[railing]);
      if (railing === 'right') assert.ok(rails.every(p => p.bounds.min.z > 0));
    }
  });
}

test('both deck patterns have bearing members and each pile reaches the terrain', () => {
  for (const pattern of ['across', 'along']) {
    const plan = inspect(build('boardwalk', arc, { pattern, width: 4, deckRise: 1.2 }, slope));
    assert.ok(parts(plan, pattern === 'across' ? 'bearer' : 'sleeper').length > 0);
    const feet = plan.frame.knoten.filter(p => p.rolle === 'fundament');
    assert.ok(feet.length >= 4);
    for (const foot of feet) near(foot.y, slope(foot.x, foot.z) - 0.24);
  }
});

test('stair shoulders support both tread boards, including on a descending path', () => {
  for (const rise of [2.4, -2.4]) {
    const plan = inspect(build('stairs', line, { rise, railing: 'left' }));
    near(plan.stairs.riser * plan.stairs.riseCount, rise);
    const boards = parts(plan, 'tread');
    const cheeks = parts(plan, 'stringer');
    assert.equal(boards.length, 2 * plan.stairs.riseCount);
    for (const [i, board] of boards.entries()) near(cheeks[i].bearingY, board.bounds.min.y + 0.002);
    assert.ok(parts(plan, 'railing').every(p => p.side === 'left' && p.bounds.max.z < 0));
  }
});

test('a broad loop shares its seam, a returning hairpin fails explicitly', () => {
  for (const kind of ['pergola', 'trellis', 'boardwalk']) {
    const plan = inspect(build(kind, ring));
    assert.equal(plan.closed, true);
    const feet = plan.frame.knoten.filter(p => p.rolle === 'fundament');
    const keys = feet.map(p => p.x.toFixed(4) + ',' + p.z.toFixed(4));
    assert.equal(new Set(keys).size, feet.length);
    if (kind === 'pergola') assert.equal(feet.length, plan.bays * 2);
    if (kind === 'trellis') assert.equal(feet.length, plan.bays);
    assert.throws(() => build(kind, [{x: 0,z: 0}, {x: 6,z: 0}, {x: 0,z: 0.1}]), RangeError);
  }
  assert.throws(() => build('stairs', ring), /distinct/);
  assert.throws(() => build('boardwalk', line, {}, () => NaN), /heightAt/);
});
