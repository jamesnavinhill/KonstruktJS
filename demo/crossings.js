const range = (key, label, value, min, max, step = .05, unit = 'm') =>
  ({ key, label, value, min, max, step, unit })
const choice = (key, label, value, ...values) => ({ key, label, value, values })
const seed = range('seed', 'Seed', 7, 1, 100, 1, '')
const detail = choice('detail', 'Detail', 'full', 'full', 'low')
const guards = range('railingHeight', 'Rail height', .95, .65, 1.3)
const bay = (v, min = .75) => range('bay', 'Bay length', v, min, 2.4)
const gap = (v) => range('gap', 'Board gap', v, .006, .06, .002)
const boards = range('plankWidth', 'Board width', .18, .10, .32, .01)
const deck = (width) => range('width', 'Deck width', width, .8, 3)
const sag = (value, max) => range('sag', 'Sag', value, .02, max, .01)

export const crossings = [
  ['archBridge', 'Arch bridge', 'Crossings', 7.4, [
    choice('profile', 'Construction', 'timber', 'timber', 'masonry'),
    deck(1.55), range('rise', 'Arch rise', .88, .08, 1.65, .01),
    range('clearSpan', 'Clear span', 3.6, 1.2, 6.8, .05),
    range('clearRise', 'Clear rise', .55, .1, 1.55, .01),
    range('deckRise', 'End clearance', .28, .12, 1.6, .01),
    choice('railing', 'Railings', 'both', 'both', 'left', 'right', 'none'),
    choice('parapet', 'Parapet', 'stone', 'stone', 'balusters', 'none'),
    range('parapetHeight', 'Parapet height', .52, .38, 1.3, .01),
    guards, bay(1.2), boards, gap(.012), detail
  ]],
  ['suspensionBridge', 'Suspension bridge', 'Crossings', 8.6, [
    deck(1.25), sag(.48, 1.4), range('towerHeight', 'Tower height', 2.45, 1.8, 3.6),
    range('deckRise', 'End clearance', 1.15, .55, 2.5), guards,
    bay(.7, .4), boards, gap(.032), detail
  ]],
  ['steppingLogs', 'Stepping logs', 'Crossings', 5.2, [
    range('diameter', 'Diameter', .38, .20, .75, .01),
    range('spacing', 'Stride', .56, .28, 1.2, .01),
    range('height', 'Top height', .27, .08, .85, .01),
    range('heightVariation', 'Height variation', .09, 0, .35, .01),
    range('scatter', 'Stagger', .48, 0, 1, .01, ''),
    range('sizeVariation', 'Size variation', .42, 0, 1, .01, ''), seed, detail
  ], .94],
  ['ropeRail', 'Rope railing', 'Crossings', 6.4, [
    choice('infill', 'Infill', 'net', 'net', 'rails'),
    range('height', 'Rail height', 1.05, .55, 1.65), bay(1.6),
    range('diameter', 'Post diameter', .16, .12, .32, .01),
    range('ropeDiameter', 'Rope diameter', .032, .018, .05, .002),
    range('rows', 'Rope rows', 2, 2, 4, 1, ''), sag(.10, .32), detail
  ], .85]
]
