import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CelestialObject } from '../types/astronomy';
import { EARTH_DIAMETER_KM } from '../utils/astronomyMath';
import {
  createDiffractionSpikeTexture,
  createGlowSpriteTexture,
  createPlanetTextures,
  createRingTexture,
} from './proceduralTextures';
import {
  createAtmosphereMaterial,
  createSpectrumImageMaterial,
  createStarSurfaceMaterial,
  createSupernovaShellMaterial,
} from './shaders';
import { SPACE_TEXTURES } from './assetUrls';
import { buildBlackHoleGroup } from './celestialBuilders';

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class EarthComparisonScene {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private earthGroup: THREE.Group;
  private targetGroup: THREE.Group;
  private earthMarker: THREE.Sprite;
  private animatedMaterials: THREE.ShaderMaterial[] = [];
  private targetAccretionDisk: THREE.Object3D | null = null;
  private glowTex: THREE.CanvasTexture;
  private spikeTex: THREE.CanvasTexture;
  private loadedTextures: THREE.Texture[] = [];
  private lastFrameMs = 0;
  private elapsedSeconds = 0;
  private frameId = 0;
  private disposed = false;
  private trueScaleMode = true;
  private diameterRatio: number;

  constructor(container: HTMLElement, target: CelestialObject) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();
    this.diameterRatio = target.diameterKm / EARTH_DIAMETER_KM;

    const w = Math.max(1, container.clientWidth || 720);
    const h = Math.max(1, container.clientHeight || 420);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070a12);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 500);
    this.camera.position.set(0, 1.4, 9.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 40;

    // 3-point scientific studio lighting
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x111827, 0.7);
    const key = new THREE.DirectionalLight(0xfff4e0, 2.2);
    key.position.set(6, 5, 8);
    const rim = new THREE.DirectionalLight(0x06b6d4, 0.75);
    rim.position.set(-7, 3, -6);
    this.scene.add(hemi, key, rim);

    // Subtle measurement baseline grid
    const grid = new THREE.GridHelper(24, 24, 0x1e293b, 0x0f172a);
    grid.position.y = -3.1;
    this.scene.add(grid);

    this.glowTex = createGlowSpriteTexture();
    this.spikeTex = createDiffractionSpikeTexture();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Build Reference Earth Group with real Blue Marble Earth texture
    this.earthGroup = new THREE.Group();
    const earthTex = createPlanetTextures('earth', '#2B6CB0', '#38A169', maxAniso);
    const realEarthTex = new THREE.TextureLoader().load(SPACE_TEXTURES.earthMap);
    realEarthTex.colorSpace = THREE.SRGBColorSpace;
    realEarthTex.anisotropy = maxAniso;
    this.loadedTextures.push(realEarthTex);

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 40),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: realEarthTex,
        bumpMap: earthTex.bumpMap,
        bumpScale: 0.03,
        roughness: 0.48,
      }),
    );
    this.earthGroup.add(earthMesh);

    if (earthTex.cloudMap) {
      const clouds = new THREE.Mesh(
        new THREE.SphereGeometry(1.02, 32, 32),
        new THREE.MeshStandardMaterial({
          map: earthTex.cloudMap,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        }),
      );
      this.earthGroup.add(clouds);
    }

    const earthAtmo = createAtmosphereMaterial('#38BDF8', 0.9);
    this.animatedMaterials.push(earthAtmo);
    this.earthGroup.add(new THREE.Mesh(new THREE.SphereGeometry(1.09, 28, 28), earthAtmo));

    // Tiny glowing beacon around Earth when true scale shrinks Earth below 0.1 units
    this.earthMarker = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.earthMarker.scale.setScalar(0.8);
    this.scene.add(this.earthMarker);
    this.scene.add(this.earthGroup);

    // Build Target Celestial Object Group
    this.targetGroup = this.buildTargetGroup(target, maxAniso);
    this.scene.add(this.targetGroup);

    this.applyScaleLayout();
    this.lastFrameMs = performance.now();

    window.addEventListener('resize', this.onResize);
    this.tick();
  }

  private buildTargetGroup(target: CelestialObject, maxAniso: number): THREE.Group {
    const group = new THREE.Group();

    if (target.category === 'planet') {
      const tex = createPlanetTextures(target.id, target.colorHex, target.secondaryColorHex, maxAniso);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(1, 36, 36),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: tex.map,
          bumpMap: tex.bumpMap,
          bumpScale: 0.03,
          roughness: 0.65,
        }),
      );
      group.add(mesh);

      if (target.hasRings) {
        const ringGeo = new THREE.RingGeometry(1.35, 2.35, 64);
        const pos = ringGeo.attributes.position;
        const uv = ringGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const r = Math.hypot(pos.getX(i), pos.getY(i));
          uv.setXY(i, (r - 1.35) / 1.0, 0.5);
        }
        const ringMat = new THREE.MeshStandardMaterial({
          map: createRingTexture(target.colorHex, target.secondaryColorHex, maxAniso),
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2 - 0.42;
        group.add(ring);
      }
    } else if (target.category === 'supernova' || target.category === 'nebula') {
      const nebTex = new THREE.TextureLoader().load(SPACE_TEXTURES.crabNebula);
      nebTex.colorSpace = THREE.SRGBColorSpace;
      this.loadedTextures.push(nebTex);
      const shellMat = createSupernovaShellMaterial(target.colorHex, target.secondaryColorHex);
      const plateMat = createSpectrumImageMaterial(nebTex, {
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        radialFade: true,
        opacity: 0.85,
      });
      this.animatedMaterials.push(shellMat, plateMat);
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), shellMat);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), plateMat);
      group.add(shell, plate);
    } else if (target.category === 'galaxy') {
      const galTex = new THREE.TextureLoader().load(SPACE_TEXTURES.galaxySpiral);
      galTex.colorSpace = THREE.SRGBColorSpace;
      this.loadedTextures.push(galTex);
      const galMat = createSpectrumImageMaterial(galTex, {
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        radialFade: true,
        opacity: 0.92,
      });
      this.animatedMaterials.push(galMat);
      const disk = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), galMat);
      disk.rotation.x = -0.55;
      group.add(disk);
    } else if (target.category === 'blackhole') {
      const built = buildBlackHoleGroup(target, 0.95, {
        loadTexture: (url) => {
          const t = new THREE.TextureLoader().load(url);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = maxAniso;
          this.loadedTextures.push(t);
          return t;
        },
        glowTexture: this.glowTex,
        pixelRatio: this.renderer.getPixelRatio(),
        spectrumMaterials: this.animatedMaterials,
      });
      this.targetAccretionDisk = built.accretionDisk;
      group.add(built.group);
    } else {
      const starMat = createStarSurfaceMaterial(target.colorHex, target.secondaryColorHex);
      this.animatedMaterials.push(starMat);
      const star = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 36), starMat);
      group.add(star);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.spikeTex,
          color: new THREE.Color(target.colorHex),
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      halo.scale.setScalar(3.6);
      group.add(halo);
    }

    return group;
  }

  public setTrueScaleMode(trueScale: boolean): void {
    this.trueScaleMode = trueScale;
    this.applyScaleLayout();
  }

  private applyScaleLayout(): void {
    const ratio = this.diameterRatio;

    if (!this.trueScaleMode) {
      // Side-by-side compressed logarithmic inspection scale so both bodies are clearly inspectable
      const targetR = THREE.MathUtils.clamp(1 + Math.log10(Math.max(1, ratio)) * 0.48, 0.6, 2.75);
      const earthR = ratio < 1 ? 1.5 : Math.max(0.45, 1.4 - Math.log10(Math.max(1, ratio)) * 0.12);
      this.earthGroup.scale.setScalar(earthR);
      this.targetGroup.scale.setScalar(targetR);
      this.earthGroup.position.set(-2.6, 0, 0);
      this.targetGroup.position.set(1.8, 0, 0);
      this.earthMarker.position.copy(this.earthGroup.position);
      this.earthMarker.material.opacity = 0;
      return;
    }

    // True proportional diameter ratio (clamped so Target fits within 3.2 unit radius, Earth scales down accurately)
    if (ratio >= 1) {
      const targetR = Math.min(2.9, Math.max(1.2, Math.sqrt(ratio) * 0.45));
      const earthR = Math.max(0.015, targetR / ratio);
      this.targetGroup.scale.setScalar(targetR);
      this.earthGroup.scale.setScalar(earthR);
      this.targetGroup.position.set(1.3, 0, 0);
      this.earthGroup.position.set(-1.3 - targetR - Math.max(earthR, 0.25), 0, 0);
      this.earthMarker.position.copy(this.earthGroup.position);
      this.earthMarker.material.opacity = earthR < 0.12 ? 0.85 : 0;
    } else {
      const earthR = 1.65;
      const targetR = earthR * ratio;
      this.earthGroup.scale.setScalar(earthR);
      this.targetGroup.scale.setScalar(targetR);
      this.earthGroup.position.set(-1.7, 0, 0);
      this.targetGroup.position.set(1.7, 0, 0);
      this.earthMarker.material.opacity = 0;
    }
  }

  private onResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || 720);
    const h = Math.max(1, this.container.clientHeight || 420);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private tick = (): void => {
    if (this.disposed) return;
    const nowMs = performance.now();
    const rawDt = Math.max(0.001, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    const dt = Math.min(rawDt, 0.1);
    this.elapsedSeconds += dt;
    const elapsed = this.elapsedSeconds;

    this.earthGroup.rotation.y += dt * 0.28;
    this.targetGroup.rotation.y += dt * 0.2;
    if (this.targetAccretionDisk) {
      this.targetAccretionDisk.rotation.z += dt * 0.85;
    }
    for (const mat of this.animatedMaterials) {
      if (mat.uniforms.uTime) mat.uniforms.uTime.value = elapsed;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    this.glowTex.dispose();
    this.spikeTex.dispose();
    this.loadedTextures.forEach((t) => t.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
