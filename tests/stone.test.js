import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { build } from '../src/stone/index.js';

const straight = [{ x: -3.6, z: 0 }, { x: 3.6, z: 0 }];
const arc = Array.from({ length: 81 }, (_, i) => {
  const t = i / 40 - 1;
  return { x: t * 3.2, z: t * t * 0.95 + 0.011 * Math.sin(i * 2.7) };
});
const ring = Array.from({ length: 33 }, (_, i) => ({
  x: Math.cos(i * Math.PI / 16) * 4, z: Math.sin(i * Math.PI / 16) * 4,
}));
const slope = (x, z) => 0.13 * x - 0.06 * z;
const near = (a, b, precision = 1e-6) => assert.ok(Math.abs(a - b) <= precision, a + ' != ' + b);

function inspectMesh({ group, plan }) {
  assert.equal(group.children.length, 1);
  const { geometry, material } = group.children[0];
  assert.equal(material.name, 'stone');
  const { position, normal, uv, color } = geometry.attributes;
  assert.equal(position.count, plan.parts.reduce((n, p) => n + p.triangleCount * 3, 0));
  assert.ok(position.count > 0);
  for (const attr of [position, normal, uv, color]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  // Check each stone independently. Quantization would mask tiny seams at
  // the bevels, so require exactly reversed edge pairs in the emitted floats.
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), cross = new Vector3();
  for (const part of plan.parts) {
    const edges = new Map(), ids = new Map();
    const id = v => {
      const key = v.x + '/' + v.y + '/' + v.z;
      if (!ids.has(key)) ids.set(key, ids.size);
      return ids.get(key);
    };
    const edge = (i, j) => {
      const key = i * 64 + j;
      assert.ok(!edges.has(key), part.name + ' repeated edge');
      edges.set(key, j * 64 + i);
    };
    let volume = 0;
    for (let i = part.triangleStart * 3; i < (part.triangleStart + part.triangleCount) * 3; i += 3) {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1);
      c.fromBufferAttribute(position, i + 2);
      const ai = id(a), bi = id(b), ci = id(c);
      edge(ai, bi); edge(bi, ci); edge(ci, ai);
      volume += a.dot(cross.crossVectors(b, c)) / 6;
      assert.ok(cross.crossVectors(b.sub(a), c.sub(a)).lengthSq() > 1e-16, part.name + ' zero-area triangle');
    }
    assert.ok(volume > 0, part.name + ' inward winding');
    for (const back of edges.values()) assert.ok(edges.has(back), part.name + ' unpaired edge');
  }
}

test('stone wall follows level courses, bears on offset terrain and frames a real arch', () => {
  const result = build('wall', straight, { height: 2.6, openingWidth: 1.5, width: 0.4, courseHeight: 0.2 }, slope);
  inspectMesh(result);
  const { parts, opening, courseHeight } = result.plan;
  near(opening.width, 1.5);
  assert.equal(parts.filter(p => p.role === 'keystone').length, 1);
  assert.equal(parts.filter(p => p.role === 'voussoir').length, 14);
  const coping = parts.filter(p => p.role === 'coping');
  assert.ok(new Set(coping.map(p => p.topY)).size > 2);
  for (const p of coping) {
    const steps = (p.topY - coping[0].topY) / courseHeight;
    near(steps, Math.round(steps));
  }
  for (const part of parts.filter(p => p.role === 'block')) {
    near(part.corners[2].y, part.corners[7].y);
    near(part.topY - part.bottomY, courseHeight);
    assert.ok(part.bounds.max.x <= -0.75 || part.bounds.min.x >= 0.75);
  }
  const footing = parts.filter(p => p.role === 'block' && p.bottomY <= p.groundMin);
  assert.ok(footing.length > 10);
  assert.ok(footing.every(p => p.corners[0].y <= slope(p.corners[0].x, p.corners[0].z)));
});

test('the half-bond preserves shared radial cuts and planar tops on a cross slope', () => {
  const result = build('paving', arc, { rows: 3, gap: 0.002, slabLength: 1.2 }, slope);
  inspectMesh(result);
  const { parts, anchors } = result.plan;
  assert.ok(anchors.length < arc.length / 2);
  assert.deepEqual(anchors[0], arc[0]);
  assert.deepEqual(anchors.at(-1), arc.at(-1));
  assert.ok(parts.some(p => p.middle));
  for (const p of parts) {
    for (const i of [2, 3, 6, 7]) {
      const { x, y, z } = p.corners[i];
      near(y, slope(x, z) + 0.028);
      assert.ok(p.corners[i - 2].y < slope(x, z));
    }
    if (p.middle) {
      for (const { x, y, z } of [p.middle[1], p.middle[3]]) near(y, slope(x, z) + 0.028);
    }
  }
  // A full stone in the central row meets the joint between two outside
  // stones. A straight chord here used to leave a visible crescent-shaped gap.
  for (const p of parts.filter(p => p.row === 1 && p.middle)) {
    const adjacent = parts.filter(q => q.row === 0);
    const nearest = Math.min(...adjacent.flatMap(q => [q.corners[6], q.corners[7]].map(v => v.distanceTo(p.middle[1]))));
    assert.ok(nearest < 0.004);
  }
});

test('stone treads are level in both directions and their foundations enter the terrain', () => {
  const up = build('stoneStairs', straight, { rise: 1.25, steps: 8 }).plan;
  const down = build('stoneStairs', straight, { rise: -1.25, steps: 8 }).plan;
  near(up.startY, down.endY);
  near(up.endY, down.startY);
  for (const rise of [1.25, -1.25]) {
    const result = build('stoneStairs', straight, { rise, steps: 8 }, slope);
    inspectMesh(result);
    const { parts, startY, endY } = result.plan;
    near(endY - startY, rise);
    for (let step = 0; step < 8; step++) {
      const members = parts.filter(p => p.step === step);
      const treads = members.filter(p => p.role === 'tread');
      const y = startY + rise * (rise > 0 ? step + 1 : step) / 8;
      assert.ok(treads.length);
      assert.ok(Math.min(...members.map(p => p.bottomY)) < treads[0].groundMin);
      for (const tread of treads) {
        near(tread.topY, y);
        for (const i of [2, 3, 6, 7]) {
          const v = tread.corners[i];
          near(v.y, y);
          assert.ok(v.y > slope(v.x, v.z));
        }
      }
    }
  }
});

test('closed paths preserve their seam, seeds repeat, and invalid turns are rejected', () => {
  for (const kind of ['wall', 'paving', 'platform']) {
    const first = build(kind, ring, { seed: 39 });
    assert.equal(first.plan.closed, true);
    assert.ok(first.plan.length > 24);
    assert.ok(first.plan.parts.some(p => p.stationEnd > first.plan.length + 0.01));
    const retry = build(kind, ring, { seed: 39 });
    assert.deepEqual(first.group.children[0].geometry.attributes.position.array,
      retry.group.children[0].geometry.attributes.position.array);
    const changed = build(kind, ring, { seed: 40 });
    assert.notDeepEqual(first.group.children[0].geometry.attributes.color.array,
      changed.group.children[0].geometry.attributes.color.array);
  }
  assert.throws(() => build('stoneStairs', ring), /open path/);
  assert.throws(() => build('ramp', ring), /distinct ends/);
  const folded = [{ x: 0, z: 0 }, { x: 5, z: 0 }, { x: 0, z: 0.09 }];
  for (const kind of ['wall', 'paving', 'stoneStairs', 'ramp', 'platform', 'hillside']) {
    assert.throws(() => build(kind, folded), RangeError);
    assert.throws(() => build(kind, straight, {}, () => NaN), /finite height/);
  }
});

test('level platforms clear the highest corner and their downhill courses reach the soil', () => {
  const result = build('platform', straight, { height: 0.24, width: 2.6 }, slope);
  inspectMesh(result);
  const { plan } = result;
  const highest = slope(3.6, -1.3);
  near(plan.startY, highest + 0.24);
  near(plan.endY, plan.startY);
  const slabs = plan.parts.filter(p => p.role === 'landing');
  for (const p of slabs) {
    for (const i of [2, 3, 6, 7]) near(p.corners[i].y, plan.startY);
  }
  const supports = plan.parts.filter(p => p.role === 'foundation');
  assert.ok(Math.min(...supports.map(p => p.bottomY)) < slope(-3.6, 1.3));
  assert.ok(supports.some(p => Math.abs(p.topY - slabs[0].bounds.min.y) < 1e-8));
});

test('off-axis ridges remain below wide slabs, terraces, ramps and treads', () => {
  const ridge = (_, z) => Math.max(0, 0.35 - 1.5 * Math.abs(z - 0.3));
  for (const kind of ['paving', 'platform', 'ramp', 'stoneStairs', 'hillside']) {
    const { plan } = build(kind, straight, { width: 2.4, rows: 1, height: 0.05 }, ridge);
    const tops = plan.parts.filter(p => ['slab', 'landing', 'ramp-slab', 'tread'].includes(p.role));
    assert.ok(tops.length);
    assert.ok(tops.every(p => [2, 3, 6, 7].every(i => p.corners[i].y > 0.35)), kind);
  }
});

test('ramps have a continuous signed grade above real masonry and fitted sill stones', () => {
  for (const rise of [0.85, -0.85]) {
    const result = build('ramp', arc, { rise, rows: 3, slabLength: 0.9 }, (x, z) => 0.035 * z);
    inspectMesh(result);
    const { plan } = result;
    near(plan.endY - plan.startY, rise);
    assert.ok(plan.parts.some(p => p.role === 'sill'));
    assert.ok(plan.parts.some(p => p.role === 'foundation'));
    for (const row of [0, 1, 2]) {
      const stones = plan.parts.filter(p => p.role === 'ramp-slab' && p.row === row);
      near(stones[0].startY, plan.startY);
      near(stones.at(-1).endY, plan.endY);
      for (const [i, p] of stones.entries()) {
        near((p.endY - p.startY) / (p.stationEnd - p.stationStart), rise / plan.length);
        if (i) near(p.startY, stones[i - 1].endY);
      }
    }
  }
});

test('automatic terrain runs retain grade changes, crests and shared elevations', () => {
  const path = [{ x: -4.5, z: 0 }, { x: 4.5, z: 0 }];
  const hill = x => 0.075 * x + Math.min(1.3, Math.max(0, (x + 1.4) * 0.43));
  const result = build('hillside', path, {}, hill);
  inspectMesh(result);
  const profiles = plan => plan.sections.map(p => p.profileId);
  assert.deepEqual(profiles(result.plan), ['ramp', 'stairs', 'ramp']);
  assert.deepEqual(profiles(build('hillside', path, { width: 4 }, hill).plan), ['ramp', 'stairs', 'ramp']);
  const sections = result.plan.sections;
  for (let i = 1; i < sections.length; i++) {
    near(sections[i - 1].endY, sections[i].startY);
    near(sections[i - 1].toStation, sections[i].fromStation);
  }
  for (const p of result.plan.parts.filter(p => ['tread', 'ramp-slab'].includes(p.role))) {
    for (const i of [2, 3, 6, 7]) assert.ok(p.corners[i].y > hill(p.corners[i].x));
  }
  const short = build('hillside', path, { targetRiser: 0.12 }, hill).plan;
  assert.ok(short.sections[1].steps > sections[1].steps);
  const crest = build('hillside', path, {}, x => 2 - Math.abs(x) * 0.4).plan;
  assert.deepEqual(profiles(crest), ['stairs', 'stairs']);
  assert.ok(crest.sections[0].endY > 2);
  near(crest.sections[0].endY, crest.sections[1].startY);
  assert.deepEqual(profiles(build('hillside', path, {}, x => Math.max(0, Math.min(1.6, x * 0.4 + 0.8))).plan),
    ['platform', 'stairs', 'platform']);
  for (const [grade, expected] of [[0, 'platform'], [0.10, 'ramp'], [0.20, 'stairs']]) {
    assert.deepEqual(profiles(build('hillside', path, {}, x => x * grade).plan), [expected]);
  }
});

test('a steep right-angle bend reserves a level turning bay between flights', () => {
  const path = [{ x: -5, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 5 }];
  const result = build('hillside', path, { width: 1.55 }, (x, z) => 0.27 * (x + z));
  inspectMesh(result);
  const { sections } = result.plan;
  assert.deepEqual(sections.map(s => s.profileId), ['stairs', 'platform', 'stairs']);
  const [approach, landing, exit] = sections;
  near(landing.toStation - landing.fromStation, 1.55);
  near(landing.startY, landing.endY);
  near(approach.endY, landing.startY);
  near(exit.startY, landing.endY);
});

test('small bevels survive Float32 storage far from the origin while the plan stays in world space', () => {
  const translated = arc.map(({ x, z }) => ({ x: x + 81000, z: z - 81000 }));
  const result = build('stoneStairs', translated, { steps: 9, rise: 1.35, width: 1.42 });
  inspectMesh(result);
  const world = new Box3().setFromObject(result.group);
  const planBounds = new Box3();
  for (const part of result.plan.parts) {
    planBounds.expandByPoint(part.bounds.min);
    planBounds.expandByPoint(part.bounds.max);
  }
  assert.ok(world.getCenter(new Vector3()).distanceTo(planBounds.getCenter(new Vector3())) < 0.02);
  const positions = result.group.children[0].geometry.attributes.position;
  assert.ok(positions.array.every(value => Math.abs(value) < 20));
});
