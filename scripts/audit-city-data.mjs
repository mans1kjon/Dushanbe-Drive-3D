import { roads, buildings } from '../src/city-data.js';
import { OSM_LANDMARKS } from '../src/landmarks/osm-landmark-geometry.js';
import osmRoadSupplement from '../src/roads/osm-road-supplement.json' with { type: 'json' };
import osmBuildingSupplement from '../src/buildings/osm-building-supplement.json' with { type: 'json' };
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';

const completeRoads = [...roads, ...osmRoadSupplement.roads];
const completeBuildings = [...buildings, ...osmBuildingSupplement.buildings];
const nationalMuseumFootprint = osmBuildingSupplement.buildings.find(building => building.osmId === 1375031751);
const amphitheaterFootprint = osmBuildingSupplement.buildings.find(building => building.osmId === 520877990);
const hyattFootprint = osmBuildingSupplement.buildings.find(building => building.osmId === 538492475);

// Fresh OSM road candidates, shared-node traffic segments, connectors, and landmark footprints are validated before scene integration; refresh the generated network artifact.

const errors = [];
if (!nationalMuseumFootprint || nationalMuseumFootprint.p.length < 4) errors.push('National Museum OSM footprint is missing or incomplete');
if (!amphitheaterFootprint || amphitheaterFootprint.p.length < 8) errors.push('Amphitheatre OSM footprint is missing or incomplete');
if (!hyattFootprint || hyattFootprint.p.length < 4) errors.push('Hyatt Regency OSM footprint is missing or incomplete');
let roadSegments = 0;
let roadLength = 0;
let zeroLengthSegments = 0;
let buildingArea = 0;
let minHeight = Infinity;
let maxHeight = 0;
let landmarkNodes = 0;

if (!Array.isArray(completeRoads) || completeRoads.length === 0) errors.push('Road dataset is empty or invalid');
if (!Array.isArray(completeBuildings) || completeBuildings.length === 0) errors.push('Building dataset is empty or invalid');

for (const [index, road] of completeRoads.entries()) {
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

for (const [name, landmark] of Object.entries(OSM_LANDMARKS)) {
  const ring = landmark.geometry;
  if (!Array.isArray(ring) || ring.length < 4) {
    errors.push(`Landmark ${name}: expected a closed footprint with at least four nodes`);
    continue;
  }
  for (const [index, coordinate] of ring.entries()) {
    if (!Array.isArray(coordinate) || coordinate.length !== 2 ||
        !coordinate.every(Number.isFinite) ||
        coordinate[0] < 38 || coordinate[0] > 39 ||
        coordinate[1] < 68 || coordinate[1] > 69.5) {
      errors.push(`Landmark ${name} node ${index}: invalid Dushanbe WGS84 coordinate`);
    }
  }
  const first = ring[0], last = ring[ring.length - 1];
  if (Math.abs(first[0] - last[0]) > 1e-5 || Math.abs(first[1] - last[1]) > 1e-5) {
    errors.push(`Landmark ${name}: footprint ring is not closed`);
  }
  landmarkNodes += ring.length;
}

for (const [index, building] of completeBuildings.entries()) {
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

// Cross-check the existing game road centerlines against building footprints.
const buildingFootprints = completeBuildings.map((building, index) => ({
  index: `building:${index}`,
  polygon: building.p
}));
const landmarkFootprints = Object.entries(OSM_LANDMARKS).map(([name, landmark]) => ({
  index: `landmark:${name}`,
  polygon: landmark.geometry.map(([lat, lon]) => {
    const point = projectWgs84(lat, lon);
    return [point.x, point.z];
  })
}));
const footprints = [...buildingFootprints, ...landmarkFootprints].map(footprint => {
  const xs = footprint.polygon.map(point => point[0]);
  const zs = footprint.polygon.map(point => point[1]);
  return {
    ...footprint,
    box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  };
});
const pointInside = (x, z, polygon) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a[1] > z) !== (b[1] > z) &&
        x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
const roadBuildingConflicts = [];
for (const [roadIndex, road] of completeRoads.entries()) {
  const hits = new Set();
  for (let i = 1; i < road.p.length; i++) {
    const a = road.p[i - 1], b = road.p[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(length / 3));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      for (const footprint of footprints) {
        const [minX, maxX, minZ, maxZ] = footprint.box;
        if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
        if (pointInside(x, z, footprint.polygon)) hits.add(footprint.index);
      }
    }
  }
  if (hits.size) roadBuildingConflicts.push({
    roadIndex,
    name: road.n || '(unnamed)',
    mappedFootprintCount: hits.size
  });
}

console.log(JSON.stringify({
  completeRoads: completeRoads.length,
  roadSegments,
  roadLengthMetersApprox: Math.round(roadLength),
  nearZeroRoadSegments: zeroLengthSegments,
  completeBuildings: completeBuildings.length,
  baseRoads: roads.length,
  baseBuildings: buildings.length,
  OSMBuildingSupplement: osmBuildingSupplement.buildings.length,
  OSMBuildingFootprintAreaM2: osmBuildingSupplement.totalFootprintAreaM2,
  customNationalMuseumFootprint: Boolean(nationalMuseumFootprint),
  customAmphitheaterFootprint: Boolean(amphitheaterFootprint),
  customHyattRegencyFootprint: Boolean(hyattFootprint),
  OSMRoadSupplement: osmRoadSupplement.roads.length,
  OSMRoadSupplementLengthMeters: osmRoadSupplement.totalLengthM,
  OSMlandmarks: Object.keys(OSM_LANDMARKS).length,
  OSMlandmarkNames: Object.values(OSM_LANDMARKS).map(landmark => landmark.name),
  OSMlandmarkNodes: landmarkNodes,
  buildingFootprintArea: Math.round(buildingArea),
  buildingHeightRange: [minHeight, maxHeight],
  completeRoadsIntersectingMappedFootprints: roadBuildingConflicts.length,
  roadMappedFootprintConflictDetails: roadBuildingConflicts.slice(0, 20)
}, null, 2));

if (errors.length) {
  console.error('CITY DATA AUDIT FAILED');
  for (const error of errors.slice(0, 100)) console.error(` - ${error}`);
  if (errors.length > 100) console.error(`... and ${errors.length - 100} more errors`);
  process.exitCode = 1;
} else {
  console.log('CITY DATA AUDIT PASSED: road centerlines and building footprints are finite and usable.');
}
