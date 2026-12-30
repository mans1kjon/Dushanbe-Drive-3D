import { readFileSync, writeFileSync } from 'node:fs';

const sourcePath = new URL('../src/roads/osm-playable-road-candidates.json', import.meta.url);
const outputPath = new URL('../src/roads/osm-road-supplement.json', import.meta.url);
const source = JSON.parse(readFileSync(sourcePath, 'utf8'));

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

const roads = [];
for (const candidate of safeWays) {
  const width = Number(candidate.widthM) || defaultWidths[candidate.highway] || 7;
  for (let pathIndex = 0; pathIndex < candidate.paths.length; pathIndex++) {
    const path = candidate.paths[pathIndex];
    if (!Array.isArray(path) || path.length < 2) continue;
    const points = path.map(([x, z]) => [
      Math.round(x * 10) / 10,
      Math.round(z * 10) / 10
    ]);
    roads.push({
      n: candidate.name || '',
      w: Math.max(4.5, Math.min(20, width)),
      p: points,
      oneway: candidate.oneway || null,
      highway: candidate.highway,
      osmId: candidate.osmId,
      bridge: candidate.bridge || null,
      layer: candidate.layer || null
    });
  }
}
const output = {
  source: 'OpenStreetMap contributors · ODbL 1.0',
  generatedAt: new Date().toISOString(),
  sourceTimestamp: source.sourceTimestamp || null,
  sourceWayCount: source.candidateCount,
  acceptedWayCount: safeWays.length,
  roadPathCount: roads.length,
  totalLengthM: Math.round(roads.reduce((sum, road) => {
    for (let i = 1; i < road.p.length; i++) {
      sum += Math.hypot(
        road.p[i][0] - road.p[i - 1][0],
        road.p[i][1] - road.p[i - 1][1]
      );
    }
    return sum;
  }, 0)),
  roads
};
writeFileSync(outputPath, JSON.stringify(output));
console.log(JSON.stringify({
  sourceWays: output.sourceWayCount,
  acceptedWays: output.acceptedWayCount,
  roadPaths: output.roadPathCount,
  totalLengthM: output.totalLengthM
}, null, 2));
