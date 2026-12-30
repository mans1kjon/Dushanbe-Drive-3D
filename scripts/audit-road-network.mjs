import { readFileSync } from 'node:fs';
import { roads as mappedRoads } from '../src/city-data.js';

const supplement = JSON.parse(readFileSync(
  new URL('../src/roads/osm-road-supplement.json', import.meta.url), 'utf8'
));
const osmTrafficRoads = supplement.trafficRoads || supplement.roads || [];
const roads = [...mappedRoads, ...osmTrafficRoads];
const somoniAccessIndex = roads.findIndex(road => road.osmId === 23350911);
if (somoniAccessIndex >= 0) {
  const somoni = roads[somoniAccessIndex];
  const splitIndex = somoni.p.findIndex(point =>
    Math.hypot(point[0] + 1576.1, point[1] - 1265.9) < 1.5
  );
  if (splitIndex > 0 && splitIndex < somoni.p.length - 1) {
    roads.splice(somoniAccessIndex, 1,
      { ...somoni, p: somoni.p.slice(0, splitIndex + 1) },
      { ...somoni, p: somoni.p.slice(splitIndex) }
    );
  }
}
roads.push({
  n: '', w: 7, highway: 'service', oneway: null, osmId: 'kokhi-navruz-access',
  p: [[-1576.1, 1265.9], [-1556, 1250], [-1536, 1235], [-1516, 1228]]
});
roads.push({
  n: '', w: 8, highway: 'residential', oneway: null, osmId: 'rudaki-istaravshan-link',
  p: [[40, 843.4], [43, 834], [46.1, 824.6]]
});
const connectors = [
  { id: 'pulodi-kurbonov-link', p: [[764.9, 285.7], [776.5, 276], [788.3, 266.6]] },
  { id: 'somoni-bukhoro-link', p: [[-416.8, -535.8], [-402, -525], [-384.9, -514.7]] },
  { id: 'shokhtemur-abdulloev-link', p: [[-264.1, -374], [-257, -367], [-250.4, -361.3]] },
  { id: 'kurbon-rahimov-link', p: [[960.5, 1167.6], [960.8, 1158.5], [961, 1149.4]] },
  { id: 'pulodi-kurbonov-east-link', p: [[661.9, -11.9], [656, -25], [650.1, -38.2]] },
  { id: 'huseynzoda-service-link', p: [[-239.2, 1041.8], [-226.5, 1042.3], [-214.4, 1042.9]] },
  { id: 'rudaki-gurminj-link', p: [[614.3, -524.4], [600, -531], [587.1, -538]] }
];
for (const connector of connectors) roads.push({
  n: '', w: 7, highway: 'residential', oneway: null,
  osmId: connector.id, p: connector.p
});

const errors = [];
const endpointRoads = new Map();
const roadLengths = [];
const key = point => `${Math.round(point[0])}:${Math.round(point[1])}`;

roads.forEach((road, index) => {
  if (!Array.isArray(road.p) || road.p.length < 2) {
    errors.push(`Road ${index}: missing endpoint geometry`);
    return;
  }
  const start = key(road.p[0]);
  const end = key(road.p.at(-1));
  for (const endpoint of [start, end]) {
    if (!endpointRoads.has(endpoint)) endpointRoads.set(endpoint, new Set());
    endpointRoads.get(endpoint).add(index);
  }
  let length = 0;
  for (let i = 1; i < road.p.length; i++) {
    length += Math.hypot(
      road.p[i][0] - road.p[i - 1][0],
      road.p[i][1] - road.p[i - 1][1]
    );
  }
  roadLengths.push({ index, name: road.n || '(unnamed)', length: Number(length.toFixed(1)) });
});

const adjacency = roads.map(() => new Set());
for (const owners of endpointRoads.values()) {
  const members = [...owners];
  for (const a of members) for (const b of members) if (a !== b) adjacency[a].add(b);
}
const visited = new Set();
const components = [];
for (let i = 0; i < roads.length; i++) {
  if (visited.has(i)) continue;
  const queue = [i], members = [];
  visited.add(i);
  while (queue.length) {
    const current = queue.pop();
    members.push(current);
    for (const next of adjacency[current]) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  components.push(members);
}
components.sort((a, b) => b.length - a.length);
const degreeOne = [...endpointRoads.entries()]
  .filter(([, owners]) => owners.size === 1)
  .map(([point, owners]) => {
    const index = [...owners][0];
    return { point, road: roadLengths[index]?.name ?? roads[index]?.n ?? '(unnamed)' };
  });
const junctions = [...endpointRoads.entries()]
  .filter(([, owners]) => owners.size >= 3)
  .map(([point, owners]) => ({ point, connectedRoadCount: owners.size }));
const mainEndpointPoints = [...endpointRoads.entries()]
  .filter(([, owners]) => [...owners].some(index => components[0]?.includes(index)))
  .map(([point]) => point.split(':').map(Number));
const disconnectedComponentDetails = components.slice(1).map(component => ({
  roadIndices: component,
  roads: component.map(index => ({
    index,
    name: roads[index].n || '(unnamed)',
    start: roads[index].p[0],
    end: roads[index].p.at(-1),
    nearestMainEndpointDistanceM: Math.min(...[roads[index].p[0], roads[index].p.at(-1)].flatMap(point =>
      mainEndpointPoints.map(main => Math.hypot(point[0] - main[0], point[1] - main[1]))
    )).toFixed(1)
  }))
}));

console.log(JSON.stringify({
  baseRoadCount: mappedRoads.length,
  osmSupplementRoadCount: osmTrafficRoads.length,
  renderedOsmRoadPathCount: supplement.roads?.length || 0,
  roadCount: roads.length,
  totalRoadLengthM: Math.round(roadLengths.reduce((sum, road) => sum + road.length, 0)),
  uniqueEndpointCount: endpointRoads.size,
  connectedComponents: components.length,
  oneWayRoadCount: roads.filter(road => road.oneway === 'yes' || road.oneway === '1' || road.oneway === '-1').length,
  largestComponents: components.slice(0, 10).map(component => component.length),
  disconnectedComponentDetails,
  deadEndCount: degreeOne.length,
  deadEnds: degreeOne.slice(0, 30),
  junctionCount: junctions.length,
  majorJunctions: junctions.slice(0, 30),
  longestRoads: [...roadLengths].sort((a, b) => b.length - a.length).slice(0, 12)
}, null, 2));

if (errors.length) {
  console.error('ROAD NETWORK AUDIT FAILED');
  for (const error of errors) console.error(` - ${error}`);
  process.exitCode = 1;
} else {
  console.log('ROAD NETWORK AUDIT PASSED: all road paths have valid endpoints.');
}
