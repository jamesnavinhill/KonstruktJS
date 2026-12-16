const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit })
const choice = (key, label, value, ...values) => ({ key, label, value, values })
const wire = [
  range('sag', 'Wire sag', .045, 0, .15, .005),
  range('wireDiameter', 'Wire diameter', .012, .006, .024, .002),
  choice('detail', 'Detail', 'full', 'full', 'low')
]

export const vines = [
  ['vineArbor', 'Vine arbor', 'Homestead', 5.4, [
    range('width', 'Clear width', 3.2, 1.4, 4.8),
    range('height', 'Clear height', 2.65, 1.9, 3.8),
    range('bay', 'Bay length', 2.4, 1.1, 3.4, .1),
    range('postWidth', 'Post width', .18, .12, .26, .01),
    range('rows', 'Overhead wires', 6, 2, 10, 1, ''), ...wire
  ]],
  ['wireTrellis', 'Wire trellis', 'Homestead', 6.4, [
    choice('mount', 'Supports', 'posts', 'posts', 'wall'),
    range('height', 'Top wire', 1.85, .85, 3.2),
    range('bay', 'Bay length', 2.1, .9, 3.4, .1),
    range('postWidth', 'Post width', .14, .10, .22, .01),
    range('rows', 'Wire rows', 5, 2, 8, 1, ''),
    range('standOff', 'Bracket reach', .12, .06, .30, .01),
    choice('side', 'Facing', 'right', 'right', 'left'), ...wire
  ]]
]
