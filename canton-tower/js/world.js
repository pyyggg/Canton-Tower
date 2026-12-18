import * as THREE from 'three';
import { createCity } from './city.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeMoonTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.3, 'rgba(245,249,255,1)');
  gradient.addColorStop(0.36, 'rgba(210,230,255,.94)');
  gradient.addColorStop(0.43, 'rgba(140,180,235,.32)');
  gradient.addColorStop(0.62, 'rgba(90,130,200,.09)');
  gradient.addColorStop(1, 'rgba(40,70,130,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createWorld({ theme, glowTexture }) {
  const group = new THREE.Group();
  group.name = 'PearlRiverNight';
  const accentMaterials = [];
  const timeUniform = { value: 0 };

  const addAccent = (material) => {
    material.color.copy(theme.accent);
    accentMaterials.push(material);
    return material;
  };

  const accentLine = (opacity = 0.4) =>
    addAccent(new THREE.LineBasicMaterial({
      color: theme.accent.clone(),
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));

  /* ------------------------------------------------------------------ sky */

  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x020610) },
      uMid: { value: new THREE.Color(0x0a1524) },
      uHorizon: { value: new THREE.Color(0x1b2b40) },
      uGlow: { value: new THREE.Color(0x4d2f20) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      varying vec3 vWorldPos;
      void main() {
        // true view direction from the camera, so the horizon glow stays on
        // the eye-level horizon even when the camera is high above the city
        vec3 d = normalize(vWorldPos - cameraPosition);
        float h = clamp(d.y * 1.55, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.4, h));
        col = mix(col, uTop, smoothstep(0.28, 1.0, h));
        float horizon = pow(1.0 - h, 10.0);
        col += uGlow * horizon * 0.5;
        float lowGlow = clamp(1.0 - abs(d.y) * 3.6, 0.0, 1.0);
        col += vec3(0.05, 0.028, 0.02) * pow(lowGlow, 8.0);
        float milky = exp(-pow((d.y * 3.2 - 1.15 + d.x * 0.22) * 2.4, 2.0));
        col += vec3(0.012, 0.017, 0.03) * milky;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 28), skyMaterial);
  sky.renderOrder = -30;
  sky.frustumCulled = false;
  group.add(sky);

  /* ---------------------------------------------------------------- stars */

  const starGeometry = new THREE.BufferGeometry();
  const starPositions = [];
  const starSizes = [];
  const starPhases = [];
  const starTints = [];
  const random = mulberry32(0x51a7f11d);
  for (let i = 0; i < 520; i++) {
    const angle = random() * Math.PI * 2;
    const y = 0.06 + random() * 0.94;
    const r = Math.sqrt(1 - y * y);
    const radius = 3080;
    starPositions.push(Math.cos(angle) * r * radius, y * radius, Math.sin(angle) * r * radius);
    starSizes.push(0.5 + Math.pow(random(), 2.4) * 2.4);
    starPhases.push(random());
    starTints.push(random() > 0.72 ? 1 : 0);
  }
  for (let i = 0; i < 7; i++) {
    const angle = random() * Math.PI * 2;
    const y = 0.16 + random() * 0.7;
    const r = Math.sqrt(1 - y * y);
    starPositions.push(Math.cos(angle) * r * 3060, y * 3060, Math.sin(angle) * r * 3060);
    starSizes.push(3.2 + random() * 1.2);
    starPhases.push(random());
    starTints.push(random() > 0.5 ? 1 : 0);
  }
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  starGeometry.setAttribute('aSize', new THREE.Float32BufferAttribute(starSizes, 1));
  starGeometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(starPhases, 1));
  starGeometry.setAttribute('aTint', new THREE.Float32BufferAttribute(starTints, 1));

  const starUniforms = { uTime: timeUniform };
  const stars = new THREE.Points(
    starGeometry,
    new THREE.ShaderMaterial({
      uniforms: starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aTint;
        uniform float uTime;
        varying float vAlpha;
        varying float vTint;
        varying float vAlt;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * (2600.0 / max(1.0, -mv.z)), 0.6, 3.8);
          vAlpha = 0.38 + 0.5 * (0.5 + 0.5 * sin(uTime * (0.35 + aPhase * 0.9) + aPhase * 42.0));
          vTint = aTint;
          vAlt = normalize(position).y;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vTint;
        varying float vAlt;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float a = smoothstep(0.5, 0.03, d);
          vec3 col = mix(vec3(0.63, 0.79, 1.0), vec3(1.0, 0.84, 0.64), vTint);
          float haze = smoothstep(0.02, 0.3, vAlt);
          gl_FragColor = vec4(col, a * vAlpha * haze * 0.62);
        }
      `,
    })
  );
  stars.frustumCulled = false;
  group.add(stars);

  /* ----------------------------------------------------------------- moon */

  const moonTexture = makeMoonTexture();
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x7ba8dc,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  moonHalo.position.set(1080, 1440, -2150);
  moonHalo.scale.set(720, 720, 1);
  group.add(moonHalo);

  const moon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: moonTexture,
    color: 0xdfeaff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    toneMapped: false,
  }));
  moon.position.copy(moonHalo.position);
  moon.scale.set(150, 150, 1);
  group.add(moon);

  const aura = new THREE.Sprite(addAccent(new THREE.SpriteMaterial({
    map: glowTexture,
    color: theme.accent.clone(),
    transparent: true,
    opacity: 0.008,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })));
  aura.position.set(0, 260, -940);
  aura.scale.set(1500, 920, 1);
  group.add(aura);

  const horizonHaze = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x2a4368,
    transparent: true,
    opacity: 0.11,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  horizonHaze.position.set(0, 130, -1700);
  horizonHaze.scale.set(3300, 620, 1);
  group.add(horizonHaze);

  const cityHaze = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x5c3a24,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  cityHaze.position.set(0, 52, -1050);
  cityHaze.scale.set(4200, 380, 1);
  group.add(cityHaze);

  const riverHaze = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x2f5277,
    transparent: true,
    opacity: 0.055,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  riverHaze.position.set(-200, 36, 440);
  riverHaze.scale.set(2600, 260, 1);
  group.add(riverHaze);

  /* ---------------------------------------------------------------- ground */

  // The city ground (painted shader plane, see city.js) is the only large
  // ground surface. Previously a second dark plane sat 0.6 m underneath it;
  // at long distances the two planes z-fought into huge striped slabs.

  const circlePoints = (radius, y, segments = 180) => {
    const points = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
    }
    return points;
  };

  const addCircle = (radius, y, opacity) => {
    const geometry = new THREE.BufferGeometry().setFromPoints(circlePoints(radius, y));
    const material = new THREE.LineBasicMaterial({
      color: 0xffcf9c,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    group.add(new THREE.LineLoop(geometry, material));
  };

  addCircle(92, 0.3, 0.12);

  // a quiet ring of uplight rods around the tower base
  const rodMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd2a0,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const rodGeometry = new THREE.CylinderGeometry(0.13, 0.22, 1, 5, 1, false);
  const rodCount = 32;
  const rods = new THREE.InstancedMesh(rodGeometry, rodMaterial, rodCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rodCount; i++) {
    const a = (i / rodCount) * Math.PI * 2;
    const radius = 104;
    const height = 7;
    dummy.position.set(Math.cos(a) * radius, height / 2, Math.sin(a) * radius);
    dummy.scale.set(1, height, 1);
    dummy.rotation.y = a;
    dummy.updateMatrix();
    rods.setMatrixAt(i, dummy.matrix);
  }
  group.add(rods);

  // low lawn band so the plaza reads as parkland rather than a black disc
  const lawn = new THREE.Mesh(
    new THREE.RingGeometry(106, 262, 96),
    new THREE.MeshStandardMaterial({ color: 0x0a1a11, roughness: 1.0, metalness: 0.0 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = 0.22;
  group.add(lawn);

  // mixed tree belt: broad canopies plus a few conifers
  const treeRandom = mulberry32(0x7a11ce);
  const treeMaterial = new THREE.MeshStandardMaterial({
    color: 0x0c2b1e,
    emissive: 0x082a1e,
    emissiveIntensity: 0.34,
    roughness: 0.92,
    metalness: 0.04,
  });
  const treeDummy = new THREE.Object3D();
  const uplightPositions = [];

  const canopyCount = 64;
  const canopies = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    treeMaterial,
    canopyCount
  );
  for (let i = 0; i < canopyCount; i++) {
    const angle = (i / canopyCount) * Math.PI * 2 + treeRandom() * 0.09;
    const radius = 124 + treeRandom() * 118;
    const height = 7 + treeRandom() * 9;
    const spread = 3.4 + treeRandom() * 3.4;
    treeDummy.position.set(Math.cos(angle) * radius, height * 0.62, Math.sin(angle) * radius);
    treeDummy.scale.set(spread, height * 0.55, spread);
    treeDummy.rotation.y = treeRandom() * Math.PI;
    treeDummy.updateMatrix();
    canopies.setMatrixAt(i, treeDummy.matrix);
    if (treeRandom() > 0.55) {
      uplightPositions.push(Math.cos(angle) * radius, 0.9, Math.sin(angle) * radius);
    }
  }
  canopies.instanceMatrix.needsUpdate = true;
  group.add(canopies);

  const coniferCount = 28;
  const conifers = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 7, 1),
    treeMaterial,
    coniferCount
  );
  for (let i = 0; i < coniferCount; i++) {
    const angle = (i / coniferCount) * Math.PI * 2 + 0.4 + treeRandom() * 0.09;
    const radius = 150 + treeRandom() * 100;
    const height = 10 + treeRandom() * 10;
    const spread = height * (0.28 + treeRandom() * 0.08);
    treeDummy.position.set(Math.cos(angle) * radius, height / 2, Math.sin(angle) * radius);
    treeDummy.scale.set(spread, height, spread);
    treeDummy.rotation.y = treeRandom() * Math.PI;
    treeDummy.updateMatrix();
    conifers.setMatrixAt(i, treeDummy.matrix);
    if (treeRandom() > 0.6) {
      uplightPositions.push(Math.cos(angle) * radius, 0.9, Math.sin(angle) * radius);
    }
  }
  conifers.instanceMatrix.needsUpdate = true;
  group.add(conifers);

  const uplightGeometry = new THREE.BufferGeometry();
  uplightGeometry.setAttribute('position', new THREE.Float32BufferAttribute(uplightPositions, 3));
  group.add(new THREE.Points(uplightGeometry, new THREE.PointsMaterial({
    color: 0xffd6a0,
    size: 3.2,
    map: glowTexture,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  })));

  // perimeter lights tracing the plaza rings
  const plazaLightPositions = [];
  const plazaLightColors = [];
  const plazaWarm = new THREE.Color(0xffc98a);
  const plazaCool = new THREE.Color(0x9fd8ff);
  for (const [radius, count] of [[92, 48]]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      plazaLightPositions.push(Math.cos(a) * radius, 0.9, Math.sin(a) * radius);
      const c = i % 9 === 0 ? plazaCool : plazaWarm;
      plazaLightColors.push(c.r, c.g, c.b);
    }
  }
  // approach avenues from the river to the tower
  for (const x of [-120, -40, 0, 40, 120]) {
    for (let z = 96; z <= 242; z += 13) {
      plazaLightPositions.push(x, 0.8, z);
      plazaLightColors.push(plazaWarm.r, plazaWarm.g, plazaWarm.b);
    }
  }
  // radial promenades branching out from the tower plaza
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * Math.PI * 2 + 0.22;
    for (let r = 108; r <= 238; r += 16) {
      plazaLightPositions.push(Math.cos(a) * r, 0.72, Math.sin(a) * r);
      plazaLightColors.push(plazaWarm.r, plazaWarm.g, plazaWarm.b);
    }
  }
  const plazaLightGeometry = new THREE.BufferGeometry();
  plazaLightGeometry.setAttribute('position', new THREE.Float32BufferAttribute(plazaLightPositions, 3));
  plazaLightGeometry.setAttribute('color', new THREE.Float32BufferAttribute(plazaLightColors, 3));
  const plazaLightMaterial = new THREE.PointsMaterial({
    color: 0xffffff,
    vertexColors: true,
    size: 3.2,
    map: glowTexture,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  group.add(new THREE.Points(plazaLightGeometry, plazaLightMaterial));

  // ground fog softening the far bank
  const bankMist = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x33587e,
    transparent: true,
    opacity: 0.085,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  bankMist.position.set(0, 12, 215);
  bankMist.scale.set(3200, 150, 1);
  group.add(bankMist);

  // warm pools of light on the plaza paving
  const addLightPool = (x, z, w, d, color, opacity) => {
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        map: glowTexture,
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.42, z);
    group.add(pool);
  };
  addLightPool(0, 70, 460, 420, 0xffa768, 0.14);
  addLightPool(-130, 170, 280, 220, 0xffb478, 0.09);
  addLightPool(130, 170, 280, 220, 0xffb478, 0.09);

  /* ---------------------------------------------------------------- river */

  const waterUniforms = {
    uTime: timeUniform,
    uHueStart: { value: theme.hueStart },
    uHueSpan: { value: theme.hueSpan },
    uLedSat: { value: theme.sat },
    uLedWhite: { value: theme.white },
  };

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(8000, 710, 1, 1),
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uHueStart;
        uniform float uHueSpan;
        uniform float uLedSat;
        uniform float uLedWhite;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.55;
          for (int i = 0; i < 3; i++) {
            v += a * noise(p);
            p *= 2.07;
            a *= 0.48;
          }
          return v;
        }

        vec3 ledColor(float t) {
          float hue = fract(uHueStart + fract(t) * uHueSpan);
          vec3 p = abs(fract(vec3(hue) + vec3(0.0, 0.666667, 0.333333)) * 6.0 - 3.0);
          vec3 rgb = clamp(p - 1.0, 0.0, 1.0);
          vec3 c = mix(vec3(1.0), rgb, uLedSat);
          c = mix(c, vec3(1.0, 0.94, 0.82), uLedWhite * smoothstep(0.55, 1.0, rgb.r));
          return c;
        }

        void main() {
          vec2 uv = vUv;
          float far = uv.y;
          float wx = (uv.x - 0.5) * 8000.0;
          vec3 wp = vec3(wx, 0.0, 960.0 - uv.y * 710.0);
          float dBank = (1.0 - far) * 710.0;

          vec3 col = mix(vec3(0.0014, 0.003, 0.006), vec3(0.01, 0.021, 0.038), smoothstep(0.0, 0.9, far));

          // large slow swell
          float swell = fbm(vec2(wp.x * 0.012, wp.z * 0.02 - uTime * 0.02));
          col += vec3(0.004, 0.007, 0.012) * swell;

          // broken ripple streaks instead of evenly spaced bands
          float breakup = fbm(vec2(wp.x * 0.16, wp.z * 0.05 - uTime * 0.03));
          float ripple = 0.5 + 0.5 * sin(wp.z * 1.8 - uTime * 1.15 + breakup * 11.0);
          ripple *= 0.15 + 0.85 * fbm(vec2(wp.x * 0.75, wp.z * 0.16 + uTime * 0.05));

          // reflected city light hugging the far bank
          float bankBand = exp(-dBank / 150.0);
          float shard = smoothstep(0.45, 0.85, fbm(vec2(wp.x * 0.055, 3.1)));
          vec3 bankCol = mix(vec3(0.85, 0.5, 0.28), vec3(0.32, 0.55, 0.85),
            step(0.52, fbm(vec2(wp.x * 0.03, 6.2))));
          col += bankCol * bankBand * shard * (0.12 + ripple * 0.15);

          // faint sheen of sky glow on the open water
          col += vec3(0.006, 0.011, 0.019) * (0.35 + 0.65 * ripple) * smoothstep(0.15, 0.85, far);

          // tower reflection: narrow at the bank, stretched and broken toward the viewer
          float wobble = (fbm(vec2(wp.x * 0.05, wp.z * 0.04 + uTime * 0.03)) - 0.5) * 10.0;
          float width = 9.0 + dBank * 0.08;
          float towerMask = exp(-pow((wp.x - wobble) / width, 2.0));
          float towerFade = exp(-dBank / 300.0) * smoothstep(0.0, 18.0, dBank);
          // the reflection follows the tower's flowing LED colours: bands travel
          // from the bank toward the viewer as the facade cycles through the palette
          float reflH = clamp(dBank / 320.0, 0.0, 1.0);
          vec3 towerCol = ledColor(-reflH * 2.05 - 0.25 + uTime * 0.105 + wobble * 0.03) * 1.2;
          col += towerCol * towerMask * towerFade * (0.24 + ripple * 0.5) * 2.2;

          // moon path: broad silver smear on the right
          float moonMask = exp(-pow((wp.x - 420.0) / 160.0, 2.0));
          float moonPath = moonMask * exp(-dBank / 620.0) * (0.35 + 0.65 * ripple);
          col += vec3(0.18, 0.24, 0.34) * moonPath * 0.3;

          // sparse glints riding the wave crests
          float glint = smoothstep(0.8, 0.98, fbm(vec2(wp.x * 1.1, wp.z * 0.3 + uTime * 0.2)));
          col += vec3(0.3, 0.4, 0.55) * glint * ripple * 0.07 * smoothstep(40.0, 300.0, dBank);

          // the water nearest the viewer stays in shadow
          col *= 0.66 + 0.34 * smoothstep(0.0, 0.45, far);

          // blend into the haze at the far bank
          col = mix(col, vec3(0.02, 0.033, 0.052), smoothstep(0.93, 1.0, far) * 0.45);

          // the river's long ends dissolve into the dark city ground so the
          // plane never shows up as a hard-edged slab from high or far views
          float endFade = 1.0 - smoothstep(1400.0, 3850.0, abs(wx));
          col = mix(vec3(0.0075, 0.0125, 0.0205), col, endFade);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.55, 605);
  group.add(water);

  // low stone embankment keeps the far river edge from reading as a sharp line
  const bankWallMaterial = new THREE.MeshStandardMaterial({
    color: 0x04070d,
    metalness: 0.38,
    roughness: 0.68,
  });
  const bankWallGlow = new THREE.LineBasicMaterial({
    color: 0xffc78e,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8000, 3.2, 5), bankWallMaterial);
    wall.position.set(0, 1.4, 250);
    group.add(wall);
    const topLine = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-4000, 3.05, 250),
      new THREE.Vector3(4000, 3.05, 250),
    ]);
    group.add(new THREE.Line(topLine, bankWallGlow));
  }

  // south bank: the water has to end somewhere, and from above that edge
  // must read as a stone embankment rather than the end of the plane.
  {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8000, 3.2, 5), bankWallMaterial);
    wall.position.set(0, 1.4, 960);
    group.add(wall);
    const topLine = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-4000, 3.05, 960),
      new THREE.Vector3(4000, 3.05, 960),
    ]);
    group.add(new THREE.Line(topLine, bankWallGlow));
  }

  // promenade lights along the far bank
  const bankPositions = [];
  for (let x = -2400; x <= 2400; x += 72) {
    const jitter = Math.sin(x * 0.04) * 6;
    bankPositions.push(x, 5.5, 250 + jitter);
  }
  // a second, closer row of small lamps along the plaza edge
  for (let x = -1200; x <= 1200; x += 30) {
    const jitter = Math.cos(x * 0.05) * 4;
    bankPositions.push(x, 1.8, 236 + jitter);
  }
  // lamps on the south bank, behind the default camera
  for (let x = -1200; x <= 1200; x += 30) {
    const jitter = Math.sin(x * 0.06) * 4;
    bankPositions.push(x, 1.8, 974 + jitter);
  }
  const bankGeometry = new THREE.BufferGeometry();
  bankGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bankPositions, 3));
  const bankMaterial = new THREE.PointsMaterial({
    color: 0xffc78e,
    size: 5.0,
    map: glowTexture,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  group.add(new THREE.Points(bankGeometry, bankMaterial));

  const bankLines = [];
  for (const z of [250, 960]) {
    bankLines.push(-2400, 0.6, z, 2400, 0.6, z);
  }
  const bankLineGeometry = new THREE.BufferGeometry();
  bankLineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bankLines, 3));
  group.add(new THREE.LineSegments(bankLineGeometry, new THREE.LineBasicMaterial({
    color: 0xffc78e,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })));

  /* ----------------------------------------------------------------- city */

  const city = createCity({ theme, glowTexture });
  group.add(city.group);

  /* --------------------------------------------------------------- update */

  function update(dt, elapsed) {
    timeUniform.value = elapsed;
    waterUniforms.uHueStart.value = theme.hueStart;
    waterUniforms.uHueSpan.value = theme.hueSpan;
    waterUniforms.uLedSat.value = theme.sat;
    waterUniforms.uLedWhite.value = theme.white;

    for (const material of accentMaterials) {
      material.color.copy(theme.accent);
    }

    city.update(dt, elapsed);
  }

  return { group, update };
}
