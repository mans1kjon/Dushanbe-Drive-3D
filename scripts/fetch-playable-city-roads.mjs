#!/usr/bin/env node
/**
 * Fetch OSM road geometry across the current playable Dushanbe map bounds.
 * Output is geographic audit data only; it is not integrated into the scene.\n * Road access and grade-separation tags are retained for candidate review.
 * Player bounds in local metres: X [-1100, 1100], Z [-2550, 1150].
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { mkdir, writeFile } from 'node:fs/promises';

const BBOX = { south: 38.5507, west: 68.7726, north: 38.5843, east: 68.7980 };
const HIGHWAY_CLASSES = [
  'motorway', 'motorway_link', 'trunk', 'trunk_link',
  'primary', 'primary_link', 'secondary', 'secondary_link',
  'tertiary', 'tertiary_link', 'unclassified', 'residential',
  'living_street', 'service', 'road', 'busway'
];
const pattern = HIGHWAY_CLASSES.join('|');
const QUERY = `[out:json][timeout:180];
way["highway"~"^(${pattern})$"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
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
      headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', 'user-agent': 'DushanbeDrive3D/0.1 (playable city road audit)' },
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
if (!payload) throw new Error(`Could not download playable-area OSM roads: ${lastError?.message ?? 'unknown error'}`);
const ways = (payload.elements ?? [])
  .filter(element => element.type === 'way' && Array.isArray(element.geometry))
  .map(way => {
    const geometry = way.geometry.map(({ lat, lon }) => ({ lat, lon }));
    if (geometry.length < 2 || geometry.some(point => !Number.isFinite(point.lat) || !Number.isFinite(point.lon))) {
      throw new Error(`Invalid geometry for OSM way ${way.id}`);
    }
    let lengthM = 0;
    for (let i = 1; i < geometry.length; i++) {
      const a = geometry[i - 1], b = geometry[i], meanLat = (a.lat + b.lat) / 2;
      lengthM += Math.hypot((b.lon-a.lon)*111320*Math.cos(meanLat*Math.PI/180),(b.lat-a.lat)*111320);
    }
    return {
      osm_type: 'way', osm_id: way.id, version: way.version,
      node_ids: Array.isArray(way.nodes) ? way.nodes : [],
      name: way.tags?.name ?? way.tags?.['name:ru'] ?? way.tags?.['name:tg'] ?? null,
      highway: way.tags?.highway ?? null, oneway: way.tags?.oneway ?? null,
      lanes: way.tags?.lanes ?? null, maxspeed: way.tags?.maxspeed ?? null,
      surface: way.tags?.surface ?? null,\n      bridge: way.tags?.bridge ?? null, tunnel: way.tags?.tunnel ?? null,\n      layer: way.tags?.layer ?? null, access: way.tags?.access ?? null,\n      vehicle: way.tags?.vehicle ?? null, motor_vehicle: way.tags?.motor_vehicle ?? null,\n      service: way.tags?.service ?? null, junction: way.tags?.junction ?? null,\n      area: way.tags?.area ?? null, construction: way.tags?.construction ?? null,\n      length_m: Math.round(lengthM), geometry
    };
  }).sort((a,b)=>a.osm_id-b.osm_id);
if (!ways.length) throw new Error('Overpass returned no road ways inside playable map bounds.');
const points = ways.flatMap(way=>way.geometry);
const summary = {
  way_count: ways.length,
  total_mapped_length_m: ways.reduce((sum,way)=>sum+way.length_m,0),
  named_way_count: ways.filter(way=>way.name).length,
  highway_class_counts: Object.fromEntries(HIGHWAY_CLASSES.map(kind=>[kind,ways.filter(way=>way.highway===kind).length]).filter(([,count])=>count)),
  bounds: {
    min_lat:Math.min(...points.map(p=>p.lat)), max_lat:Math.max(...points.map(p=>p.lat)),
    min_lon:Math.min(...points.map(p=>p.lon)), max_lon:Math.max(...points.map(p=>p.lon))
  }
};
const output = {
  source:'© OpenStreetMap contributors, ODbL 1.0',
  source_url:'https://www.openstreetmap.org/copyright',
  overpass_timestamp:payload.osm3s?.timestamp_osm_base??null,
  generated_at:new Date().toISOString(),
  coordinate_reference_system:'WGS84 (EPSG:4326)',
  bounding_box_south_west_north_east:BBOX,
  player_world_bounds_meters:{minX:-1100,maxX:1100,minZ:-2550,maxZ:1150},
  highway_classes:HIGHWAY_CLASSES,
  summary,
  note:'Raw OSM roads covering the current playable map extent. This artifact is for comparison and QA only; do not replace city-data.js or project geometry into the scene until topology and alignment are validated.',
  ways
};
const directory=new URL('../src/roads/',import.meta.url);
await mkdir(directory,{recursive:true});
await writeFile(new URL('osm-playable-city.json',directory),JSON.stringify(output,null,2)+'\n');
console.log(`Saved ${ways.length} OSM road ways (${summary.total_mapped_length_m.toLocaleString()} m total mapped length).`);
console.log(JSON.stringify(summary,null,2));
