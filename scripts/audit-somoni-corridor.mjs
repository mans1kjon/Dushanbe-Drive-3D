#!/usr/bin/env node
/**
 * Geospatial coverage audit for the ADB Ismoili Somoni Avenue pilot corridor.
 *
 * ADB Figure 8 is schematic and not to scale. Its endpoint coordinates are
 * approximate QA anchors only; they must not be used to invent road geometry.
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { readFileSync } from 'node:fs';
import { roads } from '../src/city-data.js';
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';
const osmCorridor = JSON.parse(readFileSync(new URL('../src/roads/osm-somoni-avenue.json', import.meta.url), 'utf8'));
const corridor = {
  west: { lat: 38.5829, lon: 68.7060 },
  east: { lat: 38.5829, lon: 68.7865 }
};
const project = ({ lat, lon }) => projectWgs84(lat, lon);
const distanceToSegment = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const denom = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / denom));
  return Math.hypot(p.x - (a[0] + t * dx), p.z - (a[1] + t * dz));
};
const allPoints = roads.flatMap(road => road.p);
const bounds = {
  minX: Math.min(...allPoints.map(p => p[0])),
  maxX: Math.max(...allPoints.map(p => p[0])),
  minZ: Math.min(...allPoints.map(p => p[1])),
  maxZ: Math.max(...allPoints.map(p => p[1]))
};
const nearest = target => {
  let best = { distance: Infinity, road: null };
  for (const road of roads) {
    for (let i = 1; i < road.p.length; i++) {
      const distance = distanceToSegment(target, road.p[i - 1], road.p[i]);
      if (distance < best.distance) best = { distance, road: road.n || '(unnamed)' };
    }
  }
  return { x: Number(target.x.toFixed(1)), z: Number(target.z.toFixed(1)),
    nearestRoadDistanceM: Number(best.distance.toFixed(1)), nearestRoad: best.road };
};
const namedSomoni = roads.filter(road => /Исмоили Сомонӣ|Ismoil.*Somoni/i.test(road.n));

const osmPoints = (osmCorridor.ways ?? []).flatMap(way =>
  (way.geometry ?? []).map(point => projectWgs84(point.lat, point.lon))
);
const osmBounds = osmPoints.length ? {
  minX: Math.min(...osmPoints.map(point => point.x)),
  maxX: Math.max(...osmPoints.map(point => point.x)),
  minZ: Math.min(...osmPoints.map(point => point.z)),
  maxZ: Math.max(...osmPoints.map(point => point.z))
} : null;
const osmVertexDistances = osmPoints.map(point => nearest(point).nearestRoadDistanceM);
const playableBounds = { minX: -1100, maxX: 1100, minZ: -2550, maxZ: 1150 };
const osmPlayablePoints = osmPoints.filter(point =>
  point.x >= playableBounds.minX && point.x <= playableBounds.maxX &&
  point.z >= playableBounds.minZ && point.z <= playableBounds.maxZ
);
const playableDistances = osmPlayablePoints.map(point => nearest(point).nearestRoadDistanceM);
const osmNearest = osmPoints.length ? Math.min(...osmVertexDistances) : null;
const playableNearest = playableDistances.length ? Math.min(...playableDistances) : null;
const osmCoverage = {
  sourceWayCount: osmCorridor.ways?.length ?? 0,
  sourceMappedLengthM: osmCorridor.summary?.total_mapped_length_m ?? null,
  projectedVertexCount: osmPoints.length,
  projectedBoundsMeters: osmBounds && Object.fromEntries(
    Object.entries(osmBounds).map(([key, value]) => [key, Number(value.toFixed(1))])
  ),
  playerWorldBoundsMeters: playableBounds,
  verticesInsidePlayerWorldBounds: osmPlayablePoints.length,
  verticesOutsidePlayerWorldBounds: osmPoints.length - osmPlayablePoints.length,
  nearestExistingCityRoadDistanceM: osmNearest == null ? null : Number(osmNearest.toFixed(1)),
  verticesWithin100MOfCityRoadNetwork: osmVertexDistances.filter(distance => distance <= 100).length,
  verticesOutside100MOfCityRoadNetwork: osmVertexDistances.filter(distance => distance > 100).length,
  nearestRoadDistanceForPlayableVerticesM: playableNearest == null ? null : Number(playableNearest.toFixed(1)),
  playableVerticesWithin100MOfCityRoadNetwork: playableDistances.filter(distance => distance <= 100).length,
  interpretation: 'OSM vertices are projected with the shared WGS84 transform. Coverage is reported both for all source vertices and for vertices inside the player movement bounds; diagnostic only, no geometry is relocated or integrated.'
};
// Build a topology-only graph for named Somoni road segments. Endpoints within
// 3 m are treated as connected for QA; this does not modify or invent road geometry.
const endpointToleranceM = 3;
const corridorEndpoints = namedSomoni.flatMap((road, roadIndex) => {
  const first = road.p[0], last = road.p[road.p.length - 1];
  return [
    { roadIndex, end: 'start', x: first[0], z: first[1] },
    { roadIndex, end: 'end', x: last[0], z: last[1] }
  ];
});
const endpointLinks = corridorEndpoints.map((endpoint, index) => corridorEndpoints
  .map((other, otherIndex) => ({ other, otherIndex,
    distance: Math.hypot(endpoint.x - other.x, endpoint.z - other.z) }))
  .filter(match => match.otherIndex !== index && match.other.roadIndex !== endpoint.roadIndex &&
    match.distance <= endpointToleranceM)
  .map(match => match.other.roadIndex));
const corridorAdjacency = namedSomoni.map((_, roadIndex) => new Set(
  endpointLinks.flatMap((links, endpointIndex) =>
    corridorEndpoints[endpointIndex].roadIndex === roadIndex ? links : [])
));
const visitedCorridor = new Set();
const corridorComponents = [];
for (let i = 0; i < namedSomoni.length; i++) {
  if (visitedCorridor.has(i)) continue;
  const stack = [i], component = [];
  visitedCorridor.add(i);
  while (stack.length) {
    const current = stack.pop(); component.push(current);
    for (const next of corridorAdjacency[current]) {
      if (!visitedCorridor.has(next)) { visitedCorridor.add(next); stack.push(next); }
    }
  }
  corridorComponents.push(component);
}
const corridorTopology = {
  endpointToleranceM,
  connectedComponents: corridorComponents.length,
  largestComponentSegments: Math.max(0, ...corridorComponents.map(component => component.length)),
  isolatedSegments: corridorComponents.filter(component => component.length === 1)
    .map(component => namedSomoni[component[0]].n),
  endpointDegrees: namedSomoni.map((road, roadIndex) => ({
    name: road.n,
    startConnections: endpointLinks[corridorEndpoints.findIndex(e => e.roadIndex === roadIndex && e.end === 'start')].length,
    endConnections: endpointLinks[corridorEndpoints.findIndex(e => e.roadIndex === roadIndex && e.end === 'end')].length
  }))
};
const anchorThresholdM = 100;
const anchorCoverage = Object.fromEntries(
  Object.entries({ west: nearest(project(corridor.west)), east: nearest(project(corridor.east)) })
    .map(([name, anchor]) => [name, {
      ...anchor,
      withinThreshold: anchor.nearestRoadDistanceM <= anchorThresholdM
    }])
);
const result = {
  audit: 'ADB Somoni Avenue corridor coverage',
  anchorCoverage: {
    thresholdM: anchorThresholdM,
    coveredAnchors: Object.values(anchorCoverage).filter(anchor => anchor.withinThreshold).length,
    totalAnchors: Object.keys(anchorCoverage).length,
    status: Object.values(anchorCoverage).every(anchor => anchor.withinThreshold)
      ? 'covered'
      : 'outside-local-road-network',
    anchors: anchorCoverage
  },
  osmToCityNetwork: osmCoverage,
  source: 'ADB ESMP Figure 8, schematic/not to scale; endpoint coordinates are approximate',
  roadSegments: roads.length,
  localRoadBoundsMeters: Object.fromEntries(Object.entries(bounds).map(([k,v]) => [k, Number(v.toFixed(1))])),
  corridorAnchors: {
    west: nearest(project(corridor.west)),
    east: nearest(project(corridor.east))
  },
  corridorTopology,
  namedSomoniSegments: namedSomoni.map(road => ({
    name: road.n, widthM: road.w,
    points: road.p.map(([x,z]) => [Number(x.toFixed(1)), Number(z.toFixed(1))])
  })),
  interpretation: 'Coverage distances are diagnostic only. Do not relocate the terminal or synthesize a road from schematic endpoints. Acquire and verify OSM corridor ways before integration.'
};
console.log(JSON.stringify(result, null, 2));
