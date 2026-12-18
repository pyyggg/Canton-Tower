import * as THREE from 'three';

const rand = (min, max) => min + Math.random() * (max - min);

export function createFireworks({ theme, glowTexture }) {
  const group = new THREE.Group();
  group.name = 'Fireworks';

  const bursts = [];
  const flashes = [];
  let enabled = true;
  let timer = 2.2;
  let spawnCount = 0;

  function spawn(origin = null) {
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = [];
    const baseA = theme.colors[Math.floor(Math.random() * 3)].clone();
    const baseB = Math.random() > 0.84
      ? new THREE.Color(0xfff0d0)
      : theme.colors[Math.floor(Math.random() * 3)].clone();

    const ox = origin ? origin.x : rand(-620, 620);
    const oy = origin ? origin.y : rand(300, 520);
    const oz = origin ? origin.z : rand(210, 570);

    for (let i = 0; i < count; i++) {
      // uniform point on a sphere
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const speed = rand(24, 92) * (0.6 + Math.random() * 0.55);
      const vx = Math.cos(theta) * r * speed;
      const vy = u * speed;
      const vz = Math.sin(theta) * r * speed;
      velocities.push(new THREE.Vector3(vx, vy, vz));

      positions[i * 3] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;

      const c = baseA.clone().lerp(baseB, Math.random() * Math.random());
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 4.6,
      map: glowTexture,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.userData = {
      velocity: velocities,
      life: 0,
      maxLife: rand(2.5, 3.4),
    };
    group.add(points);
    bursts.push(points);

    const flashMaterial = new THREE.SpriteMaterial({
      map: glowTexture,
      color: baseA,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const flash = new THREE.Sprite(flashMaterial);
    flash.position.set(ox, oy, oz);
    flash.scale.set(90, 90, 1);
    flash.userData = { life: 0, maxLife: 0.55 };
    group.add(flash);
    flashes.push(flash);

    spawnCount++;
  }

  function update(dt) {
    if (enabled) {
      timer -= dt;
      if (timer <= 0 && bursts.length < 4) {
        spawn();
        timer = rand(3.6, 6.0);
      }
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const points = bursts[i];
      const data = points.userData;
      data.life += dt;
      const posAttr = points.geometry.attributes.position;
      const arr = posAttr.array;
      for (let p = 0; p < data.velocity.length; p++) {
        const v = data.velocity[p];
        v.multiplyScalar(1 - 1.5 * dt);
        v.y -= 17 * dt;
        arr[p * 3] += v.x * dt;
        arr[p * 3 + 1] += v.y * dt;
        arr[p * 3 + 2] += v.z * dt;
      }
      posAttr.needsUpdate = true;
      const life = 1 - data.life / data.maxLife;
      points.material.opacity = Math.max(0, Math.pow(life, 1.35));
      if (data.life >= data.maxLife) {
        group.remove(points);
        points.geometry.dispose();
        points.material.dispose();
        bursts.splice(i, 1);
      }
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      const flash = flashes[i];
      flash.userData.life += dt;
      const t = flash.userData.life / flash.userData.maxLife;
      flash.material.opacity = Math.max(0, 0.65 * (1 - t) * (1 - t));
      const size = 90 + 240 * Math.min(1, t * 2.4);
      flash.scale.set(size, size, 1);
      if (t >= 1) {
        group.remove(flash);
        flash.material.dispose();
        flashes.splice(i, 1);
      }
    }
  }

  function setEnabled(value) {
    enabled = !!value;
    if (enabled) timer = Math.min(timer, 1.0);
  }

  function launch() {
    spawn();
  }

  return { group, update, setEnabled, launch, spawn };
}
