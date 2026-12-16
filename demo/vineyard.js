const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit })
const choice = (key, label, value, ...values) => ({ key, label, value, values })

export const vineyard = [
  ['vineyardWall', 'Vineyard wall', 'Stonecraft', 9.3, [
    choice('finish', 'Masonry', 'sandstone', 'sandstone', 'rubble'),
    choice('niches', 'Blind arches', 'single', 'none', 'single', 'each'),
    { key: 'buttresses', label: 'Buttresses', value: true },
    choice('side', 'Show face', 'right', 'right', 'left'),
    range('height', 'Wall height', 2.4, .95, 4.2, .01),
    range('width', 'Wall thickness', .64, .4, 1.1, .01),
    range('bay', 'Bay length', 3.1, 1.8, 5.5, .1),
    range('courseHeight', 'Course height', .19, .14, .32, .01),
    range('seed', 'Seed', 37, 1, 100, 1, ''),
    choice('detail', 'Detail', 'full', 'full', 'low')
  ], .54]
]
