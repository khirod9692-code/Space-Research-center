import * as THREE from 'three';

/**
 * Animated stellar photosphere shader reacting to Spectrum Mode (Visible / Infrared JWST / X-Ray Chandra)
 */
export function createStarSurfaceMaterial(
  baseColorHex: string,
  secondaryColorHex: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseColorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryColorHex) },
      uSpectrumMode: { value: 0 }, // 0=visible, 1=infrared, 2=xray
      uOpacity: { value: 1.0 },
    },
    transparent: true,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;

      void main() {
        vPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uSecondaryColor;
      uniform float uSpectrumMode;
      uniform float uOpacity;

      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec3(0.31, 0.17, 0.43);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 nPos = normalize(vPos);
        float cells = fbm(nPos * 4.2 + vec3(uTime * 0.18, -uTime * 0.11, uTime * 0.09));
        float flares = smoothstep(0.55, 0.88, fbm(nPos * 8.5 - vec3(uTime * 0.25)));
        float limb = pow(max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 0.45);

        vec3 visibleCol = mix(uSecondaryColor, uBaseColor, cells) + vec3(0.95, 0.85, 0.65) * flares * 0.55;
        visibleCol *= (0.55 + 0.65 * limb);

        // Infrared (JWST): highlights cool convective dust & deep thermal contrast
        vec3 irCol = mix(vec3(0.35, 0.03, 0.01), vec3(1.0, 0.48, 0.08), cells * 1.15) + vec3(1.0, 0.85, 0.4) * flares * 0.4;

        // X-Ray (Chandra): high-energy coronal loops & magnetic reconnection flares
        vec3 xrayCol = mix(vec3(0.05, 0.04, 0.25), vec3(0.18, 0.88, 1.0), flares * 1.35 + (1.0 - limb) * 0.55);
        xrayCol += vec3(0.75, 0.5, 1.0) * smoothstep(0.6, 0.9, cells) * 0.45;

        vec3 finalCol = visibleCol;
        if (uSpectrumMode < 1.0) {
          finalCol = mix(visibleCol, irCol, uSpectrumMode);
        } else {
          finalCol = mix(irCol, xrayCol, uSpectrumMode - 1.0);
        }

        gl_FragColor = vec4(finalCol, uOpacity);
      }
    `,
  });
}

/**
 * Fresnel atmospheric rim shell for planets (Earth Rayleigh blue, Mars dust, etc.)
 */
export function createAtmosphereMaterial(colorHex: string, intensity = 0.85): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uSpectrumMode: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uSpectrumMode;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float rim = pow(clamp(0.72 - dot(vNormal, -vViewDir), 0.0, 1.0), 3.0);
        vec3 ir = vec3(1.0, 0.42, 0.12);
        vec3 xray = vec3(0.35, 0.85, 1.0);
        vec3 col = uColor;
        if (uSpectrumMode < 1.0) col = mix(uColor, ir, uSpectrumMode * 0.75);
        else col = mix(mix(uColor, ir, 0.75), xray, uSpectrumMode - 1.0);
        gl_FragColor = vec4(col, rim * uIntensity * uOpacity);
      }
    `,
  });
}

/**
 * Supernova remnant / nebula filament shockwave shader (Crab Nebula, Cassiopeia A, Orion Nebula)
 */
export function createSupernovaShellMaterial(
  colorAHex: string,
  colorBHex: string,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorAHex) },
      uColorB: { value: new THREE.Color(colorBHex) },
      uSpectrumMode: { value: 0 },
      uOpacity: { value: 0.75 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vPos = position;
        float ripple = sin(position.x * 3.0 + uTime * 0.8) * cos(position.y * 3.0 - uTime * 0.6) * 0.08;
        vec3 displaced = position + normal * ripple;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uSpectrumMode;
      uniform float uOpacity;
      varying vec3 vPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      void main() {
        vec3 p = normalize(vPos);
        float f1 = noise(p * 5.0 + vec3(uTime * 0.1));
        float f2 = noise(p * 11.0 - vec3(uTime * 0.15));
        float filament = smoothstep(0.32, 0.72, abs(f1 - f2) * 2.2);
        float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.4);

        vec3 visCol = mix(uColorA, uColorB, f1);
        vec3 irCol = mix(vec3(0.95, 0.25, 0.08), vec3(1.0, 0.78, 0.25), f2);
        vec3 xrayCol = mix(vec3(0.25, 0.15, 0.95), vec3(0.15, 0.95, 1.0), filament);

        vec3 col = visCol;
        if (uSpectrumMode < 1.0) col = mix(visCol, irCol, uSpectrumMode);
        else col = mix(irCol, xrayCol, uSpectrumMode - 1.0);

        float alpha = (filament * 0.65 + edge * 0.45) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Multi-spectrum particle field shader used for Galaxies, Nebulae, Starfields, and Cosmic Web
 */
export function createSpectrumPointsMaterial(pointSize = 1.6): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uPointSize: { value: pointSize },
      uSpectrumMode: { value: 0 },
      uOpacity: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aTemp; // 0 = cold dust, 0.5 = mid star, 1 = high energy xray core
      uniform float uPixelRatio;
      uniform float uPointSize;
      varying vec3 vColor;
      varying float vTemp;

      void main() {
        vColor = aColor;
        vTemp = aTemp;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.0, -mvPosition.z);
        gl_PointSize = clamp(aSize * uPointSize * uPixelRatio * (52.0 / dist), 1.2, 13.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uSpectrumMode;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTemp;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 1.9);

        vec3 visCol = vColor;
        // Infrared (JWST) boosts cool dust & red regions
        vec3 irCol = mix(vec3(0.95, 0.28, 0.08), vec3(1.0, 0.82, 0.35), 1.0 - vTemp * 0.7);
        // X-Ray (Chandra) highlights high-energy cores & shock filaments
        vec3 xrayCol = mix(vec3(0.18, 0.12, 0.55), vec3(0.1, 0.92, 1.0), vTemp);
        float xrayMask = smoothstep(0.15, 0.95, vTemp + 0.25);

        vec3 col = visCol;
        float alphaBoost = 1.0;
        if (uSpectrumMode < 1.0) {
          col = mix(visCol, irCol, uSpectrumMode);
        } else {
          col = mix(irCol, xrayCol, uSpectrumMode - 1.0);
          alphaBoost = mix(1.0, 0.45 + xrayMask * 0.85, uSpectrumMode - 1.0);
        }

        gl_FragColor = vec4(col, glow * uOpacity * alphaBoost);
      }
    `,
  });
}

/**
 * Spectrum-aware textured material for real deep-space skybox, spiral galaxy plates, and supernova imagery
 */
export function createSpectrumImageMaterial(
  texture: THREE.Texture,
  options: {
    opacity?: number;
    side?: THREE.Side;
    blending?: THREE.Blending;
    depthWrite?: boolean;
    tintHex?: string;
    radialFade?: boolean;
    innerHole?: number;
  } = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTint: { value: new THREE.Color(options.tintHex ?? '#FFFFFF') },
      uSpectrumMode: { value: 0 },
      uOpacity: { value: options.opacity ?? 1.0 },
      uRadialFade: { value: options.radialFade ? 1.0 : 0.0 },
      uInnerHole: { value: options.innerHole ?? 0.0 },
    },
    transparent: true,
    depthWrite: options.depthWrite ?? true,
    side: options.side ?? THREE.FrontSide,
    blending: options.blending ?? THREE.NormalBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform float uSpectrumMode;
      uniform float uOpacity;
      uniform float uRadialFade;
      uniform float uInnerHole;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        vec3 base = tex.rgb * uTint;
        float lum = dot(base, vec3(0.299, 0.587, 0.114));

        // Infrared (JWST) warm dust glow
        vec3 ir = mix(vec3(0.06, 0.01, 0.02), vec3(1.0, 0.48, 0.14), pow(lum, 0.78)) + base * vec3(0.55, 0.15, 0.05);
        // X-Ray (Chandra) high-energy cyan/violet emission
        vec3 xray = mix(vec3(0.02, 0.03, 0.12), vec3(0.18, 0.88, 1.0), pow(lum, 0.85)) + vec3(0.45, 0.25, 0.95) * smoothstep(0.45, 0.95, lum);

        vec3 col = base;
        if (uSpectrumMode < 1.0) col = mix(base, ir, uSpectrumMode);
        else col = mix(ir, xray, uSpectrumMode - 1.0);

        float fade = 1.0;
        float d = length(vUv - vec2(0.5)) * 2.0;
        if (uRadialFade > 0.5) {
          fade *= smoothstep(1.0, 0.55, d);
        }
        if (uInnerHole > 0.001) {
          fade *= smoothstep(uInnerHole, uInnerHole + 0.09, d);
        }

        gl_FragColor = vec4(col, tex.a * uOpacity * fade);
      }
    `,
  });
}

/**
 * Soft synchrotron plasma beam shader for black hole bipolar relativistic jets
 */
export function createRelativisticJetMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpectrumMode: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSpectrumMode;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // Soft edge fade (eliminates hard geometric cone borders)
        float coreAlign = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.65);
        // Smooth axial falloff from base (vUv.y = 0) toward outer space (vUv.y = 1)
        float axial = smoothstep(0.0, 0.14, vUv.y) * pow(1.0 - vUv.y, 1.45);
        float pulse = 0.82 + 0.18 * sin(vUv.y * 22.0 - uTime * 3.5);

        vec3 visCol = mix(uColor, vec3(0.95, 0.98, 1.0), coreAlign * 0.55);
        vec3 irCol = vec3(1.0, 0.52, 0.18);
        vec3 xrayCol = vec3(0.32, 0.92, 1.0);

        vec3 col = visCol;
        if (uSpectrumMode < 1.0) col = mix(visCol, irCol, uSpectrumMode);
        else col = mix(irCol, xrayCol, uSpectrumMode - 1.0);

        float alpha = coreAlign * axial * pulse * 0.75;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
