import * as THREE from 'three';

/**
 * Architectural study model of the Palace of Nations (Qasri Millat), Dushanbe.
 * The official Tajikistan tourism reference describes a symmetrical white
 * neoclassical palace, four floors, a central gilded dome and 20 m columns.
 * This is a visual approximation; its footprint and map placement must be
 * aligned to the verified OSM building polygon before adding it to the city.
 *
 * Local axes: X = facade width, Y = up, +Z = principal entrance facade.
 */
export function createPalaceOfNations() {
  const root = new THREE.Group();
  root.name = 'Palace of Nations — architectural study model';

  const white = new THREE.MeshStandardMaterial({ color: 0xeee9dc, roughness: 0.78 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xd5cbb8, roughness: 0.82 });
  const shadow = new THREE.MeshStandardMaterial({ color: 0xa99f8d, roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x496b79, roughness: 0.25, metalness: 0.18 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc79b35, roughness: 0.34, metalness: 0.68 });
  const darkGold = new THREE.MeshStandardMaterial({ color: 0x92702b, roughness: 0.4, metalness: 0.58 });

  const box = (parent, w, h, d, material, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Broad symmetrical four-storey wings and a taller central ceremonial block.
  const wingWidth = 42;
  const wingDepth = 42;
  const wingHeight = 22;
  for (const side of [-1, 1]) {
    const x = side * 43;
    box(root, wingWidth, wingHeight, wingDepth, white, x, wingHeight / 2 + 1.2, -2);
    box(root, wingWidth + 1.8, 1.0, wingDepth + 1.8, trim, x, 1.2, -2);
    box(root, wingWidth + 1.5, 1.0, wingDepth + 1.5, trim, x, wingHeight + 1.7, -2);
    for (let floor = 0; floor < 4; floor++) {
      const y = 4.0 + floor * 5.0;
      for (let bay = 0; bay < 6; bay++) {
        const wx = x - 16.5 + bay * 6.6;
        box(root, 2.45, 3.25, 0.22, glass, wx, y, 19.15);
        box(root, 0.22, 3.8, 0.34, trim, wx - 1.38, y, 19.12);
        box(root, 0.22, 3.8, 0.34, trim, wx + 1.38, y, 19.12);
        box(root, 2.8, 0.28, 0.42, trim, wx, y - 2.0, 19.12);
      }
    }
    for (let bay = 0; bay < 5; bay++) {
      const z = -18 + bay * 8;
      box(root, 0.22, 3.4, 2.8, glass, x + side * 21.15, 5.0, z);
      box(root, 0.34, 3.8, 0.22, trim, x + side * 21.15, 5.0, z - 1.55);
    }
  }

  // Central block, layered cornice and raised ceremonial entrance.
  box(root, 46, 27, 48, white, 0, 14.7, -2);
  box(root, 48, 1.2, 50, trim, 0, 2.0, -2);
  box(root, 49, 1.2, 51, trim, 0, 28.5, -2);
  box(root, 38, 2.0, 4.0, white, 0, 30.0, -2);
  box(root, 28, 1.0, 3.0, trim, 0, 31.4, -2);

  // Main entrance glazing and the ceremonial 20 m colonnade.
  box(root, 23, 19, 0.5, glass, 0, 11.5, 22.3);
  for (let i = 0; i < 10; i++) {
    const x = -22.5 + i * 5.0;
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 1.02, 20, 20),
      white
    );
    column.position.set(x, 11.2, 25.0);
    column.castShadow = true;
    root.add(column);
    const capital = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.1, 0.8, 20), trim);
    capital.position.set(x, 21.0, 25.0);
    capital.castShadow = true;
    root.add(capital);
    box(root, 2.2, 0.65, 2.2, trim, x, 1.0, 25.0);
  }

  // Central pediment and shallow gilded dome.
  const pediment = new THREE.Mesh(new THREE.ConeGeometry(19, 7.5, 4), white);
  pediment.rotation.y = Math.PI / 4;
  pediment.scale.set(1.55, 1, 0.32);
  pediment.position.set(0, 34.6, 21.5);
  pediment.castShadow = true;
  root.add(pediment);

  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.5, 2.0, 32), darkGold);
  domeBase.position.set(0, 31.5, -2);
  domeBase.castShadow = true;
  root.add(domeBase);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(12.0, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2),
    gold
  );
  dome.position.set(0, 32.5, -2);
  dome.scale.y = 0.78;
  dome.castShadow = true;
  root.add(dome);

  // Crowned lantern and a flag mast above the dome.
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.8, 3.2, 12), white);
  lantern.position.set(0, 43.0, -2);
  lantern.castShadow = true;
  root.add(lantern);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 11, 8), darkGold);
  mast.position.set(0, 50.0, -2);
  root.add(mast);
  const flag = new THREE.Group();
  const red = new THREE.MeshBasicMaterial({ color: 0xd62835, side: THREE.DoubleSide });
  const whiteFlag = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const green = new THREE.MeshBasicMaterial({ color: 0x168447, side: THREE.DoubleSide });
  for (const [material, y] of [[red, 2.4], [whiteFlag, 1.6], [green, 0.8]]) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.8), material);
    stripe.position.set(1.95, y, 0);
    flag.add(stripe);
  }
  flag.position.set(0.1, 54.2, -2);
  root.add(flag);

  // Wide ceremonial stair approach and a low forecourt plinth.
  box(root, 58, 0.6, 12, shadow, 0, 0.35, 32);
  box(root, 54, 0.5, 10, trim, 0, 0.9, 32);
  for (let i = 0; i < 8; i++) {
    box(root, 42 - i * 1.2, 0.36, 2.0, trim, 0, 0.18 + i * 0.36, 27 + i * 2.0);
  }

  return root;
}
