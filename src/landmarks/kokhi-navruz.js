import * as THREE from 'three';

// Stylized architectural reconstruction anchored to the verified OSM footprint.
// Dimensions are kept inside the mapped 7,707 m² outline.
export function createKokhiNavruz(points) {
  if (!Array.isArray(points) || points.length < 4) {
    throw new TypeError('Kokhi Navruz requires a closed projected OSM footprint');
  }
  const first = points[0], last = points.at(-1);
  const ring = Math.hypot(first[0] - last[0], first[1] - last[1]) < .01
    ? points.slice(0, -1) : points;
  let twiceArea = 0, centroidX = 0, centroidZ = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const cross = a[0] * b[1] - b[0] * a[1];
    twiceArea += cross;
    centroidX += (a[0] + b[0]) * cross;
    centroidZ += (a[1] + b[1]) * cross;
  }
  const centerX = centroidX / (3 * twiceArea);
  const centerZ = centroidZ / (3 * twiceArea);
  const local = ring.map(([x, z]) => [x - centerX, z - centerZ]);
  const group = new THREE.Group();
  group.position.set(centerX, 0, centerZ);
  group.name = 'Kokhi Navruz · Dushanbe';

  // The verified footprint is about 118 m east-west by 133 m north-south.
  // The architectural reconstruction is narrower in depth, so stretch only
  // the building/ornament layer; the OSM-derived plinth stays exact.
  const architecture = new THREE.Group();
  architecture.name = 'Kokhi Navruz architectural volume';
  architecture.scale.z = 1.35;
  // The mapped access road approaches from the north; turn the ceremonial
  // entrance toward that road while preserving the exact OSM plinth outline.
  architecture.rotation.y = Math.PI;
  group.add(architecture);

  const stone = new THREE.MeshStandardMaterial({ color: 0xd8c7a5, roughness: .82 });
  const paleStone = new THREE.MeshStandardMaterial({ color: 0xf0e2c5, roughness: .72 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xb99454, roughness: .42, metalness: .42 });
  const turquoise = new THREE.MeshPhysicalMaterial({
    color: 0x1c8c91, roughness: .27, metalness: .28, clearcoat: .7, clearcoatRoughness: .22
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x172d3a, roughness: .2, metalness: .18, transparent: true, opacity: .9
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24343a, roughness: .35 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd7a84d, roughness: .3, metalness: .68 });

  const add = (geometry, material, x, y, z, parent = architecture) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, material, x, y, z) =>
    add(new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const cylinder = (rTop, rBottom, h, material, x, y, z, segments = 16) =>
    add(new THREE.CylinderGeometry(rTop, rBottom, h, segments), material, x, y, z);

  // Exact OSM footprint plinth, extruded upward in the Three.js Y axis.
  const footprint = new THREE.Shape();
  footprint.moveTo(local[0][0], -local[0][1]);
  for (let i = 1; i < local.length; i++) footprint.lineTo(local[i][0], -local[i][1]);
  footprint.closePath();
  const plinth = add(
    new THREE.ExtrudeGeometry(footprint, { depth: 4, bevelEnabled: false, curveSegments: 2 }),
    paleStone, 0, 0, 0, group
  );
  plinth.rotation.x = -Math.PI / 2;

  // Main central hall and balanced side wings.
  box(68, 14, 56, stone, 0, 11, 0);
  box(23, 11, 51, stone, -45, 9.5, 1);
  box(23, 11, 51, stone, 45, 9.5, 1);
  box(18, 9, 35, paleStone, -22, 8.5, 31);
  box(18, 9, 35, paleStone, 22, 8.5, 31);

  // Layered cornices and ornamental horizontal bands.
  for (const y of [5.2, 17.9]) {
    box(72, .65, 59, paleStone, 0, y, 0);
    box(25, .55, 53, paleStone, -45, y - (y > 10 ? 0 : 0), 1);
    box(25, .55, 53, paleStone, 45, y - (y > 10 ? 0 : 0), 1);
  }
  box(74, .35, 1.1, trim, 0, 14.2, -28.4);
  box(74, .35, 1.1, trim, 0, 8.2, -28.4);

  // South-facing grand entrance: columns, capitals, arch and glazed doors.
  for (let i = 0; i < 11; i++) {
    const x = -35 + i * 7;
    cylinder(.62, .82, 10.4, paleStone, x, 10.1, -29.7, 14);
    box(1.9, .7, 1.9, trim, x, 15.55, -29.7);
    box(2.0, .5, 2.0, paleStone, x, 4.95, -29.7);
  }
  const arch = add(new THREE.TorusGeometry(7.8, .78, 10, 32, Math.PI), trim, 0, 15.4, -30.2);
  arch.rotation.z = 0;
  box(13.2, 11.4, .42, glass, 0, 10.0, -29.8);
  box(14.8, .55, .6, gold, 0, 4.5, -29.9);

  // Deep-set windows with pale stone surrounds on the main facade.
  for (const x of [-28, -18, -8, 8, 18, 28]) {
    box(4.6, 6.4, .38, dark, x, 11.4, -28.55);
    box(5.2, .45, .55, trim, x, 14.9, -28.55);
    box(.42, 7.0, .55, paleStone, x - 2.55, 11.4, -28.55);
    box(.42, 7.0, .55, paleStone, x + 2.55, 11.4, -28.55);
  }
  for (const side of [-1, 1]) {
    for (const z of [-17, -4, 9, 22]) {
      box(.38, 5.8, 4.2, dark, side * 34.15, 11.2, z);
      box(.55, 6.3, .45, paleStone, side * 34.25, 11.2, z - 2.3);
      box(.55, 6.3, .45, paleStone, side * 34.25, 11.2, z + 2.3);
    }
  }

  // Signature turquoise central dome, ribbed drum and gilded finial.
  cylinder(14.2, 14.2, 4.2, turquoise, 0, 20.1, 0, 32);
  cylinder(15.0, 15.0, .55, gold, 0, 22.25, 0, 32);
  add(new THREE.SphereGeometry(14.1, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2),
    turquoise, 0, 22.5, 0);
  cylinder(.45, .8, 2.2, gold, 0, 37.0, 0, 10);
  add(new THREE.ConeGeometry(1.0, 3.4, 10), gold, 0, 39.7, 0);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const rib = cylinder(.12, .12, 10.8, gold,
      Math.cos(angle) * 10.3, 28.0, Math.sin(angle) * 10.3, 6);
    rib.scale.set(.75, 1, .75);
  }

  // Four smaller turquoise domes above the wings.
  for (const x of [-44, 44]) {
    for (const z of [-18, 20]) {
      cylinder(6.2, 6.2, 2.2, paleStone, x, 15.2, z, 24);
      cylinder(6.4, 6.4, .35, gold, x, 16.45, z, 24);
      add(new THREE.SphereGeometry(6.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        turquoise, x, 16.6, z);
      add(new THREE.ConeGeometry(.55, 2.0, 8), gold, x, 23.0, z);
    }
  }

  // Corner towers and small cupolas make the silhouette legible at distance.
  for (const x of [-53, 53]) {
    for (const z of [-25, 28]) {
      cylinder(2.7, 3.2, 12.5, paleStone, x, 10.25, z, 16);
      cylinder(3.4, 3.4, .5, trim, x, 16.75, z, 16);
      add(new THREE.SphereGeometry(3.25, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        turquoise, x, 17.0, z);
      add(new THREE.ConeGeometry(.42, 2.0, 8), gold, x, 20.6, z);
    }
  }

  // Broad ceremonial stairs on the south side.
  for (let i = 0; i < 8; i++) {
    box(34, .42, 1.9, paleStone, 0, 4.25 + i * .42, -38.5 - i * 1.9);
  }
  box(42, .35, 14, paleStone, 0, 4.05, -56.5);

  // Tajik tricolour flags at the entrance corners.
  for (const x of [-49, 49]) {
    cylinder(.12, .18, 14, trim, x, 7.2, -43, 10);
    const flag = new THREE.Group();
    flag.position.set(x, 12.4, -43);
    architecture.add(flag);
    for (const [y, color] of [[.65, 0xc83236], [0, 0xf5f0df], [-.65, 0x23834b]]) {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(4.4, .66),
        new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .8 }));
      cloth.position.set(2.15, y, 0);
      flag.add(cloth);
    }
    flag.rotation.y = Math.PI;
  }

  // Low perimeter garden walls and entrance lamps.
  for (const x of [-57, 57]) {
    box(1.1, 1.2, 54, paleStone, x, 4.6, 0);
    for (const z of [-22, 0, 22]) {
      cylinder(.12, .16, 5.2, trim, x * .92, 6.6, z, 8);
      add(new THREE.SphereGeometry(.42, 10, 8), gold, x * .92, 9.3, z);
    }
  }

  // The ceremonial entrance faces the Ismoili Somoni Avenue approach to the north.
  architecture.rotation.y = Math.PI;

  group.userData.landmark = 'Kokhi Navruz';
  group.userData.osmWayId = 520874359;
  group.userData.footprintAreaM2 = 7707;
  return group;
}
