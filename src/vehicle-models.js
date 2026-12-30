import * as THREE from 'three';

const VEHICLE_TYPES = [
  { name: 'van', width: 2.02, length: 5.94, halfTrack: 0.855, plate: [0.761, -2.945] },
  { name: 'suv', width: 1.88, length: 4.65, halfTrack: 0.810, plate: [0.810, -2.326] },
  { name: 'compact', width: 1.80, length: 4.10, halfTrack: 0.770, plate: [0.758, -2.042] },
  { name: 'estate', width: 1.85, length: 4.70, halfTrack: 0.785, plate: [0.714, -2.347] },
  { name: 'sedan', width: 1.84, length: 4.88, halfTrack: 0.795, plate: [0.596, -2.451] }
];

// Material IDs are retained from the packed source mesh. The final source
// shader can be layered on later without having to decode traffic.bin again.
const MATERIALS = {
  1: [0x263c50, 0.32, 0.48],  // painted body
  2: [0x17394b, 0.18, 0.28],  // glazing
  3: [0x25292d, 0.58, 0.12],  // trim / interior
  4: [0x111315, 0.86, 0.02],  // rubber
  5: [0xfff0c9, 0.24, 0.08],  // front lamps
  6: [0x9f171b, 0.28, 0.06],  // brake lamps
  7: [0x641116, 0.3, 0.04],   // rear lamps
  8: [0xffa52b, 0.28, 0.04],  // indicators
  9: [0x33383b, 0.5, 0.2],
  10: [0x24282b, 0.65, 0.08],
  11: [0x171a1d, 0.7, 0.04],
  12: [0x777d80, 0.38, 0.55],
  13: [0x777d80, 0.38, 0.55],
  14: [0x1d2429, 0.62, 0.08],
  15: [0xe9e9e2, 0.5, 0.02]
};

function makeMaterials() {
  const materials = [];
  for (let id = 0; id <= 15; id++) {
    const [color, roughness, metalness] = MATERIALS[id] || [0x34383b, 0.7, 0.05];
    materials.push(new THREE.MeshStandardMaterial({
      color, roughness, metalness,
      side: THREE.DoubleSide
    }));
  }
  return materials;
}

function decodeLod(view, offset, vertexCount, indexCount, type, lod) {
  const vertexBytes = vertexCount * 12;
  if (offset + vertexBytes + indexCount * 2 > view.byteLength) {
    throw new Error(`traffic.bin: truncated geometry for ${type.name} LOD ${lod}`);
  }

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const materialIds = new Uint8Array(vertexCount);
  const axleCodes = new Uint8Array(vertexCount);
  const data = new DataView(view.buffer, view.byteOffset + offset, vertexBytes);

  for (let i = 0; i < vertexCount; i++) {
    const start = i * 12;
    for (let axis = 0; axis < 3; axis++) {
      positions[i * 3 + axis] = data.getInt16(start + axis * 2, true) / 10000;
      normals[i * 3 + axis] = data.getInt8(start + 6 + axis) / 127;
    }
    const code = data.getUint8(start + 9) + 32 * data.getUint8(start + 10);
    materialIds[i] = code % 32;
    axleCodes[i] = code;
  }

  const indexOffset = offset + vertexBytes;
  const indices = new Uint16Array(view.buffer, view.byteOffset + indexOffset, indexCount);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('sourceMaterialId', new THREE.BufferAttribute(materialIds, 1));
  geometry.setAttribute('sourceAxleCode', new THREE.BufferAttribute(axleCodes, 1));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));

  // Every source triangle uses one material ID. Group consecutive triangles
  // by that ID while retaining the original indexed vertex data.
  let groupStart = 0;
  let activeId = materialIds[indices[0]];
  for (let triangle = 1; triangle < indexCount / 3; triangle++) {
    const nextId = materialIds[indices[triangle * 3]];
    if (nextId !== activeId) {
      geometry.addGroup(groupStart, triangle * 3 - groupStart, activeId);
      groupStart = triangle * 3;
      activeId = nextId;
    }
  }
  if (indexCount) geometry.addGroup(groupStart, indexCount - groupStart, activeId);

  geometry.computeBoundingSphere();
  return {
    geometry,
    nextOffset: indexOffset + indexCount * 2,
    vertexCount,
    indexCount,
    lod
  };
}

/**
 * Decode the original Babylon.js traffic.bin vehicle geometry into Three.js.
 * The returned five entries each contain near/far source LOD meshes.
 */
export function decodeOriginalVehicleFleet(arrayBuffer) {
  if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength < 240) {
    throw new TypeError('traffic.bin must be an ArrayBuffer with a 60-float header');
  }
  const view = new DataView(arrayBuffer);
  const header = new Float32Array(arrayBuffer, 0, 60);
  let offset = 240;
  const materials = makeMaterials();
  const fleet = [];

  for (let lod = 0; lod < 10; lod++) {
    const type = VEHICLE_TYPES[lod % VEHICLE_TYPES.length];
    const vertexCount = header[lod * 6];
    const indexCount = header[lod * 6 + 1];
    if (!Number.isInteger(vertexCount) || !Number.isInteger(indexCount) ||
        vertexCount < 4 || indexCount < 3) {
      throw new Error(`traffic.bin: invalid header for ${type.name} LOD ${lod}`);
    }

    const decoded = decodeLod(view, offset, vertexCount, indexCount, type, lod);
    decoded.wheelRadius = header[lod * 6 + 2];
    decoded.frontAxleZ = header[lod * 6 + 3];
    decoded.rearAxleZ = -header[lod * 6 + 5];
    offset = decoded.nextOffset;
    const entryIndex = Math.floor(lod / 5);
    if (!fleet[lod % 5]) {
      fleet[lod % 5] = {
        ...type,
        wheelRadius: header[lod * 6 + 2],
        frontAxleZ: header[lod * 6 + 3],
        rearAxleZ: -header[lod * 6 + 5],
        materials,
        lods: []
      };
    }
    fleet[lod % 5].lods[entryIndex] = decoded;
  }

  if (offset !== arrayBuffer.byteLength) {
    throw new Error(`traffic.bin: unexpected trailing data (${arrayBuffer.byteLength - offset} bytes)`);
  }
  return fleet;
}

export async function loadOriginalVehicleFleet(url = '/assets/traffic.bin') {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Не удалось загрузить оригинальные модели машин: HTTP ${response.status}`);
  return decodeOriginalVehicleFleet(await response.arrayBuffer());
}


/**
 * Create an independently animated Three.js instance from the decoded source.
 * Geometry is cloned per instance because the original packed mesh stores
 * wheel vertices in the same buffer as the body. Only vertices marked with
 * axle codes 32..63 (front) and 64+ (rear) are rotated.
 */
export function createOriginalVehicleInstance(vehicle) {
  if (!vehicle || !Array.isArray(vehicle.lods) || vehicle.lods.length !== 2) {
    throw new TypeError('Ожидается оригинальная модель машины с двумя LOD');
  }

  const group = new THREE.Group();
  group.name = `original-vehicle-${vehicle.name}`;
  const animated = [];

  for (let lodIndex = 0; lodIndex < vehicle.lods.length; lodIndex++) {
    const source = vehicle.lods[lodIndex];
    if (!source || !source.geometry) {
      throw new Error(`Не найден LOD ${lodIndex} для ${vehicle.name}`);
    }

    const geometry = source.geometry.clone();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const axle = geometry.getAttribute('sourceAxleCode');
    const basePositions = new Float32Array(position.array);
    const baseNormals = new Float32Array(normal.array);
    const mesh = new THREE.Mesh(geometry, vehicle.materials);
    mesh.name = `${vehicle.name}-lod-${lodIndex}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = lodIndex === 0;
    group.add(mesh);

    animated.push({
      position,
      normal,
      axle,
      basePositions,
      baseNormals,
      wheelRadius: source.wheelRadius,
      frontAxleZ: source.frontAxleZ,
      rearAxleZ: source.rearAxleZ
    });
  }

  group.setLod = (lodIndex) => {
    const selected = lodIndex === 1 ? 1 : 0;
    group.children.forEach((mesh, index) => {
      mesh.visible = index === selected;
    });
  };

  group.updateWheelSpin = (angle) => {
    if (!Number.isFinite(angle)) return;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);

    for (const data of animated) {
      const { position, normal, axle, basePositions, baseNormals } = data;
      for (let i = 0; i < axle.count; i++) {
        const code = axle.getX(i);
        const start = i * 3;
        if (code < 32) {
          position.array[start] = basePositions[start];
          position.array[start + 1] = basePositions[start + 1];
          position.array[start + 2] = basePositions[start + 2];
          normal.array[start] = baseNormals[start];
          normal.array[start + 1] = baseNormals[start + 1];
          normal.array[start + 2] = baseNormals[start + 2];
          continue;
        }

        const axleZ = code >= 64 ? data.rearAxleZ : data.frontAxleZ;
        const dy = basePositions[start + 1] - data.wheelRadius;
        const dz = basePositions[start + 2] - axleZ;
        position.array[start + 1] = data.wheelRadius + dy * cos - dz * sin;
        position.array[start + 2] = axleZ + dy * sin + dz * cos;

        const ny = baseNormals[start + 1];
        const nz = baseNormals[start + 2];
        normal.array[start + 1] = ny * cos - nz * sin;
        normal.array[start + 2] = ny * sin + nz * cos;
      }
      position.needsUpdate = true;
      normal.needsUpdate = true;
      data.position.array && data.position.setUsage(THREE.DynamicDrawUsage);
      data.normal.array && data.normal.setUsage(THREE.DynamicDrawUsage);
    }
  };

  group.userData.vehicleType = vehicle.name;
  group.userData.dimensions = {
    width: vehicle.width,
    length: vehicle.length,
    halfTrack: vehicle.halfTrack
  };
  group.userData.wheelRadius = vehicle.wheelRadius;
  return group;
}
