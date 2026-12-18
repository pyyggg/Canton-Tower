import * as THREE from 'three';

const DEG = Math.PI / 180;

export function createTower({ theme, glowTexture }) {
  const group = new THREE.Group();
  group.name = 'CantonTower';

  const accentMaterials = [];
  const animatedUniforms = [];
  const timeUniform = { value: 0 };

  const led = {
    uTime: timeUniform,
    uHueStart: { value: theme.hueStart },
    uHueSpan: { value: theme.hueSpan },
    uLedSat: { value: theme.sat },
    uLedVal: { value: theme.val },
    uLedWhite: { value: theme.white },
  };

  // Shared animated LED show for every lit member of the tower.
  // The colour field follows the real tower's light show: colour bands are
  // stacked by height (about 2.05 palette cycles from base to mast), with only
  // a gentle, seamless sideways tilt, and the whole field climbs upward over
  // time. Colours are saturated HSV hues from the active theme's palette, so
  // the strips read as vivid glowing LEDs instead of pastel paint.
  const LED_GLSL = /* glsl */ `
    uniform float uTime;
    uniform float uHueStart;
    uniform float uHueSpan;
    uniform float uLedSat;
    uniform float uLedVal;
    uniform float uLedWhite;

    // t counts palette cycles. Each theme maps one cycle onto its own hue
    // window (neon = full rainbow, aurora = green->violet, gold = amber->gold),
    // so the loop is seamless for every theme.
    vec3 ledColor(float t) {
      float hue = fract(uHueStart + fract(t) * uHueSpan);
      vec3 p = abs(fract(vec3(hue) + vec3(0.0, 0.666667, 0.333333)) * 6.0 - 3.0);
      vec3 rgb = clamp(p - 1.0, 0.0, 1.0);
      vec3 c = mix(vec3(uLedVal), rgb * uLedVal, uLedSat);
      // warm-white highlight for the bright end of the ramp (gold / aurora glow)
      c = mix(c, vec3(1.0, 0.94, 0.82) * uLedVal, uLedWhite * smoothstep(0.55, 1.0, rgb.r));
      return c;
    }

    vec3 ledPalette(float t) {
      return ledColor(t);
    }

    // Colour bands are stacked by height (about 2.05 palette cycles from base
    // to mast). The small extra lean uses cos(ang) = x / radius, which is
    // continuous everywhere on the shaft: unlike atan() it has no branch cut,
    // so no side of the tower ever shows a vertical colour seam. The whole
    // field climbs upward over time.
    float ledPhase(vec3 wp, float time) {
      float h = clamp((wp.y - 8.0) / 446.0, 0.0, 1.0);
      float r = max(length(wp.xz), 1.0);
      float lean = wp.x / r;
      return -h * 2.05 + lean * 0.055 + time * 0.105;
    }

    vec3 ledShow(vec3 wp, float time) {
      vec3 c = ledColor(ledPhase(wp, time));
      // slow chasing brightness pulse climbing with the bands
      float pulse = 0.92 + 0.08 * sin((wp.y - 8.0) * 0.052 - time * 2.2);
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      c = max(mix(vec3(lum), c, 1.1), 0.0);
      return c * pulse * 0.86;
    }
  `;

  const accentCycle = new THREE.Color();
  const hexPalette = (out, t) => {
    const hue = ((((theme.hueStart + ((((t % 1) + 1) % 1) * theme.hueSpan)) % 1) + 1) % 1);
    return out.setHSL(hue, Math.min(1, theme.sat + 0.04), 0.55);
  };

  const addAccentMaterial = (material) => {
    material.color.copy(theme.accent);
    accentMaterials.push(material);
    return material;
  };

  const accentLineMaterial = (opacity = 0.8) =>
    addAccentMaterial(new THREE.LineBasicMaterial({
      color: theme.accent.clone(),
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));

  const accentBasicMaterial = (opacity = 0.8) =>
    addAccentMaterial(new THREE.MeshBasicMaterial({
      color: theme.accent.clone(),
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }));

  const ellipsePoints = (rx, rz, y, segments = 160) => {
    const points = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
    }
    return points;
  };

  const addEllipse = (rx, rz, y, material, segments = 160, parent = group) => {
    const geometry = new THREE.BufferGeometry().setFromPoints(ellipsePoints(rx, rz, y, segments));
    const line = new THREE.LineLoop(geometry, material);
    parent.add(line);
    return line;
  };

  /* ---------------------------------------------------------------- podium */

  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(41.5, 45.6, 5.6, 72, 1, false),
    new THREE.MeshStandardMaterial({
      color: 0x0b1119,
      metalness: 0.52,
      roughness: 0.4,
    })
  );
  podium.scale.z = 0.752;
  podium.position.y = 3.0;
  group.add(podium);

  const podiumBase = new THREE.Mesh(
    new THREE.CylinderGeometry(48.5, 52.5, 1.8, 72, 1, false),
    new THREE.MeshStandardMaterial({
      color: 0x080d14,
      metalness: 0.42,
      roughness: 0.52,
    })
  );
  podiumBase.scale.z = 0.752;
  podiumBase.position.y = 0.9;
  group.add(podiumBase);

  const rimMaterial = accentLineMaterial(0.58);
  addEllipse(41.8, 31.4, 5.85, rimMaterial, 180);
  addEllipse(48.8, 36.7, 1.8, accentLineMaterial(0.34), 180);
  addEllipse(52.8, 39.7, 0.2, accentLineMaterial(0.18), 180);

  // slim light fins around the podium
  const finCount = 36;
  const finPositions = [];
  for (let i = 0; i < finCount; i++) {
    const a = (i / finCount) * Math.PI * 2;
    finPositions.push(
      Math.cos(a) * 48.2, 1.9, Math.sin(a) * 36.25,
      Math.cos(a) * 41.7, 5.75, Math.sin(a) * 31.36
    );
  }
  const finGeometry = new THREE.BufferGeometry();
  finGeometry.setAttribute('position', new THREE.Float32BufferAttribute(finPositions, 3));
  group.add(new THREE.LineSegments(finGeometry, accentLineMaterial(0.13)));

  /* --------------------------------------------------------- tower lattice */

  const COLS = 24;
  // The real tower has 24 columns and 46 ring beams (45 bays).
  const LEVELS = 45;
  const BASE_Y = 8;
  const TOP_Y = 454;
  const TWIST = 135 * DEG;
  // Real Canton Tower envelope in scene metres (same scale as the city):
  // base ellipse 80x60 m, waist 36x20.88 m at 280 m, top ellipse 54x40.5 m at 454 m.
  const BASE_RX = 40;
  const BASE_RZ = 30;
  const TOP_RX = 27;
  const TOP_RZ = 20.25;

  const smoothStep = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  const sampleProfile = (profile, y) => {
    if (y <= profile[0][0]) return profile[0][1];
    for (let i = 1; i < profile.length; i++) {
      if (y <= profile[i][0]) {
        const [y0, s0] = profile[i - 1];
        const [y1, s1] = profile[i];
        return s0 + (s1 - s0) * smoothStep(y0, y1, y);
      }
    }
    return profile[profile.length - 1][1];
  };

  // Half-axis factor vs. real height (metres). The waist sits at 280 m: 36 m in X
  // and 20.88 m in Z, so X and Z use separate profiles.
  const RX_PROFILE = [
    [8, 1.0],
    [35, 0.922],
    [70, 0.821],
    [115, 0.703],
    [160, 0.598],
    [204, 0.513],
    [244, 0.464],
    [280, 0.45],
    [313, 0.462],
    [348, 0.502],
    [383, 0.55],
    [418, 0.608],
    [454, 0.675],
  ];
  const RZ_PROFILE = [
    [8, 1.0],
    [35, 0.914],
    [70, 0.801],
    [115, 0.666],
    [160, 0.54],
    [204, 0.434],
    [244, 0.368],
    [280, 0.348],
    [313, 0.365],
    [348, 0.42],
    [383, 0.5],
    [418, 0.59],
    [454, 0.675],
  ];

  const rxAtY = (y) => BASE_RX * sampleProfile(RX_PROFILE, y);
  const rzAtY = (y) => BASE_RZ * sampleProfile(RZ_PROFILE, y);
  const rxAt = (t) => rxAtY(THREE.MathUtils.lerp(BASE_Y, TOP_Y, t));
  const rzAt = (t) => rzAtY(THREE.MathUtils.lerp(BASE_Y, TOP_Y, t));

  const columnPoint = (i, t) => {
    const a = (i / COLS) * Math.PI * 2 + TWIST * t;
    return new THREE.Vector3(
      Math.cos(a) * rxAt(t),
      THREE.MathUtils.lerp(BASE_Y, TOP_Y, t),
      Math.sin(a) * rzAt(t)
    );
  };

  const columnMaterial = new THREE.ShaderMaterial({
    uniforms: led,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${LED_GLSL}
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      void main() {
        // emissive LED strip: saturated colour, hot core, visible LED modules
        vec3 col = ledShow(vWorldPos, uTime);
        float stud = 0.84 + 0.28 * pow(0.5 + 0.5 * cos((vWorldPos.y - 8.0) * 1.6), 5.0);
        col *= stud;

        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(-0.45, 0.35, 0.82));
        float facing = clamp(dot(N, V), 0.0, 1.0);
        float core = pow(facing, 2.2);
        col *= 0.86 + 0.22 * core;
        col += vec3(1.0, 0.93, 0.86) * core * 0.035;

        float spec = pow(max(dot(reflect(-L, N), V), 0.0), 24.0);
        col += vec3(0.72, 0.84, 1.0) * spec * 0.04;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }
    `,
  });

  // main structural columns: real hyperboloid curves, not straight poles
  const columnGeometry = new THREE.CylinderGeometry(1.2, 1.65, 1, 9, 1, true);
  const footGeometry = columnGeometry;
  const up = new THREE.Vector3(0, 1, 0);
  const columns = [];
  const columnCurvePoints = 26;
  for (let i = 0; i < COLS; i++) {
    const path = [];
    for (let k = 0; k <= columnCurvePoints; k++) {
      path.push(columnPoint(i, k / columnCurvePoints));
    }
    const curve = new THREE.CatmullRomCurve3(path, false, 'catmullrom', 0.08);
    const geometry = new THREE.TubeGeometry(curve, 72, 1.15, 8, false);
    const mesh = new THREE.Mesh(geometry, columnMaterial);
    group.add(mesh);
    columns.push(mesh);
  }

  // splayed feet: the 24 columns bend outward and meet the plinth.
  // They are painted structural steel, not part of the LED skin.
  const FOOT_SPLAY = 1.16;
  const footMaterial = new THREE.MeshStandardMaterial({
    color: 0x161e2a,
    metalness: 0.45,
    roughness: 0.45,
  });
  const footLinePositions = [];
  for (let i = 0; i < COLS; i++) {
    const a = (i / COLS) * Math.PI * 2;
    const top = columnPoint(i, 0);
    const foot = new THREE.Vector3(
      Math.cos(a) * BASE_RX * FOOT_SPLAY,
      0.55,
      Math.sin(a) * BASE_RZ * FOOT_SPLAY
    );
    const leg = new THREE.Mesh(footGeometry, footMaterial);
    const mid = top.clone().add(foot).multiplyScalar(0.5);
    leg.position.copy(mid);
    leg.scale.set(1.15, top.distanceTo(foot), 1.15);
    leg.quaternion.setFromUnitVectors(up, foot.clone().sub(top).normalize());
    group.add(leg);
    footLinePositions.push(top.x, top.y, top.z, foot.x, foot.y, foot.z);
  }
  const footLineGeometry = new THREE.BufferGeometry();
  footLineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(footLinePositions, 3));
  group.add(new THREE.LineSegments(footLineGeometry, accentLineMaterial(0.2)));

  // rings and diagonal lattice: instanced steel tubes with real thickness
  const segments = [];
  const nodePositions = [];

  const pushSegment = (a, b, t, seed, dim, radius) => {
    segments.push({ a, b, t, seed, dim, radius });
  };

  for (let j = 0; j <= LEVELS; j++) {
    const t = j / LEVELS;
    for (let i = 0; i < COLS; i++) {
      const p = columnPoint(i, t);
      const q = columnPoint((i + 1) % COLS, t);
      pushSegment(p, q, t, i * 0.37 + j * 0.11, 1.0, 0.22);
    }
  }

  for (let j = 0; j < LEVELS; j++) {
    const t0 = j / LEVELS;
    const t1 = (j + 1) / LEVELS;
    for (let i = 0; i < COLS; i++) {
      const p0 = columnPoint(i, t0);
      const p1 = columnPoint((i + 1) % COLS, t1);
      const q0 = columnPoint((i + 1) % COLS, t0);
      const q1 = columnPoint(i, t1);
      pushSegment(p0, p1, (t0 + t1) * 0.5, i * 0.41 + j * 0.23, 0.92, 0.2);
      pushSegment(q0, q1, (t0 + t1) * 0.5, i * 0.41 + j * 0.77 + 9.0, 0.82, 0.2);
      nodePositions.push(p0.x, p0.y, p0.z);
    }
  }

  const latticeGeometry = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
  const latticeMaterial = new THREE.ShaderMaterial({
    uniforms: led,
    toneMapped: false,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aDim;
      varying vec2 vUv;
      varying float vDim;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vDim = aDim * (0.93 + 0.07 * sin(aSeed * 37.0));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${LED_GLSL}
      varying vec2 vUv;
      varying float vDim;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        // each tube is a glowing LED string: saturated colour plus bright studs
        vec3 col = ledShow(vWorldPos, uTime) * vDim;
        float stud = 0.78 + 0.36 * pow(0.5 + 0.5 * cos(vUv.y * 6.28318 * 24.0), 4.0);
        col *= stud;

        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(-0.45, 0.35, 0.82));
        float facing = clamp(dot(N, V), 0.0, 1.0);
        col *= 0.84 + 0.24 * facing;
        col += vec3(1.0, 0.94, 0.88) * pow(facing, 3.0) * 0.03;
        float spec = pow(max(dot(reflect(-L, N), V), 0.0), 22.0);
        col += vec3(0.72, 0.84, 1.0) * spec * 0.04;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }
    `,
  });

  const lattice = new THREE.InstancedMesh(latticeGeometry, latticeMaterial, segments.length);
  const segDummy = new THREE.Object3D();
  const segDir = new THREE.Vector3();
  const segSeed = new Float32Array(segments.length);
  const segDim = new Float32Array(segments.length);
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    segDir.subVectors(s.b, s.a);
    const len = segDir.length();
    segDummy.position.copy(s.a).add(s.b).multiplyScalar(0.5);
    segDummy.quaternion.setFromUnitVectors(up, segDir.normalize());
    segDummy.scale.set(s.radius, len, s.radius);
    segDummy.updateMatrix();
    lattice.setMatrixAt(i, segDummy.matrix);
    segSeed[i] = s.seed;
    segDim[i] = s.dim;
  }
  latticeGeometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(segSeed, 1));
  latticeGeometry.setAttribute('aDim', new THREE.InstancedBufferAttribute(segDim, 1));
  lattice.instanceMatrix.needsUpdate = true;
  lattice.frustumCulled = false;
  group.add(lattice);

  // glowing nodes at every structural ring
  const nodeGeometry = new THREE.BufferGeometry();
  nodeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(nodePositions, 3));
  const nodeMaterial = addAccentMaterial(new THREE.PointsMaterial({
    color: theme.accent.clone(),
    size: 2.2,
    map: glowTexture,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  }));
  const nodes = new THREE.Points(nodeGeometry, nodeMaterial);
  nodes.frustumCulled = false;
  nodes.visible = false;
  group.add(nodes);

  /* ------------------------------------------------------------- inner core */

  // Dark shell just inside the columns. It hides the far side of the lattice
  // so the tower reads as an open steel structure instead of a solid light cone.
  // It stops under the observation deck so the top rim stays open to the sky.
  const CORE_TOP = 448;
  const coreSegs = 64;
  const coreRows = 48;
  const coreClearance = 3.4;
  const corePositions = [];
  const coreUvs = [];
  const coreIndices = [];
  for (let r = 0; r <= coreRows; r++) {
    const t = r / coreRows;
    const y = THREE.MathUtils.lerp(BASE_Y, CORE_TOP, t);
    const ax = Math.max(5.0, rxAtY(y) - coreClearance);
    const az = Math.max(5.0, rzAtY(y) - coreClearance);
    for (let k = 0; k <= coreSegs; k++) {
      const a = (k / coreSegs) * Math.PI * 2;
      corePositions.push(Math.cos(a) * ax, y, Math.sin(a) * az);
      coreUvs.push(k / coreSegs, t);
    }
  }
  for (let r = 0; r < coreRows; r++) {
    for (let k = 0; k < coreSegs; k++) {
      const a = r * (coreSegs + 1) + k;
      const b = a + 1;
      const c = a + (coreSegs + 1);
      const d = c + 1;
      coreIndices.push(a, c, b, b, c, d);
    }
  }
  const coreGeometry = new THREE.BufferGeometry();
  coreGeometry.setAttribute('position', new THREE.Float32BufferAttribute(corePositions, 3));
  coreGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(coreUvs, 2));
  coreGeometry.setIndex(coreIndices);
  coreGeometry.computeVertexNormals();

  const core = new THREE.Mesh(
    coreGeometry,
    new THREE.ShaderMaterial({
      uniforms: led,
      side: THREE.FrontSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        ${LED_GLSL}
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          float h = vUv.y;
          vec3 col = mix(vec3(0.004, 0.006, 0.011), vec3(0.01, 0.015, 0.025), h);
          vec3 tint = ledColor(ledPhase(vWorldPos, uTime));
          float bands = 0.5 + 0.5 * sin(h * 210.0 - uTime * 2.0);
          col += tint * (0.02 + bands * 0.024);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 3.0);
          col += tint * fres * 0.05;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  core.renderOrder = -1;
  group.add(core);

  /* ------------------------------------------------------ observation deck */

  const deckGroup = new THREE.Group();
  group.add(deckGroup);

  const glassUniforms = {
    uTime: timeUniform,
    uA: { value: theme.accent.clone() },
  };

  // The pod sits inside the outer lattice (envelope at 430-454 m is about
  // 26-27 m in x), so the top never bulges out like a saucer.
  const POD_ASPECT = 0.75;

  const podProfile = [
    new THREE.Vector2(21.95, 431.5),
    new THREE.Vector2(23.3, 434.0),
    new THREE.Vector2(24.4, 438.0),
    new THREE.Vector2(24.95, 443.0),
    new THREE.Vector2(24.8, 447.5),
    new THREE.Vector2(24.0, 450.2),
    new THREE.Vector2(22.5, 451.6),
  ];
  const podRadiusAt = (y) => {
    for (let i = 1; i < podProfile.length; i++) {
      if (y <= podProfile[i].y) {
        const a = podProfile[i - 1];
        const b = podProfile[i];
        return a.x + (b.x - a.x) * smoothStep(a.y, b.y, y);
      }
    }
    return podProfile[podProfile.length - 1].x;
  };
  const deckGlass = new THREE.Mesh(
    new THREE.LatheGeometry(podProfile, 72),
    new THREE.ShaderMaterial({
      uniforms: glassUniforms,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uA;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fres = pow(1.0 - abs(dot(normalize(vNormalW), V)), 2.4);

          // observation floors glow through the glass from the interior
          float floors = 7.0;
          float row = floor(vUv.y * floors);
          float rowLit = step(0.28, hash21(vec2(row, 3.1)));
          float inBand = smoothstep(0.16, 0.3, fract(vUv.y * floors))
            * smoothstep(0.84, 0.68, fract(vUv.y * floors));
          vec3 interior = mix(vec3(1.0, 0.74, 0.46), vec3(0.52, 0.76, 1.0), hash21(vec2(row, 8.2)));
          float mull = smoothstep(0.82, 1.0, abs(sin(vUv.x * 3.14159 * 28.0)));

          vec3 col = vec3(0.005, 0.01, 0.018);
          col += interior * rowLit * inBand * 0.16 * (1.0 - mull * 0.65);
          col += vec3(0.16, 0.26, 0.4) * fres * 0.42;
          col += uA * fres * 0.13;
          float alpha = 0.94 + fres * 0.06;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
  );
  deckGlass.scale.z = POD_ASPECT;
  deckGlass.renderOrder = 2;
  deckGroup.add(deckGlass);

  addEllipse(23.3, 23.3 * POD_ASPECT, 434.2, accentLineMaterial(0.13), 160, deckGroup);
  addEllipse(24.95, 24.95 * POD_ASPECT, 443.0, accentLineMaterial(0.05), 160, deckGroup);
  addEllipse(24.0, 24.0 * POD_ASPECT, 450.2, accentLineMaterial(0.09), 160, deckGroup);
  const mullionPositions = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    for (let s = 0; s < 4; s++) {
      const y0 = 433.2 + s * 4.5;
      const y1 = Math.min(451.2, y0 + 4.5);
      const r0 = podRadiusAt(y0) + 0.25;
      const r1 = podRadiusAt(y1) + 0.25;
      mullionPositions.push(
        Math.cos(a) * r0, y0, Math.sin(a) * r0 * POD_ASPECT,
        Math.cos(a) * r1, y1, Math.sin(a) * r1 * POD_ASPECT
      );
    }
  }
  const mullionGeometry = new THREE.BufferGeometry();
  mullionGeometry.setAttribute('position', new THREE.Float32BufferAttribute(mullionPositions, 3));
  deckGroup.add(new THREE.LineSegments(mullionGeometry, accentLineMaterial(0.065)));

  // The crown is genuinely open to the sky: no lid over the observation pod.
  // Instead the interior is a lit open-air deck at 447.5 m (seen from above),
  // a compact steel pedestal drum for the mast at the centre, slim silver
  // rafters spanning from the pedestal to the glass rim, and a steel terrace
  // ring with glowing rails between the pod and the outer columns.
  const rimSteelMaterial = new THREE.LineBasicMaterial({
    color: 0xc4d2e8,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  addEllipse(22.5, 22.5 * POD_ASPECT, 451.64, rimSteelMaterial, 180, deckGroup);

  const DECK_ASPECT = 0.715;
  const deckFloor = new THREE.Mesh(
    new THREE.CircleGeometry(23.0, 96),
    new THREE.ShaderMaterial({
      uniforms: { uA: glassUniforms.uA },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uA;
        varying vec3 vWorld;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec2 p = vec2(vWorld.x, vWorld.z / 0.715);
          float r = length(p);
          float ang = atan(p.y, p.x);

          vec3 col = vec3(0.012, 0.017, 0.026);
          // concentric walkways
          float ring = smoothstep(0.72, 0.98, sin(r * 2.0));
          col += vec3(0.05, 0.034, 0.02) * ring;
          // radial floor joints
          float joints = smoothstep(0.93, 0.995, abs(sin(ang * 18.0)));
          col += vec3(0.03, 0.034, 0.044) * joints * smoothstep(9.0, 11.0, r);
          // warm recessed light strips in the floor
          float strip = smoothstep(0.86, 0.975, sin(r * 2.0 - 0.85));
          col += vec3(1.0, 0.68, 0.36) * strip * 0.22;
          // glowing atrium collar around the central mast pedestal
          float collar = exp(-pow((r - 11.3) / 1.5, 2.0));
          col += mix(vec3(1.0, 0.72, 0.42), uA, 0.5) * collar * 0.72;
          // soft rim wash along the glass wall
          float rim = smoothstep(20.4, 22.8, r);
          col += mix(vec3(1.0, 0.8, 0.56), uA, 0.35) * rim * 0.34;
          // tiny exhibit / visitor lights scattered across the deck
          vec2 cell = floor(p * 0.62);
          float h = hash21(cell);
          vec2 f = fract(p * 0.62) - 0.5;
          float dot1 = step(0.84, h) * smoothstep(0.2, 0.04, length(f));
          col += vec3(1.0, 0.86, 0.64) * dot1 * 0.55
            * smoothstep(12.0, 13.5, r) * (1.0 - smoothstep(20.6, 22.4, r));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  deckFloor.rotation.x = -Math.PI / 2;
  deckFloor.scale.set(1, DECK_ASPECT, 1);
  deckFloor.position.y = 447.5;
  deckGroup.add(deckFloor);

  // steel pedestal drum carrying the lattice mast (replaces the old dark lid)
  const atriumBaseY = 447.15;
  const atriumTopY = 452.55;
  const atriumDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(9.6, 10.9, atriumTopY - atriumBaseY, 24, 1, true),
    new THREE.ShaderMaterial({
      uniforms: { uA: glassUniforms.uA },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uA;
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          float facet = 0.7 + 0.3 * pow(abs(sin(vUv.x * 3.14159 * 12.0)), 1.5);
          vec3 col = mix(vec3(0.2, 0.25, 0.34), vec3(0.42, 0.48, 0.6), vUv.y);
          col *= facet;
          // warm service glow spilling down onto the deck
          col += vec3(0.32, 0.22, 0.12) * (1.0 - smoothstep(0.0, 0.4, vUv.y)) * 0.8;
          // accent LED band near the top
          float band = smoothstep(0.86, 0.95, vUv.y);
          col += uA * band * 0.55;
          vec3 V = normalize(cameraPosition - vWorldPos);
          col *= 0.78 + 0.22 * max(dot(normalize(vNormalW), V), 0.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  atriumDrum.scale.z = POD_ASPECT;
  atriumDrum.position.y = (atriumBaseY + atriumTopY) / 2;
  deckGroup.add(atriumDrum);

  const atriumTop = new THREE.Mesh(
    new THREE.CircleGeometry(9.62, 48),
    new THREE.ShaderMaterial({
      uniforms: { uA: glassUniforms.uA },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uA;
        varying vec3 vWorld;
        void main() {
          vec2 p = vec2(vWorld.x, vWorld.z / 0.75);
          float r = length(p);
          float ang = atan(p.y, p.x);
          vec3 col = mix(vec3(0.12, 0.15, 0.21), vec3(0.24, 0.29, 0.38), smoothstep(6.0, 9.6, r));
          // 12 radial ribs
          float ribs = smoothstep(0.9, 0.99, abs(sin(ang * 6.0)));
          col += vec3(0.08, 0.1, 0.13) * ribs;
          // glowing collar where the lattice legs land
          float mastRing = exp(-pow((r - 8.8) / 0.45, 2.0));
          col += mix(vec3(1.0, 0.76, 0.46), uA, 0.55) * mastRing * 1.1;
          // warm centre light under the lattice
          col += vec3(1.0, 0.7, 0.4) * exp(-pow(r / 5.5, 2.0)) * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  atriumTop.rotation.x = -Math.PI / 2;
  atriumTop.scale.set(1, POD_ASPECT, 1);
  atriumTop.position.y = atriumTopY + 0.012;
  deckGroup.add(atriumTop);

  addEllipse(11.05, 11.05 * POD_ASPECT, atriumBaseY + 0.5, accentLineMaterial(0.5), 120, deckGroup);
  addEllipse(9.72, 9.72 * POD_ASPECT, atriumTopY + 0.07, accentLineMaterial(0.55), 120, deckGroup);

  // slim silver rafters spanning from the pedestal rim to the glass-rim edge
  const spokeCount = 12;
  const spokeRadius = 0.2;
  const spokes = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(spokeRadius, spokeRadius, 1, 6, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7f8ea6, toneMapped: false }),
    spokeCount
  );
  const spokeDummy = new THREE.Object3D();
  const spokeDir = new THREE.Vector3();
  const spokeA = new THREE.Vector3();
  const spokeB = new THREE.Vector3();
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2 + Math.PI / 12;
    spokeA.set(Math.cos(a) * 9.7, 451.95, Math.sin(a) * 9.7 * POD_ASPECT);
    spokeB.set(Math.cos(a) * 22.4, 451.95, Math.sin(a) * 22.4 * POD_ASPECT);
    spokeDir.subVectors(spokeB, spokeA);
    const len = spokeDir.length();
    spokeDummy.position.copy(spokeA).add(spokeB).multiplyScalar(0.5);
    spokeDummy.quaternion.setFromUnitVectors(up, spokeDir.normalize());
    spokeDummy.scale.set(1, len, 1);
    spokeDummy.updateMatrix();
    spokes.setMatrixAt(i, spokeDummy.matrix);
  }
  spokes.instanceMatrix.needsUpdate = true;
  spokes.frustumCulled = false;
  deckGroup.add(spokes);

  // open-air terrace ring between the glass pod and the outer columns: the
  // real tower ends in an open rim rather than a closed dome.
  const terrace = new THREE.Mesh(
    new THREE.RingGeometry(24.0, 26.85, 96, 1),
    new THREE.MeshStandardMaterial({
      color: 0x263547,
      metalness: 0.62,
      roughness: 0.4,
      side: THREE.DoubleSide,
    })
  );
  terrace.rotation.x = -Math.PI / 2;
  terrace.scale.set(1, POD_ASPECT, 1);
  terrace.position.y = 450.35;
  deckGroup.add(terrace);
  addEllipse(26.72, 26.72 * POD_ASPECT, 450.56, accentLineMaterial(0.5), 180, deckGroup);
  addEllipse(24.15, 24.15 * POD_ASPECT, 450.5, accentLineMaterial(0.32), 160, deckGroup);
  addEllipse(26.6, 26.6 * POD_ASPECT, 451.78, accentLineMaterial(0.42), 180, deckGroup);

  // terrace railing posts between the deck and the top rail
  const railPositions = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    railPositions.push(
      Math.cos(a) * 26.6, 450.56, Math.sin(a) * 26.6 * POD_ASPECT,
      Math.cos(a) * 26.6, 451.78, Math.sin(a) * 26.6 * POD_ASPECT
    );
  }
  const railGeometry = new THREE.BufferGeometry();
  railGeometry.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
  deckGroup.add(new THREE.LineSegments(railGeometry, accentLineMaterial(0.34)));

  const deckLightPositions = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    deckLightPositions.push(Math.cos(a) * 12.1, 448.05, Math.sin(a) * 12.1 * 0.715);
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    deckLightPositions.push(Math.cos(a) * 24.7, 450.72, Math.sin(a) * 24.7 * POD_ASPECT);
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    deckLightPositions.push(Math.cos(a) * 26.3, 450.8, Math.sin(a) * 26.3 * POD_ASPECT);
  }
  const deckLightGeometry = new THREE.BufferGeometry();
  deckLightGeometry.setAttribute('position', new THREE.Float32BufferAttribute(deckLightPositions, 3));
  const deckLightMaterial = new THREE.PointsMaterial({
    color: 0xffdcae,
    size: 1.5,
    map: glowTexture,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  deckGroup.add(new THREE.Points(deckLightGeometry, deckLightMaterial));

  /* ---------------------------------------------------------------- antenna */

  // bright silver mast sections, like the floodlit white spire of the real tower
  const mastMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: timeUniform },
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp((vWorldPos.y - 452.0) / 152.0, 0.0, 1.0);
        float facet = 0.68 + 0.32 * pow(abs(sin(vUv.x * 3.14159 * 12.0)), 1.4);
        vec3 col = mix(vec3(0.34, 0.38, 0.47), vec3(0.62, 0.68, 0.8), h);
        col *= facet;
        float warm = pow(1.0 - h, 2.2);
        col += vec3(0.26, 0.19, 0.1) * warm * 0.55;
        float seam = smoothstep(0.93, 1.0, sin(h * 150.0 + 1.0));
        col += vec3(0.65, 0.78, 0.96) * seam * 0.2;
        // slow chasing service lights running up the mast
        float chase = smoothstep(0.86, 1.0, sin(vWorldPos.y * 0.42 - uTime * 2.2));
        col += vec3(0.78, 0.86, 1.0) * chase * 0.16;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mastSteelMaterial = new THREE.ShaderMaterial({
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp((vWorldPos.y - 452.0) / 152.0, 0.0, 1.0);
        float facet = 0.72 + 0.28 * pow(abs(sin(vUv.x * 18.85 + vUv.y * 6.2831)), 1.3);
        vec3 col = mix(vec3(0.42, 0.46, 0.56), vec3(0.7, 0.76, 0.88), h);
        col *= facet;
        col += vec3(0.3, 0.22, 0.12) * pow(1.0 - h, 3.0) * 0.6;
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        col *= 0.76 + 0.24 * max(dot(N, normalize(vec3(-0.45, 0.35, 0.82))), 0.0);
        col += vec3(0.55, 0.68, 0.9) * pow(max(dot(N, V), 0.0), 2.5) * 0.18;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Open steel lattice base of the mast: 8 legs with rings and cross bracing,
  // rising from the open deck (452.6 m) to the first equipment platform (488 m).
  const mastBaseY0 = 452.6;
  const mastBaseY1 = 488.0;
  const mastSides = 8;
  const mastTiers = 6;
  const mastRadiusAt = (y) =>
    THREE.MathUtils.lerp(8.8, 5.75, (y - mastBaseY0) / (mastBaseY1 - mastBaseY0));
  const mastRingPoints = [];
  for (let r = 0; r <= mastTiers; r++) {
    const y = THREE.MathUtils.lerp(mastBaseY0, mastBaseY1, r / mastTiers);
    const rad = mastRadiusAt(y);
    const ring = [];
    for (let i = 0; i < mastSides; i++) {
      const a = (i / mastSides) * Math.PI * 2 + Math.PI / 8;
      ring.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
    }
    mastRingPoints.push(ring);
  }
  const mastSegments = [];
  for (let r = 0; r <= mastTiers; r++) {
    for (let i = 0; i < mastSides; i++) {
      const j = (i + 1) % mastSides;
      mastSegments.push([mastRingPoints[r][i], mastRingPoints[r][j], 0.22]);
      if (r < mastTiers) {
        mastSegments.push([mastRingPoints[r][i], mastRingPoints[r + 1][i], 0.36]);
        if (r % 2 === 0) mastSegments.push([mastRingPoints[r][i], mastRingPoints[r + 1][j], 0.15]);
        else mastSegments.push([mastRingPoints[r][j], mastRingPoints[r + 1][i], 0.15]);
      }
    }
  }
  const mastLatticeGeometry = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const mastLattice = new THREE.InstancedMesh(mastLatticeGeometry, mastSteelMaterial, mastSegments.length);
  const mastDummy = new THREE.Object3D();
  const mastDir = new THREE.Vector3();
  mastSegments.forEach(([a, b, radius], idx) => {
    mastDir.subVectors(b, a);
    const len = mastDir.length();
    mastDummy.position.copy(a).add(b).multiplyScalar(0.5);
    mastDummy.quaternion.setFromUnitVectors(up, mastDir.normalize());
    mastDummy.scale.set(radius, len, radius);
    mastDummy.updateMatrix();
    mastLattice.setMatrixAt(idx, mastDummy.matrix);
  });
  mastLattice.instanceMatrix.needsUpdate = true;
  mastLattice.frustumCulled = false;
  group.add(mastLattice);

  // Stepped tubular mast above the lattice base: 488 m to 602.6 m.
  const mastParts = [
    [5.2, 4.1, 30, 503],
    [4.1, 3.0, 34, 535],
    [3.0, 1.9, 26, 565],
    [1.9, 0.75, 20, 588],
    [0.75, 0.12, 4.6, 600.3],
  ];
  mastParts.forEach(([rBottom, rTop, h, y]) => {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, 12, 1, false), mastMaterial);
    seg.position.y = y;
    group.add(seg);
  });

  // equipment platforms at every mast joint
  const mastPlatformMaterial = new THREE.MeshStandardMaterial({
    color: 0x3a475b,
    metalness: 0.6,
    roughness: 0.36,
  });
  const mastPlatforms = [
    [6.5, 1.5, 488.2],
    [5.0, 1.1, 518.1],
    [3.7, 0.9, 552.0],
    [2.5, 0.8, 578.0],
    [1.35, 0.7, 598.0],
  ];
  mastPlatforms.forEach(([r, h, y]) => {
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, false), mastPlatformMaterial);
    platform.position.y = y;
    group.add(platform);
  });

  const warmLight = new THREE.MeshBasicMaterial({
    color: 0xffe3b0,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const equipmentRings = [
    [6.95, 0.26, 489.2],
    [5.25, 0.22, 518.9],
    [3.9, 0.18, 552.8],
    [2.75, 0.15, 578.8],
    [1.55, 0.12, 598.8],
  ];
  equipmentRings.forEach(([r, tube, y]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 32), warmLight);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
  });

  const crossbars = [
    [13.6, 0.16, 0.16, 497.5, 0],
    [13.6, 0.16, 0.16, 497.5, Math.PI / 2],
    [9.0, 0.14, 0.14, 533, Math.PI / 4],
    [9.0, 0.14, 0.14, 533, Math.PI / 4 + Math.PI / 2],
    [6.4, 0.12, 0.12, 568, 0],
    [4.2, 0.1, 0.1, 589, Math.PI / 4],
  ];
  crossbars.forEach(([w, h, d, y, ry]) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), warmLight);
    bar.position.y = y;
    bar.rotation.y = ry;
    group.add(bar);
  });

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2745, transparent: true, opacity: 0.9, toneMapped: false })
  );
  beacon.position.y = 603.3;
  group.add(beacon);

  const beaconSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xff2745,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  beaconSprite.position.y = 603.3;
  beaconSprite.scale.set(16, 16, 1);
  group.add(beaconSprite);

  const beaconLight = new THREE.PointLight(0xff2745, 260, 140, 2);
  beaconLight.position.y = 602.1;
  group.add(beaconLight);

  /* ----------------------------------------------------------------- update */

  function update(dt, time) {
    timeUniform.value = time;

    led.uHueStart.value = theme.hueStart;
    led.uHueSpan.value = theme.hueSpan;
    led.uLedSat.value = theme.sat;
    led.uLedVal.value = theme.val;
    led.uLedWhite.value = theme.white;

    // accent trims follow the hue near the top of the tower
    hexPalette(accentCycle, time * 0.105 + 0.53).lerp(theme.accent, 0.12);
    glassUniforms.uA.value.copy(accentCycle);
    for (let i = 0; i < accentMaterials.length; i++) {
      accentMaterials[i].color.copy(accentCycle);
    }

    const pulse = 0.5 + 0.5 * Math.sin(time * 2.3);
    const sharp = Math.pow(pulse, 7);
    beacon.material.opacity = 0.5 + 0.5 * sharp;
    beaconSprite.material.opacity = 0.1 + 0.45 * sharp;
    const s = 14 + 9 * sharp;
    beaconSprite.scale.set(s, s, 1);
    beaconLight.intensity = 120 + 380 * sharp;
  }

  return { group, update };
}
