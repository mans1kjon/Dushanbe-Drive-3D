#!/usr/bin/env node
/**
 * Fetch the mapped road network around the approximate ADB Ismoili Somoni
 * pilot corridor. This produces audit data only; it does not alter the scene.
 *
 * Bounding box order: south, west, north, east (WGS84).
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { mkdir, writeFile } from 'node:fs/promises';

const BBOX = { south: 38.575, west: 68.70, north: 38.592, east: 68.79 };
const HIGHWAY_CLASSES = [
  'motorway', 'motorway_link', 'trunk', 'trunk_link',
  'primary', 'primary_link', 'secondary', 'secondary_link',
  'tertiary', 'tertiary_link', 'unclassified', 'residential',
  'living_street', 'service', 'road', 'busway'
];
const pattern = HIGHWAY_CLASSES.join('|');
const QUERY = `[out:json][timeout:120];
way["highway"~"^(${pattern})$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
out geom;`;
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.nchc.org.tw/api/interpreter'
];

let payload;
let lastError;
for (const endpoint of ENDPOINTS) {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'user-agent': 'DushanbeDrive3D/0.1 (OSM corridor road-data audit)'
      },
      body: new URLSearchParams({ data: QUERY }),
      signal: AbortSignal.timeout(135000)
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    payload = await response.json();
    break;
  } catch (error) {
    lastError = error;
    console.warn(`Overpass endpoint failed: ${endpoint} — ${error.message}`);
  }
}
if (!payload) {
  console.error('Could not download OSM road geometry from any configured endpoint.');
  console.error(lastError?.message ?? 'Unknown network error');
  process.exit(1);
}

const ways = (payload.elements ?? [])
  .filter(element => element.type === 'way' && Array.isArray(element.geometry))
  .map(way => {
    const geometry = way.geometry.map(({ lat, lon }) => ({ lat, lon }));
    if (geometry.length < 2 || geometry.some(p => !Number.isFinite(p.lat) || !Number.isFinite(p.lon))) {
      throw new Error(`Invalid geometry for OSM way ${way.id}.`);
    }
    let lengthM = 0;
    for (let i = 1; i < geometry.length; i++) {
      const a = geometry[i - 1], b = geometry[i];
      const meanLat = (a.lat + b.lat) / 2;
      const dx = (b.lon - a.lon) * 111320 * Math.cos(meanLat * Math.PI / 180);
      const dy = (b.lat - a.lat) * 111320;
      lengthM += Math.hypot(dx, dy);
    }
    return {
      osm_type: 'way',
      osm_id: way.id,
      version: way.version,
      name: way.tags?.name ?? way.tags?.['name:ru'] ?? way.tags?.['name:tg'] ?? null,
      highway: way.tags?.highway ?? null,
      oneway: way.tags?.oneway ?? null,
      lanes: way.tags?.lanes ?? null,
      maxspeed: way.tags?.maxspeed ?? null,
      surface: way.tags?.surface ?? null,
      length_m: Math.round(lengthM),
      geometry
    };
  })
  .sort((a, b) => a.osm_id - b.osm_id);

if (ways.length === 0) throw new Error('Overpass returned no highway ways inside the corridor bounding box.');

const coords = ways.flatMap(way => way.geometry);
const bounds = {
  min_lat: Math.min(...coords.map(p => p.lat)),
  max_lat: Math.max(...coords.map(p => p.lat)),
  min_lon: Math.min(...coords.map(p => p.lon)),
  max_lon: Math.max(...coords.map(p => p.lon))
};
const summary = {
  way_count: ways.length,
  total_mapped_length_m: ways.reduce((sum, way) => sum + way.length_m, 0),
  highway_class_counts: Object.fromEntries(HIGHWAY_CLASSES.map(kind => [
    kind, ways.filter(way => way.highway === kind).length
  ]).filter(([, count]) => count > 0)),
  named_way_count: ways.filter(way => way.name).length,
  bounds
};
const output = {
  source: '© OpenStreetMap contributors, ODbL 1.0',
  source_url: 'https://www.openstreetmap.org/copyright',
  overpass_timestamp: payload.osm3s?.timestamp_osm_base ?? null,
  generated_at: new Date().toISOString(),
  coordinate_reference_system: 'WGS84 (EPSG:4326)',
  bounding_box_south_west_north_east: BBOX,
  highway_classes: HIGHWAY_CLASSES,
  summary,
  note: 'Raw road-way geometry for geographic audit only. The ADB corridor endpoints are approximate schematic QA anchors. Do not project into the game scene or move the Bus 8 terminal until the city projection and topology are independently verified.',
  ways
};

const directory = new URL('../src/roads/', import.meta.url);
await mkdir(directory, { recursive: true });
const path = new URL('osm-somoni-corridor.json', directory);
await writeFile(path, JSON.stringify(output, null, 2) + '\\n');
console.log(`Saved ${ways.length} OSM road ways (${summary.total_mapped_length_m.toLocaleString()} m total mapped length).`);
console.log(JSON.stringify(summary, null, 2));
