import * as THREE from 'three';

// Detailed landmark reconstruction fitted to the verified OSM footprint of
// Осорхонаи миллии Тоҷикистон (way 1375031751).
export function createNationalMuseum(footprint) {
  if (!footprint || !Array.isArray(footprint.p) || footprint.p.length < 4) {
    throw new TypeError('National Museum requires its OSM building footprint');
  }
  const ring = footprint.p;
  let twiceArea=0,cx=0,cz=0;
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],cross=a[0]*b[1]-b[0]*a[1];
    twiceArea+=cross;cx+=(a[0]+b[0])*cross;cz+=(a[1]+b[1])*cross;
  }
  const centerX=cx/(3*twiceArea),centerZ=cz/(3*twiceArea);
  const local=ring.map(([x,z])=>[x-centerX,z-centerZ]);
  const group=new THREE.Group();
  group.name='National Museum of Tajikistan — OSM way 1375031751';
  group.position.set(centerX,0,centerZ);

  const wallMat=new THREE.MeshStandardMaterial({color:0xe7e0d2,roughness:.78,side:THREE.DoubleSide});
  const stoneMat=new THREE.MeshStandardMaterial({color:0xf0e9dc,roughness:.68,side:THREE.DoubleSide});
  const trimMat=new THREE.MeshStandardMaterial({color:0xbba77e,roughness:.5,metalness:.12});
  const roofMat=new THREE.MeshStandardMaterial({color:0x777b7b,roughness:.84,side:THREE.DoubleSide});
  const glassMat=new THREE.MeshPhysicalMaterial({color:0x294453,roughness:.25,metalness:.12});
  const goldMat=new THREE.MeshStandardMaterial({color:0xc59b4e,roughness:.36,metalness:.48});
  const height=17.5, baseHeight=.28;

  // A thin stone slab fills the exact OSM outline beneath the custom facade.
  const floorContour=local.map(([x,z])=>new THREE.Vector2(x,-z));
  const floorTriangles=THREE.ShapeUtils.triangulateShape(floorContour,[]);
  const floorPositions=[];
  for(const face of floorTriangles)for(const index of face)floorPositions.push(local[index][0],.28,local[index][1]);
  const floorGeometry=new THREE.BufferGeometry();
  floorGeometry.setAttribute('position',new THREE.Float32BufferAttribute(floorPositions,3));
  floorGeometry.computeVertexNormals();
  const floorMesh=new THREE.Mesh(floorGeometry,stoneMat);
  floorMesh.receiveShadow=true;group.add(floorMesh);

  // Exact footprint plinth and main building volume.
  const wall=[],roof=[];
  for(let i=0;i<local.length;i++){
    const a=local[i],b=local[(i+1)%local.length];
    wall.push(a[0],baseHeight,a[1],b[0],baseHeight,b[1],b[0],height,b[1],
      a[0],baseHeight,a[1],b[0],height,b[1],a[0],height,a[1]);
  }
  const wallGeo=new THREE.BufferGeometry();
  wallGeo.setAttribute('position',new THREE.Float32BufferAttribute(wall,3));
  wallGeo.computeVertexNormals();
  const wallMesh=new THREE.Mesh(wallGeo,wallMat);
  wallMesh.castShadow=true;wallMesh.receiveShadow=true;group.add(wallMesh);

  const shapePoints=local.map(([x,z])=>new THREE.Vector2(x,-z));
  const triangles=THREE.ShapeUtils.triangulateShape(shapePoints,[]);
  for(const face of triangles)for(const i of face)roof.push(local[i][0],height,local[i][1]);
  const roofGeo=new THREE.BufferGeometry();
  roofGeo.setAttribute('position',new THREE.Float32BufferAttribute(roof,3));
  roofGeo.computeVertexNormals();
  const roofMesh=new THREE.Mesh(roofGeo,roofMat);
  roofMesh.castShadow=true;roofMesh.receiveShadow=true;group.add(roofMesh);

  const box=(w,h,d,mat,x,y,z)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  const cylinder=(rt,rb,h,mat,x,y,z,segments=16)=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),mat);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };

  // Continuous cornice, roof parapet, and a central ceremonial dome.
  const xs=local.map(p=>p[0]),zs=local.map(p=>p[1]);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const width=maxX-minX;
  box(width+.8,.7,1.2,stoneMat,0,height-.1,minZ+1);
  box(width+.8,.7,1.2,stoneMat,0,height-.1,maxZ-1);
  box(1.2,.7,maxZ-minZ,stoneMat,minX+1,height-.1,0);
  box(1.2,.7,maxZ-minZ,stoneMat,maxX-1,height-.1,0);

  const domeX=(minX+maxX)/2,domeZ=(minZ+maxZ)/2+5;
  cylinder(8.5,8.5,2.2,stoneMat,domeX,height+1.05,domeZ,24);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(8,24,14,0,Math.PI*2,0,Math.PI/2),goldMat);
  dome.position.set(domeX,height+2.1,domeZ);dome.castShadow=true;group.add(dome);
  cylinder(.18,.28,2.8,goldMat,domeX,height+10.1,domeZ,10);
  const finial=new THREE.Mesh(new THREE.SphereGeometry(.42,12,8),goldMat);
  finial.position.set(domeX,height+11.6,domeZ);group.add(finial);

  // Find the long southern edge and face the main colonnade toward Rudaki Avenue.
  let front=null;
  for(let i=0;i<local.length;i++){
    const a=local[i],b=local[(i+1)%local.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const midZ=(a[1]+b[1])/2;
    if(!front||midZ<front.midZ&&len>front.len*.72) front={a,b,len,midZ};
  }
  if(front){
    const dx=(front.b[0]-front.a[0])/front.len,dz=(front.b[1]-front.a[1])/front.len;
    const count=Math.max(5,Math.min(11,Math.floor(front.len/7)));
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,x=front.a[0]+(front.b[0]-front.a[0])*t,z=front.a[1]+(front.b[1]-front.a[1])*t;
      cylinder(.62,.78,13,stoneMat,x,baseHeight+6.5,z,16);
      cylinder(.9,.9,.55,trimMat,x,baseHeight+.28,z,16);
      cylinder(.9,.9,.55,trimMat,x,height-.15,z,16);
    }
    const midX=(front.a[0]+front.b[0])/2,midZ=(front.a[1]+front.b[1])/2;
    const normalX=-dz,normalZ=dx;
    box(front.len*.62,1.4,1.1,stoneMat,midX,height+.55,midZ);
    // Four broad entrance steps project outward from the southern facade.
    for(let i=0;i<4;i++) box(front.len*.34, .32, 1.15, stoneMat,
      midX+normalX*(i+1)*1.05,.16+i*.32,midZ+normalZ*(i+1)*1.05);
    // Tall dark glazing behind the column line.
    for(let i=0;i<count;i++){
      const t=(i+.5)/count,x=front.a[0]+(front.b[0]-front.a[0])*t,z=front.a[1]+(front.b[1]-front.a[1])*t;
      box(1.55,7.2,.16,glassMat,x,7.8,z+Math.sign(dz)*.35);
    }
  }

  // Symmetric vertical window bays, restrained gold trim and Tajik flags.
  for(const side of [-1,1]){
    const x=side*(width*.37);
    for(let level=0;level<3;level++){
      for(let n=0;n<5;n++){
        const z=minZ+10+n*(maxZ-minZ-20)/4;
        box(1.7,2.8,.12,glassMat,x,4.2+level*4.1,z);
      }
    }
    cylinder(.12,.18,7,trimMat,side*(width*.43),3.5,minZ+8,12);
    const flag=new THREE.Group();flag.position.set(side*(width*.43),7.1,minZ+8);group.add(flag);
    for(const [y,color] of [[.55,0xc83236],[0,0xf5f0df],[-.55,0x23834b]]){
      const cloth=new THREE.Mesh(new THREE.PlaneGeometry(2.8,.55),new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));
      cloth.position.set(side*1.4,y,0);flag.add(cloth);
    }
  }

  // Entrance crest and low rooftop lanterns finish the civic silhouette.
  const crest=new THREE.Mesh(new THREE.SphereGeometry(1.1,16,10),goldMat);
  crest.position.set(0,height+1.1,minZ+3);group.add(crest);
  for(const x of [-width*.28,width*.28]){
    cylinder(1.2,1.5,1.6,stoneMat,x,height+.8,maxZ-9,16);
    const cap=new THREE.Mesh(new THREE.SphereGeometry(1.3,16,10,0,Math.PI*2,0,Math.PI/2),trimMat);
    cap.position.set(x,height+1.6,maxZ-9);group.add(cap);
  }
  return group;
}
