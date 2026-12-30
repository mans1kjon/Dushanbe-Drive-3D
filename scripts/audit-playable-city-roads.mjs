#!/usr/bin/env node
/**
 * Compare fresh playable-area OSM road geometry with the current game road graph.
 * This is diagnostic only: it does not modify scene data.
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { roads, buildings } from '../src/city-data.js';
import { OSM_LANDMARKS } from '../src/landmarks/osm-landmark-geometry.js';
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';

const source = JSON.parse(readFileSync(new URL('../src/roads/osm-playable-city.json', import.meta.url), 'utf8'));
const bounds = { minX: -1700, maxX: 1700, minZ: -2600, maxZ: 1400 };

// Clip every OSM polyline segment to the playable rectangle. Keeping the
// exact boundary intersections prevents roads that cross the map edge between
// two outside vertices from disappearing from the review graph.
const clipSegment = (a, b) => {
  const dx = b.x - a.x, dz = b.z - a.z;
  let t0 = 0, t1 = 1;
  const tests = [
    [-dx, a.x - bounds.minX], [dx, bounds.maxX - a.x],
    [-dz, a.z - bounds.minZ], [dz, bounds.maxZ - a.z]
  ];
  for (const [p, q] of tests) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [
    { x: a.x + t0 * dx, z: a.z + t0 * dz },
    { x: a.x + t1 * dx, z: a.z + t1 * dz }
  ];
};
const clipPolyline = points => {
  const paths = [];
  let current = [];
  const push = point => {
    const rounded = [Number(point.x.toFixed(1)), Number(point.z.toFixed(1))];
    const last = current.at(-1);
    if (!last || Math.hypot(last[0] - rounded[0], last[1] - rounded[1]) > .05) current.push(rounded);
  };
  const flush = () => { if (current.length >= 2) paths.push(current); current = []; };
  for (let i = 1; i < points.length; i++) {
    const clipped = clipSegment(points[i - 1], points[i]);
    if (!clipped) { flush(); continue; }
    const [a, b] = clipped;
    if (current.length && Math.hypot(current.at(-1)[0] - a.x, current.at(-1)[1] - a.z) > .15) flush();
    push(a); push(b);
    const endpointInside = points[i].x >= bounds.minX && points[i].x <= bounds.maxX &&
      points[i].z >= bounds.minZ && points[i].z <= bounds.maxZ;
    if (!endpointInside) flush();
  }
  flush();
  return paths;
};
const segments = roads.flatMap(road => road.p.slice(1).map((point, index) => ({
  a: road.p[index], b: point, name: road.n || '(unnamed)'
})));
const nearestRoadDistance = point => {
  let best=Infinity, name=null, nearestPoint=null, segmentA=null, segmentB=null;
  for(const segment of segments){
    const [ax,az]=segment.a, [bx,bz]=segment.b;
    const dx=bx-ax, dz=bz-az;
    const t=Math.max(0,Math.min(1,((point.x-ax)*dx+(point.z-az)*dz)/(dx*dx+dz*dz||1)));
    const projected={x:ax+dx*t,z:az+dz*t};
    const distance=Math.hypot(point.x-projected.x,point.z-projected.z);
    if(distance<best){best=distance;name=segment.name;nearestPoint=projected;segmentA=segment.a;segmentB=segment.b;}
  }
  return {distance:best,name,nearestPoint,segmentA,segmentB};
};
const allPoints = source.ways.flatMap(way => way.geometry.map(point => ({
  ...projectWgs84(point.lat,point.lon), wayId:way.osm_id, name:way.name, highway:way.highway
})));
const playablePoints = allPoints.filter(point =>
  point.x>=bounds.minX&&point.x<=bounds.maxX&&point.z>=bounds.minZ&&point.z<=bounds.maxZ
);
const distances = playablePoints.map(point => { const nearest=nearestRoadDistance(point); return {distance:nearest.distance,nearestGameRoad:nearest.name,wayId:point.wayId,osmName:point.name}; });
const sorted = distances.map(item=>item.distance).sort((a,b)=>a-b);
const percentile = p => sorted.length ? Number(sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*p))].toFixed(1)) : null;
const namedSomoni = source.ways.filter(way => /Исмоили Сомонӣ|Ismoil.*Somoni/i.test(way.name??''));
const somoniPoints = namedSomoni.flatMap(way=>way.geometry.map(point=>projectWgs84(point.lat,point.lon)));
const countWithin = limit => distances.filter(item=>item.distance<=limit).length;
const nearestExamples = [...distances].sort((a,b)=>a.distance-b.distance).slice(0,12).map(item=>({
  osmWayId:item.wayId,osmName:item.osmName,nearestGameRoad:item.nearestGameRoad,
  distanceM:Number(item.distance.toFixed(1))
}));

const includedClasses = new Set(['trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','unclassified','residential','living_street','road']);
const widthByClass = { motorway:20, trunk:18, primary:16, secondary:13, tertiary:10, unclassified:8, residential:7, living_street:6, road:7 };
const topologyClasses = new Set(['trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','unclassified','residential','living_street','road','busway']);
const topologyPaths = [];
for (const way of source.ways) {
  if (!topologyClasses.has(way.highway)) continue;
  const projected = way.geometry.map(point => projectWgs84(point.lat, point.lon));
  for (const path of clipPolyline(projected)) {
    topologyPaths.push({ wayId: way.osm_id, highway: way.highway, path });
  }
}
const topologySourceWays = source.ways.filter(way => topologyClasses.has(way.highway)).map(way => {
  const hasAlignedNodeIds = Array.isArray(way.node_ids) && way.node_ids.length === way.geometry.length && way.node_ids.length > 0;
  const playableNodeIds = hasAlignedNodeIds
    ? way.geometry.flatMap((point, index) => {
        const projected = projectWgs84(point.lat, point.lon);
        return projected.x >= bounds.minX && projected.x <= bounds.maxX && projected.z >= bounds.minZ && projected.z <= bounds.maxZ
          ? [way.node_ids[index]] : [];
      })
    : [];
  return { wayId: way.osm_id, hasAlignedNodeIds, nodeIds: playableNodeIds };
});
const topologyWays = topologySourceWays.filter(entry => entry.nodeIds.length > 0);
const parent = topologyWays.map((_, index) => index);
const findRoot = index => { while (parent[index] !== index) { parent[index] = parent[parent[index]]; index = parent[index]; } return index; };
const nodeOwners = new Map();
const nodeWayCounts = new Map();
let sharedNodeReferences = 0;
topologyWays.forEach((entry, index) => {
  // Count each OSM node once per way so closed/repeated-node ways cannot inflate shared references.
  for (const nodeId of new Set(entry.nodeIds)) {
    nodeWayCounts.set(nodeId, (nodeWayCounts.get(nodeId) ?? 0) + 1);
    if (nodeOwners.has(nodeId)) {
      sharedNodeReferences++;
      const a = findRoot(index), b = findRoot(nodeOwners.get(nodeId));
      if (a !== b) parent[a] = b;
    } else nodeOwners.set(nodeId, index);
  }
});
const componentSizes = new Map();
topologyWays.forEach((_, index) => { const root = findRoot(index); componentSizes.set(root, (componentSizes.get(root) ?? 0) + 1); });
const componentDistribution = [...componentSizes.values()].sort((a, b) => b - a);
const waysWithoutSourceNodeIds = topologySourceWays.filter(entry => !entry.hasAlignedNodeIds).length;
const waysWithoutPlayableNodeIds = topologySourceWays.filter(entry => entry.hasAlignedNodeIds && entry.nodeIds.length === 0).length;
const sharedPlayableNodeIds = [...nodeWayCounts.values()].filter(count => count > 1).length;
const sourceWayById = new Map(source.ways.map(way => [way.osm_id, way]));
const candidateWays = [];
for (const way of source.ways) {
  if (!includedClasses.has(way.highway)) continue;
  const projected = way.geometry.map(point => projectWgs84(point.lat,point.lon));
  const paths = clipPolyline(projected);
  const samples = paths.flatMap(path => path.map(([x,z]) => nearestRoadDistance({x,z}).distance));
  if (samples.length < 2) continue;
  const average = samples.reduce((sum,value)=>sum+value,0)/samples.length;
  const farCount = samples.filter(value=>value>35).length;
  if (average < 45 || farCount/samples.length < .5) continue;
  if(!paths.length) continue;
  const averageDistanceToCurrentRoadsM = Number(average.toFixed(1));
  const reviewTier = samples.length >= 5 && (way.length_m ?? 0) >= 100 && averageDistanceToCurrentRoadsM <= 100
    ? 'A: inspect first'
    : samples.length >= 4 && (way.length_m ?? 0) >= 80 && averageDistanceToCurrentRoadsM <= 200
      ? 'B: inspect next'
      : 'C: low confidence / distant';
  candidateWays.push({
    osmId:way.osm_id,name:way.name,highway:way.highway,
    widthM:widthByClass[way.highway]??7,oneway:way.oneway??null,
    lanes:way.lanes??null,maxspeed:way.maxspeed??null,surface:way.surface??null,
    bridge:way.bridge??null,tunnel:way.tunnel??null,layer:way.layer??null,
    access:way.access??null,vehicle:way.vehicle??null,motorVehicle:way.motor_vehicle??null,
    service:way.service??null,junction:way.junction??null,area:way.area??null,
    construction:way.construction??null,lengthM:way.length_m??null,
    averageDistanceToCurrentRoadsM,
    verticesBeyond35M:samples.filter(value=>value>35).length,
    sampledVertices:samples.length,reviewTier,paths
  });
}
// Enrich each review candidate with shared OSM-node connectivity and endpoint
// proximity. These remain diagnostics; shared nodes do not prove an at-grade junction.
const osmNodeWayIds = new Map();
for (const entry of topologySourceWays) {
  for (const nodeId of new Set(entry.nodeIds)) {
    if (!osmNodeWayIds.has(nodeId)) osmNodeWayIds.set(nodeId, new Set());
    osmNodeWayIds.get(nodeId).add(entry.wayId);
  }
}
for (const candidate of candidateWays) {
  const sourceWay = source.ways.find(way => way.osm_id === candidate.osmId);
  const candidateNodeIds = sourceWay && Array.isArray(sourceWay.node_ids) && sourceWay.node_ids.length === sourceWay.geometry.length
    ? sourceWay.geometry.flatMap((point, index) => {
        const projected = projectWgs84(point.lat, point.lon);
        return projected.x >= bounds.minX && projected.x <= bounds.maxX && projected.z >= bounds.minZ && projected.z <= bounds.maxZ
          ? [sourceWay.node_ids[index]] : [];
      })
    : [];
  const connectedWayIds = new Set();
  for (const nodeId of new Set(candidateNodeIds)) {
    for (const wayId of osmNodeWayIds.get(nodeId) ?? []) {
      if (wayId !== candidate.osmId) connectedWayIds.add(wayId);
    }
  }
  const endpoints = candidate.paths.flatMap(path => [path[0], path.at(-1)]);
  const endpointChecks = endpoints.map(([x,z]) => nearestRoadDistance({x,z}));
  candidate.sharedOsmNodeCount = candidateNodeIds.filter((nodeId, index, ids) =>
    ids.indexOf(nodeId) === index && (osmNodeWayIds.get(nodeId)?.size ?? 0) > 1
  ).length;
  candidate.connectedOsmWayIds = [...connectedWayIds].sort((a,b)=>a-b);
  // Keep exact shared-node coordinates and neighbouring way tags in the review artifact.
  // Include service ways here even though they are excluded from the drivable topology graph.
  const sharedNodeDetails = [];
  const allConnectedWayDetails = new Map();
  for (const nodeId of new Set(candidateNodeIds)) {
    const owners = source.ways.filter(way =>
      Array.isArray(way.node_ids) && way.node_ids.includes(nodeId) &&
      way.node_ids.length === way.geometry.length
    );
    if (owners.length < 2) continue;
    const nodeIndex = sourceWay.node_ids.indexOf(nodeId);
    const projectedNode = projectWgs84(
      sourceWay.geometry[nodeIndex].lat,
      sourceWay.geometry[nodeIndex].lon
    );
    const connectedWays = owners
      .filter(way => way.osm_id !== candidate.osmId)
      .map(way => ({
        osmId:way.osm_id,name:way.name??null,highway:way.highway??null,
        oneway:way.oneway??null,access:way.access??null,
        vehicle:way.vehicle??null,motorVehicle:way.motor_vehicle??null,
        service:way.service??null,bridge:way.bridge??null,
        tunnel:way.tunnel??null,layer:way.layer??null,
        junction:way.junction??null,area:way.area??null,
        construction:way.construction??null
      }));
    for (const connectedWay of connectedWays) allConnectedWayDetails.set(connectedWay.osmId, connectedWay);
    sharedNodeDetails.push({
      nodeId,
      pointM:[Number(projectedNode.x.toFixed(1)),Number(projectedNode.z.toFixed(1))],
      connectedWays
    });
  }
  candidate.sharedOsmNodeDetails = sharedNodeDetails;
  candidate.connectedOsmWayDetails = [...allConnectedWayDetails.values()]
    .sort((a,b)=>a.osmId-b.osmId);
  candidate.endpointNearestGameRoadDistanceM = endpointChecks.map(item=>Number(item.distance.toFixed(1)));
  candidate.endpointNearestGameRoadNames = endpointChecks.map(item=>item.name);
  candidate.endpointAttachmentDetails = endpoints.map(([x,z], index) => {
    const match = endpointChecks[index];
    return {
      candidateEndpointM:[x,z],
      nearestGameRoadPointM:[Number(match.nearestPoint.x.toFixed(1)),Number(match.nearestPoint.z.toFixed(1))],
      gapVectorM:[Number((match.nearestPoint.x-x).toFixed(1)),Number((match.nearestPoint.z-z).toFixed(1))],
      nearestGameRoadName:match.name,
      distanceM:Number(match.distance.toFixed(1))
    };
  });
  const nearEndpointCount = endpointChecks.filter(item => item.distance <= 25).length;
  candidate.endpointReviewClass = candidate.sharedOsmNodeCount >= 2 && nearEndpointCount === endpointChecks.length
    ? 'both endpoints near; inspect junction geometry'
    : candidate.sharedOsmNodeCount >= 2 && nearEndpointCount > 0
      ? 'one endpoint near; inspect continuity'
      : 'manual geometry review';
}
// Flag candidate alignments that pass through existing building footprints.
const buildingFootprints = [
  ...buildings.map((building, index) => ({
    index,
    name: building.n || `mapped building ${index}`,
    polygon: building.p,
    box: [
      Math.min(...building.p.map(point => point[0])),
      Math.max(...building.p.map(point => point[0])),
      Math.min(...building.p.map(point => point[1])),
      Math.max(...building.p.map(point => point[1]))
    ]
  })),
  ...Object.entries(OSM_LANDMARKS).map(([key, feature], offset) => {
    const polygon = feature.geometry.map(([lat, lon]) => {
      const point = projectWgs84(lat, lon);
      return [point.x, point.z];
    }).slice(0, -1);
    return {
      index: buildings.length + offset,
      name: feature.name || key,
      polygon,
      box: [
        Math.min(...polygon.map(point => point[0])),
        Math.max(...polygon.map(point => point[0])),
        Math.min(...polygon.map(point => point[1])),
        Math.max(...polygon.map(point => point[1]))
      ]
    };
  })
];
const insideFootprint = (x, z, polygon) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a[1] > z) !== (b[1] > z) &&
        x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
};
for (const candidate of candidateWays) {
  const conflicts = new Set();
  let testedSamples = 0;
  for (const path of candidate.paths) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(1, Math.ceil(length / 3));
      for (let step = 0; step <= steps; step++) {
        const t = step / steps;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        testedSamples++;
        for (const building of buildingFootprints) {
          const [minX, maxX, minZ, maxZ] = building.box;
          if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
          if (insideFootprint(x, z, building.polygon)) conflicts.add(building.index);
        }
      }
    }
  }
  candidate.buildingConflictIndices = [...conflicts].sort((a, b) => a - b);
  candidate.buildingConflictNames = [...conflicts].sort((a, b) => a - b)
    .map(index => buildingFootprints.find(building => building.index === index)?.name || `footprint ${index}`);
  candidate.buildingFootprintConflicts = conflicts.size;
  candidate.buildingConflictSamples = testedSamples;
  candidate.geometryReviewClass = conflicts.size
    ? 'intersects mapped building footprint; do not integrate without correction'
    : 'no sampled building-footprint overlap; still requires topology review';
  const connectorConflicts = new Set();
  for (const endpoint of candidate.endpointAttachmentDetails) {
    if (endpoint.distanceM > 25) continue;
    const [ax, az] = endpoint.candidateEndpointM;
    const [bx, bz] = endpoint.nearestGameRoadPointM;
    const length = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(length / 2));
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      for (const building of buildingFootprints) {
        const [minX, maxX, minZ, maxZ] = building.box;
        if (x < minX || x > maxX || z < minZ || z > maxZ) continue;
        if (insideFootprint(x, z, building.polygon)) connectorConflicts.add(building.index);
      }
    }
  }
  candidate.endpointConnectorBuildingConflicts = [...connectorConflicts].sort((a, b) => a - b);
  candidate.endpointConnectorConflictCount = connectorConflicts.size;
  if (connectorConflicts.size) {
    candidate.geometryReviewClass = 'endpoint connection crosses mapped building footprint; do not integrate';
  }
}

const tierRank = tier => tier.startsWith('A') ? 0 : tier.startsWith('B') ? 1 : 2;
candidateWays.sort((a,b)=>tierRank(a.reviewTier)-tierRank(b.reviewTier) || a.averageDistanceToCurrentRoadsM-b.averageDistanceToCurrentRoadsM);
const candidateOutput={
  source:'© OpenStreetMap contributors, ODbL 1.0',
  sourceTimestamp:source.overpass_timestamp,
  note:'Unmatched major and residential OSM road candidates, clipped to current player bounds. Review tiers are triage hints based on sample count, mapped length and distance; access, service, bridge, tunnel, layer and junction tags are retained for manual safety review; all candidates still require geometry and topology review before integration.',
  candidateCount:candidateWays.length,
  reviewTierCounts:Object.fromEntries(['A: inspect first','B: inspect next','C: low confidence / distant'].map(tier=>[tier,candidateWays.filter(candidate=>candidate.reviewTier===tier).length])),
  endpointReviewCounts:{
    bothEndpointsNear:candidateWays.filter(candidate=>candidate.endpointReviewClass.startsWith('both endpoints')).length,
    oneEndpointNear:candidateWays.filter(candidate=>candidate.endpointReviewClass.startsWith('one endpoint')).length,
    manualReview:candidateWays.filter(candidate=>candidate.endpointReviewClass.startsWith('manual')).length
  },
  candidates:candidateWays
};
const roadsDirectory=new URL('../src/roads/',import.meta.url);
await mkdir(roadsDirectory,{recursive:true});
await writeFile(new URL('osm-playable-road-candidates.json',roadsDirectory),JSON.stringify(candidateOutput,null,2)+'\n');

const result = {
  audit:'Fresh OSM playable-area road network vs current game graph',
  sourceTimestamp:source.overpass_timestamp,
  osmWayCount:source.summary.way_count,
  osmTotalMappedLengthM:source.summary.total_mapped_length_m,
  osmNamedWayCount:source.summary.named_way_count,
  gameRoadSegmentCount:segments.length,
  playerWorldBoundsMeters:bounds,
  osmProjectedVertexCount:allPoints.length,
  osmVerticesInsidePlayerBounds:playablePoints.length,
  nearestGameRoadDistanceMeters:{
    min:percentile(0),p25:percentile(.25),median:percentile(.5),p75:percentile(.75),p95:percentile(.95),max:sorted.length?Number(sorted.at(-1).toFixed(1)):null
  },
  playableOsmVerticesWithinGameRoadDistance:{
    within25m:countWithin(25),within50m:countWithin(50),within100m:countWithin(100),total:playablePoints.length
  },
  namedSomoni:{
    wayCount:namedSomoni.length,
    mappedLengthM:namedSomoni.reduce((sum,way)=>sum+(way.length_m??0),0),
    projectedBounds:somoniPoints.length?{
      minX:Number(Math.min(...somoniPoints.map(p=>p.x)).toFixed(1)),
      maxX:Number(Math.max(...somoniPoints.map(p=>p.x)).toFixed(1)),
      minZ:Number(Math.min(...somoniPoints.map(p=>p.z)).toFixed(1)),
      maxZ:Number(Math.max(...somoniPoints.map(p=>p.z)).toFixed(1))
    }:null
  },
  osmRoadTopology: {
    includedWayCount: topologyWays.length,
    connectedComponentCount: componentDistribution.length,
    largestComponents: componentDistribution.slice(0, 10),
    uniquePlayableNodeIds: nodeOwners.size,
    sharedPlayableNodeIds,
    sharedOsmNodeReferences: sharedNodeReferences,
    waysWithoutSourceNodeIds,
    waysWithoutPlayableNodeIds,
    connectivityMethod: 'shared OSM node IDs within playable bounds; ways without in-bounds nodes excluded'
  },
  unmatchedMajorRoadCandidates:candidateWays.length,
  buildingFootprintConflictCandidates:candidateWays.filter(candidate=>candidate.buildingFootprintConflicts > 0).length,
  buildingFootprintConflictCount:candidateWays.reduce((sum,candidate)=>sum+candidate.buildingFootprintConflicts,0),
  nearestExamples:nearestExamples.map(item=>({
    osmWayId:item.osmWayId,osmName:item.osmName,
    nearestGameRoad:item.nearestGameRoad,distanceM:item.distanceM
  })),
  interpretation:'Compare only OSM vertices inside the current player movement bounds. Distances are diagnostic; do not warp OSM data or replace game roads until topology and alignment are reviewed.'
};
await writeFile(new URL('osm-playable-road-audit.json',roadsDirectory),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
