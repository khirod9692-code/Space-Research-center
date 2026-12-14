import * as THREE from 'three';
import { CelestialObject } from '../types/astronomy';
import { SPACE_TEXTURES } from './assetUrls';
import {
  createRelativisticJetMaterial,
  createSpectrumImageMaterial,
  createSpectrumPointsMaterial,
} from './shaders';

/**
 * Builds a multi-part 3D relativistic Black Hole group:
 *  1. Pitch-black Event Horizon Sphere
 *  2. Golden/Cyan Photon Sphere Ring
 *  3. Swirling Equatorial Accretion Disk (photographic plasma texture)
 *  4. Perpendicular Gravitational-Lensing Einstein Halo
 *  5. Spectrum-reactive Accretion Plasma Particles
 *  6. Optional Bipolar Relativistic Jets (M87*, TON 618, Cygnus X-1)
 */
export function buildBlackHoleGroup(
  obj: CelestialObject,
  radius: number,
  options: {
    loadTexture: (url: string) => THREE.Texture;
    glowTexture: THREE.Texture;
    pixelRatio: number;
    spectrumMaterials: THREE.ShaderMaterial[];
  },
): { group: THREE.Group; accretionDisk: THREE.Mesh; lensingHalo: THREE.Mesh } {
  const { loadTexture, glowTexture, pixelRatio, spectrumMaterials } = options;
  const group = new THREE.Group();

  // 1. Pitch-black Event Horizon Sphere
  const horizonRadius = radius * 0.28;
  const horizon = new THREE.Mesh(
    new THREE.SphereGeometry(horizonRadius, 36, 36),
    new THREE.MeshBasicMaterial({ color: 0x010103 }),
  );
  group.add(horizon);

  // 2. Crisp Photon Ring around Event Horizon
  const photonColor = obj.id === 'ton-618' ? 0x7dd3fc : 0xfef3c7;
  const photonRing = new THREE.Mesh(
    new THREE.TorusGeometry(horizonRadius * 1.08, horizonRadius * 0.1, 16, 64),
    new THREE.MeshBasicMaterial({
      color: photonColor,
      transparent: true,
      opacity: 0.92,
    }),
  );
  photonRing.rotation.x = 0.25;
  group.add(photonRing);

  // Soft gravitational aura behind the shadow
  const aura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color(obj.colorHex),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  aura.scale.setScalar(radius * 2.2);
  group.add(aura);

  // 3. Equatorial Relativistic Accretion Disk (masked cleanly around Event Horizon)
  const diskTex = loadTexture(SPACE_TEXTURES.blackholeDisk);
  const diskMat = createSpectrumImageMaterial(diskTex, {
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    radialFade: true,
    innerHole: 0.18,
    opacity: 0.96,
    tintHex: obj.id === 'ton-618' ? '#93C5FD' : '#FFFFFF',
  });
  spectrumMaterials.push(diskMat);

  const accretionDisk = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 3.1, radius * 3.1),
    diskMat,
  );
  accretionDisk.rotation.x = -Math.PI / 2 + 0.14;
  group.add(accretionDisk);

  // 4. Vertical Einstein Gravitational-Lensing Halo (bent cleanly around Event Horizon shadow)
  const lensingMat = createSpectrumImageMaterial(diskTex, {
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    radialFade: true,
    innerHole: 0.36,
    opacity: 0.58,
    tintHex: obj.secondaryColorHex,
  });
  spectrumMaterials.push(lensingMat);
  const lensingHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 1.55, radius * 1.55),
    lensingMat,
  );
  lensingHalo.rotation.y = 0.28;
  lensingHalo.rotation.x = 0.12;
  group.add(lensingHalo);

  // 5. Spectrum-reactive Accretion Plasma Particles
  const pCount = 220;
  const pos = new Float32Array(pCount * 3);
  const col = new Float32Array(pCount * 3);
  const size = new Float32Array(pCount);
  const temp = new Float32Array(pCount);
  const cA = new THREE.Color(obj.colorHex);
  const cB = new THREE.Color(obj.secondaryColorHex);

  for (let i = 0; i < pCount; i++) {
    const r = radius * (0.34 + Math.random() * 1.15);
    const angle = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(angle) * r;
    pos[i * 3 + 1] = (Math.random() - 0.5) * radius * 0.12;
    pos[i * 3 + 2] = Math.sin(angle) * r;
    const mixed = cA.clone().lerp(cB, Math.random());
    col[i * 3] = mixed.r;
    col[i * 3 + 1] = mixed.g;
    col[i * 3 + 2] = mixed.b;
    size[i] = 1.6 + Math.random() * 2.5;
    temp[i] = 0.5 + Math.random() * 0.5;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  pGeo.setAttribute('aTemp', new THREE.BufferAttribute(temp, 1));
  const pMat = createSpectrumPointsMaterial(1.8);
  pMat.uniforms.uPixelRatio.value = pixelRatio;
  spectrumMaterials.push(pMat);
  const pts = new THREE.Points(pGeo, pMat);
  pts.rotation.x = 0.14;
  group.add(pts);

  // 6. Optional Bipolar Relativistic Plasma Jets (soft synchrotron beam shader)
  if (obj.hasRelativisticJet) {
    const jetMat = createRelativisticJetMaterial(obj.id === 'ton-618' ? '#38BDF8' : '#7DD3FC');
    spectrumMaterials.push(jetMat);
    const jetLen = radius * 2.4;
    const jetTop = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.05, jetLen, 24, 1, true), jetMat);
    jetTop.position.y = jetLen * 0.52;

    const jetBot = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.05, jetLen, 24, 1, true), jetMat);
    jetBot.position.y = -jetLen * 0.52;
    jetBot.rotation.z = Math.PI;

    const jetGroup = new THREE.Group();
    jetGroup.add(jetTop, jetBot);
    jetGroup.rotation.x = 0.14;
    group.add(jetGroup);
  }

  return { group, accretionDisk, lensingHalo };
}

/**
 * Builds a museum-grade 270-degree 3D planetary/stellar structural cutaway:
 *  - Solid glowing spherical innermost core
 *  - Concentric cutaway mantle & outer core shells
 *  - Sealed radial cross-section wedge rings along the two cut faces (phi=0 and phi=1.5π)
 *  - Outer 270-degree surface crust shell using the planet/star's real material
 */
export function buildInteriorCutawayGroup(
  obj: CelestialObject,
  radius: number,
  outerSurfaceMaterial: THREE.Material,
): THREE.Group {
  const cutaway = new THREE.Group();
  const layers = obj.internalLayers ?? [];
  const phiStart = 0;
  const phiLength = Math.PI * 1.5;

  // Outer crust 270-degree cutaway shell (double-sided so zooming inside/under reveals interior wall)
  const outerMat = outerSurfaceMaterial.clone();
  outerMat.side = THREE.DoubleSide;
  const outerShell = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 40, 32, phiStart, phiLength, 0, Math.PI),
    outerMat,
  );
  cutaway.add(outerShell);

  // Build concentric geological / stellar interior layers from innermost to outermost
  const sorted = [...layers].sort((a, b) => a.radiusRatio - b.radiusRatio);
  for (let i = 0; i < sorted.length; i++) {
    const layer = sorted[i];
    const rOuter = radius * layer.radiusRatio;
    const rInner = i === 0 ? 0 : radius * sorted[i - 1].radiusRatio;

    const layerMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(layer.colorHex),
      emissive: new THREE.Color(layer.colorHex),
      emissiveIntensity: i === 0 ? 0.65 : obj.category === 'star' ? 0.48 : 0.22,
      roughness: i === 0 ? 0.32 : 0.55,
      metalness: i === 0 ? 0.25 : 0.08,
      side: THREE.DoubleSide,
    });

    if (i === 0) {
      // Innermost core rendered as a full 3D sphere protruding cleanly inside the open wedge
      const coreSphere = new THREE.Mesh(
        new THREE.SphereGeometry(rOuter, 30, 30),
        layerMat,
      );
      cutaway.add(coreSphere);
    } else {
      // Concentric cutaway shell
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(rOuter, 34, 26, phiStart, phiLength, 0, Math.PI),
        layerMat,
      );
      cutaway.add(shell);
    }

    // Add solid radial cross-section slice walls between rInner and rOuter (for outer layers too)
    if (i > 0) {
      const capGeo = new THREE.RingGeometry(rInner, rOuter, 32, 1, Math.PI / 2, Math.PI);
      const cap1 = new THREE.Mesh(capGeo, layerMat);
      const cap2 = new THREE.Mesh(capGeo, layerMat);
      cap2.rotation.y = -Math.PI / 2;
      cutaway.add(cap1, cap2);
    }
  }

  // Crust wall cap between outermost internal layer and surface radius
  if (sorted.length > 0) {
    const lastR = radius * sorted[sorted.length - 1].radiusRatio;
    if (radius - lastR > 0.005 * radius) {
      const crustCapMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(obj.secondaryColorHex || obj.colorHex),
        roughness: 0.72,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
      const crustCapGeo = new THREE.RingGeometry(lastR, radius, 32, 1, Math.PI / 2, Math.PI);
      const c1 = new THREE.Mesh(crustCapGeo, crustCapMat);
      const c2 = new THREE.Mesh(crustCapGeo, crustCapMat);
      c2.rotation.y = -Math.PI / 2;
      cutaway.add(c1, c2);
    }
  }

  return cutaway;
}
