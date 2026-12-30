import { readFileSync, writeFileSync } from 'node:fs';
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';

// Build separate render and junction-split traffic graphs from the same OSM ways.

const candidatePath = new URL('../src/roads/osm-playable-road-candidates.json', import.meta.url);
const rawPath = new URL('../src/roads/osm-playable-city.json', import.meta.url);
const outputPath = new URL('../src/roads/osm-road-supplement.json', import.meta.url);
const source = JSON.parse(readFileSync(candidatePath, 'utf8'));
const raw = JSON.parse(readFileSync(rawPath, 'utf8'));

const defaultWidths = {
  trunk: 16, trunk_link: 10, primary: 15, primary_link: 10,
  secondary: 13, secondary_link: 9, tertiary: 10, tertiary_link: 8,
  unclassified: 7, residential: 7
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
const rawById = new Map(raw.ways.map(way => [way.osm_id, way]));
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

const roads = [];
const trafficRoads = [];
const junctionNodeIds = new Set();
for (const candidate of safeWays) {
  const width = Math.max(4.5, Math.min(20,
    Number(candidate.widthM) || defaultWidths[candidate.highway] || 7
  ));
  const rawWay = rawById.get(candidate.osmId);
  for (let pathIndex = 0; pathIndex < candidate.paths.length; pathIndex++) {
    const path = candidate.paths[pathIndex];
    if (!Array.isArray(path) || path.length < 2) continue;
    const points = path.map(([x, z]) => [
      Math.round(x * 10) / 10,
      Math.round(z * 10) / 10
    ]);
    const metadata = {
      n: candidate.name || '',
      w: width,
      oneway: candidate.oneway || null,
      highway: candidate.highway,
      osmId: candidate.osmId,
      bridge: candidate.bridge || null,
      layer: candidate.layer || null
    };
    roads.push({ ...metadata, p: points });

    // Split the traffic graph at every shared OSM node. Rendering retains the
    // unsplit path above, so this adds junction connectivity without extra meshes.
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
  }
}

const lengthOf = road => road.p.slice(1).reduce((sum, point, index) =>
  sum + Math.hypot(point[0] - road.p[index][0], point[1] - road.p[index][1]), 0);
const totalLengthM = Math.round(roads.reduce((sum, road) => sum + lengthOf(road), 0));
const output = {
  source: 'OpenStreetMap contributors · ODbL 1.0',
  generatedAt: new Date().toISOString(),
  sourceTimestamp: raw.overpass_timestamp || null,
  sourceWayCount: source.candidateCount,
  acceptedWayCount: safeWays.length,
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
  renderedRoadPaths: output.roadPathCount,
  trafficRoadSegments: output.trafficRoadPathCount,
  sharedJunctionNodes: output.junctionNodeCount,
  totalLengthM: output.totalLengthM
}, null, 2));
