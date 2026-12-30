import * as THREE from 'three';

function buildCivicLandmark(footprint, options) {
  if (!footprint || !Array.isArray(footprint.p) || footprint.p.length < 4) {
    throw new TypeError(`${options.name} requires a verified OSM footprint`);
  }
  const ring = footprint.p;
  const centerX = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
  const centerZ = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  const local = ring.map(([x, z]) => [x - centerX, z - centerZ]);
  const group = new THREE.Group();
  group.name = options.name;
  group.position.set(centerX, 0, centerZ);

  const stone = new THREE.MeshStandardMaterial({ color: options.stone, roughness: .78, side: THREE.DoubleSide });
  const roofMat = new THREE.MeshStandardMaterial({ color: options.roof, roughness: .86, side: THREE.DoubleSide });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x29495a, roughness: .22, metalness: .12, clearcoat: .6 });
  const trim = new THREE.MeshStandardMaterial({ color: options.trim, roughness: .48, metalness: .22 });
  const baseY = .18, height = options.height;

  const add = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const wall = [];
  for (let i = 0; i < local.length; i++) {
    const a = local[i], b = local[(i + 1) % local.length];
    wall.push(a[0], baseY, a[1], b[0], baseY, b[1], b[0], height, b[1]);
    wall.push(a[0], baseY, a[1], b[0], height, b[1], a[0], height, a[1]);
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3));
  wallGeo.computeVertexNormals();
  add(wallGeo, stone);

  const roofShape = local.map(([x, z]) => new THREE.Vector2(x, -z));
  const roofPositions = [];
  for (const face of THREE.ShapeUtils.triangulateShape(roofShape, [])) {
    for (const index of face) roofPositions.push(local[index][0], height, local[index][1]);
  }
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
  roofGeo.computeVertexNormals();
  add(roofGeo, roofMat);

  // Continuous cornice and a shallow raised roofline follow the surveyed outline.
  const cornice = [];
  for (let i = 0; i < local.length; i++) {
    const a = local[i], b = local[(i + 1) % local.length];
    cornice.push(a[0], height - .24, a[1], b[0], height - .24, b[1], b[0], height + .18, b[1]);
    cornice.push(a[0], height - .24, a[1], b[0], height + .18, b[1], a[0], height + .18, a[1]);
  }
  const corniceGeo = new THREE.BufferGeometry();
  corniceGeo.setAttribute('position', new THREE.Float32BufferAttribute(cornice, 3));
  corniceGeo.computeVertexNormals();
  add(corniceGeo, trim);

  // Glazed vertical bays are distributed around the perimeter without changing
  // the surveyed building footprint.
  for (let i = 0; i < local.length; i++) {
    const a = local[i], b = local[(i + 1) % local.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    const bays = Math.max(1, Math.min(8, Math.floor(length / options.bayWidth)));
    for (let bay = 0; bay < bays; bay++) {
      const t = (bay + .5) / bays;
      const x = a[0] + dx * t, z = a[1] + dz * t;
      const angle = -Math.atan2(dz, dx);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(length / bays * .42, options.windowHeight, .075), glass);
      pane.position.set(x, options.windowY, z);
      pane.rotation.y = angle;
      pane.castShadow = false;
      group.add(pane);
    }
  }

  if (options.columns) {
    // Classical front portico: the longest surveyed edge defines the façade.
    let front = local[0], back = local[1], longest = 0;
    for (let i = 0; i < local.length; i++) {
      const a = local[i], b = local[(i + 1) % local.length];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length > longest) { longest = length; front = a; back = b; }
    }
    const dx = back[0] - front[0], dz = back[1] - front[1];
    const angle = -Math.atan2(dz, dx);
    const count = Math.max(4, Math.min(8, Math.floor(longest / 3.4)));
    for (let i = 0; i < count; i++) {
      const t = (i + .5) / count;
      const x = front[0] + dx * t, z = front[1] + dz * t;
      const column = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, height * .82, 12), trim);
      column.position.set(x, height * .41 + baseY, z);
      column.rotation.z = 0;
      column.castShadow = true;
      group.add(column);
      const capital = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, .22, 12), trim);
      capital.position.set(x, height * .82 + baseY, z);
      group.add(capital);
    }
    const portico = new THREE.Mesh(new THREE.BoxGeometry(longest * .94, .42, 1.15), trim);
    portico.position.set((front[0] + back[0]) / 2, height * .83, (front[1] + back[1]) / 2);
    portico.rotation.y = angle;
    group.add(portico);
  }

  const plinthShape = new THREE.Shape(roofShape);
  const plinthGeo = new THREE.ShapeGeometry(plinthShape, 1);
  plinthGeo.rotateX(-Math.PI / 2);
  const plinth = new THREE.Mesh(plinthGeo, trim);
  plinth.position.y = .06;
  plinth.receiveShadow = true;
  group.add(plinth);
  group.userData.osmId = footprint.osmId;
  group.userData.source = 'OpenStreetMap contributors · ODbL 1.0';
  return group;
}

export function createAyniOpera(footprint) {
  return buildCivicLandmark(footprint, {
    name: 'Ayni Opera and Ballet Theatre — OSM way 1582118154',
    stone: 0xe4d8c1, roof: 0x77736a, trim: 0xc3a36c,
    height: 17, bayWidth: 4.2, windowHeight: 5.1, windowY: 8.5, columns: true
  });
}

export function createAntiquitiesMuseum(footprint) {
  return buildCivicLandmark(footprint, {
    name: 'National Museum of Antiquities — OSM way 662687406',
    stone: 0xd9c8a7, roof: 0x858176, trim: 0xb79c6c,
    height: 10, bayWidth: 3.1, windowHeight: 3.4, windowY: 5.2, columns: false
  });
}
