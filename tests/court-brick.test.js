import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildStructure } from 'konstruktjs';

const line = [{ x: -3.5, z: 0 }, { x: 3.5, z: 0 }];
const ring = Array.from({ length: 49 }, (_, i) => ({
  x: 3.2 * Math.cos(i * Math.PI / 24), z: 3.2 * Math.sin(i * Math.PI / 24),
}));
const style = { field: 'brick', capStyle: 'tile', seed: 23 };
const wall = (points = line, options = style, ground) => buildStructure('courtWall', points, options, ground);
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' versus ' + y);
const members = (plan, role) => plan.parts.filter(p => p.role === role);

test('the plaster recipe keeps its original stonework and tile coping is optional', () => {
  const standard = wall(line, {}), explicit = wall(line, { field: 'plaster', capStyle: 'stone' });
  assert.deepEqual(standard.plan, explicit.plan);
  for (const mesh of standard.group.children) {
    const other = explicit.group.getObjectByName(mesh.name);
    for (const [name, attr] of Object.entries(mesh.geometry.attributes))
      assert.deepEqual(attr.array, other.geometry.attributes[name].array);
  }
  assert.equal(members(standard.plan, 'plaster').length, standard.plan.sections.length * 2);
  const uncovered = wall(line, { ...style, coping: false });
  for (const role of ['tile-bed', 'coping', 'pier-cap']) assert.equal(members(uncovered.plan, role).length, 0);
  assert.throws(() => wall(line, { field: 'invalid' }), RangeError);
  assert.throws(() => wall(line, { capStyle: 'invalid' }), RangeError);
  for (const m of [standard, explicit, uncovered]) m.dispose();
});

test('both brick faces meet their own stone sill and break bond by half a stretcher', () => {
  for (const slope of [-.14, .18]) {
    const model = wall(line, style, (x, z) => slope * x + (z > 0 ? .61 : 0));
    const { plan } = model;
    assert.equal(members(plan, 'plaster').length, 0);
    for (const s of plan.sections) {
      assert.ok(s.left.plinthTopY < s.right.plinthTopY);
      for (const side of ['left', 'right']) {
        const face = s[side];
        const panel = plan.parts.filter(p => p.section === s.index && p.side === side);
        const joint = panel.find(p => p.role === 'mortar');
        const sill = panel.find(p => p.role === 'water-table');
        close(joint.bottomY, sill.topY);
        close(joint.topY, s.fieldTopY);
        close(face.brickCourses * face.brickHeight, joint.topY - joint.bottomY);
        const rows = new Map();
        for (const brick of panel.filter(p => p.role === 'brick')) {
          if (!rows.has(brick.course)) rows.set(brick.course, []);
          rows.get(brick.course).push(brick);
          close(brick.bottomY, joint.bottomY + brick.course * face.brickHeight + .005);
          assert.ok(brick.topY < joint.topY);
          assert.ok(brick.bounds.intersectsBox(joint.bounds));
        }
        assert.equal(rows.size, face.brickCourses);
        for (const row of rows.values()) {
          close(row[0].stationStart, s.fromStation + .005);
          close(row.at(-1).stationEnd, s.toStation - .005);
          for (let i = 1; i < row.length; i++) close(row[i].stationStart - row[i - 1].stationEnd, .01);
        }
        const firstModule = row => rows.get(row)[0].stationEnd - s.fromStation + .005;
        close(firstModule(0), firstModule(1) * 2);
      }
    }
    const tiles = members(plan, 'coping');
    assert.ok(tiles.length > 10);
    for (const tile of tiles) {
      assert.equal(tile.capStyle, 'tile');
      close(tile.bounds.max.z - tile.bounds.min.z, plan.width + 2 * plan.capOverhang);
      close(tile.topY, plan.sections[tile.section].topY);
      assert.ok(tile.bottomY < members(plan, 'tile-bed').find(p => p.section === tile.section).topY);
    }
    model.dispose();
  }
});

// Check the baked triangles of every stretcher and saddle as separate solids.
function audit(model) {
  const pos = model.group.getObjectByName('stone').geometry.attributes.position;
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), cross = new Vector3();
  const key = v => v.x + '/' + v.y + '/' + v.z;
  for (const part of model.plan.parts.filter(p => p.role === 'brick' || p.role === 'coping')) {
    const edges = new Set();
    function edge(start, end) {
      if (!edges.delete(end + '>' + start)) edges.add(start + '>' + end);
    }
    let volume = 0;
    for (let i = 3 * part.triangleStart; i < 3 * (part.triangleStart + part.triangleCount); i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      const x = key(a), y = key(b), z = key(c);
      edge(x, y); edge(y, z); edge(z, x);
      volume += a.dot(cross.crossVectors(b, c)) / 6;
      assert.ok(cross.crossVectors(b.sub(a), c.sub(a)).lengthSq() > 1e-21, part.id);
    }
    assert.ok(volume > 0 && !edges.size, part.id);
  }
}

test('curved brickwork uses the same members and closed coping in both detail levels', () => {
  const slope = (x, z) => -.14 * x + .08 * z;
  const full = wall(ring, style, slope), low = wall(ring, { ...style, detail: 'low' }, slope);
  assert.ok(full.plan.closed);
  assert.equal(full.plan.piers.length, full.plan.sections.length);
  assert.deepEqual(full.plan.parts.map(p => p.id), low.plan.parts.map(p => p.id));
  assert.ok(low.stats.triangles < full.stats.triangles);
  for (const model of [full, low]) {
    audit(model);
    model.dispose();
  }
});

test('long brick runs stay in budget without dropping the exposed courses', () => {
  const path = [{ x: 87000, z: 20 }, { x: 87100, z: 20 }];
  const model = wall(path, { ...style, height: 2.6, bay: 3, width: .22, plinthHeight: .18 }, x => .18 * (x - 87000));
  assert.ok(model.stats.batches <= 2 && model.stats.triangles < 400000);
  assert.ok(members(model.plan, 'brick').length > 12000);
  assert.ok(model.plan.sections.every(s => s.left.brickCourses > 20));
  model.dispose();
});
