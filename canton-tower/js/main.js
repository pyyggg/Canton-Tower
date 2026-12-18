import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { Theme, THEMES } from './theme.js';
import { createTower } from './tower.js';
import { createWorld } from './world.js';
import { createFireworks } from './fireworks.js';
import { createSnow } from './snow.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.34;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x101b29, 0.0003);

const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 3, 9000);
const target = new THREE.Vector3(0, 228, 0);
const finalCam = new THREE.Vector3(110, 248, 900);
camera.position.copy(finalCam);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.minDistance = 60;
controls.maxDistance = 2600;
controls.minPolarAngle = 0.08;
controls.maxPolarAngle = Math.PI / 2 - 0.015;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.75;
controls.rotateSpeed = 0.85;
controls.zoomSpeed = 0.8;
controls.enabled = false;

function makeGlowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.16, 'rgba(255,255,255,.95)');
  g.addColorStop(0.42, 'rgba(255,255,255,.3)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const glowTexture = makeGlowTexture();
const params = new URLSearchParams(window.location.search);
const initialTheme = THEMES[params.get('theme')] ? params.get('theme') : 'neon';
const theme = new Theme(initialTheme);

const world = createWorld({ theme, glowTexture });
scene.add(world.group);

const tower = createTower({ theme, glowTexture });
scene.add(tower.group);

const fireworks = createFireworks({ theme, glowTexture });
scene.add(fireworks.group);

const snow = createSnow({ theme, camera, renderer, focus: controls.target });
scene.add(snow.group);

/* ------------------------------------------------------------------ lights */

scene.add(new THREE.HemisphereLight(0x3b5d92, 0x04070c, 1.05));

const keyLight = new THREE.DirectionalLight(0x9fc4ff, 1.45);
keyLight.position.set(-900, 1400, 600);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xff7fa8, 0.55);
fillLight.position.set(800, 520, -700);
scene.add(fillLight);

const baseLight = new THREE.PointLight(theme.accent.clone(), 7600, 900, 2);
baseLight.position.set(0, 48, 115);
scene.add(baseLight);

const riverLight = new THREE.PointLight(0x2d8fc4, 2600, 760, 2);
riverLight.position.set(280, 24, 330);
scene.add(riverLight);

const plazaLightA = new THREE.PointLight(0xffb066, 5200, 460, 2);
plazaLightA.position.set(-105, 26, 168);
scene.add(plazaLightA);
const plazaLightB = new THREE.PointLight(0xffc07a, 5200, 460, 2);
plazaLightB.position.set(105, 26, 168);
scene.add(plazaLightB);

/* --------------------------------------------------------------- post fx */

const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
composer.setSize(window.innerWidth, window.innerHeight);
// MSAA for the scene pass: thin steel tubes and window mullions alias badly otherwise
composer.renderTarget1.samples = 4;
composer.renderTarget2.samples = 4;

composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.28,
  0.55,
  0.5
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// display-space grade: cool shadows, warm highlights and a soft vignette
const gradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      // very slight lens dispersion
      vec2 dir = vUv - 0.5;
      float ca = 0.0011;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + dir * ca).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - dir * ca).b;

      float l = dot(c, vec3(0.299, 0.587, 0.114));

      // cool the shadows, warm the highlights
      c += vec3(-0.004, 0.003, 0.009) * (1.0 - smoothstep(0.0, 0.45, l));
      c += vec3(0.012, 0.005, -0.005) * smoothstep(0.45, 1.0, l);

      // gentle contrast curve
      c = c * 1.05 - 0.004;

      // keep the LED colours vivid after filmic tone mapping
      float l2 = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l2), c, 1.16);

      // vignette
      vec2 q = vUv - 0.5;
      c *= 1.0 - dot(q, q) * 0.1;

      // fine sensor grain keeps the image from looking too clean
      c += (hash21(gl_FragCoord.xy) - 0.5) * 0.01;

      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }
  `,
});
composer.addPass(gradePass);

/* ------------------------------------------------------------------ intro */

const intro = {
  active: true,
  startedAt: performance.now(),
  duration: 3.8,
  from: new THREE.Vector3(720, 400, 1380),
};
camera.position.copy(intro.from);
camera.lookAt(controls.target);

/* --------------------------------------------------------------------- ui */

const state = {
  rotate: false,
  fireworks: true,
  snow: false,
};

const themeButtons = Array.from(document.querySelectorAll('.theme-btn'));
const rotateBtn = document.getElementById('rotateBtn');
const fireworksBtn = document.getElementById('fireworksBtn');
const snowBtn = document.getElementById('snowBtn');

function hexToRgb(hex) {
  const value = hex.replace('#', '');
  const num = parseInt(value, 16);
  return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
}

function applyTheme(name) {
  if (!THEMES[name]) return;
  theme.set(name);
  const accent = THEMES[name].accent;
  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-rgb', hexToRgb(accent));
  for (const button of themeButtons) {
    button.classList.toggle('active', button.dataset.theme === name);
  }
}

for (const button of themeButtons) {
  button.addEventListener('click', () => applyTheme(button.dataset.theme));
}

rotateBtn.addEventListener('click', () => {
  state.rotate = !state.rotate;
  controls.autoRotate = state.rotate;
  rotateBtn.classList.toggle('active', state.rotate);
  rotateBtn.setAttribute('aria-pressed', String(state.rotate));
});

fireworksBtn.addEventListener('click', () => {
  state.fireworks = !state.fireworks;
  fireworks.setEnabled(state.fireworks);
  if (state.fireworks) fireworks.launch();
  fireworksBtn.classList.toggle('active', state.fireworks);
  fireworksBtn.setAttribute('aria-pressed', String(state.fireworks));
});

snowBtn.addEventListener('click', () => {
  state.snow = !state.snow;
  snow.setEnabled(state.snow);
  snowBtn.classList.toggle('active', state.snow);
  snowBtn.setAttribute('aria-pressed', String(state.snow));
});

// Mark the initial UI state in case the document loaded with a query theme.
for (const button of themeButtons) {
  button.classList.toggle('active', button.dataset.theme === initialTheme);
}

function finishIntro() {
  if (!intro.active) return;
  intro.active = false;
  controls.enabled = true;
  camera.position.copy(finalCam);
  camera.lookAt(controls.target);
  controls.autoRotate = state.rotate;
  controls.update();
}

// Any drag or scroll during the fly-in hands control to the viewer at once.
// Capture phase so OrbitControls also receives the very first gesture.
renderer.domElement.addEventListener('pointerdown', finishIntro, { capture: true });
renderer.domElement.addEventListener('wheel', finishIntro, { capture: true, passive: true });

/* ----------------------------------------------------------------- render */

const clock = new THREE.Clock();
let elapsed = 0;

function onResize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio, 1.6);
  camera.aspect = width / height;
  camera.fov = camera.aspect < 0.82 ? 56 : 52;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);
  bloomPass.setSize(width, height);
}
window.addEventListener('resize', onResize);

function resetView() {
  // Flush any leftover damping momentum first, otherwise the camera keeps
  // drifting away from the default framing for a moment after a reset.
  const { enableDamping, autoRotate } = controls;
  controls.enableDamping = false;
  controls.autoRotate = false;
  controls.update();
  controls.enableDamping = enableDamping;
  controls.autoRotate = autoRotate;
  camera.position.copy(finalCam);
  controls.target.copy(target);
  controls.update();
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'r' || event.key === 'R') resetView();
});

// Keep panning inside the lit city so the camera can never drift out of the
// sky dome or under the ground.
function clampView() {
  const radial = Math.hypot(controls.target.x, controls.target.z);
  if (radial > 900) {
    const k = 900 / radial;
    controls.target.x *= k;
    controls.target.z *= k;
  }
  controls.target.y = THREE.MathUtils.clamp(controls.target.y, 8, 520);
  if (camera.position.y < 3) camera.position.y = 3;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  theme.update(dt);
  baseLight.color.copy(theme.accent);

  tower.update(dt, elapsed);
  world.update(dt, elapsed);
  fireworks.update(dt, elapsed);
  snow.update(dt, elapsed);

  if (intro.active) {
    // Wall-clock progress: low frame rates or a background tab must not
    // leave the camera stranded on the wide establishing shot.
    const p = Math.min(1, (performance.now() - intro.startedAt) / 1000 / intro.duration);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    camera.position.lerpVectors(intro.from, finalCam, e);
    camera.lookAt(controls.target);
    if (p >= 1) finishIntro();
  } else {
    controls.update(dt);
    clampView();
  }

  composer.render();
}

animate();

window.setTimeout(() => {
  document.body.classList.add('ready');
}, 950);

window.__canton = {
  scene,
  camera,
  controls,
  renderer,
  composer,
  theme,
  fireworks,
  snow,
  applyTheme,
  resetView,
  skipIntro() {
    state.rotate = false;
    rotateBtn.classList.remove('active');
    rotateBtn.setAttribute('aria-pressed', 'false');
    finishIntro();
    controls.autoRotate = false;
    resetView();
  },
};

window.__cantonReady = true;
