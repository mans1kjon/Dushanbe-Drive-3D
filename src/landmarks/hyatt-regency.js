import * as THREE from 'three';

// Glass hotel tower reconstructed against the verified OSM footprint.
export function createHyattRegency(footprint) {
  if(!footprint||!Array.isArray(footprint.p)||footprint.p.length<4) {
    throw new TypeError('Hyatt Regency requires its OSM footprint');
  }
  const ring=footprint.p;
  const centerX=ring.reduce((sum,p)=>sum+p[0],0)/ring.length;
  const centerZ=ring.reduce((sum,p)=>sum+p[1],0)/ring.length;
  const local=ring.map(([x,z])=>[x-centerX,z-centerZ]);
  const group=new THREE.Group();
  group.name='Hyatt Regency Dushanbe — OSM way 538492475';
  group.position.set(centerX,0,centerZ);

  const glass=new THREE.MeshPhysicalMaterial({color:0x365d70,roughness:.2,metalness:.24,clearcoat:.72,clearcoatRoughness:.16,side:THREE.DoubleSide});
  const pale=new THREE.MeshStandardMaterial({color:0xd9d6ce,roughness:.68,side:THREE.DoubleSide});
  const dark=new THREE.MeshStandardMaterial({color:0x26343c,roughness:.46,metalness:.28});
  const gold=new THREE.MeshStandardMaterial({color:0xb49a68,roughness:.42,metalness:.34});
  const height=38.4,base=.55,floorHeight=3.2;

  const contour=local.map(([x,z])=>new THREE.Vector2(x,-z));
  const shape=new THREE.Shape(contour);
  const slabGeo=new THREE.ShapeGeometry(shape,1);
  slabGeo.rotateX(-Math.PI/2);
  const slab=new THREE.Mesh(slabGeo,pale);slab.position.y=.1;slab.receiveShadow=true;group.add(slab);

  const wallPositions=[];
  for(let i=0;i<local.length;i++){
    const a=local[i],b=local[(i+1)%local.length];
    wallPositions.push(a[0],base,a[1],b[0],base,b[1],b[0],height,b[1],
      a[0],base,a[1],b[0],height,b[1],a[0],height,a[1]);
  }
  const wallGeo=new THREE.BufferGeometry();
  wallGeo.setAttribute('position',new THREE.Float32BufferAttribute(wallPositions,3));
  wallGeo.computeVertexNormals();
  const tower=new THREE.Mesh(wallGeo,glass);tower.castShadow=true;tower.receiveShadow=true;group.add(tower);

  const roofContour=local.map(([x,z])=>new THREE.Vector2(x,-z));
  const roofTriangles=THREE.ShapeUtils.triangulateShape(roofContour,[]);
  const roofPositions=[];
  for(const face of roofTriangles)for(const index of face)roofPositions.push(local[index][0],height,local[index][1]);
  const roofGeo=new THREE.BufferGeometry();
  roofGeo.setAttribute('position',new THREE.Float32BufferAttribute(roofPositions,3));
  roofGeo.computeVertexNormals();
  const roofMesh=new THREE.Mesh(roofGeo,pale);roofMesh.receiveShadow=true;group.add(roofMesh);

  const box=(w,h,d,material,x,y,z,rotation=0)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);mesh.rotation.y=rotation;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };

  // Continuous floor bands and narrow vertical mullions articulate each facade.
  for(let i=0;i<local.length;i++){
    const a=local[i],b=local[(i+1)%local.length];
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<1)continue;
    const angle=Math.atan2(-dz,dx),count=Math.max(2,Math.floor(length/5.2));
    for(let floor=1;floor<12;floor++){
      const y=base+floor*floorHeight;
      box(length,.12,.28,pale,(a[0]+b[0])/2,y,(a[1]+b[1])/2,angle);
    }
    for(let mullion=0;mullion<=count;mullion++){
      const t=mullion/count,x=a[0]+dx*t,z=a[1]+dz*t;
      box(.13,height-base,.24,dark,x,(height+base)/2,z,angle);
    }
    // A pale vertical corner blade gives the irregular tower a clear silhouette.
    box(.34,height-base,.38,pale,a[0],(height+base)/2,a[1],angle);
  }

  // Roof parapet, service penthouse and a compact crown.
  const xs=local.map(p=>p[0]),zs=local.map(p=>p[1]);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  box(maxX-minX+.8,.75,1.0,pale,0,height+.12,minZ+.6);
  box(maxX-minX+.8,.75,1.0,pale,0,height+.12,maxZ-.6);
  box(1.0,.75,maxZ-minZ,pale,minX+.6,height+.12,0);
  box(1.0,.75,maxZ-minZ,pale,maxX-.6,height+.12,0);
  box((maxX-minX)*.38,3.2,(maxZ-minZ)*.34,dark,0,height+1.9,0);
  box((maxX-minX)*.42,.35,(maxZ-minZ)*.38,gold,0,height+3.65,0);
  for(const x of [-1,1]) {
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(.06,.09,2.6,8),gold);
    mast.position.set(x*(maxX-minX)*.19,height+5.0,0);group.add(mast);
  }
  return group;
}
