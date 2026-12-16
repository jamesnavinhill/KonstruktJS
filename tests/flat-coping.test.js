import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import { buildStructure, describePlacement } from 'konstruktjs';

const line = [{ x: 0, z: 0 }, { x: 5, z: 0 }];
const close = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);

function capMesh(result) {
  return result.group.children.find(mesh => mesh.material.name === 'stone');
}

function verifyClosedCapParts(result) {
  const mesh = capMesh(result);
  const position = mesh.geometry.attributes.position;
  const normal = mesh.geometry.attributes.normal;
  const caps = result.plan.parts.filter(part => part.role === 'coping');
  assert.ok(caps.length > 0);

  for (const part of caps) {
    const edges = new Map();
    const pointKey = index => {
      return [position.getX(index), position.getY(index), position.getZ(index)]
        .map(value => value.toFixed(6)).join('/');
    };
    const addEdge = (a, b) => {
      const forward = a < b;
      const edge = forward ? `${a} > ${b}` : `${b} > ${a}`;
      const record = edges.get(edge) ?? { count: 0, winding: 0 };
      record.count++;
      record.winding += forward ? 1 : -1;
      edges.set(edge, record);
    };
    let upFacingTopTriangles = 0;
    let downFacingBottomTriangles = 0;
    let volume = 0;
    for (let triangle = part.triangleStart; triangle < part.triangleStart + part.triangleCount; triangle++) {
      const first = triangle * 3;
      const ax = position.getX(first), ay = position.getY(first), az = position.getZ(first);
      const bx = position.getX(first + 1), by = position.getY(first + 1), bz = position.getZ(first + 1);
      const cx = position.getX(first + 2), cy = position.getY(first + 2), cz = position.getZ(first + 2);
      const ab = [bx - ax, by - ay, bz - az], ac = [cx - ax, cy - ay, cz - az];
      const face = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const area = Math.hypot(...face);
      assert.ok(area > 1e-8, `collapsed face on ${part.id}`);
      const unit = face.map(value => value / area);
      volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
      for (let vertex = first; vertex < first + 3; vertex++) {
        const n = [normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex)];
        close(Math.hypot(...n), 1, 1e-5);
        assert.ok(unit[0] * n[0] + unit[1] * n[1] + unit[2] * n[2] > 0.9999,
          `normal does not follow face winding on ${part.id}`);
      }
      if (Math.abs(ay - part.topY) < 1e-6 && Math.abs(by - part.topY) < 1e-6 && Math.abs(cy - part.topY) < 1e-6) {
        assert.ok(unit[1] > 0.9999, `top face points down on ${part.id}`);
        upFacingTopTriangles++;
      }
      if (Math.abs(ay - part.bottomY) < 1e-6 && Math.abs(by - part.bottomY) < 1e-6 && Math.abs(cy - part.bottomY) < 1e-6) {
        assert.ok(unit[1] < -0.9999, `bottom face points up on ${part.id}`);
        downFacingBottomTriangles++;
      }
      const keys = [pointKey(first), pointKey(first + 1), pointKey(first + 2)];
      addEdge(keys[0], keys[1]); addEdge(keys[1], keys[2]); addEdge(keys[2], keys[0]);
    }
    assert.ok(upFacingTopTriangles > 0, `missing flat top on ${part.id}`);
    assert.ok(downFacingBottomTriangles > 0, `missing bottom on ${part.id}`);
    assert.ok(volume > 0, `reversed volume on ${part.id}`);
    for (const [edge, record] of edges) {
      assert.equal(record.count, 2, `open or repeated edge ${edge} on ${part.id}`);
      assert.equal(record.winding, 0, `flipped face at ${edge} on ${part.id}`);
    }
  }
}

test('flat dry-stone coping has measured slabs and continuous crowns at both detail levels', () => {
  const options = { height: .66, width: .46, detail: 'low', coping: 'flat', courseHeight: .24,
    capThickness: .11, capOverhang: .05 };
  for (const detail of ['low', 'full']) {
    const { plan, group } = buildStructure('dryStone', line, { ...options, detail });
    const caps = plan.parts.filter(part => part.role === 'coping');
    assert.equal(plan.coping, true);
    assert.equal(plan.copingStyle, 'flat');
    assert.equal(plan.capThickness, .11);
    assert.equal(plan.capOverhang, .05);
    assert.equal(plan.copingWidth, .56);
    assert.ok(caps.length >= 4);
    assert.equal(plan.crowns.length, caps.length);
    close(group.children[0].geometry.boundingBox.max.y, .66);

    let station = 0;
    for (const [index, part] of caps.entries()) {
      close(part.stationStart, station);
      assert.ok(part.stationEnd > part.stationStart);
      close(part.bottomY, plan.sections[part.section].topY);
      close(part.topY - part.bottomY, .11);
      close(part.width, .56);
      close(part.bounds.min.y, part.bottomY);
      close(part.bounds.max.y, part.topY);
      close(part.bounds.max.z - part.bounds.min.z, .56);
      assert.deepEqual(Object.keys(plan.crowns[index].from).sort(), ['x', 'y', 'z']);
      assert.deepEqual(Object.keys(plan.crowns[index].to).sort(), ['x', 'y', 'z']);
      close(plan.crowns[index].from.x, part.stationStart);
      close(plan.crowns[index].to.x, part.stationEnd);
      close(plan.crowns[index].from.z, 0);
      close(plan.crowns[index].to.z, 0);
      close(plan.crowns[index].from.y, part.topY);
      close(plan.crowns[index].to.y, part.topY);
      close(plan.crowns[index].width, .56);
      station = part.stationEnd;
    }
    close(station, 5);
    const placed = describePlacement(plan, new Matrix4().makeRotationY(Math.PI / 2).setPosition(3, 1, -2));
    close(placed.crowns[0].from.x, 3);
    close(placed.crowns[0].from.y, 1.66);
    close(placed.crowns.at(-1).to.z, -7);
    close(placed.crowns.at(-1).width, .56);
    verifyClosedCapParts({ plan, group });
  }
});

test('flat coping stations and heights follow each stepped bearing run', () => {
  const ground = x => .12 * x;
  for (const detail of ['low', 'full']) {
    const { plan } = buildStructure('dryStone', line,
      { height: .66, width: .46, detail, coping: 'flat', courseHeight: .24 }, ground);
    assert.ok(plan.sections.length > 1);
    const caps = plan.parts.filter(part => part.role === 'coping');
    assert.equal(plan.crowns.length, caps.length);
    for (const [section, run] of plan.sections.entries()) {
      const slabs = caps.filter(part => part.section === section);
      assert.ok(slabs.length > 0);
      close(slabs[0].stationStart, run.from);
      close(slabs.at(-1).stationEnd, run.to);
      for (let i = 0; i < slabs.length; i++) {
        const slab = slabs[i];
        close(slab.bottomY, run.topY);
        close(slab.topY, run.topY + .11);
        if (i) close(slabs[i - 1].stationEnd, slab.stationStart);
      }
    }
  }
});

test('flat coping bevels stay closed and outward on curved paths and very short steps', () => {
  const curve = Array.from({ length: 61 }, (_, i) => {
    const t = i / 30 - 1;
    return { x: 2.7 * t, z: .9 * t * t + .009 * Math.sin(i * 2.1) };
  });
  for (const detail of ['low', 'full']) {
    const result = buildStructure('dryStone', curve,
      { height: .66, width: .46, detail, coping: 'flat', courseHeight: .24 });
    verifyClosedCapParts(result);

    const shortGround = x => x > 2.23 && x < 2.24 ? .28 : 0;
    const stepped = buildStructure('dryStone', line,
      { height: .66, width: .46, detail, coping: 'flat', courseHeight: .24 }, shortGround);
    assert.ok(stepped.plan.sections.length > 2);
    assert.ok(Math.min(...stepped.plan.sections.map(run => run.to - run.from)) < .30);
    for (const part of stepped.plan.parts.filter(part => part.role === 'coping')) {
      assert.ok(part.stationEnd - part.stationStart > .02);
    }
    verifyClosedCapParts(stepped);
  }
});

test('surveyed curved slabs remain closed single members, including an uncut ring and a wrapped bearing', () => {
  const loop = Array.from({ length: 65 }, (_, i) => {
    const t = i * Math.PI / 32;
    return { x: 2 - 2 * Math.cos(t), z: 2 * Math.sin(t) };
  });
  const options = { height: .66, width: .46, coping: 'flat', courseHeight: .24 };
  for (const detail of ['low', 'full']) {
    const ring = buildStructure('dryStone', loop, { ...options, detail, capStations: [] });
    assert.ok(ring.plan.closed);
    assert.equal(ring.plan.crowns.length, 1);
    verifyClosedCapParts(ring);
    const { length } = ring.plan;
    const stations = [.6, length / 2, length - .5];
    const slope = buildStructure('dryStone', loop, { ...options, detail, capStations: stations }, x => .10 * x);
    const wrapped = slope.plan.sections.at(-1);
    assert.ok(wrapped.to > length);
    const cuts = slope.plan.capStations;
    for (const s of [...stations, ...slope.plan.sections.map(run => run.from)]) {
      assert.equal(cuts.filter(c => Math.abs(c - s) < 1e-6).length, 1);
    }
    assert.equal(slope.plan.crowns.length, cuts.length + 1);
    verifyClosedCapParts(slope);
    const arc = buildStructure('dryStone', loop.slice(0, 33), { ...options, detail, capLength: 8 });
    assert.equal(arc.plan.crowns.length, 1);
    assert.ok(arc.plan.parts.at(-1).bounds.max.z > 2.2, 'the slab cut across the curve');
    verifyClosedCapParts(arc);
    ring.dispose(); slope.dispose(); arc.dispose();
  }
});

test('wide cap overhangs keep outward bevels on a tight return and consecutive reverse bends', () => {
  const paths = [
    [{ x: 0, z: 0 }, { x: 1.9, z: 0 }, { x: 1.2, z: 2 }],
    [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 1, z: 1 }, { x: 2, z: 1 }, { x: 2, z: 2 }],
  ];
  for (const path of paths) for (const detail of ['full', 'low']) {
    const model = buildStructure('dryStone', path, { width: .82, height: .59, detail,
      coping: 'flat', capLength: .66, capOverhang: .0605 });
    try { verifyClosedCapParts(model); } finally { model.dispose(); }
  }
});

test('flat coping rejects dimensions that create invalid slabs or consume the wall', () => {
  const build = options => buildStructure('dryStone', line, { height: .66, width: .46, coping: 'flat', ...options });
  assert.throws(() => build({ capThickness: .03 }), /thickness/);
  assert.throws(() => build({ capThickness: .25 }), /thickness/);
  assert.throws(() => build({ capOverhang: -.01 }), /overhang/);
  assert.throws(() => build({ capOverhang: .3 }), /overhang/);
  assert.throws(() => build({ height: .45, capThickness: .21 }), /45%/);
  assert.throws(() => build({ capThickness: NaN }), /capThickness/);
  assert.throws(() => build({ capThickness: null }), /finite cap thickness/);
  const tight = [{ x: -.55, z: 0 }, { x: 0, z: 0 }, { x: 0, z: .55 }];
  assert.throws(() => buildStructure('dryStone', tight, { width: .82, coping: 'flat',
    capOverhang: .16, capLength: .65 }), /coping folds/);
});

test('boolean coping defaults still produce upright or no caps as before', () => {
  const implicit = buildStructure('dryStone', line, { height: .66, width: .46 });
  const enabled = buildStructure('dryStone', line, { height: .66, width: .46, coping: true });
  const disabled = buildStructure('dryStone', line, { height: .66, width: .46, coping: false });
  assert.deepEqual(capMesh(implicit).geometry.attributes.position.array, capMesh(enabled).geometry.attributes.position.array);
  assert.ok(implicit.plan.parts.some(part => part.role === 'coping'));
  assert.ok(enabled.plan.parts.some(part => part.role === 'coping'));
  assert.ok(!disabled.plan.parts.some(part => part.role === 'coping'));
  assert.equal(Object.hasOwn(implicit.plan, 'crowns'), false);
  assert.equal(Object.hasOwn(disabled.plan, 'crowns'), false);
  assert.equal(implicit.plan.coping, true);
  assert.equal(disabled.plan.coping, false);
});
