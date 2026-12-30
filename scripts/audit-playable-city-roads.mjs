#!/usr/bin/env node
/**
 * Compare fresh playable-area OSM road geometry with the current game road graph.
 * This is diagnostic only: it does not modify scene data.
 * © OpenStreetMap contributors, ODbL 1.0.
 */
import { readFileSync } from 'node:fs';
import { roads } from '../src/city-data.js';
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';

const source = JSON.parse(readFileSync(new URL('../src/roads/osm-playable-city.json', import.meta.url), 'utf8'));
const bounds = { minX: -1100, maxX: 1100, minZ: -2550, maxZ: 1150 };
const segments = roads.flatMap(road => road.p.slice(1).map((point, index) => ({
  a: road.p[index], b: point, name: road.n || '(unnamed)'
})));
const distanceToSegment = (p, a, b) => {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p.x-a[0]-dx*t,p.z-a[1]-dz*t);
};
const nearestRoadDistance = point => {
  let best=Infinity, name=null;
  for(const segment of segments){
    const distance=distanceToSegment(point,segment.a,segment.b);
    if(distance<best){best=distance;name=segment.name;}
  }
  return {distance:best,name};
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
  nearestExamples:nearestExamples.map(item=>({
    osmWayId:item.osmWayId,osmName:item.osmName,
    nearestGameRoad:item.nearestGameRoad,distanceM:item.distanceM
  })),
  interpretation:'Compare only OSM vertices inside the current player movement bounds. Distances are diagnostic; do not warp OSM data or replace game roads until topology and alignment are reviewed.'
};
console.log(JSON.stringify(result,null,2));
