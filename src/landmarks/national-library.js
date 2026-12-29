import * as THREE from 'three';

/**
 * Reusable, origin-centred model of the National Library of Tajikistan.
 *
 * Dimensions follow published architectural references:
 * overall frontage ≈167 m, maximum height ≈52 m, four building sections.
 * The model is placed in the live city scene using the mapped OSM location
 * relative to the Dusti Square local-map anchor. Its footprint remains an
 * architectural approximation, not a traced copy of the OSM building polygon.
 *
 * Local axes: X = frontage, Y = up, +Z = principal entrance facade.
 */
export function createNationalLibrary() {
  const root = new THREE.Group();
  root.name = 'National Library of Tajikistan — mapped landmark model';

  const stone = new THREE.MeshStandardMaterial({ color: 0xe7dfc9, roughness: 0.82 });
  const paleStone = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.78 });
  const shadowStone = new THREE.MeshStandardMaterial({ color: 0xbdb39d, roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x668b98, roughness: 0.28, metalness: 0.18, transparent: true, opacity: 0.78
  });
  const darkGlass = new THREE.MeshStandardMaterial({
    color: 0x294b58, roughness: 0.24, metalness: 0.24
  });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x8d7650, metalness: 0.62, roughness: 0.38 });
  const stairMat = new THREE.MeshStandardMaterial({ color: 0xc9bea8, roughness: 0.92 });

  const box = (parent, w, h, d, material, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Four connected volumes: one nine-storey block, two six-storey blocks,
  // and one four-storey block. Their combined frontage is 167 metres.
  const sections = [
    { name: 'A — nine storeys', width: 48, floors: 9, depth: 48, x: -59.5 },
    { name: 'B — six storeys', width: 43, floors: 6, depth: 43, x: -14.0 },
    { name: 'C — six storeys', width: 43, floors: 6, depth: 43, x: 29.0 },
    { name: 'D — four storeys', width: 33, floors: 4, depth: 38, x: 67.0 }
  ];
  const floorHeight = 5.7;

  for (const section of sections) {
    const height = section.floors * floorHeight;
    const volume = new THREE.Group();
    volume.name = section.name;
    volume.position.x = section.x;
    root.add(volume);

    box(volume, section.width, height, section.depth, stone, 0, height / 2 + 1.2, 0);
    box(volume, section.width + 1.2, 1.2, section.depth + 1.2, paleStone, 0, 1.2, 0);
    box(volume, section.width + 1.0, 0.8, section.depth + 0.8, shadowStone, 0, height + 1.6, 0);

    // Recessed vertical window bays and horizontal floor bands.
    const bays = Math.max(4, Math.floor(section.width / 4.6));
    const bayWidth = section.width / bays;
    for (let floor = 0; floor < section.floors; floor++) {
      const y = 3.3 + floor * floorHeight;
      for (let bay = 0; bay < bays; bay++) {
        const x = -section.width / 2 + bayWidth * (bay + 0.5);
        box(volume, bayWidth * 0.68, floorHeight * 0.62, 0.24, glass, x, y, section.depth / 2 + 0.14);
        box(volume, 0.16, floorHeight * 0.72, 0.32, paleStone, x - bayWidth * 0.36, y, section.depth / 2 + 0.12);
        box(volume, 0.16, floorHeight * 0.72, 0.32, paleStone, x + bayWidth * 0.36, y, section.depth / 2 + 0.12);
      }
      box(volume, section.width - 1.4, 0.24, 0.42, paleStone, 0, 2.65 + floor * floorHeight, section.depth / 2 + 0.13);
    }

    // The side elevations carry narrower, regularly spaced windows.
    for (const side of [-1, 1]) {
      const sideBays = Math.max(3, Math.floor(section.depth / 6));
      for (let floor = 0; floor < section.floors; floor++) {
        for (let bay = 0; bay < sideBays; bay++) {
          const z = -section.depth / 2 + (bay + 0.5) * section.depth / sideBays;
          box(volume, 0.22, floorHeight * 0.58, 1.7, glass, side * (section.width / 2 + 0.12), 3.25 + floor * floorHeight, z);
        }
      }
    }
  }

  // The open-book expression: two shallow angled roof wings around the
  // taller central spine, with fine parallel ribs suggesting pages.
  const bookWingL = box(root, 76, 1.15, 25, paleStone, -37.5, 51.6, -8);
  bookWingL.rotation.z = -0.055;
  const bookWingR = box(root, 76, 1.15, 25, paleStone, 37.5, 51.6, -8);
  bookWingR.rotation.z = 0.055;
  for (let i = 0; i < 17; i++) {
    const x = -76 + i * 4.75;
    const rib = box(root, 0.22, 0.35, 22, shadowStone, x, 52.35, -8);
    rib.rotation.z = x < 0 ? -0.055 : 0.055;
  }
  box(root, 5.5, 53.0, 27, paleStone, 0, 27.0, -8);

  // Main ceremonial entrance, facing +Z.
  box(root, 36, 3.2, 8, paleStone, 0, 2.0, 27.0);
  box(root, 28, 0.7, 3.2, shadowStone, 0, 4.0, 30.5);
  for (let i = 0; i < 8; i++) {
    const width = 34 - i * 2.0;
    const step = box(root, width, 0.42, 2.1, stairMat, 0, 0.21 + i * 0.42, 31.0 + i * 2.0);
    step.receiveShadow = true;
  }

  // Tall entrance glazing and a colonnade across the central frontage.
  box(root, 22, 17, 0.55, darkGlass, 0, 13.2, 24.35);
  for (let i = 0; i < 9; i++) {
    const x = -17.5 + i * 4.375;
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.62, 17.5, 16),
      paleStone
    );
    column.position.set(x, 12.0, 26.2);
    column.castShadow = true;
    root.add(column);
    box(root, 1.5, 0.55, 1.5, shadowStone, x, 3.25, 26.2);
    box(root, 1.55, 0.55, 1.55, paleStone, x, 20.75, 26.2);
  }

  // Twenty-two sculptural busts on individual facade brackets.
  for (let i = 0; i < 22; i++) {
    const x = -73.5 + i * 7.0;
    const section = sections.find(s => x >= s.x - s.width / 2 && x <= s.x + s.width / 2);
    const bustY = (section?.floors ?? 6) * floorHeight - 9.0;
    // Each wing has a different depth; keep every bust attached to its own facade.
    const facadeZ = (section?.depth ?? 43) / 2 + 0.14;
    box(root, 1.25, 0.9, 0.55, bronze, x, bustY, facadeZ + 0.22);
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.72, 12, 8), bronze);
    shoulders.scale.set(1.0, 0.62, 0.55);
    shoulders.position.set(x, bustY + 1.0, facadeZ + 0.48);
    shoulders.castShadow = true;
    root.add(shoulders);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bronze);
    head.scale.set(0.78, 1.12, 0.72);
    head.position.set(x, bustY + 2.05, facadeZ + 0.52);
    head.castShadow = true;
    root.add(head);
  }

  // Forecourt paving slab, aligned with the entrance.
  box(root, 112, 0.22, 48, stairMat, 0, 0.02, 55);
  return root;
}
