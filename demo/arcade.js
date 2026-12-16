const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit })
const choice = (key, label, value, ...values) => ({ key, label, value, values })

export const arcades = [
  ['arcade', 'Garden arcade', 'Stonecraft', 8.55, [
    choice('shape', 'Arch profile', 'round', 'round', 'pointed'),
    choice('condition', 'Skyline', 'intact', 'intact', 'ruin'),
    range('sill', 'Sill height', 0, 0, 1.45),
    range('bay', 'Bay length', 2.85, 1.55, 4.6),
    range('height', 'Wall height', 3.25, 1.65, 4.8, .01),
    range('width', 'Wall thickness', .52, .32, .95, .01),
    choice('finish', 'Masonry', 'sandstone', 'sandstone', 'rubble'),
    range('seed', 'Seed', 43, 1, 100, 1, ''),
    choice('detail', 'Detail', 'full', 'full', 'low')
  ], .70]
]
