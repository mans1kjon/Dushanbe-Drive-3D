import { readFileSync, writeFileSync } from 'node:fs';
import { roads as mappedRoads, buildings } from '../src/city-data.js';
import { OSM_LANDMARKS } from '../src/landmarks/osm-landmark-geometry.js';
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';

const candidatePath = new URL('../src/roads/osm-playable-road-candidates.json', import.meta.url);
const rawPath = new URL('../src/roads/osm-playable-city.json', import.meta.url);
const outputPath = new URL('../src/roads/osm-road-supplement.json', import.meta.url);
const source = JSON.parse(readFileSync(candidatePath, 'utf8'));
const raw = JSON.parse(readFileSync(rawPath, 'utf8'));

const defaultWidths = {
  trunk: 16, trunk_link: 10, primary: 15, primary_link: 10,
  secondary: 13, secondary_link: 9, tertiary: 10, tertiary_link: 8,
  unclassified: 7, residential: 7, service: 6
};
const blockedAccess = new Set(['no', 'private']);
const safeWays = source.candidates.filter(candidate =>
  candidate.buildingFootprintConflicts === 0 &&
  candidate.endpointConnectorConflictCount === 0 &&
  !blockedAccess.has(candidate.access) &&
  !blockedAccess.has(candidate.vehicle) &&
  !blockedAccess.has(candidate.motorVehicle) &&
  candidate.area !== 'yes' &&
  !candidate.construction
);
const extraWayIds = [
  415303468, 744822803, 709534958, 1595889007, 1426411862,
  1426471760, 1426471759, 1426378552, 204199881, 538492581,
  1426471748, 871041443, 1425514346
];
const rawById = new Map(raw.ways.map(way => [way.osm_id, way]));
const acceptedIds = new Set(safeWays.map(way => way.osmId));
const nodeUseCount = new Map();
const nodeIdsByPoint = new Map();
const pointKey = (x, z) => `${Math.round(x * 10) / 10}:${Math.round(z * 10) / 10}`;

for (const way of raw.ways) {
  const uniqueNodes = new Set(way.node_ids || []);
  for (const nodeId of uniqueNodes) nodeUseCount.set(nodeId, (nodeUseCount.get(nodeId) || 0) + 1);
  for (let i = 0; i < Math.min(way.node_ids?.length || 0, way.geometry?.length || 0); i++) {
    const projected = projectWgs84(way.geometry[i].lat, way.geometry[i].lon);
    const key = pointKey(projected.x, projected.z);
    if (!nodeIdsByPoint.has(key)) nodeIdsByPoint.set(key, []);
    nodeIdsByPoint.get(key).push(way.node_ids[i]);
  }
}

const buildingFootprints = [
  ...buildings.map(building => building.p),
  ...Object.values(OSM_LANDMARKS).map(feature =>
    feature.geometry.map(([lat, lon]) => {
      const point = projectWgs84(lat, lon);
      return [point.x, point.z];
    }).slice(0, -1)
  )
];
const pointInside = (x, z, polygon) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a[1] > z) !== (b[1] > z) &&
        x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
const pathConflicts = points => {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      if (buildingFootprints.some(polygon => pointInside(x, z, polygon))) return true;
    }
  }
  return false;
};
const roads = [];
const trafficRoads = [];
const junctionNodeIds = new Set();
const addPath = (metadata, points, pathIndex = 0) => {
  roads.push({ ...metadata, p: points });
  const splitIndices = [0];
  for (let i = 1; i < points.length - 1; i++) {
    const ids = nodeIdsByPoint.get(pointKey(points[i][0], points[i][1])) || [];
    const sharedId = ids.find(id => (nodeUseCount.get(id) || 0) > 1);
    if (sharedId !== undefined) {
      splitIndices.push(i);
      junctionNodeIds.add(sharedId);
    }
  }
  splitIndices.push(points.length - 1);
  let start = 0;
  for (let i = 1; i < splitIndices.length; i++) {
    const end = splitIndices[i];
    const segment = points.slice(start, end + 1);
    if (segment.length >= 2) trafficRoads.push({
      ...metadata,
      p: segment,
      sourcePathIndex: pathIndex
    });
    start = end;
  }
};

for (const candidate of safeWays) {
  const width = Math.max(4.5, Math.min(20,
    Number(candidate.widthM) || defaultWidths[candidate.highway] || 7
  ));
  const metadata = {
    n: candidate.name || '',
    w: width,
    oneway: candidate.oneway || null,
    highway: candidate.highway,
    osmId: candidate.osmId,
    bridge: candidate.bridge || null,
    layer: candidate.layer || null
  };
  for (let pathIndex = 0; pathIndex < candidate.paths.length; pathIndex++) {
    const path = candidate.paths[pathIndex];
    if (!Array.isArray(path) || path.length < 2) continue;
    const points = path.map(([x, z]) => [
      Math.round(x * 10) / 10,
      Math.round(z * 10) / 10
    ]);
    addPath(metadata, points, pathIndex);
  }
}

const extraAcceptedWayIds = [];
const extraRejectedWays = [];
for (const id of extraWayIds) {
  if (acceptedIds.has(id)) continue;
  const way = rawById.get(id);
  if (!way || !Array.isArray(way.geometry) || way.geometry.length < 2) {
    extraRejectedWays.push({ osmId: id, reason: 'not present in current OSM extract' });
    continue;
  }
  const points = way.geometry.map(({ lat, lon }) => {
    const point = projectWgs84(lat, lon);
    return [Math.round(point.x * 10) / 10, Math.round(point.z * 10) / 10];
  });
  if (pathConflicts(points)) {
    extraRejectedWays.push({ osmId: id, reason: 'intersects mapped building or landmark footprint' });
    continue;
  }
  if (blockedAccess.has(way.access) || blockedAccess.has(way.vehicle) || blockedAccess.has(way.motor_vehicle)) {
    extraRejectedWays.push({ osmId: id, reason: 'restricted access' });
    continue;
  }
  const width = Math.max(4.5, Math.min(20,
    Number(way.width_m) || defaultWidths[way.highway] || 6
  ));
  const metadata = {
    n: way.name || '',
    w: width,
    oneway: way.oneway || null,
    highway: way.highway,
    osmId: way.osm_id,
    bridge: way.bridge || null,
    layer: way.layer || null,
    supplementalConnector: true
  };
  addPath(metadata, points);
  extraAcceptedWayIds.push(id);
  acceptedIds.add(id);
}

const lengthOf = road => road.p.slice(1).reduce((sum, point, index) =>
  sum + Math.hypot(point[0] - road.p[index][0], point[1] - road.p[index][1]), 0);
const totalLengthM = Math.round(roads.reduce((sum, road) => sum + lengthOf(road), 0));
const output = {
  source: 'OpenStreetMap contributors · ODbL 1.0',
  generatedAt: new Date().toISOString(),
  sourceTimestamp: raw.overpass_timestamp || null,
  sourceWayCount: source.candidateCount,
  acceptedWayCount: acceptedIds.size,
  extraAcceptedWayIds,
  extraRejectedWays,
  roadPathCount: roads.length,
  trafficRoadPathCount: trafficRoads.length,
  junctionNodeCount: junctionNodeIds.size,
  totalLengthM,
  roads,
  trafficRoads
};
writeFileSync(outputPath, JSON.stringify(output));
console.log(JSON.stringify({
  sourceWays: output.sourceWayCount,
  acceptedWays: output.acceptedWayCount,
  extraAcceptedWayIds,
  extraRejectedWays,
  renderedRoadPaths: output.roadPathCount,
  trafficRoadSegments: output.trafficRoadPathCount,
  sharedJunctionNodes: output.junctionNodeCount,
  totalLengthM: output.totalLengthM
}, null, 2));
