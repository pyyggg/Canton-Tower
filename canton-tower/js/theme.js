import * as THREE from 'three';

// LED palettes are hue ranges so the facade can sweep through vivid, saturated
// show colours (like the real tower's LED strips) instead of a dull 3-colour blend.
//   hueStart / hueSpan : hue window (turns) the flow cycles through; 1.0 = full rainbow
//   sat / val          : HSV saturation and value applied to the LED strips
//   white              : warm-white highlight mixed into the bright end of the ramp
export const THEMES = {
  neon: {
    label: '霓虹',
    colors: ['#ff2d95', '#5b5bff', '#19e0ff'],
    accent: '#ff5aa8',
    hueStart: 0.9,
    hueSpan: 1.0,
    sat: 0.96,
    val: 1.0,
    white: 0.0,
  },
  aurora: {
    label: '极光',
    colors: ['#22ffb0', '#2bc8ff', '#7a5cff'],
    accent: '#5ff0d0',
    hueStart: 0.33,
    hueSpan: 0.52,
    sat: 0.9,
    val: 1.0,
    white: 0.05,
  },
  gold: {
    label: '鎏金',
    colors: ['#ffb347', '#ff7a3d', '#ffe2a0'],
    accent: '#ffc46b',
    hueStart: 1.02,
    hueSpan: 0.085,
    sat: 0.93,
    val: 1.0,
    white: 0.12,
  },
};

export class Theme {
  constructor(name = 'neon') {
    this.name = THEMES[name] ? name : 'neon';
    const set = THEMES[this.name];
    this.targetColors = set.colors.map((hex) => new THREE.Color(hex));
    this.colors = this.targetColors.map((c) => c.clone());
    this.targetAccent = new THREE.Color(set.accent);
    this.accent = this.targetAccent.clone();
    this.targetLed = {
      hueStart: set.hueStart,
      hueSpan: set.hueSpan,
      sat: set.sat,
      val: set.val,
      white: set.white,
    };
    this.led = { ...this.targetLed };
    this.hueStart = this.led.hueStart;
    this.hueSpan = this.led.hueSpan;
    this.sat = this.led.sat;
    this.val = this.led.val;
    this.white = this.led.white;
  }

  set(name) {
    if (!THEMES[name] || name === this.name) return;
    this.name = name;
    const set = THEMES[name];
    this.targetColors = set.colors.map((hex) => new THREE.Color(hex));
    this.targetAccent = new THREE.Color(set.accent);
    this.targetLed = {
      hueStart: set.hueStart,
      hueSpan: set.hueSpan,
      sat: set.sat,
      val: set.val,
      white: set.white,
    };
  }

  get accentHex() {
    return THEMES[this.name].accent;
  }

  update(dt) {
    const k = 1 - Math.exp(-3.4 * Math.min(dt, 0.1));
    for (let i = 0; i < this.colors.length; i++) {
      this.colors[i].lerp(this.targetColors[i], k);
    }
    this.accent.lerp(this.targetAccent, k);
    for (const key of Object.keys(this.led)) {
      this.led[key] += (this.targetLed[key] - this.led[key]) * k;
    }
    this.hueStart = this.led.hueStart;
    this.hueSpan = this.led.hueSpan;
    this.sat = this.led.sat;
    this.val = this.led.val;
    this.white = this.led.white;
  }

  dispose() {}
}
