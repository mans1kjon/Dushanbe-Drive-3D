import { roads, buildings } from '../src/city-data.js';

const errors = [];
let roadSegments = 0;
let roadLength = 0;
let zeroLengthSegments = 0;
let buildingArea = 0;
let minHeight = Infinity;
let maxHeight = 0;

if (!Array.isArray(roads) || roads.length === 0) errors.push('Road dataset is empty or invalid');
if (!Array.isArray(buildings) || buildings.length === 0) errors.push('Building dataset is empty or invalid');

for (const [index, road] of roads.entries()) {
  if (!Array.isArray(road.p) || road.p.length < 2) {
    errors.push(`Road ${index}: requires at least two points`);
    continue;
  }
  if (!(Number.isFinite(road.w) && road.w > 0 && road.w < 80)) {
    errors.push(`Road ${index}: invalid width ${road.w}`);
  }
  for (const [pointIndex, point] of road.p.entries()) {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
      errors.push(`Road ${index} point ${pointIndex}: invalid coordinate`);
    }
  }
  for (let i = 1; i < road.p.length; i++) {
    const a = road.p[i - 1], b = road.p[i];
    if (!a?.every(Number.isFinite) || !b?.every(Number.isFinite)) continue;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    roadSegments++;
    if (length < 0.05) zeroLengthSegments++;
    roadLength += length;
  }
}

for (const [index, building] of buildings.entries()) {
  if (!Array.isArray(building.p) || building.p.length < 3) {
    errors.push(`Building ${index}: footprint requires at least three points`);
    continue;
  }
  if (!(Number.isFinite(building.h) && building.h >= 2 && building.h <= 250)) {
    errors.push(`Building ${index}: invalid height ${building.h}`);
  } else {
    minHeight = Math.min(minHeight, building.h);
    maxHeight = Math.max(maxHeight, building.h);
  }
  let twiceArea = 0;
  for (let i = 0; i < building.p.length; i++) {
    const a = building.p[i], b = building.p[(i + 1) % building.p.length];
    if (!Array.isArray(a) || !Array.isArray(b) ||
        a.length !== 2 || b.length !== 2 ||
        !a.every(Number.isFinite) || !b.every(Number.isFinite)) {
      errors.push(`Building ${index}: invalid footprint coordinate`);
      break;
    }
    twiceArea += a[0] * b[1] - b[0] * a[1];
  }
  const area = Math.abs(twiceArea) / 2;
  if (!(area > 1)) errors.push(`Building ${index}: footprint area is too small or degenerate`);
  buildingArea += area;
}

console.log(JSON.stringify({
  roads: roads.length,
  roadSegments,
  roadLengthMetersApprox: Math.round(roadLength),
  nearZeroRoadSegments: zeroLengthSegments,
  buildings: buildings.length,
  buildingFootprintArea: Math.round(buildingArea),
  buildingHeightRange: [minHeight, maxHeight]
}, null, 2));

if (errors.length) {
  console.error('CITY DATA AUDIT FAILED');
  for (const error of errors.slice(0, 100)) console.error(` - ${error}`);
  if (errors.length > 100) console.error(`... and ${errors.length - 100} more errors`);
  process.exitCode = 1;
} else {
  console.log('CITY DATA AUDIT PASSED: road centerlines and building footprints are finite and usable.');
}
