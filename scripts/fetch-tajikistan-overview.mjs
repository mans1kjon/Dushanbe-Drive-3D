#!/usr/bin/env node
/**
 * Fetch a lightweight, country-wide road and settlement overview for Tajikistan.
 * This is an atlas layer, not a promise of fully drivable nationwide terrain.
 * © OpenStreetMap contributors, ODbL 1.0.
 * [fetch-tajikistan] [commit-tajikistan] Refresh the full country overview and admin boundaries.
 * Retry after concurrent feature-branch updates; regenerate the atlas from current OSM.
 */
import { mkdir, writeFile } from 'node:fs/promises';

// OSM administrative relation for Tajikistan; major roads only keep the atlas layer lightweight.
// Keep district and oblast relation rings in the committed atlas dataset.
const COUNTRY_RELATION_ID = 214626; // Include oblast and district outlines in the national atlas extract. // Country-wide overview: primary through tertiary roads and settlements.
const QUERY = `[out:json][timeout:240];
rel(${COUNTRY_RELATION_ID})->.country;
.country map_to_area->.countryArea;
(
  .country;
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"](area.countryArea);
  node["place"~"^(city|town|village)$"](area.countryArea);
  rel["boundary"="administrative"]["admin_level"~"^(4|6)$"](area.countryArea);
);
out geom;`;
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.nchc.org.tw/api/interpreter'
];
let payload, lastError;
for (const endpoint of ENDPOINTS) {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'user-agent': 'DushanbeDrive3D/0.1 (Tajikistan overview map)'
      },
      body: new URLSearchParams({ data: QUERY }),
      signal: AbortSignal.timeout(255000)
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    payload = await response.json();
    break;
  } catch (error) {
    lastError = error;
    console.warn(`Overpass endpoint failed: ${endpoint} — ${error.message}`);
  }
}
if (!payload) throw new Error(`Could not download Tajikistan overview data: ${lastError?.message ?? 'unknown error'}`);

const roads = [];
const places = [];
const adminRelations = [];
let boundaryRelation = null;
for (const element of payload.elements ?? []) {
  if (element.type === 'relation' && element.id === COUNTRY_RELATION_ID) {
    boundaryRelation = {
      osmId: element.id,
      members: (element.members ?? [])
        .filter(member => member.type === 'way' && member.role === 'outer' && Array.isArray(member.geometry))
        .map(member => member.geometry.map(point => [point.lat, point.lon]))
    };
  } else if (element.type === 'relation' && element.tags?.boundary === 'administrative' &&
      ['4', '6'].includes(String(element.tags.admin_level))) {
    const segments = (element.members ?? [])
      .filter(member => member.type === 'way' && member.role === 'outer' && Array.isArray(member.geometry))
      .map(member => member.geometry.map(point => [point.lat, point.lon]));
    if (segments.length) adminRelations.push({
      osmId: element.id,
      name: element.tags.name || element.tags['name:ru'] || element.tags['name:tg'] || '',
      adminLevel: String(element.tags.admin_level),
      segments
    });
  } else if (element.type === 'way' && element.tags?.highway && Array.isArray(element.geometry) && element.geometry.length >= 2) {
    roads.push({
      osmId: element.id,
      name: element.tags.name || element.tags['name:ru'] || element.tags['name:tg'] || '',
      highway: element.tags.highway,
      ref: element.tags.ref || '',
      p: element.geometry.map(point => [point.lat, point.lon])
    });
  } else if (element.type === 'node' && element.tags?.place && Number.isFinite(element.lat) && Number.isFinite(element.lon)) {
    places.push({
      osmId: element.id,
      name: element.tags.name || element.tags['name:ru'] || element.tags['name:tg'] || '',
      place: element.tags.place,
      lat: element.lat,
      lon: element.lon,
      population: Number.parseInt(String(element.tags.population || '').replace(/[^0-9]/g, ''), 10) || null
    });
  }
}
const joinOuterRings = segments => {
  const remaining = new Set(segments.map((_, index) => index));
  const rings = [];
  while (remaining.size) {
    const firstIndex = remaining.values().next().value;
    remaining.delete(firstIndex);
    const ring = segments[firstIndex].map(point => [...point]);
    const start = ring[0];
    let end = ring[ring.length - 1];
    let guard = 0;
    while (!sameCoordinate(end, start) && guard++ < segments.length + 2) {
      let match = -1, reverse = false;
      for (const index of remaining) {
        const segment = segments[index];
        if (sameCoordinate(segment[0], end)) { match = index; break; }
        if (sameCoordinate(segment[segment.length - 1], end)) { match = index; reverse = true; break; }
      }
      if (match < 0) break;
      remaining.delete(match);
      const segment = segments[match];
      const points = reverse ? [...segment].reverse() : segment;
      ring.push(...points.slice(1).map(point => [...point]));
      end = ring[ring.length - 1];
    }
    if (sameCoordinate(ring[ring.length - 1], start)) rings.push(ring);
  }
  return rings;
};
const boundarySegments = boundaryRelation?.members ?? [];
const sameCoordinate = (a, b) => Math.abs(a[0] - b[0]) < 0.00002 && Math.abs(a[1] - b[1]) < 0.00002;
const boundaryRings = joinOuterRings(boundarySegments);
if (!boundaryRings.length) throw new Error('Tajikistan country boundary could not be closed.');
boundaryRelation.members = boundaryRings;
const adminAreas = adminRelations.flatMap(relation => {
  const rings = joinOuterRings(relation.segments);
  return rings.map(ring => ({
    osmId: relation.osmId,
    name: relation.name,
    adminLevel: relation.adminLevel,
    boundary: ring
  }));
});
const allPoints = [
  ...roads.flatMap(road => road.p),
  ...places.map(place => [place.lat, place.lon]),
  ...(boundaryRelation?.members.flat() ?? []),
  ...adminAreas.flatMap(area => area.boundary)
];
if (!roads.length || !places.length || !boundaryRelation?.members.length) {
  throw new Error(`Incomplete Tajikistan extract: roads=${roads.length}, places=${places.length}, boundaryRings=${boundaryRelation?.members.length ?? 0}`);
}
const bounds = allPoints.reduce((box, point) => ({
  south: Math.min(box.south, point[0]),
  west: Math.min(box.west, point[1]),
  north: Math.max(box.north, point[0]),
  east: Math.max(box.east, point[1])
}), { south: Infinity, west: Infinity, north: -Infinity, east: -Infinity });
const output = {
  source: '© OpenStreetMap contributors, ODbL 1.0',
  sourceUrl: 'https://www.openstreetmap.org/copyright',
  overpassTimestamp: payload.osm3s?.timestamp_osm_base ?? null,
  generatedAt: new Date().toISOString(),
  country: 'Tajikistan',
  countryRelationId: COUNTRY_RELATION_ID,
  coordinateReferenceSystem: 'WGS84 (EPSG:4326)',
  bounds,
  boundary: boundaryRelation.members,
  adminAreaCount: adminAreas.length,
  adminAreas,
  roadCount: roads.length,
  placeCount: places.length,
  roads,
  places
};
const directory = new URL('../src/region/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('tajikistan-overview.json', directory), JSON.stringify(output));
console.log(JSON.stringify({
  country: output.country,
  roads: output.roadCount,
  places: output.placeCount,
  boundaryRings: output.boundary.length,
  administrativeAreas: output.adminAreaCount,
  bounds,
  timestamp: output.overpassTimestamp
}, null, 2));

// [refresh country atlas trigger]
