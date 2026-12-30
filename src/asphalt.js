// Procedural, tileable asphalt for DUSHANBE DRIVE 3D.
// Generated locally at runtime: no external image or network request is needed.
export function createAsphaltMaterial(THREE, { repeatX = 1, repeatY = 1, worldScale = 0.2 } = {}) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false });
  const pixels = ctx.createImageData(size, size);
  const tau = Math.PI * 2;

  // Integer-frequency harmonics make the broad aggregate pattern tile seamlessly.
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = Math.sin(tau * (u * 5 + v * 7)) * 2.7
        + Math.sin(tau * (u * 11 - v * 13)) * 1.8
        + Math.sin(tau * (u * 19 + v * 17)) * 1.1;
      const grain = Math.sin(tau * (u * 83 + v * 71)) * 2.2
        + Math.sin(tau * (u * 137 - v * 109)) * 1.5
        + Math.sin(tau * (u * 211 + v * 181)) * 1.0;
      const fine = Math.sin(tau * (u * 239 - v * 227)) * 1.2;
      const value = Math.max(0, Math.min(255, 61 + macro + grain + fine));
      const i = (y * size + x) * 4;
      pixels.data[i] = value * 0.97;
      pixels.data[i + 1] = value;
      pixels.data[i + 2] = value * 1.035;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);

  // Fine mineral aggregate, with a deterministic seed and a quiet contrast range.
  let seed = 0x51f15e;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 5200; i++) {
    const x = 8 + random() * (size - 16);
    const y = 8 + random() * (size - 16);
    const r = 0.35 + random() * 1.05;
    const light = random() > 0.52;
    ctx.fillStyle = light ? 'rgba(165,170,174,0.10)' : 'rgba(8,11,14,0.12)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }

  // Subtle repair patches and worn areas, kept away from the tile boundary.
  for (let i = 0; i < 9; i++) {
    const x = 48 + random() * (size - 96);
    const y = 48 + random() * (size - 96);
    const rx = 16 + random() * 32;
    const ry = 9 + random() * 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(random() * Math.PI);
    const patch = ctx.createRadialGradient(0, 0, 1, 0, 0, Math.max(rx, ry));
    patch.addColorStop(0, 'rgba(18,21,24,0.10)');
    patch.addColorStop(0.72, 'rgba(18,21,24,0.045)');
    patch.addColorStop(1, 'rgba(18,21,24,0)');
    ctx.fillStyle = patch;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, tau);
    ctx.fill();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texture,
    roughness: 0.96,
    metalness: 0.015,
    bumpMap: texture,
    bumpScale: 0.025 / Math.max(0.05, worldScale)
  });
  material.name = 'Dushanbe procedural asphalt';
  material.userData.proceduralAsphalt = true;
  return material;
}
