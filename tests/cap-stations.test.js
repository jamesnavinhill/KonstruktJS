import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildStructure, describePlacement } from 'konstruktjs';

const line = [{ x: 0, z: 0 }, { x: 6, z: 0 }];
const dimensions = { seed: 413, height: .59, width: .435, courseHeight: .24, blockLength: .754,
  coping: 'flat', capThickness: .11, capOverhang: .0605 };
const details = ['low', 'full'];
const close = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

function caps(result) {
  return result.plan.parts.filter(part => part.role === 'coping')
    .sort((a, b) => a.stationStart - b.stationStart);
}

function lowerMesh(result) {
  const attributes = result.group.children.find(m => m.material.name === 'stone').geometry.attributes;
  const count = result.plan.parts.find(p => p.role === 'coping').triangleStart * 3;
  const hash = createHash('sha256');
  for (const a of Object.values(attributes)) hash.update(a.array.subarray(0, count * a.itemSize));
  return hash.digest('hex');
}

function assertUnchangedLowerPlan(before, after) {
  const lower = m => m.plan.parts.filter(p => p.role !== 'coping');
  assert.deepEqual(lower(after), lower(before));
  assert.deepEqual(after.plan.cells, before.plan.cells);
  assert.deepEqual(after.plan.sections, before.plan.sections);
  assert.deepEqual(after.plan.anchors, before.plan.anchors);
  assert.equal(lowerMesh(after), lowerMesh(before), 'lower stone vertex data changed');
  close(after.plan.length, before.plan.length);
}

function assertStationCuts(result, expected) {
  const slabs = caps(result);
  assert.equal(slabs.length, expected.length - 1, 'unexpected coping slab count');
  assert.ok(slabs.length > 0);
  close(slabs[0].stationStart, expected[0]);
  for (let i = 0; i < slabs.length; i++) {
    close(slabs[i].stationStart, expected[i]);
    close(slabs[i].stationEnd, expected[i + 1]);
  }
}

function uniqueStations(stations) {
  const sorted = [...stations].sort((a, b) => a - b);
  return sorted.filter((station, index) => index === 0 || station - sorted[index - 1] > 1e-6);
}

test('flat coping keeps the legacy default layout when capStations and capLength are omitted', () => {
  for (const detail of details) {
    const result = buildStructure('dryStone', line, { ...dimensions, detail });
    const target = Math.max(.72, Math.min(1.22, result.plan.blockLength * 2.15));
    const count = Math.ceil(result.plan.length / target);
    const expected = Array.from({ length: count + 1 }, (_, i) => result.plan.length * i / count);
    assertStationCuts(result, expected);
  }
});

test('nine caps on the surveyed 6 m wall keep all 31 stones, anchors and bearing heights at both LODs', () => {
  const stations = Object.freeze([2/3, 4/3, 2, 8/3, 10/3, 4, 14/3, 16/3]);
  const expected = Array.from({ length: 10 }, (_, i) => i * 6 / 9);
  let reference;
  for (const detail of details) {
    const before = buildStructure('dryStone', line, { ...dimensions, detail });
    const after = buildStructure('dryStone', line, { ...dimensions, detail, capStations: stations });
    assert.equal(caps(before).length, 5);
    assert.equal(before.plan.parts.length - caps(before).length, 31);
    assertStationCuts(after, expected);
    assert.deepEqual(after.plan.capStations, stations);
    assert.notEqual(after.plan.capStations, stations);
    const placed = describePlacement(after.plan);
    assert.equal(placed.colliders.length, 40);
    assert.deepEqual(placed.crowns.map(c => c.stationEnd), [...stations, 6]);
    if (reference) assert.deepEqual(placed.colliders, reference);
    reference = placed.colliders;
    assertUnchangedLowerPlan(before, after);
    before.dispose(); after.dispose();
  }
});

test('a curved return keeps the same collision envelope for all stones at both detail levels', () => {
  const path = [{ x: 0, z: 0 }, { x: 3, z: -1.6 }, { x: 6, z: 0 }];
  const capStations = [2/3, 4/3, 2, 8/3, 10/3, 4, 14/3, 16/3];
  const make = detail => buildStructure('dryStone', path, { ...dimensions, detail, capStations });
  const low = make('low'), full = make('full');
  try {
    assert.deepEqual(describePlacement(low.plan).colliders, describePlacement(full.plan).colliders);
    for (const [i, part] of low.plan.parts.entries()) {
      if (part.role === 'coping') continue;
      assert.deepEqual(part.colliderBounds, part.bounds.clone().union(full.plan.parts[i].bounds));
    }
  } finally { low.dispose(); full.dispose(); }
});

test('capLength distributes equal slabs per level bearing run at both LODs', () => {
  const target = .66;
  for (const detail of details) {
    const before = buildStructure('dryStone', line, { ...dimensions, detail });
    const after = buildStructure('dryStone', line, { ...dimensions, detail, capLength: target });
    const expectedCount = 9;
    const expected = Array.from({ length: expectedCount + 1 }, (_, i) => 6 * i / expectedCount);
    assertStationCuts(after, expected);
    assert.equal(after.plan.capLength, target);
    assert.deepEqual(after.plan.capStations, expected.slice(1, -1));
    assertUnchangedLowerPlan(before, after);
    before.dispose(); after.dispose();
  }
});

test('capStations preserves mandatory level joints without splitting other portions of a sloping run', () => {
  const ground = x => .12 * x;
  const before = buildStructure('dryStone', line, { ...dimensions, detail: 'low' }, ground);
  const mandatory = before.plan.sections.slice(1).map(run => run.from);
  assert.ok(mandatory.length > 0, 'sloping terrain should create level bearing changes');
  const candidates = Array.from({ length: 32 }, (_, i) => before.plan.length * (i + 1) / 33);
  const stations = candidates.filter(station => mandatory.every(joint => Math.abs(station - joint) > .02)).slice(0, 6);
  assert.equal(stations.length, 6, 'expected enough distinct internal stations');

  const after = buildStructure('dryStone', line,
    { ...dimensions, detail: 'low', capStations: uniqueStations([...stations, mandatory[0] + 1e-8]) }, ground);
  const expected = uniqueStations([0, ...stations, ...mandatory, before.plan.length]);
  assertStationCuts(after, expected);
  assert.deepEqual(after.plan.capStations, expected.slice(1, -1));
  assertUnchangedLowerPlan(before, after);
  const plain = buildStructure('dryStone', line, { ...dimensions, capStations: [] }, ground);
  assertStationCuts(plain, [0, ...mandatory, 6]);
  assert.throws(() => buildStructure('dryStone', line, { ...dimensions, capStations: [mandatory[0] - .005] }, ground), /bevel/);
  before.dispose(); after.dispose(); plain.dispose();
});

test('capStations rejects invalid stations and cannot be combined with capLength', () => {
  const build = options => buildStructure('dryStone', line, { ...dimensions, ...options });
  for (const capStations of [
    [NaN], [1, 1], [2, 1], [-.01], [6.01], [0], [6], [1, 1.015], [.001], [5.999],
    [1, , 2], '2', null, [null], ['2'], [Infinity],
  ]) {
    assert.throws(() => build({ capStations }));
  }
  assert.throws(() => build({ capStations: [1], capLength: .7 }));
  assert.throws(() => build({ capLength: 0 }));
  assert.throws(() => build({ capLength: NaN }));
  assert.throws(() => build({ capLength: .02 }));
  assert.throws(() => build({ capLength: .7, coping: false }), /flat/);
  assert.throws(() => build({ capStations: [1, 2], coping: true }), /flat/);
});
