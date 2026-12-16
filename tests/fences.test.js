import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector2, Vector3 } from 'three';
import { build as compile } from '../src/fences/index.js';
import { box, translateY } from '../src/fences/zaun-solids.js';
import { surfaceCrossings } from '../src/fences/anschluss-flaechen.js';

function build(...args) {
  const result = compile(...args);
  const parts = result.plan.parts;
  assert.equal(new Set(parts.map(part => part.id)).size, parts.length);
  for (const part of parts) {
    assert.ok(part.id && part.role && part.material, args[0]);
    for (const axis of ['x', 'y', 'z']) {
      const lo = part.bounds.min[axis], hi = part.bounds.max[axis];
      assert.ok(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi);
    }
  }
  return result;
}

const line = [{ x: -5, z: 0 }, { x: 5, z: 0 }];
const curve = Array.from({ length: 61 }, (_, i) => ({
  x: i / 6 - 5, z: .6 * Math.sin(i * Math.PI / 60) + .008 * Math.sin(17 * i)
}));
const loop = Array.from({ length: 41 }, (_, i) => ({
  x: 6 * Math.cos(i * Math.PI / 20), z: 6 * Math.sin(i * Math.PI / 20)
}));
const hill = (x, z) => .065 * x - .03 * z + .06 * Math.sin(.77 * x);
const split = ['worm', 'stake', 'post-rail', 'skigard', 'hybrid'];
const panels = ['picket', 'pointed', 'privacy', 'ranch', 'rope', 'cross', 'horizontal'];

// Test actual GPU buffers, including small binding and end grain triangles.
function checkMesh(group) {
  assert.ok(group.children.length > 0 && group.children.length <= 5);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const ta = new Vector2(), tb = new Vector2(), tc = new Vector2();
  for (const mesh of group.children) {
    assert.ok(mesh.isMesh && mesh.material.name);
    const { position, normal, uv } = mesh.geometry.attributes;
    assert.equal(position.count, normal.count);
    assert.equal(position.count, uv.count);
    const ids = mesh.geometry.index?.array;
    const count = ids?.length ?? position.count;
    assert.equal(count % 3, 0);
    for (let i = 0; i < count; i += 3) {
      const j = ids?.[i] ?? i, k = ids?.[i + 1] ?? i + 1, l = ids?.[i + 2] ?? i + 2;
      a.fromBufferAttribute(position, j);
      b.fromBufferAttribute(position, k).sub(a);
      c.fromBufferAttribute(position, l).sub(a);
      const area = b.cross(c).lengthSq();
      assert.ok(Number.isFinite(area) && area > 1e-22, group.name + ' collapsed triangle');
      ta.fromBufferAttribute(uv, j);
      tb.fromBufferAttribute(uv, k).sub(ta);
      tc.fromBufferAttribute(uv, l).sub(ta);
      assert.ok(Math.abs(tb.cross(tc)) > 1e-13, group.name + ' collapsed texture coordinates');
    }
    for (let i = 0; i < normal.count; i++) {
      assert.ok(Math.abs(a.fromBufferAttribute(normal, i).length() - 1) < 1e-4);
    }
  }
}

function checkTriangleRanges(group, plan) {
  const meshes = new Map(group.children.map(mesh => [mesh.name, mesh]));
  const ranges = new Map();
  const boundsFor = (geometry, start, count) => {
    const min = { x: Infinity, y: Infinity, z: Infinity };
    const max = { x: -Infinity, y: -Infinity, z: -Infinity };
    const position = geometry.attributes.position;
    const indices = geometry.index?.array;
    for (let triangle = start; triangle < start + count; triangle += 1) {
      for (let corner = 0; corner < 3; corner += 1) {
        const vertex = indices?.[triangle * 3 + corner] ?? triangle * 3 + corner;
        for (const axis of ['x', 'y', 'z']) {
          const value = position.getComponent(vertex, { x: 0, y: 1, z: 2 }[axis]);
          min[axis] = Math.min(min[axis], value);
          max[axis] = Math.max(max[axis], value);
        }
      }
    }
    return { min, max };
  };
  const include = (part, batch, start, count) => {
    assert.ok(Number.isInteger(start) && start >= 0, part.id + ' triangleStart');
    assert.ok(Number.isInteger(count) && count > 0, part.id + ' triangleCount');
    const mesh = meshes.get(batch);
    assert.ok(mesh, part.id + ' missing ' + batch + ' batch');
    const index = mesh.geometry.index;
    const triangles = (index?.count ?? mesh.geometry.attributes.position.count) / 3;
    assert.ok(start + count <= triangles, part.id + ' range outside ' + batch);
    if (!ranges.has(batch)) ranges.set(batch, []);
    ranges.get(batch).push({ start, end: start + count, id: part.id });
    return boundsFor(mesh.geometry, start, count);
  };

  for (const part of plan.parts) {
    const main = include(part, part.material, part.triangleStart, part.triangleCount);
    const cut = part.cutCount === undefined ? null : include(part, 'endgrain', part.cutStart, part.cutCount);
    assert.equal(part.cutStart === undefined, part.cutCount === undefined, part.id + ' partial cut range');
    for (const axis of ['x', 'y', 'z']) {
      const lo = cut ? Math.min(main.min[axis], cut.min[axis]) : main.min[axis];
      const hi = cut ? Math.max(main.max[axis], cut.max[axis]) : main.max[axis];
      assert.ok(Math.abs(lo - part.bounds.min[axis]) <= .00003, `${part.id} ${axis} min`);
      assert.ok(Math.abs(hi - part.bounds.max[axis]) <= .00003, `${part.id} ${axis} max`);
    }
  }

  for (const mesh of group.children) {
    const triangles = (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
    const batchRanges = (ranges.get(mesh.name) ?? []).sort((a, b) => a.start - b.start);
    let cursor = 0;
    for (const range of batchRanges) {
      assert.equal(range.start, cursor, mesh.name + ' gap or overlap before ' + range.id);
      cursor = range.end;
    }
    assert.equal(cursor, triangles, mesh.name + ' uncovered triangles');
  }
}

test('split-rail supports and actual joints survive a jittered hillside', () => {
  for (const kind of split) {
    const { group, plan } = build(kind, curve, {}, hill);
    checkMesh(group);
    checkTriangleRanges(group, plan);
    assert.ok(plan.diagnostics.valid, kind);
    assert.ok(plan.anchors.length < curve.length);
    assert.ok(plan.parts.every(part => part.id && part.bounds && part.surface.length));
    assert.ok(plan.contacts.length > 0 && plan.contacts.every(contact => Math.abs(contact.gap) <= .0002));
  }
});

test('clear farm gate dimensions survive zigzag parity and stay clear of rider feet', () => {
  for (const kind of split) {
    const { plan, group } = build(kind, line, { gate: true, gateWidth: 1.8, rows: 4 });
    checkTriangleRanges(group, plan);
    assert.ok(plan.diagnostics.valid, kind);
    assert.ok(Math.abs(plan.construction.gateClearWidth - 1.8) < .0001);
    assert.ok(group.getObjectByName('metal'));
    assert.ok(plan.parts.some(part => part.id === 'G-gate-diagonal'));
  }
  const panelGate = build('rope', line, { openings: [{ atM: 5, widthM: 1.6, leafMode: 'closed' }] });
  checkTriangleRanges(panelGate.group, panelGate.plan);
  assert.ok(panelGate.plan.parts.some(part => part.role === 'gate-stile'));
  assert.throws(() => build('post-rail', loop, { gate: true }));
});

test('panel posts follow their own terrain and closed paths share the first post', () => {
  for (const kind of panels) {
    const { plan, group } = build(kind, curve, { height: 1.15 }, hill);
    checkMesh(group);
    checkTriangleRanges(group, plan);
    const posts = plan.parts.filter(p => p.art === 'pfosten');
    assert.equal(posts.length, plan.postCount);
    for (const p of posts) {
      assert.ok(Math.abs(p.obenY - hill(p.x, p.z) - 1.15) < .0001);
      assert.ok(p.untenY < hill(p.x, p.z));
    }
  }
  const { plan } = build('picket', loop);
  const posts = plan.parts.filter(p => p.art === 'pfosten');
  assert.equal(new Set(posts.map(p => [p.x.toFixed(3), p.z.toFixed(3)].join())).size, posts.length);
  assert.equal(plan.parts.filter(p => p.art === 'riegel').length, posts.length * 2);
});

test('chestnut pales keep drainage clearance while posts remain buried', () => {
  for (const binding of ['wire', 'rope', 'wood']) {
    const { group, plan } = build('chestnut', curve, { binding }, hill);
    checkMesh(group);
    checkTriangleRanges(group, plan);
    assert.ok(plan.diagnostics.valid);
    assert.ok(plan.diagnostics.minimumGroundClearanceM >= .05999);
    assert.ok(plan.diagnostics.minimumPostEmbedM >= .41999);
    assert.ok(plan.diagnostics.minimumPostBandClearanceM >= 0);
    assert.equal(group.children.length, binding === 'wood' ? 1 : 2);
  }
  const { plan } = build('chestnut', [{ x: 0, z: 0 }, { x: 100, z: 0 }], { gap: .025, bay: 1.2 });
  assert.equal(plan.runningM, 100);
  assert.ok(plan.diagnostics.valid);
});

test('palisade variants include a real half log and an optional gravel bed', () => {
  const counts = new Set();
  for (const style of ['border', 'retaining', 'pointed', 'roll', 'split']) {
    const { plan, group } = build('palisade', curve, { style, foundation: true }, hill);
    checkMesh(group);
    checkTriangleRanges(group, plan);
    assert.ok(plan.diagnostics.valid);
    assert.ok(plan.palisades.every(p => p.minimumGroundY - p.footY >= p.embedM - 1e-7));
    assert.ok(group.getObjectByName('stone'));
    counts.add(group.getObjectByName('wood').geometry.attributes.position.count / plan.parts.length);
  }
  assert.ok(counts.size >= 4);
});

test('hedge caps and the closed seam emit no zero-area faces', () => {
  for (const species of ['hornbeam', 'yew', 'boxwood', 'cherry-laurel']) {
    checkMesh(build('hedge', curve, { species }, hill).group);
  }
  const { group, plan } = build('hedge', loop, {}, hill);
  assert.ok(plan.closed);
  checkMesh(group);
});

test('bad paths fail explicitly and seed replay is deterministic', () => {
  const reversal = [...line, { x: -5, z: .02 }];
  for (const kind of [...split, ...panels, 'hedge', 'chestnut', 'palisade']) {
    assert.throws(() => build(kind, reversal));
  }
  assert.throws(() => build('picket', line, {}, () => NaN));
  assert.throws(() => build('worm', line, { layers: 3.5 }));
  const make = seed => build('chestnut', line, { seed }).group.children[0].geometry.attributes.position.array;
  assert.deepEqual(make(9), make(9));
  assert.notDeepEqual(make(9), make(10));
});

test('a contact is distinct from overlap and complete containment', () => {
  const outer = box({ x: 0, z: 0 }, { x: 2, z: 0 }, 1, 0, 1);
  const inner = box({ x: .5, z: 0 }, { x: 1.5, z: 0 }, .4, .2, .8);
  assert.ok(!surfaceCrossings(outer, translateY(outer, 1)));
  assert.ok(surfaceCrossings(outer, translateY(outer, .995)));
  assert.ok(surfaceCrossings(outer, inner) && surfaceCrossings(inner, outer));
});

