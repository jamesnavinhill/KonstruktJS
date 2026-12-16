const family = 'Wildwood'
const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit })
const choice = (key, label, value, ...values) => ({ key, label, value, values })
const height = (value, min, max) => range('height', 'Height', value, min, max, .01)
const rods = value => range('diameter', 'Rod diameter', value, .016, .044, .002)
const seed = range('seed', 'Seed', 7, 1, 100, 1, '')
const detail = choice('detail', 'Detail', 'full', 'full', 'low')

export const wildwood = [
  ['deadHedge', 'Dead hedge', family, 5.8, [
    choice('style', 'Fill', 'brush', 'brush', 'prunings'),
    height(.96, .5, 1.6), range('width', 'Clear width', .45, .25, .8),
    range('spacing', 'Stake spacing', 1, .6, 1.6, .1),
    range('density', 'Density', 1, .6, 1.4, .05, ''), seed, detail
  ], .46],
  ['wattle', 'Wattle fence', family, 5.6, [
    height(.95, .4, 1.6), range('spacing', 'Stake spacing', .38, .25, .65, .01),
    rods(.026), seed, detail
  ], .9],
  ['hurdle', 'Hazel hurdle', family, 5.4, [
    height(1.12, .55, 1.8), range('bay', 'Panel span', 1.8, 1, 2.4, .1),
    rods(.032), seed, detail
  ], .36],
  ['livingWillow', 'Living willow', family, 5.4, [
    height(1.55, .8, 2.4), range('spacing', 'Root spacing', .36, .24, .6, .02),
    rods(.028), {key: 'sprouts', label: 'New growth', value: true}, seed, detail
  ], .74],
  ['fascine', 'Fascine', family, 4.8, [
    range('diameter', 'Bundle diameter', .3, .16, .48, .02),
    range('spacing', 'Tie spacing', .7, .4, 1.2, .05),
    range('layers', 'Bundles', 2, 1, 3, 1, ''), seed, detail
  ], .84]
]
