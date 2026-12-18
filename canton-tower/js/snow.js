import * as THREE from 'three';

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

const FLAKE_COUNT = 16000;
const SPAN = 2600;
const HALF = SPAN / 2;
const SNOW_HEIGHT = 720;

export function createSnow({ theme, camera, renderer, focus }) {
  const group = new THREE.Group();
  group.name = 'Snow';
  group.visible = false;

  const random = mulberry32(0x5a0f1e2d);
  const positions = new Float32Array(FLAKE_COUNT * 3);
  const seeds = new Float32Array(FLAKE_COUNT);
  const sizes = new Float32Array(FLAKE_COUNT);
  const speeds = new Float32Array(FLAKE_COUNT);
  const twinkles = new Float32Array(FLAKE_COUNT);

  for (let i = 0; i < FLAKE_COUNT; i++) {
    positions[i * 3] = (random() * 2 - 1) * HALF;
    positions[i * 3 + 1] = random() * SNOW_HEIGHT;
    positions[i * 3 + 2] = (random() * 2 - 1) * HALF;
    seeds[i] = random();
    sizes[i] = random();
    speeds[i] = random();
    twinkles[i] = random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkles, 1));

  const uniforms = {
    uTime: { value: 0 },
    uAmount: { value: 0 },
    uCenter: { value: new THREE.Vector2(0, 0) },
    uPixelScale: { value: 700 },
    uColor: { value: new THREE.Color(0.72, 0.82, 0.98) },
    uAccent: { value: theme.accent.clone() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uAmount;
      uniform vec2 uCenter;
      uniform float uPixelScale;

      attribute float aSeed;
      attribute float aSize;
      attribute float aSpeed;
      attribute float aTwinkle;

      varying float vAlpha;
      varying float vWarm;

      void main() {
        float t = uTime;
        float phase = aSeed * 6.2831853;

        // steady fall with a gentle, layered sideways drift
        float fallSpeed = 11.0 + aSpeed * 21.0;
        float yy = mod(position.y - t * fallSpeed, 720.0);
        float sway = 4.0 + aSize * 7.0;
        float driftX = t * 3.6
          + sin(t * (0.35 + aSeed * 0.50) + phase) * sway
          + sin(t * 0.17 + phase * 2.3) * sway * 0.55;
        float driftZ = t * 1.6
          + cos(t * (0.28 + aSeed * 0.42) + phase * 1.7) * sway * 0.8;

        // wrap the snow field around the current point of interest so the
        // snowfall stays dense at the tower, over the river and while panning
        float xx = uCenter.x + mod(position.x + driftX - uCenter.x + ${HALF.toFixed(1)}, ${SPAN.toFixed(1)}) - ${HALF.toFixed(1)};
        float zz = uCenter.y + mod(position.z + driftZ - uCenter.y + ${HALF.toFixed(1)}, ${SPAN.toFixed(1)}) - ${HALF.toFixed(1)};

        vec4 mv = modelViewMatrix * vec4(xx, yy, zz, 1.0);
        float dist = max(-mv.z, 1.0);
        gl_Position = projectionMatrix * mv;

        float sizeM = 1.3 + aSize * 2.5;
        gl_PointSize = clamp(sizeM * uPixelScale / dist, 1.25, 20.0);

        // fade flakes that are almost touching the lens or lost in the far haze
        float nearFade = smoothstep(16.0, 70.0, dist);
        float farFade = 1.0 - smoothstep(2300.0, 3600.0, dist);
        float twinkle = 0.80 + 0.20 * sin(t * (1.4 + aTwinkle * 2.2) + phase * 4.0);
        vAlpha = uAmount * nearFade * farFade * twinkle * (0.62 + 0.30 * aTwinkle);
        vWarm = aTwinkle;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uAccent;
      varying float vAlpha;
      varying float vWarm;

      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d2 = dot(p, p);
        if (d2 > 1.0) discard;
        float d = sqrt(d2);
        float halo = pow(1.0 - d, 1.5);
        float core = 1.0 - smoothstep(0.10, 0.58, d);
        float alpha = (halo * 0.50 + core * 0.75) * vAlpha;
        // cool white flakes with a faint tint of the active theme near lights
        vec3 c = mix(uColor, mix(uColor, uAccent, 0.25), vWarm * 0.55);
        gl_FragColor = vec4(c * (0.88 + 0.12 * core), alpha);
      }
    `,
  });

  const flakes = new THREE.Points(geometry, material);
  flakes.frustumCulled = false;
  flakes.renderOrder = 5;
  group.add(flakes);

  let enabled = false;
  let amount = 0;
  let fadeFrom = 0;
  let fadeStart = -1e9;

  function setEnabled(value) {
    const next = !!value;
    if (next === enabled) return;
    enabled = next;
    fadeFrom = amount;
    fadeStart = performance.now();
    if (enabled) group.visible = true;
  }

  function update(dt, time) {
    uniforms.uTime.value = time;
    uniforms.uAccent.value.copy(theme.accent);

    // keep the snow tied to the area the viewer is looking at
    uniforms.uCenter.value.set(focus.x, focus.z);
    const height = renderer.domElement.height;
    const f = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    uniforms.uPixelScale.value = f;

    const target = enabled ? 1 : 0;
    const k = Math.min(1, Math.max(0, (performance.now() - fadeStart) / 520));
    const eased = k * k * (3 - 2 * k);
    amount = fadeFrom + (target - fadeFrom) * eased;
    uniforms.uAmount.value = amount;

    if (!enabled && k >= 1) {
      amount = 0;
      uniforms.uAmount.value = 0;
      group.visible = false;
    } else if (enabled) {
      group.visible = true;
    }
  }

  return { group, update, setEnabled, flakes };
}
