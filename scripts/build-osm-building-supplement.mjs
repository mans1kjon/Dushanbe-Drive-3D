import { readFileSync, writeFileSync } from 'node:fs';
import { roads as mappedRoads, buildings as mappedBuildings } from '../src/city-data.js';
import { OSM_LANDMARKS } from '../src/landmarks/osm-landmark-geometry.js';
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';

const raw = JSON.parse(readFileSync(new URL('../src/buildings/osm-playable-buildings.json', import.meta.url), 'utf8'));
const roadSupplement = JSON.parse(readFileSync(new URL('../src/roads/osm-road-supplement.json', import.meta.url), 'utf8'));
// Keep the generated footprint layer separate until its collision audit passes.
// Duplicate detection uses the same vertex-average centroid as the audit script.
// Include the newly surveyed Rudaki Park perimeter in protected landmark exclusions.
// Preserve the complete park outline as a no-building zone in the refreshed city layer.
const outputPath = new URL('../src/buildings/osm-building-supplement.json', import.meta.url);
const roads = [...mappedRoads, ...(roadSupplement.roads || [])];
const landmarks = Object.values(OSM_LANDMARKS).map(item => item.geometry.map(([lat,lon]) => {
  const point = projectWgs84(lat,lon); return [point.x,point.z];
}));

const pointInPolygon = (x,z,polygon) => {
  let inside = false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
  }
  return inside;
};
const areaOf = p => {
  let area=0;
  for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];area+=a[0]*b[1]-b[0]*a[1];}
  return Math.abs(area)*.5;
};
const centroidOf = p => [
  p.reduce((sum,point)=>sum+point[0],0)/p.length,
  p.reduce((sum,point)=>sum+point[1],0)/p.length
];
const boundsOf = p => {
  const xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);
  return [Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)];
};
const boxesOverlap = (a,b,pad=0) => a[0]<=b[1]+pad&&a[1]+pad>=b[0]&&a[2]<=b[3]+pad&&a[3]+pad>=b[2];
const orient = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const segmentsCross = (a,b,c,d) => {
  const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
  return ((o1>1e-5&&o2< -1e-5)||(o1< -1e-5&&o2>1e-5)) &&
         ((o3>1e-5&&o4< -1e-5)||(o3< -1e-5&&o4>1e-5));
};
const roadCrossesPolygon = (road,polygon) => {
  const box=boundsOf(polygon);
  for(let i=1;i<road.p.length;i++){
    const a=road.p[i-1],b=road.p[i];
    const segmentBox=[Math.min(a[0],b[0]),Math.max(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[1],b[1])];
    if(!boxesOverlap(box,segmentBox,road.w/2)) continue;
    if(pointInPolygon(a[0],a[1],polygon)||pointInPolygon(b[0],b[1],polygon)) return true;
    for(let j=0;j<polygon.length;j++){
      const c=polygon[j],d=polygon[(j+1)%polygon.length];
      if(segmentsCross(a,b,c,d)) return true;
    }
  }
  return false;
};
const simplify = polygon => {
  const clean=[];
  for(const point of polygon){
    if(!clean.length||Math.hypot(point[0]-clean.at(-1)[0],point[1]-clean.at(-1)[1])>.65) clean.push(point);
  }
  if(clean.length>2&&Math.hypot(clean[0][0]-clean.at(-1)[0],clean[0][1]-clean.at(-1)[1])<.65) clean.pop();
  if(clean.length>32){
    const step=clean.length/32;
    return Array.from({length:32},(_,i)=>clean[Math.floor(i*step)]);
  }
  return clean;
};
const buildingHeight = tags => {
  const explicit=Number.parseFloat(String(tags.height||'').replace(/[^0-9.]/g,''));
  if(Number.isFinite(explicit)&&explicit>=3&&explicit<=100) return explicit;
  const levels=Number.parseFloat(tags['building:levels']||tags.levels||'');
  if(Number.isFinite(levels)&&levels>=1&&levels<=25) return Math.max(3.2,Math.min(70,levels*3.2));
  const kind=String(tags.building||'').toLowerCase();
  if(['apartments','office','commercial','retail','hotel','university','hospital'].includes(kind)) return 13;
  if(['industrial','warehouse','garage'].includes(kind)) return 7;
  return 8;
};
const base = mappedBuildings.map(building => ({polygon:building.p,box:boundsOf(building.p),center:centroidOf(building.p)}));
const landmarkPolygons = landmarks.map(p=>({polygon:p,box:boundsOf(p),center:centroidOf(p)}));
const accepted = [];
let invalid=0,tooSmall=0,roadConflicts=0,baseDuplicates=0,overlaps=0,excludedType=0;
const excluded = new Set(['no','roof','ruins','construction','collapsed','demolished']);
const candidates = [];
for(const way of raw.buildings){
  const tags=way.tags||{},kind=String(tags.building||'').toLowerCase();
  if(!kind||excluded.has(kind)||tags['building:part']==='yes') {excludedType++;continue;}
  const polygon=simplify(way.geometry.map(({lat,lon})=>{const p=projectWgs84(lat,lon);return [p.x,p.z];}))
    .map(point=>[Number(point[0].toFixed(1)),Number(point[1].toFixed(1))]);
  if(polygon.length<3||polygon.some(p=>!p.every(Number.isFinite))){invalid++;continue;}
  const area=areaOf(polygon);
  if(area<12||area>12000){tooSmall++;continue;}
  const center=centroidOf(polygon),box=boundsOf(polygon);
  const colorTag = value => {
    const raw=String(value||'').trim().toLowerCase();
    const hex=raw.startsWith('#')?raw.slice(1):raw;
    return /^[0-9a-f]{6}$/.test(hex)?'#'+hex:null;
  };
  const candidate={
    osmId:way.osm_id,
    name:tags.name||tags['name:ru']||tags['name:tg']||'',
    kind,
    height:buildingHeight(tags),
    levels:Number.parseFloat(tags['building:levels']||tags.levels||'')||null,
    facadeColor:colorTag(tags['building:colour']||tags.colour),
    roofColor:colorTag(tags['roof:colour']),
    roofShape:String(tags['roof:shape']||'').toLowerCase(),
    roofMaterial:String(tags['roof:material']||'').toLowerCase(),
    facadeMaterial:String(tags['building:material']||'').toLowerCase(),
    area,polygon,center,box
  };
  candidates.push(candidate);
}
candidates.sort((a,b)=>b.area-a.area);
for(const candidate of candidates){
  if(base.some(existing=>boxesOverlap(candidate.box,existing.box,1.5)&&
    (Math.hypot(candidate.center[0]-existing.center[0],candidate.center[1]-existing.center[1])<6||
     pointInPolygon(candidate.center[0],candidate.center[1],existing.polygon)||
     existing.polygon.some(p=>pointInPolygon(p[0],p[1],candidate.polygon)))) ||
    landmarkPolygons.some(existing=>boxesOverlap(candidate.box,existing.box,1)&&
      (pointInPolygon(candidate.center[0],candidate.center[1],existing.polygon)||
       existing.polygon.some(p=>pointInPolygon(p[0],p[1],candidate.polygon))))) {
    baseDuplicates++;continue;
  }
  if(roads.some(road=>boxesOverlap(candidate.box,boundsOf(road.p),road.w/2+1)&&roadCrossesPolygon(road,candidate.polygon))){
    roadConflicts++;continue;
  }
  if(accepted.some(existing=>boxesOverlap(candidate.box,existing.box,.4)&&
    (pointInPolygon(candidate.center[0],candidate.center[1],existing.polygon)||
     existing.polygon.some(p=>pointInPolygon(p[0],p[1],candidate.polygon))))) {
    overlaps++;continue;
  }
  accepted.push(candidate);
  if(accepted.length>=3600) break;
// The 3,600 cap is above the current filtered candidate count to retain small residential blocks.
}
const outputBuildings=accepted.map(item=>({
  h:Number(item.height.toFixed(1)),
  p:item.polygon.map(point=>[Number(point[0].toFixed(1)),Number(point[1].toFixed(1))]),
  osmId:item.osmId,
  kind:item.kind,
  name:item.name,
  levels:item.levels,
  facadeColor:item.facadeColor,
  roofColor:item.roofColor,
  roofShape:item.roofShape,
  roofMaterial:item.roofMaterial,
  facadeMaterial:item.facadeMaterial
}));
const totalArea=Math.round(accepted.reduce((sum,item)=>sum+item.area,0));
const output={
  source:'OpenStreetMap contributors · ODbL 1.0',
  generatedAt:new Date().toISOString(),
  sourceTimestamp:raw.overpass_timestamp||null,
  sourceWayCount:raw.way_count,
  acceptedBuildingCount:outputBuildings.length,
  totalFootprintAreaM2:totalArea,
  taggedFacadeCount:outputBuildings.filter(item=>item.facadeColor||item.facadeMaterial).length,
  taggedRoofCount:outputBuildings.filter(item=>item.roofColor||item.roofMaterial||item.roofShape).length,
  gabledRoofCount:outputBuildings.filter(item=>item.roofShape==='gabled').length,
  filtered:{invalid,tooSmall,roadConflicts,baseDuplicates,overlaps,excludedType},
  buildings:outputBuildings
};
writeFileSync(outputPath,JSON.stringify(output));
console.log(JSON.stringify({
  sourceWays:output.sourceWayCount,
  acceptedBuildings:output.acceptedBuildingCount,
  totalFootprintAreaM2:output.totalFootprintAreaM2,
  filtered:output.filtered
},null,2));
