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

export function createCity({ theme, glowTexture }) {
  const group = new THREE.Group();
  group.name = 'City';
  const accentMaterials = [];
  const time = { value: 0 };

  const accentMaterial = (opacity = 0.6, useTheme = true) => {
    const material = new THREE.MeshBasicMaterial({
      color: useTheme ? theme.accent.clone() : 0x9cc6e8,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    if (useTheme) accentMaterials.push(material);
    return material;
  };

  /* ------------------------------------------------------------ skyline */

  const positions = [];
  const normals = [];
  const rnds = [];
  const locals = [];
  const us = [];
  const widths = [];
  const indices = [];
  const beacons = [];
  const roofs = [];
  let vi = 0;

  const addBuilding = (cx, cz, w, h, d, rnd, y0 = 0) => {
    const hw = w / 2;
    const hd = d / 2;
    const faces = [
      { n: [1, 0, 0], span: d, v: [[hw, 0, -hd], [hw, h, -hd], [hw, h, hd], [hw, 0, hd]] },
      { n: [-1, 0, 0], span: d, v: [[-hw, 0, hd], [-hw, h, hd], [-hw, h, -hd], [-hw, 0, -hd]] },
      { n: [0, 0, 1], span: w, v: [[hw, 0, hd], [hw, h, hd], [-hw, h, hd], [-hw, 0, hd]] },
      { n: [0, 0, -1], span: w, v: [[-hw, 0, -hd], [-hw, h, -hd], [hw, h, -hd], [hw, 0, -hd]] },
      { n: [0, 1, 0], span: w, v: [[-hw, h, -hd], [hw, h, -hd], [hw, h, hd], [-hw, h, hd]] },
    ];
    for (const face of faces) {
      for (let i = 0; i < 4; i++) {
        const [vx, vy, vz] = face.v[i];
        positions.push(cx + vx, y0 + vy, cz + vz);
        normals.push(face.n[0], face.n[1], face.n[2]);
        rnds.push(rnd);
        locals.push(vy / h);
        us.push(i < 2 ? 0 : 1);
        widths.push(face.span);
      }
      indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
      vi += 4;
    }

    // rooftop machine room / parapet, so every box gets a silhouette detail
    const rw = w * (0.24 + rnd * 0.36);
    const rd = d * (0.24 + rnd * 0.36);
    roofs.push([cx, y0 + h, cz, rw, 1.6 + rnd * 4.2, rd]);
  };

  const random = mulberry32(0x20261215);
  let built = 0;
  let guard = 0;
  while (built < 500 && guard < 16000) {
    guard++;
    const angle = random() * Math.PI * 2;
    const radius = 360 + Math.pow(random(), 0.62) * 1300;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    const northBank = z < -220;
    const sideBank = z <= 190 && Math.abs(x) > 420;
    const southBank = z > 975;
    const farSouth = z > 1180;
    if (!northBank && !sideBank && !southBank && !farSouth) continue;
    if (Math.hypot(x, z) < 350) continue; // plaza breathing room
    if (Math.abs(x + 700) < 150 && z > 150) continue; // bridge corridor
    if (Math.hypot(x - 320, z - 1000) < 300) continue; // camera bay

    let h = 12 + Math.pow(random(), 1.7) * 118 + random() * 16;
    if (random() < 0.05) h = 150 + random() * 155;
    if (z > 640) h = Math.min(h, 190);
    if (radius < 640) h = Math.min(h, 132);
    if (radius > 1150) h *= 1.12;

    const w = 16 + random() * 46;
    const d = 16 + random() * 46;
    const rnd = random();
    addBuilding(x, z, w, h, d, rnd);

    if (h > 115 && random() < 0.36) {
      const towerH = h + 22 + random() * 55;
      addBuilding(x + (random() - 0.5) * 8, z + (random() - 0.5) * 8,
        w * (0.42 + random() * 0.2), towerH, d * (0.42 + random() * 0.2),
        0.45 + random() * 0.4);
    }

    if (h > 165 && beacons.length < 90 && random() < 0.55) {
      beacons.push(x, h + 3, z);
    }
    built++;
  }

  // a compact CBD cluster of tiered supertalls framing the tower
  const landmarks = [
    { x: -430, z: -560, w: 64, h: 470, d: 64, rnd: 0.998, spire: 46 },
    { x: 430, z: -680, w: 56, h: 420, d: 56, rnd: 0.994, spire: 28 },
    { x: -330, z: -860, w: 48, h: 360, d: 48, rnd: 0.988, spire: 22 },
    { x: 640, z: -820, w: 44, h: 330, d: 44, rnd: 0.982, spire: 0 },
    { x: -720, z: -760, w: 46, h: 300, d: 46, rnd: 0.976, spire: 18 },
    { x: 250, z: -1050, w: 40, h: 280, d: 40, rnd: 0.972, spire: 0 },
  ];
  for (const t of landmarks) {
    addBuilding(t.x, t.z, t.w, t.h * 0.8, t.d, t.rnd);
    addBuilding(t.x, t.z, t.w * 0.84, t.h * 0.14, t.d * 0.84, t.rnd, t.h * 0.78);
    addBuilding(t.x, t.z, t.w * 0.64, t.h * 0.08, t.d * 0.64, t.rnd, t.h * 0.92);
    if (t.spire > 0) {
      addBuilding(t.x, t.z, 2.6, t.spire, 2.6, t.rnd, t.h);
      beacons.push(t.x, t.h + t.spire + 2, t.z);
    } else {
      beacons.push(t.x, t.h + 3, t.z);
    }
  }

  // low blocks lining the plaza edge so the waterfront is not an empty void
  for (let i = 0; i < 40; i++) {
    const side = random() > 0.5 ? 1 : -1;
    const x = side * (450 + random() * 900);
    const z = -170 + random() * 360;
    const h = 6 + random() * 22;
    addBuilding(x, z, 16 + random() * 26, h, 14 + random() * 24, 0.18 + random() * 0.55);
    if (random() < 0.18) beacons.push(x, h + 2, z);
  }

  const cityGeometry = new THREE.BufferGeometry();
  cityGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  cityGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  cityGeometry.setAttribute('aRnd', new THREE.Float32BufferAttribute(rnds, 1));
  cityGeometry.setAttribute('aLocalY', new THREE.Float32BufferAttribute(locals, 1));
  cityGeometry.setAttribute('aU', new THREE.Float32BufferAttribute(us, 1));
  cityGeometry.setAttribute('aWidth', new THREE.Float32BufferAttribute(widths, 1));
  cityGeometry.setIndex(indices);

  const cityMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: time,
      uFog: { value: new THREE.Color(0x1a2b44) },
      uWarm: { value: new THREE.Color(0xffb46b) },
      uCool: { value: new THREE.Color(0x8fd8ff) },
      uAccent: { value: theme.accent.clone() },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aRnd;
      attribute float aLocalY;
      attribute float aU;
      attribute float aWidth;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vRnd;
      varying float vLocalY;
      varying float vU;
      varying float vWidth;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormalW = normal;
        vRnd = aRnd;
        vLocalY = aLocalY;
        vU = aU;
        vWidth = aWidth;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFog;
      uniform vec3 uWarm;
      uniform vec3 uCool;
      uniform vec3 uAccent;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vRnd;
      varying float vLocalY;
      varying float vU;
      varying float vWidth;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      // Night-time Guangzhou skyline palette. Hard-switched between six vivid
      // LED hues (no muddy in-between blends), so every building reads as a
      // clear colour instead of washing out to pastel grey.
      vec3 cityPalette(float t) {
        float u = fract(t) * 6.0;
        vec3 c = vec3(0.00, 0.68, 1.00);   // electric cyan
        c = mix(c, vec3(1.00, 0.07, 0.58), step(1.0, u)); // hot magenta
        c = mix(c, vec3(1.00, 0.52, 0.04), step(2.0, u)); // amber gold
        c = mix(c, vec3(0.32, 0.18, 1.00), step(3.0, u)); // electric violet
        c = mix(c, vec3(0.00, 0.90, 0.42), step(4.0, u)); // emerald
        c = mix(c, vec3(1.00, 0.18, 0.10), step(5.0, u)); // coral red
        return c;
      }

      void main() {
        vec3 n = normalize(vNormalW);
        float style = hash21(vec2(vRnd * 13.7, 1.3));
        float height01 = clamp(vLocalY, 0.0, 1.0);
        float landmark = step(0.972, vRnd);

        // each building gets its own LED colour, pulled slightly toward the
        // active theme so the skyline reacts to 霓虹 / 极光 / 鎏金 as well
        vec3 tone = cityPalette(hash21(vec2(vRnd, 13.1)));
        vec3 trim = mix(tone, uAccent, 0.10);
        vec3 windowTone = cityPalette(hash21(vec2(vRnd, 27.4)));

        // deep saturated midnight-blue facade (kept dark so LED colours pop)
        vec3 col = mix(vec3(0.007, 0.014, 0.036), vec3(0.016, 0.032, 0.076), height01);
        col *= 0.80 + vRnd * 0.36;

        if (abs(n.y) < 0.5) {
          // coloured architectural floodlight climbing each facade
          float wave = 0.5 + 0.5 * sin(height01 * 8.0 - uTime * 0.55 + vRnd * 24.0);
          float fins = 0.72 + 0.28 * sin(vU * vWidth * 0.85 + vRnd * 6.0);
          col += trim * (0.034 + 0.050 * height01) * (0.62 + 0.38 * wave) * fins;
          col += trim * landmark * (0.042 + 0.072 * height01) * (0.55 + 0.45 * wave);

          float floorH = 3.6 + hash21(vec2(vRnd, 7.0)) * 1.1;
          float floorId = floor(vWorld.y / floorH);
          vec2 cell = vec2(floor(vU * vWidth / 5.5), floorId);
          float litPick = hash21(cell + vRnd * 17.0);
          float winMask = 0.0;

          // window colour: warm / cool offices, most buildings strongly tinted
          // with a second LED colour (cyan facade + amber windows, etc.)
          float temp = hash21(vec2(vRnd, 9.1));
          vec3 wc = mix(vec3(1.0, 0.64, 0.26), vec3(0.36, 0.64, 1.0), step(0.62, temp));
          float tintAmt = smoothstep(0.20, 0.65, hash21(vec2(vRnd, 23.3)));
          wc = mix(wc, windowTone, tintAmt * 0.92);
          if (style >= 0.86) wc = mix(vec3(0.36, 0.64, 1.0), trim, 0.68);

          if (style < 0.58) {
            // office ribbons: whole floors lit, continuous bands of glass
            float f = fract(vWorld.y / floorH);
            float band = smoothstep(0.20, 0.31, f) * (1.0 - smoothstep(0.72, 0.84, f));
            float floorLit = step(0.38, hash21(vec2(floorId, vRnd * 5.0)));
            float stripe = 0.58 + 0.34 * hash21(vec2(floorId, vRnd * 3.0));
            winMask = band * floorLit * stripe;
          } else if (style < 0.82) {
            // regular office grid
            float winW = 4.2 + hash21(vec2(vRnd, 2.0)) * 2.4;
            vec2 g = vec2(vU * vWidth / winW, vWorld.y / floorH);
            vec2 f = fract(g);
            winMask = step(0.17, f.x) * step(f.x, 0.83) * step(0.26, f.y) * step(f.y, 0.76);
            winMask *= step(0.40, litPick);
          } else if (style < 0.92) {
            // residential: warm and coloured windows
            float winW = 3.4 + hash21(vec2(vRnd, 4.0)) * 2.0;
            vec2 g = vec2(vU * vWidth / winW, vWorld.y / floorH);
            vec2 f = fract(g);
            winMask = step(0.24, f.x) * step(f.x, 0.76) * step(0.28, f.y) * step(f.y, 0.72);
            winMask *= step(0.46, litPick);
          } else {
            // glass towers: most of the curtain wall glows, with a few dark floors
            float floorLit = step(0.30, hash21(vec2(floorId, vRnd * 7.0)));
            float f = fract(vWorld.y / floorH);
            float band = smoothstep(0.24, 0.36, f) * (1.0 - smoothstep(0.72, 0.84, f));
            winMask = band * mix(0.35, 1.0, floorLit) * step(0.22, litPick);
          }

          // mechanical floors and the very top stay dark
          winMask *= 1.0 - smoothstep(0.93, 0.985, height01);

          float flicker = 0.92 + 0.08 * sin(uTime * 0.2 + litPick * 30.0);
          float buildingGain = 0.72 + 0.55 * hash21(vec2(vRnd, 12.7));
          float styleGain = style >= 0.86 ? 0.78 : 1.0;
          col += wc * winMask * flicker * buildingGain * styleGain * (0.31 + vRnd * 0.27);

          // warm streetlight spill + coloured uplight at the base
          float low = max(1.0 - height01, 0.0);
          col += vec3(0.030, 0.018, 0.008) * low * low * low;
          col += trim * pow(low, 2.4) * 0.080;

          // lobby / shopfront glow at street level
          float shop = (1.0 - smoothstep(0.015, 0.10, height01)) * step(0.3, hash21(vec2(vRnd, 6.6)));
          col += mix(vec3(1.0, 0.56, 0.20), trim, 0.56) * shop * 0.16;

          // glass sheen: upper floors pick up sky + LED colour
          float glass = smoothstep(0.40, 1.0, height01);
          col += (vec3(0.010, 0.024, 0.056) + trim * 0.022) * glass * (0.45 + 0.55 * abs(n.x));

          // slow LED wash moving up landmark towers
          float wash = 0.5 + 0.5 * sin(height01 * 9.0 - uTime * 0.55 + vRnd * 30.0);
          col += mix(trim, uAccent, 0.30) * landmark * (0.026 + wash * 0.075);

          // LED edge trim on selected facades
          float edgeDist = min(vU, 1.0 - vU);
          float edgePick = step(0.56, hash21(vec2(vRnd, 2.0)));
          float edgeGlow = (1.0 - smoothstep(0.0, 0.022, edgeDist)) * edgePick;
          col += trim * edgeGlow * (0.22 + landmark * 0.30);

          // coloured crown cornice running along the top of the facade
          float cornice = smoothstep(0.92, 0.95, height01) * (1.0 - smoothstep(0.96, 1.0, height01));
          col += trim * cornice * step(0.35, hash21(vec2(vRnd, 15.5))) * 0.30;
        }

        float crown = smoothstep(0.955, 1.0, vLocalY);
        float crownPick = step(0.30, vRnd);
        vec3 crownCol = mix(vec3(1.0, 0.76, 0.40), trim, 0.80);
        col += crownCol * crown * crownPick * (abs(n.y) > 0.5 ? 0.045 : 0.21);
        col += trim * crown * step(0.76, vRnd) * (abs(n.y) > 0.5 ? 0.04 : 0.34);
        col += uCool * crown * 0.015;
        col += mix(trim, uCool, 0.25) * landmark * crown * 0.40;

        float dist = distance(cameraPosition, vWorld);
        col = mix(col, uFog, smoothstep(700.0, 2900.0, dist) * 0.70);

        // simple directional facade shading so the towers are not flat cutouts
        vec3 NL = normalize(vec3(-0.45, 0.12, 0.88));
        float facade = mix(0.72, 1.04, max(dot(n, NL), 0.0));
        col *= facade;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const city = new THREE.Mesh(cityGeometry, cityMaterial);
  city.frustumCulled = false;
  group.add(city);

  // add rooftop clutter so the skyline is not made of perfect prisms
  const roofGeometry = new THREE.BoxGeometry(1, 1, 1);
  const roofMaterial = new THREE.MeshStandardMaterial({
    color: 0x1e2b48,
    emissive: 0x0a1428,
    emissiveIntensity: 0.72,
    metalness: 0.35,
    roughness: 0.55,
  });
  const roofMesh = new THREE.InstancedMesh(roofGeometry, roofMaterial, roofs.length);
  const roofDummy = new THREE.Object3D();
  for (let i = 0; i < roofs.length; i++) {
    const [x, y, z, w, h, d] = roofs[i];
    roofDummy.position.set(x, y + h / 2, z);
    roofDummy.scale.set(w, h, d);
    roofDummy.rotation.set(0, 0, 0);
    roofDummy.updateMatrix();
    roofMesh.setMatrixAt(i, roofDummy.matrix);
  }
  roofMesh.instanceMatrix.needsUpdate = true;
  roofMesh.frustumCulled = false;
  group.add(roofMesh);

  const streetGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffa060,
    transparent: true,
    opacity: 0.06,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  streetGlow.position.set(0, 18, -260);
  streetGlow.scale.set(3400, 150, 1);
  group.add(streetGlow);

  const cbdGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x5278bc,
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  cbdGlow.position.set(-120, 90, -820);
  cbdGlow.scale.set(2600, 420, 1);
  group.add(cbdGlow);

  const beaconGeometry = new THREE.BufferGeometry();
  beaconGeometry.setAttribute('position', new THREE.Float32BufferAttribute(beacons, 3));
  const beaconMaterial = new THREE.PointsMaterial({
    color: 0xff3450,
    size: 5.5,
    map: glowTexture,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  group.add(new THREE.Points(beaconGeometry, beaconMaterial));

  // street-light grid: gives the skyline a lit ground plane and reads as roads
  const streetMinor = [];
  const streetMajor = [];
  const streetRandom = mulberry32(0x51ee7a1);
  for (let z = -250; z >= -1600; z -= 90) {
    const major = ((z + 250) / 90) % 4 === 0;
    for (let x = -1900; x <= 1900; x += 80) {
      if (Math.hypot(x, z) < 330) continue;
      if (Math.abs(x + 700) < 130 && z > 120) continue;
      const jx = (streetRandom() - 0.5) * 18;
      const jz = (streetRandom() - 0.5) * 18;
      const arr = major ? streetMajor : streetMinor;
      arr.push(x + jx, 1.4, z + jz);
    }
  }
  const addStreetLights = (positions, size, opacity, color) => {
    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    group.add(new THREE.Points(geometry, new THREE.PointsMaterial({
      color,
      size,
      map: glowTexture,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    })));
  };
  addStreetLights(streetMinor, 2.0, 0.34, 0xffb572);
  addStreetLights(streetMajor, 3.4, 0.58, 0xffd09a);

  /* ------------------------------------------------------------ city ground */

  // Street grid painted in the shader: gives the skyline a lit ground plane
  // instead of having towers rise out of a black void. Both the grid detail
  // and the plane itself fade into the EXACT sky colour along the view ray
  // (same formula as the sky dome), so the far edge of the ground is invisible
  // from any camera height and there is no second ground plane underneath to
  // z-fight with it.
  const groundUniforms = {
    uTime: time,
    uSkyTop: { value: new THREE.Color(0x020610) },
    uSkyMid: { value: new THREE.Color(0x0a1524) },
    uSkyHorizon: { value: new THREE.Color(0x1b2b40) },
    uSkyGlow: { value: new THREE.Color(0x4d2f20) },
  };
  const cityGround = new THREE.Mesh(
    new THREE.PlaneGeometry(14000, 14000),
    new THREE.ShaderMaterial({
      uniforms: groundUniforms,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 4,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSkyGlow;
        varying vec3 vWorld;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        void main() {
          vec2 p = vWorld.xz;
          vec2 cell = p / 110.0;
          vec2 f = abs(fract(cell) - 0.5);

          float streetX = 1.0 - smoothstep(0.0, 0.024, 0.5 - f.x);
          float streetZ = 1.0 - smoothstep(0.0, 0.024, 0.5 - f.y);
          float street = max(streetX, streetZ);

          vec2 majorCell = p / 440.0;
          vec2 mf = abs(fract(majorCell) - 0.5);
          float majorX = 1.0 - smoothstep(0.0, 0.02, 0.5 - mf.x);
          float majorZ = 1.0 - smoothstep(0.0, 0.02, 0.5 - mf.y);
          float major = max(majorX, majorZ);

          // Everything here is keyed to distance from the tower rather than
          // from the camera, so the city ground stays dark land with its street
          // grid even when the camera pulls far out or climbs high above it.
          float r = length(p);
          // kill fine grid detail before it can alias into moire stripes
          float detail = 1.0 - smoothstep(1800.0, 3400.0, r);

          float blockId = hash21(floor(cell) + 3.7);
          vec3 col = mix(vec3(0.0075, 0.0125, 0.0205),
            mix(vec3(0.006, 0.01, 0.017), vec3(0.011, 0.018, 0.029), blockId * 0.7), detail);

          // the grid belongs to the city on both banks; it fades at the river
          float northBankMask = smoothstep(280.0, 180.0, vWorld.z);
          float southBankMask = smoothstep(965.0, 1000.0, vWorld.z);
          float cityBand = max(northBankMask, southBankMask) * detail;
          vec3 sodium = vec3(1.0, 0.6, 0.28);
          col += sodium * street * 0.026 * cityBand;
          col += sodium * major * 0.075 * cityBand;

          // headlights / shop glow scattered along the avenues
          float dots = step(0.994, hash21(floor(p / 6.0) + floor(uTime * 0.15)));
          col += vec3(1.0, 0.78, 0.5) * dots * street * 0.16 * cityBand;

          // the river corridor and embankment strips are dark ground
          float bank = smoothstep(220.0, 300.0, vWorld.z) * (1.0 - smoothstep(940.0, 975.0, vWorld.z));
          col = mix(col, vec3(0.003, 0.005, 0.008), bank * 0.72);

          // paved plaza: concentric rings and radial joints instead of a black disc
          float plazaR = length(p);
          float plaza = 1.0 - smoothstep(300.0, 460.0, plazaR);
          float rings = smoothstep(0.8, 0.98, sin(plazaR * 0.24)) * 0.5;
          float spokes = smoothstep(0.94, 0.995, abs(sin(atan(p.y, p.x) * 24.0))) * 0.35;
          vec3 plazaCol = vec3(0.008, 0.011, 0.015);
          plazaCol += vec3(0.014, 0.011, 0.007) * (rings + spokes);
          plazaCol += vec3(0.038, 0.024, 0.013) * exp(-plazaR / 190.0);
          col = mix(col, plazaCol, plaza * 0.95 * detail);

          // fade into the exact sky colour for this view ray
          vec3 dir = normalize(vWorld - cameraPosition);
          float hSky = clamp(dir.y * 1.55, 0.0, 1.0);
          vec3 skyCol = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.4, hSky));
          skyCol = mix(skyCol, uSkyTop, smoothstep(0.28, 1.0, hSky));
          skyCol += uSkyGlow * pow(1.0 - hSky, 10.0) * 0.5;
          float lowGlow = clamp(1.0 - abs(dir.y) * 3.6, 0.0, 1.0);
          skyCol += vec3(0.05, 0.028, 0.02) * pow(lowGlow, 8.0);

          // the plane is 14000 wide (min radius 7000 at its edges): by the time
          // it reaches them it has already dissolved into the horizon sky
          float fade = smoothstep(4000.0, 6500.0, r);
          col = mix(col, skyCol, fade);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.set(0, 0.02, 0);
  group.add(cityGround);

  /* --------------------------------------------------------------- bridge */

  const bridge = new THREE.Group();
  bridge.position.set(-700, 0, 605);
  group.add(bridge);

  const bridgeMat = new THREE.MeshStandardMaterial({
    color: 0x060b13,
    metalness: 0.55,
    roughness: 0.55,
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(24, 3.4, 720), bridgeMat);
  deck.position.y = 22;
  bridge.add(deck);

  const pylonLeft = new THREE.Mesh(new THREE.BoxGeometry(4.4, 141, 5.6), bridgeMat);
  pylonLeft.position.set(-11.5, 91.5, 0);
  bridge.add(pylonLeft);

  const pylonRight = pylonLeft.clone();
  pylonRight.position.x = 11.5;
  bridge.add(pylonRight);

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(29, 4, 5.6), bridgeMat);
  topBar.position.y = 162;
  bridge.add(topBar);

  const midBar = new THREE.Mesh(new THREE.BoxGeometry(24, 2.4, 5.2), bridgeMat);
  midBar.position.y = 97;
  bridge.add(midBar);

  const bridgeLight = accentMaterial(0.05, false);
  const cablePositions = [];
  const edgePositions = [];
  for (const side of [-1, 1]) {
    const x = side * 11.5;
    for (let z = -335; z <= 335; z += 18) {
      cablePositions.push(x, 161, 0, x, 24.5, z);
    }
    edgePositions.push(x, 24.4, -356, x, 24.4, 356);
    edgePositions.push(x, 28, -355, x, 28, 355);
  }
  const cableGeometry = new THREE.BufferGeometry();
  cableGeometry.setAttribute('position', new THREE.Float32BufferAttribute(cablePositions, 3));
  bridge.add(new THREE.LineSegments(cableGeometry, bridgeLight));

  const edgeGeometry = new THREE.BufferGeometry();
  edgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
  bridge.add(new THREE.LineSegments(edgeGeometry, bridgeLight));

  const bridgeBeacon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xff3450,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  bridgeBeacon.position.set(0, 166.5, 0);
  bridgeBeacon.scale.set(22, 22, 1);
  bridge.add(bridgeBeacon);

  const cars = [];
  const carGeo = new THREE.BoxGeometry(1.4, 0.9, 3.4);
  const carMats = [
    new THREE.MeshBasicMaterial({ color: 0xffe1b0, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0xff6a78, toneMapped: false }),
  ];
  for (let i = 0; i < 16; i++) {
    const car = new THREE.Mesh(carGeo, carMats[i % 2]);
    car.position.set((random() - 0.5) * 15, 24.45, (random() - 0.5) * 660);
    car.userData.speed = (random() > 0.5 ? 1 : -1) * (9 + random() * 16);
    bridge.add(car);
    cars.push(car);
  }

  /* ---------------------------------------------------------------- boats */

  const boats = [];
  const boatGlow = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xffc07a,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const cabinMat = new THREE.MeshBasicMaterial({
    color: 0xffd7a2,
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
  });
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x050a12,
    metalness: 0.55,
    roughness: 0.6,
  });

  for (let i = 0; i < 5; i++) {
    const boat = new THREE.Group();

    const hull = new THREE.Mesh(new THREE.BoxGeometry(26, 3.6, 7.4), hullMat);
    hull.position.y = 1.4;
    boat.add(hull);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(13, 3.2, 5.6), cabinMat);
    cabin.position.set(-1, 4.4, 0);
    boat.add(cabin);

    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(12.4, 0.5, 5.7),
      new THREE.MeshBasicMaterial({ color: 0xfff0cf, toneMapped: false })
    );
    strip.position.set(-1, 5.1, 0);
    boat.add(strip);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 3.2, 5),
      new THREE.MeshBasicMaterial({ color: 0xfff3da, toneMapped: false })
    );
    mast.position.set(4.2, 5.8, 0);
    boat.add(mast);

    const glow = new THREE.Sprite(boatGlow);
    glow.scale.set(52, 18, 1);
    glow.position.y = 0.6;
    boat.add(glow);

    if (i === 0) {
      boat.position.set(-30, 0.2, 430);
    } else {
      boat.position.set((random() - 0.5) * 1500, 0.2, 320 + random() * 540);
    }
    boat.userData.speed = (random() > 0.5 ? 1 : -1) * (4 + random() * 8);
    group.add(boat);
    boats.push(boat);
  }

  /* --------------------------------------------------------------- update */

  function update(dt, elapsed) {
    time.value = elapsed;
    cityMaterial.uniforms.uAccent.value.copy(theme.accent);
    for (const material of accentMaterials) {
      material.color.copy(theme.accent);
    }

    for (const car of cars) {
      car.position.z += car.userData.speed * dt;
      if (car.position.z > 350) car.position.z = -355;
      if (car.position.z < -355) car.position.z = 350;
    }

    for (const boat of boats) {
      boat.position.x += boat.userData.speed * dt;
      if (boat.position.x > 1500) boat.position.x = -1500;
      if (boat.position.x < -1500) boat.position.x = 1500;
    }

    const blink = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 2.1), 5);
    bridgeBeacon.material.opacity = 0.18 + 0.8 * blink;
    const s = 16 + 12 * blink;
    bridgeBeacon.scale.set(s, s, 1);
  }

  return { group, update };
}
