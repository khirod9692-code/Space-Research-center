import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createPlanetTextures(
  id: string,
  primaryHex: string,
  secondaryHex: string,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; cloudMap?: THREE.CanvasTexture } {
  const width = 512;
  const height = 256;
  const rand = seededRand(
    id.split('').reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 17), 1337),
  );

  // Albedo canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  // Bump canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(secondaryHex);

  if (id === 'earth') {
    // Deep oceanic base
    ctx.fillStyle = '#0F3D6E';
    ctx.fillRect(0, 0, width, height);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, 0, width, height);

    // Continents using organic multi-lobe blobs
    for (let i = 0; i < 42; i++) {
      const cx = rand() * width;
      const cy = 28 + rand() * (height - 56);
      const rx = 16 + rand() * 48;
      const ry = 10 + rand() * 30;
      const grad = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx);
      const isArid = rand() > 0.62;
      grad.addColorStop(0, isArid ? '#B89D6B' : '#2D6A4F');
      grad.addColorStop(0.65, isArid ? '#8E784B' : '#40916C');
      grad.addColorStop(1, 'rgba(15, 61, 110, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();

      const bGrad = bCtx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      bGrad.addColorStop(0, '#DCDCDC');
      bGrad.addColorStop(1, 'rgba(32,32,32,0)');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Polar ice caps
    const northIce = ctx.createLinearGradient(0, 0, 0, 32);
    northIce.addColorStop(0, '#F8FAFC');
    northIce.addColorStop(1, 'rgba(248, 250, 252, 0)');
    ctx.fillStyle = northIce;
    ctx.fillRect(0, 0, width, 32);

    const southIce = ctx.createLinearGradient(0, height - 32, 0, height);
    southIce.addColorStop(0, 'rgba(248, 250, 252, 0)');
    southIce.addColorStop(1, '#F8FAFC');
    ctx.fillStyle = southIce;
    ctx.fillRect(0, height - 32, width, 32);
  } else if (id === 'jupiter' || id === 'saturn' || id === 'uranus' || id === 'neptune') {
    // Gas/Ice giant zonal atmospheric bands
    const bandCount = id === 'jupiter' ? 28 : 18;
    for (let y = 0; y < height; y++) {
      const v = y / height;
      const wave =
        Math.sin(v * Math.PI * bandCount) * 0.5 +
        0.5 +
        Math.sin(v * Math.PI * bandCount * 2.3) * 0.18;
      const t = THREE.MathUtils.clamp(wave, 0, 1);
      const col = c1.clone().lerp(c2, t);
      ctx.fillStyle = `rgb(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)})`;
      ctx.fillRect(0, y, width, 1);

      const bVal = Math.round(110 + t * 40);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(0, y, width, 1);
    }

    // Eddies & storms
    const stormCount = id === 'jupiter' ? 24 : 10;
    for (let i = 0; i < stormCount; i++) {
      const sx = rand() * width;
      const sy = 30 + rand() * (height - 60);
      const rx = 12 + rand() * 34;
      const ry = 4 + rand() * 10;
      ctx.fillStyle =
        id === 'jupiter' && i === 0
          ? 'rgba(186, 74, 46, 0.85)' // Great Red Spot
          : `rgba(255,255,255,${0.08 + rand() * 0.16})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Terrestrial cratered / ridged world (Mercury, Venus, Mars)
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, width, height);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, width, height);

    for (let i = 0; i < 65; i++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const r = 6 + rand() * 38;
      const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      const col = rand() > 0.5 ? c2 : c1.clone().multiplyScalar(0.8);
      grad.addColorStop(0, `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},0.55)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Crater rim bump
      bCtx.strokeStyle = 'rgba(220,220,220,0.38)';
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r * 0.65, 0, Math.PI * 2);
      bCtx.stroke();
    }

    if (id === 'mars') {
      ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
      ctx.fillRect(0, 0, width, 16);
      ctx.fillRect(0, height - 16, width, 16);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  let cloudMap: THREE.CanvasTexture | undefined;
  if (id === 'earth' || id === 'venus') {
    const cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = width;
    cloudCanvas.height = height;
    const cCtx = cloudCanvas.getContext('2d')!;
    cCtx.clearRect(0, 0, width, height);
    const wisps = id === 'earth' ? 75 : 110;
    for (let i = 0; i < wisps; i++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const rx = 18 + rand() * 55;
      const ry = 4 + rand() * 14;
      const g = cCtx.createRadialGradient(cx, cy, 1, cx, cy, rx);
      g.addColorStop(0, id === 'earth' ? 'rgba(255,255,255,0.65)' : 'rgba(255,236,195,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.ellipse(cx, cy, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
      cCtx.fill();
    }
    cloudMap = new THREE.CanvasTexture(cloudCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;
    cloudMap.anisotropy = maxAnisotropy;
  }

  return { map, bumpMap, cloudMap };
}

export function createRingTexture(
  primaryHex: string,
  secondaryHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(90210);
  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(secondaryHex);

  for (let x = 0; x < size; x++) {
    const t = x / size;
    // Cassini division gap around 0.68..0.74
    const cassiniGap = t > 0.67 && t < 0.73 ? 0.08 : 1.0;
    const radialEnvelope = Math.sin(t * Math.PI) * cassiniGap;
    const fineBand = 0.55 + 0.45 * Math.sin(t * 140) * Math.cos(t * 37);
    const alpha = THREE.MathUtils.clamp(radialEnvelope * fineBand * (0.6 + rand() * 0.3), 0, 0.92);
    const col = c1.clone().lerp(c2, 0.3 + 0.7 * Math.sin(t * 25) * 0.5);
    ctx.fillStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDiffractionSpikeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  // Soft core glow
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.14, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 6-point JWST-style + 4-point cross telescope diffraction spikes
  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI / 2];
  for (let i = 0; i < angles.length; i++) {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angles[i]);
    const spikeGrad = ctx.createLinearGradient(-half, 0, half, 0);
    spikeGrad.addColorStop(0, 'rgba(255,255,255,0)');
    spikeGrad.addColorStop(0.42, 'rgba(255,255,255,0.28)');
    spikeGrad.addColorStop(0.5, 'rgba(255,255,255,0.88)');
    spikeGrad.addColorStop(0.58, 'rgba(255,255,255,0.28)');
    spikeGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spikeGrad;
    ctx.fillRect(-half, i === 3 ? -1 : -1.5, size, i === 3 ? 2 : 3);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
