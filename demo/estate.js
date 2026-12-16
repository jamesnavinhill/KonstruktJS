const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({key, label, value, min, max, step, unit})
const choice = (key, label, ...values) => ({key, label, value: values[0], values})

export const estate = [
  ['estateFence', 'Estate fence', 'Homestead', 8.6, [
    choice('style', 'Infill', 'scroll', 'plain', 'timber'),
    choice('masonry', 'Masonry', 'stone', 'brick', 'none'),
    choice('finial', 'Pier top', 'ball', 'pyramid', 'flat'),
    range('height', 'Height', 1.65, 1.15, 2.4, .01),
    range('plinth', 'Plinth', .46, .18, .65, .01),
    range('bay', 'Pier spacing', 2.45, 1.3, 3.2),
    range('spacing', 'Bar spacing', .15, .10, .22, .01),
    {key: 'gate', label: 'Gate', value: 'double', values: ['none', 'single', 'double']},
    range('gateWidth', 'Gate width', 3.2, .9, 4.8, .05),
    range('gateAngle', 'First leaf', 0, -105, 105, 1, '°'),
    range('secondAngle', 'Second leaf', 0, -105, 105, 1, '°'),
    choice('detail', 'Detail', 'full', 'low')
  ]]
]
