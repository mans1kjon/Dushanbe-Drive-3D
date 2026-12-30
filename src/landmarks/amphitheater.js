import * as THREE from 'three';

// Open-air amphitheatre fitted to the verified 32-node OSM footprint.
export function createAmphitheater(footprint) {
  if(!footprint||!Array.isArray(footprint.p)||footprint.p.length<8){
    throw new TypeError('Amphitheatre requires its OSM footprint');
  }
  const ring=footprint.p;
  const centerX=ring.reduce((sum,p)=>sum+p[0],0)/ring.length;
  const centerZ=ring.reduce((sum,p)=>sum+p[1],0)/ring.length;
  const local=ring.map(([x,z])=>[x-centerX,z-centerZ]);
  const group=new THREE.Group();
  group.name='Dushanbe Amphitheatre — OSM way 520877990';
  group.position.set(centerX,0,centerZ);

  const stone=new THREE.MeshStandardMaterial({color:0xd1c7b5,roughness:.88,side:THREE.DoubleSide});
  const pale=new THREE.MeshStandardMaterial({color:0xe6ddcc,roughness:.82,side:THREE.DoubleSide});
  const seatMat=new THREE.MeshStandardMaterial({color:0x77766f,roughness:.9,side:THREE.DoubleSide});
  const stageMat=new THREE.MeshStandardMaterial({color:0x9b8d78,roughness:.86});
  const dark=new THREE.MeshStandardMaterial({color:0x3a4242,roughness:.8});

  // Exact OSM outline as a shallow paved plinth.
  const contour=local.map(([x,z])=>new THREE.Vector2(x,-z));
  const shape=new THREE.Shape(contour);
  const plinthGeo=new THREE.ShapeGeometry(shape,1);
  plinthGeo.rotateX(-Math.PI/2);
  const plinth=new THREE.Mesh(plinthGeo,stone);
  plinth.position.y=.06;plinth.receiveShadow=true;group.add(plinth);

  const add=(geometry,material,x,y,z)=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  const sectorGeometry=(inner,outer,y0,y1,thetaStart=0,thetaLength=Math.PI,segments=56)=>{
    const positions=[],indices=[];
    for(let i=0;i<=segments;i++){
      const t=thetaStart+thetaLength*i/segments;
      const x0=Math.cos(t)*inner,z0=Math.sin(t)*inner;
      const x1=Math.cos(t)*outer,z1=Math.sin(t)*outer;
      positions.push(x0,y1,z0,x1,y1,z1,x0,y0,z0,x1,y0,z1);
      if(i<segments){
        const k=i*4;
        indices.push(k,k+1,k+5,k,k+5,k+4);
        indices.push(k,k+4,k+6,k,k+6,k+2);
        indices.push(k+1,k+3,k+7,k+1,k+7,k+5);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setIndex(indices);geo.computeVertexNormals();return geo;
  };

  // Five concentric semicircular seating tiers face the southern stage.
  for(let tier=0;tier<5;tier++){
    const inner=12.2+tier*3.05,outer=inner+2.45,baseY=.22+tier*.68,topY=baseY+.42;
    add(sectorGeometry(inner,outer,baseY,topY),tier%2?stone:pale,0,0,0);
    add(sectorGeometry(inner,inner+.34,baseY,topY,0,Math.PI,56),seatMat,0,.035,0);
    add(sectorGeometry(inner-.12,inner,baseY-.18,topY),dark,0,0,0);
  }

  // Stage, approach steps and a restrained curved ceremonial backdrop.
  add(new THREE.BoxGeometry(22,.55,12),stageMat,0,.48,-11.5);
  for(let i=0;i<4;i++)add(new THREE.BoxGeometry(18-i*1.4,.22,1.15),pale,0,.11+i*.22,-18.2-i*1.05);
  add(new THREE.BoxGeometry(24,6.2,.9),stone,0,3.7,-22.2);
  add(new THREE.BoxGeometry(26,.75,1.5),pale,0,6.9,-22.2);
  add(new THREE.BoxGeometry(21,.35,1.1),stageMat,0,7.45,-22.2);

  // Entrance portal and paired columns.
  add(new THREE.BoxGeometry(10,1.0,1.4),pale,0,7.9,-22.2);
  for(const x of [-8,-4,4,8]){
    add(new THREE.CylinderGeometry(.34,.42,5.8,12),pale,x,3.6,-21.1);
    add(new THREE.CylinderGeometry(.55,.55,.32,12),stageMat,x,6.55,-21.1);
    add(new THREE.CylinderGeometry(.55,.55,.32,12),stageMat,x,.7,-21.1);
  }

  // Radial aisles keep the tier geometry readable and provide visible access.
  for(const angle of [0,Math.PI/2,Math.PI]){
    const x=Math.cos(angle)*20,z=Math.sin(angle)*20;
    const aisle=add(new THREE.BoxGeometry(2.2, .12, 17),pale,x,.55,z);
    aisle.rotation.y=-angle;
  }
  // Low side retaining walls close the semicircle without blocking the view.
  for(const side of [-1,1]){
    const wall=add(new THREE.BoxGeometry(1.1,1.3,25),stone,side*27,.75,12.5);
    wall.rotation.y=side*.12;
    add(new THREE.SphereGeometry(.55,12,8),stageMat,side*27,1.55,0);
  }
  return group;
}
