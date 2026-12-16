import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { build } from '../src/stonecraft/index.js';
import { stonecraft } from '../demo/stonecraft.js';

const line = [{ x: -2.7, z: 0 }, { x: 2.7, z: 0 }];
const arc = Array.from({ length: 61 }, (_, i) => {
  const t = i / 30 - 1;
  return { x: 2.7 * t, z: 0.9 * t * t + 0.009 * Math.sin(i * 2.1) };
});
const ring = Array.from({ length: 41 }, (_, i) => ({
  x: 3.1 * Math.cos(i * Math.PI / 20), z: 3.1 * Math.sin(i * Math.PI / 20),
}));
const slope = (x, z) => 0.11 * x + 0.055 * z;
const close = (x, y, tol = 1e-6) => assert.ok(Math.abs(x - y) < tol, x + ' != ' + y);

function inspect({ plan, group }) {
  const meshes = new Map(group.children.map(m => [m.material.name, m]));
  assert.ok(group.children.length > 0 && group.children.length <= 5);
  assert.equal(new Set(plan.parts.map(p => p.id)).size, plan.parts.length);
  for (const mesh of group.children) {
    const attrs = mesh.geometry.attributes;
    for (const name of ['position', 'normal', 'uv', 'color']) {
      assert.equal(attrs[name].count, attrs.position.count);
      assert.ok(attrs[name].array.every(Number.isFinite));
    }
  }
  // The mesh is batched, but every individual solid still has to close.
  // Compare *exact* emitted floats at each edge, including the small bevels.
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), cross = new Vector3();
  for (const part of plan.parts) {
    assert.ok(part.id && part.role && part.material && part.triangleCount > 0);
    const mesh = meshes.get(part.material), pos = mesh.geometry.attributes.position;
    const ids = new Map(), edges = new Set();
    const id = v => {
      const key = v.x + '/' + v.y + '/' + v.z;
      if (!ids.has(key)) ids.set(key, ids.size);
      return ids.get(key);
    };
    const edge = (i, j) => {
      const k = i * 8192 + j;
      assert.ok(!edges.has(k), 'Repeated edge on ' + part.id);
      edges.add(k);
    };
    let volume = 0;
    for (let i = part.triangleStart * 3; i < (part.triangleStart + part.triangleCount) * 3; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const x = id(a), y = id(b), z = id(c);
      edge(x, y); edge(y, z); edge(z, x);
      volume += a.dot(cross.crossVectors(b, c)) / 6;
      assert.ok(cross.crossVectors(b.sub(a), c.sub(a)).lengthSq() > 1e-22, 'Collapsed face on ' + part.id);
    }
    assert.ok(volume > 0, 'Reversed volume on ' + part.id);
    for (const key of edges) assert.ok(edges.has((key % 8192) * 8192 + Math.floor(key / 8192)), 'Open seam on ' + part.id);
  }
}

test('stonecraft batches retain closed, outward-wound parts at both detail levels', () => {
  for (const [kind, , family, , fields] of stonecraft) {
    assert.equal(family, 'Stonecraft');
    const options = Object.fromEntries(fields.map(f => [f.key, f.value]));
    const full = build(kind, arc, options, slope);
    const low = build(kind, arc, { ...options, detail: 'low' }, slope);
    inspect(full);
    inspect(low);
    assert.deepEqual(full.plan.parts.map(p => p.id), low.plan.parts.map(p => p.id));
    assert.deepEqual(full.plan.anchors, low.plan.anchors);
    assert.ok(full.plan.anchors.length < arc.length / 2);
    const count = result => result.plan.parts.reduce((n, p) => n + p.triangleCount, 0);
    assert.ok(count(low) < count(full), kind);
  }
});

function intervalsAt(parts, station) {
  const intervals = [];
  for (const p of parts) {
    if (!p.polygon) continue;
    const hits = [];
    for (const [i, a] of p.polygon.entries()) {
      const b = p.polygon[(i + 1) % p.polygon.length];
      if ((a.s > station) === (b.s > station)) continue;
      hits.push(a.y + (b.y - a.y) * (station - a.s) / (b.s - a.s));
    }
    if (hits.length === 2) intervals.push([Math.min(...hits), Math.max(...hits)]);
  }
  return intervals.sort((a, b) => a[0] - b[0]);
}

test('dry beds and fitted polygonal joints meet through the wall, including on slopes', () => {
  for (const kind of ['dryStone', 'polygonal']) {
    const { plan } = build(kind, line, { seed: 39 }, slope);
    assert.ok(plan.sections.length > 1);
    for (const section of plan.sections) {
      for (let i = 0; i < 13; i++) {
        const s = section.from + (section.to - section.from) * (i + 0.423) / 13;
        const intervals = intervalsAt(plan.parts, s);
        assert.ok(intervals.length > 1);
        assert.ok(intervals[0][0] < slope(line[0].x + s, -plan.width / 2));
        for (let k = 1; k < intervals.length; k++) close(intervals[k - 1][1], intervals[k][0], 0.00015);
        assert.ok(intervals.at(-1)[1] > section.topY);
      }
    }
    assert.equal(build(kind, line, { coping: false }).plan.parts.some(p => p.role === 'coping'), false);
  }
});

test('gabion fragments fit inside the surveyed welded baskets', () => {
  for (const detail of ['full', 'low']) {
    const result = build('gabion', line, { seed: 29, detail }, slope);
    const { plan } = result;
    assert.equal(result.group.children.length, 2);
    for (const basket of plan.baskets) {
      const members = plan.parts.filter(p => p.basket === basket.index);
      const stones = members.filter(p => p.role === 'rubble');
      assert.equal(stones.length, basket.stones);
      assert.equal(members.filter(p => p.role === 'frame').length, 12);
      assert.ok(basket.baseY < basket.groundMin);
      assert.ok(basket.topY > basket.groundMax);
      assert.ok(basket.height / basket.divisions[1] <= plan.meshSize + 1e-8);
      for (const [role, margin] of [['wire', .004], ['frame', .008]]) {
        const bottom = members.filter(p => p.role === role &&
          Math.abs(p.from.y - basket.baseY) < margin && Math.abs(p.to.y - basket.baseY) < margin);
        assert.ok(bottom.some(p => p.from.y < basket.baseY && p.to.y < basket.baseY), role+' outer strand');
        assert.ok(bottom.some(p => p.from.y > basket.baseY && p.to.y > basket.baseY), role+' inner strand');
      }
      for (const p of stones) {
        assert.ok(p.bounds.min.y >= basket.baseY && p.bounds.max.y <= basket.topY);
        assert.ok(p.bounds.min.z >= -plan.width / 2 && p.bounds.max.z <= plan.width / 2);
        assert.ok(p.bounds.min.x >= line[0].x + basket.stationStart && p.bounds.max.x <= line[0].x + basket.stationEnd);
      }
    }
  }
});

test('independent boulders are buried and separated at both sides of a loop seam', () => {
  for (const [index, geology] of ['granite', 'limestone', 'sandstone'].entries()) {
    const result = build('boulders', ring, { seed: 71 + index, geology, detail: 'low' }, slope);
    const { parts, closed } = result.plan;
    assert.equal(closed, true);
    const mesh = result.group.children[0], attr = mesh.geometry.attributes.position;
    for (const p of parts) {
      assert.ok(p.bounds.min.y < p.groundMin && p.bounds.max.y > p.groundMax);
      for (const q of parts) {
        if (p === q) continue;
        const dx = q.center.x - p.center.x, dz = q.center.z - p.center.z;
        const limit = (dx * dx + dz * dz) * p.span / (p.span + q.span);
        for (let i = p.triangleStart * 3; i < (p.triangleStart + p.triangleCount) * 3; i++) {
          const x = attr.getX(i) + mesh.position.x, z = attr.getZ(i) + mesh.position.z;
          assert.ok((x - p.center.x) * dx + (z - p.center.z) * dz < limit);
        }
      }
    }
    if (geology === 'sandstone') inspect(result);
  }
});

test('a courtyard wall measures and seats its two faces independently on a terrace', () => {
  const ground = (x, z) => 0.12 * x + (z > 0 ? 0.76 : 0);
  const { plan } = build('courtWall', line, { bay: 1.8 }, ground);
  assert.ok(new Set(plan.sections.map(s => s.topY)).size > 1);
  for (const [i, section] of plan.sections.entries()) {
    const { left, right } = section;
    close(right.groundY - left.groundY, 0.76);
    close(left.exposedHeight - right.exposedHeight, 0.76);
    assert.ok(left.plinthTopY < right.plinthTopY);
    assert.ok(section.baseY < left.groundMin);
    for (const side of ['left', 'right']) {
      const face = section[side];
      assert.ok(face.baseY < face.groundMin);
      for (const p of face.samples) {
        close(p.groundY, ground(p.x, p.z));
        close(p.exposedHeight + p.groundY, section.topY);
        assert.ok(side === 'left' ? p.z < 0 : p.z > 0);
      }
      const members = plan.parts.filter(p => p.section === i && p.side === side);
      const plaster = members.find(p => p.role === 'plaster');
      const table = members.find(p => p.role === 'water-table');
      const blocks = members.filter(p => p.role === 'sandstone-plinth');
      assert.ok(blocks.length);
      close(Math.min(...blocks.map(p => p.bottomY)), face.baseY);
      close(Math.max(...blocks.map(p => p.topY)), table.bottomY);
      close(table.topY, plaster.bottomY);
      close(plaster.topY + plan.capHeight, section.topY);
    }
    const cap = plan.parts.find(p => p.role === 'coping' && p.section === i);
    close(cap.bounds.max.z - cap.bounds.min.z, plan.width + 2 * plan.capOverhang);
  }
});

test('free ends have closed returns and projecting caps, while a loop shares its terminal pier', () => {
  const { plan } = build('courtWall', line);
  assert.equal(plan.piers.length, plan.sections.length + 1);
  assert.deepEqual(plan.piers.filter(p => p.end).map(p => p.end), ['start', 'end']);
  const caps = plan.parts.filter(p => p.role === 'pier-cap');
  assert.ok(caps[0].bounds.min.x < line[0].x);
  assert.ok(caps.at(-1).bounds.max.x > line[1].x);
  const loop = build('courtWall', ring, { coping: false }, slope);
  assert.equal(loop.plan.piers.length, loop.plan.sections.length);
  assert.ok(loop.plan.piers.every(p => p.end === null));
  assert.ok(!loop.plan.parts.some(p => ['coping', 'pier-cap'].includes(p.role)));
  const irregular = arc.filter((_, i) => i % 15 === 0).map(p => ({ x: p.x * 1.4, z: p.z }));
  inspect(build('courtWall', irregular, { detail: 'low', bay: 1.9, width: 0.34 }));
});

test('stonecraft seeds replay without mutating recipes and bad turns fail before emission', () => {
  const path = [{ x: 81000, z: 81000 }, { x: 81002.7, z: 81000.5 }];
  const folded = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 0, z: 0.05 }];
  for (const [kind] of stonecraft) {
    const options = Object.freeze({ seed: 71, detail: 'low' });
    const a = build(kind, path, options), b = build(kind, path, options);
    assert.deepEqual(a.plan.anchors, path);
    for (const [i, m] of a.group.children.entries()) {
      assert.deepEqual(m.geometry.attributes.position.array, b.group.children[i].geometry.attributes.position.array);
      assert.ok(m.geometry.attributes.position.array.every(v => Math.abs(v) < 10));
    }
    assert.throws(() => build(kind, folded), RangeError);
    assert.throws(() => build(kind, line, { detail: 'ultra' }), RangeError);
    assert.throws(() => build(kind, line, {}, () => NaN), /heightAt/);
  }
});
