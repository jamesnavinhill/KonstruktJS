import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DoubleSide, Vector3 } from 'three';
import { build } from '../src/timber/index.js';

const line = [{ x: -3.8, z: 1.1 }, { x: 4.2, z: 3.2 }];
const curve = [{ x: -4, z: 0 }, { x: -1.6, z: 1.1 }, { x: 1.8, z: 2.3 }, { x: 4.5, z: 1.2 }];
const slope = (x, z) => .071 * x + .036 * z + .018 * Math.sin(x * 1.1 + z);
const parts = (plan, role) => plan.parts.filter(part => part.role === role);
const close = (a, b, epsilon = 1e-5) => assert.ok(Math.abs(a - b) <= epsilon, `${a} differs from ${b}`);

function dispose(model) {
  for (const child of model.group.children) {
    child.geometry.dispose();
    child.material.dispose();
  }
}

function auditGeometry(model) {
  assert.equal(new Set(model.plan.parts.map(part => part.id)).size, model.plan.parts.length);
  for (const part of model.plan.parts) {
    assert.ok(part.id && part.role && part.material, part.id);
    assert.ok(part.triangleCount > 0, part.id);
    for (const axis of ['x', 'y', 'z']) {
      assert.ok(Number.isFinite(part.bounds.min[axis]) && Number.isFinite(part.bounds.max[axis]), part.id);
      assert.ok(part.bounds.min[axis] < part.bounds.max[axis], part.id + ' bounds');
    }
  }
  for (const mesh of model.group.children) {
    const { position, normal, color, uv } = mesh.geometry.attributes;
    for (const attribute of [position, normal, color, uv]) assert.ok(attribute.array.every(Number.isFinite), mesh.name);
    const index = mesh.geometry.index;
    const a = new Vector3(), b = new Vector3(), n = new Vector3();
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i + 1)).sub(new Vector3().fromBufferAttribute(position, index.getX(i)));
      b.fromBufferAttribute(position, index.getX(i + 2)).sub(new Vector3().fromBufferAttribute(position, index.getX(i)));
      n.fromBufferAttribute(normal, index.getX(i))
        .add(new Vector3().fromBufferAttribute(normal, index.getX(i + 1)))
        .add(new Vector3().fromBufferAttribute(normal, index.getX(i + 2)));
      assert.ok(a.clone().cross(b).dot(n) > 1e-10, mesh.name + ' winding and normals');
    }
  }
}

test('default pergolas keep their former frame and material batches', () => {
  const model = build('pergola', line, {}, slope);
  try {
    assert.ok(model.group.children.length <= 2);
    assert.equal(model.plan.cloth, undefined);
    assert.equal(parts(model.plan, 'cloth-panel').length, 0);
    assert.equal(parts(model.plan, 'stone-pier').length, 0);
    assert.ok(parts(model.plan, 'post').length > 0);
  } finally { dispose(model); }
});

test('draped cloth follows measured rafters, has a visible underside and stable attachments', () => {
  const model = build('pergola', curve, { canopy: 'cloth', fabricColor: 'sand', clothSagM: .27, spacing: .64, seed: 52 }, slope);
  try {
    auditGeometry(model);
    const cloth = model.group.getObjectByName('fabric');
    assert.ok(cloth);
    assert.equal(cloth.material.side, DoubleSide);
    assert.equal(cloth.material.transparent, false);
    assert.equal(model.plan.cloth.mode, 'draped');
    assert.equal(model.plan.cloth.color, 'sand');
    assert.equal(model.plan.cloth.sagM, .27);
    assert.ok(model.plan.cloth.panels.length > 1);
    assert.equal(parts(model.plan, 'cloth-panel').length, model.plan.cloth.panels.length);
    assert.equal(parts(model.plan, 'cloth-loop').length, model.plan.cloth.attachments.length);
    assert.equal(model.plan.cloth.attachments.length, (model.plan.frame.mitglieder.filter(part => part.rolle === 'dachlamelle').length) * 2);
    const panel = model.plan.cloth.panels[0];
    const firstSupport = model.plan.frame.knoten.find(node => node.id === panel.supportIds[0] + '-links');
    const underside = Math.min(...parts(model.plan,'crossbeam').map(p=>p.bounds.min.y));
    close(panel.from.left.y, underside-.046);
    assert.ok(panel.from.left.y < firstSupport.y);
    const meshPart = parts(model.plan, 'cloth-panel').find(part => part.id === panel.id);
    assert.ok(meshPart.bounds.min.y < Math.min(panel.from.left.y, panel.from.right.y) - .12, 'fabric dips between battens');
    assert.ok(panel.stationEnd > panel.stationStart);
    for (const loop of model.plan.cloth.attachments) {
      assert.equal(loop.role, 'cloth-loop');
      const support = model.plan.parts.find(p=>p.id===loop.supportId);
      assert.ok(support);
      close(loop.mountPoint.y, support.bounds.min.y);
      close(new Vector3().copy(loop.direction).length(),1);
      const strap = model.plan.parts.find(p=>p.id===loop.id);
      close(strap.bounds.max.y,loop.mountPoint.y+.001);
      close(strap.bounds.min.y,loop.position.y-.001);
      assert.ok(loop.supportId && [loop.position.x, loop.position.y, loop.position.z].every(Number.isFinite));
    }
    const crimson = build('pergola', line, { canopy: 'cloth', fabricColor: 'terracotta', plinth: 'none' }, slope);
    const sage = build('pergola', line, { canopy: 'cloth', fabricColor: 'sage', plinth: 'none' }, slope);
    try {
      assert.notDeepEqual([...crimson.group.getObjectByName('fabric').geometry.attributes.color.array],
        [...sage.group.getObjectByName('fabric').geometry.attributes.color.array]);
    } finally { dispose(crimson); dispose(sage); }
  } finally { dispose(model); }
});

test('stone piers replace the post rows and meet measured footings through separate courses', () => {
  const model = build('pergola', curve, { stonePiers: true, plinth: 'none', seed: 21 }, slope);
  try {
    auditGeometry(model);
    const { frame, parts: members } = model.plan;
    const supports = (frame.jochAnzahl + 1) * 2;
    assert.equal(parts(model.plan, 'post').length, 0);
    assert.equal(parts(model.plan, 'stone-pier-cap').length, supports);
    assert.ok(parts(model.plan, 'stone-pier').length >= supports * 3);
    assert.equal(model.group.getObjectByName('stone').material.name, 'stone');
    assert.equal(frame.diagnose.ok, true);
    for (const id of frame.knoten.filter(node => node.rolle === 'fundament')) {
      close(id.y, slope(id.x, id.z));
    }
    const caps = parts(model.plan, 'stone-pier-cap');
    for (const cap of caps) {
      const prefix = cap.id.replace('pfeilerkappe', 'pfeiler');
      const courses = parts(model.plan, 'stone-pier').filter(part => part.id.startsWith(prefix + '-'))
        .sort((a, b) => a.kurs - b.kurs);
      assert.ok(courses.length >= 3);
      assert.ok(cap.bounds.max.y > cap.bounds.min.y);
      assert.ok(cap.ankerId);
      const footing = frame.knoten.find(node => node.id === cap.ankerId);
      close(courses[0].from.y, footing.y);
      for (let i = 1; i < courses.length; i++) assert.ok(courses[i].from.y >= courses[i - 1].to.y);
      close(cap.from.y, courses.at(-1).to.y);
    }
    assert.ok(members.some(part => part.role === 'beam'));
  } finally { dispose(model); }
});

test('fabric and stone options are bounded and apply only to pergolas', () => {
  assert.throws(() => build('pergola', line, { canopy: 'awning' }), /canopy/);
  assert.throws(() => build('pergola', line, { fabricColor: 'blue' }), /fabricColor/);
  assert.throws(() => build('pergola', line, { clothSagM: .5 }), /clothSagM/);
  assert.throws(() => build('pergola', line, { stonePiers: 'yes' }), /stonePiers/);
  assert.throws(() => build('trellis', line, { canopy: 'cloth' }), /pergolas/);
  assert.throws(() => build('trellis', line, { stonePiers: true }), /pergolas/);
});
