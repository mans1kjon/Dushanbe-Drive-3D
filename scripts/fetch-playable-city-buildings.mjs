#!/usr/bin/env node
/**
 * Fetch OSM building outlines across the playable Dushanbe map.
 * Output is raw WGS84 audit data; geometry is projected and filtered separately.
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { mkdir, writeFile } from 'node:fs/promises';

const BBOX = { south: 38.5507, west: 68.7655, north: 38.5858, east: 68.7980 };
const QUERY = `[out:json][timeout:180];
way["building"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
out body geom;`;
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
        'user-agent': 'DushanbeDrive3D/0.1 (playable city building audit)'
      },
      body: new URLSearchParams({ data: QUERY }),
      signal: AbortSignal.timeout(195000)
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    payload = await response.json();
    break;
  } catch (error) {
    lastError = error;
    console.warn(`Overpass endpoint failed: ${endpoint} — ${error.message}`);
  }
}
if (!payload) throw new Error(`Could not download playable-area OSM buildings: ${lastError?.message ?? 'unknown error'}`);
const buildings = (payload.elements ?? [])
  .filter(element => element.type === 'way' && Array.isArray(element.geometry) && element.geometry.length >= 4)
  .map(way => ({
    osm_id: way.id,
    version: way.version,
    node_ids: Array.isArray(way.nodes) ? way.nodes : [],
    tags: way.tags ?? {},
    geometry: way.geometry.map(({lat,lon}) => ({lat,lon}))
  }))
  .filter(way => way.geometry.every(point => Number.isFinite(point.lat) && Number.isFinite(point.lon)));
const output = {
  source: '© OpenStreetMap contributors, ODbL 1.0',
  source_url: 'https://www.openstreetmap.org/copyright',
  overpass_timestamp: payload.osm3s?.timestamp_osm_base ?? null,
  generated_at: new Date().toISOString(),
  coordinate_reference_system: 'WGS84 (EPSG:4326)',
  bounding_box_south_west_north_east: BBOX,
  way_count: buildings.length,
  buildings
};
const directory = new URL('../src/buildings/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('osm-playable-buildings.json', directory), JSON.stringify(output));
console.log(JSON.stringify({
  wayCount: output.way_count,
  timestamp: output.overpass_timestamp,
  bounds: BBOX
}, null, 2));
