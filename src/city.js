import * as THREE from 'three';
import { roads, buildings } from './city-data.js';
import './city.css';

const OX = 5000; // the city lives far from the boulevard, hidden by fog

export function initCity({ scene, car, camera, sun, toast }) {
  const city = new THREE.Group(); city.position.x = OX; city.visible = false; scene.add(city);
  const flat = color => new THREE.MeshStandardMaterial({ color, roughness: .9, side: THREE.DoubleSide });
  const geometry = (pos, uv, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); return g;
  };
  const add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; city.add(o); return o; };
  const ground = add(new THREE.PlaneGeometry(1900, 1900), flat(0x7d8a68));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.1;

  // Roads: a quad per segment plus a disc at every node so that bends and crossings close up
  function ribbon(extra, y, color) {
    const pos = [];
    for (const road of roads) {
      const half = road.w / 2 + extra;
      road.p.forEach(([x, z], i) => {
        for (let k = 0; k < 10; k++) {
          const a = k * Math.PI / 5, b = (k + 1) * Math.PI / 5;
          pos.push(x, y, z, x + Math.cos(a) * half, y, z + Math.sin(a) * half, x + Math.cos(b) * half, y, z + Math.sin(b) * half);
        }
        if (!i) return;
        const [px, pz] = road.p[i - 1], len = Math.hypot(x - px, z - pz) || 1;
        const sx = -(z - pz) / len * half, sz = (x - px) / len * half;
        pos.push(px + sx, y, pz + sz, x + sx, y, z + sz, x - sx, y, z - sz, px + sx, y, pz + sz, x - sx, y, z - sz, px - sx, y, pz - sz);
      });
    }
    add(geometry(pos), flat(color));
  }
  ribbon(2.5, 0, 0xb8b4a8);
  ribbon(0, .05, 0x34373c);

  const dashes = [];
  for (const road of roads) if (road.w > 9) for (let i = 1; i < road.p.length; i++) {
    const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    for (let d = 2; d + 3 < len; d += 8) for (const [u, v] of [[d, -.09], [d + 3, -.09], [d + 3, .09], [d, -.09], [d + 3, .09], [d, .09]])
      dashes.push(ax + dx * u - dz * v, .08, az + dz * u + dx * v);
  }
  add(geometry(dashes), flat(0xf0e6c9));

  // Buildings from their real outlines, one mesh for walls and one for roofs
  const tile = document.createElement('canvas'); tile.width = tile.height = 64;
  const t = tile.getContext('2d');
  t.fillStyle = '#fff'; t.fillRect(0, 0, 64, 64); t.fillStyle = '#46667a'; t.fillRect(16, 14, 30, 38);
  const windows = new THREE.CanvasTexture(tile);
  windows.wrapS = windows.wrapT = THREE.RepeatWrapping; windows.colorSpace = THREE.SRGBColorSpace;
  const palette = [0xd9c7a8, 0xd8b7a0, 0xe4dccb, 0xc4cccc, 0xd2bd8f].map(c => new THREE.Color(c));
  const wall = [], uv = [], colors = [], roof = [];
  const solids = buildings.map(({ h, p }, n) => {
    const c = palette[n % palette.length];
    p.forEach(([x, z], i) => {
      const [a, b] = p[(i + 1) % p.length], u = Math.hypot(a - x, b - z) / 3.2, v = h / 3.2;
      wall.push(x, 0, z, a, 0, b, a, h, b, x, 0, z, a, h, b, x, h, z);
      uv.push(0, 0, u, 0, u, v, 0, 0, u, v, 0, v);
      for (let k = 0; k < 6; k++) colors.push(c.r, c.g, c.b);
    });
    const points = p.map(([x, z]) => new THREE.Vector2(x, z));
    for (const face of THREE.ShapeUtils.triangulateShape(points, [])) for (const i of face) roof.push(p[i][0], h, p[i][1]);
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    return { p, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
  });
  add(geometry(wall, uv, colors), new THREE.MeshStandardMaterial({ map: windows, vertexColors: true, side: THREE.DoubleSide }));
  add(geometry(roof), flat(0x8d8478));

  const blocked = (x, z) => solids.some(({ p, box }) => {
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return false;
    let inside = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
    return inside;
  });

  // Decorative plane trees along the streets (not taken from the map)
  const spots = [];
  const onRoad = (px, pz) => roads.some(r => r.p.some(([bx, bz], i) => {
    if (!i) return false;
    const [ax, az] = r.p[i - 1], dx = bx - ax, dz = bz - az;
    const s = THREE.MathUtils.clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return Math.hypot(px - ax - dx * s, pz - az - dz * s) < r.w / 2 + 2;
  }));
  for (const road of roads) for (let i = 1; i < road.p.length; i++) {
    const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], len = Math.hypot(bx - ax, bz - az);
    for (let d = 7; d < len; d += 16) for (const side of [-1, 1]) {
      const off = side * (road.w / 2 + 3.5) / len;
      const px = ax + (bx - ax) * d / len - (bz - az) * off, pz = az + (bz - az) * d / len + (bx - ax) * off;
      if (!blocked(px, pz) && !onRoad(px, pz)) spots.push([px, pz]);
    }
  }
  const place = new THREE.Matrix4();
  for (const [g, color, y] of [[new THREE.CylinderGeometry(.2, .3, 3, 6), 0x6b533b, 1.5], [new THREE.IcosahedronGeometry(2.2, 0), 0x3f6e45, 4.3]]) {
    const trees = new THREE.InstancedMesh(g, flat(color), spots.length);
    spots.forEach(([px, pz], i) => trees.setMatrixAt(i, place.makeTranslation(px, y, pz)));
    trees.frustumCulled = false; city.add(trees);
  }

  // Start on Rudaki avenue, as close to the centre of the map as possible
  let start = null;
  for (const road of roads) if (road.n.includes('Рӯдакӣ')) for (let i = 1; i < road.p.length; i++) {
    const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], d = Math.hypot(ax, az);
    if (!start || d < start.d) start = { d, x: ax, z: az, h: Math.atan2(bx - ax, -(bz - az)) };
  }
  let x = start.x, z = start.z, heading = start.h, active = false, named = '';
  const reset = () => { x = start.x; z = start.z; heading = start.h; };

  const app = document.querySelector('#app');
  app.insertAdjacentHTML('beforeend', '<div class="osm">© OpenStreetMap contributors</div>');
  document.querySelector('.utility').insertAdjacentHTML('beforeend', '<button id="cityBtn">ГОРОД</button>');
  const button = document.querySelector('#cityBtn'), mission = document.querySelector('.mission'), title = mission.innerHTML;
  button.addEventListener('click', () => {
    active = !active; city.visible = active; app.classList.toggle('city', active); named = '';
    button.textContent = active ? 'БУЛЬВАР' : 'ГОРОД';
    if (!active) { mission.innerHTML = title; document.querySelector('#reset').click(); sun.position.x = -55; sun.target.position.x = 0; }
    toast(active ? 'Улицы Душанбе' : 'Бульвар');
  });
  document.querySelector('#reset').addEventListener('click', reset);

  const eyes = [[0, 5.5, 11], [0, 2.25, -1.1], [0, 11, 20], [0, 1.78, .7], [6, 3, 5]];
  const eye = new THREE.Vector3(), look = new THREE.Vector3();

  function streetName() {
    let best = 18, name = '';
    for (const road of roads) if (road.n) for (let i = 1; i < road.p.length; i++) {
      const [ax, az] = road.p[i - 1], [bx, bz] = road.p[i], dx = bx - ax, dz = bz - az;
      const s = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = Math.hypot(x - ax - dx * s, z - az - dz * s);
      if (d < best) { best = d; name = road.n; }
    }
    return name;
  }

  function drawMap() {
    const canvas = document.querySelector('#miniMapCanvas');
    if (!canvas) return;
    const g = canvas.getContext('2d'), w = canvas.clientWidth, h = canvas.clientHeight;
    g.clearRect(0, 0, w, h); g.fillStyle = '#122130'; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h * .62); g.rotate(-heading); g.scale(.55, .55); g.translate(-x, -z);
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#8a939b';
    for (const road of roads) {
      g.lineWidth = road.w; g.beginPath();
      road.p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke();
    }
    g.restore();
    g.fillStyle = '#4fe38b'; g.beginPath();
    g.moveTo(w / 2, h * .62 - 9); g.lineTo(w / 2 + 6, h * .62 + 7); g.lineTo(w / 2 - 6, h * .62 + 7); g.fill();
  }

  return {
    // Called once a frame after the boulevard logic; returns null outside the city
    update({ dt, speed, steer, reverse, cameraMode }) {
      if (!active) return null;
      const direction = reverse ? -1 : 1;
      heading += steer * Math.min(speed, .22) * .12 * dt * direction;
      const step = speed * .88 * dt * direction; // matches the speedometer in metres
      const nx = THREE.MathUtils.clamp(x + Math.sin(heading) * step, -690, 690);
      const nz = THREE.MathUtils.clamp(z - Math.cos(heading) * step, -770, 770);
      const front = 2.2 * direction;
      if (blocked(nx + Math.sin(heading) * front, nz - Math.cos(heading) * front)) speed = 0;
      else { x = nx; z = nz; }
      car.position.set(OX + x, 0, z); car.rotation.y = -heading; car.updateMatrixWorld();
      camera.position.copy(car.localToWorld(eye.set(...eyes[cameraMode])));
      camera.lookAt(car.localToWorld(look.set(0, cameraMode === 3 ? .7 : 1.3, -8)));
      sun.position.set(OX + x - 55, 85, z + 22);
      sun.target.position.set(OX + x, 0, z - 8); sun.target.updateMatrixWorld();
      const name = streetName() || 'Душанбе';
      if (name !== named) { named = name; mission.textContent = name; }
      drawMap();
      return { speed, heading };
    }
  };
}
