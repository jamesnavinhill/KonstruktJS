import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { build } from '../src/paths/index.js';

const straight = [{ x: -3, z: 0 }, { x: 3, z: 0 }];
const arc = Array.from({ length: 61 }, (_, i) => ({
  x: i / 10 - 3, z: Math.sin(i / 60 * Math.PI) + 0.006 * (i % 3)
}));
const ring = Array.from({ length: 49 }, (_, i) => ({
  x: 3 * Math.cos(i * Math.PI / 24), z: 3 * Math.sin(i * Math.PI / 24)
}));
const uneven = (x, z) => 0.11 * x + 0.06 * Math.sin(2.5 * x + z * 3);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' != ' + b);

function inspect({ group, plan }) {
  assert.equal(group.children.length, 1);
  const { material, geometry } = group.children[0];
  assert.equal(material.name, 'stone');
  const { position, normal, color, uv } = geometry.attributes;
  for (const attr of [position, normal, color, uv]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), edge = new Vector3();
  const key = i => [position.getX(i), position.getY(i), position.getZ(i)].join(',');
  let triangles = 0;
  for (const part of plan.parts) {
    assert.equal(part.triangleStart, triangles);
    triangles += part.triangleCount;
    const edges = new Map();
    let signedVolume = 0;
    for (let i = part.triangleStart * 3; i < triangles * 3; i += 3) {
      a.fromBufferAttribute(position, i);
      b.fromBufferAttribute(position, i + 1);
      c.fromBufferAttribute(position, i + 2);
      edge.crossVectors(b.sub(a), c.sub(a));
      signedVolume += a.dot(edge) / 6;
      assert.ok(edge.dot(b.fromBufferAttribute(normal, i)) > 1e-9);
      const area = (uv.getX(i + 1) - uv.getX(i)) * (uv.getY(i + 2) - uv.getY(i))
        - (uv.getY(i + 1) - uv.getY(i)) * (uv.getX(i + 2) - uv.getX(i));
      assert.ok(Math.abs(area) > 1e-10);
      for (let k = 0; k < 3; k++) {
        const x = key(i + k), y = key(i + (k + 1) % 3);
        const id = x < y ? x + '|' + y : y + '|' + x;
        const entry = edges.get(id) ?? { count: 0, winding: 0 };
        entry.count++;
        entry.winding += x < y ? 1 : -1;
        edges.set(id, entry);
      }
    }
    assert.ok(signedVolume > 0);
    for (const e of edges.values()) {
      assert.equal(e.count, 2, 'open or non-manifold edge');
      assert.equal(e.winding, 0, 'conflicting winding');
    }
  }
  assert.equal(triangles * 3, position.count);
  geometry.dispose();
  material.dispose();
  return plan;
}

test('natural stones have deterministic broken corners and separate footprints', () => {
  for (const seed of [1, 23, 71]) {
    const options = { seed, spacing: 0.45, width: 1.55, height: 0.02, scatter: 1, sizeVariation: 1 };
    const plan = inspect(build('stepping', arc, options, uneven));
    const repeat = build('stepping', arc, options, uneven);
    assert.deepEqual(repeat.plan, plan);
    repeat.group.children[0].geometry.dispose();
    repeat.group.children[0].material.dispose();
    assert.deepEqual(plan.anchors[0], arc[0]);
    assert.deepEqual(plan.anchors.at(-1), arc.at(-1));
    for (const a of plan.parts) {
      assert.ok(a.footprint.length >= 14 && a.footprint.length <= 20);
      const y = uneven(a.center.x, a.center.z);
      assert.ok(a.bounds.min.y < y && a.bounds.max.y > y);
      for (const b of plan.parts) {
        if (b === a) continue;
        const dx = b.center.x - a.center.x, dz = b.center.z - a.center.z;
        for (const p of a.footprint) {
          assert.ok((p.x - a.center.x) * dx + (p.z - a.center.z) * dz < (dx * dx + dz * dz) / 2);
        }
      }
    }
  }
});

test('curb end cuts preserve the clear joint on both sides, including the closed seam', () => {
  const gap = 0.016;
  for (const points of [straight, arc, ring]) {
    const plan = inspect(build('edging', points, { width: 0.18, blockLength: 0.6, gap }, uneven));
    assert.equal(plan.closed, points === ring);
    for (const [i, part] of plan.parts.entries()) {
      const next = plan.parts[i + 1] ?? (plan.closed ? plan.parts[0] : null);
      if (!next) continue;
      for (const [a, b] of [[1, 0], [2, 3]]) {
        const end = part.footprint[a], start = next.footprint[b];
        near(Math.hypot(end.x - start.x, end.z - start.z), gap);
      }
    }
  }
});

test('legacy curb exposes six centimetres and supports short or distant runs', () => {
  const plan = inspect(build('edging', straight));
  for (const p of plan.parts) {
    near(p.bounds.max.y, 0.06);
    near(p.bounds.min.y, -0.10);
  }
  for (const kind of ['stepping', 'edging']) {
    const points = [{ x: 76000, z: -90000 }, { x: 76000.5, z: -90000 }];
    const short = inspect(build(kind, points));
    assert.equal(short.parts.length, 1);
    assert.throws(() => build(kind, [straight[0], straight[1], { x: -3, z: 0.08 }]), RangeError);
    assert.throws(() => build(kind, straight, {}, () => NaN), /heightAt/);
  }
});
