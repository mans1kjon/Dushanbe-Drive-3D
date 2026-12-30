#!/usr/bin/env node
/**
 * Download authoritative OSM polygons for central Dushanbe landmarks and park areas.
 *
 * Usage: npm run fetch:landmarks
 * Output: src/landmarks/osm-landmark-geometry.json
 *
 * Candidate set includes the Ayni Opera and National Museum of Antiquities.
 * Geometry is deliberately kept in geographic coordinates (WGS84). Do not
 * project it into the game scene until the city-wide projection is verified.
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { writeFile } from 'node:fs/promises';

const WAY_IDS = [520892164, 528417503, 520892162, 520874359, 1582118154, 520868770, 662687406];
const OPTIONAL_IDS = new Set([1582118154, 520868770, 662687406]);
const QUERY = `[out:json][timeout:60];(\n${WAY_IDS.map(id => `  way(${id});`).join('\n')}\n);out geom;`;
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
        'user-agent': 'DushanbeDrive3D/0.1 (OSM landmark geometry audit)'
      },
      body: new URLSearchParams({ data: QUERY }),
      signal: AbortSignal.timeout(75000)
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
  console.error('Could not download OSM geometry from any configured endpoint.');
  console.error(lastError?.message ?? 'Unknown network error');
  process.exit(1);
}

const byId = new Map((payload.elements ?? []).map(element => [element.id, element]));
const expected = {
  520892164: 'Palace of Nations (Қасри Миллат)',
  528417503: 'National Library of Tajikistan',
  520892162: 'Rudaki Park (Боғи Рӯдакӣ)',
  520874359: 'Kokhi Navruz (Қасри Наврӯз)',
  1582118154: 'Ayni Opera and Ballet Theatre (Театри опера ва балети ба номи Садриддин Айнӣ)',
  520868770: 'Ayni Opera and Ballet Theatre alternate outline',
  662687406: 'National Museum of Antiquities of Tajikistan (Осорхонаи миллии ёдгориҳои бостонӣ)'
};
const features = [];
for (const [idText, name] of Object.entries(expected)) {
  const id = Number(idText);
  const way = byId.get(id);
  if (!way || way.type !== 'way' || !Array.isArray(way.geometry)) {
    if (OPTIONAL_IDS.has(id)) {
      console.warn(`Optional OSM landmark way ${id} not available (${name}); skipping.`);
      continue;
    }
    throw new Error(`Missing full geometry for OSM way ${id} (${name}).`);
  }
  const points = way.geometry.map(({ lat, lon }) => ({ lat, lon }));
  if (points.length < 4 || points.some(p => !Number.isFinite(p.lat) || !Number.isFinite(p.lon))) {
    if (OPTIONAL_IDS.has(id)) {
      console.warn(`Optional OSM landmark way ${id} has invalid coordinates; skipping.`);
      continue;
    }
    throw new Error(`Invalid coordinate list for OSM way ${id}.`);
  }
  const first = points[0], last = points.at(-1);
  if (first.lat !== last.lat || first.lon !== last.lon) {
    if (OPTIONAL_IDS.has(id)) {
      console.warn(`Optional OSM landmark way ${id} is not a closed polygon; skipping.`);
      continue;
    }
    throw new Error(`OSM way ${id} is not a closed polygon; refusing to export it as a building outline.`);
  }
  // Approximate local metric area helps detect grossly oversized mapped areas.
  const lat0 = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const xy = points.map(p => ({
    x: p.lon * 111320 * Math.cos(lat0 * Math.PI / 180),
    y: p.lat * 111320
  }));
  let twiceArea = 0;
  for (let i = 0; i < xy.length - 1; i++) {
    twiceArea += xy[i].x * xy[i + 1].y - xy[i + 1].x * xy[i].y;
  }
  const areaM2 = Math.abs(twiceArea / 2);
  if (id === 520892162 && areaM2 > 120000) {
    console.warn('WARNING: Rudaki Park OSM way ' + id + ' covers approximately ' +
      Math.round(areaM2) + ' m²; this is far above the ~80,000 m² published park area. ' +
      'Keep it as audit data; do not use it as the park footprint.');
  }
  features.push({
    osm_type: 'way',
    osm_id: id,
    name,
    version: way.version,
    tags: way.tags ?? {},
    node_count: points.length,
    approximate_area_m2: Math.round(areaM2),
    geometry: points
  });
}
const output = {
  source: '© OpenStreetMap contributors, ODbL 1.0',
  source_url: 'https://www.openstreetmap.org/copyright',
  generated_at: new Date().toISOString(),
  coordinate_reference_system: 'WGS84 (EPSG:4326)',
  note: 'Raw authoritative OSM polygons. Scene projection, topology, and placement must be validated separately.',
  features
};
const path = new URL('../src/landmarks/osm-landmark-geometry.json', import.meta.url);
await writeFile(path, JSON.stringify(output, null, 2) + '\n');
console.log(`Saved ${features.length} verified landmark, park and museum polygons:`);
for (const feature of features) {
  console.log('- ' + feature.name + ': way/' + feature.osm_id + ', ' + feature.node_count + ' vertices, ~' + feature.approximate_area_m2.toLocaleString() + ' m²');
}
