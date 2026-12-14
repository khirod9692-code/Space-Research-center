import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CELESTIAL_CATALOG } from '../data/celestialCatalog';
import { CelestialObject, FlightInput, SpectrumMode } from '../types/astronomy';
import {
  computeOrbitalPositionAu,
  computeSupernovaDiameterKm,
} from '../utils/astronomyMath';
import {
  createDiffractionSpikeTexture,
  createGlowSpriteTexture,
  createPlanetTextures,
  createRingTexture,
} from './proceduralTextures';
import {
  createAtmosphereMaterial,
  createSpectrumImageMaterial,
  createSpectrumPointsMaterial,
  createStarSurfaceMaterial,
  createSupernovaShellMaterial,
} from './shaders';
import { SPACE_TEXTURES } from './assetUrls';
import { buildBlackHoleGroup, buildInteriorCutawayGroup } from './celestialBuilders';

// Scratch math objects to guarantee zero GC allocations inside the render loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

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

function auToSceneRadius(au: number): number {
  if (au <= 0) return 0;
  // Logarithmic compression within the Solar System so outer planets stay visually navigable
  return 6.5 + Math.log10(1 + au * 4.2) * 34;
}

export interface UniverseSceneCallbacks {
  onSelectObject: (id: string) => void;
  onLogZoomChange: (logZoom: number) => void;
  onWarpStateChange: (warping: boolean, targetName?: string) => void;
  onInteriorModeChange?: (active: boolean) => void;
  onWebGLError?: (msg: string) => void;
}

interface ObjectEntry {
  data: CelestialObject;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  starMaterial?: THREE.ShaderMaterial;
  atmosphereMaterial?: THREE.ShaderMaterial;
  shellMaterials?: THREE.ShaderMaterial[];
  cloudMesh?: THREE.Mesh;
  pulsarGroup?: THREE.Group;
  exteriorMeshes?: THREE.Object3D[];
  cutawayGroup?: THREE.Group;
  blackholeDiskMesh?: THREE.Object3D;
  baseScale: number;
}

export class UniverseScene {
  private container: HTMLElement;
  private callbacks: UniverseSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private tierGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  private starMapGroup: THREE.Group;
  private objects = new Map<string, ObjectEntry>();
  private interactableMeshes: THREE.Mesh[] = [];
  private spectrumMaterials: THREE.ShaderMaterial[] = [];
  private glowTexture: THREE.CanvasTexture;
  private spikeTexture: THREE.CanvasTexture;
  private loadedTextures: THREE.Texture[] = [];

  private starfieldBg: THREE.Points;
  private universeSkybox: THREE.Mesh;
  private selectionRing: THREE.LineLoop;
  private warpGroup: THREE.Group;
  private warpLines: THREE.LineSegments;
  private warpMat: THREE.LineBasicMaterial;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private ndc = new THREE.Vector2();

  // Dynamic simulation state
  private logZoom = 23;
  private targetLogZoom = 23;
  private spectrumModeTarget = 0; // 0 visible, 1 infrared, 2 xray
  private spectrumModeCurrent = 0;
  private simulationYears = 0;
  private timeSpeedYearsPerSec = 0.08;
  private isPaused = false;
  private selectedId: string | null = 'earth';
  private trackingId: string | null = 'earth';
  private flightInput: FlightInput = { forward: 0, right: 0, up: 0 };
  private keysPressed = new Set<string>();
  private interiorManualMode = false;
  private interiorActiveLast = false;

  // Warp transition state
  private warpActive = false;
  private warpProgress = 0;
  private warpTargetId: string | null = null;
  private warpStartCamOffset = new THREE.Vector3();
  private warpEndCamOffset = new THREE.Vector3();
  private warpStartTarget = new THREE.Vector3();

  private lastFrameMs = 0;
  private elapsedSeconds = 0;
  private frameId = 0;
  private disposed = false;
  private lastHudSyncTime = 0;
  private onContextLostBound: (e: Event) => void;
  private onResizeBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private touchPinchDist: number | null = null;
  private onTouchStartBound: (e: TouchEvent) => void;
  private onTouchMoveBound: (e: TouchEvent) => void;
  private onTouchEndBound: () => void;

  constructor(container: HTMLElement, callbacks: UniverseSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false;

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060b);
    this.scene.fog = new THREE.FogExp2(0x04060b, 0.00045);

    // Environment reflection via RoomEnvironment (mandatory PBR specular depth)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(55, width / height, 0.05, 5000);
    this.camera.position.set(22, 16, 42);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.enableZoom = false; // Handled by continuous logarithmic zoom!
    this.controls.enablePan = true;
    this.controls.rotateSpeed = 0.65;
    this.controls.minDistance = 0.08;
    this.controls.maxDistance = 600;
    this.controls.target.set(0, 0, 0);

    // Cancel warp & tracking when user manually orbits
    this.controls.addEventListener('start', () => {
      if (this.warpActive) {
        this.warpActive = false;
        this.callbacks.onWarpStateChange(false);
      }
      this.trackingId = null;
    });

    this.glowTexture = createGlowSpriteTexture();
    this.spikeTexture = createDiffractionSpikeTexture();

    // Lighting rig: warm solar key light + cool galactic hemisphere fill
    const hemiLight = new THREE.HemisphereLight(0x8bb8ff, 0x1a1e2e, 0.72);
    this.scene.add(hemiLight);

    const sunLight = new THREE.PointLight(0xfff1d6, 3.2, 420, 0.25);
    sunLight.position.set(0, 0, 0);
    this.scene.add(sunLight);

    // Subtle rim light for deep space silhouettes
    const rimDir = new THREE.DirectionalLight(0x38bdf8, 0.35);
    rimDir.position.set(-80, 60, -100);
    this.scene.add(rimDir);

    // Tier Groups
    this.tierGroups = [
      new THREE.Group(),
      new THREE.Group(),
      new THREE.Group(),
      new THREE.Group(),
    ];
    this.tierGroups.forEach((g) => this.scene.add(g));

    // Google-Earth-style 3D Star Map Coordinate Sphere & Pins (attached to Tier 1)
    this.starMapGroup = new THREE.Group();
    this.starMapGroup.visible = false;
    this.tierGroups[1].add(this.starMapGroup);

    // Selection reticle hairline ring (always 1px sharp regardless of target scale)
    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
    }
    const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
    const ringMat = new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.selectionRing = new THREE.LineLoop(ringGeo, ringMat);
    this.scene.add(this.selectionRing);

    // Build deep-field photographic universe skybox + pinpoint background starfield
    this.universeSkybox = this.buildUniverseSkybox();
    this.scene.add(this.universeSkybox);
    this.starfieldBg = this.buildDeepStarfield();
    this.scene.add(this.starfieldBg);

    // Build all 4 cosmic tiers + 3D Star Map overlay
    this.buildSolarSystemTier();
    this.buildInterstellarTier();
    this.buildStarMapOverlay();
    this.buildGalacticTier();
    this.buildCosmicWebTier();

    // Build Warp Tunnel streaks attached to camera
    const { group: warpGroup, lines: warpLines, mat: warpMat } = this.buildWarpTunnel();
    this.warpGroup = warpGroup;
    this.warpLines = warpLines;
    this.warpMat = warpMat;
    this.scene.add(this.warpGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebGLError?.('WebGL context lost. Waiting for GPU recovery.');
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);

    this.onWheelBound = (e: WheelEvent) => this.handleWheel(e);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: false });

    this.onPointerDownBound = (e: PointerEvent) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    this.onPointerUpBound = (e: PointerEvent) => this.handlePointerUp(e);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpBound);

    this.onTouchStartBound = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        this.touchPinchDist = Math.hypot(dx, dy);
      }
    };
    this.onTouchMoveBound = (e: TouchEvent) => {
      if (e.touches.length === 2 && this.touchPinchDist !== null) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const newDist = Math.hypot(dx, dy);
        const delta = (this.touchPinchDist - newDist) * 0.08;
        this.touchPinchDist = newDist;
        this.setLogZoom(this.targetLogZoom + delta);
      }
    };
    this.onTouchEndBound = () => {
      this.touchPinchDist = null;
    };
    this.renderer.domElement.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.renderer.domElement.addEventListener('touchmove', this.onTouchMoveBound, { passive: true });
    this.renderer.domElement.addEventListener('touchend', this.onTouchEndBound);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      this.keysPressed.add(e.code);
    };
    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keysPressed.delete(e.code);
    };
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);

    // Initialize camera around Earth/Solar System overview
    this.lastFrameMs = performance.now();
    this.updateTierScales(this.logZoom);
    this.updateCelestialPositions(0);
    this.tick();
  }

  private buildDeepStarfield(): THREE.Points {
    const count = 2400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const temps = new Float32Array(count);

    const palette = [
      new THREE.Color(0xcbe8ff),
      new THREE.Color(0xfff4d6),
      new THREE.Color(0xffb88c),
      new THREE.Color(0x93c5fd),
    ];

    for (let i = 0; i < count; i++) {
      const r = 450 + Math.random() * 1400;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      sizes[i] = 1.2 + Math.random() * 2.8;
      temps[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aTemp', new THREE.BufferAttribute(temps, 1));

    const mat = createSpectrumPointsMaterial(1.5);
    mat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.spectrumMaterials.push(mat);

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  private buildWarpTunnel(): {
    group: THREE.Group;
    lines: THREE.LineSegments;
    mat: THREE.LineBasicMaterial;
  } {
    const group = new THREE.Group();
    const count = 220;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.5 + Math.random() * 18;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const z = -Math.random() * 70 - 4;
      const len = 3 + Math.random() * 11;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z + len;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.frustumCulled = false;
    group.add(lines);
    group.visible = false;
    return { group, lines, mat };
  }

  private registerInteractive(
    data: CelestialObject,
    group: THREE.Group,
    hitRadius: number,
    extras: Partial<ObjectEntry> = {},
  ): ObjectEntry {
    const hitGeo = new THREE.SphereGeometry(Math.max(hitRadius, 1.35), 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.celestialId = data.id;
    group.add(hitMesh);
    this.interactableMeshes.push(hitMesh);

    const entry: ObjectEntry = {
      data,
      group,
      hitMesh,
      baseScale: 1,
      ...extras,
    };
    this.objects.set(data.id, entry);
    return entry;
  }

  private loadSpaceTexture(url: string): THREE.Texture {
    const tex = new THREE.TextureLoader().load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.loadedTextures.push(tex);
    return tex;
  }

  private buildUniverseSkybox(): THREE.Mesh {
    const tex = this.loadSpaceTexture(SPACE_TEXTURES.universeSkybox);
    tex.wrapS = THREE.RepeatWrapping;
    const mat = createSpectrumImageMaterial(tex, {
      side: THREE.BackSide,
      opacity: 0.68,
      depthWrite: false,
    });
    this.spectrumMaterials.push(mat);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 48, 32), mat);
    sky.frustumCulled = false;
    return sky;
  }

  private buildSolarSystemTier(): void {
    const tier0 = this.tierGroups[0];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const solarObjects = CELESTIAL_CATALOG.filter((o) => o.scaleTier === 0);

    for (const obj of solarObjects) {
      const group = new THREE.Group();

      if (obj.id === 'sun') {
        // Composite Sun: photosphere shader + chromosphere shell + JWST diffraction corona + solar prominence arc
        const sunMat = createStarSurfaceMaterial(obj.colorHex, obj.secondaryColorHex);
        this.spectrumMaterials.push(sunMat);
        const core = new THREE.Mesh(new THREE.SphereGeometry(obj.visualRadius, 40, 40), sunMat);
        group.add(core);

        const chromoMat = createAtmosphereMaterial('#FF9500', 0.9);
        this.spectrumMaterials.push(chromoMat);
        const chromo = new THREE.Mesh(new THREE.SphereGeometry(obj.visualRadius * 1.14, 32, 32), chromoMat);
        group.add(chromo);

        const corona = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.spikeTexture,
            color: 0xffc86b,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        corona.scale.setScalar(obj.visualRadius * 4.8);
        group.add(corona);

        // Solar magnetic flare loop
        const loopGeo = new THREE.TorusGeometry(obj.visualRadius * 0.32, 0.06, 10, 28, Math.PI);
        const loopMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a, transparent: true, opacity: 0.75 });
        const loop = new THREE.Mesh(loopGeo, loopMat);
        loop.position.set(obj.visualRadius * 0.92, 0.4, 0);
        loop.rotation.z = -Math.PI / 2;
        group.add(loop);

        tier0.add(group);
        let sunCutaway: THREE.Group | undefined;
        if (obj.internalLayers && obj.internalLayers.length >= 2) {
          sunCutaway = buildInteriorCutawayGroup(obj, obj.visualRadius, sunMat);
          const outerShell = sunCutaway.children[0] as THREE.Mesh | undefined;
          if (outerShell && outerShell.material instanceof THREE.ShaderMaterial) {
            this.spectrumMaterials.push(outerShell.material);
          }
          sunCutaway.visible = false;
          group.add(sunCutaway);
        }
        this.registerInteractive(obj, group, obj.visualRadius * 1.35, {
          starMaterial: sunMat,
          atmosphereMaterial: chromoMat,
          exteriorMeshes: [core, chromo],
          cutawayGroup: sunCutaway,
        });
        continue;
      }

      // Orbit ring guide
      const orbitR = auToSceneRadius(obj.semiMajorAxisAu ?? 1);
      const orbitPts: THREE.Vector3[] = [];
      const segments = 96;
      const incRad = ((obj.orbitalInclinationDeg ?? 0) * Math.PI) / 180;
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const x = Math.cos(a) * orbitR;
        const zFlat = Math.sin(a) * orbitR;
        orbitPts.push(new THREE.Vector3(x, zFlat * Math.sin(incRad), zFlat * Math.cos(incRad)));
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
      const orbitLine = new THREE.Line(
        orbitGeo,
        new THREE.LineBasicMaterial({
          color: obj.id === 'earth' ? 0x06b6d4 : 0x334155,
          transparent: true,
          opacity: obj.id === 'earth' ? 0.52 : 0.3,
        }),
      );
      tier0.add(orbitLine);

      // Composite Planet Group (real Blue Marble image for Earth + procedural relief/bands)
      const { map, bumpMap, cloudMap } = createPlanetTextures(
        obj.id,
        obj.colorHex,
        obj.secondaryColorHex,
        maxAniso,
      );
      const activeAlbedo = obj.id === 'earth' ? this.loadSpaceTexture(SPACE_TEXTURES.earthMap) : map;
      const planetMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: activeAlbedo,
        bumpMap,
        bumpScale: 0.04,
        roughness: obj.id === 'earth' ? 0.48 : 0.76,
        metalness: 0.08,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(obj.visualRadius, 40, 40), planetMat);
      group.add(sphere);

      let cloudMesh: THREE.Mesh | undefined;
      if (cloudMap) {
        const cloudMat = new THREE.MeshStandardMaterial({
          map: cloudMap,
          transparent: true,
          opacity: 0.72,
          roughness: 0.9,
          depthWrite: false,
        });
        cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(obj.visualRadius * 1.022, 32, 32), cloudMat);
        group.add(cloudMesh);
      }

      const atmoColor =
        obj.id === 'earth'
          ? '#38BDF8'
          : obj.id === 'mars'
            ? '#EA580C'
            : obj.colorHex;
      const atmoMat = createAtmosphereMaterial(atmoColor, obj.id === 'earth' ? 0.9 : 0.45);
      this.spectrumMaterials.push(atmoMat);
      const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(obj.visualRadius * 1.09, 28, 28), atmoMat);
      group.add(atmoMesh);

      if (obj.hasRings) {
        const innerR = obj.visualRadius * 1.35;
        const outerR = obj.id === 'saturn' ? obj.visualRadius * 2.45 : obj.visualRadius * 1.8;
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 64);
        // Remap UVs radially so 1D ring texture maps cleanly from inner to outer edge
        const pos = ringGeo.attributes.position;
        const uv = ringGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const r = Math.sqrt(x * x + y * y);
          const u = (r - innerR) / (outerR - innerR);
          uv.setXY(i, u, 0.5);
        }
        const ringTex = createRingTexture(obj.colorHex, obj.secondaryColorHex, maxAniso);
        const ringMat = new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          side: THREE.DoubleSide,
          roughness: 0.65,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2 - (obj.id === 'uranus' ? 1.35 : 0.42);
        group.add(ringMesh);
      }

      if (obj.id === 'earth') {
        // Add Moon orbiting Earth
        const moonPivot = new THREE.Group();
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 20, 20),
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.88, metalness: 0.05 }),
        );
        moon.position.set(2.1, 0.15, 0);
        moonPivot.add(moon);
        group.add(moonPivot);
      }

      let planetCutaway: THREE.Group | undefined;
      if (obj.internalLayers && obj.internalLayers.length >= 2) {
        planetCutaway = buildInteriorCutawayGroup(obj, obj.visualRadius, planetMat);
        planetCutaway.visible = false;
        group.add(planetCutaway);
      }

      const exteriorList: THREE.Object3D[] = [sphere, atmoMesh];
      if (cloudMesh) exteriorList.push(cloudMesh);

      tier0.add(group);
      this.registerInteractive(obj, group, Math.max(obj.visualRadius * 1.6, 1.5), {
        atmosphereMaterial: atmoMat,
        cloudMesh,
        exteriorMeshes: exteriorList,
        cutawayGroup: planetCutaway,
      });
    }

    // Instanced Asteroid Belt between Mars and Jupiter
    const asteroidCount = 220;
    const astGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const astMat = new THREE.MeshStandardMaterial({
      color: 0x7c7872,
      roughness: 0.9,
      metalness: 0.12,
    });
    const astMesh = new THREE.InstancedMesh(astGeo, astMat, asteroidCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < asteroidCount; i++) {
      const angle = (i / asteroidCount) * Math.PI * 2 + Math.random() * 0.2;
      const r = 27.5 + (Math.random() - 0.5) * 4.5;
      dummy.position.set(
        Math.cos(angle) * r,
        (Math.random() - 0.5) * 1.2,
        Math.sin(angle) * r,
      );
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const s = 0.6 + Math.random() * 1.1;
      dummy.scale.set(s, s * 0.75, s * 0.9);
      dummy.updateMatrix();
      astMesh.setMatrixAt(i, dummy.matrix);
    }
    astMesh.computeBoundingSphere();
    tier0.add(astMesh);
  }

  private buildInterstellarTier(): void {
    const tier1 = this.tierGroups[1];
    const interstellarObjs = CELESTIAL_CATALOG.filter((o) => o.scaleTier === 1);

    // Local interstellar starfield around Solar System
    const count = 900;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const temps = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 12 + Math.random() * 165;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.55;
      pos[i * 3 + 2] = r * Math.cos(phi);
      const col = new THREE.Color().setHSL(0.56 + Math.random() * 0.14, 0.65, 0.75);
      cols[i * 3] = col.r;
      cols[i * 3 + 1] = col.g;
      cols[i * 3 + 2] = col.b;
      sizes[i] = 1.4 + Math.random() * 2.2;
      temps[i] = Math.random();
    }
    const fieldGeo = new THREE.BufferGeometry();
    fieldGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    fieldGeo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
    fieldGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    fieldGeo.setAttribute('aTemp', new THREE.BufferAttribute(temps, 1));
    const fieldMat = createSpectrumPointsMaterial(1.6);
    fieldMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.spectrumMaterials.push(fieldMat);
    const fieldPts = new THREE.Points(fieldGeo, fieldMat);
    fieldPts.frustumCulled = false;
    tier1.add(fieldPts);

    for (const obj of interstellarObjs) {
      const group = new THREE.Group();
      group.position.set(...obj.scenePosition);

      if (obj.category === 'supernova' || obj.category === 'nebula') {
        // Composite Supernova Remnant / Nebula: Pulsar Core + Polar Jets + Dual Shock Shells + Filament Ejecta Cloud
        const pulsarGroup = new THREE.Group();
        const pulsarCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
        );
        pulsarGroup.add(pulsarCore);

        const jetMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const jetTop = new THREE.Mesh(new THREE.ConeGeometry(0.45, obj.visualRadius * 1.4, 16, 1, true), jetMat);
        jetTop.position.y = obj.visualRadius * 0.7;
        jetTop.rotation.x = Math.PI;
        const jetBot = new THREE.Mesh(new THREE.ConeGeometry(0.45, obj.visualRadius * 1.4, 16, 1, true), jetMat);
        jetBot.position.y = -obj.visualRadius * 0.7;
        pulsarGroup.add(jetTop, jetBot);
        pulsarGroup.rotation.z = 0.38;
        group.add(pulsarGroup);

        const innerShellMat = createSupernovaShellMaterial(obj.colorHex, obj.secondaryColorHex);
        const outerShellMat = createSupernovaShellMaterial(obj.secondaryColorHex, obj.colorHex);
        this.spectrumMaterials.push(innerShellMat, outerShellMat);

        const innerShell = new THREE.Mesh(
          new THREE.IcosahedronGeometry(obj.visualRadius * 0.62, 3),
          innerShellMat,
        );
        const outerShell = new THREE.Mesh(
          new THREE.IcosahedronGeometry(obj.visualRadius, 3),
          outerShellMat,
        );
        group.add(innerShell, outerShell);

        // Ejecta filament particles
        const ejCount = 320;
        const ejPos = new Float32Array(ejCount * 3);
        const ejCol = new Float32Array(ejCount * 3);
        const ejSize = new Float32Array(ejCount);
        const ejTemp = new Float32Array(ejCount);
        const cA = new THREE.Color(obj.colorHex);
        const cB = new THREE.Color(obj.secondaryColorHex);
        for (let i = 0; i < ejCount; i++) {
          const r = obj.visualRadius * (0.25 + Math.random() * 0.85);
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(2 * Math.random() - 1);
          ejPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
          ejPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
          ejPos[i * 3 + 2] = r * Math.cos(ph);
          const mixed = cA.clone().lerp(cB, Math.random());
          ejCol[i * 3] = mixed.r;
          ejCol[i * 3 + 1] = mixed.g;
          ejCol[i * 3 + 2] = mixed.b;
          ejSize[i] = 2.0 + Math.random() * 3.5;
          ejTemp[i] = 0.4 + Math.random() * 0.6;
        }
        const ejGeo = new THREE.BufferGeometry();
        ejGeo.setAttribute('position', new THREE.BufferAttribute(ejPos, 3));
        ejGeo.setAttribute('aColor', new THREE.BufferAttribute(ejCol, 3));
        ejGeo.setAttribute('aSize', new THREE.BufferAttribute(ejSize, 1));
        ejGeo.setAttribute('aTemp', new THREE.BufferAttribute(ejTemp, 1));
        const ejMat = createSpectrumPointsMaterial(2.2);
        ejMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
        this.spectrumMaterials.push(ejMat);
        const ejPts = new THREE.Points(ejGeo, ejMat);
        group.add(ejPts);

        const nebulaTex = this.loadSpaceTexture(SPACE_TEXTURES.crabNebula);
        const plateMat = createSpectrumImageMaterial(nebulaTex, {
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          radialFade: true,
          opacity: 0.85,
          tintHex: obj.id === 'crab-nebula' ? '#FFFFFF' : obj.colorHex,
        });
        this.spectrumMaterials.push(plateMat);
        const plateA = new THREE.Mesh(
          new THREE.PlaneGeometry(obj.visualRadius * 2.35, obj.visualRadius * 2.35),
          plateMat,
        );
        const plateB = new THREE.Mesh(
          new THREE.PlaneGeometry(obj.visualRadius * 2.35, obj.visualRadius * 2.35),
          plateMat,
        );
        plateB.rotation.y = Math.PI / 2;
        plateB.rotation.x = 0.45;
        group.add(plateA, plateB);

        tier1.add(group);
        this.registerInteractive(obj, group, obj.visualRadius * 1.15, {
          shellMaterials: [innerShellMat, outerShellMat],
          pulsarGroup,
        });
      } else if (obj.category === 'blackhole') {
        const bh = buildBlackHoleGroup(obj, obj.visualRadius, {
          loadTexture: (u) => this.loadSpaceTexture(u),
          glowTexture: this.glowTexture,
          pixelRatio: this.renderer.getPixelRatio(),
          spectrumMaterials: this.spectrumMaterials,
        });
        group.add(bh.group);
        tier1.add(group);
        this.registerInteractive(obj, group, obj.visualRadius * 1.4, {
          blackholeDiskMesh: bh.accretionDisk,
        });
      } else {
        // Composite Star: Photosphere Shader + Chromosphere Rim + JWST Diffraction Spike Halo
        const starMat = createStarSurfaceMaterial(obj.colorHex, obj.secondaryColorHex);
        this.spectrumMaterials.push(starMat);
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(obj.visualRadius, 32, 32), starMat);
        group.add(sphere);

        const atmoMat = createAtmosphereMaterial(obj.colorHex, 0.85);
        this.spectrumMaterials.push(atmoMat);
        const atmo = new THREE.Mesh(new THREE.SphereGeometry(obj.visualRadius * 1.16, 24, 24), atmoMat);
        group.add(atmo);

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.spikeTexture,
            color: new THREE.Color(obj.colorHex),
            transparent: true,
            opacity: 0.86,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        halo.scale.setScalar(obj.visualRadius * 5.2);
        group.add(halo);

        let starCutaway: THREE.Group | undefined;
        if (obj.internalLayers && obj.internalLayers.length >= 2) {
          starCutaway = buildInteriorCutawayGroup(obj, obj.visualRadius, starMat);
          const outerShell = starCutaway.children[0] as THREE.Mesh | undefined;
          if (outerShell && outerShell.material instanceof THREE.ShaderMaterial) {
            this.spectrumMaterials.push(outerShell.material);
          }
          starCutaway.visible = false;
          group.add(starCutaway);
        }

        tier1.add(group);
        this.registerInteractive(obj, group, obj.visualRadius * 1.4, {
          starMaterial: starMat,
          atmosphereMaterial: atmoMat,
          exteriorMeshes: [sphere, atmo],
          cutawayGroup: starCutaway,
        });
      }
    }
  }

  private buildStarMapOverlay(): void {
    // Earth-centered concentric distance rings (10 ly, 100 ly, 1,000 ly, 10,000 ly)
    const ringRadii = [28, 56, 86, 118];
    for (const r of ringRadii) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a)));
      }
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.28,
        }),
      );
      this.starMapGroup.add(line);
    }

    // 3D Celestial Sphere Graticule like a Google-Earth Sky Globe
    const sphereGrid = new THREE.Mesh(
      new THREE.SphereGeometry(122, 24, 14),
      new THREE.MeshBasicMaterial({
        color: 0x0e7490,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
      }),
    );
    this.starMapGroup.add(sphereGrid);

    // Reference Solar System / Earth Origin Marker at center of Star Map
    const originPin = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    this.starMapGroup.add(originPin);

    // 3D Map Pins & Earth-to-Star vector lines for all Tier 1 stars & supernovae
    const starTargets = CELESTIAL_CATALOG.filter((o) => o.scaleTier === 1);
    const pinGeo = new THREE.OctahedronGeometry(1.15, 0);
    for (const obj of starTargets) {
      const [x, y, z] = obj.scenePosition;
      // Vector line from Earth (0,0,0) to Star
      const vecLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(x, y, z),
        ]),
        new THREE.LineBasicMaterial({
          color: new THREE.Color(obj.colorHex),
          transparent: true,
          opacity: 0.34,
        }),
      );
      this.starMapGroup.add(vecLine);

      // Vertical map pin stem + beacon head above star
      const stemTopY = y + obj.visualRadius + 5.2;
      const stem = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x, y + obj.visualRadius, z),
          new THREE.Vector3(x, stemTopY, z),
        ]),
        new THREE.LineBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.72,
        }),
      );
      const pinHead = new THREE.Mesh(
        pinGeo,
        new THREE.MeshBasicMaterial({ color: new THREE.Color(obj.colorHex) }),
      );
      pinHead.position.set(x, stemTopY, z);
      pinHead.userData.celestialId = obj.id;
      this.interactableMeshes.push(pinHead);
      this.starMapGroup.add(stem, pinHead);
    }
  }

  private createSpiralGalaxyGroup(
    obj: CelestialObject,
    starCount: number,
    arms: number,
    tiltX: number,
    tiltZ: number,
  ): THREE.Group {
    const group = new THREE.Group();
    group.position.set(...obj.scenePosition);
    group.rotation.set(tiltX, 0, tiltZ);

    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    const size = new Float32Array(starCount);
    const temp = new Float32Array(starCount);

    const coreColor = new THREE.Color(obj.secondaryColorHex);
    const armColor = new THREE.Color(obj.colorHex);
    const radius = obj.visualRadius;

    for (let i = 0; i < starCount; i++) {
      const rNorm = Math.pow(Math.random(), 1.45);
      const r = rNorm * radius;
      const armIndex = i % arms;
      const spin = rNorm * 4.6;
      const angle =
        (armIndex / arms) * Math.PI * 2 +
        spin +
        (Math.random() - 0.5) * (0.55 + rNorm * 0.7);
      const spreadY = (1 - rNorm * 0.7) * (Math.random() - 0.5) * radius * 0.16;

      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = spreadY;
      pos[i * 3 + 2] = Math.sin(angle) * r;

      const c = coreColor.clone().lerp(armColor, Math.min(1, rNorm * 1.25));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      size[i] = 1.4 + (1 - rNorm) * 2.5 + Math.random() * 1.4;
      temp[i] = 1 - rNorm * 0.8;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aTemp', new THREE.BufferAttribute(temp, 1));

    const mat = createSpectrumPointsMaterial(2.1);
    mat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.spectrumMaterials.push(mat);
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);

    // Photographic Spiral Galaxy Plate blended beneath the 3D star particles
    const galaxyTex = this.loadSpaceTexture(SPACE_TEXTURES.galaxySpiral);
    const diskMat = createSpectrumImageMaterial(galaxyTex, {
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      radialFade: true,
      opacity: 0.84,
      tintHex: obj.id === 'milky-way' ? '#F8FAFC' : obj.colorHex,
    });
    this.spectrumMaterials.push(diskMat);
    const diskMesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.15, radius * 2.15), diskMat);
    diskMesh.rotation.x = -Math.PI / 2;
    group.add(diskMesh);

    // Galactic nucleus halo
    const bulge = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: new THREE.Color(obj.secondaryColorHex),
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    bulge.scale.setScalar(radius * 0.48);
    group.add(bulge);

    return group;
  }

  private buildGalacticTier(): void {
    const tier2 = this.tierGroups[2];

    const sgrA = CELESTIAL_CATALOG.find((o) => o.id === 'sagittarius-a')!;
    const sgrGroup = new THREE.Group();
    sgrGroup.position.set(...sgrA.scenePosition);
    const sgrBh = buildBlackHoleGroup(sgrA, sgrA.visualRadius, {
      loadTexture: (u) => this.loadSpaceTexture(u),
      glowTexture: this.glowTexture,
      pixelRatio: this.renderer.getPixelRatio(),
      spectrumMaterials: this.spectrumMaterials,
    });
    sgrGroup.add(sgrBh.group);
    tier2.add(sgrGroup);
    this.registerInteractive(sgrA, sgrGroup, 3.6, {
      blackholeDiskMesh: sgrBh.accretionDisk,
    });

    const milkyWay = CELESTIAL_CATALOG.find((o) => o.id === 'milky-way')!;
    const mwGroup = this.createSpiralGalaxyGroup(milkyWay, 4800, 4, 0.14, 0.06);
    tier2.add(mwGroup);
    this.registerInteractive(milkyWay, mwGroup, 16);

    const andromeda = CELESTIAL_CATALOG.find((o) => o.id === 'andromeda')!;
    const andGroup = this.createSpiralGalaxyGroup(andromeda, 3200, 2, 0.52, -0.34);
    tier2.add(andGroup);
    this.registerInteractive(andromeda, andGroup, 18);

    const triangulum = CELESTIAL_CATALOG.find((o) => o.id === 'triangulum')!;
    const triGroup = this.createSpiralGalaxyGroup(triangulum, 1400, 3, -0.4, 0.25);
    tier2.add(triGroup);
    this.registerInteractive(triangulum, triGroup, 12);

    const m87 = CELESTIAL_CATALOG.find((o) => o.id === 'm87-star');
    if (m87) {
      const m87Group = new THREE.Group();
      m87Group.position.set(...m87.scenePosition);
      const m87Bh = buildBlackHoleGroup(m87, m87.visualRadius, {
        loadTexture: (u) => this.loadSpaceTexture(u),
        glowTexture: this.glowTexture,
        pixelRatio: this.renderer.getPixelRatio(),
        spectrumMaterials: this.spectrumMaterials,
      });
      m87Group.add(m87Bh.group);
      tier2.add(m87Group);
      this.registerInteractive(m87, m87Group, m87.visualRadius * 1.4, {
        blackholeDiskMesh: m87Bh.accretionDisk,
      });
    }
  }

  private buildCosmicWebTier(): void {
    const tier3 = this.tierGroups[3];
    const virgo = CELESTIAL_CATALOG.find((o) => o.id === 'virgo-supercluster')!;
    const universe = CELESTIAL_CATALOG.find((o) => o.id === 'observable-universe')!;

    // Cosmic Web filaments connecting 24 supercluster nodes
    const nodeCount = 26;
    const nodes: THREE.Vector3[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const r = 35 + Math.random() * 195;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      nodes.push(
        new THREE.Vector3(
          r * Math.sin(ph) * Math.cos(th),
          r * Math.sin(ph) * Math.sin(th),
          r * Math.cos(ph),
        ),
      );
    }

    const filamentParticles = 3200;
    const pos = new Float32Array(filamentParticles * 3);
    const col = new Float32Array(filamentParticles * 3);
    const size = new Float32Array(filamentParticles);
    const temp = new Float32Array(filamentParticles);

    const cNode = new THREE.Color(0xf59e0b);
    const cFil = new THREE.Color(0x06b6d4);

    for (let i = 0; i < filamentParticles; i++) {
      const a = nodes[i % nodeCount];
      const b = nodes[(i * 7 + 3) % nodeCount];
      const t = Math.random();
      const jitter = (1 - Math.abs(t - 0.5) * 1.5) * 14 + 4;
      pos[i * 3] = THREE.MathUtils.lerp(a.x, b.x, t) + (Math.random() - 0.5) * jitter;
      pos[i * 3 + 1] = THREE.MathUtils.lerp(a.y, b.y, t) + (Math.random() - 0.5) * jitter;
      pos[i * 3 + 2] = THREE.MathUtils.lerp(a.z, b.z, t) + (Math.random() - 0.5) * jitter;

      const knot = Math.abs(t - 0.5) * 2; // 1 near nodes
      const c = cFil.clone().lerp(cNode, knot * 0.75);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      size[i] = 1.6 + knot * 2.2;
      temp[i] = knot;
    }

    const webGeo = new THREE.BufferGeometry();
    webGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    webGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    webGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    webGeo.setAttribute('aTemp', new THREE.BufferAttribute(temp, 1));
    const webMat = createSpectrumPointsMaterial(2.6);
    webMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.spectrumMaterials.push(webMat);
    const webPts = new THREE.Points(webGeo, webMat);
    webPts.frustumCulled = false;

    const universeGroup = new THREE.Group();
    universeGroup.add(webPts);

    // CMB Horizon graticule sphere
    const cmbWire = new THREE.Mesh(
      new THREE.SphereGeometry(universe.visualRadius, 32, 20),
      new THREE.MeshBasicMaterial({
        color: 0x0e7490,
        wireframe: true,
        transparent: true,
        opacity: 0.16,
      }),
    );
    universeGroup.add(cmbWire);
    tier3.add(universeGroup);
    this.registerInteractive(universe, universeGroup, 40);

    // Virgo / Laniakea basin beacon
    const virgoGroup = new THREE.Group();
    virgoGroup.position.set(...virgo.scenePosition);
    const virgoBeacon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    virgoBeacon.scale.setScalar(34);
    virgoGroup.add(virgoBeacon);
    tier3.add(virgoGroup);
    this.registerInteractive(virgo, virgoGroup, 18);

    // TON 618 Ultramassive Quasar Black Hole
    const ton618 = CELESTIAL_CATALOG.find((o) => o.id === 'ton-618');
    if (ton618) {
      const tonGroup = new THREE.Group();
      tonGroup.position.set(...ton618.scenePosition);
      const tonBh = buildBlackHoleGroup(ton618, ton618.visualRadius, {
        loadTexture: (u) => this.loadSpaceTexture(u),
        glowTexture: this.glowTexture,
        pixelRatio: this.renderer.getPixelRatio(),
        spectrumMaterials: this.spectrumMaterials,
      });
      tonGroup.add(tonBh.group);
      tier3.add(tonGroup);
      this.registerInteractive(ton618, tonGroup, ton618.visualRadius * 1.4, {
        blackholeDiskMesh: tonBh.accretionDisk,
      });
    }
  }

  public setLogZoom(nextZoom: number, recenterRegime = false): void {
    const clamped = THREE.MathUtils.clamp(nextZoom, 0, 100);
    this.targetLogZoom = clamped;
    if (recenterRegime) {
      this.warpActive = false;
      this.trackingId = null;
      this.controls.target.set(0, 0, 0);
      if (clamped < 14) {
        // Planetary focus: frame Earth
        this.flyTo('earth');
      } else if (clamped < 34) {
        this.camera.position.set(22, 18, 44);
      } else if (clamped < 58) {
        this.camera.position.set(35, 32, 95);
      } else if (clamped < 76) {
        this.camera.position.set(0, 42, 74);
      } else if (clamped < 90) {
        this.camera.position.set(60, 55, 165);
      } else {
        this.camera.position.set(0, 85, 220);
      }
    }
  }

  public setStarMapMode(enabled: boolean, recenterOverview = false): void {
    this.starMapGroup.visible = enabled;
    if (enabled && recenterOverview) {
      this.warpActive = false;
      this.trackingId = null;
      this.targetLogZoom = 47;
      this.controls.target.set(0, 0, 0);
      this.camera.position.set(42, 48, 108);
    }
  }

  public setInteriorCutaway(enabled: boolean, focusCamera = false): void {
    this.interiorManualMode = enabled;
    if (enabled && focusCamera && this.selectedId) {
      const entry = this.objects.get(this.selectedId);
      if (entry && entry.cutawayGroup) {
        entry.group.rotation.y = 0;
        this.trackingId = entry.data.id;
        this.warpTargetId = entry.data.id;
        this.warpActive = true;
        this.warpProgress = 0;
        this.warpStartTarget.copy(this.controls.target);
        this.warpStartCamOffset.copy(this.camera.position).sub(this.controls.target);
        const idealDist = Math.max(entry.data.visualRadius * 2.75, 2.0);
        // Frame the open (-X, -Z) cutaway wedge directly facing the student
        this.warpEndCamOffset.set(-idealDist * 0.72, idealDist * 0.34, -idealDist * 0.72);
        this.setLogZoom(
          entry.data.scaleTier === 0 ? 3.0 : Math.max(36, entry.data.targetZoom - 3),
        );
        this.callbacks.onWarpStateChange(true, `${entry.data.name} Interior`);
      }
    } else if (!enabled && focusCamera && this.selectedId) {
      this.flyTo(this.selectedId);
    }
  }

  public setSpectrumMode(mode: SpectrumMode): void {
    this.spectrumModeTarget = mode === 'visible' ? 0 : mode === 'infrared' ? 1 : 2;
  }

  public setSimulationState(paused: boolean, speedYearsPerSec: number, years?: number): void {
    this.isPaused = paused;
    this.timeSpeedYearsPerSec = speedYearsPerSec;
    if (typeof years === 'number') {
      this.simulationYears = years;
    }
  }

  public setFlightInput(input: FlightInput): void {
    this.flightInput = input;
  }

  public selectObject(id: string): void {
    this.selectedId = id;
    this.interiorManualMode = false;
  }

  public flyTo(id: string): void {
    const entry = this.objects.get(id);
    if (!entry) return;
    this.selectedId = id;
    this.interiorManualMode = false;
    this.trackingId = id;
    this.warpTargetId = id;
    this.warpActive = true;
    this.warpProgress = 0;

    this.warpStartTarget.copy(this.controls.target);
    this.warpStartCamOffset.copy(this.camera.position).sub(this.controls.target);

    // Ideal camera offset relative to target object's visual size
    const idealDist = Math.max(entry.data.visualRadius * 3.6, 2.8);
    this.warpEndCamOffset.set(idealDist * 0.72, idealDist * 0.44, idealDist * 0.92);

    this.setLogZoom(entry.data.targetZoom);
    this.callbacks.onSelectObject(id);
    this.callbacks.onWarpStateChange(true, entry.data.name);
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    if (this.warpActive) {
      this.warpActive = false;
      this.callbacks.onWarpStateChange(false);
    }
    const step = (e.deltaY > 0 ? 1 : -1) * Math.min(4.5, Math.max(1.2, Math.abs(e.deltaY) * 0.025));
    this.setLogZoom(this.targetLogZoom + step);
  }

  private handlePointerUp(e: PointerEvent): void {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return; // Drag/orbit gesture, not a click

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactableMeshes, false);

    // Pick first hit belonging to a visible tier (and ignore hidden 3D map pins)
    for (const hit of hits) {
      if (hit.object.parent === this.starMapGroup && !this.starMapGroup.visible) continue;
      const id = hit.object.userData.celestialId as string | undefined;
      if (!id) continue;
      const entry = this.objects.get(id);
      if (!entry) continue;
      const tierGroup = this.tierGroups[entry.data.scaleTier];
      if (!tierGroup.visible || tierGroup.scale.x < 0.03) continue;

      this.selectedId = id;
      this.callbacks.onSelectObject(id);
      return;
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const pr = this.renderer.getPixelRatio();
    for (const mat of this.spectrumMaterials) {
      if (mat.uniforms.uPixelRatio) mat.uniforms.uPixelRatio.value = pr;
    }
  }

  private updateTierScales(zoom: number): void {
    // Tier 0: Solar System (peak 0..31, shrinks smoothly 31..40, completely hidden >= 40)
    const t0Scale = zoom <= 29 ? 1 : Math.max(0.002, Math.pow(0.7, zoom - 29));
    this.tierGroups[0].visible = zoom < 40;
    this.tierGroups[0].scale.setScalar(t0Scale);

    // Tier 1: Interstellar & Supernovae (enters from outside Solar System at zoom >= 32, peak 42..56, shrinks 56..64)
    let t1Scale = 1;
    if (zoom < 42) t1Scale = Math.pow(1.16, 42 - zoom);
    else if (zoom > 56) t1Scale = Math.max(0.002, Math.pow(0.74, zoom - 56));
    this.tierGroups[1].visible = zoom >= 32 && zoom < 64;
    this.tierGroups[1].scale.setScalar(t1Scale);

    // Tier 2: Milky Way & Local Group (enters from outside at zoom >= 56, peak 66..85, shrinks 85..92)
    let t2Scale = 1;
    if (zoom < 66) t2Scale = Math.pow(1.16, 66 - zoom);
    else if (zoom > 85) t2Scale = Math.max(0.003, Math.pow(0.76, zoom - 85));
    this.tierGroups[2].visible = zoom >= 56 && zoom < 92;
    this.tierGroups[2].scale.setScalar(t2Scale);

    // Tier 3: Cosmic Web & Observable Universe (enters from outside at zoom >= 84, peak 93..100)
    const t3Scale = zoom < 93 ? Math.pow(1.14, 93 - zoom) : 1;
    this.tierGroups[3].visible = zoom >= 84;
    this.tierGroups[3].scale.setScalar(t3Scale);
  }

  private updateCelestialPositions(dt: number): void {
    for (const entry of this.objects.values()) {
      const { data, group, cloudMesh, pulsarGroup, cutawayGroup, blackholeDiskMesh } = entry;
      const showingCutaway = Boolean(cutawayGroup && cutawayGroup.visible);

      if (data.scaleTier === 0 && data.id !== 'sun') {
        const posAu = computeOrbitalPositionAu(data, this.simulationYears);
        const rScene = auToSceneRadius(data.semiMajorAxisAu ?? 1);
        const angle = (data.orbitalPhaseRad ?? 0) + (this.simulationYears / (data.orbitalPeriodYears || 1)) * Math.PI * 2;
        const incRad = ((data.orbitalInclinationDeg ?? 0) * Math.PI) / 180;
        const zFlat = Math.sin(angle) * rScene;
        group.position.set(
          Math.cos(angle) * rScene,
          zFlat * Math.sin(incRad),
          zFlat * Math.cos(incRad),
        );
        void posAu;
        if (showingCutaway) {
          // Hold cutaway wedge oriented steadily toward camera while inspecting core layers
          group.rotation.y = THREE.MathUtils.damp(group.rotation.y, 0, 8, dt);
        } else {
          group.rotation.y += dt * 0.25;
        }
        if (cloudMesh) cloudMesh.rotation.y += dt * 0.08;
      }

      if (data.category === 'supernova' && data.expansionSpeedKmS) {
        const dKm = computeSupernovaDiameterKm(data, this.simulationYears);
        const expansionRatio = THREE.MathUtils.clamp(dKm / data.diameterKm, 0.35, 3.4);
        group.scale.setScalar(expansionRatio);
        if (pulsarGroup) pulsarGroup.rotation.y += dt * 4.5;
      }

      if (blackholeDiskMesh) {
        blackholeDiskMesh.rotation.z -= dt * 0.75;
      }

      if (data.id === 'milky-way' || data.id === 'andromeda' || data.id === 'triangulum') {
        group.rotation.y += dt * 0.015;
      }
    }
  }

  private getTargetWorldPosition(id: string, out: THREE.Vector3): boolean {
    const entry = this.objects.get(id);
    if (!entry) return false;
    entry.group.updateWorldMatrix(true, false);
    out.setFromMatrixPosition(entry.group.matrixWorld);
    return true;
  }

  private applyFlightControls(dt: number): void {
    let f = this.flightInput.forward;
    let r = this.flightInput.right;
    let u = this.flightInput.up;

    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) f += 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) f -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) r += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) r -= 1;
    if (this.keysPressed.has('KeyE') || this.keysPressed.has('Space')) u += 1;
    if (this.keysPressed.has('KeyQ') || this.keysPressed.has('ShiftLeft')) u -= 1;

    if (Math.abs(f) < 0.01 && Math.abs(r) < 0.01 && Math.abs(u) < 0.01) return;

    if (this.warpActive) {
      this.warpActive = false;
      this.callbacks.onWarpStateChange(false);
    }
    this.trackingId = null;

    const camDist = this.camera.position.distanceTo(this.controls.target);
    const speed = Math.max(8, camDist * 0.9) * dt;

    this.camera.getWorldDirection(_forward);
    _right.crossVectors(_forward, this.camera.up).normalize();
    _up.copy(this.camera.up).normalize();

    _v1.set(0, 0, 0)
      .addScaledVector(_forward, f * speed)
      .addScaledVector(_right, r * speed)
      .addScaledVector(_up, u * speed);

    this.camera.position.add(_v1);
    this.controls.target.add(_v1);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = Math.max(0.001, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    const dt = Math.min(rawDt, 0.1);
    this.elapsedSeconds += dt;
    const elapsed = this.elapsedSeconds;

    if (!this.isPaused) {
      this.simulationYears += dt * this.timeSpeedYearsPerSec;
    }

    // Smooth logarithmic zoom interpolation
    this.logZoom = THREE.MathUtils.damp(this.logZoom, this.targetLogZoom, 6.5, dt);
    this.updateTierScales(this.logZoom);
    this.updateCelestialPositions(dt);

    // Smooth spectrum shader interpolation
    this.spectrumModeCurrent = THREE.MathUtils.damp(
      this.spectrumModeCurrent,
      this.spectrumModeTarget,
      7.5,
      dt,
    );
    for (const mat of this.spectrumMaterials) {
      if (mat.uniforms.uTime) mat.uniforms.uTime.value = elapsed;
      if (mat.uniforms.uSpectrumMode) mat.uniforms.uSpectrumMode.value = this.spectrumModeCurrent;
    }

    // Adjust camera orbit radius based on zoom within tier unless warping
    if (this.warpActive && this.warpTargetId) {
      this.warpProgress = Math.min(1, this.warpProgress + dt * 0.65);
      const ease = 1 - Math.pow(1 - this.warpProgress, 3);
      if (this.getTargetWorldPosition(this.warpTargetId, _v2)) {
        this.controls.target.lerpVectors(this.warpStartTarget, _v2, ease);
        _v3.lerpVectors(this.warpStartCamOffset, this.warpEndCamOffset, ease);
        this.camera.position.copy(this.controls.target).add(_v3);
      }

      // Warp tunnel visual streaks & FOV kick
      const warpIntensity = Math.sin(this.warpProgress * Math.PI);
      this.warpGroup.visible = warpIntensity > 0.04;
      this.warpGroup.position.copy(this.camera.position);
      this.warpGroup.quaternion.copy(this.camera.quaternion);
      this.warpMat.opacity = warpIntensity * 0.78;
      this.warpLines.position.z = ((elapsed * 95) % 45);
      this.camera.fov = 55 + warpIntensity * 22;
      this.camera.updateProjectionMatrix();

      if (this.warpProgress >= 1) {
        this.warpActive = false;
        this.warpGroup.visible = false;
        this.camera.fov = 55;
        this.camera.updateProjectionMatrix();
        this.callbacks.onWarpStateChange(false);
      }
    } else {
      this.warpGroup.visible = false;
      if (this.trackingId && this.getTargetWorldPosition(this.trackingId, _v2)) {
        _v3.copy(this.camera.position).sub(this.controls.target);
        this.controls.target.lerp(_v2, 1 - Math.exp(-8 * dt));
        this.camera.position.copy(this.controls.target).add(_v3);
      }
      this.applyFlightControls(dt);
    }

    // Selection reticle & automatic/manual 3D Interior Cutaway reveal when zooming close/under a planet or star
    let interiorActiveNow = false;
    for (const entry of this.objects.values()) {
      const isSelected = entry.data.id === this.selectedId;
      if (entry.cutawayGroup && entry.exteriorMeshes) {
        let showCutaway = false;
        if (isSelected && this.tierGroups[entry.data.scaleTier].visible) {
          if (this.interiorManualMode) {
            showCutaway = true;
          } else if (this.getTargetWorldPosition(entry.data.id, _v1)) {
            const tierScale = this.tierGroups[entry.data.scaleTier].scale.x;
            const camDist = this.camera.position.distanceTo(_v1);
            const autoClose =
              (entry.data.scaleTier === 0 && this.logZoom <= 3.6) ||
              camDist < entry.data.visualRadius * tierScale * 2.15;
            showCutaway = autoClose;
          }
        }
        entry.cutawayGroup.visible = showCutaway;
        for (const ext of entry.exteriorMeshes) ext.visible = !showCutaway;
        if (showCutaway) interiorActiveNow = true;
      }
    }
    if (interiorActiveNow !== this.interiorActiveLast) {
      this.interiorActiveLast = interiorActiveNow;
      this.callbacks.onInteriorModeChange?.(interiorActiveNow);
    }

    if (this.selectedId && this.getTargetWorldPosition(this.selectedId, _v1)) {
      const entry = this.objects.get(this.selectedId)!;
      const tierScale = this.tierGroups[entry.data.scaleTier].scale.x;
      this.selectionRing.visible = this.tierGroups[entry.data.scaleTier].visible && !interiorActiveNow;
      this.selectionRing.position.copy(_v1);
      const radius = Math.max(0.8, entry.data.visualRadius * tierScale * entry.group.scale.x * 1.42);
      this.selectionRing.scale.setScalar(radius);
      this.selectionRing.rotation.y = elapsed * 0.4;
    } else {
      this.selectionRing.visible = false;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    // Throttled HUD sync (~10Hz) so React never re-renders at 60Hz
    if (elapsed - this.lastHudSyncTime > 0.1) {
      this.lastHudSyncTime = elapsed;
      this.callbacks.onLogZoomChange(this.logZoom);
    }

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

    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('touchstart', this.onTouchStartBound);
    this.renderer.domElement.removeEventListener('touchmove', this.onTouchMoveBound);
    this.renderer.domElement.removeEventListener('touchend', this.onTouchEndBound);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);

    this.controls.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    this.glowTexture.dispose();
    this.spikeTexture.dispose();
    this.loadedTextures.forEach((t) => t.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
