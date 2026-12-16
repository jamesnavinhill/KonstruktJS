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

function inspectWoodRanges({ group, plan }) {
  const wood = group.children.find(child => child.name === 'wood');
  assert.ok(wood?.geometry?.index, 'timber assembly has one indexed wood batch');
  const { geometry } = wood;
  const totalTriangles = geometry.index.count / 3;
  let cursor = 0;
  const axes = ['x', 'y', 'z'];
  for (const part of plan.parts) {
    assert.equal(part.material, 'wood', part.id);
    assert.ok(Number.isInteger(part.triangleStart), part.id + ' triangleStart');
    assert.ok(Number.isInteger(part.triangleCount) && part.triangleCount > 0, part.id + ' triangleCount');
    assert.equal(part.triangleStart, cursor, part.id + ' starts at the next emitted triangle');

    const min = { x: Infinity, y: Infinity, z: Infinity };
    const max = { x: -Infinity, y: -Infinity, z: -Infinity };
    const firstIndex = part.triangleStart * 3;
    const lastIndex = (part.triangleStart + part.triangleCount) * 3;
    for (let i = firstIndex; i < lastIndex; i += 1) {
      const vertex = geometry.index.getX(i);
      for (const axis of axes) {
        const value = geometry.attributes.position.getComponent(vertex, axes.indexOf(axis));
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
      }
    }
    for (const axis of axes) {
      near(part.bounds.min[axis], min[axis]);
      near(part.bounds.max[axis], max[axis]);
    }
    cursor += part.triangleCount;
  }
  assert.equal(cursor, totalTriangles, 'part ranges cover the final wood batch exactly');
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
  test(kind + ' maps every railing style and side to exact final-batch part ranges', () => {
    for (const railStyle of ['rail', 'cross', 'rope', 'picket', 'horizontal']) {
      let oneSideCount = 0;
      for (const railing of ['none', 'left', 'right', 'both']) {
        const result = build(kind, line, { railStyle, railing });
        const plan = inspect(result);
        inspectWoodRanges(result);
        const rails = parts(plan, 'railing');
        if (railing === 'none') assert.equal(rails.length, 0);
        if (railing === 'left') {
          oneSideCount = rails.length;
          assert.ok(rails.length && rails.every(p => p.side === 'left' && p.bounds.max.z < 0));
          for (const p of rails.filter(p => p.component === 'post')) near(p.spanneX, p.spanneZ);
          const key = { rope: 'rope', cross: 'cross-brace', picket: 'picket' }[railStyle] ?? 'rail';
          assert.ok(rails.some(p => p.component === key));
        }
        if (railing === 'right') assert.ok(rails.length === oneSideCount && rails.every(p => p.side === 'right' && p.bounds.min.z > 0));
        if (railing === 'both') {
          assert.equal(rails.length, oneSideCount * 2);
          assert.equal(rails.filter(p => p.side === 'left').length, oneSideCount);
          assert.equal(rails.filter(p => p.side === 'right').length, oneSideCount);
        }
      }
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
    const result = build('stairs', line, { rise, railing: 'left' });
    const plan = inspect(result);
    inspectWoodRanges(result);
    near(plan.stairs.riser * plan.stairs.riseCount, rise);
    const boards = parts(plan, 'tread');
    const cheeks = parts(plan, 'stringer');
    assert.equal(boards.length, 2 * plan.stairs.riseCount);
    for (const [i, board] of boards.entries()) near(cheeks[i].bearingY, board.bounds.min.y + 0.002);
    assert.ok(parts(plan, 'railing').every(p => p.side === 'left' && p.bounds.max.z < 0));
  }
});

test('descending stairs retain exact member ranges for every railing style', () => {
  for (const railStyle of ['rail', 'cross', 'rope', 'picket', 'horizontal']) {
    const result = build('stairs', line, { rise: -2.4, railing: 'both', railStyle });
    const plan = inspect(result);
    inspectWoodRanges(result);
    const rails = parts(plan, 'railing');
    assert.ok(rails.some(part => part.side === 'left'));
    assert.ok(rails.some(part => part.side === 'right'));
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

test('pergola, trellis, and boardwalk seats keep their construction reveals', () => {
  const pergola = build('pergola', line, { trellis: 'both', plinth: 'both' });
  try {
    assert.equal(parts(pergola.plan, 'post').length, 8);
    const upperCourse = pergola.plan.parts.find(part => part.id === 'mauer-rechts-0-2-0');
    const lowerCourse = pergola.plan.parts.find(part => part.id === 'mauer-rechts-0-3-0');
    near(upperCourse.bounds.min.y, lowerCourse.bounds.max.y);
    assert.ok(upperCourse.bounds.min.y < 0, 'the first course beds below grade');
    const post = pergola.plan.parts.find(part => part.id === 'r0-pfosten-links');
    const frame = pergola.plan.parts.find(part => part.id === 'gitterrahmen-links-0-unten');
    assert.ok(frame.bounds.min.z > post.bounds.min.z + 0.004, 'the panel is recessed from the post face');
    const rail = pergola.plan.frame.mitglieder.find(member => member.id === 'gitterrahmen-links-0-unten');
    const stile = pergola.plan.frame.mitglieder.find(member => member.id === 'gitterrahmen-links-0-links');
    assert.ok(rail.breite > stile.hoehe + 0.007, 'horizontal frame members seat proud of the recessed stiles');
  } finally {
    for (const child of pergola.group.children) { child.geometry.dispose(); child.material.dispose(); }
  }

  const trellis = build('trellis', line, { plinth: 'left' });
  try {
    const post = parts(trellis.plan, 'post')[0];
    const frame = parts(trellis.plan, 'panel-frame').find(part => part.id === 'gitterrahmen-links-0-unten');
    assert.ok(frame.bounds.min.z > post.bounds.min.z + 0.004);
    const upperCourse = trellis.plan.parts.find(part => part.id === 'mauer-links-0-2-0');
    const lowerCourse = trellis.plan.parts.find(part => part.id === 'mauer-links-0-3-0');
    near(upperCourse.bounds.min.y, lowerCourse.bounds.max.y);
  } finally {
    for (const child of trellis.group.children) { child.geometry.dispose(); child.material.dispose(); }
  }

  const boardwalk = build('boardwalk', line);
  try {
    const bearers = parts(boardwalk.plan, 'bearer'), piles = parts(boardwalk.plan, 'pile');
    for (const bearer of bearers) {
      const housedHeads = piles.filter(pile =>
        pile.bounds.min.x <= bearer.bounds.max.x && pile.bounds.max.x >= bearer.bounds.min.x
        && pile.bounds.min.z <= bearer.bounds.max.z && pile.bounds.max.z >= bearer.bounds.min.z
        && pile.bounds.max.y > bearer.bounds.min.y);
      assert.ok(housedHeads.some(pile => pile.bounds.max.y < bearer.bounds.max.y), bearer.id + ' houses the pile head');
    }
  } finally {
    for (const child of boardwalk.group.children) { child.geometry.dispose(); child.material.dispose(); }
  }
});

test('stair tread ends lap the stringer stations and braces start on tie shoulders', () => {
  const stairs = build('stairs', line);
  try {
    const stringers = parts(stairs.plan, 'stringer'), treads = parts(stairs.plan, 'tread');
    assert.ok(stringers[0].bounds.min.x > treads[0].bounds.min.x + 0.004, 'the first stringer end grain steps back');
    const rearLaps = stringers.flatMap(stringer => treads.map(tread => tread.bounds.max.x - stringer.bounds.max.x))
      .filter(overhang => overhang > 0.006 && overhang < 0.010);
    assert.ok(rearLaps.length, 'a rear tread board laps each exposed stringer end plate');

    const members = stairs.plan.frame.mitglieder;
    const joints = new Map(stairs.plan.frame.knoten.map(node => [node.id, node]));
    const brace = members.find(member => member.rolle === 'querstrebe' && member.schnittVon);
    assert.ok(brace, 'a transverse brace has a cut seat');
    const braceStart = joints.get(brace.von);
    const tie = members.find(member => member.rolle === 'querriegel'
      && [member.von, member.bis].some(id => {
        const node = joints.get(id);
        return Math.abs(node.x - braceStart.x) < 1e-5 && Math.abs(node.z - braceStart.z) < 1e-5;
      }));
    assert.ok(tie, 'the brace is housed at a transverse tie end');
    const bearing = [joints.get(tie.von), joints.get(tie.bis)].find(node =>
      Math.abs(node.x - braceStart.x) < 1e-5 && Math.abs(node.z - braceStart.z) < 1e-5);
    assert.ok(bearing);
    near(brace.schnittVon.punkt.y, bearing.y + tie.staerke * 0.5);
  } finally {
    for (const child of stairs.group.children) { child.geometry.dispose(); child.material.dispose(); }
  }
});
