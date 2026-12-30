import { readFileSync } from 'node:fs';
import { roads as mappedRoads, buildings as mappedBuildings } from '../src/city-data.js';
import { projectWgs84 } from '../src/geo/dushanbe-projection.js';
import { OSM_LANDMARKS } from '../src/landmarks/osm-landmark-geometry.js';

const supplement=JSON.parse(readFileSync(new URL('../src/buildings/osm-building-supplement.json',import.meta.url),'utf8'));
const roadSupplement=JSON.parse(readFileSync(new URL('../src/roads/osm-road-supplement.json',import.meta.url),'utf8'));
const roads=[...mappedRoads,...(roadSupplement.roads||[])];
const landmarkPolygons=Object.values(OSM_LANDMARKS).map(item=>item.geometry.map(([lat,lon])=>{
  const p=projectWgs84(lat,lon);return [p.x,p.z];
}));
const errors=[];
const areaOf=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];a+=q[0]*r[1]-r[0]*q[1];}return Math.abs(a)*.5;};
const centerOf=p=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length];
const inside=(x,z,p)=>{let v=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])v=!v;}return v;};
const bounds=p=>[Math.min(...p.map(q=>q[0])),Math.max(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[1]))];
const overlaps=(a,b,pad=0)=>a[0]<=b[1]+pad&&a[1]+pad>=b[0]&&a[2]<=b[3]+pad&&a[3]+pad>=b[2];
const orientation=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const crosses=(a,b,c,d)=>{const x=orientation(a,b,c),y=orientation(a,b,d),z=orientation(c,d,a),w=orientation(c,d,b);return ((x>1e-5&&y< -1e-5)||(x< -1e-5&&y>1e-5))&&((z>1e-5&&w< -1e-5)||(z< -1e-5&&w>1e-5));};
let invalid=0,roadConflicts=0,baseDuplicates=0,landmarkConflicts=0;
const base=mappedBuildings.map(b=>({p:b.p,box:bounds(b.p),center:centerOf(b.p)}));
const accepted=supplement.buildings||[];
for(const [index,b] of accepted.entries()){
  if(!Array.isArray(b.p)||b.p.length<3||!b.p.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))||!Number.isFinite(b.h)||b.h<3.2||b.h>70){
    invalid++;errors.push(`Building ${index}: invalid polygon or height`);continue;
  }
  const box=bounds(b.p),center=centerOf(b.p),area=areaOf(b.p);
  if(area<12||area>12000){invalid++;errors.push(`Building ${index}: area outside accepted range`);}
  if(base.some(old=>overlaps(box,old.box,1.5)&&(Math.hypot(center[0]-old.center[0],center[1]-old.center[1])<4.5||inside(center[0],center[1],old.p)||old.p.some(p=>inside(p[0],p[1],b.p))))) {
    baseDuplicates++;errors.push(`Building ${index}: duplicates an existing mapped footprint`);
  }
  if(landmarkPolygons.some(p=>overlaps(box,bounds(p),1)&& (inside(center[0],center[1],p)||p.some(q=>inside(q[0],q[1],b.p))))) {
    landmarkConflicts++;errors.push(`Building ${index}: overlaps a protected landmark footprint`);
  }
  for(const road of roads){
    if(!overlaps(box,bounds(road.p),road.w/2+1))continue;
    let hit=false;
    for(let i=1;i<road.p.length&&!hit;i++){
      const a=road.p[i-1],c=road.p[i];
      if(inside(a[0],a[1],b.p)||inside(c[0],c[1],b.p)){hit=true;break;}
      for(let j=0;j<b.p.length;j++)if(crosses(a,c,b.p[j],b.p[(j+1)%b.p.length])){hit=true;break;}
    }
    if(hit){roadConflicts++;errors.push(`Building ${index}: intersects road ${road.osmId??road.n??'mapped'}`);break;}
  }
}
console.log(JSON.stringify({
  sourceWays:supplement.sourceWayCount,
  acceptedBuildings:accepted.length,
  totalFootprintAreaM2:supplement.totalFootprintAreaM2,
  invalid,baseDuplicates,landmarkConflicts,roadConflicts,
  errors:errors.slice(0,40)
},null,2));
if(errors.length){console.error('OSM BUILDING SUPPLEMENT AUDIT FAILED');process.exitCode=1;}
else console.log('OSM BUILDING SUPPLEMENT AUDIT PASSED.');
