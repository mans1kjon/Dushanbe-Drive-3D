import * as THREE from 'three';
import { roads as mappedRoads, buildings as mappedBuildings } from './city-data.js';
import osmRoadSupplement from './roads/osm-road-supplement.json';
import osmBuildingSupplement from './buildings/osm-building-supplement.json';
import { createNationalLibrary } from './landmarks/national-library.js';
import { createPalaceOfNations } from './landmarks/palace-of-nations.js';
import { createKokhiNavruz } from './landmarks/kokhi-navruz.js';
import { createNationalMuseum } from './landmarks/national-museum.js';
import { createAmphitheater } from './landmarks/amphitheater.js';
import { createHyattRegency } from './landmarks/hyatt-regency.js';
import { createAyniOpera, createAntiquitiesMuseum } from './landmarks/civic-landmarks.js';
import { OSM_LANDMARKS } from './landmarks/osm-landmark-geometry.js';
import { projectWgs84 } from './geo/dushanbe-projection.js';
import './city.css';
import { createAsphaltMaterial } from './asphalt.js';
import { CITY_SKY_DATA } from './sky-texture.js';
import { TREE_BILLBOARD_DATA } from './vegetation-texture.js';
import { loadOriginalVehicleFleet, createOriginalVehicleInstance } from './vehicle-models.js';

const OX = 5000; // the city lives far from the boulevard, hidden by fog
// Merge the mapped base network with collision-audited OSM additions.
const baseCityRoads = [...mappedRoads, ...(osmRoadSupplement.roads || [])];
// Merge up to 3,600 collision-audited OSM building footprints with the mapped core.
const nationalMuseumFootprint = (osmBuildingSupplement.buildings || []).find(building => building.osmId === 1375031751);
const amphitheaterFootprint = (osmBuildingSupplement.buildings || []).find(building => building.osmId === 520877990);
const hyattFootprint = (osmBuildingSupplement.buildings || []).find(building => building.osmId === 538492475);
const antiquitiesMuseumFootprint = {
  osmId: OSM_LANDMARKS.antiquitiesMuseum.osmId,
  p: OSM_LANDMARKS.antiquitiesMuseum.geometry.map(([lat, lon]) => {
    const point = projectWgs84(lat, lon); return [point.x, point.z];
  }),
  h: 10
};
const ayniOperaFootprint = {
  osmId: OSM_LANDMARKS.ayniOpera.osmId,
  p: OSM_LANDMARKS.ayniOpera.geometry.map(([lat, lon]) => {
    const point = projectWgs84(lat, lon); return [point.x, point.z];
  }),
  h: 17
};
const cityBuildings = [...mappedBuildings, ...(osmBuildingSupplement.buildings || []).filter(building =>
  building.osmId !== 1375031751 && building.osmId !== 520877990 && building.osmId !== 538492475 && building.osmId !== OSM_LANDMARKS.antiquitiesMuseum.osmId && building.osmId !== OSM_LANDMARKS.ayniOpera.osmId
)];
// Prefer node-split OSM segments for junction routing; keep the render paths intact.
const baseTrafficRoads = [...mappedRoads, ...(osmRoadSupplement.trafficRoads || osmRoadSupplement.roads || [])];

export function initCity({ scene, car, camera, sun, toast, setEnvironmentNight }) {
  // Keep rendered and traffic graphs separate: OSM paths are rendered whole,
  // while traffic paths are split at shared OSM junction nodes.
  const cityRoads = [...baseCityRoads];
  const trafficRoads = [...baseTrafficRoads];
  const configureRoadNetwork = roadList => {
    // Split the eastbound Somoni carriageway at the Kokhi Navruz access junction.
    const somoniAccessIndex = roadList.findIndex(road => road.osmId === 23350911);
    if (somoniAccessIndex >= 0) {
      const somoni = roadList[somoniAccessIndex];
      const splitIndex = somoni.p.findIndex(point =>
        Math.hypot(point[0] + 1576.1, point[1] - 1265.9) < 1.5
      );
      if (splitIndex > 0 && splitIndex < somoni.p.length - 1) {
        roadList.splice(somoniAccessIndex, 1,
          { ...somoni, p: somoni.p.slice(0, splitIndex + 1) },
          { ...somoni, p: somoni.p.slice(splitIndex) }
        );
      }
    }
    roadList.push({
      n: '', w: 7, highway: 'service', oneway: null, osmId: 'kokhi-navruz-access',
      p: [[-1576.1, 1265.9], [-1556, 1250], [-1536, 1235], [-1516, 1228]]
    });
    // A short, footprint-clear link joins the audited OSM Rudaki endpoint to
    // the mapped Istaravshan endpoint, connecting the western and central grids.
    roadList.push({
      n: '', w: 8, highway: 'residential', oneway: null, osmId: 'rudaki-istaravshan-link',
      p: [[40, 843.4], [43, 834], [46.1, 824.6]]
    });
    // Short, collision-clear links close small gaps between verified road endpoints.
    const connectors = [
      { id: 'pulodi-kurbonov-link', w: 7, p: [[764.9, 285.7], [776.5, 276], [788.3, 266.6]] },
      { id: 'somoni-bukhoro-link', w: 7, p: [[-416.8, -535.8], [-402, -525], [-384.9, -514.7]] },
      { id: 'shokhtemur-abdulloev-link', w: 7, p: [[-264.1, -374], [-257, -367], [-250.4, -361.3]] },
      { id: 'kurbon-rahimov-link', w: 7, p: [[960.5, 1167.6], [960.8, 1158.5], [961, 1149.4]] },
      { id: 'pulodi-kurbonov-east-link', w: 7, p: [[661.9, -11.9], [656, -25], [650.1, -38.2]] },
      { id: 'huseynzoda-service-link', w: 7, p: [[-239.2, 1041.8], [-226.5, 1042.3], [-214.4, 1042.9]] },
      { id: 'rudaki-gurminj-link', w: 7, p: [[614.3, -524.4], [600, -531], [587.1, -538]] }
    ];
    for (const connector of connectors) roadList.push({
      n: '', w: connector.w, highway: 'residential', oneway: null,
      osmId: connector.id, p: connector.p
    });
  };
  configureRoadNetwork(cityRoads);
  configureRoadNetwork(trafficRoads);
  // Lightweight equirectangular environment from the original archive's
  // Poly Haven sky panorama. It supplies reflections without replacing the
  // game's own sky background or adding another draw call.
  if (!scene.environment) {
    const environment = new THREE.TextureLoader().load(
      'data:image/webp;base64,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',
      texture => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 2;
        scene.environment = texture;
        scene.environmentIntensity = .38;
      }
    );
    environment.mapping = THREE.EquirectangularReflectionMapping;
    environment.colorSpace = THREE.SRGBColorSpace;
  }
  const city = new THREE.Group(); city.position.x = OX; city.visible = false; scene.add(city);
  // CC0 cloud panorama from the original source archive, rendered as a
  // camera-following sky dome so the horizon remains stable across the map.
  const skyTexture = new THREE.TextureLoader().load(CITY_SKY_DATA);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  skyTexture.wrapS = THREE.RepeatWrapping;
  skyTexture.wrapT = THREE.ClampToEdgeWrapping;
  skyTexture.anisotropy = 4;
  const skyMaterial = new THREE.MeshBasicMaterial({
    map: skyTexture, color: 0xffffff, side: THREE.BackSide,
    depthWrite: false, fog: false, toneMapped: false
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1200,48,24),skyMaterial);
  skyDome.name = 'Original archive cloud panorama sky dome';
  skyDome.renderOrder = -1000;
  skyDome.frustumCulled = false;
  city.add(skyDome);
  const flat = color => new THREE.MeshStandardMaterial({ color, roughness: .9, side: THREE.DoubleSide });
  const asphalt = createAsphaltMaterial(THREE, { worldScale: .2 });
  const geometry = (pos, uv, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    else {
      const roadUv = new Float32Array((pos.length / 3) * 2);
      for (let i = 0; i < pos.length; i += 3) {
        roadUv[(i / 3) * 2] = pos[i] * .2;
        roadUv[(i / 3) * 2 + 1] = pos[i + 2] * .2;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(roadUv, 2));
    }
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); return g;
  };
  const add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; city.add(o); return o; };
  const ground = add(new THREE.PlaneGeometry(3600, 5600), flat(0x7d8a68));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.1;

  // Central Varzob–Dushanbinka channel. OSM lon/lat is projected locally around Dusti Square.
  // The centerline follows the mapped river through the northern and central city.
  // Local alignment is anchored to the documented Ismoili Somoni Avenue bridge:
  // shifting the OSM-derived river trace 600 m east makes it meet that mapped road crossing.
  const riverGeo = [
    [-222.3,1167.0],[-220.6,1110.6],[-211.4,1082.3],[-221.7,1020.5],
    [-248.9,935.4],[-240.8,869.3],[-206.7,801.3],[-171.4,718.0],
    [-172.7,646.4],[-189.1,560.1],[-235.2,440.9],[-247.9,372.6],
    [-294.3,259.0],[-343.1,168.0],[-375.3,73.8],[-413.0,4.6],
    [-453.8,-109.4],[-471.7,-204.4],[-539.0,-361.2]
  ];
  const riverPathMesh = (path, width, y, material) => {
    const pos = [], half = width / 2;
    for (let i = 1; i < path.length; i++) {
      const [ax,az] = path[i-1], [bx,bz] = path[i];
      const len = Math.hypot(bx-ax,bz-az) || 1, nx = -(bz-az)/len, nz = (bx-ax)/len;
      const al=[ax+nx*half,y,az+nz*half], ar=[ax-nx*half,y,az-nz*half];
      const bl=[bx+nx*half,y,bz+nz*half], br=[bx-nx*half,y,bz-nz*half];
      pos.push(...al,...ar,...br,...al,...br,...bl);
    }
    for (let i=1;i<path.length-1;i++) {
      const [x,z]=path[i];
      for(let k=0;k<16;k++){
        const a=k*Math.PI/8,b=(k+1)*Math.PI/8;
        pos.push(x,y,z,x+Math.cos(a)*half,y,z+Math.sin(a)*half,x+Math.cos(b)*half,y,z+Math.sin(b)*half);
      }
    }
    add(geometry(pos),material);
  };
  const offsetRiverPath = (path, offset) => path.map((p,i) => {
    const a=path[Math.max(0,i-1)], b=path[Math.min(path.length-1,i+1)];
    const dx=b[0]-a[0], dz=b[1]-a[1], len=Math.hypot(dx,dz)||1;
    return [p[0]-dz/len*offset,p[1]+dx/len*offset];
  });
  riverPathMesh(riverGeo,82,-.34,flat(0x77766f));
  riverPathMesh(riverGeo,48,-.12,new THREE.MeshStandardMaterial({color:0x397f98,roughness:.2,metalness:.12}));
  for(const side of [-1,1]){
    const bank=offsetRiverPath(riverGeo,side*35);
    riverPathMesh(bank,12,.012,flat(0xb8b3a7));
    riverPathMesh(offsetRiverPath(riverGeo,side*25),1.2,.06,flat(0xddd4c3));
  }
  // Continuous riverside promenades: paved paths, safety rails, trees and lanterns.
  // Instanced street furniture keeps the long river corridor inexpensive on mobile.
  const riverWalkMat=flat(0xb8b5aa), riverRailMat=flat(0x59615f);
  const riverWalks=[], riverRailPaths=[];
  const riverTreeSpots=[], riverLampSpots=[], riverBenchSpots=[], riverBinSpots=[];
  for(const side of [-1,1]){
    const cyclePath=offsetRiverPath(riverGeo,side*43);
    riverPathMesh(cyclePath,3.4,.085,flat(0x66865c));
    const cycleDashGeo=new THREE.BoxGeometry(.13,.025,1.8);
    const cycleDashes=[];
    for(let i=1;i<cyclePath.length;i++){
      const a=cyclePath[i-1],b=cyclePath[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
      for(let d=5;d<len-1;d+=16) cycleDashes.push([a[0]+dx*d/len,a[1]+dz*d/len,Math.atan2(dx,dz)]);
    }
    const cycleDashMesh=new THREE.InstancedMesh(cycleDashGeo,flat(0xe7e7d8),cycleDashes.length);
    const cycleDashDummy=new THREE.Object3D();
    cycleDashes.forEach(([x,z,yaw],i)=>{
      cycleDashDummy.position.set(x,.115,z);cycleDashDummy.rotation.y=yaw;
      cycleDashDummy.updateMatrix();cycleDashMesh.setMatrixAt(i,cycleDashDummy.matrix);
    });
    cycleDashMesh.instanceMatrix.needsUpdate=true;city.add(cycleDashMesh);
    const walkPath=offsetRiverPath(riverGeo,side*51);
    riverPathMesh(walkPath,5.2,.075,riverWalkMat);
    const railPath=offsetRiverPath(riverGeo,side*58);
    riverRailPaths.push(railPath);
    riverPathMesh(railPath, .22,.62,riverRailMat);
    for(let i=1;i<walkPath.length;i++){
      const a=walkPath[i-1],b=walkPath[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const count=Math.max(1,Math.floor(len/12));
      for(let j=0;j<=count;j++){
        const t=j/count,px=a[0]+(b[0]-a[0])*t,pz=a[1]+(b[1]-a[1])*t;
        riverTreeSpots.push([px+side*17,pz]);
      }
      const lampCount=Math.max(1,Math.floor(len/48));
      for(let j=0;j<lampCount;j++){
        const t=(j+.5)/lampCount;
        riverLampSpots.push([a[0]+(b[0]-a[0])*t+side*5,a[1]+(b[1]-a[1])*t]);
      }
      const benchCount=Math.floor(len/82);
      for(let j=1;j<=benchCount;j++){
        const t=j/(benchCount+1);
        riverBenchSpots.push([a[0]+(b[0]-a[0])*t+side*2,a[1]+(b[1]-a[1])*t,Math.atan2(b[0]-a[0],b[1]-a[1])]);
      }
      const binCount=Math.floor(len/125);
      for(let j=1;j<=binCount;j++){
        const t=j/(binCount+1);
        riverBinSpots.push([a[0]+(b[0]-a[0])*t-side*2,a[1]+(b[1]-a[1])*t]);
      }
    }
  }
  const railPostGeo=new THREE.CylinderGeometry(.07,.09,1.05,6);
  const railPosts=new THREE.InstancedMesh(railPostGeo,riverRailMat,riverRailPaths.reduce((n,p)=>n+p.length*4,0));
  const railDummy=new THREE.Object3D(); let railIndex=0;
  for(const path of riverRailPaths) for(let i=0;i<path.length;i++){
    const [px,pz]=path[i];
    for(const side of [-1,1]){
      const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
      railDummy.position.set(px-dz/len*side*.12,.58,pz+dx/len*side*.12);
      railDummy.updateMatrix();railPosts.setMatrixAt(railIndex++,railDummy.matrix);
    }
  }
  railPosts.count=railIndex;railPosts.instanceMatrix.needsUpdate=true;city.add(railPosts);
  const riverTrees=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.6,1),flat(0x477b4b),riverTreeSpots.length);
  const riverTrunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.18,.25,3.2,6),flat(0x6b533b),riverTreeSpots.length);
  riverTreeSpots.forEach(([px,pz],i)=>{
    riverTrunks.setMatrixAt(i,new THREE.Matrix4().makeTranslation(px,1.6,pz));
    riverTrees.setMatrixAt(i,new THREE.Matrix4().makeTranslation(px,4.1,pz));
  });
  riverTrunks.instanceMatrix.needsUpdate=true;riverTrees.instanceMatrix.needsUpdate=true;
  city.add(riverTrunks,riverTrees);
  const riverLampPoleMat=flat(0x424746);
  const riverLampGlow=new THREE.MeshStandardMaterial({color:0xffe4a8,emissive:0xffbd5a,emissiveIntensity:.8});
  const riverLampPoles=new THREE.InstancedMesh(new THREE.CylinderGeometry(.09,.13,5.4,7),riverLampPoleMat,riverLampSpots.length);
  const riverLampHeads=new THREE.InstancedMesh(new THREE.SphereGeometry(.32,8,6),riverLampGlow,riverLampSpots.length);
  riverLampSpots.forEach(([px,pz],i)=>{
    riverLampPoles.setMatrixAt(i,new THREE.Matrix4().makeTranslation(px,2.7,pz));
    riverLampHeads.setMatrixAt(i,new THREE.Matrix4().makeTranslation(px,5.45,pz));
  });
  riverLampPoles.instanceMatrix.needsUpdate=true;riverLampHeads.instanceMatrix.needsUpdate=true;
  city.add(riverLampPoles,riverLampHeads);
  const benchWood=flat(0x76563b), benchMetal=flat(0x444b4b);
  const benchSeats=new THREE.InstancedMesh(new THREE.BoxGeometry(1.65,.13,.48),benchWood,riverBenchSpots.length);
  const benchBacks=new THREE.InstancedMesh(new THREE.BoxGeometry(1.65,.62,.12),benchWood,riverBenchSpots.length);
  const benchLegs=new THREE.InstancedMesh(new THREE.BoxGeometry(.12,.48,.42),benchMetal,riverBenchSpots.length*2);
  const benchDummy=new THREE.Object3D();
  riverBenchSpots.forEach(([x,z,yaw],i)=>{
    benchDummy.position.set(x,.58,z);benchDummy.rotation.y=yaw;benchDummy.updateMatrix();benchSeats.setMatrixAt(i,benchDummy.matrix);
    benchDummy.position.set(x,.91,z-.22);benchDummy.rotation.y=yaw;benchDummy.updateMatrix();benchBacks.setMatrixAt(i,benchDummy.matrix);
    for(const side of [-1,1]){
      benchDummy.position.set(x+Math.cos(yaw)*.55*side,.29,z-Math.sin(yaw)*.55*side);
      benchDummy.rotation.y=yaw;benchDummy.updateMatrix();benchLegs.setMatrixAt(i*2+(side>0?1:0),benchDummy.matrix);
    }
  });
  benchSeats.instanceMatrix.needsUpdate=true;benchBacks.instanceMatrix.needsUpdate=true;benchLegs.instanceMatrix.needsUpdate=true;
  city.add(benchSeats,benchBacks,benchLegs);
  const binMat=flat(0x4d6256);
  const riverBins=new THREE.InstancedMesh(new THREE.CylinderGeometry(.28,.32,.85,8),binMat,riverBinSpots.length);
  riverBinSpots.forEach(([x,z],i)=>riverBins.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,.43,z)));
  riverBins.instanceMatrix.needsUpdate=true;city.add(riverBins);

  // Road bridges are generated where mapped road centerlines cross the aligned river.
  // This keeps each deck oriented to its real road segment rather than placing bridges by eye.
  const bridgeConcrete=flat(0x777a78), bridgeAsphalt=asphalt, bridgeWalk=flat(0xb9b5aa);
  const bridgeRail=new THREE.MeshStandardMaterial({color:0x68716f,roughness:.72,metalness:.28});
  const bridgePostGeo=new THREE.BoxGeometry(.16,1.15,.16);
  const bridgePostMat=bridgeRail;
  const crossings=[];
  for(let ri=1;ri<riverGeo.length;ri++){
    const ra=riverGeo[ri-1], rb=riverGeo[ri], rx=rb[0]-ra[0], rz=rb[1]-ra[1];
    const rlen=Math.hypot(rx,rz)||1;
    for(const road of cityRoads) for(let si=1;si<road.p.length;si++){
      const a=road.p[si-1], b=road.p[si], sx=b[0]-a[0], sz=b[1]-a[1];
      const slen=Math.hypot(sx,sz)||1, den=rx*sz-rz*sx;
      if(Math.abs(den)<1e-7) continue;
      const qx=a[0]-ra[0], qz=a[1]-ra[1];
      const t=(qx*sz-qz*sx)/den, u=(qx*rz-qz*rx)/den;
      const dot=(rx*sx+rz*sz)/(rlen*slen);
      if(t<.02||t>.98||u<.02||u>.98||Math.abs(dot)>.94) continue;
      const x=ra[0]+t*rx, z=ra[1]+t*rz;
      if(crossings.some(c=>Math.hypot(c.x-x,c.z-z)<12)) continue;
      const sinCross=Math.sqrt(Math.max(.12,1-dot*dot));
      const span=Math.min(260,98/sinCross+12);
      crossings.push({x,z,road,yaw:Math.atan2(sx,sz),span});
    }
  }
  for(const crossing of crossings){
    const {x,z,road,yaw,span}=crossing, w=road.w;
    const bridge=new THREE.Group();
    bridge.position.set(x,0,z); bridge.rotation.y=yaw; city.add(bridge);
    const slab=new THREE.Mesh(new THREE.BoxGeometry(w+6,.42,span),bridgeConcrete);
    slab.position.y=-.16; slab.castShadow=true; slab.receiveShadow=true; bridge.add(slab);
    const deckGeometry = new THREE.BoxGeometry(w,.12,span);
    const deckUv = deckGeometry.getAttribute('uv');
    for (let ui = 0; ui < deckUv.count; ui++) {
      deckUv.setXY(ui, deckUv.getX(ui) * w * .2, deckUv.getY(ui) * span * .2);
    }
    deckUv.needsUpdate = true;
    const deck=new THREE.Mesh(deckGeometry,bridgeAsphalt);
    deck.position.y=.11; deck.receiveShadow=true; bridge.add(deck);
    if(w>=10){
      const dashGeo=new THREE.BoxGeometry(.18,.025,3), dashMat=flat(0xe1ded5);
      const dashCount=Math.max(1,Math.floor((span-12)/8));
      const dashes=new THREE.InstancedMesh(dashGeo,dashMat,dashCount);
      const dashTransform=new THREE.Object3D();
      for(let i=0;i<dashCount;i++){
        dashTransform.position.set(0,.185,-span/2+6+i*8);
        dashTransform.updateMatrix(); dashes.setMatrixAt(i,dashTransform.matrix);
      }
      dashes.instanceMatrix.needsUpdate=true; bridge.add(dashes);
    }
    if(w>=11){
      const cycleLaneMat=flat(0x66865c), cycleEdgeMat=flat(0xe7e7d8);
      for(const side of [-1,1]){
        const lane=new THREE.Mesh(new THREE.BoxGeometry(1.15,.035,span),cycleLaneMat);
        lane.position.set(side*(w/2-.62),.19,0);bridge.add(lane);
        const edge=new THREE.Mesh(new THREE.BoxGeometry(.09,.025,span),cycleEdgeMat);
        edge.position.set(side*(w/2-1.24),.215,0);bridge.add(edge);
      }
    }
    for(const side of [-1,1]){
      const walk=new THREE.Mesh(new THREE.BoxGeometry(1.8,.12,span),bridgeWalk);
      walk.position.set(side*(w/2+1.4),.11,0); walk.receiveShadow=true; bridge.add(walk);
      // Vehicle-containment parapet separates the carriageway from the footway.
      // Its position is outside the mapped road width; no traffic lanes are narrowed.
      const vehicleParapet=new THREE.Mesh(
        new THREE.BoxGeometry(.34,.82,span),
        bridgeConcrete
      );
      vehicleParapet.position.set(side*(w/2+.30),.52,0);
      vehicleParapet.castShadow=true;
      vehicleParapet.receiveShadow=true;
      bridge.add(vehicleParapet);
      const parapetCap=new THREE.Mesh(
        new THREE.BoxGeometry(.38,.12,span),
        bridgeRail
      );
      parapetCap.position.set(side*(w/2+.30),.99,0);
      bridge.add(parapetCap);
      // Reflective road-facing markers improve bridge-edge visibility at night.
      const markerCount=Math.max(2,Math.ceil(span/10)+1);
      const markerMat=new THREE.MeshStandardMaterial({
        color:0xffd27a,emissive:0x8a4c12,emissiveIntensity:.35,
        roughness:.42,metalness:.05
      });
      const markers=new THREE.InstancedMesh(
        new THREE.BoxGeometry(.07,.22,.48),markerMat,markerCount
      );
      const markerDummy=new THREE.Object3D();
      for(let mi=0;mi<markerCount;mi++){
        markerDummy.position.set(
          side*(w/2+.115),.66,-span/2+mi*(span/(markerCount-1))
        );
        markerDummy.updateMatrix();
        markers.setMatrixAt(mi,markerDummy.matrix);
      }
      markers.instanceMatrix.needsUpdate=true;
      bridge.add(markers);
      const railX=side*(w/2+2.35);
      for(const y of [.72,1.22]){
        const rail=new THREE.Mesh(new THREE.BoxGeometry(.14,.14,span),bridgeRail);
        rail.position.set(railX,y,0); bridge.add(rail);
      }
      const count=Math.ceil(span/8)+1, posts=new THREE.InstancedMesh(bridgePostGeo,bridgePostMat,count);
      const dummy=new THREE.Object3D();
      for(let i=0;i<count;i++){
        dummy.position.set(railX,.72,-span/2+i*(span/(count-1)));
        dummy.updateMatrix(); posts.setMatrixAt(i,dummy.matrix);
      }
      posts.instanceMatrix.needsUpdate=true; bridge.add(posts);
      const pier=new THREE.Mesh(new THREE.BoxGeometry(1.1,.9,1.1),bridgeConcrete);
      pier.position.set(side*(w/2+1.2),-.34,span/2-5); pier.castShadow=true; bridge.add(pier);
      const pier2=pier.clone(); pier2.position.z=-span/2+5; bridge.add(pier2);
    }
    for(const side of [-1,1]){
      const girder=new THREE.Mesh(new THREE.BoxGeometry(.45,.5,span-4),bridgeConcrete);
      girder.position.set(side*(w/2-.6),-.37,0); bridge.add(girder);
    }
  }

  // Roads: a quad per segment plus a disc at every node so that bends and crossings close up
  function ribbon(extra, y, color, minWidth = 0) {
    const pos = [];
    for (const road of cityRoads) {
      if (road.w < minWidth) continue;
      const half = road.w / 2 + extra;
      road.p.forEach(([x, z], i) => {
        for (let k = 0; k < 10; k++) {
          const a = k * Math.PI / 5, b = (k + 1) * Math.PI / 5;
          pos.push(x, y, z, x + Math.cos(a) * half, y, z + Math.sin(a) * half, x + Math.cos(b) * half, y, z + Math.sin(b) * half);
        }
        if (!i) return;
        const [px, pz] = road.p[i - 1], len = Math.hypot(x - px, z - pz) || 1;
        const sx = -(z - pz) / len * half, sz = (x - px) / len * half;
        pos.push(px + sx, y, pz + sz, x + sx, y, z + sz, x - sx, y, z - sz, px + sx, y, pz + sz, x - sx, y, z - sz, px - sx, y, pz - sz);
      });
    }
    add(geometry(pos), color === 0x34373c ? asphalt : flat(color));
  }
  // Raised pedestrian promenades along the wider avenues, kept as one lightweight mesh.
  ribbon(5.5, .018, 0xb8b4a8, 9);
  ribbon(0, .05, 0x34373c);

  // Continuous pedestrian sidewalks on the narrower mapped streets.
  // Major avenues already receive their wider promenade ribbon above.
  const localSidewalks = [], localCurbs = [];
  const pushQuad = (out, a, b, c, d, y) => {
    out.push(a[0],y,a[1], b[0],y,b[1], c[0],y,c[1],
      a[0],y,a[1], c[0],y,c[1], d[0],y,d[1]);
  };
  for (const road of cityRoads) if (road.w < 9) {
    for (let i = 1; i < road.p.length; i++) {
      const [ax,az] = road.p[i-1], [bx,bz] = road.p[i];
      const dx = bx-ax, dz = bz-az, len = Math.hypot(dx,dz);
      if (len < 2) continue;
      const nx = -dz/len, nz = dx/len, edge = road.w/2 + .35, outer = edge + 2.0;
      for (const side of [-1,1]) {
        const at = (x,z,off) => [x + nx*off*side, z + nz*off*side];
        const a=at(ax,az,edge), b=at(bx,bz,edge), c=at(bx,bz,outer), d=at(ax,az,outer);
        pushQuad(localSidewalks,a,b,c,d,.025);
        const ca=at(ax,az,edge-.12), cb=at(bx,bz,edge-.12);
        pushQuad(localCurbs,ca,a,b,cb,.075);
      }
    }
  }
  add(geometry(localSidewalks), flat(0xb8b4a8));
  add(geometry(localCurbs), flat(0xd5d0c4));

  const dashes = [];
  for (const road of cityRoads) if (road.w > 9) for (let i = 1; i < road.p.length; i++) {
    const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    for (let d = 2; d + 3 < len; d += 8) for (const [u, v] of [[d, -.09], [d + 3, -.09], [d + 3, .09], [d, -.09], [d + 3, .09], [d, .09]])
      dashes.push(ax + dx * u - dz * v, .08, az + dz * u + dx * v);
  }
  add(geometry(dashes), flat(0xf0e6c9));

  // Authentic bilingual street-name signs are positioned from the imported OSM road geometry.
  // One sign is placed on the longest mapped segment of each principal central-city street.
  // Generate signs from every named street with a sufficiently long mapped segment,
  // rather than limiting wayfinding to a short hand-maintained list.
  const principalStreetNames = [...new Set(cityRoads.map(road => road.n).filter(Boolean))]
    .filter(streetName => cityRoads.some(road =>
      road.n === streetName && road.p.slice(1).some((point, index) =>
        Math.hypot(point[0] - road.p[index][0], point[1] - road.p[index][1]) > 75
      )
    ));
  const streetSignMetal=flat(0x46504c);
  for(const streetName of principalStreetNames){
    let chosen=null;
    for(const road of cityRoads) if(road.n===streetName){
      for(let i=1;i<road.p.length;i++){
        const a=road.p[i-1],b=road.p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len>75&&(!chosen||len>chosen.len)) chosen={road,a,b,len};
      }
    }
    if(!chosen) continue;
    const {road,a,b,len}=chosen,dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
    const nx=-dz,nz=dx,side=1,x=(a[0]+b[0])*.5+nx*side*(road.w/2+2.4),z=(a[1]+b[1])*.5+nz*side*(road.w/2+2.4);
    const sign=new THREE.Group();sign.position.set(x,0,z);sign.rotation.y=Math.atan2(dx,-dz);city.add(sign);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,2.8,7),streetSignMetal);pole.position.set(0,1.4,0);pole.castShadow=true;sign.add(pole);
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=192;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#174b36';ctx.fillRect(0,0,768,192);
    ctx.strokeStyle='#d8e8dc';ctx.lineWidth=8;ctx.strokeRect(7,7,754,178);
    ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 43px sans-serif';ctx.fillText(streetName,384,77,710);
    ctx.fillStyle='#d6eadb';ctx.font='bold 27px sans-serif';ctx.fillText('ДУШАНБЕ  •  DUSHANBE',384,142);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const board=new THREE.Mesh(new THREE.BoxGeometry(5.8,1.45,.16),streetSignMetal);board.position.set(0,2.55,0);board.castShadow=true;sign.add(board);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(5.55,1.22),new THREE.MeshBasicMaterial({map:texture}));
    face.position.set(0,2.55,.086);sign.add(face);
  }

  // Dedicated curbside bus-priority lanes on the mapped Ismoili Somoni Avenue corridor.
  // The lanes stay inside the existing 11 m carriageway, matching the ADB pilot concept.
  const busLaneSurface = [], busLaneEdges = [], busLaneArrows = [];
  for (const road of cityRoads) if (road.n.includes('Исмоили Сомонӣ') && road.w >= 10) {
    for (let i = 1; i < road.p.length; i++) {
      const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i];
      const dx0 = bx - ax, dz0 = bz - az, len = Math.hypot(dx0, dz0);
      if (len < 12) continue;
      const dx = dx0 / len, dz = dz0 / len, nx = -dz, nz = dx;
      const start = 3.5, end = len - 3.5;
      for (const side of [-1, 1]) {
        const center = side * (road.w / 2 - 1.45);
        const outer = center + side * 1.3, inner = center - side * 1.3;
        const point = (distance, offset) => [ax + dx * distance + nx * offset, az + dz * distance + nz * offset];
        const a = point(start, outer), b = point(end, outer), c = point(end, inner), d = point(start, inner);
        busLaneSurface.push(a[0],.095,a[1],b[0],.095,b[1],c[0],.095,c[1],
          a[0],.095,a[1],c[0],.095,c[1],d[0],.095,d[1]);
        // Dashed inner boundary separates buses from general traffic.
        const boundary = side * (road.w / 2 - 2.75);
        for (let distance = start + 2; distance + 4 < end; distance += 10) {
          const p1 = point(distance, boundary), p2 = point(distance + 4, boundary);
          const half = .075;
          busLaneEdges.push(p1[0]-nx*half,.11,p1[1]-nz*half,p2[0]-nx*half,.11,p2[1]-nz*half,p2[0]+nx*half,.11,p2[1]+nz*half,
            p1[0]-nx*half,.11,p1[1]-nz*half,p2[0]+nx*half,.11,p2[1]+nz*half,p1[0]+nx*half,.11,p1[1]+nz*half);
        }
        // Directional arrows repeat along the bus lane; opposing lanes point opposite ways.
        for (let distance = 28; distance < end - start - 8; distance += 52) {
          const centerPoint = point(start + distance, center);
          const forward = side < 0 ? 1 : -1, fx = dx * forward, fz = dz * forward;
          const tip = [centerPoint[0] + fx * 1.55, centerPoint[1] + fz * 1.55];
          const base = [centerPoint[0] - fx * .95, centerPoint[1] - fz * .95];
          const left = [base[0] - nx * .85, base[1] - nz * .85], right = [base[0] + nx * .85, base[1] + nz * .85];
          busLaneArrows.push(tip[0],.12,tip[1],left[0],.12,left[1],right[0],.12,right[1]);
        }
      }
    }
  }
  add(geometry(busLaneSurface), flat(0x37634f));
  add(geometry(busLaneEdges), flat(0xe8e6d9));
  add(geometry(busLaneArrows), flat(0xf3f0df));

  // Updated EcoMobility bus stops along the Ismoili Somoni corridor.
  // Each shelter sits beyond the curb, with a roof, glass screen, bench and route marker.
  const stopMetal = flat(0x34434a), stopGlass = new THREE.MeshStandardMaterial({color:0x8fb7bd,roughness:.28,metalness:.12,transparent:true,opacity:.48});
  const stopRoof = flat(0x28794b), stopBench = flat(0x806b50), stopPlatform = flat(0xb8b8ad), busStopPoints = [];
  const stopBox = (parent,w,h,d,mat,x,y,z) => { const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);parent.add(o);return o; };
  const stopPole = new THREE.CylinderGeometry(.055,.07,2.5,6);
  // Shared tactile-paving texture for the accessible boarding edge.
  const tactileCanvas=document.createElement('canvas');tactileCanvas.width=128;tactileCanvas.height=128;
  const tactileCtx=tactileCanvas.getContext('2d');tactileCtx.fillStyle='#d4b34e';tactileCtx.fillRect(0,0,128,128);
  tactileCtx.fillStyle='#f2d36c';
  for(let ty=12;ty<128;ty+=28)for(let tx=12;tx<128;tx+=28){tactileCtx.beginPath();tactileCtx.arc(tx,ty,5,0,Math.PI*2);tactileCtx.fill();}
  const tactileTexture=new THREE.CanvasTexture(tactileCanvas);tactileTexture.colorSpace=THREE.SRGBColorSpace;
  const tactileMaterial=new THREE.MeshBasicMaterial({map:tactileTexture});
  // Shared electronic timetable screen: route numbers and estimated arrival in minutes.
  const timetableCanvas=document.createElement('canvas');timetableCanvas.width=384;timetableCanvas.height=256;
  const timetableCtx=timetableCanvas.getContext('2d');
  timetableCtx.fillStyle='#10251d';timetableCtx.fillRect(0,0,384,256);
  timetableCtx.fillStyle='#79d69a';timetableCtx.font='bold 28px sans-serif';timetableCtx.fillText('МАРШРУТЫ',22,38);
  timetableCtx.fillStyle='#ffffff';timetableCtx.font='bold 54px sans-serif';timetableCtx.fillText('8  ·  18  ·  51',22,112);
  timetableCtx.fillStyle='#a9c7b5';timetableCtx.font='24px sans-serif';timetableCtx.fillText('ПО РАСПИСАНИЮ',22,164);
  timetableCtx.fillText('ДУШАНБЕ',22,220);
  const timetableTexture=new THREE.CanvasTexture(timetableCanvas);timetableTexture.colorSpace=THREE.SRGBColorSpace;
  const timetableMaterial=new THREE.MeshBasicMaterial({map:timetableTexture});
  // Physical stop-pole sign, sharing the route information without inventing live ETAs.
  const stopSignCanvas=document.createElement('canvas');stopSignCanvas.width=192;stopSignCanvas.height=224;
  const stopSignCtx=stopSignCanvas.getContext('2d');stopSignCtx.fillStyle='#17623e';stopSignCtx.fillRect(0,0,192,224);
  stopSignCtx.strokeStyle='#f2f0df';stopSignCtx.lineWidth=8;stopSignCtx.strokeRect(8,8,176,208);
  stopSignCtx.fillStyle='#ffffff';stopSignCtx.textAlign='center';stopSignCtx.font='bold 26px sans-serif';
  stopSignCtx.fillText('АВТОБУС',96,48);stopSignCtx.font='bold 46px sans-serif';stopSignCtx.fillText('8 · 18',96,112);
  stopSignCtx.font='bold 38px sans-serif';stopSignCtx.fillText('51',96,164);
  const stopSignTexture=new THREE.CanvasTexture(stopSignCanvas);stopSignTexture.colorSpace=THREE.SRGBColorSpace;
  const stopSignMaterial=new THREE.MeshBasicMaterial({map:stopSignTexture});
  const passengerMaterials=[flat(0x355b83),flat(0x8b6048),flat(0x54704d),flat(0x6b526f)];
  const passengerSkin=flat(0xb98261), passengerDark=flat(0x292d32);
  const addPassenger=(parent,x,z,index)=>{
    const person=new THREE.Group();person.position.set(x,0,z);parent.add(person);
    const shirt=passengerMaterials[index%passengerMaterials.length];
    const torso=new THREE.Mesh(new THREE.CylinderGeometry(.2,.25,.78,7),shirt);torso.position.y=1.02;person.add(torso);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.17,8,6),passengerSkin);head.position.y=1.58;person.add(head);
    for(const side of [-1,1]){
      const leg=new THREE.Mesh(new THREE.CylinderGeometry(.075,.085,.52,6),passengerDark);leg.position.set(side*.105,.38,0);person.add(leg);
      const arm=new THREE.Mesh(new THREE.CylinderGeometry(.055,.07,.58,6),shirt);arm.position.set(side*.25,1.04,0);arm.rotation.z=side*.12;person.add(arm);
    }
    person.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  };
  for (const road of cityRoads) if (road.n.includes('Исмоили Сомонӣ') && road.w >= 10) {
    let travelled = 85, segmentStart = 0;
    for (let i=1;i<road.p.length;i++) {
      const [ax,az]=road.p[i-1], [bx,bz]=road.p[i], dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      if(len<1) continue;
      while(segmentStart+len>=travelled) {
        const t=(travelled-segmentStart)/len, px=ax+dx*t, pz=az+dz*t;
        const nx=-dz/len,nz=dx/len;
        for(const side of [-1,1]) {
          const x=px+nx*side*(road.w/2+3.0), z=pz+nz*side*(road.w/2+3.0);
          const shelter=new THREE.Group(); shelter.position.set(x,0,z); shelter.rotation.y=Math.atan2(dx,-dz); city.add(shelter);
          // Raised boarding island remains on the sidewalk side of the existing curb.
          // It adds no carriageway width and does not alter vehicle lanes or collision paths.
          stopBox(shelter,5.7,.16,3.7,stopPlatform,0,.08,-.08);
          const tactile=stopBox(shelter,5.25,.025,.34,tactileMaterial,0,.175,1.42);
          tactile.material=tactileMaterial;
          // Shallow access ramps connect both ends of the raised platform to sidewalk level.
          for(const end of [-1,1]){
            const ramp=stopBox(shelter,1.25,.10,1.55,stopPlatform,end*3.42,.035,-.08);
            ramp.rotation.z=end*.055;
          }
          // Small raised boarding-edge marker, kept flush with the platform surface.
          stopBox(shelter,5.25,.025,.07,flat(0xe5c65e),0,.18,1.18);
          for(const sx of [-1.8,1.8]) {
            const post=new THREE.Mesh(stopPole,stopMetal);post.position.set(sx,1.25,0);shelter.add(post);
          }
          stopBox(shelter,4.2,.16,1.45,stopRoof,0,2.55,0);
          stopBox(shelter,3.65,1.45,.07,stopGlass,0,1.25,.62);
          stopBox(shelter,2.5,.12,.48,stopBench,0,.58,-.18);
          stopBox(shelter,.55,.8,.12,stopMetal,-2.15,1.45,-.2);
          stopBox(shelter,.38,.42,.04,stopRoof,-2.15,1.72,-.275);
          const poleSign=new THREE.Mesh(new THREE.PlaneGeometry(.32,.37),stopSignMaterial);
          poleSign.position.set(-2.15,1.72,-.301);shelter.add(poleSign);
          stopBox(shelter,1.02,.82,.12,stopMetal,2.12,1.92,-.2);
          const screen=new THREE.Mesh(new THREE.PlaneGeometry(.88,.62),timetableMaterial);
          screen.position.set(2.12,1.94,-.267);shelter.add(screen);
          // Two low-poly waiting passengers, positioned outside the boarding side.
          addPassenger(shelter,-.72,-1.18,Math.floor(travelled/170));
          addPassenger(shelter,.55,-1.22,Math.floor(travelled/170)+1);
          // The traffic lane is offset to the same side as this boarding platform.
          // Store a road-aligned target so buses stop beside the curb, not at the shelter centre.
          if (side === 1) {
            const busLane = road.w / 2 - 1.45;
            busStopPoints.push({
              x, z, road,
              laneX: px - dz / len * busLane,
              laneZ: pz + dx / len * busLane,
              segmentIndex: i - 1
            });
          }
        }
        travelled += 170;
      }
      segmentStart += len;
    }
  }

  // Provisional Bus 8 terminal concept. It is currently attached to the end
  // of the locally mapped Ismoili Somoni-named road segment for scene continuity.
  // A geospatial QA check found that this local road endpoint does NOT align
  // with the ADB schematic's eastern terminal coordinate in Sino District.
  // Keep this as an explicitly unverified placeholder until the corridor road
  // network is corrected; do not treat this placement as real-world geolocation.
  const bus8Terminal = new THREE.Group();
  bus8Terminal.position.set(-431.5, 0, -818);
  city.add(bus8Terminal);
  const terminalConcrete = flat(0xb9b8ad), terminalGreen = flat(0x17623e);
  stopBox(bus8Terminal, 12.5, .16, 9.2, terminalConcrete, 0, .08, 0);
  // Canopy and supports form a sheltered waiting area without extending into the road.
  for (const x of [-5.35, 5.35]) for (const z of [-3.55, 3.55]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.16, 3.05, .16), stopMetal);
    post.position.set(x, 1.6, z); bus8Terminal.add(post);
  }
  stopBox(bus8Terminal, 12.1, .22, 8.5, terminalGreen, 0, 3.18, 0);
  stopBox(bus8Terminal, 11.4, .08, .12, flat(0xe8e3ce), 0, 3.31, 4.1);
  // Back wall and seating are kept open toward the avenue for clear passenger access.
  stopBox(bus8Terminal, 10.8, 1.65, .16, stopGlass, 0, 1.0, -3.72);
  stopBox(bus8Terminal, 4.2, .14, .55, stopBench, -2.5, .62, -2.65);
  stopBox(bus8Terminal, 4.2, .14, .55, stopBench, 2.5, .62, -2.65);
  const terminalSignCanvas = document.createElement('canvas');
  terminalSignCanvas.width = 768; terminalSignCanvas.height = 256;
  const terminalSignCtx = terminalSignCanvas.getContext('2d');
  terminalSignCtx.fillStyle = '#145b3a'; terminalSignCtx.fillRect(0, 0, 768, 256);
  terminalSignCtx.strokeStyle = '#f2f0df'; terminalSignCtx.lineWidth = 10;
  terminalSignCtx.strokeRect(9, 9, 750, 238);
  terminalSignCtx.fillStyle = '#ffffff'; terminalSignCtx.textAlign = 'center';
  terminalSignCtx.font = 'bold 58px sans-serif'; terminalSignCtx.fillText('АВТОБУС № 8', 384, 94);
  terminalSignCtx.font = 'bold 42px sans-serif'; terminalSignCtx.fillText('КОНЕЧНАЯ • СИНО', 384, 174);
  terminalSignCtx.font = '26px sans-serif'; terminalSignCtx.fillText('ДУШАНБЕ', 384, 218);
  const terminalSignTexture = new THREE.CanvasTexture(terminalSignCanvas);
  terminalSignTexture.colorSpace = THREE.SRGBColorSpace;
  const terminalSign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.8), new THREE.MeshBasicMaterial({map:terminalSignTexture}));
  terminalSign.position.set(6.12, 2.15, 0); terminalSign.rotation.y = Math.PI/2; bus8Terminal.add(terminalSign);
  const terminalInfoCanvas = document.createElement('canvas');
  terminalInfoCanvas.width = 384; terminalInfoCanvas.height = 256;
  const terminalInfoCtx = terminalInfoCanvas.getContext('2d');
  terminalInfoCtx.fillStyle = '#10251d'; terminalInfoCtx.fillRect(0, 0, 384, 256);
  terminalInfoCtx.fillStyle = '#79d69a'; terminalInfoCtx.font = 'bold 30px sans-serif';
  terminalInfoCtx.fillText('КОНЕЧНАЯ', 22, 52);
  terminalInfoCtx.fillStyle = '#ffffff'; terminalInfoCtx.font = 'bold 42px sans-serif';
  terminalInfoCtx.fillText('МАРШРУТ № 8', 22, 122);
  terminalInfoCtx.fillStyle = '#a9c7b5'; terminalInfoCtx.font = '24px sans-serif';
  terminalInfoCtx.fillText('ПО РАСПИСАНИЮ', 22, 188);
  const terminalInfoTexture = new THREE.CanvasTexture(terminalInfoCanvas);
  terminalInfoTexture.colorSpace = THREE.SRGBColorSpace;
  const terminalInfo = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.1), new THREE.MeshBasicMaterial({map:terminalInfoTexture}));
  terminalInfo.position.set(5.02, 1.95, 1.15); terminalInfo.rotation.y = Math.PI/2; bus8Terminal.add(terminalInfo);
  // Step-free pedestrian link from the terminal platform to the existing sidewalk.
  // The link stays on the west side of the mapped avenue and does not cross the carriageway.
  stopBox(bus8Terminal, 2.15, .07, 7.1, terminalConcrete, 7.35, .035, 0);
  stopBox(bus8Terminal, 1.55, .025, 6.6, tactileMaterial, 7.35, .085, 0);
  for (const z of [-3.0, 3.0]) {
    const pathLight = new THREE.Group();
    pathLight.position.set(8.75, 0, z);
    bus8Terminal.add(pathLight);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, 2.55, 6), stopMetal);
    mast.position.y = 1.275; pathLight.add(mast);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.32, .12, .22),
      new THREE.MeshStandardMaterial({color:0xffedb0,emissive:0xffd477,emissiveIntensity:.7}));
    lamp.position.set(0, 2.52, 0); pathLight.add(lamp);
  }
  // A small waste bin and passenger silhouettes complete the waiting forecourt.
  const terminalBin = new THREE.Mesh(new THREE.BoxGeometry(.42, .72, .42), stopMetal);
  terminalBin.position.set(4.8, .36, -2.9); bus8Terminal.add(terminalBin);
  addPassenger(bus8Terminal, -4.1, 1.45, 1);
  addPassenger(bus8Terminal, 3.6, 1.4, 2);

  // Zebra crossings and stop bars at mapped major-road junctions.
  // Geometry is batched into two meshes to keep draw calls low on mobile.
  const keyPoint = p => Math.round(p[0]) + ':' + Math.round(p[1]);
  const junctions = new Map();
  for (const road of trafficRoads) if (road.w >= 8) {
    for (const end of [0, road.p.length - 1]) {
      const p = road.p[end], k = keyPoint(p);
      if (!junctions.has(k)) junctions.set(k, { p, arms: [] });
      const other = road.p[end === 0 ? 1 : end - 1];
      const dx = p[0] - other[0], dz = p[1] - other[1], len = Math.hypot(dx, dz) || 1;
      junctions.get(k).arms.push({ dx: dx / len, dz: dz / len, width: road.w });
    }
  }
  const zebra = [], stopBars = [];
  for (const { p, arms } of junctions.values()) if (arms.length >= 2) {
    for (const arm of arms) {
      const { dx, dz, width } = arm, nx = -dz, nz = dx;
      const cx = p[0] - dx * 5.2, cz = p[1] - dz * 5.2;
      for (let stripe = -2; stripe <= 2; stripe++) {
        const along = stripe * 1.25, half = width * .39;
        const x = cx + dx * along, z = cz + dz * along;
        const lx = x - nx * half, lz = z - nz * half, rx = x + nx * half, rz = z + nz * half;
        zebra.push(lx, .085, lz, rx, .085, rz, rx + dx * .42, .085, rz + dz * .42,
          lx, .085, lz, rx + dx * .42, .085, rz + dz * .42, lx + dx * .42, .085, lz + dz * .42);
      }
      const sx = p[0] - dx * 2.1, sz = p[1] - dz * 2.1, half = width * .43;
      const lx = sx - nx * half, lz = sz - nz * half, rx = sx + nx * half, rz = sz + nz * half;
      stopBars.push(lx, .09, lz, rx, .09, rz, rx + dx * .22, .09, rz + dz * .22,
        lx, .09, lz, rx + dx * .22, .09, rz + dz * .22, lx + dx * .22, .09, lz + dz * .22);
    }
  }
  const crossingMat = new THREE.MeshStandardMaterial({ color: 0xf4f0df, roughness: .9, side: THREE.DoubleSide });
  add(geometry(zebra), crossingMat);
  add(geometry(stopBars), flat(0xe0d8c4));

  // Small waiting pedestrians at major marked junctions.
  // Instanced low-poly figures add human scale without a per-person draw-call cost.
  const waitingPedestrians = [];
  for (const { p, arms } of junctions.values()) {
    if (arms.length < 2) continue;
    for (const arm of arms) {
      if (arm.width < 10) continue;
      const { dx, dz, width } = arm, nx = -dz, nz = dx;
      for (const side of [-1, 1]) {
        waitingPedestrians.push({
          x: p[0] - dx * 10.5 + nx * side * (width / 2 + 3.1),
          z: p[1] - dz * 10.5 + nz * side * (width / 2 + 3.1),
          yaw: Math.atan2(dx, dz)
        });
      }
    }
  }
  const pedestrianBodyMat = flat(0x344b5c);
  const pedestrianLegMat = flat(0x252b32);
  const pedestrianHeadMat = flat(0xc99470);
  const pedestrianBodies = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.22, .3, 1.05, 7), pedestrianBodyMat, waitingPedestrians.length
  );
  const pedestrianHeads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(.19, 8, 6), pedestrianHeadMat, waitingPedestrians.length
  );
  const pedestrianLegs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.13, .55, .16), pedestrianLegMat, waitingPedestrians.length * 2
  );
  const pedestrianDummy = new THREE.Object3D();
  waitingPedestrians.forEach(({ x, z, yaw }, i) => {
    pedestrianDummy.position.set(x, 1.08, z);
    pedestrianDummy.rotation.set(0, yaw, 0);
    pedestrianDummy.updateMatrix();
    pedestrianBodies.setMatrixAt(i, pedestrianDummy.matrix);
    pedestrianDummy.position.set(x, 1.76, z);
    pedestrianDummy.updateMatrix();
    pedestrianHeads.setMatrixAt(i, pedestrianDummy.matrix);
    for (let side = -1; side <= 1; side += 2) {
      pedestrianDummy.position.set(x + Math.cos(yaw) * .13 * side, .31, z - Math.sin(yaw) * .13 * side);
      pedestrianDummy.rotation.set(0, yaw, 0);
      pedestrianDummy.updateMatrix();
      pedestrianLegs.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), pedestrianDummy.matrix);
    }
  });
  pedestrianBodies.instanceMatrix.needsUpdate = true;
  pedestrianHeads.instanceMatrix.needsUpdate = true;
  pedestrianLegs.instanceMatrix.needsUpdate = true;
  city.add(pedestrianBodies, pedestrianHeads, pedestrianLegs);
  // Subtle idle motion keeps waiting pedestrians alive without extra draw calls.
  const pedestrianClock = { value: 0 };
  const updateWaitingPedestrians = dt => {
    if (!waitingPedestrians.length || dt <= 0) return;
    pedestrianClock.value += dt * 0.035;
    waitingPedestrians.forEach(({ x, z, yaw }, i) => {
      const phase = pedestrianClock.value + i * 1.73;
      const sway = Math.sin(phase * 1.7) * 0.045;
      const nod = Math.sin(phase * 1.15) * 0.025;
      pedestrianDummy.position.set(x, 1.08, z);
      pedestrianDummy.rotation.set(0, yaw + sway, 0);
      pedestrianDummy.updateMatrix();
      pedestrianBodies.setMatrixAt(i, pedestrianDummy.matrix);
      pedestrianDummy.position.set(x, 1.76 + nod, z);
      pedestrianDummy.rotation.set(0, yaw + sway * 1.35, 0);
      pedestrianDummy.updateMatrix();
      pedestrianHeads.setMatrixAt(i, pedestrianDummy.matrix);
      for (let side = -1; side <= 1; side += 2) {
        const leg = i * 2 + (side > 0 ? 1 : 0);
        pedestrianDummy.position.set(
          x + Math.cos(yaw) * .13 * side,
          .31,
          z - Math.sin(yaw) * .13 * side
        );
        pedestrianDummy.rotation.set(Math.sin(phase + (side > 0 ? Math.PI : 0)) * .025, yaw + sway, 0);
        pedestrianDummy.updateMatrix();
        pedestrianLegs.setMatrixAt(leg, pedestrianDummy.matrix);
      }
    });
    pedestrianBodies.instanceMatrix.needsUpdate = true;
    pedestrianHeads.instanceMatrix.needsUpdate = true;
    pedestrianLegs.instanceMatrix.needsUpdate = true;
  };

  // LED pedestrian-crossing projectors on roadside cantilever masts.
  // Dushanbe's October 2026 transport update describes illuminated crossings
  // made with LED projectors mounted on dedicated roadside supports.
  // Keep the equipment outside the carriageway and batch it for mobile rendering.
  const crossingProjectors = [];
  for (const { p, arms } of junctions.values()) if (arms.length >= 2) {
    for (const arm of arms) {
      if (arm.width < 10) continue;
      const { dx, dz, width } = arm, nx = -dz, nz = dx;
      const cx = p[0] - dx * 5.2, cz = p[1] - dz * 5.2;
      for (const side of [-1, 1]) {
        const x = cx + nx * side * (width / 2 + 1.0);
        const z = cz + nz * side * (width / 2 + 1.0);
        const inwardX = -nx * side, inwardZ = -nz * side;
        crossingProjectors.push({
          x, z, inwardX, inwardZ,
          yaw: Math.atan2(inwardX, inwardZ)
        });
      }
    }
  }
  if (crossingProjectors.length) {
    const projectorPoleMat = flat(0x465057);
    const projectorHousingMat = flat(0x26323a);
    const projectorLensMat = new THREE.MeshStandardMaterial({
      color: 0xeaf8ff, emissive: 0x9bdfff, emissiveIntensity: 1.15,
      roughness: .35, metalness: .08
    });
    const projectorPoles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(.075, .11, 5.8, 7),
      projectorPoleMat, crossingProjectors.length
    );
    const projectorBrackets = new THREE.InstancedMesh(
      new THREE.BoxGeometry(.12, .12, 1.0),
      projectorPoleMat, crossingProjectors.length
    );
    const projectorHousings = new THREE.InstancedMesh(
      new THREE.BoxGeometry(.66, .3, .5),
      projectorHousingMat, crossingProjectors.length
    );
    const projectorLenses = new THREE.InstancedMesh(
      new THREE.SphereGeometry(.14, 8, 6),
      projectorLensMat, crossingProjectors.length
    );
    const projectorDummy = new THREE.Object3D();
    crossingProjectors.forEach((unit, i) => {
      projectorDummy.position.set(unit.x, 2.9, unit.z);
      projectorDummy.rotation.set(0, 0, 0);
      projectorDummy.updateMatrix();
      projectorPoles.setMatrixAt(i, projectorDummy.matrix);

      projectorDummy.position.set(
        unit.x + unit.inwardX * .48, 5.55,
        unit.z + unit.inwardZ * .48
      );
      projectorDummy.rotation.set(0, unit.yaw, 0);
      projectorDummy.updateMatrix();
      projectorBrackets.setMatrixAt(i, projectorDummy.matrix);

      projectorDummy.position.set(
        unit.x + unit.inwardX * .94, 5.48,
        unit.z + unit.inwardZ * .94
      );
      projectorDummy.rotation.set(0, unit.yaw, 0);
      projectorDummy.updateMatrix();
      projectorHousings.setMatrixAt(i, projectorDummy.matrix);

      projectorDummy.position.set(
        unit.x + unit.inwardX * .94, 5.29,
        unit.z + unit.inwardZ * .94
      );
      projectorDummy.rotation.set(0, unit.yaw, 0);
      projectorDummy.updateMatrix();
      projectorLenses.setMatrixAt(i, projectorDummy.matrix);
    });
    for (const mesh of [projectorPoles, projectorBrackets, projectorHousings, projectorLenses]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      city.add(mesh);
    }
  }

  // Direction arrows on broad junction approaches. These are surface markings,
  // not extra lanes: the existing road width and traffic layout remain unchanged.
  const directionArrowVertices = [];
  const addArrowPolygon = (cx, cz, dx, dz, points) => {
    const nx = -dz, nz = dx;
    const world = points.map(([side, forward]) => [cx + nx * side + dx * forward, cz + nz * side + dz * forward]);
    for (let i = 1; i < world.length - 1; i++) {
      const a = world[0], b = world[i], d = world[i + 1];
      directionArrowVertices.push(a[0], .096, a[1], b[0], .096, b[1], d[0], .096, d[1]);
    }
  };
  const straightArrow = [
    [-.22,-2.1],[.22,-2.1],[.22,.85],[.82,.85],[0,3.1],[-.82,.85],[-.22,.85]
  ];
  const leftArrow = [
    [-.22,-2.1],[.22,-2.1],[.22,-.05],[-1.15,.85],[-.52,1.48],[.48,.48],[-.22,.48]
  ];
  for (const { p, arms } of junctions.values()) if (arms.length >= 2) {
    for (const arm of arms) {
      if (arm.width < 10) continue;
      const { dx, dz, width } = arm, nx = -dz, nz = dx;
      const cx = p[0] - dx * 17, cz = p[1] - dz * 17;
      if (width >= 13) {
        const leftLane = -Math.min(2.8, width * .19);
        addArrowPolygon(cx + nx * leftLane, cz + nz * leftLane, dx, dz, leftArrow);
        const throughLane = Math.min(2.8, width * .19);
        addArrowPolygon(cx + nx * throughLane, cz + nz * throughLane, dx, dz, straightArrow);
      } else {
        addArrowPolygon(cx, cz, dx, dz, straightArrow);
      }
    }
  }
  const directionArrowGeometry = geometry(directionArrowVertices);
  add(directionArrowGeometry, new THREE.MeshStandardMaterial({
    color: 0xf2efe5, roughness: .92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1
  }));

  // Zebra crossings on the approaches to mapped multi-arm junctions.
  // A single instanced mesh keeps the added markings inexpensive on Android.
  const crosswalks = [];
  for (const { p, arms } of junctions.values()) {
    if (arms.length < 3) continue;
    for (const arm of arms) {
      const roadWidth = Math.max(5.5, arm.width - 1.2);
      const yaw = Math.atan2(-arm.dz, arm.dx);
      for (let stripe = 0; stripe < 5; stripe++) {
        const along = 5.2 + stripe * .92;
        crosswalks.push([
          p[0] - arm.dx * along,
          p[1] - arm.dz * along,
          yaw,
          roadWidth
        ]);
      }
    }
  }
  const crosswalkMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.48, .035, 1),
    flat(0xf0eee5),
    crosswalks.length
  );
  const crosswalkDummy = new THREE.Object3D();
  crosswalks.forEach(([px, pz, yaw, width], i) => {
    crosswalkDummy.position.set(px, .095, pz);
    crosswalkDummy.rotation.set(0, yaw, 0);
    crosswalkDummy.scale.set(1, 1, width);
    crosswalkDummy.updateMatrix();
    crosswalkMesh.setMatrixAt(i, crosswalkDummy.matrix);
  });
  crosswalkMesh.instanceMatrix.needsUpdate = true;
  city.add(crosswalkMesh);

  // Compact animated traffic signals at major mapped junctions.
  const signalHeads = [], signalJunctions = [];
  const signalColors = [0xff5148,0xffd45b,0x53ed83], signalDark = [0x551411,0x55400d,0x12451f], signalGlow = [0xff2118,0xffb51b,0x20e65b];
  const signalPoleMat = flat(0x343a40), signalCaseMat = flat(0x171b20);
  for (const { p, arms } of junctions.values()) if (arms.length >= 3) {
    const arm = arms[0], nx = -arm.dz, nz = arm.dx;
    const sx = p[0] - arm.dx * 4.2 + nx * (arm.width / 2 + 1.1);
    const sz = p[1] - arm.dz * 4.2 + nz * (arm.width / 2 + 1.1);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, 5.2, 7), signalPoleMat);
    pole.position.set(sx, 2.6, sz); city.add(pole);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(.72, 1.9, .48), signalCaseMat);
    housing.position.set(sx, 5.35, sz); city.add(housing);
    const lamps = signalColors.map((color, i) => {
      const mat = new THREE.MeshStandardMaterial({color:signalDark[i],emissive:0x000000,roughness:.45});
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), mat);
      lamp.position.set(sx, 5.95 - i * .6, sz + .255); city.add(lamp); return lamp;
    });
    signalHeads.push(lamps);
    // Pedestrian signal mounted beside the vehicle signal.
    const pedestrianCase = new THREE.Mesh(
      new THREE.BoxGeometry(.48,.82,.38), signalCaseMat
    );
    pedestrianCase.position.set(sx + .62, 3.85, sz + .12);
    city.add(pedestrianCase);
    const pedestrianRedMat = new THREE.MeshStandardMaterial({
      color:0x5a1715, emissive:0x000000, roughness:.42
    });
    const pedestrianGreenMat = new THREE.MeshStandardMaterial({
      color:0x164c2a, emissive:0x000000, roughness:.42
    });
    const pedestrianRed = new THREE.Mesh(
      new THREE.SphereGeometry(.13,8,6), pedestrianRedMat
    );
    pedestrianRed.position.set(sx + .62, 4.04, sz + .325);
    const pedestrianGreen = new THREE.Mesh(
      new THREE.SphereGeometry(.13,8,6), pedestrianGreenMat
    );
    pedestrianGreen.position.set(sx + .62, 3.66, sz + .325);
    city.add(pedestrianRed,pedestrianGreen);
    signalJunctions.push({p,arms,lamps,pedestrianLamps:[pedestrianRed,pedestrianGreen]});

    // Overhead signal gantry on wider arterial approaches, matching the
    // suspended traffic lights recently introduced on Dushanbe's main cityRoads.
    if (arm.width >= 10) {
      const gantry = new THREE.Group();
      gantry.position.set(p[0] - arm.dx * 5.8, 0, p[1] - arm.dz * 5.8);
      gantry.rotation.y = Math.atan2(-arm.dx, -arm.dz);
      city.add(gantry);
      const gantryMat = flat(0x465057);
      const postX = arm.width / 2 + 2.0;
      for (const side of [-1, 1]) {
        const support = new THREE.Mesh(new THREE.CylinderGeometry(.11, .16, 6.4, 8), gantryMat);
        support.position.set(side * postX, 3.2, 0);
        support.castShadow = true;
        gantry.add(support);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(.65, .22, .65), gantryMat);
        foot.position.set(side * postX, .11, 0);
        gantry.add(foot);
      }
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(arm.width + 4.0, .22, .24), gantryMat);
      crossbar.position.y = 6.25;
      crossbar.castShadow = true;
      gantry.add(crossbar);
      const overheadCase = new THREE.Mesh(new THREE.BoxGeometry(.82, 2.05, .52), signalCaseMat);
      overheadCase.position.set(0, 5.15, .34);
      gantry.add(overheadCase);
      const overheadLamps = signalColors.map((color, i) => {
        const mat = new THREE.MeshStandardMaterial({color:signalDark[i],emissive:0x000000,roughness:.45});
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(.24, 10, 8), mat);
        lamp.position.set(0, 5.78 - i * .62, .62);
        gantry.add(lamp);
        return lamp;
      });
      signalHeads.push(overheadLamps);
      signalJunctions.push({p,arms,lamps:overheadLamps});
    }
  }
  // Blue pedestrian-crossing signs on the approaches to marked junctions.
  // Instanced meshes keep the additional street furniture inexpensive on mobile.
  const signPosts = [], signBoards = [];
  for (const { p, arms } of junctions.values()) if (arms.length >= 2) {
    const arm = arms[0], nx = -arm.dz, nz = arm.dx;
    const sx = p[0] - arm.dx * 8 + nx * (arm.width / 2 + 2.1);
    const sz = p[1] - arm.dz * 8 + nz * (arm.width / 2 + 2.1);
    signPosts.push([sx, sz, Math.atan2(arm.dx, -arm.dz)]);
    signBoards.push([sx, sz, Math.atan2(arm.dx, -arm.dz)]);
  }
  const signPoleMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.055, .075, 2.8, 6), flat(0x62676b), signPosts.length);
  const signBoardMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.95, .95, .09), flat(0x1768a5), signBoards.length);
  const signIconMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const signIconGeo = new THREE.BufferGeometry();
  signIconGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -.22,-.22,.052, .22,-.22,.052, .08,.08,.052,
    -.22,-.22,.052, .08,.08,.052, -.08,.08,.052,
    -.12,.16,.052, .12,.16,.052, 0,.32,.052
  ],3));
  signIconGeo.computeVertexNormals();
  const signIcons = new THREE.InstancedMesh(signIconGeo, signIconMat, signBoards.length);
  signBoards.forEach(([sx, sz, rot], i) => {
    const matrix = new THREE.Matrix4();
    matrix.makeTranslation(sx, 1.4, sz); signPoleMesh.setMatrixAt(i, matrix);
    matrix.makeRotationY(rot); matrix.setPosition(sx, 2.65, sz); signBoardMesh.setMatrixAt(i, matrix);
    matrix.makeRotationY(rot); matrix.setPosition(sx, 2.65, sz + .055); signIcons.setMatrixAt(i, matrix);
  });
  city.add(signPoleMesh, signBoardMesh, signIcons);

  let signalClock = 0;
  const setSignalHeadPhase = (head, phase) => head.forEach((lamp,i) => {
    const mat=lamp.material, on=i===phase;
    mat.emissive.setHex(on?signalGlow[i]:0x000000);
    mat.color.setHex(on?signalColors[i]:signalDark[i]);
  });
  const setSignalPhase = phase => signalHeads.forEach(head=>setSignalHeadPhase(head,phase));
  setSignalPhase(0);

  // Buildings from their real outlines, one mesh for walls and one for roofs
  const texture = paint => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    paint(canvas.getContext('2d'));
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    return map;
  };
  const cells = draw => { for (let i = 0; i < 16; i++) draw((i % 4) * 64, Math.floor(i / 4) * 64, (i * 7) % 16); };
  const windows = texture(g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    cells((x, y, n) => {
      g.fillStyle = '#cfc8bb'; g.fillRect(x, y + 58, 64, 6);
      g.fillStyle = '#6d6a66'; g.fillRect(x + 13, y + 11, 38, 42);
      g.fillStyle = n % 3 ? '#4b6f86' : '#6f94a8'; g.fillRect(x + 16, y + 14, 32, 36);
      g.fillStyle = '#e8e2d6'; g.fillRect(x + 31, y + 14, 3, 36);
      if (n % 5 === 0) { g.fillStyle = '#8a7f70'; g.fillRect(x + 9, y + 46, 46, 9); }
    });
  });
  const lit = texture(g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    cells((x, y, n) => { if (n % 3 === 0 || n % 7 === 0) { g.fillStyle = n % 2 ? '#ffd58a' : '#ffefc4'; g.fillRect(x + 16, y + 14, 32, 36); } });
  });
  const palette = [0xd9c7a8, 0xd8b7a0, 0xe4dccb, 0xc4cccc, 0xd2bd8f].map(c => new THREE.Color(c));
  const wall = [], uv = [], colors = [], roof = [], roofColors = [], pitchedRoof = [], pitchedRoofColors = [];
  const taggedColor = value => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? new THREE.Color(value) : null;
  const solids = cityBuildings.map(({ h, p, kind, facadeColor, roofColor, roofShape, roofMaterial, facadeMaterial }, n) => {
    // Give OSM-tagged building classes coherent facade palettes while keeping
    // the existing mapped core's varied neutral colors.
    const paletteIndex = ['industrial','warehouse','garage'].includes(kind) ? 3
      : ['commercial','office','retail','hotel'].includes(kind) ? 2
      : kind === 'apartments' ? 0 : n % palette.length;
    const c = taggedColor(facadeColor) || palette[paletteIndex];
    const roofTint = taggedColor(roofColor) || new THREE.Color(
      /metal|sheet|steel/.test(String(roofMaterial || '')) ? 0x68747a
      : /tile|slate|shingle/.test(String(roofMaterial || '')) ? 0x875e4e
      : 0x8d8478
    );
    p.forEach(([x, z], i) => {
      const [a, b] = p[(i + 1) % p.length], u = Math.hypot(a - x, b - z) / 12.8, v = h / 12.8;
      wall.push(x, 0, z, a, 0, b, a, h, b, x, 0, z, a, h, b, x, h, z);
      uv.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v);
      for (let k = 0; k < 6; k++) colors.push(c.r, c.g, c.b);
    });
    const points = p.map(([x, z]) => new THREE.Vector2(x, z));
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    const box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const width = box[1] - box[0], depth = box[3] - box[2];
    const rectangleCorners = [[box[0],box[2]],[box[1],box[2]],[box[1],box[3]],[box[0],box[3]]];
    const isRectangular = p.length === 4 && rectangleCorners.every(corner =>
      p.some(point => Math.hypot(point[0]-corner[0],point[1]-corner[1]) < Math.max(width,depth)*.12));
    if (String(roofShape || '').toLowerCase() === 'gabled' && isRectangular && Math.min(width,depth) > 4) {
      const rise = Math.max(.65, Math.min(2.4, Math.min(width,depth)*.18));
      const pushTri = (a,b,c) => {
        for (const point of [a,b,c]) {
          pitchedRoof.push(point[0],point[1],point[2]);
          pitchedRoofColors.push(roofTint.r,roofTint.g,roofTint.b);
        }
      };
      if (width >= depth) {
        const zMid = (box[2]+box[3])*.5;
        const ridgeA=[box[0],h+rise,zMid], ridgeB=[box[1],h+rise,zMid];
        pushTri([box[0],h,box[2]],[box[1],h,box[2]],ridgeB);
        pushTri([box[0],h,box[2]],ridgeB,ridgeA);
        pushTri([box[0],h,box[3]],ridgeA,ridgeB);
        pushTri([box[0],h,box[3]],ridgeB,[box[1],h,box[3]]);
      } else {
        const xMid = (box[0]+box[1])*.5;
        const ridgeA=[xMid,h+rise,box[2]], ridgeB=[xMid,h+rise,box[3]];
        pushTri([box[0],h,box[2]],ridgeA,ridgeB);
        pushTri([box[0],h,box[2]],ridgeB,[box[0],h,box[3]]);
        pushTri([box[1],h,box[2]],[box[1],h,box[3]],ridgeB);
        pushTri([box[1],h,box[2]],ridgeB,ridgeA);
      }
    } else {
      for (const face of THREE.ShapeUtils.triangulateShape(points, [])) {
        for (const i of face) {
          roof.push(p[i][0], h, p[i][1]);
          roofColors.push(roofTint.r, roofTint.g, roofTint.b);
        }
      }
    }
    return { p, h, kind, roofShape, facadeMaterial, box };
  });
  const walls = new THREE.MeshStandardMaterial({ map: windows, emissiveMap: lit, emissive: 0x000000, vertexColors: true, side: THREE.DoubleSide });
  add(geometry(wall, uv, colors), walls);
  // Shop fronts on the ground floor and a cornice under each roof
  const shops = [], cornice = [];
  for (const { h, p } of cityBuildings) p.forEach(([x, z], i) => {
    const [a, b] = p[(i + 1) % p.length];
    shops.push(x, 0, z, a, 0, b, a, 2.8, b, x, 0, z, a, 2.8, b, x, 2.8, z);
    cornice.push(x, h - .5, z, a, h - .5, b, a, h + .25, b, x, h - .5, z, a, h + .25, b, x, h + .25, z);
  });
  const shopMat = flat(0x2f4a57), corniceMat = flat(0xeee3cc);
  for (const m of [shopMat, corniceMat]) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  add(geometry(shops), shopMat); add(geometry(cornice), corniceMat);
  add(geometry(roof, null, roofColors), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: .04, side: THREE.DoubleSide }));
  add(geometry(pitchedRoof, null, pitchedRoofColors), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: .04, side: THREE.DoubleSide }));

  // Residential OSM footprints receive restrained, low-poly balconies.
  // Instancing keeps the added facade detail inexpensive across thousands
  // of buildings and avoids inventing balconies on industrial/commercial lots.
  const balconyDecks = [], balconyRails = [], balconySupports = [];
  const residentialKinds = new Set(['apartments','residential','house','detached','semidetached_house','terrace','dormitory']);
  for (const { p, h, kind } of solids) {
    if (!residentialKinds.has(String(kind || '').toLowerCase()) || h < 9.5) continue;
    const floorCount = Math.min(5, Math.max(1, Math.floor((h - 1.2) / 3.1)));
    let cx = 0, cz = 0;
    for (const point of p) { cx += point[0]; cz += point[1]; }
    cx /= p.length; cz /= p.length;
    for (let edge = 0; edge < p.length; edge++) {
      const a = p[edge], b = p[(edge + 1) % p.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length < 9) continue;
      const nx = -dz / length, nz = dx / length;
      const mx = (a[0] + b[0]) * .5, mz = (a[1] + b[1]) * .5;
      const outwardSign = (nx * (mx - cx) + nz * (mz - cz)) >= 0 ? 1 : -1;
      const outwardX = nx * outwardSign, outwardZ = nz * outwardSign;
      const yaw = Math.atan2(outwardX, outwardZ);
      const count = Math.min(3, Math.max(1, Math.floor(length / 13)));
      for (let slot = 0; slot < count; slot++) {
        const t = (slot + 1) / (count + 1);
        const x = a[0] + dx * t + outwardX * .48;
        const z = a[1] + dz * t + outwardZ * .48;
        const deckWidth = Math.min(3.0, length / (count + 1) * .62);
        for (let floor = 0; floor < floorCount; floor++) {
          const y = 1.15 + floor * 3.05;
          balconyDecks.push({ x, y, z, yaw, width: deckWidth });
          balconyRails.push({ x: x + outwardX * .39, y: y + .62, z: z + outwardZ * .39, yaw, width: deckWidth });
          balconySupports.push({ x: x - outwardX * .08, y: y - .38, z: z - outwardZ * .08, yaw, width: deckWidth });
        }
      }
    }
  }
  const makeBalconyInstances = (items, geometry, material, rail = false) => {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const dummy = new THREE.Object3D();
    items.forEach((item, index) => {
      dummy.position.set(item.x, item.y, item.z);
      dummy.rotation.set(0, item.yaw, 0);
      dummy.scale.set(item.width / 3, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    city.add(mesh);
  };
  if (balconyDecks.length) {
    makeBalconyInstances(balconyDecks, new THREE.BoxGeometry(3, .16, .95), flat(0xb8b4aa));
    makeBalconyInstances(balconyRails, new THREE.BoxGeometry(3, .72, .07), flat(0x777f83));
    makeBalconyInstances(balconySupports, new THREE.BoxGeometry(3, .10, .10), flat(0x8a8d8d));
  }

  // Low-profile rooftop HVAC units and ventilation caps add depth to the
  // mapped mid-rise blocks while remaining a pair of instanced mobile meshes.
  const roofUnits = [], roofVents = [];
  const footprintContains = (p, x, z) => {
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i], b = p[j];
      if ((a[1] > z) !== (b[1] > z) &&
          x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  };
  for (const { p, h, box } of solids) {
    const width = box[1] - box[0], depth = box[3] - box[2];
    if (width < 18 || depth < 13 || h < 8) continue;
    const cx = (box[0] + box[1]) / 2, cz = (box[2] + box[3]) / 2;
    if (!footprintContains(p, cx, cz)) continue;
    roofUnits.push([cx, h + .55, cz]);
    if (width > 30 && depth > 20) {
      roofVents.push([cx + Math.min(5, width * .16), h + .75, cz - Math.min(4, depth * .14)]);
    }
  }
  const roofUnitMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.8, 1.1, 2.0), flat(0x747b80), roofUnits.length
  );
  const roofVentMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.38, .48, 1.5, 8), flat(0x62696d), roofVents.length
  );
  const roofDummy = new THREE.Object3D();
  roofUnits.forEach(([x, y, z], i) => {
    roofDummy.position.set(x, y, z);
    roofDummy.rotation.y = (i % 4) * Math.PI / 8;
    roofDummy.updateMatrix();
    roofUnitMesh.setMatrixAt(i, roofDummy.matrix);
  });
  roofVents.forEach(([x, y, z], i) => {
    roofDummy.position.set(x, y, z);
    roofDummy.rotation.set(0, (i % 3) * .4, 0);
    roofDummy.updateMatrix();
    roofVentMesh.setMatrixAt(i, roofDummy.matrix);
  });
  roofUnitMesh.instanceMatrix.needsUpdate = true;
  roofVentMesh.instanceMatrix.needsUpdate = true;
  roofUnitMesh.castShadow = roofVentMesh.castShadow = true;
  roofUnitMesh.receiveShadow = roofVentMesh.receiveShadow = true;
  city.add(roofUnitMesh, roofVentMesh);

  // Custom landmarks are excluded from the generic building mesh, but remain
  // solid collision footprints so the player cannot drive through them.
  // Compute the National Library centroid before building collision polygons.
  // The same OSM area-centroid formula is used later by projectOsmRing().
  const libraryProjectedForCollision = OSM_LANDMARKS.library.geometry.map(([lat, lon]) => projectWgs84(lat, lon));
  let libraryTwiceArea = 0, libraryCx = 0, libraryCz = 0;
  for (let i = 0; i < libraryProjectedForCollision.length - 1; i++) {
    const a = libraryProjectedForCollision[i], b = libraryProjectedForCollision[i + 1];
    const cross = a.x * b.z - b.x * a.z;
    libraryTwiceArea += cross;
    libraryCx += (a.x + b.x) * cross;
    libraryCz += (a.z + b.z) * cross;
  }
  const libraryCenter = {
    x: libraryCx / (3 * libraryTwiceArea),
    z: libraryCz / (3 * libraryTwiceArea)
  };

  // The library OSM outline contains a small southern forecourt overlap
  // with Tehran Street; use the actual scaled model envelope for collision
  // while retaining the full mapped outline for its shallow visual plinth.
  const libraryCollisionPolygon = [
    [libraryCenter.x-78,libraryCenter.z-23],
    [libraryCenter.x+78,libraryCenter.z-23],
    [libraryCenter.x+78,libraryCenter.z+23],
    [libraryCenter.x-78,libraryCenter.z+23]
  ];
  const customLandmarkPolygons = [
    nationalMuseumFootprint?.p,
    amphitheaterFootprint?.p,
    hyattFootprint?.p,
    libraryCollisionPolygon,
    ...Object.entries(OSM_LANDMARKS).filter(([key]) => key !== 'library').map(([,landmark]) =>
      landmark.geometry.map(([lat,lon]) => {
        const point = projectWgs84(lat,lon);
        return [point.x,point.z];
      })
    )
  ].filter(p => Array.isArray(p) && p.length >= 3);
  const customLandmarkSolids = customLandmarkPolygons.map(p => ({
    p,
    box: [Math.min(...p.map(q=>q[0])),Math.max(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[1]))]
  }));
  const insideFootprint = (x,z,p) => {
    let inside = false;
    for (let i=0,j=p.length-1;i<p.length;j=i++)
      if ((p[i][1]>z)!==(p[j][1]>z) && x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) inside=!inside;
    return inside;
  };
  const blocked = (x, z) => solids.some(({ p, box }) => {
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return false;
    return insideFootprint(x,z,p);
  }) || customLandmarkSolids.some(({p,box}) => {
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return false;
    return insideFootprint(x,z,p);
  });

  // Original archive foliage billboards along medium and major streets.
  const spots = [];
  const onRoad = (px, pz) => cityRoads.some(r => r.p.some(([bx, bz], i) => {
    if (!i) return false;
    const [ax, az] = r.p[i - 1], dx = bx - ax, dz = bz - az;
    const t = THREE.MathUtils.clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return Math.hypot(px - ax - dx * t, pz - az - dz * t) < r.w / 2 + 2;
  }));
  for (const road of cityRoads) if (road.w >= 8) for (let i = 1; i < road.p.length; i++) {
    const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], len = Math.hypot(bx - ax, bz - az);
    const spacing = road.w >= 12 ? 22 : 30;
    for (let d = 7; d < len; d += spacing) for (const side of [-1, 1]) {
      const off = side * (road.w / 2 + 3.8) / len;
      const px = ax + (bx - ax) * d / len - (bz - az) * off;
      const pz = az + (bz - az) * d / len + (bx - ax) * off;
      if (!blocked(px, pz) && !onRoad(px, pz)) spots.push([px, pz]);
    }
  }
  const treeTexture = new THREE.TextureLoader().load(TREE_BILLBOARD_DATA);
  treeTexture.colorSpace = THREE.SRGBColorSpace;
  treeTexture.anisotropy = 4;
  const treeMaterial = new THREE.MeshStandardMaterial({
    map: treeTexture, alphaTest: .22, side: THREE.DoubleSide,
    roughness: .96, metalness: 0
  });
  const treeGeometry = new THREE.BufferGeometry();
  treeGeometry.setAttribute('position',new THREE.Float32BufferAttribute([
    -.5,0,0, .5,0,0, .5,1,0, -.5,1,0,
    0,0,-.5, 0,0,.5, 0,1,.5, 0,1,-.5
  ],3));
  treeGeometry.setAttribute('uv',new THREE.Float32BufferAttribute([
    0,0, 1,0, 1,1, 0,1,
    0,0, 1,0, 1,1, 0,1
  ],2));
  treeGeometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  treeGeometry.computeVertexNormals();
  const trees = new THREE.InstancedMesh(treeGeometry,treeMaterial,spots.length);
  const treeDummy = new THREE.Object3D();
  spots.forEach(([px,pz],i)=>{
    const scale = 6.6 + (i % 4) * .35;
    treeDummy.position.set(px,0,pz);
    treeDummy.scale.set(scale,scale*1.03,scale);
    treeDummy.rotation.y = (i % 5) * .19;
    treeDummy.updateMatrix();
    trees.setMatrixAt(i,treeDummy.matrix);
  });
  trees.instanceMatrix.needsUpdate = true;
  trees.castShadow = false; trees.receiveShadow = false;
  trees.computeBoundingSphere();
  city.add(trees);

  // Street lamps: poles all day, glowing heads at night
  const posts = [];
  for (const road of cityRoads) if (road.w > 9) for (let i = 1; i < road.p.length; i++) {
    const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], len = Math.hypot(bx - ax, bz - az);
    for (let d = 15; d < len; d += 32) {
      const off = (road.w / 2 + 1.2) / len;
      posts.push([
        ax + (bx - ax) * d / len - (bz - az) * off,
        az + (bz - az) * d / len + (bx - ax) * off,
        Math.atan2(bx - ax, bz - az)
      ]);
    }
  }
  const lampTransform = new THREE.Object3D();
  const instanced = (g, m, y, along = 0) => {
    const o = new THREE.InstancedMesh(g, m, posts.length);
    posts.forEach(([px, pz, yaw], i) => {
      lampTransform.position.set(px + Math.cos(yaw) * along, y, pz - Math.sin(yaw) * along);
      lampTransform.rotation.set(0, yaw, 0);
      lampTransform.updateMatrix();
      o.setMatrixAt(i, lampTransform.matrix);
    });
    o.instanceMatrix.needsUpdate = true;
    o.frustumCulled = false; city.add(o); return o;
  };
  instanced(new THREE.CylinderGeometry(.1, .14, 6, 6), flat(0x3a4045), 3);
  const lampMetal = flat(0x3a4045);
  instanced(new THREE.BoxGeometry(1.35, .12, .12), lampMetal, 5.85, .68);
  const bulb = new THREE.MeshBasicMaterial({ color: 0x9a9890 });
  instanced(new THREE.SphereGeometry(.24, 8, 6), bulb, 5.78, 1.28);

  // Speed-limit signs on the principal avenues (40 km/h urban limit).
  const speedSignTexture = (() => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(64,64,57,0,Math.PI*2); ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = '#d3262e'; ctx.stroke();
    ctx.fillStyle = '#20252a'; ctx.font = 'bold 46px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('40',64,65);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; return map;
  })();
  const speedSignMat = new THREE.MeshBasicMaterial({ map: speedSignTexture, transparent: true, side: THREE.DoubleSide });
  const speedSignGeo = new THREE.PlaneGeometry(1.25,1.25);
  const speedSignPoleGeo = new THREE.CylinderGeometry(.055,.07,2.7,6);
  const speedSignPoleMat = flat(0x62676b);
  const speedSigns = [];
  for (const road of cityRoads) if (road.w >= 11) {
    let distance = 0;
    for (let i = 1; i < road.p.length; i++) {
      const [ax,az] = road.p[i-1], [bx,bz] = road.p[i], len = Math.hypot(bx-ax,bz-az);
      distance += len;
      if (distance < 75 || distance % 150 > len) continue;
      const dx=(bx-ax)/(len||1), dz=(bz-az)/(len||1), side=1;
      const px=(ax+bx)/2-dz*(road.w/2+2.2)*side, pz=(az+bz)/2+dx*(road.w/2+2.2)*side;
      speedSigns.push([px,pz,Math.atan2(dx,-dz)]);
    }
  }
  for (const [sx,sz,rot] of speedSigns) {
    const pole = new THREE.Mesh(speedSignPoleGeo,speedSignPoleMat); pole.position.set(sx,1.35,sz); city.add(pole);
    const sign = new THREE.Mesh(speedSignGeo,speedSignMat); sign.position.set(sx,2.85,sz); sign.rotation.y=rot; city.add(sign);
  }

  // Bilingual street-name signs on the principal mapped avenues.
  // One sign per named street keeps the city readable without excessive draw calls.
  const streetSignNames = new Set();
  const streetSignPostMat = flat(0x59636a);
  for (const road of cityRoads) {
    if (!road.n || road.w < 10 || streetSignNames.has(road.n)) continue;
    let chosen = null;
    for (let i = 1; i < road.p.length; i++) {
      const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 55) { chosen = { ax, az, bx, bz, len }; break; }
    }
    if (!chosen) continue;
    streetSignNames.add(road.n);
    const { ax, az, bx, bz, len } = chosen;
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    const px = (ax + bx) / 2 - dz * (road.w / 2 + 2.8);
    const pz = (az + bz) / 2 + dx * (road.w / 2 + 2.8);
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#17633d'; ctx.fillRect(3, 3, 506, 122);
    ctx.strokeStyle = '#f4f1df'; ctx.lineWidth = 7; ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 31px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = road.n.replace(/^хиёбони /i, '').replace(/^кӯчаи /i, '');
    ctx.fillText(label.length > 25 ? label.slice(0, 24) + '…' : label, 256, 64, 470);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 3.1, 6), streetSignPostMat);
    post.position.set(px, 1.55, pz); city.add(post);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.45), signMat);
    board.position.set(px, 3.0, pz);
    board.rotation.y = Math.atan2(dx, -dz);
    city.add(board);
  }

  // Compact public-transport shelters beside major mapped avenues.
  const stopNames = new Set();
  const shelterMetal = flat(0x39434b);
  const shelterGlass = new THREE.MeshStandardMaterial({ color: 0x9bc6d2, transparent: true, opacity: .38, roughness: .22, metalness: .12 });
  const shelterRoof = flat(0x263b48);
  const shelterBench = flat(0x76583e);
  for (const road of cityRoads) {
    if (!road.n || road.w < 10 || stopNames.has(road.n)) continue;
    let segment = null;
    for (let i = 1; i < road.p.length; i++) {
      const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 95) { segment = { ax, az, bx, bz, len }; break; }
    }
    if (!segment) continue;
    stopNames.add(road.n);
    const { ax, az, bx, bz, len } = segment;
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    const x = (ax + bx) / 2 - dz * (road.w / 2 + 5.2);
    const z = (az + bz) / 2 + dx * (road.w / 2 + 5.2);
    const shelter = new THREE.Group();
    shelter.position.set(x, 0, z);
    shelter.rotation.y = Math.atan2(dx, -dz);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.4, .22, 2.25), shelterRoof);
    roof.position.set(0, 3.05, 0); shelter.add(roof);
    for (const px of [-2.45, 2.45]) for (const pz of [-.92, .92]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.95, .12), shelterMetal);
      post.position.set(px, 1.48, pz); shelter.add(post);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(4.7, 1.75, .07), shelterGlass);
    back.position.set(0, 1.95, .86); shelter.add(back);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.5, .16, .48), shelterBench);
    bench.position.set(0, .72, .43); shelter.add(bench);
    const benchLegs = new THREE.Mesh(new THREE.BoxGeometry(3.2, .58, .09), shelterMetal);
    benchLegs.position.set(0, .38, .43); shelter.add(benchLegs);
    const stopPole = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, 2.4, 6), shelterMetal);
    stopPole.position.set(-2.9, 1.2, -.55); shelter.add(stopPole);
    const stopBoard = new THREE.Mesh(new THREE.BoxGeometry(.72, .9, .1), flat(0x17633d));
    stopBoard.position.set(-2.9, 2.35, -.55); shelter.add(stopBoard);
    city.add(shelter);
  }

  // Dushanbe civic landmarks: a landscaped plaza, national-flag mast and civic/library frontage.
  // Kept as low-poly meshes and grouped separately so the mobile renderer can cull them together.
  const civic = new THREE.Group(); civic.position.set(-76.6, 0, 179.9); city.add(civic);
  const civicMat = (color, roughness = .82, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const plazaStone = civicMat(0xc9bda8), paleStone = civicMat(0xe0d4bd), darkStone = civicMat(0x5b5145);
  const green = civicMat(0x315f3c), water = new THREE.MeshStandardMaterial({ color: 0x4c9aa6, roughness: .2, metalness: .35 });
  const civicBox = (w,h,d,mat,x,y,z) => { const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); o.position.set(x,y,z); o.castShadow=true; o.receiveShadow=true; civic.add(o); return o; };
  const civicCylinder = (rt,rb,h,mat,x,y,z,segments=12) => { const o=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),mat); o.position.set(x,y,z); o.castShadow=true; o.receiveShadow=true; civic.add(o); return o; };
  civicBox(48,.35,34,plazaStone,0,.12,0);
  civicBox(43,.08,29,darkStone,0,.34,0);
  civicBox(41,.08,27,plazaStone,0,.4,0);
  // central reflecting fountain
  civicCylinder(7.2,7.2,.42,darkStone,0,.64,0,32);
  civicCylinder(6.5,6.5,.16,water,0,.91,0,32);
  civicCylinder(.55,.8,1.8,paleStone,0,1.75,0,16);
  civicCylinder(.28,.28,2.4,water,0,3.75,0,16);
  // national flag mast and a compact tricolour panel
  civicCylinder(.13,.2,25,civicMat(0xd8dce0,.45,.55),-17,12.9,-10,10);
  // Animated Tajik tricolour: a subdivided cloth mesh with lightweight wind deformation.
  const flagCols = 12, flagRows = 6, flagWidth = 5.2, flagHeight = 1.05;
  const flagPositions = [], flagColors = [], flagIndices = [];
  for(let row=0;row<=flagRows;row++){
    const v=row/flagRows;
    for(let col=0;col<=flagCols;col++){
      const u=col/flagCols;
      flagPositions.push(-17+u*flagWidth,22.72+v*flagHeight,-10.02);
      const color = v > .66 ? new THREE.Color(0xd52b35) : v > .33 ? new THREE.Color(0xf4f0e8) : new THREE.Color(0x168b55);
      flagColors.push(color.r,color.g,color.b);
      if(row<flagRows&&col<flagCols){
        const a=row*(flagCols+1)+col,b=a+1,c=a+flagCols+1,d=c+1;
        flagIndices.push(a,b,d,a,d,c);
      }
    }
  }
  const flagGeometry=new THREE.BufferGeometry();
  flagGeometry.setAttribute('position',new THREE.Float32BufferAttribute(flagPositions,3));
  flagGeometry.setAttribute('color',new THREE.Float32BufferAttribute(flagColors,3));
  flagGeometry.setIndex(flagIndices);
  const flagCloth=new THREE.Mesh(flagGeometry,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82}));
  flagCloth.castShadow=true; civic.add(flagCloth);
  // Tajikistan's national emblem on the white stripe: a gold crown and seven stars.
  const flagEmblem = new THREE.Group();
  flagEmblem.position.set(-14.4,23.235,-10.08);
  const emblemGold = new THREE.MeshStandardMaterial({color:0xd9ad43,roughness:.48,metalness:.42,side:THREE.DoubleSide});
  const crownShape = new THREE.Shape();
  crownShape.moveTo(-.32,-.12); crownShape.lineTo(-.28,.075); crownShape.lineTo(-.13,-.015);
  crownShape.lineTo(0,.095); crownShape.lineTo(.13,-.015); crownShape.lineTo(.28,.075);
  crownShape.lineTo(.32,-.12); crownShape.closePath();
  const crownMesh = new THREE.Mesh(new THREE.ShapeGeometry(crownShape),emblemGold);
  crownMesh.position.z=.012; flagEmblem.add(crownMesh);
  for(let i=0;i<7;i++){
    const x=(i-3)*.095, arc=.045*(1-Math.abs(i-3)/3);
    const starShape=new THREE.Shape();
    for(let p=0;p<10;p++){
      const a=-Math.PI/2+p*Math.PI/5, r=p%2===0?.052:.023;
      const px=Math.cos(a)*r, py=Math.sin(a)*r;
      if(p===0) starShape.moveTo(px,py); else starShape.lineTo(px,py);
    }
    starShape.closePath();
    const star=new THREE.Mesh(new THREE.ShapeGeometry(starShape),emblemGold);
    star.position.set(x,.105+arc,.018); flagEmblem.add(star);
  }
  civic.add(flagEmblem);
  let flagClock=0;
  civicBox(5.2,.35,.09,civicMat(0xd52b35),-14.35,23.55,-10.01);
  const gold = civicMat(0xd2a33b,.34,.62), bronze = civicMat(0x8b6844,.55,.28);
  // civic/library building with broad steps, colonnade and a shallow central dome
  civicBox(23,8,11,paleStone,9,4.4,-10);
  civicBox(25,.65,12,darkStone,9,8.65,-10);
  civicBox(21,.35,10,civicMat(0xf1e6d2),9,9.12,-10);
  civicBox(18,4.7,.55,civicMat(0x526f7b),9,4.1,-4.25);
  const monumentStone = civicMat(0xd8c8a8), monumentShadow = civicMat(0x9e8b70);
  // Parliament-like civic frontage opposite the memorial: central pediment and broad stairs.
  civicBox(28,.55,5,paleStone,9,1.05,-17);
  civicBox(24,1.1,3.5,monumentShadow,9,1.85,-17.2);
  civicBox(24,1.0,2.8,paleStone,9,2.75,-17.2);
  civicBox(25,1.0,3.2,paleStone,9,8.2,-10);
  const pediment=new THREE.Mesh(new THREE.ConeGeometry(14,4,3),paleStone);
  pediment.rotation.y=Math.PI/2; pediment.scale.set(1,.7,.22); pediment.position.set(9,10.2,-10); pediment.castShadow=true; civic.add(pediment);
  for(let i=0;i<5;i++){
    const px=2+i*3.5;
    civicCylinder(.3,.38,6.1,paleStone,px,3.35,-4.9,12);
    civicCylinder(.48,.48,.28,gold,px,6.45,-4.9,12);
  }
  for(let i=0;i<7;i++){
    const px=1.7+i*2.45;
    civicCylinder(.22,.28,5.6,paleStone,px,3.2,-4.9,10);
    civicCylinder(.3,.3,.22,darkStone,px,6.1,-4.9,10);
  }
  const dome=new THREE.Mesh(new THREE.SphereGeometry(5.1,20,10,0,Math.PI*2,0,Math.PI/2),civicMat(0xb7a17d));
  dome.position.set(9,9.2,-10); dome.scale.y=.72; dome.castShadow=true; civic.add(dome);
  civicCylinder(.18,.22,2.2,civicMat(0xb89555,.35,.6),9,13,-10,10);
  // Ismoil Somoni memorial ensemble: monumental arch, raised statue and golden crown.
  // The 43 m arch and 13 m figure are represented at near-real-world proportions.
  // broad stepped plinth
  civicBox(24,.7,8,monumentShadow,0,.55,14);
  civicBox(21,.55,6.5,plazaStone,0,1.15,14);
  // monumental piers and crown beam (overall height about 43 m)
  for(const px of [-10,10]){
    civicBox(4.2,31,4.8,monumentStone,px,16.9,14);
    civicBox(5.1,1.1,5.5,monumentShadow,px,32.8,14);
    civicBox(4.5,1.2,5.1,monumentStone,px,33.8,14);
  }
  // Curved upper arch: preserve the open passage instead of using a solid rectangular beam.
  const somoniArchShape = new THREE.Shape();
  somoniArchShape.moveTo(-12,32.25);
  somoniArchShape.lineTo(-12,36.55);
  somoniArchShape.quadraticCurveTo(-12,38.25,0,38.45);
  somoniArchShape.quadraticCurveTo(12,38.25,12,36.55);
  somoniArchShape.lineTo(12,32.25);
  somoniArchShape.closePath();
  const somoniArchOpening = new THREE.Path();
  somoniArchOpening.moveTo(-7.2,32.15);
  somoniArchOpening.lineTo(7.2,32.15);
  somoniArchOpening.lineTo(7.2,34.45);
  somoniArchOpening.quadraticCurveTo(0,35.35,-7.2,34.45);
  somoniArchOpening.closePath();
  somoniArchShape.holes.push(somoniArchOpening);
  const somoniArch = new THREE.Mesh(
    new THREE.ExtrudeGeometry(somoniArchShape,{depth:5.1,bevelEnabled:false,curveSegments:16}),
    monumentStone
  );
  somoniArch.position.z=11.45;
  somoniArch.castShadow=true; somoniArch.receiveShadow=true; civic.add(somoniArch);
  // Recessed stalactite-like details under the inner curve of the arch.
  for(let i=-5;i<=5;i++){
    const px=i*1.05, top=35.15-Math.abs(i)*.13, h=.55+(5-Math.abs(i))*.09;
    civicCylinder(.055,.16,h,gold,px,top-h/2,11.36,6);
  }
  // five-pointed stylised crown above the arch
  civicCylinder(2.15,2.35,.55,gold,0,39.05,14,12);
  civicCylinder(1.2,1.2,.45,gold,0,39.55,14,12);
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5-Math.PI/2;
    const tip=new THREE.Mesh(new THREE.ConeGeometry(.48,2.1,5),gold);
    tip.position.set(Math.cos(a)*1.55,41.55,14+Math.sin(a)*1.55);
    tip.castShadow=true; civic.add(tip);
  }
  // Paired reclining guardian lions beside the memorial arch.
  const lionMat = civicMat(0x76583b,.58,.24);
  for(const side of [-1,1]){
    const lx=side*14.2, lz=14;
    civicBox(4.4,.85,2.4,monumentShadow,lx,.95,lz);
    const body=new THREE.Mesh(new THREE.SphereGeometry(1.35,10,8),lionMat);
    body.position.set(lx,.2+1.25,lz); body.scale.set(1.65,.78,.82); body.castShadow=true; civic.add(body);
    const head=new THREE.Mesh(new THREE.SphereGeometry(.72,10,8),lionMat);
    head.position.set(lx+side*1.65,2.05,lz); head.castShadow=true; civic.add(head);
    const mane=new THREE.Mesh(new THREE.IcosahedronGeometry(.78,1),gold);
    mane.position.set(lx+side*1.55,2.08,lz-.12); mane.scale.set(.8,1,.9); mane.castShadow=true; civic.add(mane);
    for(let leg=0;leg<4;leg++){
      const px=lx+(leg<2?-1.15:1.0), pz=lz+(leg%2?-.62:.62);
      civicBox(.48,1.05,.5,lionMat,px,.9,pz);
    }
    const tail=new THREE.Mesh(new THREE.TorusGeometry(.55,.16,6,10,Math.PI),lionMat);
    tail.position.set(lx-side*1.5,1.5,lz+.65); tail.rotation.z=side*.7; civic.add(tail);
  }

  // Ismoil Somoni figure: 13 m stylised bronze statue with raised sceptre.
  civicCylinder(2.2,2.5,1.2,monumentShadow,0,1.95,14,12);
  civicCylinder(1.7,1.9,.65,gold,0,2.85,14,12);
  civicCylinder(.95,1.15,4.7,bronze,0,5.5,14,10);
  const somoniHead=new THREE.Mesh(new THREE.SphereGeometry(.82,10,8),bronze);
  somoniHead.position.set(0,8.35,14); somoniHead.castShadow=true; civic.add(somoniHead);
  civicBox(2.9,.85,1.35,bronze,0,7.25,14);
  // arms, cape and the raised royal sceptre
  civicCylinder(.42,.55,3.2,bronze,-1.85,6.25,14,8).rotation.z=-.45;
  civicCylinder(.42,.55,3.2,bronze,1.8,6.9,14,8).rotation.z=.65;
  civicBox(2.6,3.2,.45,bronze,0,5.1,15.05);
  civicCylinder(.11,.14,4.8,gold,2.9,9.2,14,8);
  civicCylinder(.32,.32,.55,gold,2.9,11.65,14,8);
  const sceptreTop=new THREE.Mesh(new THREE.SphereGeometry(.38,8,6),gold);
  sceptreTop.position.set(2.9,12.05,14); civic.add(sceptreTop);

  // landscaped beds and low-poly plane trees around the forecourt
  for(const [px,pz] of [[-20,11],[-20,-12],[20,11],[20,-12]]){
    civicBox(5,.22,4,green,px,.62,pz);
    civicCylinder(.18,.25,2.7,civicMat(0x6a5039),px,.62+1.35,pz,7);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(1.8,1),civicMat(0x477b4b));
    crown.position.set(px,3.35,pz); crown.castShadow=true; civic.add(crown);
  }
  // Ornamental lighting and seating complete the pedestrian forecourt.
  const plazaLampMetal = civicMat(0x51483d,.42,.62);
  const plazaLampGlow = new THREE.MeshStandardMaterial({
    color: 0xffe6ad, emissive: 0xffb94f, emissiveIntensity: .72, roughness: .35
  });
  for(const [lx,lz] of [[-27,-19],[27,-19],[-27,24],[27,24]]){
    civicCylinder(.52,.68,.42,darkStone,lx,.55,lz,10);
    civicCylinder(.13,.2,5.4,plazaLampMetal,lx,3.35,lz,10);
    civicCylinder(.24,.28,.28,gold,lx,5.95,lz,10);
    civicCylinder(.42,.48,.22,plazaLampMetal,lx,6.18,lz,10);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(.38,10,8),plazaLampGlow);
    lantern.position.set(lx,6.55,lz); civic.add(lantern);
    civicCylinder(.5,.16,.16,plazaLampMetal,lx,6.98,lz,8);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(.2,.55,8),gold);
    finial.position.set(lx,7.32,lz); civic.add(finial);
  }
  const plazaBenchWood = civicMat(0x76533b,.72,.08);
  const plazaBenchMetal = civicMat(0x393b3b,.58,.35);
  const plazaBenches = [
    [-25,0,0],[25,0,Math.PI],[0,-24,Math.PI/2],[0,26,-Math.PI/2]
  ];
  for(const [bx,bz,angle] of plazaBenches){
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(5.2,.22,1.05),plazaBenchWood);
    seat.position.y=1.05; bench.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(5.2,1.15,.2),plazaBenchWood);
    back.position.set(0,1.68,-.43); bench.add(back);
    for(const sx of [-2.05,2.05]){
      const leg = new THREE.Mesh(new THREE.BoxGeometry(.22,1,.72),plazaBenchMetal);
      leg.position.set(sx,.53,0); bench.add(leg);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.18,.72,.85),plazaBenchMetal);
      arm.position.set(sx,1.45,0); bench.add(arm);
    }
    bench.position.set(bx,0,bz); bench.rotation.y=angle;
    bench.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    civic.add(bench);
  }
  // Low stone planters and clipped greenery frame the main pedestrian axis.
  for(const [px,pz,pw,pd] of [
    [-31,-5,2.2,13],[31,-5,2.2,13],[-12,29,13,2.2],[12,29,13,2.2]
  ]){
    civicBox(pw,.55,pd,darkStone,px,.72,pz);
    civicBox(pw-.45,.28,pd-.45,green,px,1.12,pz);
    for(let i=0;i<3;i++){
      const shrub=new THREE.Mesh(new THREE.IcosahedronGeometry(.9,1),civicMat(0x477b4b));
      shrub.position.set(px+(pw>pd?(i-1)*3.6:0),1.9,pz+(pd>pw?(i-1)*3.6:0));
      shrub.scale.set(1,.72,1); shrub.castShadow=true; civic.add(shrub);
    }
  }

  // Dushanbe-style gateway pylons facing the avenue
  for(const px of [-27,27]){
    civicBox(1.3,7,1.3,paleStone,px,3.9,0);
    civicBox(2.1,.7,2.1,darkStone,px,7.6,0);
    civicBox(1.5,.35,1.5,civicMat(0xb99860,.4,.45),px,8.1,0);
  }

  // The full park lawn follows its verified OpenStreetMap outer boundary.
  const rudakiParkPoints = OSM_LANDMARKS.rudakiPark.geometry.map(([lat, lon]) => {
    const point = projectWgs84(lat, lon);
    return [point.x, -point.z];
  });
  const rudakiParkShape = new THREE.Shape();
  rudakiParkShape.moveTo(rudakiParkPoints[0][0], rudakiParkPoints[0][1]);
  for (const [x, y] of rudakiParkPoints.slice(1)) rudakiParkShape.lineTo(x, y);
  rudakiParkShape.closePath();
  const rudakiParkGroundGeometry = new THREE.ShapeGeometry(rudakiParkShape, 2);
  rudakiParkGroundGeometry.rotateX(-Math.PI / 2);
  const rudakiParkGround = new THREE.Mesh(
    rudakiParkGroundGeometry,
    new THREE.MeshStandardMaterial({ color: 0x527a4c, roughness: .96, side: THREE.DoubleSide })
  );
  rudakiParkGround.position.y = -.025;
  rudakiParkGround.receiveShadow = true;
  city.add(rudakiParkGround);

  // Rudaki Park landmark court: positioned at the mapped Rudaki monument coordinate.
  // The real park's signature composition is the poet's statue, ornamental mosaic arch and fountain.
  // Keep this feature group light and separate from the road/building meshes for mobile performance.
  const rudakiPark = new THREE.Group();
  // Source coordinate 38.5763528, 68.7836056; projected from the Dusti Square anchor.
  rudakiPark.position.set(-222.3, 0, 454.1);
  // The park's principal axis runs east–west toward the Palace of Nations.
  // Rotate the fountain-to-monument sequence so its approach faces west.
  rudakiPark.rotation.y = Math.PI / 2;
  city.add(rudakiPark);
  const rpMat = color => new THREE.MeshStandardMaterial({ color, roughness: .82, side: THREE.DoubleSide });
  const rpStone = rpMat(0xc9b99d), rpPaving = rpMat(0xb5a78f), rpDark = rpMat(0x695a48);
  const rpGreen = rpMat(0x397448), rpWater = new THREE.MeshStandardMaterial({color:0x4b9baa,roughness:.2,metalness:.25});
  const rpGold = new THREE.MeshStandardMaterial({color:0xd7ad49,roughness:.38,metalness:.42});
  const rpBox = (w,h,d,mat,x,y,z) => {
    const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;rudakiPark.add(o);return o;
  };
  // Paved forecourt and garden beds.
  rpBox(76,.22,82,rpPaving,0,.02,0);
  rpBox(62,.08,68,rpMat(0x8b9a69),0,.17,0);
  rpBox(48,.09,54,rpPaving,0,.23,0);
  for(const [x,z] of [[-27,-29],[27,-29],[-27,29],[27,29]]){
    rpBox(15,.12,12,rpGreen,x,.29,z);
  }
  // A shallow circular fountain on the approach to the monument.
  const rpFountainBase=new THREE.Mesh(new THREE.CylinderGeometry(8.5,8.8,.55,32),rpDark);
  rpFountainBase.position.set(0,.48,-22);rudakiPark.add(rpFountainBase);
  const rpFountainWater=new THREE.Mesh(new THREE.CylinderGeometry(7.8,7.8,.12,32),rpWater);
  rpFountainWater.position.set(0,.8,-22);rudakiPark.add(rpFountainWater);
  const rpFountainStem=new THREE.Mesh(new THREE.CylinderGeometry(.32,.55,1.8,12),rpStone);
  rpFountainStem.position.set(0,1.65,-22);rudakiPark.add(rpFountainStem);
  const rpJet=new THREE.Mesh(new THREE.CylinderGeometry(.07,.12,2.5,8),rpWater);
  rpJet.position.set(0,3.65,-22);rudakiPark.add(rpJet);
  // Rudaki's characteristic ornamental arch: curved crown, mosaic panels and a sun motif.
  for(const side of [-1,1]){
    rpBox(2.1,10.5,1.35,rpStone,side*8.2,5.25,8);
    rpBox(2.55,.65,1.7,rpDark,side*8.2,10.25,8);
    rpBox(2.25,.22,1.5,rpGold,side*8.2,10.72,8);
  }
  const rpArch=new THREE.Mesh(new THREE.TorusGeometry(8.2,.82,10,40,Math.PI),rpStone);
  rpArch.position.set(0,10.7,8);rpArch.castShadow=true;rudakiPark.add(rpArch);
  const rpArchInner=new THREE.Mesh(new THREE.TorusGeometry(7.15,.16,6,40,Math.PI),rpGold);
  rpArchInner.position.set(0,10.7,7.72);rudakiPark.add(rpArchInner);
  const rpMosaicPalette=[0x1d6580,0x287c8c,0xc18a42,0x9c493b,0x315d48,0xe0c27c];
  for(let i=0;i<30;i++){
    const a=Math.PI-i*Math.PI/29;
    const tile=new THREE.Mesh(new THREE.BoxGeometry(.72,.42,.18),rpMat(rpMosaicPalette[i%rpMosaicPalette.length]));
    tile.position.set(Math.cos(a)*8.18,10.7+Math.sin(a)*8.18,7.08);
    tile.rotation.z=a-Math.PI/2;tile.castShadow=true;rudakiPark.add(tile);
  }
  const rpSun=new THREE.Mesh(new THREE.CircleGeometry(1.15,24),rpGold);
  rpSun.position.set(0,18.2,7.05);rudakiPark.add(rpSun);
  for(let i=0;i<7;i++){
    const a=i*Math.PI*2/7-Math.PI/2;
    const star=new THREE.Mesh(new THREE.CircleGeometry(.22,5),rpGold);
    star.position.set(Math.cos(a)*1.65,18.2+Math.sin(a)*1.65,7.02);rudakiPark.add(star);
  }
  // Poet statue on a stepped pedestal, facing the park's central path.
  rpBox(5.8,.75,4.2,rpDark,0,.68,17);
  rpBox(4.7,.7,3.5,rpStone,0,1.38,17);
  const rpBronze=new THREE.MeshStandardMaterial({color:0x806044,roughness:.58,metalness:.25});
  const rpBody=new THREE.Mesh(new THREE.CylinderGeometry(.8,1.25,3.8,10),rpBronze);
  rpBody.position.set(0,3.62,17);rpBody.castShadow=true;rudakiPark.add(rpBody);
  const rpHead=new THREE.Mesh(new THREE.SphereGeometry(.62,12,10),rpBronze);
  rpHead.position.set(0,5.95,17);rpHead.castShadow=true;rudakiPark.add(rpHead);
  const rpCloak=new THREE.Mesh(new THREE.ConeGeometry(1.55,2.3,10),rpBronze);
  rpCloak.position.set(0,2.55,17);rpCloak.castShadow=true;rudakiPark.add(rpCloak);
  for(const side of [-1,1]){
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(.22,.3,2.0,8),rpBronze);
    arm.position.set(side*.92,4.25,17);arm.rotation.z=side*.38;rudakiPark.add(arm);
  }
  // Plane trees, clipped shrubs and benches along the walkways.
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=Math.cos(a)*34,z=Math.sin(a)*36;
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.2,.28,3.4,7),rpMat(0x6b5038));
    trunk.position.set(x,1.7,z);rudakiPark.add(trunk);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(2.5,1),rpMat(i%3===0?0x56834a:0x3f7444));
    crown.position.set(x,4.3,z);crown.castShadow=true;rudakiPark.add(crown);
  }
  for(const z of [-10,30]) for(const x of [-19,19]){
    rpBox(3.2,.18,.7,rpDark,x,.85,z);
    rpBox(3.2,.55,.16,rpDark,x,1.15,z-.25);
  }

  // Project verified OSM building outlines into the local scene coordinate system.
  // Dusti Square anchor is tied to the mapped road point (-76.6, 179.9).
  // OSM coordinates are WGS84; X points east and +Z points north.
  const projectOsmRing = (feature, addCollision = true) => {
    const projected = feature.geometry.map(([lat, lon]) => projectWgs84(lat, lon));
    let twiceArea = 0, cx = 0, cz = 0;
    for (let i = 0; i < projected.length - 1; i++) {
      const a = projected[i], b = projected[i + 1], cross = a.x * b.z - b.x * a.z;
      twiceArea += cross; cx += (a.x + b.x) * cross; cz += (a.z + b.z) * cross;
    }
    const center = { x: cx / (3 * twiceArea), z: cz / (3 * twiceArea) };
    // Register the real building perimeter as a driving obstacle, not just a visual mesh.
    const collisionRing = projected.slice(0, -1).map(p => [p.x, p.z]);
    const xs = collisionRing.map(p => p[0]), zs = collisionRing.map(p => p[1]);
    if (addCollision) {
      solids.push({
        p: collisionRing,
        box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
      });
    }
    const shape = new THREE.Shape();
    projected.forEach((p, i) => {
      const x = p.x - center.x, y = -(p.z - center.z);
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    });
    shape.closePath();
    const footprint = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: 0xb8b1a2, roughness: .92, side: THREE.DoubleSide })
    );
    footprint.rotation.x = -Math.PI / 2;
    footprint.position.set(center.x, .025, center.z);
    footprint.receiveShadow = true;
    city.add(footprint);
    return center;
  };

  // National Library: the plinth follows the 43-node OSM outline (way 528417503).
  // The model is scaled to the mapped 155 x 77 m envelope; entrance faces south.
  projectOsmRing(OSM_LANDMARKS.library, false);
  const nationalLibrary = createNationalLibrary();
  nationalLibrary.name = 'National Library of Tajikistan — OSM way 528417503';
  nationalLibrary.position.set(libraryCenter.x, 0, libraryCenter.z);
  nationalLibrary.rotation.y = Math.PI;
  nationalLibrary.scale.set(.93, 1, .75);
  city.add(nationalLibrary);

  // Palace of Nations: the plinth follows the 69-node OSM outline (way 520892164).
  // Its long axis is north–south; the ceremonial entrance faces east toward Rudaki Park.
  const palaceCenter = projectOsmRing(OSM_LANDMARKS.palace);
  const palace = createPalaceOfNations();
  palace.name = 'Palace of Nations — OSM way 520892164';
  palace.position.set(palaceCenter.x, 0, palaceCenter.z);
  palace.rotation.y = Math.PI / 2;
  palace.scale.set(1.05, 1, 1.22);
  city.add(palace);

  // Kokhi Navruz: verified 20-node OSM footprint, expanded western ground bounds,
  // and a detailed turquoise-dome architectural reconstruction.
  const kokhiPoints = OSM_LANDMARKS.kokhiNavruz.geometry.map(([lat, lon]) => {
    const point = projectWgs84(lat, lon);
    return [point.x, point.z];
  });
  const kokhiNavruz = createKokhiNavruz(kokhiPoints);
  kokhiNavruz.name = 'Kokhi Navruz — OSM way 520874359';
  // createKokhiNavruz already recentres its local geometry at the OSM centroid.
  // Do not apply kokhiCenter a second time or the landmark shifts off-map.
  city.add(kokhiNavruz);
  if (nationalMuseumFootprint) {
    city.add(createNationalMuseum(nationalMuseumFootprint));
  }
  if (amphitheaterFootprint) {
    city.add(createAmphitheater(amphitheaterFootprint));
  }
  if (hyattFootprint) {
    city.add(createHyattRegency(hyattFootprint));
  }
  city.add(createAntiquitiesMuseum(antiquitiesMuseumFootprint));
  city.add(createAyniOpera(ayniOperaFootprint));

  // Traffic drives along the streets, keeps to the right and turns at road ends
  const key = q => Math.round(q[0]) + ':' + Math.round(q[1]);
  const ends = new Map();
  for (const road of trafficRoads) {
    const allowedDirections = road.oneway === 'yes' || road.oneway === '1'
      ? [1]
      : road.oneway === '-1' ? [-1] : [1, -1];
    for (const first of [true, false]) {
      const dir = first ? 1 : -1;
      if (!allowedDirections.includes(dir)) continue;
      const k = key(road.p[first ? 0 : road.p.length - 1]);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push({ road, dir });
    }
  }
  const box = (w, h, d, m, px, py, pz, parent) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(px, py, pz); parent.add(o); return o;
  };
  const glass = flat(0x172a38), tyre = flat(0x111214), tail = new THREE.MeshBasicMaterial({ color: 0xd8281e }), head = new THREE.MeshBasicMaterial({ color: 0xfff2c8 });
  const busBody = flat(0xe3e0d4), busGreen = flat(0x28794b), busGlass = flat(0x203c4b);
  const busWheelGeometry = new THREE.CylinderGeometry(.34, .34, .22, 14);
  // Destination boards use a small shared canvas texture to keep the fleet legible at distance.
  const routeCanvas = document.createElement('canvas'); routeCanvas.width = 512; routeCanvas.height = 128;
  const routeCtx = routeCanvas.getContext('2d');
  routeCtx.fillStyle = '#123c2a'; routeCtx.fillRect(0,0,512,128);
  routeCtx.fillStyle = '#f4f3df'; routeCtx.font = 'bold 68px sans-serif'; routeCtx.textAlign = 'center';
  routeCtx.fillText('51',256,74);
  routeCtx.font = 'bold 30px sans-serif'; routeCtx.fillText('ВОСТОК  ↔  ЗАПАД',256,112);
  const routeTexture = new THREE.CanvasTexture(routeCanvas);
  routeTexture.colorSpace = THREE.SRGBColorSpace;
  const routeMaterial = new THREE.MeshBasicMaterial({map:routeTexture});
  const cars = Array.from({ length: 24 }, (_, n) => {
    const mesh = new THREE.Group(); city.add(mesh);
    const isBus = n % 8 === 0;
    let busLights = null;
    const busWheels = [];
    const busHeadlightBeams = [];
    if (isBus) {
      // Separate per-bus lamp materials allow independent night and brake states.
      const busHead = new THREE.MeshStandardMaterial({
        color: 0xfff1c9, emissive: 0xffdfa0, emissiveIntensity: .22, roughness: .3
      });
      const busRear = new THREE.MeshStandardMaterial({
        color: 0x8f1714, emissive: 0x4a0805, emissiveIntensity: .12, roughness: .35
      });
      const busBrake = new THREE.MeshStandardMaterial({
        color: 0xe52a20, emissive: 0x7e0804, emissiveIntensity: .12, roughness: .3
      });
      const busIndicatorLeft = new THREE.MeshStandardMaterial({
        color: 0xffad35, emissive: 0x8c4d0a, emissiveIntensity: .08, roughness: .3
      });
      const busIndicatorRight = busIndicatorLeft.clone();
      busLights = {
        head: busHead, rear: busRear, brake: busBrake,
        indicatorLeft: busIndicatorLeft, indicatorRight: busIndicatorRight
      };
      // Refined city bus: destination display, passenger doors, mirrors and lower lighting.
      box(2.45, 1.65, 8.2, busBody, 0, 1.15, 0, mesh);
      box(2.47, .42, 8.18, busGreen, 0, .57, 0, mesh);
      box(2.25, .78, .12, busGlass, 0, 1.65, -4.12, mesh);
      box(2.25, .78, .12, busGlass, 0, 1.65, 4.12, mesh);
      box(1.12, .32, .035, routeMaterial, 0, 2.03, -4.19, mesh);
      box(.42, .32, .08, busGlass, 1.24, 1.12, .05, mesh);
      box(.42, .32, .08, busGlass, -1.24, 1.12, .05, mesh);
      // Passenger entry doors and their contrasting frame.
      for (const side of [-1, 1]) {
        for (const pz of [-2.75, -1.0, .8, 2.55]) box(.08, .78, 1.35, busGlass, side * 1.235, 1.65, pz, mesh);
        box(.045, 1.35, .06, busGreen, 1.245, 1.25, 1.55, mesh);
        box(.045, 1.35, .06, busGreen, 1.245, 1.25, 2.55, mesh);
        for (const pz of [-2.65, 2.65]) {
          const wheel = new THREE.Mesh(busWheelGeometry, tyre);
          wheel.position.set(side * 1.05, .38, pz);
          wheel.rotation.z = Math.PI / 2;
          wheel.castShadow = true;
          mesh.add(wheel);
          busWheels.push(wheel);
        }
        box(.34,.16,.07,busHead,side*.73,.68,-4.14,mesh);
        box(.34,.16,.07,busRear,side*.73,.68,4.14,mesh);
        box(.26,.13,.07,busBrake,side*.73,.88,4.14,mesh);
        const indicator = side < 0 ? busIndicatorLeft : busIndicatorRight;
        box(.16,.12,.06,indicator,side*1.02,.72,-4.15,mesh);
        box(.16,.12,.06,indicator,side*1.02,.72,4.15,mesh);
      }
      box(2.0,.12,.12,busGreen,0,.34,-4.16,mesh);
      for (const side of [-1, 1]) {
        const target = new THREE.Object3D();
        target.position.set(side * 1.25, .08, -38);
        mesh.add(target);
        const beam = new THREE.SpotLight(0xffe6c4, 0, 72, Math.PI / 12, .82, 2);
        beam.position.set(side * .73, .72, -4.14);
        beam.target = target;
        beam.castShadow = false;
        beam.visible = false;
        mesh.add(beam);
        busHeadlightBeams.push(beam);
      }
    } else {
      box(1.9, .65, 4, flat([0xb03a2e, 0xe8e6df, 0x2c4a6e, 0xc99a3c, 0x55705c, 0x2b2b2e][n % 6]), 0, .8, 0, mesh);
      box(1.7, .55, 2, glass, 0, 1.38, .2, mesh);
      for (const side of [-1, 1]) {
        box(.3, .65, 3.2, tyre, side * .86, .34, 0, mesh);
        box(.4, .18, .06, tail, side * .65, .88, 2.02, mesh);
        box(.4, .18, .06, head, side * .65, .88, -2.02, mesh);
      }
    }
    return { mesh, road: null, i: 0, t: 0, dir: 1, x: 9999, z: 9999, h: 0, visualH: null, turnBlend: null, routeId: n, routeStep: 0, isBus, busLights, busWheels, busHeadlightBeams, currentSpeed: 0, stopDwell: 0, lastStop: null, originalModel: null, wheelPhase: 0 };
  });

  // Live minimap markers read the actual city traffic state, including respawns.
  const trafficMarkers = cars.map(c => ({
    get position() { return { x: OX + c.x, z: c.z }; },
    get visible() { return active && c.mesh.visible; },
    isBus: c.isBus
  }));

  // Upgrade passenger traffic to the original packed Babylon.js fleet when the
  // source asset is present. Keep the procedural fallback until it loads.
  loadOriginalVehicleFleet('/assets/traffic.bin').then(fleet => {
    // Keep every original fleet type in circulation, with a passenger-car
    // weighted mix rather than an artificial one-fifth share for delivery vans.
    const cityFleetMix = [4,4,4,4,4,4,4,4,4,4,2,2,2,2,2,1,1,1,3,0];
    cars.forEach(c => {
      if (c.isBus) return; // retain the dedicated city-bus model
      const mixIndex = Math.abs(Math.trunc(c.routeId)) % cityFleetMix.length;
      const vehicle = fleet[cityFleetMix[mixIndex]] || fleet[0];
      const original = createOriginalVehicleInstance(vehicle, c.routeId);
      for (const child of [...c.mesh.children]) {
        c.mesh.remove(child);
        child.traverse(object => {
          if (object.geometry) object.geometry.dispose();
        });
      }
      c.mesh.add(original);
      c.originalModel = original;
      c.wheelPhase = 0;
      c.mesh.userData.originalVehicle = vehicle.name;
    });
    console.info('Original traffic fleet loaded:', fleet.map(v => v.name).join(', '));
  }).catch(error => {
    // The game remains playable with the existing procedural vehicles if the
    // binary asset has not yet been uploaded to public/assets/traffic.bin.
    console.warn('Original traffic fleet unavailable; using fallback vehicles.', error);
  });
  function place_(c) {
    const a = c.road.p[c.i], b = c.road.p[c.i + c.dir], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || .01;
    const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len;
    const lane = c.isBus && c.road.n.includes('Исмоили Сомонӣ') ? c.road.w / 2 - 1.45 : c.road.w / 4;
    const laneX = a[0] + dx * c.t - dz * lane;
    const laneZ = a[1] + dz * c.t + dx * lane;
    c.x = laneX; c.z = laneZ;
    if (c.turnBlend) {
      const turn = c.turnBlend;
      if (turn.road !== c.road || turn.i !== c.i || turn.dir !== c.dir || c.t >= turn.length) {
        c.turnBlend = null;
      } else {
        // A short cubic transition joins the incoming lane position to the
        // outgoing lane centerline, avoiding the lateral snap at road nodes.
        const u = Math.max(0, Math.min(1, c.t / turn.length));
        const u2 = u * u, u3 = u2 * u;
        const endX = a[0] + dx * turn.length - dz * lane;
        const endZ = a[1] + dz * turn.length + dx * lane;
        const p1x = turn.x + turn.dx * 4, p1z = turn.z + turn.dz * 4;
        const p2x = endX - dx * 4, p2z = endZ - dz * 4;
        const v = 1 - u;
        c.x = v*v*v*turn.x + 3*v*v*u*p1x + 3*v*u2*p2x + u3*endX;
        c.z = v*v*v*turn.z + 3*v*v*u*p1z + 3*v*u2*p2z + u3*endZ;
      }
    }
    c.h = Math.atan2(dx, -dz);
    // Blend the rendered heading across connected road segments instead of snapping the body at a turn.
    if (c.visualH == null) c.visualH = c.h;
    else {
      const headingDelta = Math.atan2(Math.sin(c.h - c.visualH), Math.cos(c.h - c.visualH));
      c.visualH += headingDelta * .2;
    }
    c.mesh.position.set(c.x, 0, c.z); c.mesh.rotation.y = -c.visualH;
    return len;
  }
  // Cache the designated bus corridor once instead of rebuilding it on every respawn.
  const roadLength = road => road.p.slice(1).reduce((sum, point, index) => sum + Math.hypot(point[0] - road.p[index][0], point[1] - road.p[index][1]), 0);
  const spawnRoads = trafficRoads.filter(road => roadLength(road) >= 55);
  const busRoads = spawnRoads.filter(r => r.n.includes('Исмоили Сомонӣ') && r.w >= 10);
  function spawn(c) {
    // Hide and detach the previous route while searching; failed retries must never
    // leave a vehicle visible at an overlapping or stale position.
    c.road = null;
    c.mesh.visible = false;
    for (let tries = 0; tries < 80; tries++) {
      const pool = c.isBus && busRoads.length ? busRoads : spawnRoads;
      const road = pool[Math.floor(Math.random() * pool.length)];
      if (!road || road.p.length < 2) continue;
      c.road = road;
      const oneWayForward = road.oneway === 'yes' || road.oneway === '1';
      const oneWayReverse = road.oneway === '-1';
      c.dir = oneWayForward ? 1 : oneWayReverse ? -1 : (Math.random() < .5 ? 1 : -1);
      c.i = c.dir === 1 ? Math.floor(Math.random() * (road.p.length - 1)) : 1 + Math.floor(Math.random() * (road.p.length - 1));
      c.t = 0;
      // A respawn is a fresh vehicle placement, not a continuation of its previous turn.
      c.visualH = null;
      c.turnBlend = null;
      place_(c);
      const d = Math.hypot(c.x - x, c.z - z);
      if (d > 30 && d < 250 && cars.every(o => {
        if (o === c || !o.mesh.visible) return true;
        const gap = c.isBus || o.isBus ? 14 : 10;
        return Math.hypot(o.x - c.x, o.z - c.z) > gap;
      })) {
        c.wait = 0;
        c.currentSpeed = 0;
        c.mesh.visible = true;
        return true;
      }
    }
    c.road = null;
    return false;
  }
  const ahead = (c, px, pz, range) => {
    const dx = px - c.x, dz = pz - c.z, f = dx * Math.sin(c.h) - dz * Math.cos(c.h);
    return f > 0 && f < range && Math.abs(dx * Math.cos(c.h) + dz * Math.sin(c.h)) < 2.5;
  };
  // A bus requests priority only for the junction it is actually approaching,
  // not every nearby junction along the avenue.
  const busApproaching = point => cars.some(bus =>
    bus.isBus && bus.mesh.visible && bus.road?.n.includes('Исмоили Сомонӣ') &&
    ahead(bus, point[0], point[1], 58)
  );
  let trafficBlinkClock = 0;
  const updateTurnSignals = c => {
    if (!c.turnBlend || !c.road) {
      if (c.originalModel) c.originalModel.setIndicators(false, false, false);
      if (c.busLights) {
        c.busLights.indicatorLeft.emissiveIntensity = .08;
        c.busLights.indicatorRight.emissiveIntensity = .08;
      }
      return;
    }
    const a = c.road.p[c.i], b = c.road.p[c.i + c.dir];
    if (!a || !b) return;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length;
    const cross = c.turnBlend.dx * dz - c.turnBlend.dz * dx;
    const left = cross < -.08, right = cross > .08;
    const blinkOn = Math.floor(trafficBlinkClock / 28) % 2 === 0;
    if (c.originalModel) c.originalModel.setIndicators(left, right, blinkOn);
    if (c.busLights) {
      c.busLights.indicatorLeft.emissiveIntensity = left && blinkOn ? 1.8 : .08;
      c.busLights.indicatorRight.emissiveIntensity = right && blinkOn ? 1.8 : .08;
    }
  };

  function drive(dt) {
    trafficBlinkClock += dt;
    skyDome.position.set(x,0,z);
    skyDome.rotation.y += dt * .00035;
    for (const c of cars) {
      if (!c.road || Math.hypot(c.x - x, c.z - z) > 320) {
        if (!spawn(c)) continue;
      }
      const playerGap = c.isBus ? 12 : 9;
      const trafficGap = c.isBus ? 14 : 10;
      // Buses accelerate and cruise more gently than passenger cars.
      const cruiseSpeed = c.isBus ? .12 : .15;
      // Buses use a gradual throttle ramp after spawning, yielding and dwell stops.
      const acceleration = c.isBus ? .0018 * dt : cruiseSpeed;
      c.currentSpeed = c.isBus ? Math.min(cruiseSpeed, (c.currentSpeed || 0) + acceleration) : cruiseSpeed;
      if (c.originalModel) c.originalModel.setBrake(c.wait > 0 || c.stopDwell > 0 || c.signalStopped || (c.isBus && c.currentSpeed < cruiseSpeed * .72) ? 1 : 0);
      if (c.originalModel) c.originalModel.setHeadlights(night);
      const nearbyHeadlights = night && Math.hypot(c.x - x, c.z - z) < 88;
      if (c.originalModel) c.originalModel.setHeadlightBeam(nearbyHeadlights);
      if (c.busHeadlightBeams?.length && c.busHeadlightsOn !== nearbyHeadlights) {
        c.busHeadlightsOn = nearbyHeadlights;
        for (const beam of c.busHeadlightBeams) {
          beam.visible = nearbyHeadlights;
          beam.intensity = nearbyHeadlights ? 30 : 0;
        }
      }
      if (c.originalModel) c.originalModel.setRearLights(night);
      if (c.busLights) {
        c.busLights.head.emissiveIntensity = night ? 1.85 : .22;
        c.busLights.rear.emissiveIntensity = night ? .78 : .12;
        c.busLights.brake.emissiveIntensity = c.wait > 0 || c.stopDwell > 0 || c.signalStopped ? 1.75 : .12;
        c.busLights.indicatorLeft.emissiveIntensity = .08;
        c.busLights.indicatorRight.emissiveIntensity = .08;
      }
      updateTurnSignals(c);
      c.signalStopped = false;
      if (ahead(c, x, z, playerGap) || cars.some(o => o !== c && o.mesh.visible && ahead(c, o.x, o.z, trafficGap))) {
        c.wait = (c.wait || 0) + dt;
        if (c.isBus) c.currentSpeed = Math.max(0, (c.currentSpeed || 0) - .003 * dt);
        if (c.wait > 150 && !spawn(c)) c.wait = 150;
        continue;
      }
      c.wait = 0;
      if (c.originalModel) {
        const radius = c.originalModel.userData.wheelRadius || .33;
        c.wheelPhase += c.currentSpeed * dt / radius;
        c.originalModel.updateWheelSpin(c.wheelPhase);
        c.originalModel.setLod(Math.hypot(c.x - x, c.z - z) > 115 ? 1 : 0);
      }
      if (c.busWheels?.length) {
        const wheelRotation = c.currentSpeed * dt / .34;
        for (const wheel of c.busWheels) wheel.rotateX(wheelRotation);
      }
      const segmentLength = place_(c);
      updateTurnSignals(c);
      // Approach mapped bus stops with progressive braking, then dwell briefly.
      // A stop is considered served once, preventing the bus from repeatedly
      // braking at the same platform after it pulls away.
      if (c.isBus && c.road.n.includes('Исмоили Сомонӣ')) {
        if (c.lastStop && Math.hypot(c.x - c.lastStop.laneX, c.z - c.lastStop.laneZ) > 22) {
          c.lastStop = null;
        }
        const currentSegmentIndex = Math.min(c.i, c.i + c.dir);
        const stop = busStopPoints.find(point => {
          if (point.road !== c.road || point.segmentIndex !== currentSegmentIndex || point === c.lastStop) return false;
          const a = c.road.p[c.i], b = c.road.p[c.i + c.dir];
          const dx = b[0] - a[0], dz = b[1] - a[1];
          const length = Math.hypot(dx, dz) || .01;
          const along = ((point.laneX - a[0]) * dx + (point.laneZ - a[1]) * dz) / length;
          point.targetAlong = Math.max(0, Math.min(length, along));
          point.remaining = point.targetAlong - c.t;
          return point.remaining >= -.2 && point.remaining <= 16;
        });
        if (c.stopDwell > 0) {
          c.currentSpeed = 0;
          c.stopDwell = Math.max(0, c.stopDwell - dt);
          continue;
        }
        if (stop) {
          const distance = Math.max(0, stop.remaining);
          if (distance < .7) {
            c.t = stop.targetAlong;
            place_(c);
            c.lastStop = stop;
            c.stopDwell = 72;
            continue;
          }
          // Reduce speed smoothly as the bus reaches the exact stop position.
          const approachSpeed = Math.max(.025, Math.min(cruiseSpeed, Math.sqrt(distance) * .055));
          c.currentSpeed = Math.min(c.currentSpeed, approachSpeed);
          c.t = Math.min(stop.targetAlong, c.t + c.currentSpeed * dt);
          place_(c);
          continue;
        }
      }
      const nextPoint = c.road.p[c.i + c.dir];
      const junction = junctions.get(key(nextPoint));
      // A bus approaching this exact junction receives priority over ordinary traffic.
      const busPriority = !!(junction && junction.arms.length >= 3 &&
        busApproaching(nextPoint));
      // Traffic signals control the same junctions shown in the scene:
      // red holds at the stop line; yellow stops unless the vehicle has entered.
      const activeSignal = junction && signalJunctions.find(signal =>
        key(signal.p) === key(nextPoint)
      );
      const junctionDistance = segmentLength - c.t;
      const baseSignalPhase = signalClock % 18 < 8 ? 0 : signalClock % 18 < 10 ? 1 : 2;
      const signalPhase = busPriority ? 2 : baseSignalPhase;
      const redSignal = !!activeSignal && signalPhase === 0;
      const yellowSignal = !!activeSignal && signalPhase === 1 && junctionDistance > 6.5;
      // Serialize entry into a junction: the closest vehicle to the node gets
      // first access; ties are resolved by stable fleet order to prevent deadlock.
      // Vehicles already clearing the node keep their place until outside its radius.
      const junctionOccupied = !!(junction && junction.arms.length >= 3 &&
        cars.some(other => {
          if (other === c || !other.mesh.visible || !other.road) return false;
          const distance = Math.hypot(other.x - nextPoint[0], other.z - nextPoint[1]);
          if (distance >= 13) return false;
          // A vehicle inside the 6 m core has already entered the junction.
          // It owns the crossing until it clears, even if another car is closer
          // to the node while waiting at its stop line.
          if (distance < 6) return true;
          const ownDistance = Math.hypot(c.x - nextPoint[0], c.z - nextPoint[1]);
          if (distance < ownDistance - 1) return true;
          return Math.abs(distance - ownDistance) <= 1 &&
            cars.indexOf(other) < cars.indexOf(c);
        }));
      const mustYield = junction && junction.arms.length >= 3 &&
        ((busPriority && !c.isBus) || junctionOccupied || redSignal || yellowSignal);
      if (mustYield && junctionDistance < 18 && junctionDistance > 6.5) {
        c.t = Math.min(c.t + (c.isBus ? c.currentSpeed : cruiseSpeed) * dt,
          Math.max(0, segmentLength - 7));
        place_(c);
        c.signalStopped = true;
        if (c.originalModel) c.originalModel.setBrake(1);
        if (c.busLights) c.busLights.brake.emissiveIntensity = 1.75;
        continue;
      }
      c.t += (c.isBus ? c.currentSpeed : cruiseSpeed) * dt;
      if (c.t >= segmentLength) {
        c.t = 0; c.i += c.dir;
        if (c.i + c.dir < 0 || c.i + c.dir >= c.road.p.length) {
          const connectedOptions = (ends.get(key(c.road.p[c.i])) || []).filter(o => o.road !== c.road);
          // Keep buses on the mapped Somoni corridor through intermediate junctions
          // whenever the road graph provides a same-name continuation.
          const corridorOptions = c.isBus && c.road.n.includes('Исмоили Сомонӣ')
            ? connectedOptions.filter(o => o.road.n.includes('Исмоили Сомонӣ'))
            : [];
          const options = corridorOptions.length ? corridorOptions : connectedOptions;
          if (options.length) {
            // Continue through the junction along the most natural direction.
            // This avoids random sharp turns and keeps traffic on connected streets.
            const end = c.road.p[c.i];
            const previous = c.road.p[c.i - c.dir];
            const inX = end[0] - previous[0], inZ = end[1] - previous[1];
            const inLen = Math.hypot(inX, inZ) || 1;
            const candidates = options.map(option => {
              const nextIndex = option.dir === 1 ? 1 : option.road.p.length - 2;
              const target = option.road.p[nextIndex];
              const outX = target[0] - end[0], outZ = target[1] - end[1];
              const outLen = Math.hypot(outX, outZ) || 1;
              const score = (inX * outX + inZ * outZ) / (inLen * outLen);
              // Prefer continuing straight, but allow believable left/right turns.
              // Keep U-turns as a last resort when the junction has no alternative.
              let weight = score > .82 ? 4.2 : score > .2 ? 1.7 : score > -.45 ? .8 : .08;
              if (c.isBus && option.road.n.includes('Исмоили Сомонӣ')) weight *= 2.4;
              return { option, weight };
            });
            const totalWeight = candidates.reduce((sum, item) => sum + item.weight, 0);
            // Stable per-vehicle route rolls keep traffic varied without changing
            // a vehicle's decision every frame or relying on global randomness.
            const routeRoll = ((c.routeId * 73 + c.routeStep * 191 + 37) % 997) / 997;
            let pick = routeRoll * totalWeight;
            let next = candidates[candidates.length - 1].option;
            for (const candidate of candidates) {
              pick -= candidate.weight;
              if (pick <= 0) { next = candidate.option; break; }
            }
            c.routeStep++;
            const incomingHeading = c.h;
            c.turnBlend = {
              x: c.x, z: c.z,
              dx: Math.sin(incomingHeading), dz: -Math.cos(incomingHeading),
              road: next.road, dir: next.dir,
              i: next.dir === 1 ? 0 : next.road.p.length - 1,
              length: 14
            };
            c.road = next.road; c.dir = next.dir;
            c.i = next.dir === 1 ? 0 : next.road.p.length - 1;
          } else if (c.road.oneway === 'yes' || c.road.oneway === '1' || c.road.oneway === '-1') {
            if (!spawn(c)) c.mesh.visible = false;
            continue;
          } else c.dir = -c.dir;
        }
      }
    }
  }

  // Night mode
  const hemi = scene.children.find(o => o.isHemisphereLight) || new THREE.HemisphereLight(0xe4f3ff, 0x5d594b, 1.65);
  if (!hemi.parent) scene.add(hemi);
  const daySky = scene.background?.isColor && typeof scene.background.getHex === 'function'
    ? scene.background.getHex() : 0x91b7ce;
  if (!scene.background?.isColor) scene.background = new THREE.Color(daySky);
  if (!scene.fog?.color?.isColor) scene.fog = new THREE.Fog(daySky, 105, 430);
  const day = {
    sun: sun?.intensity ?? 2.4,
    hemi: hemi.intensity,
    sky: daySky,
    environmentIntensity: Number.isFinite(scene.environmentIntensity) ? scene.environmentIntensity : .82
  };
  let night = false;
  document.querySelector('.utility').insertAdjacentHTML('beforeend', '<button id="nightBtn">НОЧЬ</button>');
  const nightButton = document.querySelector('#nightBtn');
  nightButton.addEventListener('click', () => {
    night = !night; nightButton.textContent = night ? 'ДЕНЬ' : 'НОЧЬ';
    const sky = night ? 0x0b1426 : day.sky;
    if (scene.background?.isColor) scene.background.setHex(sky); else scene.background = new THREE.Color(sky);
    if (scene.fog?.color?.setHex) scene.fog.color.setHex(sky);
    skyMaterial.color.setHex(night ? 0x35445e : 0xffffff);
    if (setEnvironmentNight) setEnvironmentNight(night);
    else scene.environmentIntensity = night ? .52 : day.environmentIntensity;
    sun.intensity = night ? .55 : day.sun; hemi.intensity = night ? 1 : day.hemi;
    walls.emissive.setHex(night ? 0xffffff : 0x000000);
    bulb.color.setHex(night ? 0xffd98c : 0x9a9890);
    shopMat.emissive.setHex(night ? 0x6b4a1c : 0x000000);
    let playerHeadlightsOn = false;
    car.traverse(object => {
      if (object.isSpotLight && object.visible && object.intensity > 0) playerHeadlightsOn = true;
    });
    if (night !== playerHeadlightsOn) document.querySelector('#lightsBtn').click();
    toast(night ? 'Ночной Душанбе' : 'День');
  });

  // Start on Rudaki avenue, as close to the centre of the map as possible
  let start = null;
  for (const road of cityRoads) if (road.n.includes('Рӯдакӣ')) for (let i = 1; i < road.p.length; i++) {
    const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], d = Math.hypot(ax, az);
    if (!start || d < start.d) start = { d, x: ax, z: az, h: Math.atan2(bx - ax, -(bz - az)) };
  }
  if (!start && cityRoads.length && cityRoads[0].p.length > 1) {
    const a = cityRoads[0].p[0], b = cityRoads[0].p[1];
    start = { x: a[0], z: a[1], h: Math.atan2(b[0] - a[0], -(b[1] - a[1])) };
  }
  if (!start) throw new Error('No road geometry available to place the player vehicle');
  let x = start.x, z = start.z, heading = start.h, active = true, named = '';
  city.visible = true;
  const reset = () => {
    x = start.x; z = start.z; heading = start.h;
    car.position.set(OX + x,0,z);
    car.rotation.y = -heading;
    drawMap();
    return heading;
  };

  const app = document.querySelector('#app');
  document.querySelector('.utility').insertAdjacentHTML('beforeend', '<button id="cityBtn">ГОРОД</button>');
  const button = document.querySelector('#cityBtn'), mission = document.querySelector('.mission'), title = mission.innerHTML;
  button.textContent = 'БУЛЬВАР';
  app.classList.add('city');
  button.addEventListener('click', () => {
    active = !active; city.visible = active; app.classList.toggle('city', active); named = '';
    button.textContent = active ? 'БУЛЬВАР' : 'ГОРОД';
    if (!active) { mission.innerHTML = title; document.querySelector('#reset').click(); sun.position.x = -55; sun.target.position.x = 0; }
    toast(active ? 'Улицы Душанбе' : 'Бульвар');
  });
  document.querySelector('#reset').addEventListener('click', reset);

  const eyes = [[0, 5.5, 11], [0, 2.25, -1.1], [0, 11, 20], [0, 1.78, .7], [6, 3, 5]];
  const eye = new THREE.Vector3(), look = new THREE.Vector3();

  function streetName() {
    let best = 18, name = '';
    for (const road of cityRoads) if (road.n) for (let i = 1; i < road.p.length; i++) {
      const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], dx = bx - ax, dz = bz - az;
      const s = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = Math.hypot(x - ax - dx * s, z - az - dz * s);
      if (d < best) { best = d; name = road.n; }
    }
    return name;
  }

  function drawMap() {
    const canvas = document.querySelector('#miniMapCanvas');
    if (!canvas) return;
    const g = canvas.getContext('2d'), w = canvas.clientWidth, h = canvas.clientHeight;
    g.clearRect(0, 0, w, h); g.fillStyle = '#122130'; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h * .62); g.rotate(-heading); g.scale(.55, .55); g.translate(-x, -z);
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#8a939b';
    for (const road of cityRoads) {
      g.lineWidth = road.w; g.beginPath();
      road.p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke();
    }
    g.fillStyle = '#ff6b5e';
    for (const c of cars) g.fillRect(c.x - 4, c.z - 4, 8, 8);
    g.restore();
    g.fillStyle = '#4fe38b'; g.beginPath();
    g.moveTo(w / 2, h * .62 - 9); g.lineTo(w / 2 + 6, h * .62 + 7); g.lineTo(w / 2 - 6, h * .62 + 7); g.fill();
  }

  const mapRoads = cityRoads.map(road => ({ ...road, p: road.p.map(([x, z]) => [OX + x, z]) }));

  return {
    mapRoads,
    trafficMarkers,
    reset,
    // Called once a frame after the boulevard logic; returns null outside the city
    update({ dt, speed, steer, reverse, cameraMode }) {
      if (!active) return null;
      updateWaitingPedestrians(dt);
      const direction = reverse ? -1 : 1;
      heading += steer * Math.min(speed, .22) * .12 * dt * direction;
      const step = speed * .88 * dt * direction; // matches the speedometer in metres
      const nx = THREE.MathUtils.clamp(x + Math.sin(heading) * step, -1690, 1690);
      const nz = THREE.MathUtils.clamp(z - Math.cos(heading) * step, -2590, 1390);
      const front = 2.2 * direction;
      drive(dt);
      signalClock += dt / 60;
      const basePhase = signalClock % 18 < 8 ? 0 : signalClock % 18 < 10 ? 1 : 2;
      signalJunctions.forEach(signalJunction=>{
        const {p,arms,lamps}=signalJunction;
        const priorityRequest = busApproaching(p);
        const phase = priorityRequest ? 2 : basePhase;
        setSignalHeadPhase(lamps,phase);
        const [red,green] = signalJunction.pedestrianLamps || [];
        if (red && green) {
          const crossingAllowed = phase === 0;
          red.material.emissive.setHex(crossingAllowed ? 0x000000 : 0x8a1812);
          red.material.color.setHex(crossingAllowed ? 0x551411 : 0xff5148);
          green.material.emissive.setHex(crossingAllowed ? 0x18a84a : 0x000000);
          green.material.color.setHex(crossingAllowed ? 0x53ed83 : 0x12451f);
        }
      });
      flagClock += dt / 60;
      const flagAttr=flagGeometry.attributes.position;
      for(let row=0;row<=flagRows;row++) for(let col=0;col<=flagCols;col++){
        const u=col/flagCols, v=row/flagRows, idx=row*(flagCols+1)+col;
        const wave=u*(Math.sin(flagClock*2.1+u*5.2)*.42+Math.sin(flagClock*1.35+u*3.1)*.16);
        flagAttr.setZ(idx,-10.02+wave+v*u*.035);
      }
      const emblemU=.5, emblemV=.5;
      const emblemWave=emblemU*(Math.sin(flagClock*2.1+emblemU*5.2)*.42+Math.sin(flagClock*1.35+emblemU*3.1)*.16);
      flagEmblem.position.z=-10.02+emblemWave+emblemV*emblemU*.035-.045;
      flagAttr.needsUpdate=true; flagGeometry.computeVertexNormals();
      const fx = nx + Math.sin(heading) * front, fz = nz - Math.cos(heading) * front;
      const hit = cars.some(c => Math.hypot(c.x - fx, c.z - fz) < 2.4 && Math.hypot(c.x - fx, c.z - fz) < Math.hypot(c.x - x, c.z - z) + 2);
      if (hit && speed > .02) toast('Столкновение');
      if (hit || blocked(fx, fz)) speed = 0;
      else { x = nx; z = nz; }
      car.position.set(OX + x, 0, z); car.rotation.y = -heading; car.updateMatrixWorld();
      camera.position.copy(car.localToWorld(eye.set(...eyes[cameraMode])));
      camera.lookAt(car.localToWorld(look.set(0, cameraMode === 3 ? .7 : 1.3, -8)));
      sun.position.set(OX + x - 55, 85, z + 22);
      sun.target.position.set(OX + x, 0, z - 8); sun.target.updateMatrixWorld();
      const name = streetName() || 'Душанбе';
      if (name !== named) { named = name; mission.textContent = name; }
      drawMap();
      return { speed, heading };
    }
  };
}
