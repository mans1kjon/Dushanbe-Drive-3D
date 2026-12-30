import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { decodeOriginalVehicleFleet } from '../src/vehicle-models.js';

const path = new URL('../public/assets/traffic.bin', import.meta.url);
const buffer = await readFile(path);
const fleet = decodeOriginalVehicleFleet(buffer.buffer.slice(
  buffer.byteOffset,
  buffer.byteOffset + buffer.byteLength
));

const errors = [];
const report = [];
if (fleet.length !== 5) errors.push(`Expected 5 vehicle types, received ${fleet.length}`);

for (const vehicle of fleet) {
  if (vehicle.lods.length !== 2 || vehicle.lods.some(lod => !lod?.geometry)) {
    errors.push(`${vehicle.name}: both LOD geometries must exist`);
    continue;
  }
  const lodReport = [];
  for (const lod of vehicle.lods) {
    const geometry = lod.geometry;
    const position = geometry.getAttribute('position');
    const axle = geometry.getAttribute('sourceAxleCode');
    const materialIds = geometry.getAttribute('sourceMaterialId');
    if (!position || !axle || !materialIds || !geometry.index) {
      errors.push(`${vehicle.name} LOD${lod.lod}: required geometry/index attributes missing`);
      continue;
    }
    if (position.count !== axle.count || position.count !== materialIds.count) {
      errors.push(`${vehicle.name} LOD${lod.lod}: vertex attribute counts differ`);
    }
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(new THREE.Vector3());
    if (![size.x, size.y, size.z].every(Number.isFinite) ||
        size.x < 0.5 || size.y < 0.4 || size.z < 1.5) {
      errors.push(`${vehicle.name} LOD${lod.lod}: invalid model bounds ${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)}`);
    }
    const groups = geometry.groups;
    for (const group of groups) {
      if (group.materialIndex < 0 || group.materialIndex >= 18) {
        errors.push(`${vehicle.name} LOD${lod.lod}: material index ${group.materialIndex} is out of range`);
      }
      if (group.start < 0 || group.count < 0 || group.start + group.count > geometry.index.count) {
        errors.push(`${vehicle.name} LOD${lod.lod}: invalid draw group range`);
      }
    }
    let wheelVertices = 0;
    for (let i = 0; i < axle.count; i++) if (axle.getX(i) >= 32) wheelVertices++;
    if (wheelVertices === 0) errors.push(`${vehicle.name} LOD${lod.lod}: no wheel-animation vertices found`);
    if (!(lod.wheelRadius > 0) || !Number.isFinite(lod.frontAxleZ) || !Number.isFinite(lod.rearAxleZ)) {
      errors.push(`${vehicle.name} LOD${lod.lod}: invalid wheel/axle metadata`);
    }
    lodReport.push({
      lod: lod.lod,
      vertices: position.count,
      triangles: geometry.index.count / 3,
      groups: groups.length,
      wheelVertices,
      bounds: [size.x, size.y, size.z].map(value => Number(value.toFixed(2))).join(' × ')
    });
  }
  if (!(vehicle.width > 0) || !(vehicle.length > 0) || !Number.isFinite(vehicle.halfTrack)) {
    errors.push(`${vehicle.name}: invalid vehicle dimensions`);
  }
  report.push({ vehicle: vehicle.name, dimensions: `${vehicle.width} × ${vehicle.length} m`, lods: lodReport });
}

console.log(`Original fleet binary: ${buffer.byteLength.toLocaleString()} bytes`);
console.log(JSON.stringify(report, null, 2));
if (errors.length) {
  console.error('VEHICLE FLEET AUDIT FAILED');
  for (const error of errors) console.error(` - ${error}`);
  process.exitCode = 1;
} else {
  console.log('VEHICLE FLEET AUDIT PASSED: 5 types, 10 LOD meshes, geometry/material/wheel metadata valid.');
}
