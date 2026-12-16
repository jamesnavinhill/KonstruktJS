import { createArcTable, resamplePolyline } from './path-layout.js';

const finite = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const MAX_AUFSTAENDERUNG = 3;

export function interpolateConstructionProfile(points, profile, point, fallback) {
  if (!profile?.length || !points?.length || points.length !== profile.length) return fallback;
  let nearest = 0;
  let nearestDistance = Infinity;
  for (let index = 0; index < points.length; index += 1) {
    const distance = (points[index].x - point.x) ** 2 + (points[index].z - point.z) ** 2;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = index;
    }
  }
  if (points.length < 2) return finite(profile[0], fallback);
  const neighbour = nearest === 0 ? 1
    : nearest === points.length - 1 ? points.length - 2
      : ((points[nearest - 1].x - point.x) ** 2 + (points[nearest - 1].z - point.z) ** 2)
        < ((points[nearest + 1].x - point.x) ** 2 + (points[nearest + 1].z - point.z) ** 2)
        ? nearest - 1 : nearest + 1;
  const a = points[nearest];
  const b = points[neighbour];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSquared = dx * dx + dz * dz;
  if (!(lengthSquared > 1e-9)) return finite(profile[nearest], fallback);
  const fraction = clamp(((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSquared, 0, 1);
  return finite(profile[nearest], fallback) + (finite(profile[neighbour], fallback) - finite(profile[nearest], fallback)) * fraction;
}

export function createBoardwalkConstructionPlan(plan) {
  const points = resamplePolyline(plan?.adapted?.points || [], 0.16);
  if (points.length < 2) return null;
  const arcTable = createArcTable(points);
  arcTable.closed = !!plan.closed;
  const totalLength = arcTable.totalLength;
  if (!(totalLength > 0.3)) return null;

  const settings = plan?.settings || {};
  const width = clamp(finite(settings.width, 1.2), 0.5, 4);
  const deckRise = clamp(finite(settings.deckRise, 0.16), 0.04, MAX_AUFSTAENDERUNG);
  const plankWidth = clamp(finite(settings.plankWidth, 0.14), 0.06, 0.35);
  const plankGap = clamp(finite(settings.plankGap, 0.012), 0, 0.06);
  const plankThickness = clamp(plankWidth * 0.28, 0.02, 0.08);
  const postSpacingTarget = clamp(finite(settings.postSpacing, 1.8), 0.8, 4);
  const fieldCount = Math.max(1, Math.round(totalLength / postSpacingTarget));
  const postSpacing = totalLength / fieldCount;
  const supportPoints = plan.compilerReadyPoints || plan.adapted?.points || [];
  const supportProfile = plan.supportProfile || [];
  const groundProfile = plan.groundProfile || supportProfile;
  const fallbackHeight = finite(plan.startY, 0);
  const terrainAt = typeof plan.terrainAt === 'function' ? plan.terrainAt : null;
  const deckTopAt = point => interpolateConstructionProfile(supportPoints, supportProfile, point, fallbackHeight) + deckRise;
  const profileGroundAt = point => interpolateConstructionProfile(supportPoints, groundProfile, point, fallbackHeight);
  const groundAt = point => {
    if (!terrainAt) return profileGroundAt(point);
    const value = Number(terrainAt(point.x, point.z));
    return Number.isFinite(value) ? value : profileGroundAt(point);
  };

  return {
    points,
    arcTable,
    totalLength,
    width,
    deckRise,
    plankWidth,
    plankGap,
    plankThickness,
    deckPattern: settings.deckPattern === 'laengs' ? 'laengs' : 'quer',
    postSpacingTarget,
    fieldCount,
    postSpacing,
    postStations: Array.from({ length: fieldCount + 1 }, (_, index) => Math.min(totalLength, index * postSpacing)),
    supportPoints,
    supportProfile,
    groundProfile,
    fallbackHeight,
    deckTopAt,
    groundAt,
    seed: finite(settings.seed, 1),
    hueVariation: clamp(finite(settings.hueVariationDeg, 6), 0, 20) / 20
  };
}
