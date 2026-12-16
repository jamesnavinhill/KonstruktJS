import { Color, Vector3 } from 'three';
import { clamp, dimension, hash, swatch } from './solid.js';

const sandstone = [0xa85d46, 0xb16b50, 0xa35743, 0xb87558, 0xa8614b, 0x99533f];
const trim = [0xb87859, 0xb26950, 0xbf7a5a, 0xac654d];
const sides = [['left', -1], ['right', 1]];

// All panels, plinth joints, piers and caps use one piecewise-linear offset
// frame. An exposed cap may project beyond either end of the authored path.
function framing(site) {
  const { plan, at } = site;
  const n = plan.anchors.length > 2 ? Math.ceil(plan.length / 0.18) : 1;
  const pitch = plan.length / n;
  const frames = Array.from({ length: n + 1 }, (_, i) => {
    const p = at(i * pitch), q = at(i * pitch, 1);
    return { ...p, nx: q.x - p.x, nz: q.z - p.z };
  });
  function sample(s, t = 0) {
    if (plan.closed) s = ((s % plan.length) + plan.length) % plan.length;
    if (s < 0 || s > plan.length) {
      const p = s < 0 ? frames[0] : frames[n], extra = s < 0 ? s : s - plan.length;
      return { x: p.x + p.nx * t + p.nz * extra, z: p.z + p.nz * t - p.nx * extra };
    }
    const i = Math.min(n - 1, Math.floor(s / pitch));
    const a = frames[i], b = frames[i + 1], f = s / pitch - i;
    return {
      x: a.x + (b.x - a.x) * f + t * (a.nx + (b.nx - a.nx) * f),
      z: a.z + (b.z - a.z) * f + t * (a.nz + (b.nz - a.nz) * f),
    };
  }
  return { ...site, at: sample, pitch };
}

function surveySection(site, index, from, to, faceOffset) {
  const section = { index, fromStation: from, toStation: to };
  const n = 2 * Math.max(1, Math.ceil((to - from) / 0.28));
  for (const [side, sign] of sides) {
    const samples = [];
    for (let i = 0; i <= n; i++) {
      const station = from + (to - from) * i / n;
      const p = site.at(station, sign * faceOffset);
      samples.push({ station, ...p, groundY: site.ground(p) });
    }
    section[side] = {
      samples, groundY: samples[n / 2].groundY,
      groundMin: Math.min(...samples.map(p => p.groundY)),
      groundMax: Math.max(...samples.map(p => p.groundY)),
    };
  }
  return section;
}

function finishSurvey(section, topY) {
  section.topY = topY;
  for (const [side] of sides) {
    const face = section[side];
    face.exposedHeight = topY - face.groundY;
    for (const p of face.samples) p.exposedHeight = topY - p.groundY;
  }
}

// A clockwise (offset, elevation) profile gives a positive end cap. The
// opposite cap is wound in reverse so a free end is an actual closed solid.
function sweep(site, role, start, end, profile, fields, color, bevel = 0, plaster = false) {
  const low = site.plan.detail === 'low';
  const e = low ? 0 : Math.min(bevel, (end - start) * 0.12);
  const left = Math.min(...profile.map(p => p[0])), right = Math.max(...profile.map(p => p[0]));
  const bottomY = Math.min(...profile.map(p => p[1])), topY = Math.max(...profile.map(p => p[1]));
  const tm = (left + right) / 2, ym = (bottomY + topY) / 2;
  const batch = site.member(role, { stationStart: start, stationEnd: end, bottomY, topY, ...fields },
    color, plaster ? 'plaster' : 'stone');
  const stations = [];
  if (e) stations.push(start + e, end - e);
  for (let i = Math.floor(start / site.pitch) + 1; i * site.pitch < end; i++) stations.push(i * site.pitch);
  if (role === 'plaster' && !low) {
    const n = Math.ceil((end - start) / 0.19);
    for (let i = 1; i < n; i++) stations.push(start + (end - start) * i / n);
  }
  const cuts = [start];
  for (const s of stations.sort((a, b) => a - b)) {
    if (s - cuts.at(-1) > 0.00015 && end - s > 0.00015) cuts.push(s);
  }
  cuts.push(end);
  const vertex = (s, t, y) => {
    const p = site.at(s, t);
    return new Vector3(p.x, y, p.z);
  };
  let prev;
  for (const [i, s] of cuts.entries()) {
    const boundary = !i || i === cuts.length - 1;
    const ring = profile.map(([offset, elevation]) => {
      const t = boundary ? offset + (tm - offset) * Math.min(0.35, 2 * e / (right - left)) : offset;
      const y = boundary ? elevation + (ym - elevation) * Math.min(0.35, 2 * e / (topY - bottomY)) : elevation;
      const p = vertex(s, t, y);
      if (plaster) {
        const margin = Math.min(y - bottomY, topY - y, s - start, end - s);
        const wash = Math.sin(s * 5 + y * 1.8) * 0.016 + Math.cos(s * 11 - y * 8) * 0.010;
        p.tone = 1 + wash - 0.15 * Math.exp(-margin / 0.05);
      } else p.tone = boundary && e ? 0.82 : 1;
      return p;
    });
    const center = boundary ? vertex(s, tm, ym) : null;
    for (let j = 0; j < ring.length; j++) {
      const k = (j + 1) % ring.length;
      if (prev) batch.quad(prev[j], prev[k], ring[k], ring[j]);
      if (!i) batch.tri(center, ring[k], ring[j]);
      else if (boundary) batch.tri(center, ring[j], ring[k]);
    }
    prev = ring;
  }
}

function box(left, right, bottom, top, cut = 0, ridge = 0) {
  const e = Math.min(cut, (right - left) * 0.2, (top - bottom) * 0.18);
  if (!e && !ridge) return [[left, bottom], [left, top], [right, top], [right, bottom]];
  const crown = top - ridge;
  const points = [
    [left + e, bottom], [left, bottom + e], [left, crown - e], [left + e, crown],
    [right - e, crown], [right, crown - e], [right, bottom + e], [right - e, bottom],
  ];
  if (ridge) points.splice(4, 0, [(left + right) / 2, top]);
  return points;
}

function panel(site, section) {
  const { plan } = site;
  const { fromStation: a, toStation: b, index, fieldTopY } = section;
  const half = plan.width / 2, core = half - 0.033;
  const low = plan.detail === 'low';
  const seed = hash(plan.seed + index * 1901);
  const lime = new Color(0xe8dbc1).multiplyScalar(0.97 + (seed % 31) / 600);
  const backing = box(-core, core, section.baseY, fieldTopY);
  sweep(site, 'core', a, b, backing, { section: index }, lime, 0, true);

  for (const [side, sign] of sides) {
    const meta = { section: index, side }, face = section[side];
    const interval = (l, r) => sign < 0 ? [-r, -l] : [l, r];
    const [left, right] = interval(core, half);
    const y0 = face.plinthTopY, y1 = fieldTopY;
    const profile = [[left, y0]];
    if (!low && sign < 0) profile.push([left, y0 + 0.048], [left, (y0 + y1) / 2], [left, y1 - 0.048]);
    profile.push([left, y1], [right, y1]);
    if (!low && sign > 0) profile.push([right, y1 - 0.048], [right, (y0 + y1) / 2], [right, y0 + 0.048]);
    profile.push([right, y0]);
    sweep(site, 'plaster', a, b, profile, meta, lime, 0, true);

    // Independent courses on the two sides let one face retain a terrace
    // while the other descends to the lane. The core fills the level change.
    const divisions = Math.max(1, Math.round((b - a) / 0.52)) * 2;
    for (let row = 0; row < face.courses; row++) {
      const top = y0 - plan.sillHeight - row * plan.courseHeight;
      const base = top - plan.courseHeight;
      for (let i = 0; i < divisions;) {
        const j = Math.min(divisions, i + (!i && (row & 1) ? 1 : 2));
        const stone = box(...interval(core, half + plan.projection), base, top, low ? 0 : 0.006);
        const tone = swatch(sandstone, seed + sign * 317 + row * 193 + i * 41);
        sweep(site, 'sandstone-plinth', a + (b - a) * i / divisions, a + (b - a) * j / divisions,
          stone, { ...meta, course: row }, tone, 0.007);
        i = j;
      }
    }
    const table = box(...interval(core, half + plan.projection + 0.013), y0 - plan.sillHeight, y0, low ? 0 : 0.008);
    sweep(site, 'water-table', a, b, table, meta, swatch(trim, seed + sign * 31, 1.05), 0.004);
  }

  if (plan.coping) {
    const n = Math.max(1, Math.round((b - a) / 0.74));
    const w = half + plan.capOverhang;
    for (let i = 0; i < n; i++) {
      const profile = box(-w, w, fieldTopY, section.topY, low ? 0 : 0.009, low ? 0 : 0.018);
      sweep(site, 'coping', a + (b - a) * i / n, a + (b - a) * (i + 1) / n,
        profile, { section: index }, swatch(trim, seed + i * 47), 0.0065);
    }
  }
}

function pier(site, support, capExtension) {
  const { plan } = site;
  const { fromStation: a, toStation: b, index, end, baseY, shaftTopY } = support;
  const low = plan.detail === 'low';
  const half = plan.width / 2 + plan.projection + 0.018;
  const n = Math.max(1, Math.round((shaftTopY - baseY) / 0.22));
  const pitch = (shaftTopY - baseY) / n;
  const key = hash(plan.seed + index * 1079);
  for (let i = 0; i < n; i++) {
    const profile = box(-half, half, baseY + i * pitch, baseY + (i + 1) * pitch, low ? 0 : 0.006);
    sweep(site, 'pier', a, b, profile, { pier: index, end, course: i }, swatch(sandstone, key + i * 79), 0.006);
  }
  if (plan.coping) {
    const w = half + plan.capOverhang;
    const profile = box(-w, w, shaftTopY, support.topY, low ? 0 : 0.011, low ? 0 : 0.023);
    sweep(site, 'pier-cap', a - capExtension, b + capExtension, profile, { pier: index, end },
      swatch(trim, key + 167, 1.06), 0.011);
  }
}

export function courtWall(input, options) {
  const site = framing(input);
  const { plan } = site;
  const bay = dimension(options.bay, 2.2, 1, 3.2);
  const plinthHeight = Math.min(dimension(options.plinthHeight, 0.38, 0.18, 0.80), plan.height * 0.52);
  const coping = options.coping !== false;
  const capOverhang = dimension(options.capOverhang, 0.06, 0.03, 0.13);
  const projection = 0.026;
  const capHeight = coping ? Math.min(0.115, plan.height * 0.13) : 0;
  const sillHeight = Math.min(0.064, plinthHeight * 0.26);
  const courseHeight = (plinthHeight - sillHeight) / Math.max(1, Math.round((plinthHeight - sillHeight) / 0.16));
  const nominal = clamp(plan.width + 0.035, 0.26, 0.46);
  const count = plan.closed ? Math.max(3, Math.round(plan.length / bay)) :
    Math.max(1, Math.round((plan.length - nominal) / bay));
  const pierWidth = Math.min(nominal, plan.length / (count + 1) * 0.52);
  const stride = (plan.length - (plan.closed ? 0 : pierWidth)) / count;
  const fieldLength = stride - pierWidth;
  Object.assign(plan, { bay, plinthHeight, coping, capOverhang, capHeight, projection, sillHeight,
    courseHeight, pierWidth, sections: [], piers: [] });
  for (let i = 0; i < count; i++) {
    const a = i * stride + pierWidth;
    plan.sections.push(surveySection(site, i, a, a + fieldLength, plan.width / 2 + projection));
  }
  const first = plan.sections[0];
  const datum = Math.max(first.left.groundY, first.right.groundY);
  for (const section of plan.sections) {
    let level = -Infinity;
    for (const [side] of sides) {
      const face = section[side];
      const target = Math.max(face.groundY, face.groundMax - plinthHeight * 0.45);
      const reference = datum + Math.round((target - datum) / courseHeight) * courseHeight;
      level = Math.max(level, reference);
      face.plinthTopY = reference + plinthHeight;
      const bed = face.plinthTopY - sillHeight;
      face.courses = Math.max(1, Math.ceil((bed - face.groundMin + 0.06) / courseHeight));
      face.baseY = bed - face.courses * courseHeight;
    }
    section.baseY = Math.min(section.left.baseY, section.right.baseY);
    finishSurvey(section, level + plan.height);
    section.fieldTopY = section.topY - capHeight;
    panel(site, section);
  }
  for (let i = 0; i < count + (plan.closed ? 0 : 1); i++) {
    const a = i * stride;
    const p = surveySection(site, i, a, a + pierWidth, plan.width / 2 + projection + 0.018);
    p.end = plan.closed ? null : i === 0 ? 'start' : i === count ? 'end' : null;
    const prev = plan.sections[i - 1] ?? (plan.closed ? plan.sections.at(-1) : null);
    const next = plan.sections[i];
    p.baseY = Math.min(p.left.groundMin, p.right.groundMin, prev?.baseY ?? Infinity, next?.baseY ?? Infinity) - 0.045;
    p.shaftTopY = Math.max(prev?.topY ?? -Infinity, next?.topY ?? -Infinity);
    finishSurvey(p, p.shaftTopY + capHeight);
    plan.piers.push(p);
    pier(site, p, Math.min(capOverhang, fieldLength * 0.25));
  }
}
