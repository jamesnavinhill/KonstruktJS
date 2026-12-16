const range = (key, label, value, min, max, step = 0.05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit });
const choice = (key, label, value, ...values) => ({ key, label, value, values });
const finish = seed => [
  range('seed', 'Seed', seed, 1, 100, 1, ''),
  choice('detail', 'Detail', 'full', 'full', 'low'),
];

export const stonecraft = [
  ['dryStone', 'Dry stone wall', 'Stonecraft', 6.4, [
    range('height', 'Wall height', 1.12, 0.45, 2.2, 0.01),
    range('width', 'Base width', 0.56, 0.30, 1.2, 0.02),
    range('blockLength', 'Stone length', 0.44, 0.24, 0.82, 0.02),
    range('courseHeight', 'Course height', 0.17, 0.10, 0.28, 0.01),
    range('batter', 'Taper', 0.18, 0, 0.30, 0.01, ''),
    { ...choice('coping', 'Coping', true, true, 'flat', false),
      labels: ['Upright stones', 'Flat slabs', 'None'] },
    range('capThickness', 'Slab thickness', .11, .07, .16, .01),
    range('capOverhang', 'Slab overhang', .05, 0, .12, .01),
    ...finish(17),
  ], 0.90],
  ['gabion', 'Gabion', 'Stonecraft', 5.4, [
    range('height', 'Basket height', 1.0, 0.4, 1.8),
    range('width', 'Basket width', 0.55, 0.35, 1.0),
    range('bay', 'Basket length', 1.8, 0.8, 2.6, 0.1),
    range('stoneSize', 'Fill size', 0.18, 0.12, 0.30, 0.01),
    range('meshSize', 'Wire pitch', 0.10, 0.06, 0.16, 0.01),
    ...finish(29),
  ], 0.30],
  ['boulders', 'Boulder edging', 'Stonecraft', 6.6, [
    choice('geology', 'Geology', 'granite', 'granite', 'limestone', 'sandstone'),
    range('width', 'Border width', 0.88, 0.30, 1.8, 0.02),
    range('height', 'Rock height', 0.58, 0.15, 1.4, 0.01),
    range('spacing', 'Spacing', 0.82, 0.30, 1.8, 0.02),
    range('sizeVariation', 'Size variation', 0.74, 0, 1, 0.01, ''),
    ...finish(11),
  ], 1.25],
  ['polygonal', 'Polygonal wall', 'Stonecraft', 6.0, [
    range('height', 'Wall height', 1.45, 0.50, 2.6),
    range('width', 'Wall width', 0.42, 0.22, 1.0, 0.02),
    range('stoneSize', 'Stone size', 0.48, 0.24, 0.85, 0.01),
    range('gap', 'Joint width', 0.012, 0.002, 0.032, 0.002),
    { key: 'coping', label: 'Capstones', value: true },
    ...finish(7),
  ], 0.60],
  ['courtWall', 'Courtyard wall', 'Stonecraft', 7.0, [
    choice('field', 'Panel', 'plaster', 'plaster', 'brick'),
    range('height', 'Wall height', 1.55, 0.65, 2.6),
    range('width', 'Wall thickness', 0.34, 0.22, 0.70, 0.02),
    range('bay', 'Pier spacing', 2.2, 1, 3.2, 0.1),
    { key: 'coping', label: 'Coping', value: true },
    choice('capStyle', 'Coping style', 'stone', 'stone', 'tile'),
    range('plinthHeight', 'Plinth height', 0.38, 0.18, 0.8, 0.01),
    range('capOverhang', 'Cap overhang', 0.06, 0.03, 0.13, 0.01),
    ...finish(23),
  ], 0.45],
];
