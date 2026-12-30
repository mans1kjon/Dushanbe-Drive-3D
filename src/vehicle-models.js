import * as THREE from 'three';

const VEHICLE_TYPES = [
  { name: 'van', width: 2.02, length: 5.94, halfTrack: 0.855, plate: [0.761, -2.945] },
  { name: 'suv', width: 1.88, length: 4.65, halfTrack: 0.810, plate: [0.810, -2.326] },
  { name: 'compact', width: 1.80, length: 4.10, halfTrack: 0.770, plate: [0.758, -2.042] },
  { name: 'estate', width: 1.85, length: 4.70, halfTrack: 0.785, plate: [0.714, -2.347] },
  { name: 'sedan', width: 1.84, length: 4.88, halfTrack: 0.795, plate: [0.596, -2.451] }
];

// Source material IDs follow the original Babylon.js traffic shader:
// 1 paint, 2 glazing, 3 cabin/trim, 4 tyres, 5 headlamps,
// 6 brake lamps, 7 rear lamps, 8 indicators, 9-14 metal/interior trim.
const MATERIALS = {
  0: [0x252a30, 0.72, 0.08],
  1: [0xd4d7d8, 0.27, 0.58],
  2: [0x142334, 0.16, 0.22],
  3: [0x30343a, 0.56, 0.12],
  4: [0x090b0e, 0.91, 0.01],
  5: [0xfff2d5, 0.2, 0.05],
  6: [0xff2818, 0.24, 0.03],
  7: [0xa90d18, 0.27, 0.04],
  8: [0xff9b20, 0.25, 0.03],
  9: [0x555d66, 0.31, 0.72],
  10: [0x252b33, 0.55, 0.2],
  11: [0x11151a, 0.67, 0.08],
  12: [0x92999e, 0.3, 0.76],
  13: [0x777f85, 0.36, 0.68],
  14: [0x1a2027, 0.48, 0.28],
  15: [0xe5e5dc, 0.42, 0.12]
};
const PAINT_PALETTE = [
  0xd4d7d8, 0x353d4c, 0x174166, 0xa2a3a2,
  0x761927, 0xe5e1d8, 0x2e353c, 0x7d8b94,
  0x203c42, 0xb8a595, 0x181e25, 0xc4c6cf
];

function makeMaterials() {
  const materials = [];
  for (let id = 0; id <= 15; id++) {
    const [color, roughness, metalness] = MATERIALS[id] || [0x34383b, 0.7, 0.05];
    const material = id === 1
      ? new THREE.MeshPhysicalMaterial({
          color, roughness: 0.22, metalness: 0.62,
          clearcoat: 0.98, clearcoatRoughness: 0.12,
          envMapIntensity: 1.55, side: THREE.DoubleSide
        })
      : id === 2
        ? new THREE.MeshPhysicalMaterial({
            color: 0x172b40, roughness: 0.14, metalness: 0.08,
            transparent: true, opacity: 0.88, depthWrite: false,
            clearcoat: 0.68, clearcoatRoughness: 0.1,
            envMapIntensity: 0.95, side: THREE.DoubleSide
          })
        : new THREE.MeshStandardMaterial({
            color, roughness, metalness, side: THREE.DoubleSide
          });
    if (id === 1) {
      material.metalness = 0.58;
      material.roughness = 0.25;
      material.envMapIntensity = 1.25;
    } else if (id === 2) {
      material.color.setHex(0x172b40);
      material.roughness = 0.14;
      material.metalness = 0.08;
    } else if (id === 5) {
      material.emissive.setHex(0xffe5ae);
      material.emissiveIntensity = 0.32;
    } else if (id === 6 || id === 7) {
      material.emissive.setHex(id === 6 ? 0x8e0804 : 0x420006);
      material.emissiveIntensity = id === 6 ? 0.28 : 0.18;
    } else if (id === 8) {
      material.emissive.setHex(0x8d3d00);
      material.emissiveIntensity = 0.2;
    }
    materials.push(material);
  }
  materials.push(materials[8].clone(), materials[8].clone()); // 16 left indicator, 17 right indicator
  return materials;
}

function makePlateMesh(vehicle, routeId) {
  const [centerY, frontZ] = vehicle.plate;
  const geometry = new THREE.BufferGeometry();
  const halfWidth = 0.2665, halfHeight = 0.056;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -halfWidth, centerY + halfHeight, frontZ - 0.006,
     halfWidth, centerY + halfHeight, frontZ - 0.006,
     halfWidth, centerY - halfHeight, frontZ - 0.006,
    -halfWidth, centerY - halfHeight, frontZ - 0.006
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();

  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(3, 4, 378, 72, 5);
  ctx.fill();
  ctx.strokeStyle = '#1b2026';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Tajikistan's current civilian plate: flag and TJ at left, then
  // four digits, two letters and the two-digit regional code.
  ctx.fillStyle = '#d71920'; ctx.fillRect(10, 10, 42, 15);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(10, 25, 42, 15);
  ctx.fillStyle = '#168443'; ctx.fillRect(10, 40, 42, 15);
  ctx.fillStyle = '#d6ad45';
  ctx.beginPath();
  ctx.moveTo(24, 37); ctx.lineTo(28, 29); ctx.lineTo(32, 36);
  ctx.lineTo(36, 29); ctx.lineTo(40, 37); ctx.lineTo(39, 40);
  ctx.lineTo(25, 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d6ad45';
  for (let star = 0; star < 7; star++) {
    ctx.beginPath();
    ctx.arc(25 + star * 2.3, 26 + (star % 2) * 1.2, 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#111820';
  ctx.font = 'bold 16px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('TJ', 31, 69);
  ctx.fillRect(59, 8, 2, 64);

  const serial = String((routeId * 421 + 285) % 9999 + 1).padStart(4, '0');
  const suffixes = ['AB', 'AK', 'BM', 'DA', 'KK', 'MA', 'TO', 'HJ', 'DY', 'XZ', 'BE', 'OE', 'PA', 'TX'];
  const suffix = suffixes[(routeId * 3) % suffixes.length];
  const regions = ['01', '01', '01', '05', '02', '03', '04', '07', '08'];
  const region = regions[(routeId * 7) % regions.length];
  ctx.fillStyle = '#111820';
  ctx.font = '700 34px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(`${serial} ${suffix} ${region}`, 222, 54, 306);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({
    map: texture, roughness: 0.48, metalness: 0.02,
    side: THREE.DoubleSide
  });
  const plate = new THREE.Mesh(geometry, material);
  plate.name = `${vehicle.name}-registration-plate`;
  plate.castShadow = false;
  plate.receiveShadow = true;
  plate.userData.dispose = () => { geometry.dispose(); material.dispose(); texture.dispose(); };
  return plate;
}

// Restore small supplemental panels omitted from the packed source shells.
// The source fleet adds these per LOD to close rear glazing, mirror seams,
// and sedan rear-light details. Geometry remains part of the same draw mesh.
function supplementalPanels(lod) {
  const panels = [];
  const panel = (id, a, b, c, d, normal = [0, 0, -1]) =>
    panels.push({ id, points: [a, b, c, d], normal });

  if (lod >= 6) {
    const [outside, cy, cz] = [
      [1.02, 1.16, .52], [.966, 1.05, .48], [.99, 1.04, .47], [1, 1.04, .745]
    ][lod - 6];
    for (const side of [-1, 1]) {
      const x = side * outside;
      panel(3, [side * .72, cy - .077, cz], [x, cy - .014, cz],
        [x, cy + .022, cz], [side * .72, cy - .032, cz]);
    }
    const [a, b, y, z, t, u] = [
      [.695, .611, 1.179, .783, 1.534, .235],
      [.651, .588, 1.09, .711, 1.345, .261],
      [.672, .615, 1.08, .717, 1.365, .174],
      [.621, .555, 1.054, .866, 1.322, .297]
    ][lod - 6];
    panel(2, [-a, y, z], [a, y, z], [b, t, u], [-b, t, u], [0, (z - u) / (t - y), 1]);
  }

  if (lod === 5) {
    for (const x of [-.008, -.81, .81]) {
      panel(14, [x, .77, -2.935], [x + .013, .77, -2.935],
        [x + .013, 2.38, -2.932], [x, 2.38, -2.932]);
    }
    panel(14, [-.39, 1.26, -2.944], [-.15, 1.26, -2.944],
      [-.15, 1.323, -2.944], [-.39, 1.323, -2.944]);
  }

  if (lod === 6 || lod === 8 || lod === 9) {
    const [a, b, y, z, t, u, slope] = lod === 6
      ? [.619, .553, 1.238, -2.246, 1.5, -2.124, .45]
      : lod === 8
        ? [.577, .532, 1.055, -2.30, 1.336, -2.251, .15]
        : [.582, .523, 1.116, -1.714, 1.348, -1.053, 2.85];
    panel(2, [-a, y, z], [a, y, z], [b, t, u], [-b, t, u], [0, slope, -1]);
  }

  if (lod === 9) {
    for (const side of [-1, 1]) {
      for (const [x, z, r, k] of [[.46, 2.374, .708, 2.346], [.708, 2.346, .84, 2.284]]) {
        panel(5, [side * x, .735, z], [side * r, .735, k],
          [side * r, .759, k], [side * x, .759, z], [0, 0, 1]);
      }
    }
  }
  return panels;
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
  const panels = supplementalPanels(lod);
  const baseIndexCount = indices.length;
  if (panels.length) {
    const extraPositions = new Float32Array(panels.length * 12);
    const extraNormals = new Float32Array(panels.length * 12);
    const extraIndices = new Uint16Array(panels.length * 6);
    panels.forEach(({ points, normal }, panelIndex) => {
      for (let corner = 0; corner < 4; corner++) {
        extraPositions.set(points[corner], panelIndex * 12 + corner * 3);
        extraNormals.set(normal, panelIndex * 12 + corner * 3);
      }
      const vertex = vertexCount + panelIndex * 4;
      extraIndices.set([vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3], panelIndex * 6);
    });
    const mergedPositions = new Float32Array(positions.length + extraPositions.length);
    mergedPositions.set(positions); mergedPositions.set(extraPositions, positions.length);
    const mergedNormals = new Float32Array(normals.length + extraNormals.length);
    mergedNormals.set(normals); mergedNormals.set(extraNormals, normals.length);
    const mergedMaterialIds = new Uint8Array(vertexCount + panels.length * 4);
    mergedMaterialIds.set(materialIds);
    panels.forEach((entry, panelIndex) => mergedMaterialIds.fill(entry.id, vertexCount + panelIndex * 4, vertexCount + (panelIndex + 1) * 4));
    const mergedAxleCodes = new Uint8Array(vertexCount + panels.length * 4);
    mergedAxleCodes.set(axleCodes);
    geometry.setAttribute('position', new THREE.BufferAttribute(mergedPositions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(mergedNormals, 3));
    geometry.setAttribute('sourceMaterialId', new THREE.BufferAttribute(mergedMaterialIds, 1));
    geometry.setAttribute('sourceAxleCode', new THREE.BufferAttribute(mergedAxleCodes, 1));
    const mergedIndices = new Uint16Array(indices.length + extraIndices.length);
    mergedIndices.set(indices); mergedIndices.set(extraIndices, indices.length);
    geometry.setIndex(new THREE.BufferAttribute(mergedIndices, 1));
  } else {
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
  }

  // Every source triangle uses one material ID. Group consecutive triangles
  // by that ID while retaining the original indexed vertex data.
  const triangleMaterial = triangle => {
    const ia = indices[triangle * 3], ib = indices[triangle * 3 + 1], ic = indices[triangle * 3 + 2];
    const id = materialIds[ia];
    if (id !== 8) return id;
    const centerX = (positions[ia * 3] + positions[ib * 3] + positions[ic * 3]) / 3;
    return centerX < 0 ? 16 : 17;
  };
  let groupStart = 0;
  let activeId = indexCount ? triangleMaterial(0) : 0;
  for (let triangle = 1; triangle < indexCount / 3; triangle++) {
    const nextId = triangleMaterial(triangle);
    if (nextId !== activeId) {
      geometry.addGroup(groupStart, triangle * 3 - groupStart, activeId);
      groupStart = triangle * 3;
      activeId = nextId;
    }
  }
  if (indexCount) geometry.addGroup(groupStart, indexCount - groupStart, activeId);
  panels.forEach((entry, panelIndex) => geometry.addGroup(baseIndexCount + panelIndex * 6, 6, entry.id));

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
    decoded.rearAxleZ = header[lod * 6 + 5];
    offset = decoded.nextOffset;
    const entryIndex = Math.floor(lod / 5);
    if (!fleet[lod % 5]) {
      fleet[lod % 5] = {
        ...type,
        wheelRadius: header[lod * 6 + 2],
        frontAxleZ: header[lod * 6 + 3],
        rearAxleZ: header[lod * 6 + 5],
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

const fleetLoadPromises = new Map();
export function loadOriginalVehicleFleet(url = '/assets/traffic.bin') {
  if (!fleetLoadPromises.has(url)) {
    const promise = (async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Не удалось загрузить оригинальные модели машин: HTTP ${response.status}`);
      return decodeOriginalVehicleFleet(await response.arrayBuffer());
    })().catch(error => {
      fleetLoadPromises.delete(url);
      throw error;
    });
    fleetLoadPromises.set(url, promise);
  }
  return fleetLoadPromises.get(url);
}

/**
 * Create an independently animated Three.js instance from the decoded source.
 * Geometry is cloned per instance because the original packed mesh stores
 * wheel vertices in the same buffer as the body. Only vertices marked with
 * axle codes 32..63 (front) and 64+ (rear) are rotated.
 */
export function createOriginalVehicleInstance(vehicle, routeId = 0) {
  if (!vehicle || !Array.isArray(vehicle.lods) || vehicle.lods.length !== 2) {
    throw new TypeError('Ожидается оригинальная модель машины с двумя LOD');
  }

  const group = new THREE.Group();
  group.name = `original-vehicle-${vehicle.name}`;
  // Paired dipped-beam spotlights. The traffic controller enables them only
  // for nearby vehicles at night to keep the mobile lighting budget bounded.
  const headlightBeams = [];
  for (const side of [-1, 1]) {
    const target = new THREE.Object3D();
    target.position.set(side * 1.35, .08, -28);
    group.add(target);
    const beam = new THREE.SpotLight(0xffe6c4, 0, 62, Math.PI / 13, .8, 2);
    beam.name = `${vehicle.name}-${side < 0 ? 'left' : 'right'}-dipped-beam`;
    beam.position.set(side * .64, .76, -2.05);
    beam.target = target;
    beam.castShadow = false;
    beam.visible = false;
    group.add(beam);
    headlightBeams.push(beam);
  }
  // Match the original fleet's minimum traffic-car width scaling.
  group.scale.x = Math.max(1.94, vehicle.width) / vehicle.width;
  const animated = [];
  const lodMeshes = [];
  const dynamicMaterialIndices = [1, 2, 5, 6, 7, 16, 17];
  const instanceMaterials = vehicle.materials.slice();
  for (const index of dynamicMaterialIndices) {
    if (vehicle.materials[index]) instanceMaterials[index] = vehicle.materials[index].clone();
  }
  const dynamicMaterials = dynamicMaterialIndices
    .map(index => instanceMaterials[index])
    .filter(Boolean);
  const fleetTypeIndex = routeId % VEHICLE_TYPES.length;
  const paintIndex = (routeId * 7 + fleetTypeIndex * 3) % PAINT_PALETTE.length;
  instanceMaterials[1].color.setHex(PAINT_PALETTE[paintIndex]);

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
    const wheelVertexIndices = [];
    const wheelAxleCodes = [];
    for (let vertex = 0; vertex < axle.count; vertex++) {
      const code = axle.getX(vertex);
      if (code >= 32) {
        wheelVertexIndices.push(vertex);
        wheelAxleCodes.push(code);
      }
    }
    position.setUsage(THREE.DynamicDrawUsage);
    normal.setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.Mesh(geometry, instanceMaterials);
    mesh.name = `${vehicle.name}-lod-${lodIndex}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = lodIndex === 0;
    group.add(mesh);
    lodMeshes.push(mesh);

    animated.push({
      position,
      normal,
      axle,
      basePositions,
      baseNormals,
      wheelVertexIndices,
      wheelAxleCodes,
      wheelRadius: source.wheelRadius,
      frontAxleZ: source.frontAxleZ,
      rearAxleZ: source.rearAxleZ
    });
  }

  let cockpitMode = false;
  group.setCockpitMode = (enabled) => {
    const on = !!enabled;
    if (on === cockpitMode) return;
    cockpitMode = on;
    if (instanceMaterials[2]) instanceMaterials[2].opacity = on ? 0.22 : 0.88;
  };

  let brakeState = -1;
  let rearLightsState = null;
  let headlightsState = null;
  let headlightBeamState = null;
  let indicatorLeftState = null, indicatorRightState = null, indicatorBlinkState = null;

  group.setBrake = (amount) => {
    const pressure = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    if (Math.abs(pressure - brakeState) < .015) return;
    brakeState = pressure;
    instanceMaterials[6].emissiveIntensity = 0.12 + pressure * 1.35;
  };

  group.setRearLights = (enabled) => {
    const on = !!enabled;
    if (on === rearLightsState) return;
    rearLightsState = on;
    instanceMaterials[7].emissiveIntensity = on ? 0.72 : 0.12;
  };

  group.setPaintColor = (color) => {
    if (instanceMaterials[1]) instanceMaterials[1].color.set(color);
  };

  group.setHeadlights = (enabled) => {
    const on = !!enabled;
    if (on === headlightsState) return;
    headlightsState = on;
    instanceMaterials[5].emissive.setHex(on ? 0xffe4a8 : 0xffe5ae);
    instanceMaterials[5].emissiveIntensity = on ? 2.1 : 0.32;
    instanceMaterials[5].color.setHex(on ? 0xffffff : 0xfff2d5);
  };
  group.setHeadlightBeam = (enabled) => {
    const on = !!enabled;
    if (on === headlightBeamState) return;
    headlightBeamState = on;
    for (const beam of headlightBeams) {
      beam.visible = on;
      beam.intensity = on ? 30 : 0;
    }
  };

  group.setLod = (lodIndex) => {
    const selected = lodIndex === 1 ? 1 : 0;
    lodMeshes.forEach((mesh, index) => {
      mesh.visible = index === selected;
    });
  };

  group.setIndicators = (left, right, on) => {
    const leftOn = !!left && !!on, rightOn = !!right && !!on, blinkOn = !!on;
    if (leftOn === indicatorLeftState && rightOn === indicatorRightState && blinkOn === indicatorBlinkState) return;
    indicatorLeftState = leftOn;
    indicatorRightState = rightOn;
    indicatorBlinkState = blinkOn;
    instanceMaterials[16].emissiveIntensity = leftOn ? 1.65 : 0.03;
    instanceMaterials[17].emissiveIntensity = rightOn ? 1.65 : 0.03;
    instanceMaterials[16].color.setHex(leftOn ? 0xffb12a : 0xff9b20);
    instanceMaterials[17].color.setHex(rightOn ? 0xffb12a : 0xff9b20);
  };

  group.updateWheelSpin = (angle) => {
    if (!Number.isFinite(angle)) return;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);

    for (const data of animated) {
      const { position, normal, basePositions, baseNormals, wheelVertexIndices, wheelAxleCodes } = data;
      for (let wheelIndex = 0; wheelIndex < wheelVertexIndices.length; wheelIndex++) {
        const i = wheelVertexIndices[wheelIndex];
        const code = wheelAxleCodes[wheelIndex];
        const start = i * 3;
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
    }
  };

  const plate = makePlateMesh(vehicle, routeId);
  group.add(plate);
  // The original helper coordinates the front plate; mirror its position to
  // the opposite end so traffic vehicles carry both front and rear plates.
  const rearGeometry = plate.geometry.clone();
  const rearPosition = rearGeometry.getAttribute('position');
  const rearOffset = -2 * vehicle.plate[1];
  for (let i = 0; i < rearPosition.count; i++) {
    rearPosition.setZ(i, rearPosition.getZ(i) + rearOffset);
  }
  rearPosition.needsUpdate = true;
  rearGeometry.computeBoundingSphere();
  const rearPlate = new THREE.Mesh(rearGeometry, plate.material);
  rearPlate.name = `${vehicle.name}-rear-registration-plate`;
  rearPlate.castShadow = false;
  rearPlate.receiveShadow = true;
  group.add(rearPlate);
  group.userData.paintColor = PAINT_PALETTE[paintIndex];
  group.userData.routeId = routeId;
  group.userData.vehicleType = vehicle.name;
  group.userData.dimensions = {
    width: vehicle.width,
    length: vehicle.length,
    halfTrack: vehicle.halfTrack
  };
  group.userData.wheelRadius = vehicle.wheelRadius;
  group.userData.dispose = () => {
    group.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      if (object.userData.dispose) object.userData.dispose();
    });
    dynamicMaterials.forEach(material => material.dispose());
  };
  return group;
}
