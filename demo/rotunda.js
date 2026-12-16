const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit });

export const rotundas = [
  ['rotunda', 'Garden rotunda', 'Stonecraft', 2.25, [
    range('radius', 'Ring radius', 2.25, 1.65, 4.5, .01),
    range('columns', 'Columns', 8, 6, 10, 2, ''),
    range('height', 'Clear height', 2.55, 2, 3.8, .01),
    range('steps', 'Steps', 2, 1, 3, 1, ''),
    { key: 'roof', label: 'Dome', value: 'verdigris', values: ['verdigris', 'slate', 'none'] },
    { key: 'stone', label: 'Stone', value: 'limestone', values: ['limestone', 'sandstone'] },
    range('seed', 'Seed', 19, 1, 100, 1, ''),
    { key: 'detail', label: 'Detail', value: 'full', values: ['full', 'low'] }
  ]]
];
