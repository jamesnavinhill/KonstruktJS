const range = (key, label, value, min, max, step = 0.01, unit = 'm') =>
  ({ key, label, value, min, max, step, unit });

export const balustrades = [
  ['balustrade', 'Stone balustrade', 'Stonecraft', 7.4, [
    { key: 'style', label: 'Infill', value: 'turned', values: ['turned', 'panel'] },
    { key: 'stone', label: 'Stone', value: 'limestone', values: ['limestone', 'sandstone', 'travertine'] },
    range('height', 'Rail height', 1.08, .68, 1.65),
    range('width', 'Plinth width', .34, .22, .58),
    range('bay', 'Pier spacing', 2.45, 1.2, 4, .01),
    range('spacing', 'Baluster pitch', .25, .18, .42),
    { key: 'spheres', label: 'Stone finials', value: true },
    range('seed', 'Seed', 34, 1, 100, 1, ''),
    { key: 'detail', label: 'Detail', value: 'full', values: ['full', 'low'] }
  ], .54]
];
