import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import './style.css';
import { initDash } from './dash.js';
import { createInterior } from './interior.js';
import { initMiniMap } from './minimap.js';
import { initMediaCenter } from './media-center.js';
import { initCity } from './city.js';
import { loadOriginalVehicleFleet, createOriginalVehicleInstance } from './vehicle-models.js';
import { createAsphaltMaterial } from './asphalt.js';

const app = document.querySelector('#app');
app.innerHTML = `
<div id="game"></div><div id="miniMap" aria-label="Мини-карта"><canvas id="miniMapCanvas"></canvas><span>КАРТА · 2.1.1</span></div>
<div class="topbar"><div class="brand">DUSHANBE <b>DRIVE</b><small>OPEN CITY · TAJIKISTAN <i class="build-tag">BUILD 2.1.1</i></small></div><div class="stats"><span id="speed">000</span><small>KM/H</small><span class="gear" id="gear">D</span></div><div class="extra-stats"><span>ДИСТАНЦИЯ <b id="distance">0.00</b> KM</span><span>СЧЁТ <b id="score">0</b></span></div></div>
<div class="mission">ДУШАНБЕ · СВОБОДНАЯ ПОЕЗДКА <span>● LIVE</span></div>
<div class="controls"><div class="steer"><button id="left">◀</button><button id="right">▶</button></div><div class="pedals"><button id="brake">ТОРМОЗ</button><button id="gas">ГАЗ</button></div></div>
<div class="hint">WASD / стрелки · R — задний ход · C — камера</div><div class="utility"><button id="cameraBtn">КАМЕРА</button><button id="mediaBtn">ЭКРАН</button><button id="lightsBtn">ФАРЫ</button><button id="garageBtn">АВТО</button><button id="qualityBtn">HQ / FPS</button><button id="reverseBtn">D / R</button><button id="pauseBtn">Ⅱ</button></div><div class="toast" id="toast">Добро пожаловать в Душанбе</div><button class="reset" id="reset">↻</button>`;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91b7ce);
scene.fog = new THREE.Fog(0x91b7ce, 105, 430);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .1, 1400);
camera.position.set(2.2,5.7,20); camera.lookAt(0,1.25,2);
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
catch (error) {
  document.querySelector('#toast').textContent = 'WebGL недоступен: обновите Chrome или включите аппаратное ускорение';
  document.querySelector('#toast').classList.add('show');
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.querySelector('#game').appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe4f3ff, 0x5d594b, 1.65));
const sun = new THREE.DirectionalLight(0xffe2bd, 2.4);
sun.position.set(-55, 85, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
sun.shadow.camera.top = 75; sun.shadow.camera.bottom = -75;
scene.add(sun);

// Outdoor equirectangular environment: gives vehicle clearcoat and metal trim
// a soft Dushanbe sky/horizon reflection without a heavy external HDR asset.
function createOutdoorEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const buildEnvironment = (isNight) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    if (isNight) {
      sky.addColorStop(0, '#07101f');
      sky.addColorStop(.42, '#142238');
      sky.addColorStop(.68, '#26313a');
      sky.addColorStop(1, '#101820');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 256);

      const moonGlow = ctx.createRadialGradient(376, 58, 1, 376, 58, 86);
      moonGlow.addColorStop(0, 'rgba(218,231,246,.72)');
      moonGlow.addColorStop(.12, 'rgba(146,174,210,.25)');
      moonGlow.addColorStop(1, 'rgba(112,145,190,0)');
      ctx.fillStyle = moonGlow; ctx.fillRect(285, 0, 190, 155);
      ctx.fillStyle = 'rgba(232,240,250,.52)';
      for (let i = 0; i < 72; i++) {
        const x = (i * 73 + 19) % 512, y = (i * 31 + 11) % 118;
        ctx.fillRect(x, y, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
      }
    } else {
      sky.addColorStop(0, '#527fa5');
      sky.addColorStop(.38, '#8eb0c3');
      sky.addColorStop(.62, '#e5c6a5');
      sky.addColorStop(1, '#58656a');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 256);

      const sunGlow = ctx.createRadialGradient(382, 66, 2, 382, 66, 92);
      sunGlow.addColorStop(0, 'rgba(255,246,218,.96)');
      sunGlow.addColorStop(.12, 'rgba(255,222,172,.48)');
      sunGlow.addColorStop(1, 'rgba(255,214,170,0)');
      ctx.fillStyle = sunGlow; ctx.fillRect(280, 0, 220, 180);
      ctx.fillStyle = 'rgba(247,246,235,.16)';
      for (const cloud of [[72,54,48,9],[148,83,65,8],[280,43,55,7],[444,112,44,7]]) {
        ctx.beginPath(); ctx.ellipse(cloud[0], cloud[1], cloud[2], cloud[3], 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Distant mountain silhouettes and a restrained Dushanbe skyline.
    ctx.beginPath(); ctx.moveTo(0, 166);
    for (let x = 0; x <= 512; x += 16) {
      const y = 148 + 10 * Math.sin(x * .021) + 6 * Math.sin(x * .047 + 1.2);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(512, 256); ctx.lineTo(0, 256); ctx.closePath();
    ctx.fillStyle = isNight ? '#101b2a' : '#687c83'; ctx.fill();

    for (let x = 0; x < 512; x += 17) {
      const h = 5 + ((x * 13) % 17);
      const y = 178 - h, w = 8 + (x % 7);
      ctx.fillStyle = isNight ? '#0a1420' : 'rgba(39,55,62,.56)';
      ctx.fillRect(x, y, w, h + 22);
      if (isNight) {
        ctx.fillStyle = 'rgba(255,190,105,.58)';
        for (let wy = y + 4; wy < 196; wy += 7) {
          if ((x + wy) % 3 !== 0) ctx.fillRect(x + 2 + ((wy / 7) % 3), wy, 2, 2);
        }
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    const environment = pmrem.fromEquirectangular(texture).texture;
    texture.dispose();
    return environment;
  };
  const dayEnvironment = buildEnvironment(false);
  const nightEnvironment = buildEnvironment(true);
  pmrem.dispose();
  scene.environment = dayEnvironment;
  scene.environmentIntensity = .82;
  return {
    setNight(enabled) {
      scene.environment = enabled ? nightEnvironment : dayEnvironment;
      scene.environmentIntensity = enabled ? .52 : .82;
    }
  };
}
const environmentController = createOutdoorEnvironment();

const material = (color, roughness = .82, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const boulevardAsphalt = createAsphaltMaterial(THREE, { repeatX: 1.5, repeatY: 100, worldScale: .2 });
function mesh(geometry, mat, parent, x=0, y=0, z=0) {
  const m = new THREE.Mesh(geometry, mat); m.position.set(x,y,z);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function block(w,h,d,color,x,y,z,parent=scene) {
  return mesh(new THREE.BoxGeometry(w,h,d), material(color), parent, x,y,z);
}

const ground = mesh(new THREE.PlaneGeometry(1200,1200), material(0x657c62), scene, 0,-.18,0);
ground.rotation.x = -Math.PI/2;
mesh(new THREE.BoxGeometry(18,.22,1000), boulevardAsphalt, scene, 0,-.04,-350);
block(1.2,.16,1000,0x77766f, -9.4,-.02,-350);
block(1.2,.16,1000,0x77766f, 9.4,-.02,-350);
for (let z=100; z>-900; z-=13) block(.18,.025,6.2,0xf0e6c9,0,.085,z);

for (let i=0;i<13;i++) {
  const h=42+Math.sin(i*1.7)*17+(i%3)*5;
  const mountain=mesh(new THREE.ConeGeometry(42,h,5),material(i%2?0x718b98:0x8197a0),scene,-245+i*42,h*.36,-650);
  mountain.rotation.z=(i%2?.08:-.1); mountain.rotation.y=.35;
}
for (let i=0;i<10;i++) {
  const h=25+(i%4)*9;
  const ridge=mesh(new THREE.ConeGeometry(31,h,5),material(0x9babb0),scene,-190+i*42,h*.35,-520);
  ridge.rotation.y=.4;
}

const facadeColors=[0xd5c5aa,0xc8c7bd,0xe0d5c2,0xb8c6c8,0xcbb99f,0xb9b4a8];
const glass=material(0x35566a,.28,.18), darkGlass=material(0x243d4c,.25,.2), trim=material(0xeee4d2);
const balconyConcrete=material(0xb7afa1,.82), balconyMetal=material(0x555e60,.48,.62);
const acCase=material(0xd0d0c8,.78), acGrille=material(0x737a7c,.72), roofConcrete=material(0xaaa397,.9);
for (const side of [-1,1]) {
  for (let i=0;i<24;i++) {
    const z=65-i*39;
    const x=side*(17+(i%3)*5);
    const w=10+(i%4)*2.2, d=13+(i%3)*3, h=13+(i%5)*5.5;
    const color=facadeColors[(i+(side===1?2:0))%facadeColors.length];
    const building=new THREE.Group(); scene.add(building); building.position.set(x,0,z);
    block(w,h,d,color,0,h/2,0,building);
    block(w+.25,.35,d+.25,0x8e806e,0,h+.17,0,building);
    block(w+.15,.55,d+.15,0xa99a85,0,.28,0,building);
    const rows=Math.max(2,Math.floor((h-3)/3.1));
    const cols=Math.max(2,Math.floor(w/2.5));
    for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
      const wx=-w/2+1.25+col*(w-2.5)/Math.max(1,cols-1);
      const wy=2.1+row*2.8;
      if(wy>h-1.4) continue;
      block(1.12,1.45,.09,(row+col+i)%5===0?0x273f50:0x456579,wx,wy,-d/2-.07,building);
      block(.07,1.5,.12,0xe5dfd1,wx,wy,-d/2-.14,building);
      block(1.18,.07,.12,0xe5dfd1,wx,wy,-d/2-.14,building);
      // Selective residential balconies add depth to the otherwise flat window grid.
      if (h > 18 && row > 0 && (i + row + col) % 4 === 0) {
        const balconyZ = -d/2 - .48;
        block(1.62,.13,.82,balconyConcrete,wx,wy-.82,balconyZ,building);
        block(1.58,.075,.075,balconyMetal,wx,wy-.24,balconyZ-.37,building);
        block(.075,.075,.78,balconyMetal,wx-.76,wy-.24,balconyZ,building);
        block(.075,.075,.78,balconyMetal,wx+.76,wy-.24,balconyZ,building);
        for (let rail = 0; rail < 5; rail++) {
          block(.035,.52,.035,balconyMetal,wx-.68+rail*.34,wy-.51,balconyZ-.37,building);
        }
      }
      // Exterior split-system AC units, common on residential facades.
      if (row > 0 && (i * 3 + row + col) % 7 === 0) {
        const acY = wy - 1.05;
        block(.78,.38,.28,acCase,wx,acY,-d/2-.24,building);
        block(.54,.22,.035,acGrille,wx,acY,-d/2-.405,building);
        block(.08,.44,.08,roofConcrete,wx-.31,acY-.39,-d/2-.23,building);
        block(.08,.44,.08,roofConcrete,wx+.31,acY-.39,-d/2-.23,building);
      }
    }
    for(let row=0;row<rows;row++) for(let col=0;col<2;col++) {
      const wz=-d/2+2+col*(d-4);
      block(.09,1.35,1.2,0x3b5a6c,side*(w/2+.06),2.2+row*2.8,wz,building);
    }
    // Low roof parapets and compact rooftop service equipment.
    block(w+.35,.42,.32,roofConcrete,0,h+.43,-d/2,building);
    block(w+.35,.42,.32,roofConcrete,0,h+.43,d/2,building);
    block(.32,.42,d,roofConcrete,-w/2,h+.43,0,building);
    block(.32,.42,d,roofConcrete,w/2,h+.43,0,building);
    if (i % 3 === 0) {
      block(1.35,.72,1.05,acCase,w*.22,h+.82,d*.12,building);
      block(.92,.12,.72,acGrille,w*.22,h+1.2,d*.12,building);
    }
    block(w*.72,2.2,.12,0x263e4b,0,1.35,-d/2-.16,building);
    block(w*.76,.16,.6,0xb28c5e,0,2.55,-d/2-.22,building);
    // Selected ground floors become small Dushanbe-style street shops.
    if (i % 4 === 1 && side === -1) {
      const shopGlass = new THREE.MeshStandardMaterial({color:0x315568,roughness:.22,metalness:.12});
      const shopFrame = material(0xddd4c3,.58);
      const shopWidth = w * .68;
      block(shopWidth,1.62,.075,0x233e4c,0,1.18,-d/2-.245,building);
      block(shopWidth-.22,1.38,.055,shopGlass,0,1.22,-d/2-.29,building);
      block(.11,1.48,.09,shopFrame,0,1.22,-d/2-.335,building);
      block(.07,1.5,.09,shopFrame,-shopWidth*.25,1.22,-d/2-.335,building);
      block(.07,1.5,.09,shopFrame,shopWidth*.25,1.22,-d/2-.335,building);
      // Shallow canopy and slim supports give the storefront readable depth.
      block(shopWidth+.42,.13,.82,0x9b3e32,0,2.16,-d/2-.58,building);
      block(shopWidth+.3,.07,.84,0xd7c6a6,0,2.25,-d/2-.58,building);
      block(.09,2.05,.09,shopFrame,-shopWidth*.48,.98,-d/2-.58,building);
      block(.09,2.05,.09,shopFrame,shopWidth*.48,.98,-d/2-.58,building);
      block(shopWidth*.82,.28,.07,0x183a39,0,2.63,-d/2-.31,building);
      const shopNames=['МАГАЗИН','МЕВА • ФРУКТ','НОН • НОНВОЙХОНА','МАҲСУЛОТИ ХӮРОКА'];
      const shopCanvas=document.createElement('canvas');
      shopCanvas.width=512;shopCanvas.height=128;
      const shopCtx=shopCanvas.getContext('2d');
      shopCtx.fillStyle='#174b3b';shopCtx.fillRect(0,0,512,128);
      shopCtx.fillStyle='#f5e8c9';shopCtx.font='bold 48px sans-serif';
      shopCtx.textAlign='center';shopCtx.textBaseline='middle';
      shopCtx.fillText(shopNames[(i+2)%shopNames.length],256,65,480);
      const shopTexture=new THREE.CanvasTexture(shopCanvas);
      shopTexture.colorSpace=THREE.SRGBColorSpace;
      const shopSign=new THREE.Mesh(new THREE.PlaneGeometry(shopWidth*.78,.23),new THREE.MeshBasicMaterial({map:shopTexture}));
      shopSign.position.set(0,2.63,-d/2-.352);
      building.add(shopSign);
      const awningStripe=material(0xe7d7b6,.9);
      for(let stripe=-3;stripe<=3;stripe++){
        const stripeX=stripe*(shopWidth/7);
        block(.075,.045,.72,awningStripe,stripeX,2.11,-d/2-.58,building);
      }
    }
  }
}

const landmark=new THREE.Group(); scene.add(landmark); landmark.position.set(0,0,-265);
const stone=material(0xd6c5a4), warmStone=material(0xb69a72), gold=material(0xe0b75e,.3,.55);
block(19,1.2,3,0x8b806e,0,.6,0,landmark);
block(2.2,18,2.6,0xd2c1a1,-7,9,0,landmark);
block(2.2,18,2.6,0xd2c1a1,7,9,0,landmark);
block(16,2.1,3,0xd2c1a1,0,18,0,landmark);
block(9,2,2.5,0xb79b72,0,20,0,landmark);
block(5.4,7,2.1,0x263e4b,0,10.5,-.1,landmark);
block(4.6,.22,.12,0xe5c783,0,14,-1.2,landmark);
const tower=mesh(new THREE.CylinderGeometry(1.15,1.5,27,12),stone,landmark,0,14,0);
block(3.4,1.2,3.4,0xb99a69,0,28,0,landmark);
const spire=mesh(new THREE.ConeGeometry(1.8,5,8),gold,landmark,0,31,0);
const clockFace=mesh(new THREE.CircleGeometry(.78,32),material(0xf1dfad),landmark,0,24,-1.36);
block(.08,.55,.06,0x303030,0,24,-1.44,landmark);
block(.4,.07,.06,0x303030,.17,24.12,-1.44,landmark);
for(const side of [-1,1]){
 const sign=new THREE.Group();scene.add(sign);sign.position.set(side*12,0,-28);
 block(.22,5,.22,0x343a3d,0,2.5,0,sign);
 block(5.5,1.35,.2,0x173c39,0,5.2,0,sign);
 block(5.25,.08,.08,0xd6b66d,0,5.85,-.13,sign);
}

block(2,.24,1000,0xb8b4a8,-10.5,.02,-350);
block(2,.24,1000,0xb8b4a8,10.5,.02,-350);
for (let side of [-1,1]) for(let z=85;z>-850;z-=48) {
  const pole=mesh(new THREE.CylinderGeometry(.09,.13,7,8),material(0x343a3d),scene,side*12,3.5,z);
  block(1.7,.12,.18,0x343a3d,side*11.2,7,z);
  const lamp=mesh(new THREE.BoxGeometry(.48,.12,.3),new THREE.MeshStandardMaterial({color:0xffedc5,emissive:0x5b4b28}),scene,side*10.5,6.85,z);
  const trunk=mesh(new THREE.CylinderGeometry(.18,.27,2.3,8),material(0x654a32),scene,side*13,1.15,z-12);
  const crown=mesh(new THREE.IcosahedronGeometry(1.75,1),material(0x426d49),scene,side*13,3.15,z-12);
}

scene.updateMatrixWorld(true);
const batches = new Map(), statics = [];
scene.traverse(o => { if (o.isMesh) statics.push(o); });
for (const o of statics) {
  const m = o.material;
  // Dynamic original vehicles use material arrays and must remain separate
  // from static world batching; some helper materials also lack emissive data.
  if (Array.isArray(m) || !m?.color?.getHex) continue;
  const key = [m.color.getHex(), m.roughness ?? 0.5, m.metalness ?? 0, m.emissive?.getHex?.() ?? 0].join();
  if (!batches.has(key)) batches.set(key, { mat: m, geos: [] });
  const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  batches.get(key).geos.push(geo.applyMatrix4(o.matrixWorld));
  o.removeFromParent();
}
for (const { mat, geos } of batches.values()) {
  const merged = mergeGeometries(geos);
  if (merged) mesh(merged, mat, scene);
  else console.warn('Не удалось объединить группу геометрии; пропущена группа:', mat);
  geos.forEach(g => g.dispose());
}

const car=new THREE.Group(); scene.add(car);
const playerExterior=new THREE.Group(); playerExterior.name='procedural-player-exterior'; car.add(playerExterior);
const paint=new THREE.MeshPhysicalMaterial({
  color:0x102f50,roughness:.22,metalness:.68,
  clearcoat:1,clearcoatRoughness:.1,envMapIntensity:1.55
});
const paintDark=new THREE.MeshPhysicalMaterial({
  color:0x091c2b,roughness:.26,metalness:.58,
  clearcoat:.88,clearcoatRoughness:.14,envMapIntensity:1.2
});
const windowMat=new THREE.MeshPhysicalMaterial({color:0x142a39,roughness:.12,metalness:.25,clearcoat:1,transparent:true,opacity:.94});
const chrome=material(0xaebbc2,.22,.8), rubber=material(0x101214,.95), red=material(0x9e1717,.3);
mesh(new THREE.BoxGeometry(2.02,.48,4.35),paint,playerExterior,0,.78,0);
mesh(new THREE.BoxGeometry(1.98,.22,1.05),paint,playerExterior,0,1.08,-1.58);
mesh(new THREE.BoxGeometry(1.98,.22,1.05),paint,playerExterior,0,1.08,1.58);
mesh(new THREE.BoxGeometry(1.94,.18,3.9),paintDark,playerExterior,0,.55,0);
const cabin=new THREE.Group(); playerExterior.add(cabin);
mesh(new THREE.BoxGeometry(1.68,.78,2.05),windowMat,cabin,0,1.42,.08);
mesh(new THREE.BoxGeometry(1.72,.12,2.12),paint,cabin,0,1.84,.08);
for(const side of [-1,1]) {
  mesh(new THREE.BoxGeometry(.08,.7,1.95),paint,cabin,side*.86,1.43,.08);
  mesh(new THREE.BoxGeometry(.1,.72,.08),chrome,cabin,side*.88,1.43,-.94);
  mesh(new THREE.BoxGeometry(.1,.72,.08),chrome,cabin,side*.88,1.43,1.1);
  mesh(new THREE.BoxGeometry(.16,.18,.3),paint,cabin,side*1.02,1.38,-1.03);
  mesh(new THREE.BoxGeometry(.2,.16,.28),chrome,playerExterior,side*1.02,1.13,-1.1);
  for(const z of [-.55,.72]) mesh(new THREE.BoxGeometry(.08,.07,.28),chrome,playerExterior,side*1.025,.93,z);
  mesh(new THREE.BoxGeometry(.035,.08,2.5),chrome,playerExterior,side*1.02,.63,0);
}
mesh(new THREE.BoxGeometry(1.55,.08,1.82),paintDark,cabin,0,1.91,.08);
const windshield=mesh(new THREE.BoxGeometry(1.55,.56,.06),windowMat.clone(),cabin,0,1.47,-.99); windshield.rotation.x=-.18;
mesh(new THREE.BoxGeometry(1.55,.56,.06),windowMat,cabin,0,1.47,1.14).rotation.x=.18;
mesh(new THREE.BoxGeometry(.88,.24,.07),material(0x171b1d,.5),playerExterior,0,.76,-2.2);
mesh(new THREE.BoxGeometry(2.02,.2,.16),paintDark,playerExterior,0,.54,-2.18);
for(const side of [-1,1]) {
  mesh(new THREE.BoxGeometry(.48,.22,.08),new THREE.MeshStandardMaterial({color:0xe8e5d8,emissive:0x5b5747}),playerExterior,side*.68,.94,-2.2);
  mesh(new THREE.BoxGeometry(.42,.2,.08),red,playerExterior,side*.7,.91,2.2);
  mesh(new THREE.BoxGeometry(.18,.12,.08),chrome,playerExterior,side*.7,.7,-2.2);
}
const wheels=[];
for(const side of [-1,1]) for(const z of [-1.38,1.38]) {
  const wheel=new THREE.Group(); playerExterior.add(wheel); wheels.push(wheel); wheel.position.set(side*1.02,.48,z);
  const tyre=mesh(new THREE.CylinderGeometry(.43,.43,.27,24),rubber,wheel,0,0,0); tyre.rotation.z=Math.PI/2;
  const rim=mesh(new THREE.CylinderGeometry(.25,.25,.29,16),chrome,wheel,0,0,0); rim.rotation.z=Math.PI/2;
  const hub=mesh(new THREE.CylinderGeometry(.09,.09,.3,12),paintDark,wheel,0,0,0); hub.rotation.z=Math.PI/2;
}
car.position.set(0,0,8);
let interior = { setVisible() {} };
try {
  interior = createInterior(car) || interior;
} catch (error) {
  console.error('Interior initialization failed; continuing with exterior camera.', error);
  toast('Салон отключён: продолжаем запуск');
}

function createTrafficVehicle(index) {
 const v=new THREE.Group();
 const type=index%5;
 const palette=[0x9b2725,0xd7d5cd,0x243c57,0xb88b45,0x4b6254];
 const paintTraffic=material(palette[type],.3,.38);
 const darkTrim=material(0x171c20,.62,.12);
 const glassTraffic=new THREE.MeshPhysicalMaterial({color:0x203c4c,roughness:.16,metalness:.18,clearcoat:1,transparent:true,opacity:.93});
 const chromeTraffic=material(0xb7c1c5,.24,.72);
 const lampTraffic=new THREE.MeshStandardMaterial({color:0xfff0d2,emissive:0x5a4b2e,roughness:.2});
 const tailTraffic=new THREE.MeshStandardMaterial({color:0x9f1718,emissive:0x360507,roughness:.28});
 const dims=[
  {w:1.82,h:.76,l:4.05,cw:1.65,ch:.85,cl:2.05,cy:1.42}, // sedan
  {w:1.9,h:.92,l:4.25,cw:1.68,ch:.96,cl:2.2,cy:1.55}, // SUV
  {w:1.76,h:.72,l:3.72,cw:1.58,ch:.76,cl:1.82,cy:1.34}, // hatchback
  {w:1.84,h:.8,l:4.35,cw:1.62,ch:.84,cl:2.35,cy:1.43}, // estate
  {w:1.92,h:1.28,l:4.65,cw:1.72,ch:1.12,cl:2.55,cy:1.68} // delivery van
 ][type];
 const bodyY=.68+dims.h*.18;
 mesh(new THREE.BoxGeometry(dims.w,dims.h,dims.l),paintTraffic,v,0,bodyY,0);
 mesh(new THREE.BoxGeometry(dims.w*.94,.16,dims.l*.88),darkTrim,v,0,.42,0);
 const cabin=new THREE.Group();v.add(cabin);
 mesh(new THREE.BoxGeometry(dims.cw,dims.ch,dims.cl),glassTraffic,cabin,0,dims.cy, type===3?.12:0);
 mesh(new THREE.BoxGeometry(dims.cw+.08,.12,dims.cl+.1),paintTraffic,cabin,0,dims.cy+dims.ch*.48,type===3?.12:0);
 for(const side of [-1,1]){
  mesh(new THREE.BoxGeometry(.075,dims.ch*.9,dims.cl*.92),paintTraffic,cabin,side*(dims.cw/2),dims.cy,0);
  mesh(new THREE.BoxGeometry(.11,.16,.34),paintTraffic,v,side*(dims.w/2+.025),.98,-dims.l*.23);
  mesh(new THREE.BoxGeometry(.13,.12,.3),chromeTraffic,v,side*(dims.w/2+.03),.91,-dims.l*.23);
  mesh(new THREE.BoxGeometry(.08,.1,dims.l*.72),chromeTraffic,v,side*(dims.w/2+.02),.59,0);
 }
 mesh(new THREE.BoxGeometry(dims.w*.8,.14,.12),darkTrim,v,0,.53,-dims.l/2-.035);
 mesh(new THREE.BoxGeometry(dims.w*.8,.14,.12),darkTrim,v,0,.53,dims.l/2+.035);
 for(const side of [-1,1]){
  mesh(new THREE.BoxGeometry(.42,.18,.07),lampTraffic,v,side*dims.w*.32,.94,-dims.l/2-.075);
  mesh(new THREE.BoxGeometry(.4,.19,.07),tailTraffic,v,side*dims.w*.32,.92,dims.l/2+.075);
  mesh(new THREE.BoxGeometry(.24,.12,.08),chromeTraffic,v,side*dims.w*.3,.72,-dims.l/2-.08);
 }
 const wheelZ=type===2?[-1.12,1.12]:[-1.35,1.35];
 for(const side of [-1,1]) for(const z of wheelZ){
  const wheel=new THREE.Group();v.add(wheel);wheel.position.set(side*(dims.w/2+.015),.48,z);
  const tyre=mesh(new THREE.CylinderGeometry(type===4?.4:.36,type===4?.4:.36,.25,20),rubber,wheel,0,0,0);tyre.rotation.z=Math.PI/2;
  const rim=mesh(new THREE.CylinderGeometry(.2,.2,.265,16),chromeTraffic,wheel,0,0,0);rim.rotation.z=Math.PI/2;
  const hub=mesh(new THREE.CylinderGeometry(.075,.075,.27,12),darkTrim,wheel,0,0,0);hub.rotation.z=Math.PI/2;
 }
 return v;
}
const traffic=[];
for(let i=0;i<10;i++) {
 const v=createTrafficVehicle(i);scene.add(v);
 v.position.set(i%2?5.1:-5.1,0,-42-i*62);traffic.push(v);
}

const headLights=[];
for(const side of [-1,1]) {
 const lamp=new THREE.SpotLight(0xfff1cf,0,95,Math.PI/7,.45,1.2);
 lamp.position.set(side*.68,.98,-2.15); lamp.target.position.set(side*.68,.3,-22);
 car.add(lamp); car.add(lamp.target); headLights.push(lamp);
}
let lightsOn=false, paused=false, reverse=false, cameraMode=0, highQuality=true, distance=0, score=0;
let originalPlayerModel = null;
let playerFleet = null;
let playerVehicleIndex = 4;
let playerWheelAngle = 0;
let playerWheelRadius = .34;
loadOriginalVehicleFleet('/assets/traffic.bin').then(fleet => {
  playerFleet = fleet;
  const sedanIndex = Math.max(0, fleet.findIndex(vehicle => vehicle.name === 'sedan'));
  playerVehicleIndex = sedanIndex;
  const sedan = fleet[sedanIndex] || fleet[4];
  if (!sedan) throw new Error('Original sedan model is missing from traffic.bin');
  originalPlayerModel = createOriginalVehicleInstance(sedan, 2);
  originalPlayerModel.setPaintColor(0x174166);
  originalPlayerModel.name = 'player-original-sedan';
  car.add(originalPlayerModel);
  playerExterior.visible = false;
  playerWheelRadius = sedan.wheelRadius || .34;
  headLights.forEach(light => { light.intensity = 0; });
  originalPlayerModel.setHeadlights(lightsOn);
  originalPlayerModel.setHeadlightBeam(lightsOn);
  originalPlayerModel.setRearLights(lightsOn);
  console.info('Original sedan installed as player vehicle.');
}).catch(error => {
  console.warn('Original player sedan unavailable; retaining procedural exterior.', error);
});

let gas=0,brake=0,steer=0,speed=0,heading=0,gear='D';
let miniMap;
const toastEl=document.querySelector('#toast');
let toastTimer;
function toast(msg){toastEl.textContent=msg;toastEl.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove('show'),2200);}
const dash=initDash({car,setSteer:value=>{steer=value;},setGear:value=>{gear=value;if(value!=='N')reverse=value==='R';if(value==='P')speed=0;},getState:()=>({speed,gear}),toast});
const media=initMediaCenter({toast});
let city = { update() { return null; } };
try {
  city = initCity({scene,car,camera,sun,toast,setEnvironmentNight:environmentController.setNight}) || city;
} catch (error) {
  console.error('City initialization failed.', error);
  const message = error instanceof Error ? (error.stack || error.message) : String(error);
  const panel = document.createElement('div');
  panel.id = 'city-error-diagnostic';
  panel.style.cssText = 'position:fixed;z-index:9999;left:12px;right:12px;bottom:12px;max-height:38vh;overflow:auto;padding:14px 16px;border:1px solid #e2a43c;border-radius:12px;background:rgba(12,20,29,.96);color:#fff;font:12px/1.45 monospace;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 8px 30px #0008';
  panel.textContent = 'ГОРОД НЕ ЗАГРУЗИЛСЯ — ДИАГНОСТИКА (SOURCE MAP)\\n' + message;
  document.body.appendChild(panel);
  toast('Ошибка запуска города: откройте диагностику внизу экрана');
}
document.querySelector('#mediaBtn').onclick=()=>media.open('map');
document.querySelector('#cameraBtn').onclick=()=>{cameraMode=(cameraMode+1)%5;toast(['Камера: сзади','Камера: капот','Камера: дальняя','Вид из салона','Камера: боковая'][cameraMode]);};
document.querySelector('#lightsBtn').onclick=()=>{lightsOn=!lightsOn;if(originalPlayerModel){originalPlayerModel.setHeadlights(lightsOn);originalPlayerModel.setHeadlightBeam(lightsOn);originalPlayerModel.setRearLights(lightsOn);headLights.forEach(l=>l.intensity=0);}else headLights.forEach(l=>l.intensity=lightsOn?90:0);toast(lightsOn?'Фары включены':'Фары выключены');};
document.querySelector('#garageBtn').onclick=()=>{
 if(!playerFleet?.length){toast('Оригинальные автомобили загружаются');return;}
 playerVehicleIndex=(playerVehicleIndex+1)%playerFleet.length;
 const vehicle=playerFleet[playerVehicleIndex];
 if(originalPlayerModel){
  car.remove(originalPlayerModel);
  originalPlayerModel.userData.dispose?.();
 }
 originalPlayerModel=createOriginalVehicleInstance(vehicle,2);
 originalPlayerModel.name='player-'+vehicle.name;
 car.add(originalPlayerModel);
 playerWheelRadius=vehicle.wheelRadius||.34;
 playerWheelAngle=0;
 playerExterior.visible=false;
 headLights.forEach(light=>{light.intensity=0;});
 originalPlayerModel.setHeadlights(lightsOn);
 originalPlayerModel.setHeadlightBeam(lightsOn);
 originalPlayerModel.setRearLights(lightsOn);
 originalPlayerModel.setCockpitMode(cameraMode===3);
 const vehicleNames={van:'Фургон',suv:'Внедорожник',compact:'Компактный автомобиль',estate:'Универсал',sedan:'Седан'};
 toast('Автомобиль: '+(vehicleNames[vehicle.name]||vehicle.name));
};
document.querySelector('#qualityBtn').onclick=()=>{highQuality=!highQuality;renderer.setPixelRatio(Math.min(devicePixelRatio||1,highQuality?2:1));sun.castShadow=highQuality;toast(highQuality?'Высокое качество':'Производительный режим');};
document.querySelector('#pauseBtn').onclick=()=>{paused=!paused;document.querySelector('#pauseBtn').textContent=paused?'▶':'Ⅱ';toast(paused?'Пауза':'Продолжаем поездку');};
function toggleReverse(){dash.setGear(gear==='R'?'D':'R');}
document.querySelector('#reverseBtn').onclick=toggleReverse;
const keyMap={w:'gas',arrowup:'gas',s:'brake',arrowdown:'brake',a:'left',arrowleft:'left',d:'right',arrowright:'right'};
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='c')document.querySelector('#cameraBtn').click();if(e.key.toLowerCase()==='l')document.querySelector('#lightsBtn').click();if(e.key.toLowerCase()==='r'&&!e.repeat)toggleReverse();if(e.key==='Escape')document.querySelector('#pauseBtn').click();});
addEventListener('keydown',e=>{const a=keyMap[e.key.toLowerCase()];if(a==='gas')gas=1;if(a==='brake')brake=1;if(a==='left')steer=-1;if(a==='right')steer=1;});
addEventListener('keyup',e=>{const a=keyMap[e.key.toLowerCase()];if(a==='gas')gas=0;if(a==='brake')brake=0;if((a==='left'&&steer===-1)||(a==='right'&&steer===1))steer=0;});
function hold(id,fn){const el=document.getElementById(id);el.addEventListener('pointerdown',e=>{e.preventDefault();try{el.setPointerCapture(e.pointerId);}catch{}fn(true)});const release=e=>{try{if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);}catch{}fn(false)};el.addEventListener('pointerup',release);el.addEventListener('pointercancel',release);}
hold('gas',v=>gas=v?1:0); hold('brake',v=>brake=v?1:0); hold('left',v=>{if(v)steer=-1;else if(steer===-1)steer=0;}); hold('right',v=>{if(v)steer=1;else if(steer===1)steer=0;});
document.querySelector('#reset').onclick=()=>{car.position.set(0,0,8);speed=0;heading=0;distance=0;score=0;car.rotation.y=0;dash.setGear('D');dash.reset();camera.position.set(2.2,5.7,20);toast('Автомобиль возвращён на дорогу');};

miniMap=initMiniMap(city.trafficMarkers||traffic,()=>({x:car.position.x,z:car.position.z,heading}),city.mapRoads||[]);
let last=performance.now();
function animate(now){
 requestAnimationFrame(animate);
 const dt=THREE.MathUtils.clamp((now-last)/16.67,0,2); last=now;
 if(!paused&&!media.isOpen()){
  const direction=reverse?-1:1;
  const driveInput=(gear==='D'||gear==='R')?gas:0;
  speed=gear==='P'?0:THREE.MathUtils.clamp(speed+driveInput*.010*dt-brake*.026*dt-speed*.004*dt,0,1.25);
  heading+=steer*speed*.018*dt*direction;
  car.rotation.y=-heading;
  car.position.x=THREE.MathUtils.clamp(car.position.x+Math.sin(heading)*speed*1.55*dt*direction,-6.1,6.1);
  car.position.z-=Math.cos(heading)*speed*1.55*dt*direction;
  distance+=speed*1.55*dt*.001;
  const loop = car.position.z < -304 ? 312 : car.position.z > 40 ? -312 : 0;
  if (loop) { car.position.z += loop; camera.position.z += loop; traffic.forEach(t => t.position.z += loop); }
  sun.position.z = car.position.z + 22; sun.target.position.z = car.position.z - 8; sun.target.updateMatrixWorld();
  if(!originalPlayerModel) wheels.forEach(w=>{w.rotation.x-=speed*.11*dt*direction;});
  cabin.visible=cameraMode!==3;
  if(cameraMode===3){
   interior.setVisible(true);
   windshield.material.opacity=.2;
   camera.position.copy(car.localToWorld(new THREE.Vector3(0,1.78,.7)));
   camera.lookAt(car.localToWorld(new THREE.Vector3(0,.7,-8)));
  } else {
   interior.setVisible(false);
   windshield.material.opacity=.94;
   const offsets=[
    new THREE.Vector3(car.position.x+Math.sin(heading)*2.2,5.7,car.position.z+12+Math.cos(heading)*2),
    new THREE.Vector3(car.position.x,2.25,car.position.z-1.1),
    new THREE.Vector3(car.position.x+Math.sin(heading)*5,10,car.position.z+19+Math.cos(heading)*4),
    new THREE.Vector3(car.position.x+4.8,2.8,car.position.z+5.5)
   ];
   const offset=offsets[cameraMode===4?3:cameraMode];
   camera.position.lerp(offset,.12);
   camera.position.z=offset.z;
   camera.lookAt(car.position.x,cameraMode===1?1.15:1.25,car.position.z-(cameraMode===1?12:6));
  }
  traffic.forEach((t,i)=>{
   t.position.z-=((.12+(i%3)*.035)*dt);
   if(t.position.z>car.position.z+35)t.position.z=car.position.z-480-i*18;
   const dx=Math.abs(t.position.x-car.position.x),dz=Math.abs(t.position.z-car.position.z);
   if(dx<1.75&&dz<2.8&&speed>.18){speed*=.91;score=Math.max(0,score-1);}
  });
  score+=speed*dt*.4;
 }
 document.querySelector('#speed').textContent=String(Math.round(speed*190)).padStart(3,'0');
 document.querySelector('#gear').textContent=gear;
 dash.update(now);
 miniMap.update();
 const effectiveDt=paused||media.isOpen()?0:dt;
 const drive=city.update({dt:effectiveDt,speed,steer,reverse,cameraMode});
 if(drive)({speed,heading}=drive);
 if(originalPlayerModel){
  const wheelDirection=reverse?-1:1;
  const wheelDistance=speed*(drive ? .88 : 1.55)*effectiveDt*wheelDirection;
  playerWheelAngle-=wheelDistance/playerWheelRadius;
  originalPlayerModel.updateWheelSpin(playerWheelAngle);
  originalPlayerModel.setBrake(brake);
  originalPlayerModel.setCockpitMode(cameraMode===3);
 }
 document.querySelector('#distance').textContent=distance.toFixed(2);
 document.querySelector('#score').textContent=String(Math.floor(score));
 renderer.render(scene,camera);
}
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));});
requestAnimationFrame(animate);
