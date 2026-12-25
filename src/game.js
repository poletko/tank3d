import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as LOOK from './look.js';
import { keySetup } from './keys.js';
import './pads.js';
import { makeTouch } from './touch.js';
const BUILD = 'v4.0.1';

/* =====================================================================
   Helpers
   ===================================================================== */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const approach = (v, t, s) => v < t ? Math.min(t, v + s) : Math.max(t, v - s);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const lerpA = (a, b, k) => a + wrap(b - a) * k;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

class Perlin {
  constructor(rng) {
    const p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512); for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
  }
  g(h, x, y) { switch (h & 7) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x; case 5: return -x; case 6: return y; default: return -y; } }
  noise(x, y) {
    let X = Math.floor(x), Y = Math.floor(y); x -= X; y -= Y; X &= 255; Y &= 255;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10);
    const p = this.p, a = p[X] + Y, b = p[X + 1] + Y;
    return lerp(lerp(this.g(p[a], x, y), this.g(p[b], x - 1, y), u), lerp(this.g(p[a + 1], x, y - 1), this.g(p[b + 1], x - 1, y - 1), u), v);
  }
  fbm(x, y, o = 4) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * this.noise(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= .5; f *= 2.03; } return s / n; }
}

/* =====================================================================
   Constants
   ===================================================================== */
// V3.1: the size of the map is chosen in the menu. map: half size (m), cell: size of a ground square, fog: how much of the theme's fog
const SIZES = { small: { map: 200, cell: 2, fog: 1, label: '400 m' }, medium: { map: 600, cell: 2, fog: .62, label: '1.2 km' }, large: { map: 1500, cell: 3, fog: .42, label: '3 km' }, huge: { map: 5000, cell: 4, fog: .36, label: '10 km' } };
let MAP = 200, ARENA = 172, SEG = 200, CELL = 2, BIG = false, HUGE = false, sizeOn = 'small';
const GC = 16; let GN = 25;            // squares of the obstacle grid
function setSize(name) { const S = SIZES[name] || SIZES.small; sizeOn = SIZES[name] ? name : 'small'; MAP = S.map; ARENA = MAP - 28; CELL = S.cell; SEG = 2 * MAP / CELL; BIG = MAP > 200; HUGE = MAP > 2000; GN = Math.ceil(2 * MAP / GC); }
const WATER_Y = -1.6;
const GRAV = 22;            // shell gravity (arcade)
const SHELL_SPEED = 118;
const RELOAD = 2.3;
const MAX_FWD = 13, MAX_REV = 6;
const HIT_HALF = { x: 1.95, y: 2.7, z: 3.5 };

const COLORS = [
  { name: 'RED',    hex: 0xb8432f, css: '#ff6a52' },
  { name: 'BLUE',   hex: 0x3166b8, css: '#62a6ff' },
  { name: 'GREEN',  hex: 0x5a8a2e, css: '#8be35e' },
  { name: 'GOLD',   hex: 0xc99a2a, css: '#ffd34d' },
  { name: 'VIOLET', hex: 0x7a46a8, css: '#c993ff' },
  { name: 'STEEL',  hex: 0x7d8a93, css: '#d9e4ec' },
  { name: 'ORANGE', hex: 0xc0661c, css: '#ffa04d' },
  { name: 'TEAL',   hex: 0x2a8a84, css: '#5ee3d9' },
];

/* =====================================================================
   Renderer / scene / sky
   ===================================================================== */
const QS = new URLSearchParams(location.search);
const STORE = 'ironclad.v4.settings';
// what was set in V3 is taken over once
try { for (const [a, b] of [['ironclad.v3.settings', STORE], ['ironclad.pad', 'ironclad.v4.pad'], ['ironclad.keys', 'ironclad.v4.keys']]) if (!localStorage.getItem(b) && localStorage.getItem(a)) localStorage.setItem(b, localStorage.getItem(a));
  const old = (k, f) => { const s = JSON.parse(localStorage.getItem(k) || 'null'); if (s?.map && f(s.map)) localStorage.setItem(k, JSON.stringify(s)); }, free = (m, v) => !Object.values(m).some(l => Array.isArray(l) && l.includes(v));      // V4.0.0 had fewer ways to open the map
  old('ironclad.v4.pad', m => String(m.map) === '8,17' && free(m, 11) && (m.map = [11, 8, 17]));
  old('ironclad.v4.keys', m => ['kb1', 'kbm'].filter(k => m[k] && String(m[k].map) === 'KeyT' && free(m[k], 'KeyM') && (m[k].map = ['KeyT', 'KeyM'])).length);
} catch (e) { /* blocked */ }
// Quality presets. Resolution additionally adapts automatically to keep the frame rate up.
const QUALITY = {
  low:    { dprMax: 1, shadow: 1024, soft: false, grass: .3,  grassDist: 70,  lights: false, terrainShadow: false, shadowEvery: 2 },
  medium: { dprMax: 1.25, shadow: 2048, soft: true,  grass: .65, grassDist: 110, lights: true,  terrainShadow: false, shadowEvery: 2 },
  high:   { dprMax: 1.5, shadow: 4096, soft: true,  grass: 1,   grassDist: 140, lights: true,  terrainShadow: true,  shadowEvery: 1 },
};
let qName = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}').quality; } catch (e) { return null; } })() || 'medium';
if (QUALITY[QS.get('q')]) qName = QS.get('q');
let Q = QUALITY[qName] || QUALITY.medium;
const LOWQ = qName === 'low';
const DEV_DPR = window.devicePixelRatio || 1;
let DPR = Math.min(DEV_DPR, Q.dprMax);
const glCanvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: qName !== 'low', powerPreference: 'high-performance' });

renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
// ---- V2: sky, sun and fog come from the theme (look.js)
let TH = LOOK.THEMES.summer, skyMesh = null, groundTex = null;
const FOG_RGB = [0, 0, 0], sunDir = new THREE.Vector3();
scene.fog = new THREE.FogExp2(0xffffff, .0024);
const sunLight = new THREE.DirectionalLight(0xffffff, 3), hemiLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(Q.shadow, Q.shadow);
{ const c = sunLight.shadow.camera; c.left = -250; c.right = 250; c.top = 250; c.bottom = -250; c.near = 1; c.far = 760; }
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.08;
scene.add(sunLight, sunLight.target, hemiLight);
const disposeMesh = m => { m.geometry.dispose(); m.material.dispose(); };
// V4: at night every view has the search lights of its own tank and of the two nearest ones
const beams = Array.from({ length: LOWQ ? 2 : 3 }, () => new THREE.SpotLight(0xffeccb, 0, 190, .5, .6, 1.05));
function aimBeams(cam) {
  if (!TH.night) return; const own = cam.userData.tank, l = tanks.filter(t => t.alive && !t.out).sort((a, b) => (b === own) - (a === own) || a.pos.distanceTo(cam.position) - b.pos.distanceTo(cam.position));
  beams.forEach((b, i) => { const t = l[i]; b.intensity = t && t.pos.distanceTo(cam.position) < 420 ? 330 : 0; if (!b.intensity) return; const a = t.yaw + t.turretYaw, s = Math.sin(a), c = Math.cos(a); b.position.set(t.pos.x + s * 6, t.pos.y + 3, t.pos.z + c * 6); b.target.position.set(t.pos.x + s * 42, t.pos.y + 1.2 + Math.sin(t.fwdPitch || 0) * 40, t.pos.z + c * 42); b.updateMatrixWorld(); b.target.updateMatrixWorld(); });
}
let themeOn = null;
const setFog = d => { scene.fog.density = d; if (typeof smokeP !== 'undefined') smokeP.mat.uniforms.uFogDensity.value = glowP.mat.uniforms.uFogDensity.value = d; };
// big maps: the shadow picture covers only the ground in front of the tank that is being drawn, and moves in whole pixels
const _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _sc = new THREE.Vector3();
function sunBox(half) { const c = sunLight.shadow.camera; if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); } }
function aimSun(cam, zoom) {
  if (!BIG) { sunBox(250); sunLight.target.position.set(0, 0, 0); }
  else {
    const half = 165; sunBox(half); _sc.set(0, 0, -1).applyQuaternion(cam.quaternion); const l = Math.hypot(_sc.x, _sc.z) || 1, d = cam.isPerspectiveCamera ? half * .7 * zoom : 0;
    const x = cam.position.x + _sc.x / l * d, z = cam.position.z + _sc.z / l * d; _sc.set(x, groundAt(x, z), z);
    _sr.set(0, 1, 0).cross(sunDir).normalize(); _su.copy(sunDir).cross(_sr); const px = 2 * half / Q.shadow, a = _sc.dot(_sr), b = _sc.dot(_su);
    sunLight.target.position.copy(_sc).addScaledVector(_sr, Math.round(a / px) * px - a).addScaledVector(_su, Math.round(b / px) * px - b);
  }
  sunLight.position.copy(sunLight.target.position).addScaledVector(sunDir, 320); sunLight.target.updateMatrixWorld(); sunLight.updateMatrixWorld();
}
let weatherOn = 'clear';
function applyTheme(name, weather = 'clear') {
  if (themeOn === name + weather) return; themeOn = name + weather; weatherOn = weather;
  TH = LOOK.withWeather(LOOK.THEMES[name] || LOOK.THEMES.summer, name, weather);
  for (const b of beams) if (TH.night) scene.add(b, b.target); else scene.remove(b, b.target);
  mapAll = null;
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - TH.sun[0]), THREE.MathUtils.degToRad(TH.sun[1]));
  if (skyMesh) { scene.remove(skyMesh); disposeMesh(skyMesh); }
  skyMesh = LOOK.makeSky(TH, sunDir, false); scene.add(skyMesh);
  const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), sk = LOOK.makeSky(TH, sunDir, true); es.add(sk);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2).translate(0, -2, 0), new THREE.MeshBasicMaterial({ color: TH.hemi[1] })); es.add(floor);
  scene.environment?.dispose(); renderer.toneMapping = THREE.NoToneMapping;
  scene.environment = pm.fromScene(es, 0.02, 0.1, 1000).texture;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; pm.dispose(); disposeMesh(sk); disposeMesh(floor);
  renderer.toneMappingExposure = TH.exposure;
  sunLight.color.set(TH.sunColor); sunLight.intensity = TH.sunI; sunLight.position.copy(sunDir).multiplyScalar(320);
  hemiLight.color.set(TH.hemi[0]); hemiLight.groundColor.set(TH.hemi[1]); hemiLight.intensity = TH.hemi[2];
  scene.fog.color.set(TH.fog); setFog(TH.fogDensity);
  FOG_RGB.splice(0, 3, (TH.fog >> 16 & 255) / 255, (TH.fog >> 8 & 255) / 255, (TH.fog & 255) / 255);
  if (typeof smokeP !== 'undefined') for (const p of [smokeP, glowP]) { p.mat.uniforms.uFogColor.value.set(...FOG_RGB); p.mat.uniforms.uLight.value = p === smokeP ? TH.light ?? 1 : 1; }
  groundTex?.forEach(t => t.dispose()); groundTex = LOOK.groundTextures(TH, MAX_ANISO);
  LOOK.U.uSnow.value = TH.snow || 0; wallMat.color.setRGB(...(TH.wall || [1.45, 1.45, 1.45]));
  marks.mat.uniforms.uC.value.set(...(TH.track || [.2, .15, .09, .5]));
  if (airMesh) { scene.remove(airMesh); disposeMesh(airMesh); airMesh = null; }
  if (TH.air) { airMesh = LOOK.airPoints(TH.air); scene.add(airMesh); }
  rockMat?.dispose(); rockMat = LOOK.stoneMaterial(groundTex[2], TH);
}
let rockMat = null, airMesh = null;

const flashLights = [];
for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffa850, 0, 45, 2); l.userData.t = 0; scene.add(l); flashLights.push(l); }
function lightFlash(p, intensity, dur) {
  if (!Q.lights) return;
  let best = flashLights[0]; for (const l of flashLights) if (l.userData.t < best.userData.t) best = l;
  best.position.copy(p); best.userData.peak = intensity; best.userData.dur = dur; best.userData.t = dur; best.intensity = intensity;
}

/* =====================================================================
   Procedural textures
   ===================================================================== */
function canvasTex(w, h, draw, { srgb = true, repeat = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = MAX_ANISO;
  return t;
}
function speckle(g, w, h, amt) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0);
}
function wrapCircle(g, w, h, x, y, r) {
  for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
    const cx = x + ox * w, cy = y + oy * h;
    if (cx + r < 0 || cx - r > w || cy + r < 0 || cy - r > h) continue;
    g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  }
}
const detailTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    const v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * .07})`;
    wrapCircle(g, w, h, Math.random() * w, Math.random() * h, rand(3, 26));
  }
  speckle(g, w, h, 46);
});
const brickTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#7d7468'; g.fillRect(0, 0, w, h);
  const rows = 16, bw = 32, bh = h / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let c = -1; c < w / bw + 1; c++) {
      const t = Math.random(); const base = t < .6 ? [150, 92, 70] : t < .85 ? [128, 84, 66] : [160, 140, 118];
      const k = rand(.75, 1.1);
      g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
      g.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(30,25,20,${Math.random() * .16})`; wrapCircle(g, w, h, Math.random() * w, Math.random() * h, rand(6, 34)); }
  speckle(g, w, h, 34);
});
const trackTex = canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = '#1d1c1a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) {
    const x = i * 32;
    g.fillStyle = '#4a4741'; g.fillRect(x + 3, 2, 26, h - 4);
    g.fillStyle = '#6b665c'; g.fillRect(x + 11, 2, 8, h - 4);
    g.fillStyle = '#2a2825'; g.fillRect(x + 3, h / 2 - 3, 26, 6);
    g.fillStyle = '#8a8478'; g.fillRect(x + 12, 4, 6, 3); g.fillRect(x + 12, h - 7, 6, 3);
  }
  speckle(g, w, h, 30);
});
const softTex = canvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.75)');
  gr.addColorStop(.6, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, { srgb: false, repeat: false });
const smokeTex = canvasTex(128, 128, (g, w, h) => {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * TAU, r = Math.random() * 26, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = rand(18, 34);
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    const v = rand(200, 255) | 0;
    gr.addColorStop(0, `rgba(${v},${v},${v},.34)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
}, { srgb: false, repeat: false });
const scorchTex = canvasTex(128, 128, (g, w, h) => {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * TAU, r = Math.random() * 20, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = rand(22, 48);
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(12,10,8,.55)'); gr.addColorStop(.6, 'rgba(20,16,12,.25)'); gr.addColorStop(1, 'rgba(20,16,12,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
}, { repeat: false });
function camoTexture(hex) {
  const base = new THREE.Color(hex);
  const dark = base.clone().multiplyScalar(.52), light = base.clone().lerp(new THREE.Color(0xb8ad8c), .45);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, w, h);
    for (const [col, n] of [[light, 9], [dark, 11]]) {
      g.fillStyle = '#' + col.getHexString();
      for (let i = 0; i < n; i++) {
        let x = Math.random() * w, y = Math.random() * h;
        for (let k = 0; k < 14; k++) { wrapCircle(g, w, h, x, y, rand(8, 18)); x += rand(-14, 14); y += rand(-14, 14); }
      }
    }
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) { const y = Math.random() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,48,32,${Math.random() * .12})`; wrapCircle(g, w, h, Math.random() * w, Math.random() * h, rand(4, 22)); }
    speckle(g, w, h, 28);
  });
}
function crateTex(symbol, col) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#4b4a3a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2a2a20'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = col; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(symbol, w / 2, h / 2 + 4);
    speckle(g, w, h, 20);
  }, { repeat: false });
}

/* =====================================================================
   Particle system (GPU points, per-viewport size scaling)
   ===================================================================== */
const PVERT = `
attribute vec4 aColor; attribute float aSize; attribute float aAngle;
uniform float uScale;
varying vec4 vColor; varying float vAngle; varying float vDepth;
void main(){
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(0.2, -mv.z);
  gl_PointSize = aSize * uScale / d;
  vColor = aColor; vAngle = aAngle; vDepth = d;
}`;
const PFRAG = `
uniform sampler2D uMap; uniform vec3 uFogColor; uniform float uFogDensity; uniform float uLight;
varying vec4 vColor; varying float vAngle; varying float vDepth;
void main(){
  vec2 p = gl_PointCoord - 0.5; float s = sin(vAngle), c = cos(vAngle);
  p = vec2(c*p.x - s*p.y, s*p.x + c*p.y) + 0.5;
  vec4 t = texture2D(uMap, p);
  float f = 1.0 - exp(-uFogDensity*uFogDensity*vDepth*vDepth);
#ifdef ADDITIVE
  gl_FragColor = vec4(vColor.rgb * t.rgb * vColor.a * t.a * (1.0 - f), 1.0);
#else
  gl_FragColor = vec4(mix(vColor.rgb * t.rgb * uLight, uFogColor, f), vColor.a * t.a);
#endif
}`;
class Particles {
  constructor(max, tex, additive) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max); this.ang = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 4); this.c1 = new Float32Array(max * 4);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.spin = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAng = new THREE.BufferAttribute(this.ang, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aColor', this.aCol); g.setAttribute('aSize', this.aSize); g.setAttribute('aAngle', this.aAng);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      defines: additive ? { ADDITIVE: 1 } : {},
      uniforms: { uMap: { value: tex }, uScale: { value: 500 }, uFogColor: { value: new THREE.Vector3(...FOG_RGB) }, uFogDensity: { value: .0024 }, uLight: { value: 1 } },
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, r1, g1, b1, a1, drag = 0, grav = 0, spin = 0) {
    if (this.n >= this.max) return;
    const i = this.n++, i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.life[i] = this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.size[i] = s0;
    this.c0[i4] = r; this.c0[i4 + 1] = g; this.c0[i4 + 2] = b; this.c0[i4 + 3] = a;
    this.c1[i4] = r1; this.c1[i4 + 1] = g1; this.c1[i4 + 2] = b1; this.c1[i4 + 3] = a1;
    this.col[i4] = r; this.col[i4 + 1] = g; this.col[i4 + 2] = b; this.col[i4 + 3] = a;
    this.drag[i] = drag; this.grav[i] = grav; this.spin[i] = spin || rand(-1, 1); this.ang[i] = Math.random() * TAU;
  }
  copy(d, s) {
    const d3 = d * 3, s3 = s * 3, d4 = d * 4, s4 = s * 4;
    for (let k = 0; k < 3; k++) { this.pos[d3 + k] = this.pos[s3 + k]; this.vel[d3 + k] = this.vel[s3 + k]; }
    for (let k = 0; k < 4; k++) { this.col[d4 + k] = this.col[s4 + k]; this.c0[d4 + k] = this.c0[s4 + k]; this.c1[d4 + k] = this.c1[s4 + k]; }
    this.life[d] = this.life[s]; this.maxLife[d] = this.maxLife[s]; this.s0[d] = this.s0[s]; this.s1[d] = this.s1[s];
    this.size[d] = this.size[s]; this.ang[d] = this.ang[s]; this.drag[d] = this.drag[s]; this.grav[d] = this.grav[s]; this.spin[d] = this.spin[s];
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.n--; if (i !== this.n) this.copy(i, this.n); i--; continue; }
      const i3 = i * 3, i4 = i * 4, t = 1 - this.life[i] / this.maxLife[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const te = 1 - (1 - t) * (1 - t);
      this.size[i] = lerp(this.s0[i], this.s1[i], te);
      for (let k = 0; k < 4; k++) this.col[i4 + k] = lerp(this.c0[i4 + k], this.c1[i4 + k], t);
      this.ang[i] += this.spin[i] * dt;
    }
    this.points.geometry.setDrawRange(0, this.n);
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = this.aAng.needsUpdate = true;
  }
  clear() { this.n = 0; }
}
const smokeP = new Particles(6000, smokeTex, false);
const glowP = new Particles(5000, softTex, true);

/* =====================================================================
   Audio (synthesised)
   ===================================================================== */
const Sfx = {
  ctx: null, master: null, noise: null,
  volume: 1, hush: false,
  init() { this.make(); this.ctx?.resume(); },
  level() { if (this.ctx) this.master.gain.setTargetAtTime(this.hush ? 0 : .75 * this.volume, this.ctx.currentTime, .03); },
  make() {
    if (this.ctx) return;
    try {
      const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
      this.master = c.createGain(); this.master.gain.value = this.hush ? 0 : .75 * this.volume;
      this.master.connect(comp).connect(c.destination);
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + .02 * w) / 1.02; d[i] = w * .6 + b * 3; }
      this.noise = buf;
    } catch (e) { this.ctx = null; }
  },
  noiseHit({ dur, type = 'lowpass', f0, f1, q = 1, vol, pan = 0, attack = .004, delay = 0 }) {
    const c = this.ctx; if (!c || vol < .01) return; const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    s.connect(f).connect(g).connect(p).connect(this.master); s.start(t, Math.random() * 1.2); s.stop(t + dur + .05);
  },
  tone({ type = 'sine', f0, f1, dur, vol, pan = 0, attack = .004, delay = 0 }) {
    const c = this.ctx; if (!c || vol < .01) return; const t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1 ?? f0), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
    o.connect(g).connect(p).connect(this.master); o.start(t); o.stop(t + dur + .05);
  },
  // volume/pan for a world-space event as heard by the human crews
  spatial(pos, owner) {
    let best = 0, pan = 0;
    for (const h of humans) {
      const d = h === owner ? 0 : h.cam.position.distanceTo(pos);
      const v = 1 / (1 + d / 35);
      if (v > best) { best = v; pan = h.viewPan; }
    }
    return [best, pan];
  },
  // V4: rain, or the wind of a storm, as long as the match lasts
  weather(kind) {
    if (this.wx) { const w = this.wx; this.wx = null; try { w.g.gain.setTargetAtTime(0, this.ctx.currentTime, .3); w.s.stop(this.ctx.currentTime + 1.5); } catch (e) { /* stopped already */ } }
    const c = this.ctx; if (!c || !kind) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true;
    f.type = kind === 'rain' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'rain' ? 1900 : 420; f.Q.value = kind === 'rain' ? .4 : .9; g.gain.value = 0; g.gain.setTargetAtTime(kind === 'rain' ? .022 : .06, c.currentTime, 1.2);
    s.connect(f).connect(g).connect(this.master); s.start(); this.wx = { s, g };
  },
  shot(pos, owner) {
    const [v, pan] = this.spatial(pos, owner);
    this.noiseHit({ dur: .55, f0: 4200, f1: 260, vol: .9 * v, pan });
    this.noiseHit({ dur: .09, type: 'highpass', f0: 2500, f1: 1500, vol: .5 * v, pan });
    this.tone({ f0: 130, f1: 38, dur: .4, vol: .9 * v, pan });
  },
  boom(pos, big = 1, owner) {
    const [v, pan] = this.spatial(pos, owner);
    const d = Math.min(.35, (1 - v) * .4);
    this.noiseHit({ dur: 1.1 + big * .6, f0: 1600, f1: 70, vol: Math.min(1, .75 * v * big), pan, delay: d });
    this.tone({ f0: 90, f1: 26, dur: .7 + big * .3, vol: Math.min(1, .8 * v * big), pan, delay: d });
  },
  clank(pos, owner) {
    const [v, pan] = this.spatial(pos, owner);
    this.tone({ type: 'square', f0: 820, f1: 610, dur: .18, vol: .12 * v, pan });
    this.tone({ type: 'triangle', f0: 1510, f1: 1380, dur: .35, vol: .2 * v, pan });
    this.noiseHit({ dur: .15, type: 'bandpass', f0: 3000, f1: 1800, q: 2, vol: .5 * v, pan });
  },
  splash(pos) { const [v, pan] = this.spatial(pos); this.noiseHit({ dur: .8, type: 'bandpass', f0: 900, f1: 300, q: .7, vol: .6 * v, pan }); },
  crack(pos) { const [v, pan] = this.spatial(pos); this.noiseHit({ dur: .5, type: 'bandpass', f0: 600, f1: 150, q: 1.5, vol: .5 * v, pan }); },
  ui(pan = 0, up = true) { this.tone({ type: 'triangle', f0: up ? 520 : 780, f1: up ? 1040 : 520, dur: .18, vol: .25, pan }); this.tone({ type: 'triangle', f0: up ? 780 : 520, f1: up ? 1560 : 390, dur: .2, vol: .2, pan, delay: .09 }); },
  reloadClick(pan) { this.tone({ type: 'square', f0: 2200, f1: 1800, dur: .04, vol: .06, pan }); this.tone({ type: 'square', f0: 1400, f1: 1200, dur: .05, vol: .06, pan, delay: .06 }); },
  engine(pan) {
    const c = this.ctx; if (!c) return null;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 34;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 17;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 3;
    const g = c.createGain(); g.gain.value = 0;
    const p = c.createStereoPanner(); p.pan.value = pan;
    o1.connect(f); o2.connect(f); f.connect(g).connect(p).connect(this.master); o1.start(); o2.start();
    return {
      set(speed, thr, alive) {
        const t = c.currentTime, s = Math.abs(speed);
        o1.frequency.setTargetAtTime(32 + s * 3.2 + Math.abs(thr) * 9, t, .15); o2.frequency.setTargetAtTime(16 + s * 1.6 + Math.abs(thr) * 4, t, .15);
        f.frequency.setTargetAtTime(200 + s * 30 + Math.abs(thr) * 160, t, .15);
        g.gain.setTargetAtTime(alive ? .05 + Math.abs(thr) * .03 : 0, t, .2);
      },
      stop() { g.gain.setTargetAtTime(0, c.currentTime, .1); setTimeout(() => { o1.stop(); o2.stop(); }, 400); }
    };
  }
};

window.tankAudio = () => { Sfx.make(); return Sfx.ctx; };      // music.js plays through the same sound system

/* =====================================================================
   World: terrain, water, scenery, obstacles
   ===================================================================== */
const world = new THREE.Group(); scene.add(world);
let noise = new Perlin(mulberry32(1));
let H = null;
let obstacles = [], trees = [], barrels = [], spawns = [], pickups = [], fallingTrees = [], decals = [];
let ground = [], backdropMesh = null, cullables = [], worldSeed = 0;
let grid = [];
const marks = new LOOK.TrackMarks(scene, (x, z) => groundAt(x, z));

function heightFn(x, z) {
  let h = noise.fbm(x * .0062 + 3.1, z * .0062 - 7.7, 5) * 34;
  h += 2.2 - Math.abs(noise.noise(x * .02 + 40, z * .02)) * 4.4;
  if (TH.dunes) h = h * .8 + (1 - Math.abs(noise.noise(x * .017 + z * .008, z * .021))) ** 2 * 5 - 1.4;
  if (BIG) h += noise.fbm(x * .0012 + 60, z * .0012 - 31, 2) * 34 + 5;      // wide hills and valleys
  if (HUGE) h += noise.fbm(x * .0004 - 12, z * .0004 + 44, 2) * 46 + 3;
  const d = Math.max(Math.abs(x), Math.abs(z));
  const e = Math.max(0, d - (ARENA - 20)) / (MAP - ARENA + 20);
  h += e * e * 42;
  return Math.max(h, WATER_Y - 1.4);
}
function groundAt(x, z) {
  const fx = clamp((x + MAP) / CELL, 0, SEG - .0001), fz = clamp((z + MAP) / CELL, 0, SEG - .0001);
  const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, N = SEG + 1, i = iz * N + ix;
  const g = lerp(lerp(H[i], H[i + 1], tx), lerp(H[i + N], H[i + N + 1], tx), tz);
  return decks.length && deckFlag[clamp(Math.floor((z + MAP) / GC), 0, GN - 1) * GN + clamp(Math.floor((x + MAP) / GC), 0, GN - 1)] ? Math.max(g, deckAt(x, z)) : g;
}
// V4: bridges. What drives over one stands on the deck
let decks = [], deckFlag = new Uint8Array(0);
function deckAt(x, z) {
  for (const d of decks) { const dx = x - d.x, dz = z - d.z, l = dx * d.dx + dz * d.dz, s = Math.abs(dx * d.dz - dz * d.dx); if (l > -.5 && l < d.L + .5 && s < d.hw + .2) return lerp(d.h0, d.h1, clamp(l / d.L, 0, 1)); }
  return -1e9;
}
function groundNormal(x, z, out) {
  return out.set(groundAt(x - 1, z) - groundAt(x + 1, z), 2, groundAt(x, z - 1) - groundAt(x, z + 1)).normalize();
}
const srgb = hex => new THREE.Color(hex);

function gridAdd(o) {
  const r = o.r + .5;
  const x0 = clamp(Math.floor((o.x - r + MAP) / GC), 0, GN - 1), x1 = clamp(Math.floor((o.x + r + MAP) / GC), 0, GN - 1);
  const z0 = clamp(Math.floor((o.z - r + MAP) / GC), 0, GN - 1), z1 = clamp(Math.floor((o.z + r + MAP) / GC), 0, GN - 1);
  for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) (grid[iz * GN + ix] ||= []).push(o);
  obstacles.push(o);
}
let qStamp = 0; const NONE = [];
const _qb = [];
function gridQuery(x, z, r, out = _qb) {
  qStamp++; out.length = 0;
  const x0 = clamp(Math.floor((x - r + MAP) / GC), 0, GN - 1), x1 = clamp(Math.floor((x + r + MAP) / GC), 0, GN - 1);
  const z0 = clamp(Math.floor((z - r + MAP) / GC), 0, GN - 1), z1 = clamp(Math.floor((z + r + MAP) / GC), 0, GN - 1);
  for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) for (const o of grid[iz * GN + ix] || NONE) if (o._q !== qStamp) { o._q = qStamp; out.push(o); }
  return out;
}
// does point hit obstacle o (shell collision)
function obstacleHit(o, x, y, z) {
  const dx = x - o.x, dz = z - o.z;
  switch (o.type) {
    case 'tree': {
      if (!o.alive) return false;
      const t = (y - o.y) / o.s; if (t < -.3 || t > 8.4) return false;
      let rad = .36;
      if (o.kind === 'spruce') { if (t > 1.5) rad = 2.3 * Math.max(0, 1 - (t - 1.5) / 7); }
      else if (o.kind === 'oak') { if (t > 2.9) rad = 2.4 * Math.sqrt(Math.max(0, 1 - ((t - 5) / 2.7) ** 2)); }
      else if (o.kind === 'birch') { if (t > 3) rad = 1.6 * Math.sqrt(Math.max(0, 1 - ((t - 5.3) / 2.6) ** 2)); }
      else if (o.kind === 'cactus') { if (t < 5) rad = t > 2 ? .9 : .5; else return false; }
      rad *= o.s;
      return dx * dx + dz * dz < rad * rad;
    }
    case 'rock': { const dy = y - o.y; return dx * dx + dy * dy + dz * dz < o.r * o.r; }
    case 'wall': {
      if (y < o.y0 || y > o.y1) return false;
      const lx = dx * o.c - dz * o.sn, lz = dx * o.sn + dz * o.c;
      return Math.abs(lx) < o.hw && Math.abs(lz) < o.hd;
    }
    case 'barrel': return o.alive && dx * dx + dz * dz < .45 && y > o.y - .2 && y < o.y + 1.3;
  }
  return false;
}
function pointObstacle(x, y, z) {
  for (const o of gridQuery(x, z, 0)) if (obstacleHit(o, x, y, z)) return o;
  return null;
}
// circle vs obstacle push-out for tanks
function circlePush(o, x, z, rad, out) {
  const dx = x - o.x, dz = z - o.z;
  let cr;
  switch (o.type) {
    case 'tree': if (!o.alive) return false; cr = .45 * o.s; break;
    case 'rock': if (o.cr <= 0) return false; cr = o.cr; break;
    case 'barrel': if (!o.alive) return false; cr = .65; break;
    case 'wall': {
      const lx = dx * o.c - dz * o.sn, lz = dx * o.sn + dz * o.c;
      const px = clamp(lx, -o.hw, o.hw), pz = clamp(lz, -o.hd, o.hd);
      let ex = lx - px, ez = lz - pz, d = Math.hypot(ex, ez);
      if (d >= rad) return false;
      if (d < 1e-4) { // centre inside box: push along smallest axis
        const ox = o.hw - Math.abs(lx), oz = o.hd - Math.abs(lz);
        if (ox < oz) { ex = Math.sign(lx) || 1; ez = 0; d = -ox; } else { ex = 0; ez = Math.sign(lz) || 1; d = -oz; }
        const pen = rad - d;
        out.x = (ex * o.c + ez * o.sn) * pen; out.z = (-ex * o.sn + ez * o.c) * pen; return true;
      }
      const pen = rad - d; ex /= d; ez /= d;
      out.x = (ex * o.c + ez * o.sn) * pen; out.z = (-ex * o.sn + ez * o.c) * pen; return true;
    }
    default: return false;
  }
  const d = Math.hypot(dx, dz), m = rad + cr;
  if (d >= m || d < 1e-5) return false;
  out.x = dx / d * (m - d); out.z = dz / d * (m - d); return true;
}
function lineOfSight(a, b, ignoreTrees = true) {
  if (smokes.length && inSmoke(a.x, a.y, a.z, b.x, b.y, b.z)) return false;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz), n = Math.ceil(L / 2.5);
  for (let i = 1; i < n; i++) {
    const t = i / n, x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t;
    if (y < groundAt(x, z) + .15) return false;
    for (const o of gridQuery(x, z, 0)) {
      if (ignoreTrees && o.type === 'tree') continue;
      if (obstacleHit(o, x, y, z)) return false;
    }
  }
  return true;
}

let iceOn = false;
const onIce = (x, z) => iceOn && groundAt(x, z) < WATER_Y + .01;
// is something of this list nearer than its r + add? (many ruins on a big map: looked up by square)
function nearList(list, C = 40) {
  const m = new Map(), key = (i, k) => i * 4096 + k;
  for (const o of list) { const i = Math.floor((o.x + MAP) / C), k = Math.floor((o.z + MAP) / C); (m.get(key(i, k)) || m.set(key(i, k), []).get(key(i, k))).push(o); }
  const f = (x, z) => { const out = [], i = Math.floor((x + MAP) / C), k = Math.floor((z + MAP) / C); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = m.get(key(i + a, k + b)); if (l) out.push(...l); } return out; };
  f.add = o => { const q = key(Math.floor((o.x + MAP) / C), Math.floor((o.z + MAP) / C)); (m.get(q) || m.set(q, []).get(q)).push(o); };
  f.all = (x, z, R) => { const out = [], n = Math.ceil(R / C), i = Math.floor((x + MAP) / C), k = Math.floor((z + MAP) / C); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const l = m.get(key(i + a, k + b)); if (l) out.push(...l); } return out; };
  return f;
}
// things to look at are put together by squares of the map; every square is drawn only from "min" to "max" metres
const byCell = (list, C, at = o => o) => { const m = new Map(), n = Math.ceil(2 * MAP / C); for (const o of list) { const p = at(o), k = Math.floor((p.z + MAP) / C) * n + Math.floor((p.x + MAP) / C); (m.get(k) || m.set(k, []).get(k)).push(o); } return [...m].map(([k, l]) => ({ l, x: -MAP + (k % n + .5) * C, z: -MAP + (Math.floor(k / n) + .5) * C })); };
const cullAt = (o, x, z, max, min = 0) => { cullables.push({ o, x, z, max, min }); return o; };
let ruinList = [];
function buildWorld(seed, theme = 'summer', size = 'small', weather = 'clear') {
  setSize(size); worldSeed = seed;
  applyTheme(theme, weather); marks.clear(); mapAll = null; clearItems(); clearCapture(); setFog(TH.thick || TH.fogDensity * SIZES[sizeOn].fog); cullables = []; ground = []; sight = Math.min(TH.night ? 250 : 400, 1.15 / scene.fog.density); grassDrop(); decks = []; roads = []; villages = []; cells.clear(); cellQ = []; woods = []; treeById.clear(); roadW = null;
  world.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material.userData.disposable) { o.material.userData.extra?.dispose(); o.material.dispose(); } });
  world.clear();
  for (const d of decals) d.mesh.visible = false;
  const rng = mulberry32(seed);
  noise = new Perlin(rng);
  const N = SEG + 1;
  H = new Float32Array(N * N);
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) H[iz * N + ix] = heightFn(-MAP + ix * CELL, -MAP + iz * CELL);

  // --- spawn points & pickup spots (flattened, dry) ---
  spawns = [];
  const a0 = rng() * TAU, spots = [];
  if (!BIG) {
    for (let k = 0; k < 8; k++) {
      const a = a0 + k * TAU / 8;
      // V2: always eight; where there is only water, flatten() below makes an island (with fewer, two tanks started on one spot)
      const r = [138, 126, 148, 112, 98, 84, 70].find(r => groundAt(Math.sin(a) * r, Math.cos(a) * r) > WATER_Y + 1) || 126;
      spawns.push({ x: Math.sin(a) * r, z: Math.cos(a) * r });
    }
    for (let k = 0; k < 4; k++) {
      const a = a0 + TAU / 16 + k * TAU / 4;
      for (const r of [72, 60, 84, 48, 96]) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (groundAt(x, z) > WATER_Y + 1) { spots.push({ x, z }); break; } }
    }
    if (groundAt(0, 0) > WATER_Y + 1) spots.push({ x: 0, z: 0 });
  } else {
    // a big map has places to start and crates everywhere; the match picks a corner of it (see startPlaces)
    const n = Math.round(2 * (ARENA - 60) / 235), st = 2 * (ARENA - 60) / (n - 1), at = i => -(ARENA - 60) + i * st, every = HUGE ? 2 : 1;
    const dry = (x, z, w, list) => { for (let t = 0; t < 8; t++) { const X = clamp(x + (rng() * 2 - 1) * w, -ARENA + 30, ARENA - 30), Z = clamp(z + (rng() * 2 - 1) * w, -ARENA + 30, ARENA - 30); if (groundAt(X, Z) > WATER_Y + 1.5) { list.push({ x: X, z: Z }); return; } } };
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) dry(at(i), at(k), 45, spawns);
    for (let i = 0; i < n - 1; i += every) for (let k = 0; k < n - 1; k += every) dry(at(i + .5), at(k + .5), 40, spots);
    while (spawns.length < 8) spawns.push({ x: Math.sin(a0 + spawns.length) * 250, z: Math.cos(a0 + spawns.length) * 250 });
  }
  const flatten = (cx, cz, R) => {
    const hs = Math.max(groundAt(cx, cz), WATER_Y + 1.2);
    const lo = v => Math.max(0, Math.floor((v - R + MAP) / CELL)), hi = v => Math.min(N - 1, Math.ceil((v + R + MAP) / CELL));
    for (let iz = lo(cz); iz <= hi(cz); iz++) for (let ix = lo(cx); ix <= hi(cx); ix++) {
      const x = -MAP + ix * CELL, z = -MAP + iz * CELL, d = Math.hypot(x - cx, z - cz);
      if (d < R) H[iz * N + ix] = lerp(H[iz * N + ix], hs, smooth(R, R * .45, d));
    }
  };
  for (const s of spawns) flatten(s.x, s.z, BIG ? 24 : 14);
  for (const s of spots) flatten(s.x, s.z, 9);
  if (BIG) { placeVillages(rng); buildRoads(rng); }


  obstacles = []; trees = []; barrels = []; fallingTrees = [];
  grid = [];
  const clearOf = (x, z, list, R) => list.every(p => Math.hypot(p.x - x, p.z - z) > R);
  const ruins = placeRuins(rng, clearOf, spots);
  ruinList = ruins; ruinNear = nearList(ruins); lampNear = nearList(spots); spawnNear = nearList(spawns);
  if (!BIG) { placeRocks(rng, clearOf, spots, ruins); placeTrees(rng, clearOf, spots, ruins); } else placeWoods(rng);
  placeBarrels(rng, ruins);
  buildTerrain(ruins);
  buildWater();
  // a frozen lake carries tanks
  iceOn = !!TH.water.ice; if (iceOn) H = H.slice(); if (iceOn) for (let i = 0; i < H.length; i++) H[i] = Math.max(H[i], WATER_Y - .03);
  buildBackdrop(rng);
  if (!BIG) placeBushes(rng); else buildRoadMeshes();
  placePickups(spots);
}

let groundW = null, roadW = null, roads = [], villages = [];
let ruinNear = () => NONE, lampNear = () => NONE, spawnNear = () => NONE;
const MIX = [0, 0, 0, 0];
// what the ground is made of at a point of the grid: grass, earth, rock, sand. The share of grass is kept (255: not asked yet)
function mixAt(ix, iz, rs) {
  const N = SEG + 1, x = -MAP + ix * CELL, z = -MAP + iz * CELL, h = (a, b) => Hsee[clamp(b, 0, SEG) * N + clamp(a, 0, SEG)], y = h(ix, iz);
  const nx = h(ix - 1, iz) - h(ix + 1, iz), nz = h(ix, iz - 1) - h(ix, iz + 1), ny = 2 * CELL / Math.hypot(nx, 2 * CELL, nz);
  let dirt = smooth(.16, .42, noise.fbm(x * .02 - 70, z * .02 + 33, 3)) * TH.dirt;
  for (const r of rs) dirt = Math.max(dirt, smooth(r.r + 5, r.r - 1, Math.hypot(r.x - x, r.z - z) + noise.noise(x * .2, z * .2) * 3) * .95);
  if (roadW) dirt = Math.max(dirt, roadW[iz * N + ix] / 255);
  const rock = smooth(.88, .74, ny + noise.fbm(x * .06 + 9, z * .06, 3) * .22) * TH.rock, s = Math.max(0, smooth(WATER_Y + 1.25, WATER_Y + .35, y + noise.noise(x * .09, z * .09) * .5));
  const rk = rock * (1 - s) * (roadW ? 1 - roadW[iz * N + ix] / 255 : 1), d = dirt * (1 - rk) * (1 - s); MIX[0] = Math.max(0, 1 - d - rk - s); MIX[1] = d; MIX[2] = rk; MIX[3] = s;
  groundW[iz * N + ix] = MIX[0] * 254; return MIX;
}
function grassyAt(x, z) {
  const ix = clamp(Math.round((x + MAP) / CELL), 0, SEG), iz = clamp(Math.round((z + MAP) / CELL), 0, SEG), i = iz * (SEG + 1) + ix;
  if (groundW[i] === 255) mixAt(ix, iz, ruinNear(x, z)); return groundW[i] / 254;
}
// The ground is made of squares of 50 x 50 cells. All use one list of triangles, that holds four versions: every point, every 2nd, 5th, 10th.
// A skirt hangs from the edges, so no gap is seen between two versions. On big maps a square first has only every 5th point; the fine one is made when somebody comes near.
const GS = 50;
function groundList(n, steps) {
  const idx = [], N = n + 1, S = N * N, edge = [i => i, i => n * N + i, i => i * N, i => i * N + n], lods = [];
  for (const s of steps) {
    const start = idx.length;
    for (let z = 0; z < n; z += s) for (let x = 0; x < n; x += s) { const a = z * N + x, b = a + s, c = a + N * s, d = c + s; idx.push(a, c, b, b, c, d); }
    edge.forEach((f, k) => { for (let i = 0; i < n; i += s) { const a = f(i), b = f(i + s), c = S + k * N + i, d = c + s; idx.push(a, b, c, b, d, c, a, c, b, b, c, d); } });
    lods.push({ start, count: idx.length - start });
  }
  return { idx: new THREE.BufferAttribute(new Uint16Array(idx), 1), lods };
}
const FINE = groundList(GS, [1, 2, 5, 10]), COARSE = groundList(GS / 5, [1, 2]);
let groundMat = null, groundFine = 0;
function groundPiece(cx, cz, step) {
  const N = SEG + 1, T = TH.tint, n = GS / step, G1 = n + 1, V = G1 * G1 + 4 * G1, L = step === 1 ? FINE : COARSE, h = (ix, iz) => Hsee[clamp(iz, 0, SEG) * N + clamp(ix, 0, SEG)];
  const mx = -MAP + (cx + .5) * GS * CELL, mz = -MAP + (cz + .5) * GS * CELL, rs = ruinNear.all ? ruinNear.all(mx, mz, GS * CELL * .71 + 22) : NONE;
  const pos = new Float32Array(V * 3), uv = new Float32Array(V * 2), nrm = new Int16Array(V * 4), col = new Uint8Array(V * 4), aW = new Uint8Array(V * 4);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const v = j * G1 + i, ix = cx * GS + i * step, iz = cz * GS + j * step, x = -MAP + ix * CELL, z = -MAP + iz * CELL;
    pos[v * 3] = x; pos[v * 3 + 1] = h(ix, iz); pos[v * 3 + 2] = z; uv[v * 2] = x / 9; uv[v * 2 + 1] = z / 9;
    const nx = h(ix - 1, iz) - h(ix + 1, iz), nz = h(ix, iz - 1) - h(ix, iz + 1), l = Math.hypot(nx, 2 * CELL, nz);
    nrm[v * 4] = nx / l * 32767; nrm[v * 4 + 1] = 2 * CELL / l * 32767; nrm[v * 4 + 2] = nz / l * 32767;
    const m = smooth(-.3, .5, noise.fbm(x * .035, z * .035, 3)), dr = smooth(.05, .45, noise.fbm(x * .012 + 50, z * .012 - 20, 3)) * .8, jit = .95 + (Math.imul(ix * 73 ^ iz * 5419, 2654435761) >>> 24) / 2550;
    for (let k = 0; k < 3; k++) col[v * 4 + k] = Math.min(255, lerp(lerp(T.a[k], T.b[k], m), T.dry[k], dr) * jit * 170);        // the shader makes it 1.5 times brighter
    col[v * 4 + 3] = 255; const W = mixAt(ix, iz, rs); for (let k = 0; k < 4; k++) aW[v * 4 + k] = W[k] * 255;
  }
  [i => i, i => n * G1 + i, i => i * G1, i => i * G1 + n].forEach((f, k) => { for (let i = 0; i <= n; i++) {
    const a = f(i), b = G1 * G1 + k * G1 + i; pos.copyWithin(b * 3, a * 3, a * 3 + 3); pos[b * 3 + 1] -= step === 1 ? 9 : 14; uv.copyWithin(b * 2, a * 2, a * 2 + 2);
    for (const A of [nrm, col, aW]) A.copyWithin(b * 4, a * 4, a * 4 + 4);
  } });
  const g = new THREE.BufferGeometry(), at = (k, a, s, nn) => g.setAttribute(k, new THREE.BufferAttribute(a, s, nn));
  at('position', pos, 3); at('uv', uv, 2); at('normal', nrm, 4, true); at('color', col, 4, true); at('aW', aW, 4, true); g.setIndex(L.idx); g.setDrawRange(L.lods[0].start, L.lods[0].count);
  const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; m.castShadow = Q.terrainShadow && !BIG; m.matrixAutoUpdate = false; world.add(m); return m;
}
let Hsee = null;       // the ground as it is drawn (under the ice of a frozen lake)
function buildTerrain() {
  Hsee = H;
  const n = SEG / GS; groundW = new Uint8Array((SEG + 1) ** 2).fill(255); groundFine = 0;
  groundMat = LOOK.groundMaterial(groundTex, detailTex, WATER_Y, iceOn || TH.water.ice ? .92 : .62, TH.wet || 0); groundMat.userData.disposable = true;
  for (let cz = 0; cz < n; cz++) for (let cx = 0; cx < n; cx++) ground.push({ cx, cz, fine: BIG ? null : groundPiece(cx, cz, 1), rough: BIG ? groundPiece(cx, cz, 5) : null, x: -MAP + (cx + .5) * GS * CELL, z: -MAP + (cz + .5) * GS * CELL });
}
const waterNormal = (() => {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const hn = new Perlin(mulberry32(99)); const hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // tileable by sampling on a torus
    const ax = x / S * TAU, ay = y / S * TAU;
    hgt[y * S + x] = hn.noise(Math.cos(ax) * 3 + 10, Math.sin(ax) * 3 + Math.cos(ay) * 3) + .5 * hn.noise(Math.sin(ay) * 6 + 30, Math.cos(ax) * 6);
  }
  const id = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hx = hgt[y * S + ((x + 1) % S)] - hgt[y * S + ((x - 1 + S) % S)], hy = hgt[((y + 1) % S) * S + x] - hgt[((y - 1 + S) % S) * S + x];
    const nx = -hx * 2, ny = -hy * 2, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * S + x) * 4;
    id.data[i] = (nx / l * .5 + .5) * 255; id.data[i + 1] = (ny / l * .5 + .5) * 255; id.data[i + 2] = (nz / l * .5 + .5) * 255; id.data[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); return t;
})();
let waterMesh = null;
function buildWater() {
  const mat = LOOK.waterMaterial(TH, waterNormal, H, SEG, MAP, WATER_Y);
  mat.userData.disposable = true; waterNormal.repeat.setScalar(30 * MAP / 200);
  waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * MAP, 2 * MAP).rotateX(-Math.PI / 2).translate(0, WATER_Y, 0), mat);
  waterMesh.receiveShadow = true;
  world.add(waterMesh);
}
function buildBackdrop(rng) {
  // distant mountain ring beyond the arena berms
  const SEGS = 260, rows = [[186, 0], [200, .02], [240, .1], [290, .26], [340, .46], [390, .68], [440, .9], [480, 1], [530, .92], [600, .7], [720, .4], [900, .12]];
  const pos = [], col = [], idx = [];
  const off = MAP - 200, up = HUGE ? 3.4 : BIG ? 1.5 : 1, nz = new Perlin(rng), [cA, cB, cS] = TH.hills.map(srgb);
  for (let i = 0; i <= SEGS; i++) {
    const a = i / SEGS * TAU, ca = Math.cos(a), sa = Math.sin(a), sq = off / Math.max(Math.abs(ca), Math.abs(sa));
    for (let r = 0; r < rows.length; r++) {
      const [rad, k] = rows[r], q = rad / 160;
      const big = nz.fbm(ca * 2.1 + 9, sa * 2.1, 3) * .5 + .5, ridge = 1 - Math.abs(nz.fbm(ca * q * 1.1, sa * q * 1.1 + 5, 3)) * 1.9;
      const h = r === 0 ? 14 : 17 + k * (30 + big * 95 + ridge * 70 * (.4 + big)) * up;
      pos.push(sa * (rad + sq), h, ca * (rad + sq));
      const c = cA.clone().lerp(cB, clamp((h - 20) / 90, 0, 1)); c.lerp(cS, smooth(118, 150, h + nz.noise(ca * q * 5, sa * q * 5) * 26) * .9); c.multiplyScalar(.9 + ridge * .12);
      col.push(c.r, c.g, c.b);
    }
  }
  const R = rows.length;
  for (let i = 0; i < SEGS; i++) for (let r = 0; r < R - 1; r++) {
    const a = i * R + r, b = a + 1, c = a + R, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, fog: true });
  mat.userData.disposable = true;
  const m = new THREE.Mesh(g, mat); backdropMesh = m;
  m.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n float fogFactor = min(1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth), 0.8);\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);\n#endif'); };
  world.add(m);
}
function boxUV(w, h, d, tile, alongZ = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v; let u = uv.getX(i), vv = uv.getY(i);
    if (alongZ && (f === 2 || f === 3)) { const t = u; u = vv; vv = t; uv.setXY(i, u * d / tile, vv * w / tile); continue; }
    uv.setXY(i, u * dims[f][0] / tile, vv * dims[f][1] / tile);
  }
  return g;
}
const wallMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: .92, bumpMap: brickTex, bumpScale: 1.5, envMapIntensity: .6 }); wallMat.color.setScalar(1.45);
const rockGeos = [0, 1, 2].map(k => {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, rn = new Perlin(mulberry32(k * 31 + 5));
  for (let i = 0; i < p.count; i++) {
    _v1.fromBufferAttribute(p, i); const n = (1 + rn.noise(_v1.x * 1.3 + k, _v1.y * 1.3 + _v1.z * .7) * .4 + rn.noise(_v1.x * 3.1 - _v1.z * 2 + k, _v1.y * 3.3 + _v1.z) * .16) * (_v1.y > .55 ? 1 - (_v1.y - .55) * .35 : 1);
    _v1.multiplyScalar(n); p.setXYZ(i, _v1.x, _v1.y, _v1.z);
  }
  g.computeVertexNormals(); g.userData.keep = true; return g;
});

function placeRuins(rng, clearOf, spots) {
  // big maps: villages along the roads, and single ruins between them
  const built = [], ruins = [], want = HUGE ? 1150 : BIG ? Math.round((MAP / 200) ** 2 * 5.5) : 13, near = nearList(ruins), sn = nearList(spawns), pn = nearList(spots), rn = nearList(roads.flatMap(r => r.pts));
  for (let tries = 0; ruins.length < want && tries < want * 30; tries++) {
    const T = villages.length && rng() < (HUGE ? .8 : .7) ? villages[rng() * villages.length | 0] : null, ta = rng() * TAU, td = Math.sqrt(rng());
    const x = T ? T.x + Math.cos(ta) * td * T.R : (rng() * 2 - 1) * (ARENA - 28), z = T ? T.z + Math.sin(ta) * td * T.R : (rng() * 2 - 1) * (ARENA - 28);
    if (groundAt(x, z) < WATER_Y + .8) continue;
    if (!clearOf(x, z, sn(x, z), 30) || !clearOf(x, z, pn(x, z), 18) || !clearOf(x, z, near(x, z), T ? 22 : 34)) continue;
    if (BIG && !clearOf(x, z, rn(x, z), 13)) continue;
    const w = 8 + rng() * 7, d = 6 + rng() * 5, rot = rng() * TAU;
    ruins.push({ x, z, r: Math.hypot(w, d) / 2 + 3 }); near.add(ruins[ruins.length - 1]);
    const parts = [];
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const addWall = (lx, lz, len, alongX) => {
      const segs = [];
      if (rng() < .55 && len > 6) { const gap = 2.5 + rng() * 2.5, at = -len / 2 + 1.5 + rng() * (len - 3 - gap); segs.push([-len / 2, at], [at + gap, len / 2]); }
      else segs.push([-len / 2, len / 2]);
      for (const [s0, s1] of segs) {
        if (s1 - s0 < .8) continue;
        const L = s1 - s0, mid = (s0 + s1) / 2;
        const llx = alongX ? lx + mid : lx, llz = alongX ? lz : lz + mid;
        const wx = x + llx * cr + llz * sr, wz = z - llx * sr + llz * cr;
        const ang = alongX ? rot : rot + Math.PI / 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        let gmin = Infinity, gmax = -Infinity;
        for (const e of [-L / 2, 0, L / 2]) { const gh = groundAt(wx + ca * e, wz - sa * e); gmin = Math.min(gmin, gh); gmax = Math.max(gmax, gh); }
        const ht = 1.6 + rng() * 4.2, y0 = gmin - 1.5, y1 = gmax + ht;
        const geo = boxUV(L, y1 - y0, .6, 3);
        geo.rotateY(ang); geo.translate(wx, (y0 + y1) / 2, wz); parts.push(geo);
        // broken chunks on top
        const nChunks = 1 + (rng() * 3 | 0);
        for (let i = 0; i < nChunks; i++) {
          const cl = .6 + rng() * Math.min(2.4, L * .4), ch = .4 + rng() * 1.6, ce = (rng() - .5) * (L - cl);
          const cg = boxUV(cl, ch, .6, 3); cg.rotateY(ang); cg.translate(wx + ca * ce, y1 + ch / 2 - .05, wz - sa * ce); parts.push(cg);
        }
        gridAdd({ type: 'wall', x: wx, z: wz, hw: L / 2, hd: .3, c: Math.cos(ang), sn: Math.sin(ang), y0, y1: y1 + .8, r: L / 2 + .5 });
      }
    };
    if (rng() < .85) addWall(0, d / 2, w, true);
    if (rng() < .85) addWall(0, -d / 2, w, true);
    if (rng() < .8) addWall(w / 2, 0, d, false);
    if (rng() < .8) addWall(-w / 2, 0, d, false);
    if (parts.length) {
      built.push({ x, z, g: mergeGeometries(parts.map(p => p.toNonIndexed())) });
    }
  }
  for (const c of byCell(built, BIG ? 150 : 25)) { const m = new THREE.Mesh(c.l.length > 1 ? mergeGeometries(c.l.map(b => b.g)) : c.l[0].g, wallMat); m.castShadow = m.receiveShadow = true; world.add(cullAt(m, c.x, c.z, 1100)); }
  return ruins;
}
function placeRocks(rng, clearOf, spots, ruins) {
  const lists = [[], [], []], ruinNear = nearList(ruins);
  const add = (x, z, s, solid) => {
    const g = groundAt(x, z), y = g - s * .3;
    const v = BIG ? (Math.floor((x + MAP) / 150) + Math.floor((z + MAP) / 150) * 2) % 3 : rng() * 3 | 0;      // one kind of stone in every square
    _q.setFromEuler(_e.set(rng() * TAU, rng() * TAU, rng() * TAU));
    _s.set(s * (.9 + rng() * .4), s * (.55 + rng() * .4), s * (.9 + rng() * .4));
    lists[v].push({ x, z, s, m: new THREE.Matrix4().compose(_v1.set(x, y, z), _q, _s) });
    const r = Math.max(_s.x, _s.y, _s.z) * .85;
    gridAdd({ type: 'rock', x, y, z, r, cr: solid ? Math.min(_s.x, _s.z) * .95 : 0 });
  };
  const want = BIG ? Math.round((MAP / 200) ** 2 * 32) : 70;
  for (let n = 0, tries = 0; n < want && tries < want * 12; tries++) {
    const x = (rng() * 2 - 1) * (ARENA - 6), z = (rng() * 2 - 1) * (ARENA - 6);
    if (!clearOf(x, z, spawns, 18) || !clearOf(x, z, spots, 10) || !clearOf(x, z, ruinNear(x, z), 14)) continue;
    const s = rng() < .25 ? 2.6 + rng() * 2 : 1 + rng() * 1.6;
    add(x, z, s, s > 1.3); n++;
    if (rng() < .5) for (let i = 0; i < 3; i++) add(x + (rng() * 8 - 4), z + (rng() * 8 - 4), .4 + rng() * .5, false);
  }
  // rubble around ruins
  for (const r of ruins) for (let i = 0; i < 8; i++) { const a = rng() * TAU, d = rng() * r.r; add(r.x + Math.cos(a) * d, r.z + Math.sin(a) * d, .3 + rng() * .5, false); }
  lists.forEach((all, v) => {
    for (const [list, max] of BIG ? [[all.filter(o => o.s > .95), 600], [all.filter(o => o.s <= .95), 260]] : [[all, 1e9]]) for (const c of byCell(list, BIG ? 150 : 400)) {
      const im = new THREE.InstancedMesh(rockGeos[v], rockMat, c.l.length);
      c.l.forEach((o, i) => im.setMatrixAt(i, o.m));
      im.castShadow = im.receiveShadow = true; world.add(cullAt(im, c.x, c.z, max));
    }
  });
}
function placeTrees(rng, clearOf, spots, ruins) {
  const ruinNear = nearList(ruins), spotNear = nearList([...spawns, ...spots]), many = (MAP / 200) ** 2 * (BIG ? .85 : 1);
  const ok = (x, z) => {
    if (Math.abs(x) > ARENA - 2 || Math.abs(z) > ARENA - 2) return false;
    const g = groundAt(x, z); if (g < WATER_Y + .7) return false;
    if (!clearOf(x, z, spotNear(x, z), 15) || !ruinNear(x, z).every(r => Math.hypot(r.x - x, r.z - z) > r.r)) return false;
    for (const o of gridQuery(x, z, 3)) if (Math.hypot(o.x - x, o.z - z) < (o.type === 'tree' ? 2.6 : (o.r || 1) + 1.5)) return false;
    return true;
  };
  const someKind = () => { let k = rng(); for (const [n, w] of TH.trees) if ((k -= w) <= 0) return n; return TH.trees[0][0]; };
  const addTree = (x, z, kind) => {
    if (!ok(x, z)) return;
    const s = .75 + rng() * .65;
    if (kind === undefined || rng() < .12) kind = someKind();
    if (kind === 'palm' && groundAt(x, z) > WATER_Y + 5) kind = 'cactus';
    const o = { type: 'tree', kind, x, z, y: groundAt(x, z) - .2, s, ry: rng() * TAU, alive: true, idx: trees.length, r: 2.4 * s, fall: 0 };
    trees.push(o); gridAdd(o);
  };
  for (let c = 0; c < 15 * many; c++) {
    const cx = (rng() * 2 - 1) * (ARENA - 15), cz = (rng() * 2 - 1) * (ARENA - 15), wood = BIG && rng() < .12 ? 2.6 : 1, n = (8 + rng() * 22) * wood * wood, R = (12 + rng() * 18) * wood, kind = someKind();      // a few real woods
    for (let i = 0; i < n; i++) { const a = rng() * TAU, d = Math.sqrt(rng()) * R; addTree(cx + Math.cos(a) * d, cz + Math.sin(a) * d, kind); }
  }
  for (let i = 0; i < 70 * many; i++) addTree((rng() * 2 - 1) * ARENA, (rng() * 2 - 1) * ARENA);
  const col = new THREE.Color(), kinds = {};
  for (const o of trees) (kinds[o.kind] ||= []).push(o);
  const near = BIG ? { low: 150, medium: 190, high: 235 }[qName] : 1e9, far = { low: 700, medium: 1000, high: 1300 }[qName];
  for (const [kind, all] of Object.entries(kinds)) for (const { l: list, x, z } of byCell(all, BIG ? 150 : 200)) {
    const K = LOOK.treeKind(kind, MAX_ANISO, qName === 'low'), n = list.length, t = new THREE.InstancedMesh(K.trunk, K.bark, n), c = K.crown && new THREE.InstancedMesh(K.crown, K.leaf, n), ims = c ? [t, c] : [t];
    // big maps: far away a tree is a few big leaf cards on a simple trunk
    if (BIG) { const ft = new THREE.InstancedMesh(K.farTrunk, K.bark, n), fc = c && new THREE.InstancedMesh(K.farCrown, K.leaf, n); ims.push(ft); if (fc) ims.push(fc); }
    for (const g of [K.trunk, K.crown, K.farTrunk, K.farCrown]) if (g) g.userData.keep = true;
    list.forEach((o, i) => {
      o.i = i; o.ims = ims; setTreeMatrix(o); if (!c) return;
      if (kind === 'palm') col.setScalar(1.5); else { const [h, s, l] = TH.leaf[kind]; col.setHSL(h + (Math.random() - .5) * .05, s, l + (Math.random() - .5) * .1); col.multiplyScalar(2.1); }
      c.setColorAt(i, col); if (BIG) ims[3].setColorAt(i, col);
    });
    ims.forEach((im, k) => { const isFar = k >= (c ? 2 : 1); im.castShadow = !isFar; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.computeBoundingSphere(); im.boundingSphere.radius += 6; world.add(cullAt(im, x, z, isFar ? (k === 2 && c ? Math.min(far, 600) : far) : near, isFar ? near : 0)); });
  }
}
/* ---- V4: big maps. Villages with names, roads between them, bridges over the water */
const PLACES = ['Oakford', 'Stonewell', 'Millbrook', 'Redhill', 'Ashby', 'Kingsley', 'Harrow', 'Elmstead', 'Foxley', 'Whitcombe', 'Larkfield', 'Denholm', 'Cressing', 'Thornbury', 'Marlow', 'Hatherly', 'Penrose', 'Birchgate', 'Coldwater', 'Ravenscar', 'Holt', 'Eastwick', 'Greyfield', 'Tarn', 'Upwood', 'Linden', 'Saltmere', 'Hollowby', 'Winslow', 'Barrowdale',
  'Crowhurst', 'Dunmore', 'Fernleigh', 'Galston', 'Heathcote', 'Ironbridge', 'Keld', 'Longstow', 'Moorside', 'Netherby', 'Orchard', 'Pinewell', 'Quarry End', 'Rosedale', 'Silverton', 'Tilbrook', 'Underhill', 'Vale', 'Westmarch', 'Yarrow', 'Amberley', 'Brackenridge', 'Clearwell', 'Drayton', 'Edgemoor', 'Farrow'];
function placeVillages(rng) {
  const want = HUGE ? 54 : MAP > 1000 ? 15 : 5, apart = HUGE ? 700 : MAP > 1000 ? 480 : 300, names = [...PLACES];
  const wetAt = (x, z) => { let n = 0; for (let a = 0; a < 12; a++) if (groundAt(x + Math.cos(a * .52) * 45, z + Math.sin(a * .52) * 45) < WATER_Y + 1) n++; return n > 3 || groundAt(x, z) < WATER_Y + 1.5 || Math.max(Math.abs(x), Math.abs(z)) > ARENA - 110; };
  const put = (x, z) => villages.push({ x, z, R: 48 + rng() * 42, name: names.splice(rng() * names.length | 0, 1)[0] });
  if (HUGE) for (let t = 0; t < 3000 && villages.length < want; t++) {       // three and three, not far from each other
    const x = (rng() * 2 - 1) * (ARENA - 700), z = (rng() * 2 - 1) * (ARENA - 700), a = rng() * TAU, b = a + 1.5 + rng() * 2.2, d = 400 + rng() * 150, q = [[x, z], [x + Math.cos(a) * d, z + Math.sin(a) * d], [x + Math.cos(b) * d, z + Math.sin(b) * d]];
    if (q.some(([x, z]) => wetAt(x, z) || villages.some(v => Math.hypot(v.x - x, v.z - z) < (t < 1500 ? 900 : 650)))) continue; for (const p of q) put(...p);
  }
  for (let t = 0; t < 4000 && villages.length < want; t++) {
    const x = (rng() * 2 - 1) * (ARENA - 110), z = (rng() * 2 - 1) * (ARENA - 110), k = t < 2500 ? 1 : .6; if (villages.some(v => Math.hypot(v.x - x, v.z - z) < apart * k)) continue;
    if (!wetAt(x, z)) put(x, z);
  }
}
// cheapest way over a grid; cost(i, k, i2, k2) of one step or Infinity
function findWay(n, si, sk, ti, tk, cost, limit = 1e9) {
  const best = new Map(), from = new Map(), heap = [], key = (i, k) => k * n + i, guess = (i, k) => { const a = Math.abs(i - ti), b = Math.abs(k - tk); return Math.max(a, b) * 10 + Math.min(a, b) * 4; };
  const push = (f, id) => { let i = heap.length; heap.push([f, id]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
  const goal = key(ti, tk), done = new Set(); best.set(key(si, sk), 0); push(guess(si, sk), key(si, sk)); let near = key(si, sk), nearD = guess(si, sk);
  while (heap.length) {
    const [, id] = pop(); if (done.has(id)) continue; done.add(id); if (id === goal) { near = id; break; } if (done.size > limit) break;
    const i = id % n, k = (id - i) / n, g = best.get(id), hd = guess(i, k); if (hd < nearD) { nearD = hd; near = id; }
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      if (!a && !b || i + a < 0 || k + b < 0 || i + a >= n || k + b >= n) continue;
      const q = key(i + a, k + b); if (done.has(q)) continue; const c = cost(i, k, i + a, k + b); if (c === Infinity) continue;
      const v = g + Math.round((a && b ? 14 : 10) * c); if (v < (best.get(q) ?? 1e12)) { best.set(q, v); from.set(q, id); push(v + guess(i + a, k + b), q); }
    }
  }
  const out = []; for (let id = near; id !== undefined; id = from.get(id)) out.push([id % n, Math.floor(id / n)]); return { way: out.reverse(), found: near === goal };
}
function buildRoads(rng) {
  const V = villages; if (V.length < 2) return; const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), edges = [], seen = new Set(), link = (a, b) => { const k = a < b ? a * 999 + b : b * 999 + a; if (!seen.has(k)) { seen.add(k); edges.push([a, b]); } };
  // all villages in one net, and everybody also with his nearest one
  const inNet = [0], rest = V.map((_, i) => i).slice(1);
  while (rest.length) { let b = [1e9]; for (const i of inNet) rest.forEach((j, q) => { const d = far(V[i], V[j]); if (d < b[0]) b = [d, i, j, q]; }); link(b[1], b[2]); inNet.push(b[2]); rest.splice(b[3], 1); }
  V.forEach((v, i) => { const o = V.map((w, j) => [far(v, w), j]).filter(q => q[1] !== i).sort((a, b) => a[0] - b[0]); for (const q of o.slice(0, 2)) if (q[0] < 1300) link(i, q[1]); });
  const ST = 25, n = Math.floor(2 * MAP / ST), cm = new Int32Array(n * n).fill(1e9), hAt = (i, k) => { const q = k * n + i; if (cm[q] === 1e9) cm[q] = Math.round(groundAt(-MAP + (i + .5) * ST, -MAP + (k + .5) * ST) * 100); return cm[q]; }, used = new Uint8Array(n * n);
  const wet = (WATER_Y + .5) * 100, lim = Math.floor((MAP - ARENA + 14) / ST);
  const cost = (i, k, a, b) => { if (a < lim || b < lim || a >= n - lim || b >= n - lim) return Infinity; const h = hAt(a, b); return (h < wet ? 5 : 1 + Math.min(5, Math.abs(h - hAt(i, k)) / 100 * .55)) * (used[b * n + a] ? .35 : 1); };
  roadW = new Uint8Array((SEG + 1) ** 2); const cell = v => Math.floor((v + MAP) / ST);
  for (const [a, b] of edges) {
    const { way, found } = findWay(n, cell(V[a].x), cell(V[a].z), cell(V[b].x), cell(V[b].z), cost, 60000); if (!found) continue;
    // only the part that is no road yet
    let part = []; const parts = []; way.forEach(([i, k], q) => { const old = used[k * n + i]; part.push([i, k]); if (old && part.length > 1) { if (part.length > 2) parts.push(part); part = [[i, k]]; } }); if (part.length > 1) parts.push(part);
    for (const [i, k] of way) used[k * n + i] = 1;
    for (const p of parts) makeRoad(p.map(([i, k]) => ({ x: -MAP + (i + .5) * ST, z: -MAP + (k + .5) * ST })));
  }
  deckFlag = new Uint8Array(GN * GN);
  for (const d of decks) for (let l = -8; l <= d.L + 8; l += 5) for (const s of [-8, 0, 8]) { const x = d.x + d.dx * l + d.dz * s, z = d.z + d.dz * l - d.dx * s; deckFlag[clamp(Math.floor((z + MAP) / GC), 0, GN - 1) * GN + clamp(Math.floor((x + MAP) / GC), 0, GN - 1)] = 1; }
}
function makeRoad(p) {
  for (let r = 0; r < 3; r++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; q.push({ x: a.x * .75 + b.x * .25, z: a.z * .75 + b.z * .25 }, { x: a.x * .25 + b.x * .75, z: a.z * .25 + b.z * .75 }); } q.push(p[p.length - 1]); p = q; }
  const pts = [{ ...p[0] }]; let left = 4;       // a point every 4 m
  for (let i = 1; i < p.length; i++) { let a = p[i - 1], b = p[i], d = Math.hypot(b.x - a.x, b.z - a.z), at = 0; while (d - at >= left) { at += left; left = 4; pts.push({ x: lerp(a.x, b.x, at / d), z: lerp(a.z, b.z, at / d) }); } left -= d - at; }
  const n = pts.length; if (n < 6) return; const N = SEG + 1;
  for (const q of pts) { q.g = groundAt(q.x, q.z); q.h = Math.max(q.g, WATER_Y + 1.1); q.wet = q.g < WATER_Y + .35; }
  for (let r = 0; r < 4; r++) { const h = pts.map(q => q.h); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -4; k <= 4; k++) if (h[i + k] !== undefined) { s += h[i + k]; c++; } pts[i].h = s / c; } }
  // over water: one straight bridge from shore to shore
  for (let i = 1; i < n - 1; i++) {
    if (!pts[i].wet) continue; let j = i; while (j < n - 1 && (pts[j].wet || pts[Math.min(n - 1, j + 1)].wet || pts[Math.min(n - 1, j + 2)].wet || pts[Math.min(n - 1, j + 3)].wet)) j++;
    const a = Math.max(0, i - 2), b = Math.min(n - 1, j + 1), A = pts[a], B = pts[b], L = Math.hypot(B.x - A.x, B.z - A.z), top = WATER_Y + 1.9; if (L < 6) { i = j; continue; }
    const h0 = Math.max(top, A.h), h1 = Math.max(top, B.h), D = { x: A.x, z: A.z, dx: (B.x - A.x) / L, dz: (B.z - A.z) / L, L, h0, h1, hw: 5.2 }; decks.push(D);
    for (let k = a; k <= b; k++) { const t = (k - a) / (b - a); pts[k].x = lerp(A.x, B.x, t); pts[k].z = lerp(A.z, B.z, t); pts[k].h = lerp(h0, h1, t); pts[k].deck = k > a && k < b; }
    for (let k = 1; k <= 9; k++) { const u = pts[a - k], w = pts[b + k]; if (u) u.h = lerp(h0, u.h, k / 10); if (w && !w.wet) w.h = lerp(h1, w.h, k / 10); }
    i = b;
  }
  // level the ground under the road
  const near = new Map();
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], b = pts[i + 1]; if (a.deck && b.deck) continue;
    const vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz || 1, lo = (p, q) => Math.max(0, Math.floor((Math.min(p, q) - 13 + MAP) / CELL)), hi = (p, q) => Math.min(N - 1, Math.ceil((Math.max(p, q) + 13 + MAP) / CELL));
    for (let iz = lo(a.z, b.z); iz <= hi(a.z, b.z); iz++) for (let ix = lo(a.x, b.x); ix <= hi(a.x, b.x); ix++) {
      const x = -MAP + ix * CELL, z = -MAP + iz * CELL, t = clamp(((x - a.x) * vx + (z - a.z) * vz) / L2, 0, 1), dx = x - a.x - vx * t, dz = z - a.z - vz * t, d = dx * dx + dz * dz, id = iz * N + ix, o = near.get(id);
      if (d < 169 && (!o || d < o[0])) near.set(id, [d, lerp(a.h, b.h, t)]);
    }
  }
  for (const [id, [d2, h]] of near) { const d = Math.sqrt(d2); H[id] = lerp(H[id], h, smooth(13, 6, d)); roadW[id] = Math.max(roadW[id], 255 * smooth(5.4, 2.6, d)); }
  roads.push({ pts });
}
let roadMat = null, deckMat = null;
function buildRoadMeshes() {
  roadMat ||= new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: .95, envMapIntensity: .3, map: canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); for (let x = 0; x < w; x++) { const d = Math.abs(x / w - .5) * 2, a = smooth(1, .72, d) * .85; g.fillStyle = `rgba(196,176,146,${a})`; g.fillRect(x, 0, 1, h); }
    for (const c of [.3, .7]) for (let x = -9; x <= 9; x++) { g.fillStyle = `rgba(96,78,58,${.34 * (1 - Math.abs(x) / 10)})`; g.fillRect(c * w + x, 0, 1, h); }
    for (let i = 0; i < 900; i++) { const x = w * .1 + Math.random() * w * .8; g.fillStyle = Math.random() < .5 ? 'rgba(80,64,48,.25)' : 'rgba(235,220,195,.22)'; g.fillRect(x, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  }) });
  deckMat ||= new THREE.MeshStandardMaterial({ roughness: .9, envMapIntensity: .35, map: canvasTex(256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { const l = 96 + Math.random() * 34; g.fillStyle = `rgb(${l * 1.12 | 0},${l * .9 | 0},${l * .68 | 0})`; g.fillRect(i * 32, 0, 32, h); g.fillStyle = 'rgba(20,12,6,.6)'; g.fillRect(i * 32, 0, 2, h); } speckle(g, w, h, 26); }) });
  roadMat.color.setRGB(...(TH.snow ? [.92, .95, 1.02] : TH.dunes ? [1.02, .86, .62] : [.78, .68, .55]));
  for (const { pts } of roads) for (let s = 0; s < pts.length - 1; s += 36) {
    const part = pts.slice(s, s + 37), pos = [], uv = [], nor = [], idx = []; let v = 0, on = false;
    part.forEach((p, i) => {
      if (p.deck) { on = false; return; }
      const a = pts[Math.max(0, s + i - 1)], b = pts[Math.min(pts.length - 1, s + i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l;
      for (let k = -2; k <= 2; k++) { const x = p.x + nx * k * 1.95, z = p.z + nz * k * 1.95; pos.push(x, groundAt(x, z) + .07, z); uv.push(.5 + k * .25, (s + i) * .5); nor.push(0, 1, 0); }
      if (on) for (let k = 0; k < 4; k++) { const q = v - 5 + k, w = v + k; idx.push(q, w, q + 1, q + 1, w, w + 1); }
      v += 5; on = true;
    });
    if (!idx.length) continue; const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['uv', uv, 2], ['normal', nor, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx);
    g.computeBoundingSphere(); const c = g.boundingSphere.center, m = new THREE.Mesh(g, roadMat); m.receiveShadow = true; m.renderOrder = .5; m.matrixAutoUpdate = false; world.add(cullAt(m, c.x, c.z, 330));
  }
  for (const d of decks) {
    const parts = [], ang = Math.atan2(-d.dz, d.dx), rise = d.h1 - d.h0, hyp = Math.hypot(d.L, rise), tilt = Math.atan2(rise, d.L), box = (w, h, t, x, y, z, flat) => { const g = boxUV(w, h, t, 3); g.rotateZ(flat ? 0 : tilt); g.translate(x, lerp(d.h0, d.h1, clamp(x / d.L, 0, 1)) + y, z); parts.push(g.toNonIndexed()); };
    box(hyp + 1.2, .5, d.hw * 2 + .6, d.L / 2, -.27, 0);
    for (const s of [-1, 1]) { box(hyp + 1, .7, .4, d.L / 2, -.5, s * (d.hw + .2)); box(hyp + .6, .14, .16, d.L / 2, 1.02, s * d.hw); box(hyp + .6, .12, .12, d.L / 2, .55, s * d.hw); }
    for (let x = 0; x <= d.L + .1; x += d.L / Math.max(1, Math.round(d.L / 3))) for (const s of [-1, 1]) box(.18, 1.1, .18, x, .5, s * d.hw, true);
    for (let x = 6; x < d.L - 4; x += 12) { for (const s of [-1, 1]) box(.8, 7, .8, x, -4, s * (d.hw - 1.2), true); box(.7, .6, d.hw * 2 - .4, x, -.75, 0, true); }
    const g = mergeGeometries(parts); g.rotateY(ang); g.translate(d.x, 0, d.z); const m = new THREE.Mesh(g, deckMat); m.castShadow = m.receiveShadow = true; world.add(cullAt(m, d.x + d.dx * d.L / 2, d.z + d.dz * d.L / 2, 1000 + d.L));
    for (const s of [-1, 1]) for (let l = 0; l < d.L; l += 12) { const L = Math.min(12, d.L - l), m = l + L / 2, h = lerp(d.h0, d.h1, m / d.L); gridAdd({ type: 'wall', rail: true, x: d.x + d.dx * m + d.dz * s * d.hw, z: d.z + d.dz * m - d.dx * s * d.hw, hw: L / 2 + .1, hd: .16, c: d.dx, sn: -d.dz, y0: h - 3.4, y1: h + 1.05, r: L / 2 + .5 }); }
  }
}
/* ---- V4: trees, stones and bushes of a big map are planted square by square, when somebody comes near. A square always looks the same (own random numbers),
   so everybody in the network has the same trees. A tree's number: square * 1000 + place in it */
const TC = 150, cells = new Map(), treeById = new Map(); let woods = [], cellQ = [], cellScan = 0;
const cellsN = () => Math.ceil(2 * MAP / TC);
const someKind = rnd => { let k = rnd; for (const [n, w] of TH.trees) if ((k -= w) <= 0) return n; return TH.trees[0][0]; };
let woodNear = () => NONE;
function placeWoods(rng) {
  const n = Math.round(15 * (MAP / 200) ** 2 * (HUGE ? .8 : .85));
  for (let c = 0; c < n; c++) { const big = rng() < .12 ? 2.6 : 1; woods.push({ x: (rng() * 2 - 1) * (ARENA - 15), z: (rng() * 2 - 1) * (ARENA - 15), n: Math.round((8 + rng() * 22) * big * big), R: (12 + rng() * 18) * big, kind: someKind(rng()), seed: rng() * 1e9 | 0 }); }
  woodNear = nearList(woods, 150);
}
function treeOf(id) { growCell(Math.floor(id / 1000)); return treeById.get(id); }
function growCell(id) {
  if (cells.has(id)) return; cells.set(id, 1);
  const n = cellsN(), ix = id % n, iz = Math.floor(id / n), x0 = -MAP + ix * TC, z0 = -MAP + iz * TC, cx = x0 + TC / 2, cz = z0 + TC / 2, rng = mulberry32(worldSeed ^ Math.imul(id + 7, 48271)), kinds = {}, at = [], rocks = [[], []]; let count = 0;
  const road = (x, z, d) => { if (!roadW) return false; const N = SEG + 1; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (roadW[clamp(Math.round((z + b * d + MAP) / CELL), 0, SEG) * N + clamp(Math.round((x + a * d + MAP) / CELL), 0, SEG)] > 30) return true; return false; };
  const here = (x, z) => x >= x0 && x < x0 + TC && z >= z0 && z < z0 + TC && Math.abs(x) < ARENA - 2 && Math.abs(z) < ARENA - 2;
  const clear = (l, x, z, R) => l.every(p => Math.hypot(p.x - x, p.z - z) > R);
  const free = (x, z, spot, gap) => clear(spawnNear(x, z), x, z, spot) && clear(lampNear(x, z), x, z, spot * .6) && ruinNear(x, z).every(r => Math.hypot(r.x - x, r.z - z) > r.r + gap) && !road(x, z, 5);
  const tree = (x, z, kind, s, ry) => {
    if (count > 990 || !here(x, z)) return; const g = groundAt(x, z); if (g < WATER_Y + .7 || !free(x, z, 15, 0)) return;
    for (const o of gridQuery(x, z, 3)) if ((o.cell === id || o.cell === undefined) && Math.hypot(o.x - x, o.z - z) < (o.type === 'tree' ? 2.6 : Math.min(8, o.r || 1) + 1.5)) return;
    if (kind === 'palm' && g > WATER_Y + 5) kind = 'cactus';
    const o = { type: 'tree', cell: id, id: id * 1000 + count++, kind, x, z, y: g - .2, s, ry, alive: true, idx: trees.length, r: 2.4 * s, fall: 0 };
    trees.push(o); treeById.set(o.id, o); gridAdd(o); (kinds[kind] ||= []).push(o);
  };
  for (const w of woodNear(cx, cz)) {
    if (Math.abs(w.x - cx) > TC / 2 + w.R || Math.abs(w.z - cz) > TC / 2 + w.R) continue; const q = mulberry32(w.seed);
    for (let i = 0; i < w.n; i++) { const a = q() * TAU, d = Math.sqrt(q()) * w.R, s = .75 + q() * .65, mix = q(), k = q(), ry = q() * TAU; tree(w.x + Math.cos(a) * d, w.z + Math.sin(a) * d, mix < .12 ? someKind(k) : w.kind, s, ry); }
  }
  for (let i = 0; i < 8; i++) { const a = rng(), b = rng(), k = rng(), s = .75 + rng() * .65, ry = rng() * TAU; tree(x0 + a * TC, z0 + b * TC, someKind(k), s, ry); }
  const v = (ix + iz * 2) % 3, rock = (x, z, s, solid) => { const g = groundAt(x, z), y = g - s * .3; _q.setFromEuler(_e.set(rng() * TAU, rng() * TAU, rng() * TAU)); _s.set(s * (.9 + rng() * .4), s * (.55 + rng() * .4), s * (.9 + rng() * .4)); if (!here(x, z)) return;
    rocks[s > .95 ? 0 : 1].push(new THREE.Matrix4().compose(_v1.set(x, y, z), _q, _s)); gridAdd({ type: 'rock', cell: id, x, y, z, r: Math.max(_s.x, _s.y, _s.z) * .85, cr: solid ? Math.min(_s.x, _s.z) * .95 : 0 }); };
  for (let i = 0; i < 5; i++) { const x = x0 + rng() * TC, z = z0 + rng() * TC, s = rng() < .25 ? 2.6 + rng() * 2 : 1 + rng() * 1.6, more = rng() < .5; if (!here(x, z) || !free(x, z, 18, 7)) continue; rock(x, z, s, s > 1.3); if (more) for (let k = 0; k < 3; k++) rock(x + (rng() * 8 - 4), z + (rng() * 8 - 4), .4 + rng() * .5, false); }
  for (const r of ruinNear.all(cx, cz, TC * .71 + 12)) if (here(r.x, r.z)) for (let i = 0; i < 8; i++) { const a = rng() * TAU, d = rng() * r.r; rock(r.x + Math.cos(a) * d, r.z + Math.sin(a) * d, .3 + rng() * .5, false); }
  const col = new THREE.Color(), show = (im, max, min = 0) => { im.matrixAutoUpdate = false; world.add(cullAt(im, cx, cz, max, min)); return im; };
  rocks.forEach((l, k) => { if (!l.length) return; const im = new THREE.InstancedMesh(rockGeos[v], rockMat, l.length); l.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; show(im, k ? 260 : 600); });
  const near = { low: 150, medium: 190, high: 235 }[qName];
  for (const [kind, list] of Object.entries(kinds)) {
    const K = LOOK.treeKind(kind, MAX_ANISO, qName === 'low'), n = list.length, mk = (g, m) => new THREE.InstancedMesh(g, m, n), t = mk(K.trunk, K.bark), c = K.crown && mk(K.crown, K.leaf), ims = c ? [t, c, mk(K.farTrunk, K.bark), mk(K.farCrown, K.leaf)] : [t, mk(K.farTrunk, K.bark)];
    for (const g of [K.trunk, K.crown, K.farTrunk, K.farCrown]) if (g) g.userData.keep = true;
    list.forEach((o, i) => { o.i = i; o.ims = ims; setTreeMatrix(o); if (!c) return; if (kind === 'palm') col.setScalar(1.5); else { const [h, s, l] = TH.leaf[kind]; col.setHSL(h + (Math.random() - .5) * .05, s, l + (Math.random() - .5) * .1).multiplyScalar(2.1); } c.setColorAt(i, col); ims[3].setColorAt(i, col); });
    ims.forEach((im, k) => { const isFar = k >= (c ? 2 : 1); im.castShadow = !isFar; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.computeBoundingSphere(); im.boundingSphere.radius += 6; show(im, isFar ? (k === 2 && c ? 600 : 1500) : near, isFar ? near : 0); });
  }
  if (TH.leaf.bush) {
    const add = (x, z) => { if (here(x, z) && groundAt(x, z) > WATER_Y + .6 && grassyAt(x, z) > .5 && !road(x, z, 4) && clear(spawnNear(x, z), x, z, 9)) at.push([x, z]); };
    if (!TH.snow && !TH.dunes) for (const l of Object.values(kinds)) for (const t of l) if (rng() < .4) { const a = rng() * TAU, d = 1.6 + rng() * 3; add(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d); }
    for (let i = 0; i < 12; i++) add(x0 + rng() * TC, z0 + rng() * TC);
    if (at.length) { const K = LOOK.treeKind('bush', MAX_ANISO, qName === 'low'), im = new THREE.InstancedMesh(K.crown, K.leaf, at.length); K.crown.userData.keep = true; at.forEach(([x, z], i) => { const s = .55 + rng() * .5, [h, sa, l] = TH.leaf.bush; im.setMatrixAt(i, _m.compose(_v1.set(x, groundAt(x, z) - .1, z), _q.setFromAxisAngle(UP, rng() * TAU), _s.set(s, s * .85, s))); im.setColorAt(i, col.setHSL(h + (rng() - .5) * .06, sa, l + (rng() - .5) * .1).multiplyScalar(2.1)); }); im.castShadow = im.receiveShadow = true; show(im, 260); }
  }
}
// everything around the tanks at once (they drive and shoot there), then two squares in every picture, the nearest first, as far as trees are seen
function growCells(all = false) {
  if (!BIG) return; const n = cellsN(), each = (x, z, R, f) => { for (let k = Math.max(0, Math.floor((z - R + MAP) / TC)); k <= Math.min(n - 1, Math.floor((z + R + MAP) / TC)); k++) for (let i = Math.max(0, Math.floor((x - R + MAP) / TC)); i <= Math.min(n - 1, Math.floor((x + R + MAP) / TC)); i++) if (!cells.has(k * n + i)) f(k * n + i, Math.hypot(-MAP + (i + .5) * TC - x, -MAP + (k + .5) * TC - z)); };
  if (all || --cellScan <= 0) {
    cellScan = 12; for (const t of tanks) if (!t.out) each(t.pos.x, t.pos.z, 80, id => growCell(id));
    const R = { low: 650, medium: 900, high: 1150 }[qName], want = new Map(); for (const h of humans) each(h.cam.position.x, h.cam.position.z, R, (id, d) => { if (d < R + 80) want.set(id, Math.min(d, want.get(id) ?? 1e9)); });
    for (const t of tanks) if (!t.out && t.isBot) each(t.pos.x, t.pos.z, 260, (id, d) => { if (!want.has(id)) want.set(id, d + 200); });
    cellQ = [...want].sort((a, b) => b[1] - a[1]);
  }
  for (let k = 0; cellQ.length && (k < 2 || cellQ[cellQ.length - 1][1] < 330); k++) growCell(cellQ.pop()[0]);
}
// low bushes, only to look at
function placeBushes(rng) {
  if (!TH.leaf.bush) return;
  const K = LOOK.treeKind('bush', MAX_ANISO, qName === 'low'), at = []; K.crown.userData.keep = true;
  const spawnNear = nearList(spawns), many = (MAP / 200) ** 2 * (BIG ? .7 : 1);
  const add = (x, z) => { if (Math.abs(x) < ARENA && Math.abs(z) < ARENA && groundAt(x, z) > WATER_Y + .6 && grassyAt(x, z) > .5 && spawnNear(x, z).every(s => Math.hypot(s.x - x, s.z - z) > 9) && !pointObstacle(x, groundAt(x, z) + .5, z)) at.push({ x, z }); };
  if (TH.snow || TH.dunes) { for (let i = 0; i < 60 * many; i++) add((rng() * 2 - 1) * ARENA, (rng() * 2 - 1) * ARENA); }
  else for (const t of trees) if (rng() < .45) { const a = rng() * TAU, d = 1.6 + rng() * 3; add(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d); }
  for (let i = 0; i < 120 * many; i++) add((rng() * 2 - 1) * ARENA, (rng() * 2 - 1) * ARENA);
  const col = new THREE.Color();
  for (const cell of byCell(at, BIG ? 150 : 400)) {
    const im = new THREE.InstancedMesh(K.crown, K.leaf, cell.l.length);
    cell.l.forEach(({ x, z }, i) => { const s = .55 + rng() * .5, [h, sa, l] = TH.leaf.bush; im.setMatrixAt(i, _m.compose(_v1.set(x, groundAt(x, z) - .1, z), _q.setFromAxisAngle(UP, rng() * TAU), _s.set(s, s * .85, s))); im.setColorAt(i, col.setHSL(h + (rng() - .5) * .06, sa, l + (rng() - .5) * .1).multiplyScalar(2.1)); });
    im.castShadow = im.receiveShadow = true; world.add(cullAt(im, cell.x, cell.z, BIG ? 260 : 1e9));
  }
}
function setTreeMatrix(o) {
  _q.setFromAxisAngle(UP, o.ry);
  if (o.fall > 0) { _q2.setFromAxisAngle(_v2.set(o.fdz, 0, -o.fdx), o.fall); _q.premultiply(_q2); }
  _s.set(o.s, o.s, o.s);
  _m.compose(_v1.set(o.x, o.y - o.fall * .3, o.z), _q, _s);
  for (const im of o.ims) { im.setMatrixAt(o.i, _m); im.instanceMatrix.needsUpdate = true; }
}
function knockTree(o, dx, dz) {
  if (!o.alive) return;
  o.alive = false; const l = Math.hypot(dx, dz) || 1; o.fdx = dx / l; o.fdz = dz / l; o.fallT = 0;
  fallingTrees.push(o);
  netEv(['t', o.id ?? o.idx, r2(o.fdx), r2(o.fdz)]);
  Sfx.crack(_v1.set(o.x, o.y + 2, o.z));
  for (let i = 0; i < 10; i++) smokeP.emit(o.x + rand(-1, 1), o.y + rand(0, 1), o.z + rand(-1, 1), rand(-2, 2), rand(.5, 2), rand(-2, 2), rand(1, 2), 1, 4, .55, .48, .38, .45, .6, .55, .45, 0, 1.2);
}
const barrelGeo = new THREE.CylinderGeometry(.45, .45, 1.25, 14).translate(0, .625, 0);
const barrelMat = new THREE.MeshStandardMaterial({
  map: canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#a3241b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5c120c'; g.fillRect(0, 10, w, 4); g.fillRect(0, h - 14, w, 4);
    g.fillStyle = '#e8c23a'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('⚠', w / 2, h / 2 + 8);
    speckle(g, w, h, 30);
  }), roughness: .55, metalness: .5
});
function placeBarrels(rng, ruins) {
  for (const r of ruins) {
    if (rng() < .3) continue;
    const a = rng() * TAU, d = r.r + 1 + rng() * 3, cx = r.x + Math.cos(a) * d, cz = r.z + Math.sin(a) * d;
    const n = 2 + (rng() * 3 | 0), group = new THREE.Group(); world.add(cullAt(group, cx, cz, BIG ? 420 : 1e9));
    for (let i = 0; i < n; i++) {
      const x = cx + (rng() * 3.2 - 1.6), z = cz + (rng() * 3.2 - 1.6);
      if (groundAt(x, z) < WATER_Y + .3 || pointObstacle(x, groundAt(x, z) + .6, z)) continue;
      const m = new THREE.Mesh(barrelGeo, barrelMat); const y = groundAt(x, z) - .05;
      m.position.set(x, y, z); m.rotation.y = rng() * TAU; m.castShadow = m.receiveShadow = true; group.add(m);
      const o = { type: 'barrel', x, z, y, alive: true, mesh: m, r: .6, respawn: 0 };
      barrels.push(o); gridAdd(o);
    }
  }
}
// Grass grows around the players: squares of 50 m are planted when somebody comes near and taken away behind him
let grassKit = null; const lawn = new Map(), spare = [];
const LAWN = 50;
function grassDrop() { for (const c of lawn.values()) spare.push(c); lawn.clear(); for (const c of spare) for (const im of c.ims) { scene.remove(im); im.dispose(); } spare.length = 0; }
function plant(ix, iz) {
  const rng = mulberry32(worldSeed ^ Math.imul(ix + 512, 7919) ^ Math.imul(iz + 512, 104729)), G = TH.grass, fl = [0xffffff, 0xffe25a, 0xf6a3c8, 0x9db8ff], col = plant.col ||= new THREE.Color();
  const nG = Math.round(1350 * G.n), nF = Math.round(40 * (TH.flowers || 0));
  const c = spare.pop() || { ims: [[grassKit.grass, nG], [grassKit.flower, nF]].filter(k => k[1]).map(([kit, n]) => { kit.geo.userData.keep = true; const im = new THREE.InstancedMesh(kit.geo, kit.mat, n); im.receiveShadow = true; im.boundingSphere = new THREE.Sphere(); return im; }) };
  c.ims.forEach((im, k) => {
    const low = k ? .1 : -.2, size = k ? .75 : .85, tries = k ? nF : nG; let n = 0, y0 = 1e9, y1 = -1e9;
    for (let t = 0; t < tries; t++) {
      const x = -MAP + (ix + rng()) * LAWN, z = -MAP + (iz + rng()) * LAWN, y = groundAt(x, z);
      if (y < WATER_Y + .7 || grassyAt(x, z) < .55 || noise.fbm(x * .03 + 200, z * .03, 2) < low) continue;
      const s = size * (.6 + rng() * .8); _q.setFromAxisAngle(UP, rng() * TAU); _s.set(s, s * (.7 + rng() * .6), s);
      im.setMatrixAt(n, _m.compose(_v1.set(x, y - .05, z), _q, _s)); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      im.setColorAt(n++, k ? col.set(fl[rng() * fl.length | 0]) : col.setHSL(G.h + (rng() - .5) * .05, G.s, G.l + (rng() - .5) * .12).multiplyScalar(1.55));
    }
    im.userData.full = n; im.count = Math.round(n * Q.grass); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.boundingSphere.center.set(-MAP + (ix + .5) * LAWN, n ? (y0 + y1) / 2 : 0, -MAP + (iz + .5) * LAWN); im.boundingSphere.radius = 37 + (n ? (y1 - y0) / 2 : 0); scene.add(im);
  });
  c.x = -MAP + (ix + .5) * LAWN; c.z = -MAP + (iz + .5) * LAWN; return c;
}
function growGrass(cams) {
  if (!TH.grass) return; grassKit ||= LOOK.grassAssets(MAX_ANISO);
  const R = Q.grassDist + 45 + (cams[0] === menuCam ? 160 : 0), n = 2 * MAP / LAWN, want = [];
  for (const [k, c] of lawn) if (cams.every(q => Math.hypot(q.position.x - c.x, q.position.z - c.z) > R + 60)) { lawn.delete(k); for (const im of c.ims) scene.remove(im); spare.push(c); }
  for (const q of cams) {
    const cx = (q.position.x + MAP) / LAWN - .5, cz = (q.position.z + MAP) / LAWN - .5, r = R / LAWN;
    for (let iz = Math.max(0, Math.ceil(cz - r)); iz <= Math.min(n - 1, cz + r); iz++) for (let ix = Math.max(0, Math.ceil(cx - r)); ix <= Math.min(n - 1, cx + r); ix++) {
      const d = Math.hypot(ix - cx, iz - cz); if (d < r && !lawn.has(iz * 1000 + ix)) want.push([d, ix, iz]);
    }
  }
  if (!want.length) return; want.sort((a, b) => a[0] - b[0]);
  const some = want[0][0] < 1.3 ? 1e9 : 1;       // somebody is put on a new place: all at once
  for (const [, ix, iz] of want.slice(0, some)) if (!lawn.has(iz * 1000 + ix)) lawn.set(iz * 1000 + ix, plant(ix, iz));
}
function applyGrassDensity() { for (const c of lawn.values()) for (const im of c.ims) im.count = Math.round(im.userData.full * Q.grass); }
// what is drawn for this camera, and how finely
function cullWorld(cam, zoom) {
  const x = cam.position.x, z = cam.position.z, flat = cam.isOrthographicCamera, R = Q.grassDist + 35 + (cam === menuCam ? 160 : 0), f = (qName === 'low' ? .7 : 1);
  for (const c of lawn.values()) { const on = !flat && Math.hypot(x - c.x, z - c.z) < R; for (const im of c.ims) im.visible = on && im.count > 0; }
  for (const c of cullables) { const d = Math.hypot(x - c.x, z - c.z) / zoom; c.o.visible = d >= c.min && d < c.max; }
  const seen = flat ? 1e9 : 2.2 / scene.fog.density;
  for (const c of ground) {
    const real = Math.hypot(x - c.x, z - c.z), d = real / zoom / f, L = d < 270 ? 0 : d < 620 ? 1 : d < 1150 ? 2 : 3;
    if (!c.fine && L < 2 && !flat && (groundFine < 2 || real < 260)) { c.fine = groundPiece(c.cx, c.cz, 1); groundFine++; }
    const on = real < seen + GS * CELL, useFine = c.fine && (L < 2 || !c.rough);
    if (c.fine) { c.fine.visible = on && useFine; if (useFine) c.fine.geometry.setDrawRange(FINE.lods[L].start, FINE.lods[L].count); }
    if (c.rough) { c.rough.visible = on && !useFine; const q = COARSE.lods[L > 2 ? 1 : 0]; c.rough.geometry.setDrawRange(q.start, q.count); }
  }
}
const PICK_CSS = { repair: '#7dff6a', rapid: '#ffb340', mine: '#ff8d6a', smoke: '#e3eaee', strike: '#7fc4ff' };
const pickupMats = {
  repair: new THREE.MeshStandardMaterial({ map: crateTex('✚', '#7dff6a'), roughness: .6, emissive: 0x1c5a12, emissiveIntensity: .6 }),
  rapid: new THREE.MeshStandardMaterial({ map: crateTex('⚡', '#ffb340'), roughness: .6, emissive: 0x5a3a10, emissiveIntensity: .6 }),
  ...Object.fromEntries([['mine', '✹', 0x5a2010], ['smoke', '☁', 0x3a4448], ['strike', '✈', 0x103a5a]].map(([k, s, c]) => [k, new THREE.MeshStandardMaterial({ map: crateTex(s, PICK_CSS[k]), roughness: .6, emissive: c, emissiveIntensity: .6 })])),
};
const crateGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
function placePickups(spots) {
  for (const p of pickups) scene.remove(p.holder);
  pickups = spots.map((s, i) => {
    const l = BIG ? ['repair', 'mine', 'rapid', 'repair', 'smoke', 'strike', 'rapid'] : ['repair', 'mine', 'rapid', 'smoke', 'strike'], type = l[i % l.length];
    const m = new THREE.Mesh(crateGeo, pickupMats[type]); m.castShadow = true; const holder = new THREE.Group(); holder.add(m); scene.add(holder); cullAt(holder, s.x, s.z, BIG ? 420 : 1e9);
    return { holder, x: s.x, z: s.z, y: groundAt(s.x, s.z), type, active: true, respawn: 0, mesh: m };
  });
}

/* decals (scorch marks) */
const decalGeo = new THREE.PlaneGeometry(1, 1);
for (let i = 0; i < 40; i++) {
  const mat = new THREE.MeshStandardMaterial({ map: scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1, color: 0x222222 });
  const m = new THREE.Mesh(decalGeo, mat); m.visible = false; m.receiveShadow = true; scene.add(m);
  decals.push({ mesh: m, t: 0 });
}
let decalIdx = 0;
function addScorch(x, z, size) {
  const d = decals[decalIdx++ % decals.length];
  groundNormal(x, z, _v2);
  d.mesh.position.set(x, groundAt(x, z) + .12, z);
  d.mesh.quaternion.setFromUnitVectors(_v3.set(0, 0, 1), _v2);
  d.mesh.rotateZ(Math.random() * TAU);
  d.mesh.scale.setScalar(size); d.mesh.visible = true; d.mesh.material.opacity = 1; d.t = 30;
}

/* =====================================================================
   Tank model
   ===================================================================== */
const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c2d2e, roughness: .7, metalness: .55, envMapIntensity: .6 });
const steelMat = new THREE.MeshStandardMaterial({ color: 0x6a6d70, roughness: .38, metalness: .85, envMapIntensity: .8 });
const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c0, emissiveIntensity: 2.5 });
const lampCone = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying float vK; void main(){ vK = -position.z; vK = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float vK; void main(){ gl_FragColor = vec4(vec3(1., .82, .5) * .17 * smoothstep(9., .5, vK), 1.); }' });
const charMat = new THREE.MeshStandardMaterial({ color: 0x151311, roughness: 1, metalness: .2 });
function P(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  geo.applyMatrix4(_m.compose(_v1.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1)));
  return geo.index ? geo.toNonIndexed() : geo;
}
// V3: burnt and scratched paint that grows with the damage (uDmg 0..1)
function wearable(mat) {
  const u = mat.userData.dmg = { value: 0 };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDmg = u; sh.uniforms.uTime = LOOK.U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO; uniform float uDmg, uTime;
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + 1.), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float nb = n3(vO * 1.15) * .65 + n3(vO * 3.7) * .35, burn = smoothstep(1.02 - uDmg * .42, 1.1 - uDmg * .36, nb + .28), scr = step(.8 - uDmg * .16, n3(vec3(vO.x * 9., vO.y * 26., vO.z * 2.2))) * smoothstep(.05, .5, uDmg);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .41, .39), scr * .75); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .025, .022), burn * .94);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.3, .2, .02) * smoothstep(.72, 1., uDmg) * smoothstep(.7, .84, n3(vO * 4.2 + vec3(0., uTime * .25, 0.))) * burn;');
  };
  return mat;
}
const numberTex = new Map();
function numberPlate(n) {
  if (!numberTex.has(n)) numberTex.set(n, canvasTex(128, 64, (g, w, h) => { g.font = "700 60px 'Black Ops One', Impact, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(10,10,10,.55)'; g.strokeText(n, w / 2, h / 2 + 3); g.fillStyle = '#f2efe4'; g.fillText(n, w / 2, h / 2 + 3); }, { repeat: false }));
  return numberTex.get(n);
}
const canvasMat = new THREE.MeshStandardMaterial({ color: 0x77704f, roughness: 1, envMapIntensity: .4 });
const cyl = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
function buildTankModel(colorHex, number = '') {
  const bodyMat = wearable(new THREE.MeshStandardMaterial({ map: camoTexture(colorHex), roughness: .62, metalness: .25, envMapIntensity: .8 }));
  bodyMat.map.repeat.set(.75, .75);
  const tL = trackTex.clone(), tR = trackTex.clone(); tL.needsUpdate = tR.needsUpdate = true;
  const trackMatL = new THREE.MeshStandardMaterial({ map: tL, roughness: .85, metalness: .45, color: 0xaaaaaa });
  const trackMatR = new THREE.MeshStandardMaterial({ map: tR, roughness: .85, metalness: .45, color: 0xaaaaaa });
  const flagMat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });

  const root = new THREE.Group(), hull = new THREE.Group(), turret = new THREE.Group(), gun = new THREE.Group(), barrel = new THREE.Group(), tip = new THREE.Object3D();
  root.add(hull); hull.add(turret); turret.position.set(0, 1.38, -.35); turret.add(gun); gun.position.set(0, .5, 2.2); gun.add(barrel); barrel.add(tip); tip.position.set(0, 0, 5.35);
  const meshes = [];
  const mk = (parent, geos, mat) => { if (!geos.length) return; const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = m.receiveShadow = true; parent.add(m); meshes.push(m); return m; };

  // --- hull ---
  const hb = [], hd = [], hs = [], hl = [], trL = [], trR = [], sk = [[], []], bx = [[], []], hc = [];
  const sh = new THREE.Shape();
  sh.moveTo(-3.2, .5); sh.lineTo(-3.38, 1.38); sh.lineTo(2.25, 1.38); sh.lineTo(3.45, .86); sh.lineTo(3.05, .45); sh.lineTo(-2.95, .45); sh.lineTo(-3.2, .5);
  const hg = new THREE.ExtrudeGeometry(sh, { depth: 2.3, bevelEnabled: true, bevelThickness: .06, bevelSize: .06, bevelSegments: 1 });
  hg.rotateY(-Math.PI / 2); hg.translate(1.15, 0, 0); hb.push(hg.index ? hg.toNonIndexed() : hg);
  for (const sx of [-1, 1]) {
    hb.push(P(boxUV(.95, .08, 6.95, 1.5), sx * 1.55, 1.33, -.02));          // fender
    for (let i = 0; i < 5; i++) sk[sx < 0 ? 0 : 1].push(P(boxUV(.08, .54, 1.14, 1.5), sx * 2.02, 1.05, -2.5 + i * 1.2, 0, 0, sx * -.04));   // V3: skirt in plates, falls off
    bx[sx < 0 ? 0 : 1].push(P(boxUV(.9, .34, 1.1, 1.5), sx * 1.5, 1.54, -2.3));                                                         // stowage box, too
    hd.push(P(boxUV(.94, .04, .06, 1), sx * 1.5, 1.6, -2.05)); hd.push(P(boxUV(.94, .04, .06, 1), sx * 1.5, 1.6, -2.55));                // its straps
    for (let i = 0; i < 6; i++) hd.push(P(new THREE.TorusGeometry(.36, .045, 5, 16), sx * 1.84, .43, -2.3 + i * .92, 0, Math.PI / 2, 0));   // tyres
    hs.push(P(cyl(.028, .028, 1.5, 6), sx * 1.62, 1.41, .5, Math.PI / 2)); hd.push(P(boxUV(.2, .03, .3, 1), sx * 1.62, 1.41, 1.32));       // shovel
    hd.push(P(boxUV(.03, .26, .03, 1), sx * 1.02, 1.34, 2.62, -.44)); hd.push(P(boxUV(.03, .26, .03, 1), sx * .68, 1.34, 2.62, -.44)); hd.push(P(boxUV(.37, .03, .03, 1), sx * .85, 1.47, 2.58, -.44));   // lamp guard
    const tr = sx < 0 ? trR : trL;  // +x is the tank's left side
    tr.push(P(boxUV(.78, .1, 5.7, 2, true), sx * 1.5, .05, 0));
    tr.push(P(boxUV(.78, .1, 5.7, 2, true), sx * 1.5, .99, 0));
    for (const ez of [-2.85, 2.85]) { const c = cyl(.47, .47, .78, 16); const uv = c.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 1.5); tr.push(P(c, sx * 1.5, .52, ez, 0, 0, Math.PI / 2)); }
    for (let i = 0; i < 6; i++) {
      const z = -2.3 + i * .92;
      hd.push(P(cyl(.37, .37, .64, 16), sx * 1.5, .43, z, 0, 0, Math.PI / 2));
      hs.push(P(cyl(.17, .2, .7, 10), sx * 1.5, .43, z, 0, 0, Math.PI / 2));
    }
    hs.push(P(cyl(.3, .3, .82, 12), sx * 1.5, .55, -2.85, 0, 0, Math.PI / 2));  // sprocket hub
    hd.push(P(cyl(.14, .14, .3, 8), sx * .85, 1.26, 2.48, Math.PI / 2 - .44));    // headlight housing
    hl.push(P(cyl(.11, .11, .04, 10), sx * .85, 1.33, 2.62, Math.PI / 2 - .44));  // lamp
    hd.push(P(boxUV(.2, .14, .22, 1), sx * .6, .58, 3.15));                      // tow hooks
    hd.push(P(cyl(.08, .1, .55, 8), sx * .7, 1.25, -3.3, Math.PI / 2 + .3));      // exhaust
  }
  hd.push(P(boxUV(1.5, .06, .7, 1), 0, 1.13, 2.86, .44));        // spare track on glacis
  hd.push(P(boxUV(1.6, .08, 1.3, 1), 0, 1.42, -2.3));           // engine grille
  hd.push(P(boxUV(1.4, .05, .05, 1), 0, 1.47, -1.9)); hd.push(P(boxUV(1.4, .05, .05, 1), 0, 1.47, -2.3)); hd.push(P(boxUV(1.4, .05, .05, 1), 0, 1.47, -2.7));
  hc.push(P(cyl(.2, .2, 2.1, 12), 0, 1.58, -3.05, 0, 0, Math.PI / 2));  // rolled tarp
  hd.push(P(boxUV(.5, .14, .55, 1), .55, 1.42, 1.85));          // driver hatch
  hs.push(P(boxUV(.3, .08, .12, 1), .55, 1.52, 2.15));          // driver vision block
  // V3: armour blocks on the front, tow cable, grille ribs, jerrycans at the back
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) hb.push(P(boxUV(.33, .1, .36, 1), -.92 + i * .37, 1.24 - r * .19, 2.62 + r * .4, .44));
  hd.push(P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.95, 1.43, -1.2], [-1.02, 1.44, .2], [-.8, 1.44, 1.5], [0, 1.44, 1.78], [.2, 1.43, 1.2]].map(p => new THREE.Vector3(...p))), 24, .035, 6)));
  for (let i = 0; i < 6; i++) hd.push(P(boxUV(1.36, .035, .05, 1), 0, 1.475, -2.82 + i * .2));
  for (const x of [-.55, .55]) hc.push(P(boxUV(.42, .5, .2, 1), x, 1.06, -3.48));
  const skirts = sk.map(g => mk(hull, g, bodyMat)), boxes = bx.map(g => mk(hull, g, bodyMat)); mk(hull, hc, canvasMat);
  mk(hull, hb, bodyMat); mk(hull, hd, darkMat); mk(hull, hs, steelMat); mk(hull, hl, lampMat);
  if (TH.lamps) for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(1.7, 9, 20, 1, true).translate(0, -4.5, 0).rotateX(-Math.PI / 2 + .06), lampCone); c.position.set(sx * .85, 1.33, 2.7); hull.add(c); c.renderOrder = 5;
  }
  const trackMeshL = mk(hull, trL, trackMatL), trackMeshR = mk(hull, trR, trackMatR);

  // --- turret ---
  const tb = [], td = [], ts = [], tc = [];
  const ts2 = new THREE.Shape();
  const pts = [[-.72, 2.0], [.72, 2.0], [1.38, 1.15], [1.5, -.75], [1.22, -1.68], [-1.22, -1.68], [-1.5, -.75], [-1.38, 1.15]];
  ts2.moveTo(pts[0][0], -pts[0][1]); for (let i = 1; i < pts.length; i++) ts2.lineTo(pts[i][0], -pts[i][1]); ts2.lineTo(pts[0][0], -pts[0][1]);
  const tg = new THREE.ExtrudeGeometry(ts2, { depth: .52, bevelEnabled: true, bevelThickness: .24, bevelSize: .24, bevelSegments: 1 });
  tg.rotateX(-Math.PI / 2); tg.translate(0, .24, 0); tb.push(tg.index ? tg.toNonIndexed() : tg);
  tb.push(P(boxUV(1.05, .66, .5, 1.5), 0, .5, 2.2));                     // mantlet
  tb.push(P(boxUV(2.3, .55, .75, 1.5), 0, .45, -2.05));                  // bustle
  td.push(P(boxUV(2.5, .06, .9, 1), 0, .82, -2.35));                     // rack
  td.push(P(cyl(.44, .5, .34, 16), -.58, 1.12, -.5));                    // cupola
  ts.push(P(cyl(.4, .42, .08, 16), -.58, 1.33, -.55, -.12));             // hatch
  td.push(P(boxUV(.36, .3, .5, 1), .7, 1.1, .85));                       // sight
  ts.push(P(boxUV(.3, .2, .03, 1), .7, 1.12, 1.11));                     // sight glass
  td.push(P(cyl(.05, .05, 1.0, 8), -.58, 1.42, -.05, Math.PI / 2));      // MG
  td.push(P(cyl(.015, .02, 3.3, 5), -1.0, 2.6, -1.35));                  // antenna
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) td.push(P(cyl(.08, .08, .38, 8), sx * (1.2 + i * .07), .78, 1.15 - i * .22, .5, 0, -sx * .5));
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) tb.push(P(boxUV(.16, .42, .5, 1), sx * (1.12 + i * .13), .54, 1.62 - i * .56, 0, sx * (.55 - i * .2)));    // V3: armour blocks on the cheeks
  for (let i = 0; i < 5; i++) td.push(P(boxUV(.1, .08, .08, 1), -.58 + Math.cos(i * .75 + .1) * .46, 1.24, -.5 + Math.sin(i * .75 + .1) * .46, 0, -i * .75));  // periscopes
  for (const x of [-1.2, 1.2]) for (const z of [-2.7, -1.95]) td.push(P(cyl(.02, .02, .4, 5), x, 1.0, z)); td.push(P(boxUV(2.4, .03, .03, 1), 0, 1.2, -2.78)); for (const x of [-1.2, 1.2]) td.push(P(boxUV(.03, .03, .85, 1), x, 1.2, -2.35));
  tc.push(P(boxUV(.6, .34, .6, 1), -.7, 1.02, -2.35)); tc.push(P(cyl(.17, .17, 1.2, 10), .35, 1.0, -2.4, 0, 0, Math.PI / 2)); mk(turret, tc, canvasMat);
  td.push(P(cyl(.012, .016, 2.4, 5), 1.05, 2.0, -1.3)); td.push(P(boxUV(.16, .16, .3, 1), -.58, 1.52, -.35)); ts.push(P(cyl(.3, .3, .06, 14), .55, .99, -.75));     // second antenna, ammunition box, loader's hatch
  mk(turret, tb, bodyMat); mk(turret, td, darkMat); mk(turret, ts, steelMat);
  if (number) for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.95, .48), new THREE.MeshStandardMaterial({ map: numberPlate(number), transparent: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(sx * 1.76, .5, -.42); m.rotation.y = sx * (Math.PI / 2 - .064); turret.add(m); m.userData.plate = true; }
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(.7, .42).translate(.36, 0, 0), flagMat); flag.position.set(-1.0, 4.0, -1.35); turret.add(flag);

  // --- gun ---
  const bb = [], bd = [];
  bb.push(P(cyl(.13, .17, 4.7, 16), 0, 0, 2.55, Math.PI / 2));
  bb.push(P(cyl(.22, .22, .85, 16), 0, 0, 2.7, Math.PI / 2));            // fume extractor
  bd.push(P(boxUV(.42, .32, .55, 1), 0, 0, 5.05));                       // muzzle brake
  bd.push(P(cyl(.2, .2, .2, 12), 0, 0, .45, Math.PI / 2));
  mk(barrel, bb, bodyMat); mk(barrel, bd, darkMat);

  return { root, hull, turret, gun, barrel, tip, meshes, trackMatL, trackMatR, flag, bodyMat, skirts, boxes };
}

/* =====================================================================
   V3: kinds of tanks, difficulty, modes
   ===================================================================== */
const KINDS = {
  tank:  { hp: 100, size: 1,    speed: 1,    dmg: 1,   load: 1 },
  scout: { hp: 65,  size: .82,  speed: 1.45, dmg: .7,  load: .8,  name: 'SCOUT' },
  heavy: { hp: 190, size: 1.16, speed: .7,   dmg: 1.3, load: 1.25, name: 'HEAVY' },
  boss:  { hp: 480, size: 1.42, speed: .62,  dmg: 1.5, load: 1,   name: 'BOSS' },
};
// how computer tanks fight: aiming error, seconds until the first shot, extra pause between shots, turret speed, driving, share of the damage, aiming ahead
const PLAY_KINDS = ['tank', 'scout', 'heavy'], KIND_TEXT = { tank: 'Normal: 100 armour', scout: 'Scout: fast, 65 armour, weaker gun', heavy: 'Heavy: slow, 190 armour, strong gun' };
const sendKind = () => { try { NET.conn?.dc?.send(JSON.stringify({ t: 'hi', kind: settings.kinds[0] })); } catch (e) { /* not connected */ } };
const SKILL = {
  easy:   { err: .085, react: [1.3, 2.3], pause: 1.6, turn: .5,  drive: .7, dmg: .6, lead: 0,  see: 170, repair: 35, cover: 0 },
  medium: { err: .035, react: [.3, .8],   pause: 0,   turn: 1,   drive: 1,  dmg: 1,  lead: 0,  see: 260, repair: 50, cover: .5 },
  hard:   { err: .010, react: [.08, .3],  pause: 0,   turn: 1.4, drive: 1,  dmg: 1,  lead: 1,  see: 330, repair: 70, cover: .85 },
};
const TEAMS = [{ name: 'BLUE TEAM', css: '#62a6ff', colors: [1, 7, 4, 5] }, { name: 'RED TEAM', css: '#ff6a52', colors: [0, 6, 3, 2] }];
let mode = 'ffa', skill = 'medium';
const W = { n: 0, left: 0, lives: 0, rest: 0, queue: [], best: 0 };       // the waves
const foes = (a, b) => a !== b && (a.team == null || a.team !== b.team);
const teamKills = k => tanks.reduce((s, t) => s + (t.team === k ? t.kills : 0), 0);

/* =====================================================================
   Tanks
   ===================================================================== */
let tanks = [], humans = [], shells = [], killFeed = [];
const debris = [];
function updateDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i]; d.t -= dt; d.v.y -= 20 * dt; d.o.position.addScaledVector(d.v, dt); if (d.s > .05) d.o.rotateOnWorldAxis(d.a, d.s * dt);
    const g = groundAt(d.o.position.x, d.o.position.z) + .12; if (d.o.position.y < g) { d.o.position.y = g; d.v.set(d.v.x * .4, Math.abs(d.v.y) * .25, d.v.z * .4); d.s *= .4; }
    if (d.t < 0) { scene.remove(d.o); d.o.geometry.dispose(); debris.splice(i, 1); }
  }
}
function clearDebris() { for (const d of debris) { scene.remove(d.o); d.o.geometry.dispose(); } debris.length = 0; }
// a destroyed tank returns, or not: in the waves enemies are gone, and players use up the lives they share
function comeBack(t) {
  if (mode === 'waves' && state === 'play') {
    if (t.waveFoe) { t.setOut(true); return; }
    if (W.lives <= 0) { t.respawnT = 1e9; return; }
    W.lives--;
  }
  t.spawn();
}
class Tank {
  constructor(slot, isBot, team = null, color = slot) {
    this.slot = slot; this.isBot = isBot; this.team = team; this.ci = color; this.color = COLORS[color % COLORS.length]; this.kind = 'tank'; this.K = KINDS.tank; this.maxHp = 100; this.out = false; this.waveFoe = false;
    this.name = isBot ? `AI-${this.color.name}` : `P${slot + 1} ${this.color.name}`;
    Object.assign(this, buildTankModel(this.color.hex, String(slot + 1)));
    this.origMats = this.meshes.map(m => m.material);
    scene.add(this.root);
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion();
    this.yaw = 0; this.speed = 0; this.yawVel = 0; this.turretYaw = 0; this.turretVel = 0; this.sightPitch = 0; this.pitchVel = 0; this.elev = .02; this.elevTarget = .02;
    this.pitch = 0; this.roll = 0; this.rock = 0; this.rockVel = 0; this.bob = 0;
    this.hp = 100; this.alive = true; this.reload = 0; this.kills = 0; this.deaths = 0; this.invuln = 0; this.rapid = 0; this.ammo = 0; this.wantAmmo = 0; this.item = null; this.itemPress = false; this.mapMode = 0; this.hitAt = -99;
    this.respawnT = 0; this.killedBy = null; this.lastHitBy = null;
    this.trackL = 0; this.trackR = 0; this.dustT = 0; this.smokeT = 0; this.recoil = 0; this.shake = 0;
    this.cam = new THREE.PerspectiveCamera(60, 1, .15, 9000); this.cam.rotation.order = 'YXZ';
    this.zoom = 1; this.zoomed = false; this.viewPan = 0;
    this.view = 'turret'; this.behind = 0; this.back = 13; this.eye = new THREE.Vector3(); this.aimPt = new THREE.Vector3();   // V2: seen from the turret or from behind
    this.msgs = []; this.hitMarker = 0; this.dmgDirs = []; this.lock = null; this.impact = null; this.range = 0;
    this.aimYaw = 0; this.ctrl = { throttle: 0, steer: 0, turret: 0, fire: false, zoom: false };
    this.inWater = false; this.wasReady = true; this.deadTurret = null;
    this.bot = isBot ? new Bot(this) : null;
    // networking: padIndex marks a human playing on THIS machine; remote = LAN peer (host side); ghost = mirrored from host (client side)
    this.padIndex = null; this.remote = null; this.ghost = false; this.life = 0; this.mAim = null;
  }
  get local() { return this.padIndex !== null; }
  get vs() { return SHELL_SPEED * (this.ammo ? .84 : 1); }
  get pct() { return this.hp / this.maxHp * 100; }
  setKind(k) { this.kind = KINDS[k] ? k : 'tank'; this.K = KINDS[this.kind]; this.maxHp = this.K.hp; this.root.scale.setScalar(this.K.size); if (this.waveFoe) this.name = this.K.name || 'TANK'; }
  setOut(on) { this.out = on; this.root.visible = !on; if (on) { this.alive = false; this.hp = 0; if (this.deadTurret) { scene.remove(this.deadTurret.obj); this.deadTurret = null; } } }
  dispose() {
    scene.remove(this.root); if (this.deadTurret) scene.remove(this.deadTurret.obj); if (this.engine) this.engine.stop();
    this.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.userData.plate) o.material.dispose(); } });
    for (const m of [this.bodyMat, this.trackMatL, this.trackMatR, this.flag.material]) { if (m.map) m.map.dispose(); m.dispose(); }
  }
  get center() { return _v4.set(0, 1.3 * this.K.size, 0).applyQuaternion(this.quat).add(this.pos); }

  spawn(sp) {
    if (!sp && BIG) {       // near the fight, but not in it: about 280 m from the nearest enemy, better near friends
      let bestD = -1e9; const on = tanks.filter(t => t !== this && !t.out), foe = on.filter(t => foes(t, this)), pal = on.filter(t => t.alive && !foes(t, this));
      const least = (l, s) => l.reduce((d, t) => Math.min(d, Math.hypot(t.pos.x - s.x, t.pos.z - s.z)), 1e5);
      for (const s of spawns) {
        const d = least(foe.length ? foe : on, s); let v = -Math.abs(d - 280) + rand(0, 70) - (d < 160 ? 600 : 0) - (least(on.filter(t => t.alive), s) < 9 ? 1e5 : 0);
        if (pal.length && !this.waveFoe) v -= Math.min(500, least(pal, s)) * .35;
        if (v > bestD) { bestD = v; sp = s; }
      }
    }
    if (!sp) {
      // furthest spawn from living enemies
      let best = null, bestD = -1;
      for (const s of spawns) {
        let d = 1e9; for (const t of tanks) if (foes(t, this) && t.alive) d = Math.min(d, Math.hypot(t.pos.x - s.x, t.pos.z - s.z));
        for (const t of tanks) if (t !== this && t.alive && Math.hypot(t.pos.x - s.x, t.pos.z - s.z) < 9) d -= 400;     // nobody on top of another
        d += Math.random() * 30;
        if (d > bestD) { bestD = d; best = s; }
      }
      sp = best;
    }
    this.pos.set(sp.x, groundAt(sp.x, sp.z), sp.z);
    const look = sp.look || (BIG && tanks.filter(t => t !== this && foes(t, this) && !t.out).sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0]?.pos) || { x: 0, z: 0 };
    this.yaw = Math.atan2(look.x - sp.x, look.z - sp.z) + rand(-.3, .3);
    this.speed = this.yawVel = this.turretYaw = this.turretVel = this.sightPitch = this.pitchVel = 0;
    this.setOut(false); this.hp = this.maxHp; this.alive = true; this.invuln = this.waveFoe ? 1.5 : 3; this.reload = .5; this.rapid = 0; if (!this.item && !this.waveFoe) this.item = { k: 'smoke', n: 1 };
    this.resetVisual();
    this.alignToGround(1, true);
    this.life++;
    netEv(['r', this.slot, this.life, this.kind]);
  }
  resetVisual() {
    this.meshes.forEach((m, i) => m.material = this.origMats[i]);
    if (this.deadTurret) { scene.remove(this.deadTurret.obj); this.deadTurret = null; }
    this.turret.position.set(0, 1.38, -.35); this.turret.rotation.set(0, 0, 0); this.hull.add(this.turret);
    this.flag.visible = true; for (const m of [...this.skirts, ...this.boxes]) m.visible = true; this.mark = null;
    this.lock = null; this.mAim = null; this.recoil = 0;
  }
  alignToGround(dt, snap = false) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), sx = Math.cos(this.yaw), sz = -Math.sin(this.yaw), p = this.pos;
    const hF = groundAt(p.x + fx * 2.8, p.z + fz * 2.8), hB = groundAt(p.x - fx * 2.8, p.z - fz * 2.8);
    const hS = groundAt(p.x + sx * 1.6, p.z + sz * 1.6), hN = groundAt(p.x - sx * 1.6, p.z - sz * 1.6), hC = groundAt(p.x, p.z);
    const tp = Math.atan2(hF - hB, 5.6), tr = Math.atan2(hS - hN, 3.2);
    const k = snap ? 1 : 1 - Math.exp(-dt * 9);
    this.pitch += (tp - this.pitch) * k; this.roll += (tr - this.roll) * k;
    const ty = Math.max((hF + hB + hS + hN) / 4, hC - .12);
    p.y = snap ? ty : p.y + (ty - p.y) * (1 - Math.exp(-dt * 16));
    this.quat.setFromEuler(_e.set(-this.pitch, this.yaw, this.roll, 'YXZ'));
  }
  update(dt, c) {
    this.ctrl = c;
    if (this.out) return;
    if (!this.alive) { this.updateDead(dt); return; }
    this.invuln = Math.max(0, this.invuln - dt); this.rapid = Math.max(0, this.rapid - dt);
    this.inWater = groundAt(this.pos.x, this.pos.z) < WATER_Y - .25;
    let target = c.throttle > 0 ? c.throttle * MAX_FWD * this.K.speed : c.throttle * MAX_REV * this.K.speed;
    if (this.inWater) target *= .5;
    const prev = this.speed;
    this.icy = onIce(this.pos.x, this.pos.z);
    this.speed = approach(this.speed, target, (this.icy ? .38 : 1) * (Math.abs(c.throttle) > .05 ? (Math.sign(target) !== Math.sign(this.speed) && Math.abs(this.speed) > .5 ? 16 : 7) : 5) * dt);
    this.speed -= Math.sin(this.pitch) * 7 * dt;
    const acc = (this.speed - prev) / Math.max(dt, 1e-4);
    const turnMax = 1.15 - .35 * Math.min(1, Math.abs(this.speed) / MAX_FWD);
    this.yawVel = approach(this.yawVel, c.steer * turnMax, (this.icy ? 1.6 : 4.5) * dt);
    this.yaw += this.yawVel * dt;
    // mouse aim sends absolute targets (world turret heading, sight pitch); steer the turret towards them
    let tIn = c.turret, pIn = c.pitch || 0;
    if (c.aimYaw != null && Math.abs(tIn) < .05 && !c.center) tIn = clamp(wrap(c.aimYaw - this.yaw - this.turretYaw) * 6, -1, 1);
    if (c.aimPitch != null && Math.abs(pIn) < .05 && !c.center) pIn = clamp((c.aimPitch - this.sightPitch) * 12, -1, 1);
    const tCmd = c.center && Math.abs(c.turret) < .1 ? clamp(-this.turretYaw * 3, -1, 1) : tIn;
    this.turretVel = approach(this.turretVel, tCmd * 1.25, 7 * dt);
    this.turretYaw = wrap(this.turretYaw + this.turretVel * dt);
    // gun elevation: the player tilts the sight, the gun follows (slower when zoomed in for precision)
    const pCmd = c.center && Math.abs(c.pitch || 0) < .1 ? clamp(-this.sightPitch * 4, -1, 1) : pIn;
    this.pitchVel = approach(this.pitchVel, pCmd * .42 / Math.sqrt(this.zoom), 6 * dt);
    this.sightPitch = clamp(this.sightPitch + this.pitchVel * dt, -.17, .42);
    if (this.sightPitch === -.17 || this.sightPitch === .42) this.pitchVel = 0;

    // move + collide
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.pos.x += fx * this.speed * dt; this.pos.z += fz * this.speed * dt;
    const push = { x: 0, z: 0 };
    for (const o of gridQuery(this.pos.x, this.pos.z, 6)) {
      if (o.type === 'tree' && o.alive && Math.hypot(o.x - this.pos.x, o.z - this.pos.z) < 2.7 + .45 * o.s && Math.abs(this.speed) > 2.2) {
        knockTree(o, o.x - this.pos.x + fx * this.speed * .3, o.z - this.pos.z + fz * this.speed * .3); this.speed *= .8; this.shake = Math.max(this.shake, .35); rumbleTank(this, .35, .3, 160); continue;
      }
      if (circlePush(o, this.pos.x, this.pos.z, 2.6, push)) {
        this.pos.x += push.x; this.pos.z += push.z;
        const into = -(push.x * fx + push.z * fz) * Math.sign(this.speed);
        if (into > 0) { if (Math.abs(this.speed) > 6) { this.shake = Math.max(this.shake, .4); rumbleTank(this, .5, .4, 160); } this.speed *= .6; }
      }
    }
    this.pos.x = clamp(this.pos.x, -ARENA, ARENA); this.pos.z = clamp(this.pos.z, -ARENA, ARENA);
    this.alignToGround(dt);

    // suspension rock
    this.rockVel += (-this.rock * 60 - this.rockVel * 7 - acc * .012) * dt; this.rock += this.rockVel * dt;
    this.bob += dt * Math.abs(this.speed);

    // tracks
    const vL = this.speed - this.yawVel * 1.5, vR = this.speed + this.yawVel * 1.5;
    this.trackMatL.map.offset.x -= vL * dt / 2; this.trackMatR.map.offset.x -= vR * dt / 2;

    // gun laying and reload
    this.elev = approach(this.elev, this.elevTarget, .7 * dt);
    const wasLoading = this.reload > 0;
    this.reload = Math.max(0, this.reload - dt);
    if (wasLoading && this.reload === 0 && this.local) Sfx.reloadClick(this.viewPan);
    if (c.ammo != null) this.ammo = c.ammo ? 1 : 0; if (c.item) useItem(this);
    if (c.fire && this.reload === 0 && countdown <= 0) this.fire();
    this.recoil = Math.max(0, this.recoil - dt * 2.2);
    this.zoomed = c.zoom; this.zoom = lerp(this.zoom, c.zoom ? 3.2 : 1, 1 - Math.exp(-dt * 12));

    this.emitFx(dt);
    this.syncVisual();
  }
  // V3: marks of both tracks on dry ground
  leaveMarks() {
    if (this.inWater || this.icy || onIce(this.pos.x, this.pos.z) || groundAt(this.pos.x, this.pos.z) < WATER_Y) { this.mark = null; return; }
    const s = this.K.size, sx = Math.cos(this.yaw) * 1.5 * s, sz = -Math.sin(this.yaw) * 1.5 * s, a = [this.pos.x + sx, this.pos.z + sz, this.pos.x - sx, this.pos.z - sz], m = this.mark;
    if (!m) { this.mark = a; return; }
    const d = Math.max(Math.hypot(a[0] - m[0], a[1] - m[1]), Math.hypot(a[2] - m[2], a[3] - m[3]));
    if (d > 4) this.mark = a; else if (d > .85) { marks.add(m[0], m[1], a[0], a[1], .74 * s); marks.add(m[2], m[3], a[2], a[3], .74 * s); this.mark = a; }
  }
  // V3: what the damage does to the look; the same on every computer, as it follows from the hit points
  wear() {
    const p = this.pct; this.bodyMat.userData.dmg.value = clamp(1 - p / 100, 0, 1);
    const off = (m, at) => { if (m.visible && p < at) { m.visible = false; this.throwOff(m); } else if (!m.visible && p >= at) m.visible = true; };
    off(this.skirts[this.slot % 2], 72); off(this.boxes[(this.slot + 1) % 2], 55); off(this.skirts[(this.slot + 1) % 2], 38); off(this.boxes[this.slot % 2], 24);
  }
  throwOff(m) {
    if (debris.length > 14) return;
    const o = new THREE.Mesh(m.geometry.clone(), charMat), c = new THREE.Vector3(); o.geometry.computeBoundingBox(); o.geometry.boundingBox.getCenter(c); o.geometry.translate(-c.x, -c.y, -c.z);
    this.root.updateMatrixWorld(true); o.position.copy(m.localToWorld(c)); m.getWorldQuaternion(o.quaternion); o.scale.setScalar(this.K.size); o.castShadow = true; scene.add(o);
    debris.push({ o, v: new THREE.Vector3((o.position.x - this.pos.x) * 2 + rand(-2, 2), rand(5, 9), (o.position.z - this.pos.z) * 2 + rand(-2, 2)), a: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), s: rand(3, 8), t: 9 });
  }
  emitFx(dt) {
    this.leaveMarks();
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    // fx: dust / wake / damage smoke
    this.dustT -= dt;
    if (this.dustT <= 0 && (Math.abs(this.speed) > 2 || Math.abs(this.yawVel) > .3)) {
      this.dustT = .05;
      const sp = Math.abs(this.speed);
      for (const sx of [-1.5, 1.5]) {
        _v1.set(sx, .2, -3.1 * Math.sign(this.speed || 1)).applyQuaternion(this.quat).add(this.pos);
        if (this.inWater) glowP.emit(_v1.x, WATER_Y + .2, _v1.z, rand(-1, 1), rand(1, 3), rand(-1, 1), .5, .5, 1.5, .5, .6, .65, .35, .3, .35, .4, 0, 0, 6);
        else smokeP.emit(_v1.x, _v1.y, _v1.z, rand(-1, 1) - fx * sp * .15, rand(.5, 1.6), rand(-1, 1) - fz * sp * .15, rand(1.2, 2.2), 1.2, 4 + sp * .25, ...(TH.dust || [.62, .55, .43]), .32 + sp * .01, ...(TH.dust || [.66, .6, .5]), 0, 1.2, -1);
      }
    }
    this.smokeT -= dt;
    if (this.pct < 45 && this.smokeT <= 0) {
      this.smokeT = this.pct < 25 ? .05 : .12;
      _v1.set(rand(-.6, .6), 1.6, -2.4).applyQuaternion(this.quat).add(this.pos);
      smokeP.emit(_v1.x, _v1.y, _v1.z, rand(-.5, .5), rand(2, 3.5), rand(-.5, .5), rand(1.5, 2.6), .8, 4, .2, .19, .18, .55, .35, .33, .32, 0, .4);
      if (this.pct < 25) glowP.emit(_v1.x, _v1.y, _v1.z, 0, 1.5, 0, .3, .6, .2, 1, .55, .15, .9, 1, .3, .05, 0, 0);
    }
  }
  // LAN client: animate a tank whose state is mirrored from the host (written by netInterp)
  netVisual(dt, c) {
    this.quat.setFromEuler(_e.set(-this.pitch, this.yaw, this.roll, 'YXZ'));
    if (c) { this.ctrl = c; this.zoomed = c.zoom; this.zoom = lerp(this.zoom, c.zoom && this.alive ? 3.2 : 1, 1 - Math.exp(-dt * 12)); }
    this.recoil = Math.max(0, this.recoil - dt * 2.2);
    if (this.out) return;
    if (!this.alive) { this.updateDead(dt); this.syncVisual(); return; }
    const acc = clamp((this.speed - (this._ps ?? this.speed)) / Math.max(dt, 1e-4), -40, 40); this._ps = this.speed;
    this.rockVel += (-this.rock * 60 - this.rockVel * 7 - acc * .012) * dt; this.rock += this.rockVel * dt;
    this.bob += dt * Math.abs(this.speed);
    const vL = this.speed - this.yawVel * 1.5, vR = this.speed + this.yawVel * 1.5;
    this.trackMatL.map.offset.x -= vL * dt / 2; this.trackMatR.map.offset.x -= vR * dt / 2;
    this.inWater = groundAt(this.pos.x, this.pos.z) < WATER_Y - .25;
    this.emitFx(dt);
    this.syncVisual();
  }
  syncVisual() {
    this.root.position.copy(this.pos); this.root.quaternion.copy(this.quat);
    this.hull.rotation.x = this.rock; this.hull.position.y = Math.sin(this.bob * 2.1) * .015 * Math.min(1, Math.abs(this.speed) / 4);
    if (this.alive) this.wear();
    if (!this.deadTurret) this.turret.rotation.y = this.turretYaw;
    this.gun.rotation.x = -this.elev;
    this.barrel.position.z = -this.recoil * .55 * Math.min(1, this.recoil * 3);
    this.flag.rotation.y = Math.sin(performance.now() * .006 + this.slot) * .35 + .3;
  }
  fire() {
    this.reload = RELOAD * this.K.load * (this.rapid > 0 ? .42 : 1);
    this.root.updateMatrixWorld(true);
    const p = this.tip.getWorldPosition(new THREE.Vector3());
    const d = _v2.set(0, 0, 1).transformDirection(this.tip.matrixWorld).clone();
    const vel = d.clone().multiplyScalar(this.vs), he = this.ammo === 1;
    vel.x += Math.sin(this.yaw) * this.speed * .5; vel.z += Math.cos(this.yaw) * this.speed * .5;
    spawnShell(this, p.clone().addScaledVector(d, .3), vel, he);
    netEv(['f', this.slot, r2(p.x), r2(p.y), r2(p.z), r2(vel.x), r2(vel.y), r2(vel.z), he ? 1 : 0]);
    fxMuzzle(p, d, this);
    this.recoil = 1; this.rockVel -= 1.0 * Math.cos(this.turretYaw); this.shake = Math.max(this.shake, .5);
    rumbleTank(this, .45, .7, 140);
    Sfx.shot(p, this);
  }
  updateDead(dt) {
    if (this.out) return;
    this.respawnT -= dt;
    const dt2 = this.deadTurret;
    if (dt2) {
      dt2.vel.y -= 20 * dt; dt2.obj.position.addScaledVector(dt2.vel, dt);
      dt2.obj.rotateOnWorldAxis(dt2.axis, dt2.spin * dt);
      const g = groundAt(dt2.obj.position.x, dt2.obj.position.z) + .3;
      if (dt2.obj.position.y < g) { dt2.obj.position.y = g; dt2.vel.multiplyScalar(.3); dt2.vel.y = Math.abs(dt2.vel.y) * .3; dt2.spin *= .4; }
    }
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = .06;
      _v1.set(rand(-.8, .8), 1.4, rand(-1.5, 1)).applyQuaternion(this.quat).add(this.pos);
      smokeP.emit(_v1.x, _v1.y, _v1.z, rand(-.6, .6), rand(2.5, 4.5), rand(-.6, .6), rand(2.5, 4), 1.2, 7, .12, .11, .1, .7, .3, .29, .28, 0, .3);
      if (this.respawnT > 1.5) glowP.emit(_v1.x, _v1.y, _v1.z, rand(-.4, .4), rand(1.5, 3), rand(-.4, .4), rand(.3, .6), 1.4, .5, 1, .5, .12, 1, 1, .25, .05, 0, 0);
    }
    if (this.respawnT <= 0 && state !== 'over' && !this.ghost) comeBack(this);
  }
  updateCamera(dt) {
    const cam = this.cam;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sh = this.shake * this.shake;
    if (this.alive) {
      this.root.updateMatrixWorld(true);
      cam.position.set(0, 1.92, .75); this.turret.localToWorld(cam.position); this.eye.copy(cam.position);
      _v2.set(Math.sin(this.turretYaw), 0, Math.cos(this.turretYaw)).applyQuaternion(this.quat);
      _v3.set(-Math.cos(this.turretYaw), 0, Math.sin(this.turretYaw)).applyQuaternion(this.quat); // camera right (turret -x)
      const yawW = Math.atan2(_v2.x, _v2.z), pitchW = Math.asin(clamp(_v2.y, -1, 1)), rollW = Math.asin(clamp(_v3.y, -1, 1));
      this.aimYaw = yawW; this.aimPitch = pitchW * .35 + this.sightPitch; this.fwdPitch = pitchW;
      cam.rotation.set(this.aimPitch + (Math.random() - .5) * sh * .05 - this.rock * .3, yawW + Math.PI + (Math.random() - .5) * sh * .05, rollW * .35);
      // behind the tank, over the turret; the gunner sight is always the view from the turret
      this.behind = clamp(this.behind + (this.view === 'behind' && !this.zoomed ? dt : -dt) * 4.5, 0, 1);
      if (this.behind > 0) {
        const s = Math.sin(yawW), c = Math.cos(yawW), k = smooth(0, 1, this.behind), up = clamp(5.6 - this.sightPitch * 8, 2.6, 7.4);
        let far = 13;
        for (let d = 3; d <= 13; d += 1) { const o = pointObstacle(this.eye.x - s * d, this.pos.y + 1.9 + up * d / 13 * .6, this.eye.z - c * d); if (o && o.type !== 'tree' && o.type !== 'barrel') { far = Math.max(3.4, d - 1.2); break; } }
        this.back += (far - this.back) * (1 - Math.exp(-dt * (far < this.back ? 14 : 3)));
        _v3.set(this.pos.x - s * this.back, this.pos.y + 1.9 + up * (.45 + .55 * this.back / 13), this.pos.z - c * this.back);
        _v3.y = Math.max(_v3.y, groundAt(_v3.x, _v3.z) + 1.3, WATER_Y + 1.3) + (Math.random() - .5) * sh * .3;
        const cp = Math.cos(this.aimPitch);
        _m.lookAt(_v3, _v1.set(this.eye.x + s * cp * 42, this.eye.y + Math.sin(this.aimPitch) * 42 + 1.2, this.eye.z + c * cp * 42), UP); _q.setFromRotationMatrix(_m);
        cam.position.lerp(_v3, k); cam.quaternion.slerp(_q, k);
      }
    } else {
      const t = performance.now() * .00025 + this.slot;
      const c = this.pos;
      cam.position.set(c.x + Math.sin(t) * 16, 0, c.z + Math.cos(t) * 16);
      cam.position.y = Math.max(groundAt(cam.position.x, cam.position.z) + 3, c.y + 8);
      cam.lookAt(c.x, c.y + 1.5, c.z);
      this.zoom = 1;
    }
    cam.updateMatrixWorld();
  }
  // gunner computer: lock-on, auto-range, predicted impact
  updateAim(dt) {
    if (!this.alive) { this.lock = null; return; }
    const camP = this.eye;
    const cosP = Math.cos(this.aimPitch);
    const dir = _v1.set(Math.sin(this.aimYaw) * cosP, Math.sin(this.aimPitch), Math.cos(this.aimYaw) * cosP);
    let best = null, bestA = 1e9;
    for (const t of tanks) {
      if (!foes(this, t) || !t.alive) continue;
      const c = t.center, dx = c.x - camP.x, dz = c.z - camP.z, d = Math.hypot(dx, dz);
      if (d > sight || d < 4) continue;
      const a = Math.abs(wrap(Math.atan2(dx, dz) - this.aimYaw)), tol = Math.max(.022, 3.0 / d) + .012;
      const va = Math.abs(Math.atan2(c.y - camP.y, d) - this.aimPitch), vtol = Math.max(.07, 4 / d);
      if (a < tol && a < bestA && (this.isBot || va < vtol) && lineOfSight(camP, c)) { best = t; bestA = a; }
    }
    if (best !== this.lock && best && this.local) { Sfx.tone({ type: 'sine', f0: 1800, dur: .06, vol: .05, pan: this.viewPan }); rumbleTank(this, 0, .18, 45); }
    this.lock = best;
    let tx, ty, tz;
    if (this.isBot && this.bot?.ahead) { const c = this.bot.ahead; tx = c.x; ty = c.y; tz = c.z; }
    else if (best) { const c = best.center; tx = c.x; ty = c.y; tz = c.z; }
    else {
      // march the sight line
      let dist = 420;
      for (let s = 3; s < 420; s += 1.5) {
        const x = camP.x + dir.x * s, y = camP.y + dir.y * s, z = camP.z + dir.z * s;
        if (y < groundAt(x, z) || (y < WATER_Y && groundAt(x, z) < WATER_Y) || pointObstacle(x, y, z)) { dist = s; break; }
      }
      tx = camP.x + dir.x * dist; ty = camP.y + dir.y * dist; tz = camP.z + dir.z * dist;
    }
    this.aimPt.set(tx, ty, tz);
    const mp = this.gun.getWorldPosition(_v2);
    const dx = Math.hypot(tx - mp.x, tz - mp.z), dy = ty - mp.y, v2 = this.vs ** 2;
    const disc = v2 * v2 - GRAV * (GRAV * dx * dx + 2 * dy * v2);
    const theta = disc < 0 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (GRAV * Math.max(dx, 1)));
    this.elevTarget = clamp(theta - this.fwdPitch, -.14, .62);
    this.range = Math.hypot(tx - camP.x, ty - camP.y, tz - camP.z);
    // predicted impact of the gun as currently laid
    if (this.local) {
      const p = this.tip.getWorldPosition(_v3), v = _v2.set(0, 0, 1).transformDirection(this.tip.matrixWorld).multiplyScalar(this.vs);
      const h = .025; this.impact = null;
      for (let i = 0; i < 260; i++) {
        v.y -= GRAV * h; p.addScaledVector(v, h);
        if (p.y < groundAt(p.x, p.z) || (p.y < WATER_Y && groundAt(p.x, p.z) < WATER_Y) || pointObstacle(p.x, p.y, p.z) || tankAt(p, this)) { this.impact = p.clone(); break; }
      }
    }
  }
}
function tankAt(p, ignore) {
  for (const t of tanks) {
    if (t === ignore) continue;
    const dx = p.x - t.pos.x, dy = p.y - t.pos.y, dz = p.z - t.pos.z;
    if (t.out || dx * dx + dy * dy + dz * dz > 50) continue;
    const l = _v4.set(dx, dy, dz).applyQuaternion(_q2.copy(t.quat).invert()).divideScalar(t.K.size);
    if (Math.abs(l.x) < HIT_HALF.x && l.y > -.2 && l.y < HIT_HALF.y && Math.abs(l.z) < HIT_HALF.z) return { tank: t, local: l.clone() };
  }
  return null;
}

/* =====================================================================
   Shells / impacts / damage
   ===================================================================== */
const shellGeo = new THREE.CylinderGeometry(.075, .075, 1.1, 6).rotateX(Math.PI / 2);
const shellMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, .78, .4).multiplyScalar(3), toneMapped: false });
const shellPool = [];
function spawnShell(owner, pos, vel, he = false) {
  let m = shellPool.pop(); if (!m) { m = new THREE.Mesh(shellGeo, shellMat); m.castShadow = true; }
  scene.add(m);
  shells.push({ owner, pos, vel, life: 6, mesh: m, trail: 0, age: 0, he }); m.scale.setScalar(he ? 1.7 : 1);
}
function updateShells(dt) {
  const SUB = 4, h = dt / SUB;
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i]; let hit = null;
    for (let k = 0; k < SUB && !hit; k++) {
      s.vel.y -= GRAV * h; s.pos.addScaledVector(s.vel, h); s.age += h;
      // tracer streak & smoke trail
      glowP.emit(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, .09, .9, .3, 1, .72, .35, .9, 1, .4, .1, 0, 0, 0);
      s.trail -= h;
      if (s.trail <= 0) { s.trail = .014; smokeP.emit(s.pos.x, s.pos.y, s.pos.z, rand(-.3, .3), rand(.2, .6), rand(-.3, .3), rand(.8, 1.4), .25 + Math.min(.4, s.age), 1.8, .85, .84, .82, .32, .9, .9, .9, 0, 1, 0); }
      hit = shellCollide(s);
    }
    s.life -= dt;
    if (hit || s.life <= 0 || Math.abs(s.pos.x) > MAP || Math.abs(s.pos.z) > MAP) {
      if (hit && !NET.mirror) impact(s, hit);   // LAN clients only draw shells; the host reports impacts
      scene.remove(s.mesh); shellPool.push(s.mesh); shells.splice(i, 1); continue;
    }
    s.mesh.position.copy(s.pos);
    s.mesh.quaternion.setFromUnitVectors(_v1.set(0, 0, 1), _v2.copy(s.vel).normalize());
    glowP.emit(s.pos.x, s.pos.y, s.pos.z, 0, 0, 0, .03, 2.6, 2.6, 1, .6, .25, .8, 1, .6, .25, 0, 0, 0);
  }
}
function shellCollide(s) {
  const p = s.pos;
  const th = tankAt(p, s.owner);
  if (th) return { type: 'tank', ...th };
  const g = groundAt(p.x, p.z);
  if (!iceOn && p.y < WATER_Y && g < WATER_Y) return { type: 'water' };
  if (p.y < g) return { type: 'ground' };
  const o = pointObstacle(p.x, p.y, p.z);
  if (o) return { type: 'obst', o };
  return null;
}
function impact(s, hit) {
  const p = s.pos, owner = s.owner;
  let directTank = null, kind;
  if (hit.type === 'tank') {
    const t = hit.tank, l = hit.local; directTank = t; kind = 'tank';
    if (t.alive) {
      let mult = 1, tag = '';
      if (l.z < -2.6) { mult = 1.6; tag = 'REAR HIT'; }
      else if (l.z > 2.6 && l.y < 1.5) { mult = .75; tag = 'FRONT ARMOUR'; }
      else if (Math.abs(l.x) > 1.55 && l.y < 1.45) { mult = 1.2; tag = 'SIDE HIT'; }
      else tag = 'TURRET HIT';
      if (s.he) { mult = mult > 1.3 ? 1.25 : 1; if (tag === 'FRONT ARMOUR') tag = 'HIT'; }      // the explosive one does not care about armour, but does less
      const dmg = Math.round((s.he ? 24 : 38) * mult * rand(.92, 1.08));
      const dealt = damage(t, dmg, owner, s.pos);
      if (owner && dealt > 0 && !owner.isBot) { hitMarker(owner); tankMsg(owner, { text: `${tag}  −${dealt}`, col: mult > 1.3 ? '#ffb347' : '#ffffff', t: 1.6 }); }
    }
  } else if (hit.type === 'water' || hit.type === 'ground') kind = hit.type;
  else {
    const o = hit.o;
    if (o.type === 'tree') knockTree(o, s.vel.x, s.vel.z);
    if (o.type === 'barrel') { explodeBarrel(o, owner); return; }
    kind = o.type === 'wall' ? 'brick' : o.type === 'rock' ? 'rock' : 'dirt';
  }
  impactFx(kind, p, owner, s.he);
  netEv(['i', kind, r2(p.x), r2(p.y), r2(p.z), owner ? owner.slot : -1, s.he ? 1 : 0]);
  if (s.he) splash(p, 10.5, 36, owner, directTank, true); else splash(p, 3.5, 9, owner, directTank);
}
// visual + audio side of a shell impact (runs on the host and on LAN clients)
function impactFx(kind, p, owner, he) {
  if (he && kind !== 'water') { fxExplosion(p.clone(), 1.7, kind === 'tank' ? 'fire' : 'dirt'); Sfx.boom(p, 1.25, owner); }
  if (kind === 'tank') { Sfx.clank(p, owner); fxExplosion(p, .9, 'metal'); }
  else if (kind === 'water') { p.y = WATER_Y; fxSplash(p); Sfx.splash(p); }
  else if (kind === 'ground') { p.y = groundAt(p.x, p.z) + .1; fxExplosion(p, 1, 'dirt'); addScorch(p.x, p.z, rand(3.5, 5.5)); }
  else fxExplosion(p, 1, kind);
  if (kind !== 'water') Sfx.boom(p, .8, owner);
}
function splash(p, R, maxDmg, owner, skip, strong) {
  if (strong) for (const m of [...mines]) if (Math.hypot(m.x - p.x, m.z - p.z) < R * .6 && !m.gone) { m.gone = true; setTimeout(() => { if (mines.includes(m)) blowMine(m); }, 90 + Math.random() * 120); }
  for (const t of tanks) {
    if (!t.alive || t === skip) continue;
    const d = t.center.distanceTo(p); if (d > R) continue;
    let dmg = Math.round(maxDmg * (1 - d / R)); if (t === owner) dmg = Math.round(dmg * .5);
    if (dmg > 0) damage(t, dmg, owner, p);
  }
  for (const o of gridQuery(p.x, p.z, R)) {
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    if (o.type === 'tree' && o.alive && d < R * .7) knockTree(o, o.x - p.x, o.z - p.z);
    if (o.type === 'barrel' && o.alive && d < R * .55 && !o.pending) { o.pending = true; setTimeout(() => { o.pending = false; if (o.alive && !NET.mirror) explodeBarrel(o, owner); }, 140 + Math.random() * 120); }
  }
}
function explodeBarrel(o, owner) {
  if (!o.alive) return;
  o.respawn = 40;
  barrelFx(o, owner);
  netEv(['b', barrels.indexOf(o), owner ? owner.slot : -1]);
  splash(new THREE.Vector3(o.x, o.y + .8, o.z), 10, 48, owner, null);
}
function barrelFx(o, owner) {
  o.alive = false; o.mesh.visible = false;
  const p = new THREE.Vector3(o.x, o.y + .8, o.z);
  fxExplosion(p, 2.2, 'fire'); addScorch(o.x, o.z, 7);
  Sfx.boom(p, 1.4, owner);
}
function damage(t, amount, attacker, from) {
  if (!t.alive || t.invuln > 0 || state === 'over') return 0;
  if (attacker && attacker !== t && !foes(attacker, t)) return 0;       // no harm to friends
  if (attacker && attacker !== t) amount = Math.max(1, Math.round(amount * attacker.K.dmg * (attacker.isBot && !t.isBot ? SKILL[skill].dmg : 1)));
  t.hp -= amount; t.lastHitBy = attacker; t.hitAt = time;
  hurtFx(t, amount, from);
  netEv(['d', t.slot, amount, from ? r2(from.x) : null, from ? r2(from.z) : null]);
  if (t.hp <= 0) kill(t, attacker);
  return amount;
}
function hurtFx(t, amount, from) {
  rumbleTank(t, Math.min(1, .3 + amount / 45), Math.min(1, .4 + amount / 40), 120 + amount * 6);
  t.shake = Math.max(t.shake, Math.min(1, .35 + amount / 50));
  if (from) t.dmgDirs.push({ a: Math.atan2(from.x - t.pos.x, from.z - t.pos.z), t: 1.4 });
}
function tankMsg(t, m) {
  t.msgs.push(m);
  if (t.remote) netEv(['m', t.slot, m.text, m.col, m.t, m.big ? 1 : 0]);
}
function hitMarker(t) { t.hitMarker = .45; if (t.remote) netEv(['h', t.slot]); }
function kill(t, attacker) {
  t.respawnT = 5; t.deaths++;
  if (mode === 'waves' && t.waveFoe) t.respawnT = 4;
  if (attacker && attacker !== t) {
    attacker.kills++;
    rumbleTank(attacker, .2, .6, 200);
    if (!attacker.isBot) tankMsg(attacker, { text: `DESTROYED ${t.name}`, col: t.color.css, t: 2.5, big: true });
  }
  if (mode === 'capture' && attacker && attacker !== t && attacker.team != null && state === 'play') CAP.score[attacker.team] += 3;
  netEv(['k', t.slot, attacker ? attacker.slot : -1]);
  wreck(t, attacker);
  if (state !== 'play' || mode === 'waves' || mode === 'capture' || !attacker || attacker === t) return;
  if ((mode === 'teams' ? teamKills(attacker.team) : attacker.kills) >= matchKills) endMatch(attacker);
}
// tank destroyed: state + visuals (shared by host and LAN clients)
function wreck(t, attacker) {
  t.alive = false; t.hp = 0; t.killedBy = attacker; t.lock = null;
  rumbleTank(t, 1, 1, 750);
  killFeed.push({ a: attacker && attacker !== t ? attacker : null, v: t, t: 6 });
  t.meshes.forEach(m => m.material = charMat);
  t.flag.visible = false; for (const m of [...t.skirts, ...t.boxes]) if (m.visible && Math.random() < .6) { m.visible = false; t.throwOff(m); }
  t.root.updateMatrixWorld(true);
  scene.attach(t.turret);
  t.deadTurret = { obj: t.turret, vel: new THREE.Vector3(rand(-4, 4), rand(11, 16), rand(-4, 4)), axis: new THREE.Vector3(rand(-1, 1), rand(-.3, .3), rand(-1, 1)).normalize(), spin: rand(3, 7) };
  const c = t.center.clone();
  fxExplosion(c, 2.6, 'fire'); fxExplosion(c.clone().add(_v1.set(0, 1.5, 0)), 1.6, 'metal');
  Sfx.boom(c, 1.6, t);
  addScorch(t.pos.x, t.pos.z, 9);
  lightFlash(c, 4000, .6);
}

/* =====================================================================
   Effects
   ===================================================================== */
function fxMuzzle(p, d, t) {
  glowP.emit(p.x + d.x * .6, p.y + d.y * .6, p.z + d.z * .6, 0, 0, 0, .07, 3.2, 6, 1, .9, .6, 1, 1, .6, .2, 0, 0, 0);
  for (let i = 0; i < 10; i++) {
    const s = rand(8, 34);
    glowP.emit(p.x, p.y, p.z, d.x * s + rand(-2, 2), d.y * s + rand(-2, 2), d.z * s + rand(-2, 2), rand(.08, .18), rand(.8, 1.4), rand(1.8, 3), 1, .62, .22, 1, 1, .3, .05, 0, 6, 0);
  }
  // side blasts from muzzle brake
  const sx = d.z, sz = -d.x;
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) {
    const s = rand(6, 16);
    smokeP.emit(p.x, p.y, p.z, sx * k * s + d.x * 3, rand(0, 2), sz * k * s + d.z * 3, rand(1.2, 2.2), 1, 4.5, .78, .76, .72, .55, .82, .8, .78, 0, 2.2, 0);
  }
  for (let i = 0; i < 12; i++) {
    const s = rand(2, 14);
    smokeP.emit(p.x, p.y, p.z, d.x * s + rand(-1.5, 1.5), d.y * s + rand(0, 1.5), d.z * s + rand(-1.5, 1.5), rand(1.6, 3), 1.2, rand(5, 8), .8, .78, .75, .5, .85, .84, .82, 0, 1.4, .5);
  }
  // ground blast dust
  for (let i = 0; i < 8; i++) {
    const a = rand(0, TAU), x = p.x - d.x * 3 + Math.cos(a) * 2, z = p.z - d.z * 3 + Math.sin(a) * 2;
    smokeP.emit(x, groundAt(x, z) + .4, z, Math.cos(a) * 5, rand(.5, 1.5), Math.sin(a) * 5, rand(1, 1.8), 1.5, 5, .6, .54, .43, .4, .62, .58, .5, 0, 1.6, 0);
  }
  lightFlash(_v1.copy(p).addScaledVector(d, 1.5), 1600, .12);
}
function fxExplosion(p, sc, kind) {
  glowP.emit(p.x, p.y + .3, p.z, 0, 0, 0, .12, 6 * sc, 9 * sc, 1, .95, .75, 1, 1, .6, .2, 0, 0, 0);
  const nf = kind === 'metal' ? 6 : 14;
  for (let i = 0; i < nf * sc; i++) {
    const a = rand(0, TAU), up = rand(.2, 1), s = rand(3, 9) * sc;
    glowP.emit(p.x, p.y + .3, p.z, Math.cos(a) * s * (1 - up * .5), up * s * 1.2, Math.sin(a) * s * (1 - up * .5), rand(.3, .65), rand(1.4, 2.4) * sc, rand(3, 5) * sc, 1, .66, .26, 1, .8, .22, .04, 0, 2.5, -2, 0);
  }
  for (let i = 0; i < 24 * Math.min(sc, 1.6); i++) {
    const a = rand(0, TAU), up = rand(.3, 1), s = rand(10, 28);
    glowP.emit(p.x, p.y + .2, p.z, Math.cos(a) * s * .6, up * s, Math.sin(a) * s * .6, rand(.5, 1.1), .35, .15, 1, .85, .45, 1, 1, .35, .1, 1, .3, 18, 0);
  }
  const smokeCol = kind === 'dirt' ? [.42, .36, .28] : kind === 'brick' ? [.5, .38, .32] : kind === 'rock' ? [.5, .49, .47] : [.17, .16, .15];
  for (let i = 0; i < 14 * sc; i++) {
    const a = rand(0, TAU), s = rand(1, 4) * sc;
    smokeP.emit(p.x + rand(-.5, .5) * sc, p.y + rand(0, 1) * sc, p.z + rand(-.5, .5) * sc, Math.cos(a) * s, rand(2, 5) * sc, Math.sin(a) * s, rand(2.5, 4.5), 1.8 * sc, rand(7, 11) * sc,
      smokeCol[0], smokeCol[1], smokeCol[2], .78, smokeCol[0] * 1.3, smokeCol[1] * 1.3, smokeCol[2] * 1.3, 0, .9, -.6);
  }
  if (kind !== 'metal' && kind !== 'fire') {
    // thrown debris (dark chunks with gravity)
    for (let i = 0; i < 18 * sc; i++) {
      const a = rand(0, TAU), s = rand(3, 9);
      smokeP.emit(p.x, p.y + .2, p.z, Math.cos(a) * s, rand(7, 16), Math.sin(a) * s, rand(.9, 1.5), rand(.35, .7), .3, smokeCol[0] * .6, smokeCol[1] * .6, smokeCol[2] * .6, 1, smokeCol[0] * .6, smokeCol[1] * .6, smokeCol[2] * .6, .9, .2, 24, 8);
    }
    // base dust ring
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU;
      smokeP.emit(p.x, p.y + .3, p.z, Math.cos(a) * 9, .5, Math.sin(a) * 9, rand(1.4, 2.2), 1.5, 5.5, smokeCol[0] * 1.2, smokeCol[1] * 1.2, smokeCol[2] * 1.2, .55, smokeCol[0] * 1.4, smokeCol[1] * 1.4, smokeCol[2] * 1.4, 0, 2.2, 0);
    }
  }
  lightFlash(_v1.copy(p).setY(p.y + 1.5), 2600 * sc, .35);
}
function fxSplash(p) {
  for (let i = 0; i < 40; i++) {
    const a = rand(0, TAU), r = rand(0, .8), s = rand(.5, 3);
    smokeP.emit(p.x + Math.cos(a) * r, WATER_Y, p.z + Math.sin(a) * r, Math.cos(a) * s, rand(8, 20), Math.sin(a) * s, rand(1, 1.8), rand(.6, 1.2), rand(2, 3.5), .86, .9, .92, .85, .9, .93, .95, 0, .4, 20);
  }
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * TAU;
    smokeP.emit(p.x, WATER_Y + .2, p.z, Math.cos(a) * 6, .3, Math.sin(a) * 6, rand(1, 1.6), 1, 4, .82, .87, .9, .7, .85, .9, .92, 0, 2.5, 0);
  }
}

/* =====================================================================
   V4: weather, things from crates (mines, smoke, air strike), villages to capture
   ===================================================================== */
const sided = m => m === 'teams' || m === 'capture';
let sight = 400;                       // how far a gunner can lock on in this weather
const ITEMS = { mine: { n: 3, name: 'MINES', css: '#ff8d6a', mark: '✹' }, smoke: { n: 2, name: 'SMOKE', css: '#cfd8dc', mark: '☁' }, strike: { n: 1, name: 'AIR STRIKE', css: '#7fc4ff', mark: '✈' } }, ITEM_IDS = Object.keys(ITEMS);
let mines = [], smokes = [], strikes = [], mineNo = 0;
const mineGeo = mergeGeometries([new THREE.CylinderGeometry(.62, .7, .2, 14).toNonIndexed(), new THREE.CylinderGeometry(.2, .24, .14, 10).translate(0, .15, 0).toNonIndexed()]), mineMat = new THREE.MeshStandardMaterial({ color: 0x3c4034, roughness: .7, metalness: .4 });
const jetGeo = mergeGeometries([new THREE.ConeGeometry(.9, 5, 8).rotateX(Math.PI / 2).translate(0, 0, 7), new THREE.CylinderGeometry(.9, .7, 9, 8).rotateX(Math.PI / 2), new THREE.BoxGeometry(13, .2, 3.4).translate(0, 0, -.6), new THREE.BoxGeometry(5, .16, 1.8).translate(0, 0, -4), new THREE.BoxGeometry(.18, 2.4, 2).translate(0, 1.3, -3.8)].map(g => g.index ? g.toNonIndexed() : g)), jetMat = new THREE.MeshStandardMaterial({ color: 0x6f7b80, roughness: .5, metalness: .5 });
function clearItems() { for (const m of mines) scene.remove(m.mesh); for (const s of strikes) scene.remove(s.jet); mines = []; smokes = []; strikes = []; }
function useItem(t) {
  const it = t.item; if (!it || it.n <= 0 || countdown > 0) return;
  if (it.k === 'mine') {
    const d = 4.6 * t.K.size, x = t.pos.x - Math.sin(t.yaw) * d, z = t.pos.z - Math.cos(t.yaw) * d; if (groundAt(x, z) < WATER_Y - .2) { tankMsg(t, { text: 'NOT IN THE WATER', col: '#ffb0a0', t: 1.2 }); return; }
    layMine(++mineNo, x, z, t); netEv(['mi', mineNo, r2(x), r2(z), t.slot]);
  } else if (it.k === 'smoke') { addSmoke(t.pos.x, t.pos.z); netEv(['sm', r2(t.pos.x), r2(t.pos.z)]); }
  else {
    const g = t.aimPt, d = Math.hypot(g.x - t.pos.x, g.z - t.pos.z); if (d < 30) { tankMsg(t, { text: 'TOO NEAR', col: '#ffb0a0', t: 1.2 }); return; }
    const a = t.aimYaw + Math.PI / 2 + rand(-.5, .5); addStrike(g.x, g.z, a, t); netEv(['as', r2(g.x), r2(g.z), r2(a), t.slot]);
  }
  if (--it.n <= 0) t.item = null; if (t.local) Sfx.ui(t.viewPan, false);
}
function layMine(id, x, z, owner) { const m = new THREE.Mesh(mineGeo, mineMat), y = groundAt(x, z); m.position.set(x, y + .06, z); groundNormal(x, z, _v2); m.quaternion.setFromUnitVectors(UP, _v2); m.castShadow = m.receiveShadow = true; scene.add(m); mines.push({ id, x, z, y, owner, arm: 1.2, mesh: m }); if (mines.length > 48) { const o = mines.shift(); scene.remove(o.mesh); } }
function blowMine(m) {
  mines = mines.filter(o => o !== m); scene.remove(m.mesh); const p = new THREE.Vector3(m.x, m.y + .4, m.z); fxExplosion(p, 1.7, 'dirt'); addScorch(m.x, m.z, 6); Sfx.boom(p, 1.2, null);
  if (!NET.mirror) { netEv(['mx', m.id]); splash(p, 6.5, 74, m.owner, null, true); }
}
function addSmoke(x, z) { smokes.push({ x, z, y: groundAt(x, z), t: 15, e: 0 }); Sfx.noiseHit({ dur: 1.6, type: 'highpass', f0: 1800, f1: 900, vol: .3 * Sfx.spatial(_v1.set(x, 0, z))[0] }); }
const inSmoke = (ax, ay, az, bx, by, bz) => smokes.some(s => { if (s.t > 14.2 || s.t < 1) return false; const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz || 1, t = clamp(((s.x - ax) * dx + (s.y + 2.5 - ay) * dy + (s.z - az) * dz) / l2, 0, 1); return Math.hypot(ax + dx * t - s.x, ay + dy * t - s.y - 2.5, az + dz * t - s.z) < 8; });
function addStrike(x, z, a, owner) { const jet = new THREE.Mesh(jetGeo, jetMat); jet.visible = false; jet.rotation.y = a; scene.add(jet); strikes.push({ x, z, a, owner, t: 0, n: 0, jet, whoosh: false }); }
function updateItems(dt) {
  for (const m of [...mines]) { m.arm -= dt; if (NET.mirror || m.arm > 0) continue; if (tanks.some(t => t.alive && t !== m.owner && foes(t, m.owner) && t.invuln <= 0 && Math.hypot(t.pos.x - m.x, t.pos.z - m.z) < 2.7 * t.K.size)) blowMine(m); }
  for (const s of smokes) {
    s.t -= dt; s.e += dt * (s.t > 13.5 ? 60 : 15);
    while (s.e > 1) { s.e--; if (s.t < 2.5) continue; const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 6.5, g = rand(.78, .95); smokeP.emit(s.x + Math.cos(a) * r * .5, s.y + rand(.3, 4), s.z + Math.sin(a) * r * .5, Math.cos(a) * r * .35, rand(.1, .6), Math.sin(a) * r * .35, rand(3.4, 4.6), 4, rand(9, 12), g, g, g, .8, g, g, g, 0, .5, 0, rand(-.2, .2)); }
  }
  smokes = smokes.filter(s => s.t > 0);
  for (const s of strikes) {
    s.t += dt; const dx = Math.sin(s.a), dz = Math.cos(s.a), g = groundAt(s.x, s.z);
    if (s.t < 3.4 && Math.random() < dt * 30) smokeP.emit(s.x, g + .3, s.z, rand(-.5, .5), rand(4, 7), rand(-.5, .5), rand(1.5, 2.5), .8, 3.4, 1, .25, .18, .8, .9, .3, .25, 0, .4);
    if (!s.whoosh && s.t > 1.6) { s.whoosh = true; const [v, pan] = Sfx.spatial(_v1.set(s.x, g + 60, s.z)); Sfx.noiseHit({ dur: 3.6, type: 'bandpass', f0: 260, f1: 1500, q: .8, vol: Math.min(1, 1.5 * v + .1), pan, attack: 1.7 }); for (const h of humans) if (h.alive && Math.hypot(h.pos.x - s.x, h.pos.z - s.z) < 45) h.msgs.push({ text: 'AIR STRIKE! MOVE!', col: '#ff6a52', t: 2, big: true }); }
    const f = (s.t - 3.4) * 130; s.jet.visible = s.t > .6; s.jet.position.set(s.x + dx * f, g + 62 + Math.max(0, f - 200) * .12, s.z + dz * f); s.jet.rotation.y = s.a;
    while (s.n < 8 && s.t > 3.3 + s.n * .13) { const o = (s.n - 3.5) * 9, x = s.x + dx * o + (((s.n * 37) % 7) - 3), z = s.z + dz * o + (((s.n * 53) % 7) - 3), p = new THREE.Vector3(x, Math.max(groundAt(x, z), WATER_Y) + .3, z); s.n++; fxExplosion(p, 1.9, 'dirt'); addScorch(x, z, 7); Sfx.boom(p, 1.3, null); if (!NET.mirror) splash(p, 11, 62, s.owner, null, true); }
  }
  strikes = strikes.filter(s => { if (s.t < 7.5) return true; scene.remove(s.jet); return false; });
}
// ---- three villages; who stands there alone takes it, who holds it gets points
const CAP = { pts: [], score: [0, 0], goal: 200 }, ZONE = 28, LETTER = 'ABC';
const teamCss = k => k === 0 || k === 1 ? TEAMS[k].css : '#e6eadf';
function clearCapture() { for (const p of CAP.pts) scene.remove(p.obj); CAP.pts = []; CAP.score = [0, 0]; }
function setCapture(list, goal) {
  clearCapture(); CAP.goal = goal;
  CAP.pts = list.map(q => {
    const obj = new THREE.Group(), g = groundAt(q.x, q.z), pole = new THREE.Mesh(new THREE.CylinderGeometry(.09, .13, 11, 8).translate(0, 5.5, 0), steelMat), flag = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.6, 10, 1).translate(2.2, 9.5, 0), new THREE.MeshStandardMaterial({ color: 0xe6eadf, side: THREE.DoubleSide, roughness: .8, emissive: 0xe6eadf, emissiveIntensity: .25 }));
    pole.castShadow = flag.castShadow = true; obj.add(pole, flag); obj.position.set(q.x, g, q.z);
    const pos = [], idx = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * TAU; for (const r of [ZONE - .5, ZONE + .5]) { const x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, Math.max(groundAt(q.x + x, q.z + z), WATER_Y) + .16 - g, z); } if (i < 96) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xe6eadf, transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); obj.add(ring);
    scene.add(obj); return { x: q.x, z: q.z, y: g, name: q.name || '', val: 0, own: -1, obj, flag, ring };
  });
}
function choosePlaces() {
  const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  if (BIG && villages.length > 2) { const inner = villages.filter(v => Math.max(Math.abs(v.x), Math.abs(v.z)) < ARENA - 200), src = inner.length ? inner : villages, near = c => [...villages].sort((a, b) => far(a, c) - far(b, c)).slice(0, 3), c = src.map(v => [far(near(v)[2], v), v]).sort((a, b) => a[0] - b[0]).slice(0, Math.max(3, src.length >> 1)); return near(c[Math.random() * c.length | 0][1]); }
  const dry = [{ x: 0, z: 0 }, ...pickups, ...spawns].filter(p => groundAt(p.x, p.z) > WATER_Y + .6), out = []; for (const p of dry) if (out.length < 3 && out.every(q => far(p, q) > 62)) out.push({ x: p.x, z: p.z }); while (out.length < 3) out.push({ x: spawns[out.length * 2].x * .5, z: spawns[out.length * 2].z * .5 }); return out;
}
function updateCapture(dt) {
  if (mode !== 'capture') return;
  for (const p of CAP.pts) {
    if (!NET.mirror && state === 'play' && countdown <= 0) {
      const n = [0, 0]; for (const t of tanks) if (t.alive && (t.team === 0 || t.team === 1) && Math.hypot(t.pos.x - p.x, t.pos.z - p.z) < ZONE) n[t.team]++;
      const k = n[0] && !n[1] ? 0 : n[1] && !n[0] ? 1 : -1, was = p.own;
      if (k >= 0) { p.val = clamp(p.val + (k ? 1 : -1) * dt / 6 * Math.min(2, .5 + n[k] * .5), -1, 1); if (p.own >= 0 && p.own !== k && (k ? p.val >= 0 : p.val <= 0)) p.own = -1; if (p.val === (k ? 1 : -1)) p.own = k; }
      else if (!n[0] && !n[1]) p.val = p.own < 0 ? approach(p.val, 0, dt / 12) : approach(p.val, p.own ? 1 : -1, dt / 12);
      if (p.own !== was && p.own >= 0) tellAll(`${LETTER[CAP.pts.indexOf(p)]}${p.name ? ' ' + p.name.toUpperCase() : ''}  ·  ${TEAMS[p.own].name}`, teamCss(p.own), 3, true);
      if (p.own >= 0) CAP.score[p.own] += dt * .5;
    }
    const c = p.own < 0 ? 0xe6eadf : p.own ? 0xff4a34 : 0x3f8cff; if (p.shown !== c) { p.shown = c; p.flag.material.color.setHex(c); p.flag.material.emissive.setHex(c); p.ring.material.color.setHex(c); if (p.own >= 0 && state === 'play') Sfx.ui(0, true); }
    const a = p.flag.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(time * 5 - a.getX(i) * 1.6) * .12 * a.getX(i)); a.needsUpdate = true; p.flag.position.y = -(1 - Math.abs(p.val)) * 6;
  }
  if (!NET.mirror && state === 'play') { const k = CAP.score[0] >= CAP.goal ? 0 : CAP.score[1] >= CAP.goal ? 1 : -1; if (k >= 0) endMatch(tanks.find(t => t.team === k) || tanks[0]); }
}
// ---- the map: a picture of the ground, drawn once, and what moves on top of it
let mapAll = null; const hexRgb = h => typeof h === 'number' ? [h >> 16 & 255, h >> 8 & 255, h & 255] : [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function mapPicture(cx, cz, half, S = 460) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), G = hexRgb(TH.ground.grass[1]), D = hexRgb(TH.water.deep), L = hexRgb(TH.water.shallow), st = 2 * half / S, rows = [new Float32Array(S + 1), new Float32Array(S + 1)];
  const row = (j, o) => { for (let i = 0; i <= S; i++) { const x = cx - half + (i + .5) * st, z = cz - half + (j + .5) * st; o[i] = Math.abs(x) > MAP || Math.abs(z) > MAP ? 1e3 : groundAt(x, z); } };
  row(0, rows[0]);
  for (let j = 0; j < S; j++) { row(j + 1, rows[1]); const a = rows[0], b = rows[1]; for (let i = 0; i < S; i++) { const h = a[i], q = (j * S + i) * 4; let r; if (h > 900) r = [18, 22, 20]; else if (h < WATER_Y - (iceOn ? -.05 : 0)) { const k = clamp((WATER_Y - h) / 1.3, 0, 1); r = [0, 1, 2].map(m => lerp(L[m], D[m], iceOn ? .3 : k)); } else { const s = clamp(.8 + ((h - a[i + 1]) + (h - b[i])) / st * -Math.min(.9, 5 / st + .25), .52, 1.12) * (.86 + clamp(h / 110, 0, .22)), m = (G[0] + G[1] + G[2]) / 3; r = G.map(v => lerp(m, v, .72) * s); } im.data[q] = r[0]; im.data[q + 1] = r[1]; im.data[q + 2] = r[2]; im.data[q + 3] = 255; } rows.reverse(); }
  g.putImageData(im, 0, 0); const X = x => (x - cx + half) / st, Y = z => (z - cz + half) / st, leaf = TH.snow ? 'rgba(70,96,104,.55)' : TH.dunes ? 'rgba(70,110,60,.5)' : 'rgba(28,62,30,.5)';
  g.fillStyle = leaf; if (BIG) for (const w of woods) { if (groundAt(w.x, w.z) < WATER_Y + .5) continue; const r = w.R / st * .9; if (r < .9) continue; g.beginPath(); g.arc(X(w.x), Y(w.z), r, 0, 7); g.fill(); } else for (const t of trees) { g.beginPath(); g.arc(X(t.x), Y(t.z), 2.4 / st, 0, 7); g.fill(); }
  g.lineCap = g.lineJoin = 'round'; for (const [col, w] of [['rgba(60,44,28,.8)', 9], ['#e3cfa4', 5.5]]) { g.strokeStyle = col; g.lineWidth = Math.max(col[0] === '#' ? 1.7 : 3.4, w / st); for (const { pts } of roads) { g.beginPath(); pts.forEach((p, i) => i % 3 && i < pts.length - 1 ? 0 : i ? g.lineTo(X(p.x), Y(p.z)) : g.moveTo(X(p.x), Y(p.z))); g.stroke(); } }
  g.fillStyle = '#5a2f22'; for (const r of ruinList) { const s = Math.max(1.6, r.r * 1.1 / st); g.fillRect(X(r.x) - s / 2, Y(r.z) - s / 2, s, s); }
  return { c, cx, cz, half };
}
function drawBigMap(t, v) {
  const g = hctx, u = Math.min(v.w, v.h) / 100, side = Math.min(v.w * .94, v.h * .86), x0 = v.x + (v.w - side) / 2, y0 = v.y + (v.h - side) / 2, near = t.mapMode === 1 && BIG, half = near ? (HUGE ? 1500 : 500) : MAP;
  let P; if (near) { P = t.mapPic; if (!P || P.world !== worldSeed || P.half !== half || Math.hypot(P.cx - t.pos.x, P.cz - t.pos.z) > half * .3) { const lim = Math.max(0, MAP - half); P = t.mapPic = mapPicture(clamp(t.pos.x, -lim, lim), clamp(t.pos.z, -lim, lim), half); P.world = worldSeed; } } else P = mapAll ||= mapPicture(0, 0, MAP, HUGE ? 700 : 500);
  g.save(); g.fillStyle = 'rgba(6,10,8,.72)'; g.fillRect(x0 - u * 1.2, y0 - u * 1.2, side + u * 2.4, side + u * 2.4); g.beginPath(); g.rect(x0, y0, side, side); g.clip(); g.imageSmoothingEnabled = true; g.drawImage(P.c, x0, y0, side, side);
  const X = x => x0 + (x - P.cx + half) / (2 * half) * side, Y = z => y0 + (z - P.cz + half) / (2 * half) * side, dot = (x, z, r, col) => { g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = Math.max(1, u * .25); g.beginPath(); g.arc(X(x), Y(z), r, 0, 7); g.fill(); g.stroke(); };
  const label = (s, x, y, size, col) => { g.lineWidth = u * .5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.font = `600 ${size}px Rajdhani, sans-serif`; g.textAlign = 'center'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
  if (near || !HUGE || v.w > 700) for (const w of near || !HUGE ? villages : villages.filter((_, i) => i % 3 === 0)) label(w.name, X(w.x), Y(w.z) - u * 2, u * (near ? 2.3 : 1.7), '#fff6dc');
  if (near || !BIG) for (const p of pickups) if (p.active) { g.fillStyle = PICK_CSS[p.type]; g.fillRect(X(p.x) - u * .55, Y(p.z) - u * .55, u * 1.1, u * 1.1); }
  if (mode === 'capture') CAP.pts.forEach((p, i) => { dot(p.x, p.z, u * 2.3, teamCss(p.own)); g.fillStyle = '#111'; g.font = `700 ${u * 3}px Rajdhani, sans-serif`; g.textAlign = 'center'; g.fillText(LETTER[i], X(p.x), Y(p.z) + u * .15); });
  for (const m of mines) if (!foes(t, m.owner)) dot(m.x, m.z, u * .5, '#ff8d6a');
  for (const o of tanks) if (o !== t && o.alive && !o.out && (!foes(t, o) || tanks.some(f => f.alive && !foes(t, f) && (f === t || f.team === t.team && t.team != null) && f.pos.distanceTo(o.pos) < 450))) dot(o.pos.x, o.pos.z, u * (foes(t, o) ? 1.1 : 1.3), sideCss(o));
  g.translate(X(t.pos.x), Y(t.pos.z)); g.rotate(Math.PI - t.aimYaw); g.fillStyle = GREEN; g.strokeStyle = '#000'; g.lineWidth = u * .4; g.beginPath(); g.moveTo(0, -u * 2.8); g.lineTo(u * 1.8, u * 2); g.lineTo(0, u * 1); g.lineTo(-u * 1.8, u * 2); g.closePath(); g.stroke(); g.fill(); g.restore();
  const km = half > 2000 ? 2000 : half > 900 ? 500 : half > 300 ? 200 : 100, w = km / (2 * half) * side; g.fillStyle = '#fff'; g.fillRect(x0 + u * 2, y0 + side - u * 2.4, w, u * .5); txt(g, km >= 1000 ? km / 1000 + ' km' : km + ' m', x0 + u * 2, y0 + side - u * 4, u * 2, '#fff', 'left', 700); txt(g, 'N', x0 + side - u * 3, y0 + u * 3, u * 3, '#fff', 'center', 700);
}
/* =====================================================================
   Pickups / environment updates
   ===================================================================== */
function updateWorld(dt, time) {
  updateItems(dt); updateCapture(dt);
  for (const p of pickups) {
    if (!p.active) { p.respawn -= dt; if (p.respawn <= 0) { p.active = true; p.mesh.visible = true; } continue; }
    p.mesh.position.set(p.x, p.y + 1.4 + Math.sin(time * 2.2 + p.x) * .25, p.z);
    p.mesh.rotation.set(.35, time * 1.2, .2);
    if (Math.random() < dt * 14 && (!BIG || humans.some(h => Math.hypot(h.pos.x - p.x, h.pos.z - p.z) < 260))) {
      const a = rand(0, TAU), c = hexRgb(PICK_CSS[p.type]).map(v => v / 255);
      glowP.emit(p.x + Math.cos(a) * 1.6, p.y + .3, p.z + Math.sin(a) * 1.6, 0, rand(1.2, 2.4), 0, rand(.9, 1.4), .7, .2, c[0], c[1], c[2], .8, c[0], c[1], c[2], 0, 0, 0);
    }
    if (NET.mirror) continue;   // the host decides who collects pickups
    for (const t of tanks) {
      if (!t.alive || t.waveFoe || Math.hypot(t.pos.x - p.x, t.pos.z - p.z) > 3.6) continue;
      if (p.type === 'repair' && t.pct >= 100 || ITEMS[p.type] && t.item?.k === p.type && t.item.n >= ITEMS[p.type].n) continue;
      p.active = false; p.respawn = 20; p.mesh.visible = false;
      if (p.type === 'repair') { t.hp = Math.min(t.maxHp, t.hp + 50); tankMsg(t, { text: 'FIELD REPAIR  +50', col: '#8dff7a', t: 2 }); }
      else if (ITEMS[p.type]) { t.item = { k: p.type, n: ITEMS[p.type].n }; tankMsg(t, { text: `${ITEMS[p.type].mark}  ${ITEMS[p.type].name} × ${ITEMS[p.type].n}`, col: ITEMS[p.type].css, t: 2 }); }
      else { t.rapid = 14; tankMsg(t, { text: 'RAPID LOADER  14s', col: '#ffb347', t: 2 }); }
      if (t.local) { Sfx.ui(t.viewPan); rumbleTank(t, .15, .45, 140); }
      if (t.remote) netEv(['p', t.slot]);
      break;
    }
  }
  for (let i = fallingTrees.length - 1; i >= 0; i--) {
    const o = fallingTrees[i]; o.fallT += dt;
    const k = Math.min(1, o.fallT / 1.4);
    o.fall = k * k * 1.42;
    setTreeMatrix(o);
    if (k >= 1) {
      fallingTrees.splice(i, 1);
      const tx = o.x + o.fdx * 5 * o.s, tz = o.z + o.fdz * 5 * o.s;
      for (let j = 0; j < 10; j++) smokeP.emit(tx + rand(-2, 2), groundAt(tx, tz) + .5, tz + rand(-2, 2), rand(-2, 2), rand(.5, 1.5), rand(-2, 2), rand(1, 2), 1.5, 4.5, .55, .5, .4, .5, .6, .55, .45, 0, 1.5);
    }
  }
  if (!NET.mirror) for (const b of barrels) if (!b.alive) { b.respawn -= dt; if (b.respawn <= 0 && !tanks.some(t => Math.hypot(t.pos.x - b.x, t.pos.z - b.z) < 4)) { b.alive = true; b.mesh.visible = true; } }
  for (const d of decals) if (d.mesh.visible) { d.t -= dt; d.mesh.material.opacity = clamp(d.t / 8, 0, 1); if (d.t <= 0) d.mesh.visible = false; }
  for (const l of flashLights) { if (l.userData.t > 0) { l.userData.t -= dt; l.intensity = l.userData.peak * Math.max(0, l.userData.t / l.userData.dur) ** 2; } else l.intensity = 0; }
  waterNormal.offset.set(time * .006, time * .004); LOOK.U.uTime.value = time;
}

/* =====================================================================
   AI
   ===================================================================== */
// V4: where a tank can go. Squares of 12 m; a bridge counts as its middle line
const NAV = 12;
function navPoint(x, z) {
  if (Math.abs(x) > ARENA - 6 || Math.abs(z) > ARENA - 6) return null;
  if (decks.length && deckFlag[clamp(Math.floor((z + MAP) / GC), 0, GN - 1) * GN + clamp(Math.floor((x + MAP) / GC), 0, GN - 1)]) for (const d of decks) { const dx = x - d.x, dz = z - d.z, l = dx * d.dx + dz * d.dz; if (l > -4 && l < d.L + 4 && Math.abs(dx * d.dz - dz * d.dx) < 8.6) return { x: d.x + d.dx * l, z: d.z + d.dz * l, deck: true }; }
  return { x, z, wet: groundAt(x, z) < WATER_Y - .5 };      // slow and without cover, so only when there is no other way
}
// can one drive straight there? (water and walls)
function openWay(ax, az, bx, bz) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 5); for (let i = 1; i <= n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n); if (groundAt(x, z) < WATER_Y - .5) return false; if (i < n) for (const o of gridQuery(x, z, 2)) if ((o.type === 'wall' && !o.rail || o.type === 'rock' && o.cr > 1.2) && circlePush(o, x, z, 2.7, _push)) return false; if (decks.length && Math.abs(deckAt(x, z) - groundAt(x, z)) < .01) for (const o of gridQuery(x, z, 2)) if (o.rail && circlePush(o, x, z, 1.4, _push)) return false; } return true;
}
const _push = { x: 0, z: 0 };
function findRoute(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), max = 1500; if (d > max) { bx = ax + (bx - ax) / d * max; bz = az + (bz - az) / d * max; }
  const pad = Math.min(420, 140 + d * .35), x0 = Math.min(ax, bx) - pad, z0 = Math.min(az, bz) - pad, n = Math.ceil((Math.max(Math.abs(bx - ax), Math.abs(bz - az)) + 2 * pad) / NAV), info = new Map(), C = v => Math.floor(v / NAV), at = (i, k) => x0 + (i + .5) * NAV;
  const look = (i, k) => { const q = k * n + i; let v = info.get(q); if (v !== undefined) return v; const x = x0 + (i + .5) * NAV, z = z0 + (k + .5) * NAV, p = navPoint(x, z); if (p) { p.h = groundAt(p.x, p.z); p.c = p.deck ? .8 : p.wet ? 7 : roadW && roadW[clamp(Math.round((z + MAP) / CELL), 0, SEG) * (SEG + 1) + clamp(Math.round((x + MAP) / CELL), 0, SEG)] > 60 ? .7 : 1; if (!p.deck) for (const o of gridQuery(x, z, 4)) if (o.type === 'wall' && !o.rail || o.type === 'rock' && o.cr > 1.2) { p.near = true; if (circlePush(o, x, z, 2.7, _push)) p.c += 2; } } info.set(q, p); return p; };
  const { way } = findWay(n, C(ax - x0), C(az - z0), C(bx - x0), C(bz - z0), (i, k, a, b) => { const p = look(a, b), o = look(i, k); if (!p) return Infinity; return p.c + (o && (p.near || o.near) && !openWay(o.x, o.z, p.x, p.z) ? 30 : 0) + Math.max(0, Math.abs(p.h - (o ? o.h : p.h)) - 2) * .35; }, 5000);
  return way.map(([i, k]) => look(i, k)).filter(Boolean).slice(way.length > 2 ? 1 : 0);
}
class Bot {
  // a place near by that the enemy does not see
  cover(tg) {
    const t = this.t, eye = tg.eye.lengthSq() ? tg.eye : tg.center.clone(); let best = null, bd = 1e9;
    for (let i = 0; i < 18; i++) { const a = i * 2.4 + t.slot, d = 9 + i * 1.7, x = t.pos.x + Math.sin(a) * d, z = t.pos.z + Math.cos(a) * d, g = groundAt(x, z); if (d > bd || g < WATER_Y || Math.abs(x) > ARENA - 8 || Math.abs(z) > ARENA - 8) continue; if (lineOfSight(eye, _v1.set(x, g + 1.9, z)) || !openWay(t.pos.x, t.pos.z, x, z)) continue; best = { x, z }; bd = d; }
    return best;
  }
  // which village now? The nearest one that is not ours; every tank has a favourite, so they do not all go to one
  village() {
    const t = this.t; let best = null, bs = 1e9; CAP.pts.forEach((p, i) => { const d = Math.hypot(p.x - t.pos.x, p.z - t.pos.z), mine = p.own === t.team, enemy = tanks.some(o => foes(o, t) && o.alive && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 60), pals = tanks.filter(o => o !== t && o.bot && o.alive && o.team === t.team && o.bot.goal === p).length; const s = d + (mine && !(p.val > -1 && p.val < 1) && !enemy ? 900 : 0) + pals * 220 + ((t.slot + i) % 3) * 60 - (this.goal === p ? 80 : 0); if (s < bs) { bs = s; best = p; } }); return best;
  }
  // the next point on the way to dest; a new way is looked for now and then
  follow(dest, dt) {
    const t = this.t; this.wayT = (this.wayT ?? Math.random()) - dt;
    if (this.wayT <= 0 || this.wayTo && Math.hypot(this.wayTo.x - dest.x, this.wayTo.z - dest.z) > 60) { this.wayT = rand(2, 3.2); this.wayTo = { x: dest.x, z: dest.z }; const d = Math.hypot(dest.x - t.pos.x, dest.z - t.pos.z); this.way = d < 14 || (d < 700 && openWay(t.pos.x, t.pos.z, dest.x, dest.z)) ? null : findRoute(t.pos.x, t.pos.z, dest.x, dest.z); }
    const w = this.way; if (!w || !w.length) return dest;
    while (w.length > 1 && Math.hypot(w[0].x - t.pos.x, w[0].z - t.pos.z) < 9) w.shift();
    for (let k = Math.min(4, w.length - 1); k > 0; k--) if (!w.slice(0, k).some(p => p.deck) && openWay(t.pos.x, t.pos.z, w[k].x, w[k].z)) { w.splice(0, k); break; }
    if (w.length === 1 && Math.hypot(w[0].x - t.pos.x, w[0].z - t.pos.z) < 9) { this.way = null; return dest; } return w[0];
  }
  constructor(t) { this.t = t; this.target = null; this.retarget = 0; this.stuck = 0; this.unstuck = 0; this.side = Math.random() < .5 ? 1 : -1; this.err = 0; this.errT = 0; this.wander = null; this.wanderT = 0; this.S = SKILL[skill]; this.reaction = rand(...this.S.react); this.seen = 0; this.hold = 0; this.ahead = null; }
  think(dt) {
    const t = this.t, c = { throttle: 0, steer: 0, turret: 0, fire: false, zoom: false };
    if (!t.alive) return c;
    const S = this.S, foeWave = t.waveFoe; this.hold -= dt;
    this.retarget -= dt;
    if (this.retarget <= 0 || (this.target && !this.target.alive)) {
      this.retarget = rand(2.5, 4.5); let best = null, bd = 1e9;
      for (const o of tanks) { if (!foes(o, t) || !o.alive) continue; let d = o.pos.distanceTo(t.pos); if (o === t.lastHitBy) d *= .5; if (d < bd) { bd = d; best = o; } }
      this.target = best;
      if (Math.random() < .3) this.side *= -1;
    }
    const tg = this.target;
    let dest = null;
    const repair = !foeWave && t.pct < S.repair ? pickups.find(p => p.active && p.type === 'repair' && Math.hypot(p.x - t.pos.x, p.z - t.pos.z) < 140) : null;
    if (repair) dest = { x: repair.x, z: repair.z };
    else if (tg) {
      const dx = tg.pos.x - t.pos.x, dz = tg.pos.z - t.pos.z, d = Math.hypot(dx, dz) || .01;
      this.hideT = (this.hideT || 0) - dt; const hurt = time - t.hitAt < 2.5;
      if (this.hide && (this.hideT <= 0 || (t.reload < .2 && t.pct > 60))) this.hide = null;
      if (!this.hide && this.hideT <= -6 && S.cover && d < sight && (t.pct < 45 || (hurt && t.reload > 1))) { this.hideT = -4.5; if (Math.random() < S.cover) { this.hide = this.cover(tg); if (this.hide) this.hideT = t.pct < 45 ? 7 : 3.5; } }
      const far = Math.min(95, sight * .6); this.goal = mode === 'capture' ? this.village() : null;
      if (this.hide) dest = this.hide;
      else if (this.goal && (d > 150 || !t.lock)) { const G = this.goal, n = Math.hypot(G.x - t.pos.x, G.z - t.pos.z); dest = n < ZONE * .6 ? { x: t.pos.x, z: t.pos.z } : G; }
      else if (d > far) dest = { x: tg.pos.x, z: tg.pos.z };
      else { const k = d < 40 ? -.6 : .15; dest = { x: t.pos.x + dx / d * k * 30 + dz / d * this.side * 30, z: t.pos.z + dz / d * k * 30 - dx / d * this.side * 30 }; }
    } else {
      this.wanderT -= dt;
      if (!this.wander || this.wanderT <= 0) { this.wander = BIG ? { x: clamp(t.pos.x + rand(-120, 120), -ARENA, ARENA), z: clamp(t.pos.z + rand(-120, 120), -ARENA, ARENA) } : { x: rand(-120, 120), z: rand(-120, 120) }; this.wanderT = 10; }
      dest = this.wander;
    }
    const stay = Math.hypot(dest.x - t.pos.x, dest.z - t.pos.z) < 5, step = stay ? dest : this.follow(dest, dt), onDeck = decks.length && Math.abs(deckAt(t.pos.x, t.pos.z) - groundAt(t.pos.x, t.pos.z)) < .01;
    let dyaw = stay ? 0 : wrap(Math.atan2(step.x - t.pos.x, step.z - t.pos.z) - t.yaw);
    // obstacle probe
    const probe = (a, dist) => { const x = t.pos.x + Math.sin(a) * dist, z = t.pos.z + Math.cos(a) * dist; if (Math.abs(x) > ARENA - 4 || Math.abs(z) > ARENA - 4) return true; if (groundAt(x, z) < WATER_Y - .6) return true; const o = { x: 0, z: 0 }; for (const ob of gridQuery(x, z, 3)) if (ob.type !== 'tree' && circlePush(ob, x, z, ob.rail ? 1.5 : 2.8, o)) return true; return false; };
    // on a way that was looked for, only what stands right in front matters
    const led = this.way && this.way.length;
    if (!stay && !(led && t.inWater) && !(led && openWay(t.pos.x, t.pos.z, step.x, step.z)) && !(led && onDeck) && (probe(t.yaw, led ? 5 : 7) || (!onDeck && !led && probe(t.yaw, 12)))) { const l = probe(t.yaw + .7, 9), r = probe(t.yaw - .7, 9); dyaw = !l ? 1 : !r ? -1 : this.side * 2; }
    c.steer = clamp(dyaw * 2, -1, 1);
    c.throttle = Math.abs(dyaw) > 1.3 ? .15 : S.drive;
    if (onDeck && Math.abs(dyaw) > .5) c.throttle = .12;
    if (stay || Math.hypot(dest.x - t.pos.x, dest.z - t.pos.z) < 6) c.throttle = 0;
    if (Math.abs(t.speed) < 1 && c.throttle > .5) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 1.4) { this.unstuck = rand(1, 2.2); this.wayT = 0; this.stuck = 0; this.side *= -1; }
    if (this.unstuck > 0) { this.unstuck -= dt; c.throttle = -1; c.steer = this.side; }
    // turret
    this.errT -= dt; if (this.errT <= 0) { this.errT = rand(.4, 1.2); this.err = rand(-S.err, S.err); }
    if (tg && tg.alive) {
      const d = tg.pos.distanceTo(t.pos);
      let ax = tg.pos.x, az = tg.pos.z; this.ahead = null;
      if (S.lead && Math.abs(tg.speed) > 2 && lineOfSight(t.eye, tg.center)) {      // hard: to where the target will be
        const f = d / t.vs + .05, v = tg.center; ax += Math.sin(tg.yaw) * tg.speed * f; az += Math.cos(tg.yaw) * tg.speed * f; this.ahead = new THREE.Vector3(ax, v.y + groundAt(ax, az) - groundAt(tg.pos.x, tg.pos.z), az);
      }
      const want = Math.atan2(ax - t.pos.x, az - t.pos.z) + this.err * Math.min(1, d / 60);
      const diff = wrap(want - t.aimYaw);
      c.turret = clamp(diff * 5, -S.turn, S.turn);
      if (t.lock === tg || this.ahead) this.seen += dt; else this.seen = 0;
      c.fire = this.seen > this.reaction && this.hold <= 0 && Math.abs(diff) < (S.lead ? .035 : .05) && d < Math.min(S.see, sight) && countdown <= 0;
      // explosive shells for groups and for somebody behind armour; things from the crates when they help
      if (t.reload > .3 || !this.sorted) { this.sorted = true; const g = tanks.filter(o => foes(o, t) && o.alive && o.pos.distanceTo(tg.pos) < 10).length; t.ammo = g > 1 || tg.kind === 'scout' ? 1 : 0; }
      if (t.item && skill !== 'easy') { this.itemT = (this.itemT ?? rand(2, 6)) - dt; const k = t.item.k, back = Math.abs(wrap(Math.atan2(tg.pos.x - t.pos.x, tg.pos.z - t.pos.z) - t.yaw)) > 2; if (this.itemT <= 0 && (k === 'mine' ? d < 70 && back || (this.goal && d < 200 && Math.random() < .3) : k === 'smoke' ? t.pct < 50 && time - t.hitAt < 2 : t.lock === tg && d > 55 && Math.abs(tg.speed) < 4)) { useItem(t); this.itemT = rand(5, 11); } }
      if (c.fire && t.reload === 0) this.hold = RELOAD + rand(0, S.pause * 2);
    } else { this.ahead = null; c.turret = clamp(-t.turretYaw * 2, -1, 1); }
    return c;
  }
}

/* =====================================================================
   Input
   ===================================================================== */
const KEYSETS = {
  kb1: { label: 'Keyboard — WASD', up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], tl: ['KeyQ'], tr: ['KeyE'], eu: ['KeyR'], ed: ['KeyF'], fire: ['Space'], zoom: ['ShiftLeft', 'KeyC'], view: ['KeyV'], ammo: ['KeyX'], item: ['KeyG'], map: ['KeyT', 'KeyM'] },
  kbm: { label: 'Mouse + WASD', mouse: true, up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], tl: ['KeyQ'], tr: ['KeyE'], eu: ['KeyR'], ed: ['KeyF'], fire: ['Space'], zoom: ['ShiftLeft', 'KeyC'], view: ['KeyV'], ammo: ['KeyX'], item: ['KeyG'], map: ['KeyT', 'KeyM'] },
  kb2: { label: 'Keyboard — Arrows', up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], tl: ['Comma', 'Delete'], tr: ['Period', 'End'], eu: ['Semicolon', 'PageUp'], ed: ['Slash', 'PageDown'], fire: ['ControlRight', 'Enter'], zoom: ['ShiftRight'], view: ['Backslash', 'Home'], ammo: ['BracketLeft'], item: ['BracketRight'], map: ['Quote'] },
  kb3: { label: 'Keyboard — IJKL', up: ['KeyI'], down: ['KeyK'], left: ['KeyJ'], right: ['KeyL'], tl: ['KeyU'], tr: ['KeyO'], eu: ['Digit8'], ed: ['KeyM'], fire: ['KeyH', 'KeyP'], zoom: ['KeyN'], view: ['KeyY'], ammo: ['KeyB'], item: ['Digit7'], map: ['Digit9'] },
  kb4: { label: 'Keyboard — Numpad', up: ['Numpad8'], down: ['Numpad5'], left: ['Numpad4'], right: ['Numpad6'], tl: ['Numpad7'], tr: ['Numpad9'], eu: ['NumpadAdd'], ed: ['NumpadSubtract'], fire: ['Numpad0', 'NumpadEnter'], zoom: ['NumpadDecimal', 'Numpad1'], view: ['Numpad3'], ammo: ['Numpad2'], item: ['NumpadMultiply'], map: ['NumpadDivide'] },
  touch: { label: 'Touch screen', touch: true, up: [], down: [], left: [], right: [], tl: [], tr: [], eu: [], ed: [], fire: [], zoom: [], view: [] },
};
const INPUTS = Object.keys(KEYSETS);
const inputLabel = id => KEYSETS[id].label;
// the player says which key does what (keys.js); WASD with and without mouse are not played at the same time as a rule, so they may share keys
const keyMap = keySetup({ store: 'ironclad.v4.keys', sets: KEYSETS, label: c => keyLabel(c), twins: (a, b) => [a, b].every(k => k === 'kb1' || k === 'kbm'), changed: () => { GAME_KEYS = keyMap.used(); renderMenu(); } });
let GAME_KEYS = keyMap.used();
const keys = new Set();
let layoutMap = null;
navigator.keyboard?.getLayoutMap?.().then(m => { layoutMap = m; renderMenu(); }).catch(() => { });
function keyLabel(code) {
  const sp = { Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ControlRight: 'R-Ctrl', ShiftRight: 'R-Shift', ShiftLeft: 'L-Shift', Enter: 'Enter', NumpadEnter: 'Num Enter', Delete: 'Del', PageDown: 'PgDn', PageUp: 'PgUp', End: 'End', Home: 'Home', Backslash: '\\', NumpadSubtract: 'Num −', NumpadDecimal: 'Num .', NumpadAdd: 'Num +', NumpadMultiply: 'Num ×', NumpadDivide: 'Num ÷' };
  if (sp[code]) return sp[code];
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  const l = keyMap.names[code] || layoutMap?.get(code); if (l) return l.toUpperCase();
  if (code.startsWith('Key')) return code.slice(3);
  return { Comma: ',', Period: '.', Semicolon: ';', Slash: '/', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Backspace: 'Backspace', ControlLeft: 'L-Ctrl', AltLeft: 'L-Alt', AltRight: 'R-Alt' }[code] || (code.startsWith('Digit') ? code.slice(5) : code);
}
const typing = e => e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
addEventListener('keydown', e => {
  if (keyMap.waiting && state === 'menu') { keyMap.learn(e); keyMap.press(e); return; }
  if (typing(e)) return;
  if (!e.repeat && keyMap.learn(e) && state === 'menu') renderMenu();
  if (state === 'play' && (GAME_KEYS.has(e.code) || e.code === 'Tab')) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (padKeys.waiting) { if (e.code === 'Escape') { padKeys.cancel(); renderMenu(); } return; }
  if (state === 'play') for (const h of humans) for (const a of ['view', 'map', 'ammo', 'item']) if (KEYSETS[h.input][a]?.includes(e.code) && !pauseOpen()) act(h, a);
  // T and M open the map for the first player also when he plays with something else and nobody uses that key
  if (state === 'play' && !pauseOpen() && (e.code === 'KeyT' || e.code === 'KeyM') && !e.metaKey && !e.ctrlKey && humans[0] && !humans.some(h => Object.values(KEYSETS[h.input]).some(l => Array.isArray(l) && l.includes(e.code)))) act(humans[0], 'map');
  if (state === 'play' && pauseOpen() ? keyMap.has('quit', e.code) : state === 'over' && overReady && keyMap.has('quit', e.code)) { e.preventDefault(); keys.clear(); showMenu(); return; }
  if (state === 'play' && pauseOpen() && e.code === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); togglePause(); return; }
  if (state === 'play' && keyMap.has('pause', e.code)) { togglePause(); return; }
  if (e.code === 'Escape' && performance.now() - Mouse.lostAt > 400) togglePause();
  if (e.code === 'Enter' && state === 'menu' && !menuEl.classList.contains('hidden') && !NET.client) launch();
  if (e.code === 'Enter' && state === 'over' && overReady && !NET.client) launch();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); Mouse.fire = Mouse.zoom = false; });
// what one press does: view, map, the other shells, the thing from the crate
function act(t, what) {
  if (!t) return; if (what === 'view') changeView(t); else if (what === 'map') t.mapMode = (t.mapMode + 1) % (BIG ? 3 : 2);
  else if (what === 'ammo') { t.wantAmmo = t.wantAmmo ? 0 : 1; Sfx.reloadClick(t.viewPan); } else if (what === 'item') t.itemPress = true;
}
function changeView(t) { t.view = t.view === 'behind' ? 'turret' : 'behind'; settings.view = t.view; saveSettings(); }
const anyKey = list => list.some(k => keys.has(k));

// Mouse aiming (one local player picks "Mouse + WASD"): pointer lock on the game view,
// movement steers an aim point the turret and gun follow, LMB fires, RMB holds the gunner sight.
const MOUSE_SENS = { low: .0012, medium: .0022, high: .0036 };
const Mouse = { dx: 0, dy: 0, fire: false, zoom: false, lostAt: -1e9,
  get locked() { return document.pointerLockElement === glCanvas; },
  wanted() { return state === 'play' && humans.some(h => KEYSETS[h.input]?.mouse) && pauseEl.classList.contains('hidden'); },
  lock() { if (this.wanted() && !this.locked) try { const r = glCanvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (e) { } },
};
glCanvas.addEventListener('mousedown', e => {
  if (!Mouse.wanted()) return;
  if (!Mouse.locked) { Mouse.lock(); return; }   // first click only captures the mouse
  if (e.button === 0) Mouse.fire = true;
  if (e.button === 2) Mouse.zoom = true;
});
addEventListener('mouseup', e => { if (e.button === 0) Mouse.fire = false; if (e.button === 2) Mouse.zoom = false; });
addEventListener('mousemove', e => { if (Mouse.locked) { Mouse.dx += e.movementX || 0; Mouse.dy += e.movementY || 0; } });
// a click or tap on the radar opens the map, too
glCanvas.addEventListener('pointerdown', e => { if (state !== 'play' || pauseOpen() || Mouse.locked) return; const h = humans.find(t => t.alive && t.radarAt && Math.hypot(e.clientX - t.radarAt[0], e.clientY - t.radarAt[1]) < t.radarAt[2]); if (h) act(h, 'map'); });
glCanvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => {
  if (Mouse.locked) return;
  Mouse.fire = Mouse.zoom = false; Mouse.dx = Mouse.dy = 0; Mouse.lostAt = performance.now();
  // Esc releases pointer lock (and the browser swallows that key press): treat it as pause
  if (state === 'play' && pauseEl.classList.contains('hidden') && humans.some(h => KEYSETS[h.input]?.mouse)) togglePause();
});

// Xbox controllers (Gamepad API, standard layout) — same scheme as the train game:
// a controller joins by pressing A and takes the first free player slot. Pads that mirror an
// already joined pad in the same frame (e.g. the virtual "xboxdrv userspace driver") are marked
// as duplicates and ignored. Every player keeps a keyboard set as fallback.
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
// V2: the player says which button does what (pads.js); all other buttons never reach the game
padKeys.setup({ store: 'ironclad.v4.pad', source: (get => () => get ? Array.from(get()) : [])(navigator.getGamepads?.bind(navigator)),
  actions: [['fire', 'Fire', [7, 5]], ['zoom', 'Gunner sight (hold)', [6, 4]], ['center', 'Turret to the front', [3]], ['view', 'View: turret / behind', [2]], ['ammo', 'Other shells', [1]], ['item', 'Mine, smoke, air strike', [0]], ['map', 'Map', [11, 8, 17]], ['pause', 'Start, pause', [9]], ['ok', 'Join, confirm', [0]], ['leave', 'Leave, back', [1]]],
  play: ['fire', 'zoom', 'center', 'view', 'ammo', 'item', 'map'], beside: ['ok', 'leave'], dpad: ['D-pad drives the tank', true] });
const PLACE = { fire: BTN.RT, zoom: BTN.LT, center: BTN.Y, view: BTN.X, pause: BTN.START, ok: BTN.A, leave: BTN.B, ammo: BTN.LB, item: BTN.RB, map: BTN.BACK };
function seenPad(g) {
  if (!g || !g.connected) return g;
  const on = new Set(), quiet = padKeys.quiet;
  if (!quiet) {
    for (const id of padKeys.read(g)) on.add(PLACE[id]);
    if (on.has(BTN.RT) && !padKeys.buttons.ok.length) on.add(BTN.A);       // nothing to join and confirm with: fire does
    if (state === 'menu' || padKeys.dpad) for (let k = 12; k < 16; k++) if (padKeys.down(g, k)) on.add(k);
  }
  return { id: g.id, index: g.index, connected: true, vibrationActuator: g.vibrationActuator, axes: quiet ? g.axes.map(() => 0) : g.axes, raw: g,
    buttons: Array.from({ length: Math.max(17, g.buttons.length) }, (_, i) => ({ pressed: on.has(i), value: on.has(i) ? 1 : 0 })) };
}
const Pads = (() => {
  const owner = [null, null, null, null];   // gamepad.index for P1..P4
  const alias = new Set(), last = {}, edges = {};
  let list = [];
  const mirrors = (a, b) => a.raw.buttons.every((x, i) => !b.raw.buttons[i] || x.pressed === b.raw.buttons[i].pressed)
    && a.axes.every((v, i) => Math.abs(v - (b.axes[i] || 0)) < 0.15);
  function poll(allowJoin = true) {
    list = (navigator.getGamepads && !location.hash.includes('nopad') ? Array.from(navigator.getGamepads()) : []).filter(g => g && g.connected).map(seenPad);
    const joined = [];
    for (let i = 0; i < owner.length; i++) if (owner[i] !== null && !list.some(g => g.index === owner[i])) { owner[i] = null; joined.push(-1); }
    for (const a of [...alias]) if (!list.some(g => g.index === a)) alias.delete(a);
    for (const g of list) {
      const prev = last[g.index] || [], cur = g.buttons.map(b => !!(b && b.pressed));
      edges[g.index] = cur.map((v, i) => v && !prev[i]); last[g.index] = cur;
    }
    const aDown = list.filter(g => edges[g.index][BTN.A]);
    const owned = owner.map(o => list.find(x => x.index === o)).filter(Boolean);
    let fresh = [];
    for (const g of aDown) {
      if (owner.includes(g.index) || alias.has(g.index)) continue;
      if (owned.some(o => mirrors(g, o))) { alias.add(g.index); continue; }
      fresh.push(g);
    }
    // if the press also came from an already joined pad, the new ones are only its duplicates
    if (fresh.length && aDown.some(g => owner.includes(g.index))) { fresh.forEach(g => alias.add(g.index)); fresh = []; }
    fresh.sort((a, b) => /userspace/i.test(a.id) - /userspace/i.test(b.id));
    if (!allowJoin) fresh = [];
    if (fresh.length) {
      const slot = owner.indexOf(null);
      if (slot >= 0) { owner[slot] = fresh[0].index; edges[fresh[0].index][BTN.A] = false; joined.push(slot); rumble(slot, .3, .5, 150); }
      fresh.slice(1).forEach(g => alias.add(g.index));
    }
    return joined;
  }
  const pad = pi => owner[pi] == null ? null : list.find(g => g.index === owner[pi]) || null;
  const pressed = (pi, b) => { const g = pad(pi); return !!(g && edges[g.index] && edges[g.index][b]); };
  const anyPressed = b => owner.some((o, pi) => pressed(pi, b));
  const anyRaw = b => list.some(g => !alias.has(g.index) && edges[g.index] && edges[g.index][b]);
  const whoPressed = b => owner.findIndex((o, pi) => pressed(pi, b));
  function rumble(pi, strong, weak, ms) {
    const g = pad(pi);
    if (g && g.vibrationActuator && g.vibrationActuator.playEffect)
      g.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => { });
  }
  const release = pi => { owner[pi] = null; };
  const name = pi => { const g = pad(pi); return g ? g.id.replace(/\(.*?\)/g, '').trim().slice(0, 30) || 'Controller' : null; };
  const count = () => list.filter(g => !alias.has(g.index)).length;
  return { poll, pad, pressed, anyPressed, anyRaw, whoPressed, rumble, release, name, count, owner };
})();
const rumbleTank = (t, s, w, ms) => { if (t && t.local) Pads.rumble(t.padIndex, s, w, ms); };

function readInput(t) {
  const c = { throttle: 0, steer: 0, turret: 0, pitch: 0, fire: false, zoom: false, center: false };
  const ks = KEYSETS[t.input];
  if (ks) {
    c.throttle = (anyKey(ks.up) ? 1 : 0) - (anyKey(ks.down) ? 1 : 0);
    c.steer = (anyKey(ks.left) ? 1 : 0) - (anyKey(ks.right) ? 1 : 0);
    c.turret = (anyKey(ks.tl) ? 1 : 0) - (anyKey(ks.tr) ? 1 : 0);
    c.pitch = (anyKey(ks.eu) ? 1 : 0) - (anyKey(ks.ed) ? 1 : 0);
    c.fire = anyKey(ks.fire); c.zoom = anyKey(ks.zoom); if (ks.center) c.center = anyKey(ks.center);
  }
  const g = Pads.pad(t.padIndex);
  if (g) {
    const b = i => !!(g.buttons[i] && g.buttons[i].pressed), bv = i => g.buttons[i] ? g.buttons[i].value : 0;
    let lx = g.axes[0] || 0, ly = g.axes[1] || 0;
    const m = Math.hypot(lx, ly);
    if (m < .2) { lx = 0; ly = 0; } else { const k = (m - .2) / .8 / m; lx *= k; ly *= k; }
    let rx = g.axes[2] || 0; rx = Math.abs(rx) < .15 ? 0 : (rx - Math.sign(rx) * .15) / .85;
    c.throttle = clamp(c.throttle - ly + (b(BTN.UP) ? 1 : 0) - (b(BTN.DOWN) ? 1 : 0), -1, 1);
    c.steer = clamp(c.steer - lx + (b(BTN.LEFT) ? 1 : 0) - (b(BTN.RIGHT) ? 1 : 0), -1, 1);
    c.turret = clamp(c.turret - Math.sign(rx) * rx * rx, -1, 1);
    let ry = g.axes[3] || 0; ry = Math.abs(ry) < .15 ? 0 : (ry - Math.sign(ry) * .15) / .85;
    c.pitch = clamp(c.pitch - Math.sign(ry) * ry * ry, -1, 1);
    c.fire = c.fire || bv(BTN.RT) > .35;
    c.zoom = c.zoom || bv(BTN.LT) > .35;
    c.center = c.center || b(BTN.Y);
  }
  c.ammo = t.wantAmmo; c.item = t.itemPress; t.itemPress = false;
  let mdx = Mouse.dx, mdy = Mouse.dy, sens = MOUSE_SENS[settings.mouse] || MOUSE_SENS.medium;
  if (ks && ks.touch) {
    const f = Touch.read(humans.indexOf(t));
    c.throttle = clamp(c.throttle - f.y, -1, 1); c.steer = clamp(c.steer - f.x, -1, 1); c.fire = c.fire || f.fire; c.zoom = c.zoom || f.zoom;
    mdx = f.dx; mdy = f.dy; sens = .0042;
  }
  if (ks && (ks.mouse || ks.touch)) {
    if (ks.mouse) { c.fire = c.fire || Mouse.fire; c.zoom = c.zoom || Mouse.zoom; }
    if (t.alive) {
      const curYaw = t.yaw + t.turretYaw;
      if (!t.mAim) t.mAim = { yaw: curYaw, pitch: t.sightPitch };
      const a = t.mAim, k = sens / Math.max(1, t.zoom);
      a.yaw -= mdx * k; a.pitch = clamp(a.pitch - mdy * k * (ks.touch ? .55 : 1), -.17, .42);
      // keys / stick / centre button take over and drag the aim point along
      if (Math.abs(c.turret) > .05 || c.center) a.yaw = curYaw;
      if (Math.abs(c.pitch) > .05 || c.center) a.pitch = t.sightPitch;
      a.yaw = curYaw + clamp(wrap(a.yaw - curYaw), -2.5, 2.5);
      c.aimYaw = a.yaw; c.aimPitch = a.pitch;
    } else t.mAim = null;
    if (ks.mouse) Mouse.dx = Mouse.dy = 0;
  }
  return c;
}

const Touch = makeTouch({ canvas: glCanvas, views: () => views, players: () => humans, playing: () => state === 'play' && !pauseOpen(), onAct: (i, a) => act(humans[i], a), look: i => ({ ammo: humans[i]?.wantAmmo, item: humans[i]?.item && ITEMS[humans[i].item.k].mark + humans[i].item.n }), onPause: () => togglePause() });
const touchScreen = navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches;

function setQuality(name) {
  if (!QUALITY[name] || name === qName) return;
  const prev = Q; qName = name; Q = QUALITY[name];
  if (prev.shadow !== Q.shadow) { sunLight.shadow.map?.dispose(); sunLight.shadow.map = null; sunLight.shadow.mapSize.set(Q.shadow, Q.shadow); }
  if (prev.soft !== Q.soft || prev.lights !== Q.lights) {
    renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    for (const l of flashLights) { l.visible = Q.lights; l.intensity = 0; }
    scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); });
  }
  for (const c of ground) if (c.fine) c.fine.castShadow = Q.terrainShadow && !BIG;
  applyGrassDensity();
  DPR = Math.min(DEV_DPR, Q.dprMax); dynScale = 1; applyPixelRatio();
}
// ---- adaptive resolution: watch the frame interval and trade pixels for frame rate ----
let dynScale = 1, ftAvg = 16.7, perfT = 0, goodT = 0;
function applyPixelRatio() {
  const pr = Math.max(.5, DPR * dynScale);
  if (Math.abs(renderer.getPixelRatio() - pr) > .01) { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); }
}
function adaptResolution(rawMs) {
  if (rawMs <= 0 || rawMs > 250) return;            // ignore tab switches / hitches
  ftAvg += (rawMs - ftAvg) * .08;
  perfT += rawMs / 1000;
  if (perfT < .5) return; perfT = 0;
  if (ftAvg > 21 && dynScale > .55) { dynScale = Math.max(.55, dynScale - .08); goodT = 0; applyPixelRatio(); }
  else if (ftAvg < 17.8) { goodT += .5; if (goodT >= 4 && dynScale < 1) { dynScale = Math.min(1, dynScale + .05); goodT = 2; applyPixelRatio(); } }
  else goodT = 0;
}
for (const l of flashLights) l.visible = Q.lights;
window.__setQuality = setQuality;

/* =====================================================================
   Menu / game flow
   ===================================================================== */
const settings = { map: 'summer', size: 'large', weather: 'clear', points: 200, kinds: ['tank', 'tank', 'tank', 'tank'], mode: 'ffa', skill: 'medium', teams: 'players', view: 'behind', sound: .8, music: .6, humans: 2, bots: 2, kills: 5, split: 'side', quality: qName, mouse: 'medium', lanIp: '', inputs: ['kb1', 'kb2', 'kb3', 'kb4'] };
if (touchScreen) { settings.humans = 1; settings.inputs[0] = settings.inputs[1] = 'touch'; }
try { Object.assign(settings, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) { }
settings.quality = qName;
if (!MOUSE_SENS[settings.mouse]) settings.mouse = 'medium';
if (typeof settings.lanIp !== 'string') settings.lanIp = '';
settings.kinds = [0, 1, 2, 3].map(i => PLAY_KINDS.includes(settings.kinds?.[i]) ? settings.kinds[i] : 'tank');
settings.inputs = [0, 1, 2, 3].map(i => KEYSETS[settings.inputs?.[i]] ? settings.inputs[i] : ['kb1', 'kb2', 'kb3', 'kb4'][i]);
let state = 'menu', paused = false, countdown = 0, overReady = false, matchTime = 0, matchKills = settings.kills;
const menuEl = document.getElementById('menu'), pauseEl = document.getElementById('pause'), overEl = document.getElementById('over');
const MAX_TANKS = 8;
const pauseOpen = () => !pauseEl.classList.contains('hidden');
// keep humans + remote players + AI within the 8 colours / spawn points, and never start a match alone
function fixCounts() {
  const remote = NET.host ? NET.livePeers().length : 0;
  const minBots = settings.humans + remote >= 2 && !(sided(settings.mode) && settings.teams === 'players') ? 0 : 1;
  settings.bots = clamp(settings.bots, Math.min(minBots, MAX_TANKS - settings.humans - remote), Math.max(0, MAX_TANKS - settings.humans - remote));
}
function seg(id, values, key, fmt = v => v) {
  const el = document.getElementById(id); el.innerHTML = '';
  for (const v of values) {
    const b = document.createElement('button'); b.textContent = fmt(v); if (settings[key] === v) b.className = 'on';
    b.onclick = () => { settings[key] = v; fixCounts(); renderMenu(); };
    el.appendChild(b);
  }
}
let menuMap = null;
const cap = v => v[0].toUpperCase() + v.slice(1);
function renderMenu() {
  const guest = NET.mode === 'join';
  const T = { summer: 'Summer', winter: 'Winter', desert: 'Desert', evening: 'Evening', random: 'Random' };
  seg('optMap', [...MAPS, 'random'], 'map', v => T[v]);
  seg('optSize', Object.keys(SIZES), 'size', v => SIZES[v].label);
  seg('optWeather', [...LOOK.WEATHER, 'random'], 'weather', v => v === 'rain' ? ({ winter: 'Snowstorm', desert: 'Sandstorm' })[settings.map] || 'Rain' : cap(v));
  seg('optMode', ['ffa', 'teams', 'capture', 'waves'], 'mode', v => ({ ffa: 'All against all', teams: 'Teams', capture: 'Villages', waves: 'Waves' })[v]);
  seg('optPoints', [100, 200, 400], 'points');
  seg('optSkill', ['easy', 'medium', 'hard'], 'skill', cap);
  seg('optTeams', ['players', 'mixed'], 'teams', v => v === 'players' ? 'Players against computer' : 'Mixed');
  document.getElementById('modeNote').textContent = { ffa: '', teams: 'No harm to friends. The team that has the kills first wins.', capture: 'Two teams, three villages. Stay near a flag to take the village. Every village you hold brings points, a destroyed enemy brings 3.', waves: 'Together against more and more enemies; every fifth wave brings a boss. You share the lives.' }[settings.mode];
  seg('optHumans', [1, 2, 3, 4], 'humans');
  seg('optBots', [0, 1, 2, 3, 4, 5, 6, 7], 'bots');
  seg('optKills', [3, 5, 10, 20], 'kills');
  seg('optView', ['behind', 'turret'], 'view', v => v === 'behind' ? 'Behind' : 'Turret');
  seg('optSplit', ['side', 'stack'], 'split', v => v === 'side' ? 'Side by side' : 'Stacked');
  seg('optQuality', ['low', 'medium', 'high'], 'quality', cap);
  seg('optMouse', ['low', 'medium', 'high'], 'mouse', cap);
  const lanSeg = document.getElementById('optLan'); lanSeg.innerHTML = '';
  for (const [v, label] of [['off', 'Off'], ['host', 'Host'], ['join', 'Join']]) {
    const b = document.createElement('button'); b.textContent = label; if (NET.mode === v) b.className = 'on';
    b.onclick = () => setLanMode(v); lanSeg.appendChild(b);
  }
  setQuality(settings.quality);
  const localN = guest ? 1 : settings.humans;
  const wave = settings.mode === 'waves', show = (id, on) => { document.getElementById(id).parentElement.style.display = on ? '' : 'none'; };
  for (const id of ['optMap', 'optSize', 'optWeather', 'optMode', 'optSkill', 'optHumans']) show(id, !guest);
  show('optBots', !guest && !wave); show('optKills', !guest && !wave && settings.mode !== 'capture'); show('optPoints', !guest && settings.mode === 'capture'); show('optTeams', !guest && sided(settings.mode)); document.getElementById('modeNote').style.display = guest ? 'none' : '';
  if (state === 'menu' && !guest && settings.map !== 'random' && menuMap !== settings.map) { menuMap = settings.map; saveSettings(); setTimeout(() => { if (state === 'menu') showMenu(); }, 30); }
  const splitEl = document.getElementById('splitOpt');
  splitEl.style.display = guest ? 'none' : ''; splitEl.style.opacity = settings.humans === 2 ? 1 : .35;
  document.getElementById('mouseOpt').style.opacity = settings.inputs.slice(0, localN).some(i => KEYSETS[i].mouse) ? 1 : .35;
  document.getElementById('startBtn').style.display = guest ? 'none' : '';
  const cards = document.getElementById('cards'); cards.innerHTML = '';
  const ok = padKeys.first('ok') || padKeys.first('fire'), leave = padKeys.first('leave'), pk = id => padKeys.name(id) || '–';
  for (let i = 0; i < localN; i++) {
    const col = COLORS[sided(settings.mode) && !guest ? (settings.teams === 'players' ? TEAMS[0].colors[i] : TEAMS[i % 2].colors[i >> 1]) : i], id = settings.inputs[i];
    const d = document.createElement('div'); d.className = 'card'; d.style.setProperty('--c', guest ? 'var(--acc)' : col.css);
    const ks = KEYSETS[id];
    const k = list => list.map(c => c ? `<kbd>${keyLabel(c).replace(/[&<>]/g, m => `&#${m.charCodeAt(0)};`)}</kbd>` : '–').join(' / ') || '–';
    const pn = Pads.name(i);
    const drive = ks.touch ? '' : `Drive ${k([ks.up[0], ks.left[0], ks.down[0], ks.right[0]]).replaceAll(' / ', ' ')}<br>`;
    const keysTxt = ks.touch ? 'Left thumb drives, right thumb aims.<br>All buttons are on the screen.'
      : drive + (ks.mouse ? `Aim with the <b>mouse</b> (click the view first)<br>Fire <kbd>LMB</kbd> / ${k(ks.fire)}<br>Sight <kbd>RMB</kbd> / ${k(ks.zoom)}`
        : `Turret ${k(ks.tl)} ${k(ks.tr)} · Gun ${k(ks.eu)} ${k(ks.ed)}<br>Fire ${k(ks.fire)}<br>Sight ${k(ks.zoom)}`) + ` · View ${k(ks.view)}<br>Shells ${k(ks.ammo)} · Crate item ${k(ks.item)} · Map ${k(ks.map)}`;
    d.innerHTML = `<h3>${guest ? 'YOUR TANK' : `P${i + 1} · ${col.name}`}</h3>
      <div class="pad ${pn ? 'on' : ''}">🎮 ${pn ? `${pn}${leave ? ` <span>· ${leave} leaves</span>` : ''}` : `Press <b>${ok}</b> on a controller to join`}</div>
      ${pn ? `<div class="keys">Left stick drives · right stick aims<br>Fire ${pk('fire')} · Sight ${pk('zoom')} · View ${pk('view')}<br>Shells ${pk('ammo')} · Crate item ${pk('item')} · Map ${pk('map')}</div>` : ''}
      <label class="kbl">Tank</label><select data-kind>${PLAY_KINDS.map(x => `<option value="${x}" ${x === settings.kinds[i] ? 'selected' : ''}>${KIND_TEXT[x]}</option>`).join('')}</select>
      <label class="kbl">${pn ? 'Or play with' : 'Play with'}</label>
      <select data-input>${INPUTS.map(x => `<option value="${x}" ${x === id ? 'selected' : ''}>${inputLabel(x)}</option>`).join('')}</select>
      <div class="keys">${keysTxt}</div>`;
    d.querySelector('[data-kind]').onchange = e => { settings.kinds[i] = e.target.value; if (guest) sendKind(); saveSettings(); };
    d.querySelector('[data-input]').onchange = e => { settings.inputs[i] = e.target.value; renderMenu(); };
    cards.appendChild(d);
  }
  const box = document.getElementById('padList'), was = box.innerHTML, now = padKeys.html(); if (was !== now) box.innerHTML = now;
  const kl = document.getElementById('keyList'), kh = keyMap.html(); if (kl.was !== kh) { kl.innerHTML = kh; kl.was = kh; }
  renderSound();
  renderLan();
  saveSettings();
}
// tabs, volumes, full screen
let tab = 'match';
function showTab(name) {
  tab = name; padKeys.cancel(); keyMap.cancel();
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  for (const s of document.querySelectorAll('.tab')) s.classList.toggle('hidden', s.id !== 'tab-' + name);
}
for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => { showTab(b.dataset.tab); renderMenu(); };
document.getElementById('padList').addEventListener('click', e => { if (padKeys.click(e)) renderMenu(); });
padKeys.onchange(() => renderMenu());
document.getElementById('keyList').addEventListener('click', e => keyMap.click(e));
function renderSound() {
  for (const el of document.querySelectorAll('[data-vol]')) if (document.activeElement !== el) el.value = Math.round(settings[el.dataset.vol] * 100);
}
for (const el of document.querySelectorAll('[data-vol]')) el.oninput = () => { settings[el.dataset.vol] = el.value / 100; applySound(); renderSound(); saveSettings(); };
function applySound() { Sfx.volume = settings.sound; Sfx.level(); window.tankMusicVolume?.(settings.music); }
const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
for (const b of document.querySelectorAll('.full')) b.onclick = () => { const e = document.documentElement; if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { const p = (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e); p?.catch?.(() => { }); } };
function saveSettings() { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch (e) { } }
const MAPS = Object.keys(LOOK.THEMES);
const mapOf = () => MAPS.includes(settings.map) ? settings.map : MAPS[Math.random() * MAPS.length | 0];
// who is with whom, and in which colour
function sides(n, isBot) {
  if (mode === 'ffa') return Array.from({ length: n }, (_, i) => [null, i]);
  const used = [0, 0], out = [];
  for (let i = 0; i < n; i++) { const k = mode === 'waves' ? (isBot(i) ? 1 : 0) : settings.teams === 'players' ? (isBot(i) ? 1 : 0) : used[0] <= used[1] ? 0 : 1; out.push([k, mode === 'waves' && !k ? i : TEAMS[k].colors[used[k] % 4]]); used[k]++; }
  return out;
}
/* ---- waves: enemies come in groups; the computer that hosts decides, the others are told in every snapshot */
const freeFoes = () => tanks.filter(t => t.waveFoe && t.out);
function nextWave() {
  W.n++; const p = tanks.filter(t => !t.waveFoe).length, n = Math.round(2 + W.n * .9 + (p - 1) * 1.2), boss = W.n % 5 === 0;
  W.queue = Array.from({ length: n }, () => { const r = Math.random(); return W.n > 2 && r < .12 + W.n * .02 ? 'heavy' : W.n > 1 && r > .68 ? 'scout' : 'tank'; });
  if (boss) W.queue = ['boss', ...W.queue.slice(0, Math.ceil(n * .6))];
  W.left = W.queue.length; W.gap = 0;
  tellAll(boss ? `WAVE ${W.n} · BOSS` : `WAVE ${W.n}`, '#ffd34d', 3, true);
}
function tellAll(text, col, t, big) { for (const h of tanks) if (!h.isBot) tankMsg(h, { text, col, t, big }); }
function updateWaves(dt) {
  if (mode !== 'waves' || state !== 'play' || NET.mirror || countdown > 0) return;
  const crew = tanks.filter(t => !t.waveFoe);
  if (W.lives <= 0 && crew.every(t => !t.alive && t.respawnT < 1e8 + 1e9)) { if (crew.every(t => !t.alive)) { endMatch(crew[0]); return; } }
  W.left = W.queue.length + tanks.filter(t => t.waveFoe && t.alive).length;
  if (W.rest > 0) { W.rest -= dt; if (W.rest <= 0) nextWave(); return; }
  if (!W.left) {
    W.rest = 7; if (W.n) { W.lives = Math.min(9, W.lives + 1); for (const t of crew) if (t.alive) t.hp = Math.min(t.maxHp, t.hp + 50); tellAll(`WAVE ${W.n} CLEARED  ·  +1 LIFE  ·  REPAIRED`, '#8dff7a', 4); }
    else W.rest = .1;
    return;
  }
  W.gap -= dt; const f = freeFoes();
  if (W.queue.length && f.length && W.gap <= 0) { W.gap = 1.1; const t = f[0]; t.setKind(W.queue.shift()); t.bot = new Bot(t); t.killedBy = null; t.spawn(); }
}
function showMenu() {
  if (NET.inGame) NET.broadcast({ t: 'menu' });
  NET.inGame = false; NET.cm = false; NET.me = null;
  if (document.pointerLockElement) document.exitPointerLock();
  state = 'menu'; paused = false; Sfx.hush = false; Sfx.level(); Sfx.weather(null); window.tankMusic?.('lobby', 1);
  overEl.classList.add('hidden'); pauseEl.classList.add('hidden'); menuEl.classList.remove('hidden');
  for (const t of tanks) t.dispose();
  tanks = []; humans = []; clearShells(); clearDebris(); smokeP.clear(); glowP.clear(); killFeed = [];
  mode = 'ffa'; skill = 'medium';
  const shown = mapOf(); menuMap = settings.map === 'random' ? null : shown;
  buildWorld((Math.random() * 1e9) | 0, shown);
  for (let i = 0; i < 4; i++) { const t = new Tank(i + 4, true); tanks.push(t); }
  tanks.forEach((t, i) => t.spawn(spawns[(i * 2) % spawns.length]));
  countdown = 0;
  fixCounts();
  renderMenu();
}
function clearShells() { for (const s of shells) { scene.remove(s.mesh); shellPool.push(s.mesh); } shells = []; }
function resetMatchScene() {
  Touch.reset();
  menuEl.classList.add('hidden'); overEl.classList.add('hidden'); pauseEl.classList.add('hidden');
  for (const t of tanks) t.dispose();
  tanks = []; clearShells(); clearDebris(); smokeP.clear(); glowP.clear(); killFeed = [];
}
// big map: where on it does this match begin? One place for everybody, or one for each team, not far from each other
function startPlaces() {
  const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), inner = spawns.filter(s => Math.max(Math.abs(s.x), Math.abs(s.z)) < ARENA * .8); let c = (inner.length ? inner : spawns)[Math.random() * (inner.length || spawns.length) | 0];
  const nearest = [...spawns].sort((a, b) => far(a, c) - far(b, c));
  if (mode === 'ffa') { const l = nearest.slice(0, tanks.length), m = { x: l.reduce((s, p) => s + p.x, 0) / l.length, z: l.reduce((s, p) => s + p.z, 0) / l.length }; l.sort(() => Math.random() - .5); tanks.forEach((t, i) => t.spawn({ ...l[i], look: m })); return; }
  let other = nearest.find(s => far(s, c) > 240) || nearest[1] || c;
  if (mode === 'capture') {       // the teams start on two sides of the villages
    const m = { x: CAP.pts.reduce((s, p) => s + p.x, 0) / 3, z: CAP.pts.reduce((s, p) => s + p.z, 0) / 3 }, R = Math.max(...CAP.pts.map(p => far(p, m))) + 90, l = spawns.filter(s => far(s, m) < R + 260 && CAP.pts.every(p => far(p, s) > 120)); let b = [-1e9];
    for (const p of l) for (const q of l) { const near = w => Math.min(...CAP.pts.map(z => far(z, w))), v = far(p, q) - 2 * Math.abs(near(p) - near(q)) - .6 * (near(p) + near(q)); if (v > b[0]) b = [v, p, q]; } if (b[1]) { c = b[1]; other = b[2]; }
  }
  const used = [0, 0], dir = Math.atan2(other.x - c.x, other.z - c.z);
  for (const t of tanks) {
    if (t.waveFoe) { t.setOut(true); continue; }
    const k = used[t.team ? 1 : 0]++, S = t.team ? other : c, L = t.team ? c : other, off = [-4.5, 4.5, -13.5, 13.5, -22, 22, -4.5, 4.5][k], back = k > 5 ? 11 : 0;     // side by side
    t.spawn({ x: S.x + Math.cos(dir) * off + Math.sin(dir) * back * (t.team ? 1 : -1), z: S.z - Math.sin(dir) * off + Math.cos(dir) * back * (t.team ? 1 : -1), look: L });
  }
}
// a big map takes a moment to build: say so first
const busyEl = document.getElementById('busy'); let starting = false;
function launch() {
  if (starting || NET.mode === 'join') return;
  if (settings.size === 'small') return startMatch();
  Sfx.init(); starting = true; busyEl.classList.remove('hidden');
  setTimeout(() => { try { startMatch(); } finally { starting = false; busyEl.classList.add('hidden'); } }, 60);
}
function startMatch() {
  if (NET.mode === 'join') return;          // guests are started by the host
  Sfx.init();
  document.activeElement?.blur?.();
  resetMatchScene();
  const seed = (Math.random() * 1e9) | 0;
  mode = settings.mode; skill = settings.skill; const map = mapOf();
  const wx = LOOK.WEATHER.includes(settings.weather) ? settings.weather : LOOK.WEATHER[Math.random() * LOOK.WEATHER.length | 0];
  buildWorld(seed, map, settings.size, wx);
  const remotes = NET.host ? NET.openPeers() : [];
  fixCounts();
  let slot = 0;
  const people = settings.humans + remotes.length, needed = people < 2 || (sided(mode) && settings.teams === 'players') ? 1 : 0;
  const bots = mode === 'waves' ? MAX_TANKS - people : Math.max(needed, Math.min(settings.bots, MAX_TANKS - people)), S = sides(people + bots, i => i >= people);
  const make = bot => new Tank(slot, bot, ...S[slot++]);
  for (let i = 0; i < settings.humans; i++) { const t = make(false); t.input = settings.inputs[i]; t.padIndex = i; t.view = settings.view; t.behind = t.view === 'behind' ? 1 : 0; t.setKind(settings.kinds[i]); tanks.push(t); }
  for (const p of remotes) { const t = make(false); t.remote = p; p.tank = t; p.input = null; p.fireLatch = false; t.setKind(p.kind); tanks.push(t); }
  for (let i = 0; i < bots; i++) { const t = make(true); t.waveFoe = mode === 'waves'; if (!t.waveFoe && skill !== 'easy') { const r = Math.random(); t.setKind(r < .25 ? 'scout' : r < .5 ? 'heavy' : 'tank'); } tanks.push(t); }
  Object.assign(W, { n: 0, left: 0, lives: 2 + people, rest: .1, queue: [], gap: 0 });
  humans = tanks.filter(t => t.local);
  if (mode === 'capture') setCapture(choosePlaces(), settings.points);
  if (BIG) startPlaces(); else {
  const order = spawns.map((s, i) => i).sort(() => Math.random() - .5);
  // spread players: use every other spawn first
  const spread = [...order.filter((_, i) => i % 2 === 0), ...order.filter((_, i) => i % 2 === 1)];
  if (mode === 'ffa') tanks.forEach((t, i) => t.spawn(spawns[spread[i % spread.length]]));
  else {      // a team starts together, on its side of the map
    const at = Math.random() * 8 | 0, used = [0, 0], step = [0, 1, 7, 2];
    for (const t of tanks) if (!t.waveFoe) t.spawn(spawns[(at + (t.team ? 4 : 0) + step[used[t.team]++ % 4]) % 8]); else t.setOut(true);
  }
  }
  layoutViews();
  humans.forEach(h => { h.engine = Sfx.engine(h.viewPan); });
  matchKills = settings.kills;
  window.tankMusic?.('battle', 1); Sfx.hush = false; Sfx.level(); Sfx.weather(TH.raining ? 'rain' : TH.storm ? 'storm' : null);
  state = 'play'; paused = false; countdown = 3.4 + (remotes.length && BIG ? 3 : 0); matchTime = 0; overReady = false;       // guests build the map too
  NET.inGame = remotes.length > 0;
  if (NET.inGame) netSendStart(seed, map, sizeOn);
}
function endMatch(winner) {
  state = 'over'; overReady = false;
  if (NET.inGame) netEv(['e', winner.slot, tanks.map(t => [t.slot, t.kills, t.deaths])]);
  if (document.pointerLockElement) document.exitPointerLock();
  setTimeout(() => { overReady = true; }, 2500);
  const sorted = [...tanks].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const w = document.getElementById('winner'), sub = document.getElementById('overSub'); sub.textContent = 'Match over';
  if (mode === 'capture') { const T = TEAMS[winner.team]; w.textContent = `${T.name} WINS`; w.style.color = T.css; sub.textContent = CAP.score.map(Math.floor).join(' : '); }
  else if (mode === 'waves') {
    let best = 0; try { best = +localStorage.getItem('ironclad.v4.best.' + skill) || 0; if (W.n > best) localStorage.setItem('ironclad.v4.best.' + skill, W.n); } catch (e) { }
    w.textContent = `WAVE ${W.n}`; w.style.color = '#ffd34d'; sub.textContent = W.n > best ? 'New record!' : `You held until this wave · record: ${best}`;
  } else if (mode === 'teams') { const T = TEAMS[winner.team]; w.textContent = `${T.name} WINS`; w.style.color = T.css; sub.textContent = `${teamKills(0)} : ${teamKills(1)}`; }
  else { w.textContent = `${winner.name} WINS`; w.style.color = winner.color.css; }
  if (mode === 'waves') for (let i = sorted.length - 1; i >= 0; i--) if (sorted[i].waveFoe) sorted.splice(i, 1);
  document.getElementById('standings').innerHTML = `<tr><th></th><th style="text-align:left">Crew</th><th>Kills</th><th>Losses</th></tr>` +
    sorted.map((t, i) => `<tr><td>${i + 1}</td><td style="text-align:left;color:${t.color.css};font-weight:700">${t.name}${t === NET.me ? ' (you)' : ''}</td><td style="text-align:center">${t.kills}</td><td style="text-align:center">${t.deaths}</td></tr>`).join('');
  document.getElementById('rematchBtn').style.display = NET.mirror ? 'none' : '';
  document.getElementById('menuBtn').textContent = NET.mirror ? 'LOBBY' : 'MENU';
  document.getElementById('overFoot').innerHTML = NET.mirror ? 'The host decides when the rematch starts — you will be pulled in automatically.' : padText('rematch', 'menu') + keyText('rematch', 'menu');
  setTimeout(() => { if (state === 'over') overEl.classList.remove('hidden'); }, 1800);
  Sfx.ui(0, true);
}
const keyText = (yes, no) => `<br>Keyboard: <b>Enter</b> ${yes}${keyMap.name('quit') ? ` · <b>${keyMap.name('quit')}</b> ${no}` : ''}`;
const padText = (yes, no) => `Controller: <b>${padKeys.first('ok') || padKeys.first('fire')}</b> ${yes}${padKeys.first('leave') ? ` · <b>${padKeys.first('leave')}</b> ${no}` : ''}`;
function togglePause() {
  if (state !== 'play') return;
  const open = !pauseOpen();
  const online = NET.inGame || NET.mirror;   // LAN matches keep running for everyone
  pauseEl.classList.toggle('hidden', !open);
  paused = open && !online;
  if (!online) { Sfx.hush = open; Sfx.level(); }
  document.getElementById('quitBtn').textContent = NET.mirror ? 'LEAVE TO LOBBY' : 'QUIT TO MENU';
  document.getElementById('pauseFoot').innerHTML = padText('resume', 'quit') + keyText('resume', 'quit');
  document.getElementById('pauseNote').textContent = online ? 'LAN match — the battle continues while this menu is open.' : '';
  Touch.reset(); renderSound();
  if (open && document.pointerLockElement) document.exitPointerLock();
  if (!open) Mouse.lock();
}
document.getElementById('startBtn').onclick = launch;
document.getElementById('resumeBtn').onclick = togglePause;
document.getElementById('quitBtn').onclick = () => { showMenu(); };
document.getElementById('rematchBtn').onclick = launch;
document.getElementById('menuBtn').onclick = showMenu;

/* =====================================================================
   LAN play — WebRTC data channels, host-authoritative
   The host runs the whole simulation. Guests send their controls (~60/s) and draw what the host
   reports: ~30 snapshots/s of tank state plus one-off events (shots, impacts, kills, …).
   Connecting needs no server: the host's invite code goes to the guest, the guest's reply code
   comes back (each ~110 characters: ICE credentials, DTLS fingerprint and host candidates).
   ===================================================================== */
const NET = {
  mode: 'off',      // menu choice: 'off' | 'host' | 'join'
  peers: [],        // host: remote players
  conn: null,       // guest: link to the host
  inGame: false,    // host: a match with remote players is running
  cm: false,        // guest: currently mirroring a match from the host
  me: null, snaps: [], clock: null, evq: [], snapT: 0, seq: 0, joinDraft: '', inT: 0, fireHeld: false,
  get host() { return this.mode === 'host'; },
  get client() { return this.mode === 'join' && !!this.conn && this.conn.state === 'open'; },
  get mirror() { return this.cm && this.client; },
  openPeers() { return this.peers.filter(p => p.state === 'open'); },
  livePeers() { return this.peers.filter(p => p.state !== 'failed'); },
  broadcast(msg) { const s = typeof msg === 'string' ? msg : JSON.stringify(msg); for (const p of this.openPeers()) try { p.dc.send(s); } catch (e) { } },
};
const NET_DELAY = .07;   // guests render the host's state this far in the past to interpolate smoothly
function netEv(e) { if (NET.inGame) NET.evq.push(e); }

// ---- connection codes ----
const Sig = {
  b64e: bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  b64d: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0)),
  hex2b: h => Uint8Array.from(h.match(/../g) || [], x => parseInt(x, 16)),
  b2hex: b => [...b].map(x => x.toString(16).padStart(2, '0')).join(''),
  gather(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(res => {
      const t = setTimeout(res, 3000);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  },
  pack(kind, sdp, ip) {
    const get = re => (sdp.match(re) || [])[1];
    const ufrag = get(/a=ice-ufrag:(\S+)/), pwd = get(/a=ice-pwd:(\S+)/), fp = get(/a=fingerprint:sha-256 (\S+)/i);
    if (!ufrag || !pwd || !fp) throw new Error('The browser did not produce a usable connection code.');
    const cands = [];
    for (const m of sdp.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gi))
      if (!m[1].includes(':') && !cands.some(c => c.addr === m[1])) cands.push({ addr: m[1], port: m[2] });
    ip = (ip || '').trim();
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip) && cands.length && !cands.some(c => c.addr === ip)) cands.unshift({ addr: ip, port: cands[0].port });
    if (!cands.length) throw new Error('No network address found — is this PC connected to a network?');
    const enc = c => { const u = c.addr.match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.local$/i); return (u ? '~' + Sig.b64e(Sig.hex2b(u[1].replace(/-/g, ''))) : c.addr) + ':' + c.port; };
    return ['IA4' + kind, ufrag, pwd, Sig.b64e(Sig.hex2b(fp.replace(/:/g, ''))), ...cands.slice(0, 4).map(enc)].join(',');
  },
  unpack(code) {
    const f = String(code).replace(/\s+/g, '').split(',');
    if (f.length < 5 || !/^IA4[OA]$/.test(f[0])) throw new Error("That is not a code from this version of Ironclad Arena.");
    const kind = f[0][3], [ufrag, pwd, fpb] = f.slice(1, 4);
    let fp;
    try { fp = Sig.b2hex(Sig.b64d(fpb)).toUpperCase().match(/../g).join(':'); } catch (e) { throw new Error('The code is damaged — copy it again.'); }
    const cands = f.slice(4).map(c => {
      const i = c.lastIndexOf(':'); let addr = c.slice(0, i); const port = +c.slice(i + 1);
      if (addr[0] === '~') { const h = Sig.b2hex(Sig.b64d(addr.slice(1))); addr = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`; }
      return { addr, port };
    }).filter(c => c.addr && c.port > 0 && c.port < 65536);
    if (!cands.length || fp.length !== 95) throw new Error('The code is damaged — copy it again.');
    const L = ['v=0', `o=- ${Date.now()} 2 IN IP4 127.0.0.1`, 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
      `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, 'a=ice-options:trickle', `a=fingerprint:sha-256 ${fp}`,
      `a=setup:${kind === 'O' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144'];
    cands.forEach((c, i) => L.push(`a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${c.addr} ${c.port} typ host generation 0`));
    L.push('a=end-of-candidates');
    return { kind, sdp: L.join('\r\n') + '\r\n' };
  },
};
const parseMsg = d => { try { return JSON.parse(d); } catch (e) { return null; } };

// ---- host side ----
async function hostInvite() {
  const pc = new RTCPeerConnection({ iceServers: [] });
  const dc = pc.createDataChannel('ironclad', { ordered: true });
  const peer = { id: ++NET.seq, pc, dc, state: 'inviting', code: '', reply: '', err: '', input: null, inputT: 0, fireLatch: false, tank: null };
  NET.peers.push(peer); fixCounts(); renderMenu();
  dc.onopen = () => { peer.state = 'open'; peer.err = ''; Sfx.ui(0, true); fixCounts(); renderMenu(); };
  dc.onclose = () => peerLost(peer);
  dc.onmessage = e => {
    const m = parseMsg(e.data);
    if (m && m.t === 'in' && Array.isArray(m.c)) { peer.input = m.c; peer.inputT = performance.now(); if (m.c[4]) peer.fireLatch = true; if (m.c[6] & 4) peer.itemLatch = true; }
    if (m && m.t === 'hi') { peer.kind = PLAY_KINDS.includes(m.kind) ? m.kind : 'tank'; }
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' && peer.state === 'connecting') { peer.state = 'failed'; peer.err = 'Could not reach the other PC (different subnet or firewall? try the LAN IP field).'; renderLan(); }
  };
  try {
    await pc.setLocalDescription(await pc.createOffer());
    await Sig.gather(pc);
    peer.code = Sig.pack('O', pc.localDescription.sdp, settings.lanIp);
    if (peer.state === 'inviting') peer.state = 'offer';
  } catch (e) { peer.state = 'failed'; peer.err = e.message; }
  renderLan();
}
async function hostAccept(peer) {
  try {
    const r = Sig.unpack(peer.reply);
    if (r.kind !== 'A') throw new Error("That's an invite code — paste the reply code the other player sends back.");
    peer.state = 'connecting'; peer.err = ''; renderLan();
    await peer.pc.setRemoteDescription({ type: 'answer', sdp: r.sdp });
    setTimeout(() => { if (peer.state === 'connecting') { peer.state = 'failed'; peer.err = 'Timed out connecting (different subnet or firewall? try the LAN IP field).'; renderLan(); } }, 15000);
  } catch (e) { if (peer.state === 'connecting') peer.state = 'failed'; peer.err = e.message; renderLan(); }
}
function peerLost(peer) {
  if (!NET.peers.includes(peer)) return;
  NET.peers = NET.peers.filter(p => p !== peer);
  const wasOpen = peer.state === 'open';
  peer.state = 'closed';
  try { peer.pc.close(); } catch (e) { }
  const t = peer.tank; peer.tank = null;
  if (t && tanks.includes(t) && state !== 'menu') {   // AI takes over the abandoned tank
    t.remote = null; t.isBot = true; t.bot = new Bot(t);
    for (const h of humans) h.msgs.push({ text: `${t.name} LEFT — AI TAKES OVER`, col: '#ffd34d', t: 3 });
  }
  if (wasOpen) Sfx.ui(0, false);
  fixCounts();
  if (state === 'menu') renderMenu();
}
function remoteInput(t) {
  const p = t.remote, c = { throttle: 0, steer: 0, turret: 0, pitch: 0, fire: false, zoom: false, center: false };
  if (!p || !p.input || performance.now() - p.inputT > 500) { if (p) p.fireLatch = false; return c; }
  const a = p.input, n = (v, lo, hi) => Number.isFinite(v) ? clamp(v, lo, hi) : 0;
  c.throttle = n(a[0], -1, 1); c.steer = n(a[1], -1, 1); c.turret = n(a[2], -1, 1); c.pitch = n(a[3], -1, 1);
  c.fire = !!a[4] || p.fireLatch; c.zoom = !!a[5]; c.center = !!(a[6] & 1); c.ammo = a[6] & 2 ? 1 : 0; c.item = !!p.itemLatch; p.itemLatch = false;
  if (Number.isFinite(a[7]) && Number.isFinite(a[8])) { c.aimYaw = n(a[7], -1e4, 1e4); c.aimPitch = n(a[8], -.17, .42); }
  p.fireLatch = false;
  return c;
}
const gone = (l, f) => { const out = []; for (let i = 0; i < l.length; i++) if (f(l[i])) out.push(i); return out; };
function makeSnap() {
  return {
    t: 's', tm: r3(performance.now() / 1000), c: r2(countdown),
    tk: tanks.map(t => [t.slot, t.life, r2(t.pos.x), r2(t.pos.y), r2(t.pos.z), r3(t.yaw), r3(t.pitch), r3(t.roll), r2(t.speed), r3(t.yawVel),
      r3(t.turretYaw), r3(t.elev), r3(t.sightPitch), Math.max(0, Math.round(t.hp)), t.kills, t.deaths, r2(t.invuln), r2(t.rapid), r2(t.reload),
      r2(Math.min(t.respawnT, 999)), r2(t.shake), r2(t.zoom), t.out ? 1 : 0, t.ammo, t.item ? ITEM_IDS.indexOf(t.item.k) + 1 : 0, t.item ? t.item.n : 0]), cp: mode === 'capture' ? [CAP.pts.map(p => [r2(p.val), p.own]), CAP.score.map(r2)] : 0, w: mode === 'waves' ? [W.n, W.left, W.lives, r2(Math.max(0, W.rest))] : 0,
    pk: gone(pickups, p => !p.active), br: gone(barrels, b => !b.alive),
  };
}
function netSendStart(seed, map, size) {
  NET.evq = []; NET.snapT = 1 / 30;
  const s0 = makeSnap(), roster = tanks.map(t => [t.slot, t.isBot ? 1 : 0, t.team, t.ci, t.waveFoe ? 1 : 0, t.kind]);
  for (const p of NET.openPeers()) if (p.tank) try { p.dc.send(JSON.stringify({ t: 'start', seed, map, size, weather: weatherOn, cap: mode === 'capture' ? [CAP.pts.map(p => ({ x: p.x, z: p.z, name: p.name })), CAP.goal] : 0, mode, skill, kills: matchKills, you: p.tank.slot, roster, s0 })); } catch (e) { }
}
function netHostTick(dt) {
  if (!NET.inGame) return;
  NET.snapT -= dt;
  let snap = null, ev = null;
  if (NET.snapT <= 0) { NET.snapT += 1 / 30; if (NET.snapT < 0) NET.snapT = 0; snap = JSON.stringify(makeSnap()); }
  if (NET.evq.length) { ev = JSON.stringify({ t: 'e', e: NET.evq }); NET.evq = []; }
  for (const p of NET.openPeers()) try {
    if (snap && p.dc.bufferedAmount < 1 << 20) p.dc.send(snap);   // a stalled link skips snapshots, never events
    if (ev) p.dc.send(ev);
  } catch (e) { }
}

// ---- guest side ----
async function guestJoin() {
  guestLeave(true);
  const conn = NET.conn = { pc: null, dc: null, state: 'answering', code: '', err: '' };
  renderLan();
  try {
    const r = Sig.unpack(NET.joinDraft);
    if (r.kind !== 'O') throw new Error("That's a reply code — paste the invite code from the host.");
    const pc = conn.pc = new RTCPeerConnection({ iceServers: [] });
    pc.ondatachannel = e => {
      const dc = conn.dc = e.channel;
      dc.onopen = () => { if (NET.conn !== conn) return; conn.state = 'open'; conn.err = ''; sendKind(); Sfx.ui(0, true); renderMenu(); };
      dc.onclose = () => clientLost(conn);
      dc.onmessage = ev => { if (NET.conn === conn) { const m = parseMsg(ev.data); if (m) clientMsg(m); } };
    };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') clientLost(conn, 'Could not reach the host (different subnet or firewall? try the LAN IP field).'); };
    await pc.setRemoteDescription({ type: 'offer', sdp: r.sdp });
    await pc.setLocalDescription(await pc.createAnswer());
    await Sig.gather(pc);
    if (NET.conn !== conn) return;
    conn.code = Sig.pack('A', pc.localDescription.sdp, settings.lanIp);
    if (conn.state === 'answering') conn.state = 'reply';
  } catch (e) { if (NET.conn === conn) { conn.state = 'error'; conn.err = e.message; } }
  renderLan();
}
function clientLost(conn, why) {
  if (NET.conn !== conn) return;
  const wasOpen = conn.state === 'open';
  try { conn.pc.close(); } catch (e) { }
  NET.conn = { state: 'error', err: why || (wasOpen ? 'The host closed the connection.' : 'The connection closed.') };
  if (wasOpen) Sfx.ui(0, false);
  if (state !== 'menu') showMenu(); else renderMenu();
}
function guestLeave(silent) {
  const c = NET.conn; NET.conn = null;
  if (c && c.pc) try { c.pc.close(); } catch (e) { }
  if (!silent) { if (state !== 'menu') showMenu(); else renderMenu(); }
}
function clientMsg(m) {
  if (m.t === 'start' && Array.isArray(m.roster) && m.s0) clientStart(m);
  else if (m.t === 'menu') { if (state !== 'menu') showMenu(); }
  else if (!NET.cm) return;
  else if (m.t === 's') netSnap(m, false);
  else if (m.t === 'e' && Array.isArray(m.e)) for (const e of m.e) clientEvent(e);
}
function clientStart(m) {
  Sfx.init();
  document.activeElement?.blur?.();
  resetMatchScene();
  mode = ['ffa', 'teams', 'waves', 'capture'].includes(m.mode) ? m.mode : 'ffa'; skill = SKILL[m.skill] ? m.skill : 'medium';
  buildWorld(m.seed | 0, MAPS.includes(m.map) ? m.map : 'summer', SIZES[m.size] ? m.size : 'small', LOOK.WEATHER.includes(m.weather) ? m.weather : 'clear');
  if (mode === 'capture' && Array.isArray(m.cap)) setCapture(m.cap[0].slice(0, 3).map(p => ({ x: +p.x, z: +p.z, name: String(p.name || '').replace(/[^\w ]/g, '') })), +m.cap[1] || 200);
  matchKills = m.kills;
  tanks = m.roster.map(([slot, bot, team, ci, foe, kind]) => { const t = new Tank(slot, !!bot, team === 0 || team === 1 ? team : null, ci | 0); t.ghost = true; t.waveFoe = !!foe; t.setKind(kind); if (foe) t.setOut(true); return t; });
  const me = NET.me = tanks.find(t => t.slot === m.you) || tanks[0];
  me.padIndex = 0; me.input = settings.inputs[0]; me.view = settings.view; me.behind = me.view === 'behind' ? 1 : 0;
  humans = [me]; layoutViews();
  me.engine = Sfx.engine(0);
  NET.snaps = []; NET.clock = null; NET.cm = true;
  netSnap(m.s0, true);
  netInterp();
  for (const t of tanks) t.netVisual(0, null);
  window.tankMusic?.('battle', 1); Sfx.hush = false; Sfx.level(); Sfx.weather(TH.raining ? 'rain' : TH.storm ? 'storm' : null);
  state = 'play'; paused = false; overReady = false; matchTime = 0;
}
function netSnap(s, first) {
  if (!Array.isArray(s.tk)) return;
  const off = s.tm - performance.now() / 1000;
  // clock offset: follow the least-delayed packet, drift slowly otherwise
  NET.clock = NET.clock == null || first || off > NET.clock ? off : NET.clock + (off - NET.clock) * .02;
  const last = NET.snaps[NET.snaps.length - 1];
  if (last && s.tm <= last.tm) return;
  s.map = {}; for (const r of s.tk) s.map[r[0]] = r;
  NET.snaps.push(s); if (NET.snaps.length > 40) NET.snaps.shift();
  countdown = s.c;
  for (const t of tanks) {
    const r = s.map[t.slot]; if (!r) continue;
    if (first) t.life = r[1];
    if (!!r[22] !== t.out) { t.setOut(!!r[22]); if (!r[22]) t.alive = r[13] > 0; }
    t.hp = r[13]; t.kills = r[14]; t.deaths = r[15]; t.invuln = r[16]; t.rapid = r[17];
    if (t === NET.me && t.reload > .05 && r[18] === 0 && t.alive) Sfx.reloadClick(0);
    t.reload = r[18]; t.respawnT = r[19];
    if (r[20] > t.shake) t.shake = r[20];
    if (t !== NET.me) t.zoom = r[21]; t.ammo = r[23] ? 1 : 0; t.item = r[24] ? { k: ITEM_IDS[r[24] - 1], n: r[25] } : null;
  }
  if (Array.isArray(s.cp) && s.cp[0].length === CAP.pts.length) { CAP.pts.forEach((p, i) => { p.val = +s.cp[0][i][0]; p.own = +s.cp[0][i][1]; }); CAP.score = s.cp[1].map(Number); }
  if (Array.isArray(s.w)) [W.n, W.left, W.lives, W.rest] = s.w.map(Number);
  const off2 = l => new Set(Array.isArray(l) ? l : []), pk = off2(s.pk), br = off2(s.br);
  pickups.forEach((p, i) => { const a = !pk.has(i); if (a !== p.active) { p.active = a; p.mesh.visible = a; } });
  barrels.forEach((b, i) => { if (!br.has(i) && !b.alive) { b.alive = true; b.mesh.visible = true; } });
}
function netInterp() {
  const S = NET.snaps; if (!S.length) return;
  const rt = performance.now() / 1000 + NET.clock - NET_DELAY;
  const b = S.findIndex(s => s.tm >= rt);
  for (const t of tanks) {
    let A, B, k = 0;
    if (b <= 0) A = B = (b === -1 ? S[S.length - 1] : S[0]).map[t.slot];
    else { A = S[b - 1].map[t.slot]; B = S[b].map[t.slot]; k = (rt - S[b - 1].tm) / (S[b].tm - S[b - 1].tm); }
    // only follow snapshots of the tank's current life, so a respawn never slides across the map
    if (!B || B[1] !== t.life) {
      B = null;
      for (let j = S.length - 1; j >= 0 && !B; j--) { const r = S[j].map[t.slot]; if (r && r[1] === t.life) B = r; }
      if (!B) continue;
      A = B;
    }
    if (!A || A[1] !== B[1]) A = B;
    t.pos.set(lerp(A[2], B[2], k), lerp(A[3], B[3], k), lerp(A[4], B[4], k));
    t.yaw = lerpA(A[5], B[5], k); t.pitch = lerp(A[6], B[6], k); t.roll = lerp(A[7], B[7], k);
    t.speed = lerp(A[8], B[8], k); t.yawVel = lerp(A[9], B[9], k);
    t.turretYaw = lerpA(A[10], B[10], k); t.elev = lerp(A[11], B[11], k); t.sightPitch = lerp(A[12], B[12], k);
  }
}
function clientEvent(e) {
  if (!Array.isArray(e)) return;
  const T = slot => tanks.find(t => t.slot === slot) || null, V = (x, y, z) => new THREE.Vector3(+x || 0, +y || 0, +z || 0), me = NET.me;
  switch (e[0]) {
    case 'f': {   // shot fired
      const t = T(e[1]); if (!t) break;
      const p = V(e[2], e[3], e[4]), v = V(e[5], e[6], e[7]), d = v.clone().normalize();
      spawnShell(t, p.clone().addScaledVector(d, .3), v, !!e[8]);
      fxMuzzle(p, d, t); t.recoil = 1; t.rockVel -= Math.cos(t.turretYaw);
      if (t === me) { t.shake = Math.max(t.shake, .5); rumbleTank(t, .45, .7, 140); }
      Sfx.shot(p, t); break;
    }
    case 'i': impactFx(String(e[1]), V(e[2], e[3], e[4]), T(e[5]), !!e[6]); break;
    case 'mi': layMine(+e[1], +e[2] || 0, +e[3] || 0, T(e[4]) || me); break;
    case 'mx': { const m = mines.find(q => q.id === e[1]); if (m) blowMine(m); break; }
    case 'sm': addSmoke(+e[1] || 0, +e[2] || 0); break;
    case 'as': addStrike(+e[1] || 0, +e[2] || 0, +e[3] || 0, T(e[4])); break;
    case 't': { const o = BIG ? treeOf(e[1]) : trees[e[1]]; if (o) knockTree(o, +e[2] || 0, +e[3] || 0); break; }
    case 'b': { const o = barrels[e[1]]; if (o && o.alive) barrelFx(o, T(e[2])); break; }
    case 'd': { const t = T(e[1]); if (t && t === me) hurtFx(t, +e[2] || 0, e[3] == null ? null : { x: +e[3], z: +e[4] }); break; }
    case 'k': { const t = T(e[1]); if (t && t.alive) wreck(t, T(e[2])); break; }
    case 'r': { const t = T(e[1]); if (t) { t.life = e[2]; if (e[3] !== t.kind || t.waveFoe) t.setKind(e[3]); t.setOut(false); t.alive = true; t.hp = t.maxHp; t.killedBy = null; t.resetVisual(); } break; }
    case 'm': if (me && me.slot === e[1]) me.msgs.push({ text: String(e[2]), col: String(e[3]), t: +e[4] || 2, big: !!e[5] }); break;
    case 'h': if (me && me.slot === e[1]) me.hitMarker = .45; break;
    case 'p': if (me && me.slot === e[1]) { Sfx.ui(0); rumbleTank(me, .15, .45, 140); } break;
    case 'c': Sfx.clank(V(e[1], e[2], e[3]), null); break;
    case 'e': {   // match over
      if (Array.isArray(e[2])) for (const [slot, k, d] of e[2]) { const t = T(slot); if (t) { t.kills = k; t.deaths = d; } }
      const w = T(e[1]); if (w && state === 'play') endMatch(w); break;
    }
  }
}
function netSendInput(c) {
  const dc = NET.conn && NET.conn.dc; if (!dc || dc.readyState !== 'open') return;
  NET.fireHeld = NET.fireHeld || c.fire; NET.itemHeld = NET.itemHeld || c.item;
  const now = performance.now(); if (now - NET.inT < 14) return; NET.inT = now;
  const a = [r2(c.throttle), r2(c.steer), r2(c.turret), r2(c.pitch || 0), NET.fireHeld ? 1 : 0, c.zoom ? 1 : 0, (c.center ? 1 : 0) + (c.ammo ? 2 : 0) + (NET.itemHeld ? 4 : 0)];
  if (c.aimYaw != null) a.push(r3(c.aimYaw), r3(c.aimPitch));
  NET.fireHeld = NET.itemHeld = false;
  try { dc.send(JSON.stringify({ t: 'in', c: a })); } catch (e) { }
}
// guest frame: send controls, place every tank from the host's snapshots, run local-only effects
function clientUpdate(dt) {
  const me = NET.me;
  const idle = { throttle: 0, steer: 0, turret: 0, pitch: 0, fire: false, zoom: false, center: false };
  const c = me && state === 'play' ? readInput(me) : idle;
  netSendInput(c);
  netInterp();
  for (const t of tanks) t.netVisual(dt, t === me ? c : null);
  if (me) me.reload = Math.max(0, me.reload - dt);
  for (const t of humans) {
    t.updateCamera(dt); t.updateAim(dt);
    t.hitMarker = Math.max(0, t.hitMarker - dt);
    for (const m of t.msgs) m.t -= dt; t.msgs = t.msgs.filter(m => m.t > 0).slice(-4);
    for (const d of t.dmgDirs) d.t -= dt; t.dmgDirs = t.dmgDirs.filter(d => d.t > 0);
    if (t.engine) t.engine.set(t.speed, c.throttle, t.alive && state === 'play');
  }
  for (const k of killFeed) k.t -= dt; killFeed = killFeed.filter(k => k.t > 0);
  updateShells(dt); updateDebris(dt);
  updateWorld(dt, time);
  smokeP.update(dt); glowP.update(dt);
}

// ---- LAN menu panel ----
function setLanMode(v) {
  if (v === NET.mode) return;
  if (NET.mode === 'host') for (const p of [...NET.peers]) peerLost(p);
  if (NET.mode === 'join') guestLeave(true);
  NET.mode = v; fixCounts(); renderMenu();
}
function copyCode(btn) {
  const input = btn.parentElement.querySelector('input'), done = () => { btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = 'Copy'; }, 1500); };
  const fallback = () => { input.focus(); input.select(); try { if (document.execCommand('copy')) done(); } catch (e) { } };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(input.value).then(done, fallback); else fallback();
}
function renderLan() {
  const el = document.getElementById('lanBody'); if (!el) return;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ipField = `<span>This PC's LAN IP</span><input class="ip" data-act="ip" placeholder="optional, e.g. 192.168.1.20" value="${esc(settings.lanIp)}"><span>only needed when the PCs are on different subnets — enter it before creating a code</span>`;
  let h = '';
  if (NET.mode === 'off') h = `<div class="hint">Play with other PCs on the same network: one PC hosts the match, the others join with their own screen and controls. No server needed — the PCs swap a short code once.</div>`;
  else if (typeof RTCPeerConnection !== 'function') h = `<div class="hint err">This browser doesn't support WebRTC, which LAN play needs.</div>`;
  else if (NET.mode === 'host') {
    h += `<div class="hint">You host: the match runs on this PC and your players and settings under Match still apply. For each remote player: send them an invite code (chat, e-mail…), paste back the reply code they send you. Keep this window visible while hosting.</div>`;
    NET.peers.forEach((p, i) => {
      h += `<div class="peer" data-peer="${p.id}">`;
      if (p.state === 'open') h += `<span class="ok">● Remote player ${i + 1} connected</span> &nbsp;<button class="btn" data-act="kick">Remove</button>`;
      else if (p.state === 'inviting') h += `<span class="wait">Preparing invite code…</span>`;
      else if (p.state === 'failed' && !p.code) h += `<span class="err">${esc(p.err)}</span> &nbsp;<button class="btn" data-act="kick">Dismiss</button>`;
      else {
        h += `<b>Invite ${i + 1}</b> ${p.state === 'connecting' ? '<span class="wait">— connecting…</span>' : p.state === 'failed' ? '<span class="err">— failed</span>' : ''}
          <div class="step">1 · Send this invite code to the other player</div>
          <div class="code"><input readonly value="${esc(p.code)}" data-act="sel"><button class="btn" data-act="copy">Copy</button></div>
          <div class="step">2 · Paste the reply code they send back</div>
          <div class="code"><input data-act="reply" placeholder="Reply code (starts with IA4A)" value="${esc(p.reply)}"><button class="btn pri" data-act="accept">Connect</button><button class="btn" data-act="kick">Cancel</button></div>`;
        if (p.err) h += `<div class="hint err">${esc(p.err)}</div>`;
      }
      h += `</div>`;
    });
    const full = settings.humans + NET.livePeers().length >= MAX_TANKS;
    h += `<div class="row2"><button class="btn pri" data-act="invite" ${full ? 'disabled' : ''}>+ Invite a player</button></div><div class="row2">${ipField}</div>`;
  } else {
    const c = NET.conn;
    if (c && c.state === 'open') h += `<div class="hint ok">✔ Connected to the host. You'll deploy automatically when the host starts the match — choose your controls under Match.</div><div class="row2"><button class="btn" data-act="leave">Disconnect</button></div>`;
    else {
      h += `<div class="hint">Join a match hosted on another PC: ask the host for an invite code, paste it here, then send your reply code back to the host.</div>
        <div class="step">1 · Paste the host's invite code</div>
        <div class="code"><input data-act="join" placeholder="Invite code (starts with IA4O)" value="${esc(NET.joinDraft)}"><button class="btn pri" data-act="answer">Create reply</button></div>`;
      if (c && c.state === 'answering') h += `<div class="hint wait">Preparing reply code…</div>`;
      if (c && c.state === 'reply') h += `<div class="step">2 · Send this reply code back to the host</div><div class="code"><input readonly value="${esc(c.code)}" data-act="sel"><button class="btn" data-act="copy">Copy</button></div><div class="hint wait">Waiting for the host to connect…</div>`;
      if (c && c.err) h += `<div class="hint err">${esc(c.err)}</div>`;
      h += `<div class="row2">${ipField}</div>`;
    }
  }
  el.innerHTML = h;
}
{
  const el = document.getElementById('lanBody');
  const peerOf = n => NET.peers.find(p => p.id === +n.closest('[data-peer]')?.dataset.peer);
  el.addEventListener('input', e => {
    const a = e.target.dataset.act;
    if (a === 'reply') { const p = peerOf(e.target); if (p) p.reply = e.target.value; }
    else if (a === 'join') NET.joinDraft = e.target.value;
    else if (a === 'ip') { settings.lanIp = e.target.value.trim(); saveSettings(); }
  });
  el.addEventListener('focusin', e => { if (e.target.dataset.act === 'sel') e.target.select(); });
  el.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const a = e.target.dataset.act;
    if (a === 'reply') { const p = peerOf(e.target); if (p) hostAccept(p); }
    if (a === 'join') { Sfx.init(); guestJoin(); }
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const a = b.dataset.act, p = peerOf(b);
    if (a === 'copy') copyCode(b);
    else if (a === 'invite') { Sfx.init(); hostInvite(); }
    else if (a === 'accept' && p) hostAccept(p);
    else if (a === 'kick' && p) peerLost(p);
    else if (a === 'answer') { Sfx.init(); guestJoin(); }
    else if (a === 'leave') guestLeave(false);
  });
}


/* =====================================================================
   Views / HUD
   ===================================================================== */
const hud = document.getElementById('hud'), hctx = hud.getContext('2d');
const HDPR = Math.min(window.devicePixelRatio || 1, 2);
let views = [];
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  hud.width = innerWidth * HDPR; hud.height = innerHeight * HDPR;
  layoutViews();
}
addEventListener('resize', resize);
function layoutViews() {
  const W = innerWidth, Hh = innerHeight, n = humans.length, hw = Math.floor(W / 2), hh = Math.floor(Hh / 2);
  if (n <= 1) views = [{ x: 0, y: 0, w: W, h: Hh }];
  else if (n === 2) views = settings.split === 'side' ? [{ x: 0, y: 0, w: hw, h: Hh }, { x: hw, y: 0, w: W - hw, h: Hh }] : [{ x: 0, y: 0, w: W, h: hh }, { x: 0, y: hh, w: W, h: Hh - hh }];
  else views = [{ x: 0, y: 0, w: hw, h: hh }, { x: hw, y: 0, w: W - hw, h: hh }, { x: 0, y: hh, w: hw, h: Hh - hh }, { x: hw, y: hh, w: W - hw, h: Hh - hh }];
  humans.forEach((h, i) => { const v = views[i]; h.viewPan = n === 1 ? 0 : clamp(((v.x + v.w / 2) / W - .5) * 1.6, -.8, .8); });
}
const overlayCache = new Map();
function frameOverlay(w, h) {
  const key = w + 'x' + h; let c = overlayCache.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = Math.max(1, w * HDPR | 0); c.height = Math.max(1, h * HDPR | 0);
  const g = c.getContext('2d'); g.scale(HDPR, HDPR);
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .32, w / 2, h / 2, Math.hypot(w, h) * .58);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.2)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // periscope housing: dark top lip and corner brackets
  const lg = g.createLinearGradient(0, 0, 0, h * .09); lg.addColorStop(0, 'rgba(8,10,10,.5)'); lg.addColorStop(1, 'rgba(8,10,10,0)');
  g.fillStyle = lg; g.fillRect(0, 0, w, h * .09);
  const bg = g.createLinearGradient(0, h, 0, h * .8); bg.addColorStop(0, 'rgba(8,10,10,.5)'); bg.addColorStop(1, 'rgba(8,10,10,0)');
  g.fillStyle = bg; g.fillRect(0, h * .8, w, h * .2);
  const u = Math.min(w, h) / 100, m = 3.2 * u, L = 7 * u;
  g.strokeStyle = 'rgba(200,255,160,.35)'; g.lineWidth = Math.max(1.5, u * .35);
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
    g.beginPath(); g.moveTo(x, y + sy * L); g.lineTo(x, y); g.lineTo(x + sx * L, y); g.stroke();
  }
  if (overlayCache.size > 24) overlayCache.clear();
  overlayCache.set(key, c); return c;
}
const _sp = { x: 0, y: 0 };
function project(cam, v, p) {
  _v3.copy(p).applyMatrix4(cam.matrixWorldInverse);
  if (_v3.z > -.5) return null;
  _v3.applyMatrix4(cam.projectionMatrix);
  _sp.x = v.x + (_v3.x + 1) / 2 * v.w; _sp.y = v.y + (1 - _v3.y) / 2 * v.h; return _sp;
}
const GREEN = '#c8ff9e';
function txt(g, s, x, y, size, col, align = 'left', weight = 700, font = 'Rajdhani') {
  g.font = `${weight} ${size}px ${font}, sans-serif`; g.textAlign = align;
  g.lineJoin = 'round'; g.lineWidth = Math.max(2, size * .2); g.strokeStyle = 'rgba(8,14,10,.62)'; g.strokeText(s, x, y);     // readable on bright ground and sky
  g.fillStyle = col; g.fillText(s, x, y);
}
const sideCss = o => mode === 'teams' ? TEAMS[o.team].css : o.waveFoe ? (o.kind === 'boss' ? '#ffd34d' : '#ff6a52') : o.color.css;
function drawPlayerHUD(t, v) {
  const g = hctx, cam = t.cam, u = Math.min(v.w, v.h) / 100, cx = v.x + v.w / 2, cy = v.y + v.h / 2;
  g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip();
  g.drawImage(frameOverlay(v.w, v.h), v.x, v.y, v.w, v.h);
  g.textBaseline = 'middle';
  if (t.alive) {
    // gunner sight mask when zoomed
    if (t.zoom > 1.15) {
      const k = clamp((t.zoom - 1.15) / 1.6, 0, 1), R = Math.min(v.w, v.h) * .46;
      g.save(); g.globalAlpha = k; g.fillStyle = '#050606'; g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.arc(cx, cy, R, 0, TAU, true); g.fill('evenodd');
      g.strokeStyle = 'rgba(200,255,160,.5)'; g.lineWidth = u * .4; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(200,255,160,.55)'; g.lineWidth = Math.max(1, u * .15);
      g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx - u * 3, cy); g.moveTo(cx + u * 3, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy + u * 3); g.lineTo(cx, cy + R); g.stroke();
      for (let i = 1; i <= 6; i++) { g.beginPath(); g.moveTo(cx - u * 1.2, cy + i * u * 5); g.lineTo(cx + u * 1.2, cy + i * u * 5); g.stroke(); txt(g, String(i * 2), cx + u * 2, cy + i * u * 5, u * 2, 'rgba(200,255,160,.6)'); }
      g.restore();
    }
    // labels over other tanks
    for (const o of tanks) {
      if (o === t || !o.alive) continue;
      const c = o.center, d = c.distanceTo(cam.position); if (d > Math.min(330, sight)) continue;
      const head = _v2.copy(c); head.y += 3.2;
      const sp = project(cam, v, head); if (!sp) continue;
      if (sp.x < v.x - 50 || sp.x > v.x + v.w + 50 || sp.y < v.y - 20 || sp.y > v.y + v.h) continue;
      const lk = 'los' + t.slot; let lc = o[lk];
      if (!lc || time - lc.t > .25) lc = o[lk] = { t: time, v: lineOfSight(cam.position, c) };
      if (!lc.v) continue;
      const a = clamp(1.3 - d / 330, .35, 1), sz = clamp(u * 2.4 * (60 / Math.max(d, 30)) + u * 1.4, u * 1.6, u * 3.2);
      const x = sp.x, y = sp.y;
      g.globalAlpha = a;
      txt(g, (foes(o, t) ? '' : '♥ ') + o.name, x, y - sz * .9, sz, sideCss(o), 'center');
      const bw = sz * 3.4, bh = Math.max(3, sz * .28);
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x - bw / 2 - 1, y - 1, bw + 2, bh + 2);
      g.fillStyle = o.pct > 50 ? '#8be35e' : o.pct > 25 ? '#ffd34d' : '#ff5a4a'; g.fillRect(x - bw / 2, y, bw * o.pct / 100, bh);
      txt(g, `${Math.round(d)} m`, x, y + bh + sz * .7, sz * .7, 'rgba(255,255,255,.75)', 'center', 600);
      g.globalAlpha = 1;
    }
    // lock brackets
    if (t.lock) {
      const o = t.lock, c = o.center, sp = project(cam, v, c);
      if (sp) {
        const d = c.distanceTo(cam.position), f = v.h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)), s = clamp(4 * f / d, u * 2.5, v.h * .4);
        const pulse = .7 + .3 * Math.sin(performance.now() * .012);
        g.strokeStyle = `rgba(255,90,70,${pulse})`; g.lineWidth = Math.max(1.5, u * .35); const L = s * .35;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const X = sp.x + sx * s, Y = sp.y + sy * s * .75; g.beginPath(); g.moveTo(X, Y - sy * L); g.lineTo(X, Y); g.lineTo(X - sx * L, Y); g.stroke(); }
        txt(g, 'LOCK', sp.x, sp.y + s * .75 + u * 1.8, u * 2, '#ff6a52', 'center');
      }
    }
    // predicted impact
    if (t.impact) {
      const sp = project(cam, v, t.impact);
      if (sp) {
        const r = u * 1.1; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(1.2, u * .25);
        g.beginPath(); g.moveTo(sp.x, sp.y - r); g.lineTo(sp.x + r, sp.y); g.lineTo(sp.x, sp.y + r); g.lineTo(sp.x - r, sp.y); g.closePath(); g.stroke();
      }
    }
    // mouse aim point: where the turret and gun are heading
    if (t.mAim && (KEYSETS[t.input]?.mouse || KEYSETS[t.input]?.touch)) {
      const dy = wrap(t.mAim.yaw - t.yaw - t.turretYaw), dp = t.mAim.pitch - t.sightPitch;
      if (Math.abs(dy) > .004 || Math.abs(dp) > .003) {
        const ya = t.aimYaw + dy, pa = t.aimPitch + dp, cp = Math.cos(pa);
        const sp = Math.abs(dy) < 1.2 ? project(cam, v, _v1.set(Math.sin(ya) * cp, Math.sin(pa), Math.cos(ya) * cp).multiplyScalar(60).add(t.eye)) : null;
        g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1.2, u * .25);
        if (sp) { g.beginPath(); g.arc(sp.x, sp.y, u * 1.3, 0, TAU); g.stroke(); }
        else { const sx = dy > 0 ? -1 : 1; g.beginPath(); g.moveTo(cx + sx * u * 14, cy - u * 1.4); g.lineTo(cx + sx * u * 16, cy); g.lineTo(cx + sx * u * 14, cy + u * 1.4); g.stroke(); }
      }
    }
    if (KEYSETS[t.input]?.mouse && !Mouse.locked && state === 'play' && !pauseOpen())
      txt(g, 'CLICK TO AIM WITH THE MOUSE', cx, cy + u * 18, u * 2.2, '#ffffff', 'center');
    // reticle: in the middle of the turret view, over the aim point when seen from behind
    let rx0 = cx, ry0 = cy;
    if (t.behind > .02) { const sp = project(cam, v, t.aimPt); if (sp) { rx0 = lerp(cx, clamp(sp.x, v.x + u * 8, v.x + v.w - u * 8), t.behind); ry0 = lerp(cy, clamp(sp.y, v.y + u * 10, v.y + v.h - u * 14), t.behind); } }
    g.save(); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 4;
    g.strokeStyle = t.lock ? '#ff8a70' : GREEN; g.lineWidth = Math.max(1.5, u * .3);
    const gp = u * 2.2, ln = u * 6;
    g.beginPath();
    g.moveTo(rx0 - gp - ln, ry0); g.lineTo(rx0 - gp, ry0); g.moveTo(rx0 + gp, ry0); g.lineTo(rx0 + gp + ln, ry0);
    g.moveTo(rx0, ry0 + gp); g.lineTo(rx0, ry0 + gp + ln * .8);
    g.moveTo(rx0 - u * 1.1, ry0 + u * 1.1); g.lineTo(rx0, ry0); g.lineTo(rx0 + u * 1.1, ry0 + u * 1.1);
    for (let i = 1; i <= 3; i++) { g.moveTo(rx0 - gp - ln * i / 3, ry0 - u * .6); g.lineTo(rx0 - gp - ln * i / 3, ry0 + u * .6); g.moveTo(rx0 + gp + ln * i / 3, ry0 - u * .6); g.lineTo(rx0 + gp + ln * i / 3, ry0 + u * .6); }
    g.stroke();
    // reload arc
    const rl = t.rapid > 0 ? RELOAD * .42 : RELOAD, rk = 1 - t.reload / rl;
    g.strokeStyle = t.reload > 0 ? 'rgba(255,200,90,.85)' : 'rgba(200,255,160,.5)'; g.lineWidth = Math.max(2, u * .45);
    g.beginPath(); g.arc(rx0, ry0, u * 4.2, Math.PI * .75, Math.PI * .75 + Math.PI * 1.5 * rk); g.stroke();
    txt(g, `${Math.round(t.range)}m`, rx0 + gp + ln + u * 1.2, ry0 - u * 1.6, u * 1.9, t.lock ? '#ff8a70' : GREEN);
    const elDeg = (t.fwdPitch + t.elev) * 180 / Math.PI;
    txt(g, `EL ${elDeg >= 0 ? '+' : ''}${elDeg.toFixed(1)}°`, rx0 + gp + ln + u * 1.2, ry0 + u * 1.6, u * 1.6, 'rgba(200,255,160,.75)');
    // elevation scale on the left of the reticle
    const sx0 = rx0 - gp - ln - u * 4, sh = u * 14;
    g.strokeStyle = 'rgba(200,255,160,.45)'; g.lineWidth = Math.max(1, u * .2);
    g.beginPath(); g.moveTo(sx0, ry0 - sh); g.lineTo(sx0, ry0 + sh * .4); g.stroke();
    for (let k = -.15; k <= .61; k += .15) { const yk = ry0 - (k / .6) * sh; g.beginPath(); g.moveTo(sx0 - u * .7, yk); g.lineTo(sx0, yk); g.stroke(); }
    const ey = ry0 - clamp(t.elev / .6, -.4, 1.05) * sh;
    g.fillStyle = GREEN; g.beginPath(); g.moveTo(sx0 + u * .3, ey); g.lineTo(sx0 + u * 1.5, ey - u * .7); g.lineTo(sx0 + u * 1.5, ey + u * .7); g.fill();
    g.restore();
    if (t.hitMarker > 0) {
      const k = t.hitMarker / .45, r1 = u * 2.4, r2 = u * 4.4;
      g.strokeStyle = `rgba(255,255,255,${k})`; g.lineWidth = Math.max(2, u * .5); g.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.moveTo(rx0 + sx * r1, ry0 + sy * r1); g.lineTo(rx0 + sx * r2, ry0 + sy * r2); }
      g.stroke();
    }
    // damage direction
    for (const dd of t.dmgDirs) {
      const rel = wrap(dd.a - t.aimYaw), k = clamp(dd.t / 1.4, 0, 1);
      const ang = -Math.PI / 2 - rel, R = Math.min(v.w, v.h) * .3;
      g.strokeStyle = `rgba(255,50,30,${k * .85})`; g.lineWidth = u * 1.2;
      g.beginPath(); g.arc(cx, cy, R, ang - .28, ang + .28); g.stroke();
    }
    // compass
    const cw = Math.min(v.w * .5, u * 70), cy0 = v.y + u * 4.5;
    g.save(); g.beginPath(); g.rect(cx - cw / 2, cy0 - u * 3, cw, u * 7); g.clip();
    const brg = Math.atan2(Math.sin(t.aimYaw), -Math.cos(t.aimYaw)), pxPerRad = cw / (Math.PI * .75);
    for (let deg = 0; deg < 360; deg += 15) {
      const rel = wrap(deg * Math.PI / 180 - brg), x = cx + rel * pxPerRad;
      if (Math.abs(rel) > Math.PI * .4) continue;
      const lbl = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg];
      g.fillStyle = 'rgba(200,255,160,.7)'; g.fillRect(x - .75, cy0 - u * (lbl ? 1.4 : .8), 1.5, u * (lbl ? 2.8 : 1.6));
      if (lbl) txt(g, lbl, x, cy0 + u * 2.4, u * 2, GREEN, 'center'); else if (deg % 45 === 0) txt(g, String(deg), x, cy0 + u * 2.4, u * 1.4, 'rgba(200,255,160,.6)', 'center', 600);
    }
    for (const o of tanks) {
      if (o === t || !o.alive) continue;
      const b = Math.atan2(o.pos.x - t.pos.x, -(o.pos.z - t.pos.z)), rel = wrap(b - brg);
      if (Math.abs(rel) > Math.PI * .4) continue;
      const x = cx + rel * pxPerRad; g.fillStyle = sideCss(o);
      g.beginPath(); g.moveTo(x, cy0 - u * 1.2); g.lineTo(x - u * .9, cy0 - u * 2.6); g.lineTo(x + u * .9, cy0 - u * 2.6); g.fill();
    }
    g.restore();
    g.fillStyle = GREEN; g.beginPath(); g.moveTo(cx, cy0 + u * 3.6); g.lineTo(cx - u * .8, cy0 + u * 4.8); g.lineTo(cx + u * .8, cy0 + u * 4.8); g.fill();

    // bottom-left: tank schematic + speed (over the stick when played by touch)
    const bx = v.x + u * (KEYSETS[t.input]?.touch ? 24 : 9), by = KEYSETS[t.input]?.touch ? v.y + u * 9 : v.y + v.h - u * 10;
    g.save(); g.translate(bx, by);
    g.save(); g.rotate(t.turretYaw);
    g.strokeStyle = 'rgba(200,255,160,.7)'; g.lineWidth = Math.max(1.2, u * .3);
    g.strokeRect(-u * 2.2, -u * 3.6, u * 4.4, u * 7.2);
    g.beginPath(); g.moveTo(-u * 1.2, -u * 3.6); g.lineTo(0, -u * 4.6); g.lineTo(u * 1.2, -u * 3.6); g.stroke();
    g.restore();
    g.fillStyle = 'rgba(200,255,160,.85)'; g.beginPath(); g.arc(0, 0, u * 1.5, 0, TAU); g.fill(); g.fillRect(-u * .3, -u * 6, u * .6, u * 5);
    g.restore();
    txt(g, `${Math.round(Math.abs(t.speed) * 3.6)}`, bx + u * 6, by - u * 1.5, u * 4.2, GREEN, 'left', 700);
    txt(g, `KM/H${t.speed < -.3 ? '  R' : ''}`, bx + u * 6, by + u * 2.3, u * 1.6, 'rgba(200,255,160,.65)', 'left', 600);
    // HP + reload bars
    const hpW = Math.min(v.w * .34, u * 40), hx = cx - hpW / 2, hy = v.y + v.h - u * 7;
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(hx - 2, hy - 2, hpW + 4, u * 2.2 + 4);
    const hpCol = t.hp > 50 ? '#8be35e' : t.hp > 25 ? '#ffd34d' : '#ff5a4a';
    g.fillStyle = hpCol; g.fillRect(hx, hy, hpW * t.hp / 100, u * 2.2);
    for (let i = 1; i < 10; i++) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(hx + hpW * i / 10 - .5, hy, 1, u * 2.2); }
    txt(g, `HULL ${Math.max(0, Math.ceil(t.hp))}`, hx, hy - u * 1.6, u * 1.8, hpCol, 'left');
    const rTxt = t.reload > 0 ? 'LOADING' : 'READY'; txt(g, t.rapid > 0 ? `RAPID ${Math.ceil(t.rapid)}s · ${rTxt}` : rTxt, hx + hpW, hy - u * 1.6, u * 1.8, t.reload > 0 ? '#ffc85a' : GREEN, 'right');
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(hx - 2, hy + u * 3, hpW + 4, u * .8 + 4);
    g.fillStyle = t.reload > 0 ? '#ffc85a' : GREEN; g.fillRect(hx, hy + u * 3 + 2, hpW * rk, u * .8);
    if (t.invuln > 0) txt(g, 'DEPLOYMENT SHIELD', cx, hy - u * 10, u * 1.8, '#9fd8ff', 'center');

    // radar (bottom-right)
    const thumbs = KEYSETS[t.input]?.touch, RR = u * 9, rx = v.x + v.w - RR - u * 4, ry = thumbs ? v.y + RR + u * 4 : v.y + v.h - RR - u * 4, RANGE = BIG ? 400 : 160; t.radarAt = [rx, ry, RR];
    g.fillStyle = 'rgba(5,12,8,.55)'; g.beginPath(); g.arc(rx, ry, RR, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(200,255,160,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(rx, ry, RR, 0, TAU); g.arc(rx, ry, RR / 2, 0, TAU); g.stroke();
    g.beginPath(); g.moveTo(rx - RR, ry); g.lineTo(rx + RR, ry); g.moveTo(rx, ry - RR); g.lineTo(rx, ry + RR); g.stroke();
    const sweep = performance.now() * .003;
    g.strokeStyle = 'rgba(200,255,160,.25)'; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + Math.cos(sweep) * RR, ry + Math.sin(sweep) * RR); g.stroke();
    const toRadar = (x, z) => {
      const dx = x - t.pos.x, dz = z - t.pos.z, d = Math.hypot(dx, dz);
      const rel = wrap(Math.atan2(dx, dz) - t.aimYaw), r = Math.min(1, d / RANGE) * RR;
      return [rx - Math.sin(rel) * r, ry - Math.cos(rel) * r, d];
    };
    for (const p of pickups) if (p.active) { const [x, y, d] = toRadar(p.x, p.z); if (d < RANGE) { g.fillStyle = PICK_CSS[p.type]; g.fillRect(x - u * .5, y - u * .5, u, u); } }
    for (const o of tanks) {
      if (o === t || o.out) continue;
      const [x, y, d] = toRadar(o.pos.x, o.pos.z);
      g.globalAlpha = d > RANGE ? .45 : 1; g.fillStyle = o.alive ? sideCss(o) : '#555';
      g.beginPath(); g.arc(x, y, u * (d > RANGE ? .6 : o.kind === 'boss' ? 1.5 : .9), 0, TAU); g.fill();
    }
    { const ks = KEYSETS[t.input], pad = Pads.pad(t.padIndex), n = pad ? padKeys.first('map') : ks?.map?.length ? keyLabel(ks.map[0]) : ''; if (!thumbs && n) txt(g, `MAP: ${n}`, rx, ry + RR + u * 1.9, u * 1.6, 'rgba(230,234,223,.75)', 'center', 600); }
    if (BIG) { let n = 1e9; for (const o of tanks) if (o.alive && !o.out && foes(o, t)) n = Math.min(n, Math.hypot(o.pos.x - t.pos.x, o.pos.z - t.pos.z)); if (n < 1e9) { g.globalAlpha = 1; txt(g, `ENEMY ${Math.round(n / 10) * 10} m`, rx, thumbs ? ry + RR + u * 2 : ry - RR - u * 2, u * 1.7, '#ffb0a0', 'center', 600); } }
    g.globalAlpha = 1; g.fillStyle = GREEN; g.beginPath(); g.moveTo(rx, ry - u * 1.2); g.lineTo(rx - u * .8, ry + u * .8); g.lineTo(rx + u * .8, ry + u * .8); g.fill();

    // messages
    let my = cy - u * 12;
    for (const m of t.msgs) {
      g.globalAlpha = clamp(m.t / .4, 0, 1);
      txt(g, m.text, cx, my, m.big ? u * 3.4 : u * 2.4, m.col, 'center', 700, m.big ? 'Black Ops One' : 'Rajdhani'); my -= u * 4;
      g.globalAlpha = 1;
    }
    if (t.hp < 30) { const k = (.5 + .5 * Math.sin(performance.now() * .008)) * (1 - t.hp / 30); g.fillStyle = `rgba(255,20,0,${k * .25})`; g.fillRect(v.x, v.y, v.w, v.h); }
  } else {
    g.fillStyle = 'rgba(30,6,4,.38)'; g.fillRect(v.x, v.y, v.w, v.h);
    txt(g, 'DESTROYED', cx, cy - u * 6, u * 8, '#ff6a52', 'center', 400, 'Black Ops One');
    const by = t.killedBy && t.killedBy !== t ? `by ${t.killedBy.name}` : 'wrecked';
    txt(g, by, cx, cy + u * 1.5, u * 3, t.killedBy && t.killedBy !== t ? t.killedBy.color.css : '#ddd', 'center');
    if (state === 'play' && mode === 'waves' && W.lives <= 0) txt(g, 'No lives left. Your friends fight on.', cx, cy + u * 6.5, u * 2.4, '#ddd', 'center', 600);
    else if (state === 'play') txt(g, `Redeploying in ${Math.max(0, t.respawnT).toFixed(1)}`, cx, cy + u * 6.5, u * 2.4, '#ddd', 'center', 600);
  }
  if (mode === 'capture') CAP.pts.forEach((p, i) => {       // the flags: where they are, whose they are, how far the taking is
    const d = Math.hypot(p.x - t.pos.x, p.z - t.pos.z), sp = project(cam4(t), v, _v1.set(p.x, p.y + 13, p.z)), bx = cx + (i - 1) * u * 9, by = v.y + u * 12, draw = (x, y, s, text) => { g.fillStyle = 'rgba(6,10,8,.6)'; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); g.strokeStyle = teamCss(p.own); g.lineWidth = s * .22; g.beginPath(); g.arc(x, y, s, 0, TAU); g.stroke(); if (Math.abs(p.val) > .02 && Math.abs(p.val) < 1) { g.strokeStyle = teamCss(p.val < 0 ? 0 : 1); g.lineWidth = s * .4; g.beginPath(); g.arc(x, y, s * 1.35, -Math.PI / 2, -Math.PI / 2 + Math.abs(p.val) * TAU); g.stroke(); } txt(g, LETTER[i], x, y + s * .06, s * 1.4, teamCss(p.own), 'center', 700); if (text) txt(g, text, x, y + s * 2.1, u * 1.7, '#e6eadf', 'center', 600); };
    draw(bx, by, u * 2.2, d < ZONE ? 'HERE' : d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`); if (sp && t.alive && d > 20) { g.globalAlpha = .85; draw(clamp(sp.x, v.x + u * 3, v.x + v.w - u * 3), Math.max(sp.y, v.y + u * 22), u * 1.5); g.globalAlpha = 1; }
  });
  if (t.alive && !KEYSETS[t.input]?.touch) {
    const y = v.y + v.h - u * 13.4, it = t.item; txt(g, t.wantAmmo ? 'EXPLOSIVE SHELLS' : 'ARMOUR-PIERCING SHELLS', cx - u * 1.5, y, u * 1.8, t.wantAmmo ? '#ffb340' : '#e6eadf', 'right', 700); txt(g, it ? `${ITEMS[it.k].mark} ${ITEMS[it.k].name} × ${it.n}` : 'NO CRATE ITEM', cx + u * 1.5, y, u * 1.8, it ? ITEMS[it.k].css : 'rgba(230,234,223,.45)', 'left', 700);
  }
  if (t.mapMode && state === 'play') drawBigMap(t, v);
  // header: name + score
  txt(g, t.name, v.x + u * 4, v.y + u * 4.5, u * 2.8, t.color.css, 'left', 400, 'Black Ops One');
  if (NET.mirror || NET.inGame) txt(g, NET.mirror ? 'LAN · GUEST' : `LAN · HOST · ${NET.openPeers().length} REMOTE`, v.x + u * 4, v.y + u * 11.6, u * 1.6, 'rgba(200,255,160,.6)', 'left', 600);
  if (mode === 'capture') { const y = v.y + u * 8.5; let x = v.x + u * 4; for (const [s, c] of [[Math.floor(CAP.score[0]), TEAMS[0].css], [' : ', '#e6eadf'], [Math.floor(CAP.score[1]), TEAMS[1].css]]) { txt(g, String(s), x, y, u * 3, c); x += g.measureText(String(s)).width; } txt(g, `  TO ${CAP.goal}`, x, y, u * 1.8, '#e6eadf', 'left', 600); }
  else if (mode === 'teams') { const y = v.y + u * 8.5; let x = v.x + u * 4; for (const [s, c] of [[teamKills(0), TEAMS[0].css], [' : ', '#e6eadf'], [teamKills(1), TEAMS[1].css]]) { txt(g, String(s), x, y, u * 3, c); x += g.measureText(String(s)).width; } txt(g, `  TO ${matchKills}`, x, y, u * 1.8, '#e6eadf', 'left', 600); }
  else if (mode === 'waves') txt(g, W.rest > 0 && W.n ? `WAVE ${W.n + 1} IN ${Math.ceil(W.rest)}  ·  LIVES ${W.lives}` : `WAVE ${Math.max(1, W.n)}  ·  ${W.left} LEFT  ·  LIVES ${W.lives}`, v.x + u * 4, v.y + u * 8.3, u * 2.1, W.lives ? '#e6eadf' : '#ffb0a0', 'left', 600);
  else txt(g, `${t.kills} / ${matchKills} KILLS`, v.x + u * 4, v.y + u * 8.3, u * 2, '#e6eadf', 'left', 600);
  // kill feed
  let fy = v.y + u * (KEYSETS[t.input]?.touch && t.alive ? 26 : 4.5);
  for (const k of killFeed.slice(-4)) {
    g.globalAlpha = clamp(k.t, 0, 1);
    const right = v.x + v.w - u * 4;
    g.font = `700 ${u * 1.9}px Rajdhani, sans-serif`;
    const vn = k.v.name, an = k.a ? k.a.name : '', mid = k.a ? '  ✖  ' : 'wrecked  ';
    const wv = g.measureText(vn).width, wm = g.measureText(mid).width;
    txt(g, vn, right, fy, u * 1.9, k.v.color.css, 'right');
    txt(g, mid, right - wv, fy, u * 1.9, '#ccc', 'right');
    if (k.a) txt(g, an, right - wv - wm, fy, u * 1.9, k.a.color.css, 'right');
    fy += u * 3; g.globalAlpha = 1;
  }
  if (KEYSETS[t.input]?.touch && state === 'play') Touch.draw(g, humans.indexOf(t), v, t.reload <= 0);
  if (state === 'play' && countdown > 0) {
    const n = Math.ceil(countdown - .4);
    txt(g, n > 0 ? String(n) : 'ADVANCE!', cx, cy - u * 14, n > 0 ? u * 14 : u * 9, n > 0 ? '#fff' : GREEN, 'center', 400, 'Black Ops One');
  }
  g.restore();
}
let mapExt = 186; const mapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1200);
function drawMapHUD(v) {
  const g = hctx, u = Math.min(v.w, v.h) / 100;
  g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip(); g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(v.x, v.y, v.w, v.h);
  for (const t of tanks) {
    if (t.out) continue;
    const sp = project(mapCam, v, _v1.copy(t.pos).setY(t.pos.y + 1)); if (!sp) continue;
    g.save(); g.translate(sp.x, sp.y); g.rotate(-(t.yaw + t.turretYaw));
    g.fillStyle = t.alive ? t.color.css : '#444'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, u * 2.4); g.lineTo(u * 1.5, -u * 1.6); g.lineTo(-u * 1.5, -u * 1.6); g.closePath(); g.fill(); g.stroke();
    g.restore();
    txt(g, t.name, sp.x, sp.y - u * 3.6, u * 2, t.alive ? t.color.css : '#888', 'center');
  }
  for (const s of shells) { const sp = project(mapCam, v, s.pos); if (sp) { g.fillStyle = '#ffd080'; g.fillRect(sp.x - 1.5, sp.y - 1.5, 3, 3); } }
  txt(g, 'TACTICAL MAP', v.x + u * 4, v.y + u * 4.5, u * 2.8, GREEN, 'left', 400, 'Black Ops One');
  const sorted = tanks.filter(t => !t.waveFoe).sort((a, b) => b.kills - a.kills);
  sorted.forEach((t, i) => txt(g, `${t.name}  ${t.kills}`, v.x + u * 4, v.y + u * 9 + i * u * 3, u * 2.2, t.color.css, 'left'));
  g.restore();
}
const cam4 = t => t.cam;
function drawHUD() {
  hctx.setTransform(1, 0, 0, 1, 0, 0); hctx.clearRect(0, 0, hud.width, hud.height);
  if (state === 'menu') return;
  hctx.setTransform(HDPR, 0, 0, HDPR, 0, 0);
  humans.forEach((t, i) => drawPlayerHUD(t, views[i]));
  if (humans.length === 3) drawMapHUD(views[3]);
  else if (humans.length === 0) return;
  hctx.fillStyle = '#050606';
  const W = innerWidth, Hh = innerHeight;
  if (humans.length === 2) { if (settings.split === 'side') hctx.fillRect(W / 2 - 2, 0, 4, Hh); else hctx.fillRect(0, Hh / 2 - 2, W, 4); }
  if (humans.length >= 3) { hctx.fillRect(W / 2 - 2, 0, 4, Hh); hctx.fillRect(0, Hh / 2 - 2, W, 4); }
}

/* =====================================================================
   Main loop
   ===================================================================== */
const menuCam = new THREE.PerspectiveCamera(50, 1, .5, 2600);
let last = performance.now(), time = 0;
function update(dt) {
  time += dt;
  if (NET.mirror && state !== 'menu') { clientUpdate(dt); return; }
  if (countdown > 0) countdown -= dt;
  updateWaves(dt);
  const live = state === 'play' || state === 'menu' || state === 'over';
  if (!live) return;
  for (const t of tanks) {
    let c = t.isBot ? t.bot.think(dt) : t.remote ? remoteInput(t) : readInput(t);
    if (countdown > 0 || state === 'over') c = { ...c, throttle: 0, steer: 0, fire: false };
    t.update(dt, c);
  }
  // tank-tank collisions
  for (let i = 0; i < tanks.length; i++) for (let j = i + 1; j < tanks.length; j++) {
    const a = tanks[i], b = tanks[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), near = 2.7 * (a.K.size + b.K.size);
    if (a.out || b.out) continue;
    if (d < near && d > 1e-3) {
      const pen = (near - d) / 2, nx = dx / d, nz = dz / d;
      if (a.alive) { a.pos.x -= nx * pen * (b.alive ? 1 : 2); a.pos.z -= nz * pen * (b.alive ? 1 : 2); }
      if (b.alive) { b.pos.x += nx * pen * (a.alive ? 1 : 2); b.pos.z += nz * pen * (a.alive ? 1 : 2); }
      const rel = (a.speed * Math.sin(a.yaw) - b.speed * Math.sin(b.yaw)) * nx + (a.speed * Math.cos(a.yaw) - b.speed * Math.cos(b.yaw)) * nz;
      if (rel > 4) { a.shake = Math.max(a.shake, .5); b.shake = Math.max(b.shake, .5); rumbleTank(a, .6, .5, 200); rumbleTank(b, .6, .5, 200); if (rel > 7) { Sfx.clank(a.pos, null); netEv(['c', r2(a.pos.x), r2(a.pos.y), r2(a.pos.z)]); } }
      a.speed *= .92; b.speed *= .92;
    }
  }
  for (const t of tanks) {
    t.updateCamera(dt); t.updateAim(dt);
    t.hitMarker = Math.max(0, t.hitMarker - dt);
    for (const m of t.msgs) m.t -= dt; t.msgs = t.msgs.filter(m => m.t > 0).slice(-4);
    for (const d of t.dmgDirs) d.t -= dt; t.dmgDirs = t.dmgDirs.filter(d => d.t > 0);
    if (t.engine) t.engine.set(t.speed, t.ctrl.throttle, t.alive && state === 'play');
  }
  for (const k of killFeed) k.t -= dt; killFeed = killFeed.filter(k => k.t > 0);
  updateShells(dt); updateDebris(dt);
  updateWorld(dt, time);
  smokeP.update(dt); glowP.update(dt);
  netHostTick(dt);
}
function renderView(cam, v) {
  const Hh = innerHeight, y = Hh - v.y - v.h;
  renderer.setViewport(v.x, y, v.w, v.h); renderer.setScissor(v.x, y, v.w, v.h);
  let scale;
  if (cam.isPerspectiveCamera) {
    cam.aspect = v.w / v.h;
    let vf = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(84) / 2) / cam.aspect);
    vf = clamp(vf, THREE.MathUtils.degToRad(44), THREE.MathUtils.degToRad(74));
    if (cam.userData.fixedFov) vf = THREE.MathUtils.degToRad(cam.userData.fixedFov);
    const z = cam.userData.tank ? cam.userData.tank.zoom : 1;
    vf = 2 * Math.atan(Math.tan(vf / 2) / z);
    cam.fov = THREE.MathUtils.radToDeg(vf); cam.updateProjectionMatrix();
    scale = v.h * renderer.getPixelRatio() / (2 * Math.tan(vf / 2));
  } else {
    const ext = mapExt, asp = v.w / v.h;
    if (asp > 1) { cam.left = -ext * asp; cam.right = ext * asp; cam.top = ext; cam.bottom = -ext; }
    else { cam.left = -ext; cam.right = ext; cam.top = ext / asp; cam.bottom = -ext / asp; }
    cam.updateProjectionMatrix();
    scale = v.h * renderer.getPixelRatio() / (cam.top - cam.bottom) * 500;
  }
  smokeP.mat.uniforms.uScale.value = glowP.mat.uniforms.uScale.value = scale;
  const zoom = cam.userData.tank ? Math.max(1, cam.userData.tank.zoom) : 1; cullWorld(cam, zoom);
  if (BIG && !cam.isOrthographicCamera) { if (humans.length > 1) renderer.shadowMap.needsUpdate = true; if (renderer.shadowMap.needsUpdate) aimSun(cam, zoom); } else if (!BIG) aimSun(cam, 1);
  aimBeams(cam); renderer.render(scene, cam);
}
let frameNo = 0, showPerf = QS.has('fps'), fpsAvg = 60, drawCalls = 0, triCount = 0;
renderer.info.autoReset = false;
addEventListener('keydown', e => { if (e.code === 'F2') { showPerf = !showPerf; e.preventDefault(); } });
function drawPerf() {
  if (!showPerf) return;
  const g = hctx, gpu = (() => { try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) { return ''; } })();
  drawPerf.gpu = drawPerf.gpu ?? gpu;
  const lines = [`${fpsAvg.toFixed(0)} FPS  ·  ${(1000 / fpsAvg).toFixed(1)} ms`,
    `resolution ${Math.round(renderer.getPixelRatio() * 100)}%  ·  ${qName}  ·  ${humans.length || 1} view(s)`,
    `${drawCalls} draw calls  ·  ${(triCount / 1000).toFixed(0)}k triangles`, String(drawPerf.gpu).slice(0, 60)];
  g.setTransform(HDPR, 0, 0, HDPR, 0, 0);
  g.font = '600 13px Rajdhani, monospace'; g.textAlign = 'left'; g.textBaseline = 'top';
  const w = Math.max(...lines.map(l => g.measureText(l).width)) + 16, x = innerWidth / 2 - w / 2, y = innerHeight - lines.length * 16 - 14;
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x, y - 6, w, lines.length * 16 + 10);
  lines.forEach((l, i) => { g.fillStyle = i === 0 ? (fpsAvg >= 55 ? '#8be35e' : fpsAvg >= 35 ? '#ffd34d' : '#ff6a52') : '#e6eadf'; g.fillText(l, x + 8, y + i * 16); });
}
function render() {
  renderer.info.reset();
  renderer.setScissorTest(true);
  frameNo++;
  renderer.shadowMap.needsUpdate = frameNo % Q.shadowEvery === 0 || state === 'menu';
  if (state === 'menu' || humans.length === 0) {
    const t = time * .045;
    menuCam.position.set(Math.sin(t) * 150, 52, Math.cos(t) * 150);
    menuCam.lookAt(0, 0, 0); menuCam.userData.fixedFov = 50;
    growGrass([menuCam]); renderView(menuCam, { x: 0, y: 0, w: innerWidth, h: innerHeight });
  } else {
    groundFine = 0; growCells(); growGrass(humans.map(t => t.cam)); humans.forEach((t, i) => { t.cam.userData.tank = t; renderView(t.cam, views[i]); });
    if (humans.length === 3) {
      const on = tanks.filter(t => !t.out), xs = on.map(t => t.pos.x), zs = on.map(t => t.pos.z), mx = BIG ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, mz = BIG ? (Math.min(...zs) + Math.max(...zs)) / 2 : 0;
      const want = BIG ? clamp(Math.max(Math.max(...xs) - mx, Math.max(...zs) - mz) + 60, 190, MAP) : ARENA + 14; mapExt += (want - mapExt) * (BIG ? .05 : 1);        // big map: the part with the tanks
      mapCam.position.set(mx, 500, mz + .01); mapCam.up.set(0, 0, -1); mapCam.lookAt(mx, 0, mz); mapCam.updateMatrixWorld();
      const fd = scene.fog.density; scene.fog.density = .0002; skyMesh.visible = false; if (airMesh) airMesh.visible = false; smokeP.mat.uniforms.uFogDensity.value = glowP.mat.uniforms.uFogDensity.value = .0006;
      if (backdropMesh) backdropMesh.visible = false;
      renderView(mapCam, views[3]);
      if (backdropMesh) backdropMesh.visible = true; skyMesh.visible = true; if (airMesh) airMesh.visible = true;
      scene.fog.density = fd; smokeP.mat.uniforms.uFogDensity.value = glowP.mat.uniforms.uFogDensity.value = fd;
    }
  }
  drawCalls = renderer.info.render.calls; triCount = renderer.info.render.triangles;
  drawHUD();
  drawPerf();
}
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - last; const dt = clamp(raw / 1000, 0, .05); last = Math.max(last, now);
  if (!paused && !document.hidden) { adaptResolution(raw); if (raw > 0 && raw < 250) fpsAvg += (1000 / raw - fpsAvg) * .05; }
  handlePads();
  if (!paused) update(dt);
  render();
  if (state === 'menu') {
    const n = Pads.count();
    const ok = padKeys.first('ok') || padKeys.first('fire'), go = padKeys.first('pause');
    const txt2 = !n ? `🎮 Controller: connect it and press ${ok} to join` : NET.mode === 'join' ? `🎮 ${ok} uses the controller for your tank` : `🎮 ${ok} joins · ${ok}${go ? ' / ' + go : ''} starts · D-pad ←→ computer tanks · ↑↓ kills to win`;
    if (padInfo.textContent !== txt2) padInfo.textContent = txt2;
  }
}
const padInfo = document.getElementById('padInfo');
function handlePads() {
  const joined = Pads.poll(state === 'menu' || state === 'play');
  if (state === 'play' && !pauseOpen()) for (const h of humans) for (const [b, a] of [[BTN.X, 'view'], [BTN.BACK, 'map'], [BTN.LB, 'ammo'], [BTN.RB, 'item']]) if (Pads.pressed(h.padIndex, b)) act(h, a);
  if (state === 'menu' && padKeys.waiting) return;
  if (state === 'menu') {
    let changed = joined.length > 0;
    if (NET.mode === 'join') { if (changed) renderMenu(); return; }
    for (const s of joined) if (s >= 0 && s + 1 > settings.humans) settings.humans = s + 1;
    const leaver = Pads.whoPressed(BTN.B);
    if (leaver >= 0) { Pads.rumble(leaver, .2, .2, 80); Pads.release(leaver); changed = true; }
    const step = (b, key, vals, d) => { if (Pads.anyPressed(b)) { const i = vals.indexOf(settings[key]); settings[key] = vals[clamp(i + d, 0, vals.length - 1)]; changed = true; } };
    step(BTN.LEFT, 'bots', [0, 1, 2, 3, 4, 5, 6, 7], -1); step(BTN.RIGHT, 'bots', [0, 1, 2, 3, 4, 5, 6, 7], 1);
    step(BTN.DOWN, 'kills', [3, 5, 10, 20], -1); step(BTN.UP, 'kills', [3, 5, 10, 20], 1);
    if (settings.humans === 1 && settings.bots === 0) settings.bots = 1;
    if (changed) renderMenu();
    if (Pads.anyPressed(BTN.START) || Pads.anyPressed(BTN.A)) launch();
  } else if (state === 'over') {
    if (overReady && !NET.mirror && (Pads.anyRaw(BTN.A) || Pads.anyRaw(BTN.START))) launch();
    else if (overReady && Pads.anyRaw(BTN.B)) showMenu();
  } else if (state === 'play') {
    if (Pads.anyRaw(BTN.START)) togglePause();
    else if (pauseOpen() && Pads.anyRaw(BTN.A)) togglePause();
    else if (pauseOpen() && Pads.anyRaw(BTN.B)) { showMenu(); }
  }
}
// resume audio on any real user gesture (gamepad presses may not count as one)
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (Sfx.ctx && Sfx.ctx.state === 'suspended') Sfx.ctx.resume(); });

// --- boot ---
resize();
const params = QS;
if (SIZES[params.get('size')]) settings.size = params.get('size'); if (!SIZES[settings.size]) settings.size = 'large';
showMenu(); showTab('match'); applySound();
// music.js needs the sound system above, so it is loaded last and then told what to play
import('./music.js').then(() => { applySound(); window.tankMusic?.(state === 'menu' ? 'lobby' : 'battle', 1); });
document.getElementById('build').textContent = BUILD;
if (params.has('play')) {
  settings.humans = clamp(+params.get('play') || 2, 1, 4);
  if (params.has('bots')) settings.bots = clamp(+params.get('bots'), 0, 7);
  for (const k of ['map', 'mode', 'skill', 'teams', 'size', 'weather']) if (params.has(k)) settings[k] = params.get(k);
  if (params.has('split')) settings.split = params.get('split');
  startMatch();
}
document.getElementById('loading').remove();
requestAnimationFrame(frame);
window.__game = { get tanks() { return tanks; }, get state() { return state; }, get humans() { return humans; }, get shells() { return shells; }, settings, startMatch, launch, showMenu, spawnShell, buildWorld, SIZES, get size() { return [sizeOn, MAP, spawns.length, pickups.length, barrels.length, obstacles.length, lawn.size]; }, CAP, act, useItem, get mines() { return mines; }, get smokes() { return smokes; }, get strikes() { return strikes; }, get weather() { return weatherOn; }, lineOfSight, setCapture, get sight() { return sight; }, treeOf, get pickups() { return pickups.length; }, get villages() { return villages; }, get roads() { return roads; }, get decks() { return decks; }, get cells() { return cells; }, get world() { return world; }, get perf() { return [drawCalls, triCount]; }, renderer, scene, groundAt, get trees() { return trees; }, get spawns() { return spawns; }, frame, Pads, NET, Mouse, KEYSETS, readInput, Touch, Sfx, padKeys, keyMap, get views() { return views; }, W, KINDS, SKILL, get mode() { return mode; }, get H() { return H; }, get debris() { return debris; }, get paused() { return paused; }, skipCountdown() { countdown = 0; } };
