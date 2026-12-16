const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit })
const angle = (key, label, value) => range(key, label, value, -105, 105, 1, '°')

export const yardFence = [
  ['yardFence', 'Yard fence', 'Homestead', 8, [
    { key: 'style', label: 'Infill', value: 'picket', values: ['picket', 'stake', 'board', 'paddock'] },
    range('height', 'Height', 1.15, .7, 1.8, .01),
    range('bay', 'Post spacing', 1.8, 1, 2.8, .05),
    range('gap', 'Clear gap', .04, .005, .12, .005),
    range('rows', 'Rails', 3, 2, 4, 1, ''),
    { key: 'gate', label: 'Gate', value: 'double', values: ['none', 'single', 'double'] },
    range('gateWidth', 'Gate width', 2.8, .85, 3.8, .05),
    angle('gateAngle', 'First leaf', 65),
    angle('secondAngle', 'Second leaf', 90),
    { key: 'detail', label: 'Detail', value: 'full', values: ['full', 'low'] }
  ]]
]
