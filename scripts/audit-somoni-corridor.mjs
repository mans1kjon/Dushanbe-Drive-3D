#!/usr/bin/env node
/**
 * Geospatial coverage audit for the ADB Ismoili Somoni Avenue pilot corridor.
 *
 * ADB Figure 8 is schematic and not to scale. Its endpoint coordinates are
 * approximate QA anchors only; they must not be used to invent road geometry.
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { roads } from '../src/city-data.js';

const anchor = { lat: 38.57389, lon: 68.78528, x: -76.6, z: 179.9 };
const corridor = {
  west: { lat: 38.5829, lon: 68.7060 },
  east: { lat: 38.5829, lon: 68.7865 }
};
const project = ({ lat, lon }) => ({
  x: anchor.x + (lon - anchor.lon) * 111320 * Math.cos(anchor.lat * Math.PI / 180),
  z: anchor.z + (lat - anchor.lat) * 111320
});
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
const result = {
  audit: 'ADB Somoni Avenue corridor coverage',
  source: 'ADB ESMP Figure 8, schematic/not to scale; endpoint coordinates are approximate',
  roadSegments: roads.length,
  localRoadBoundsMeters: Object.fromEntries(Object.entries(bounds).map(([k,v]) => [k, Number(v.toFixed(1))])),
  corridorAnchors: {
    west: nearest(project(corridor.west)),
    east: nearest(project(corridor.east))
  },
  namedSomoniSegments: namedSomoni.map(road => ({
    name: road.n, widthM: road.w,
    points: road.p.map(([x,z]) => [Number(x.toFixed(1)), Number(z.toFixed(1))])
  })),
  interpretation: 'Coverage distances are diagnostic only. Do not relocate the terminal or synthesize a road from schematic endpoints. Acquire and verify OSM corridor ways before integration.'
};
console.log(JSON.stringify(result, null, 2));
