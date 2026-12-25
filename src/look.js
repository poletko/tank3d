// V2: how the world looks: sky, light, ground, water, trees and grass. All pictures are drawn here, there are no image files.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
export const U = { uTime: { value: 0 }, uWind: { value: 1 }, uSnow: { value: 0 } };

/* ---------------------------------------------------------------- themes: everything about a kind of country in one place */
export const THEMES = {
  summer: {
    name: 'Summer', sun: [38, 128], sunColor: 0xfff1d6, sunI: 3.4, hemi: [0xcfe4ff, 0x7d8a55, 1.15], envI: .55, exposure: .92,
    fog: 0xc3dcec, fogDensity: .0024, sky: { zenith: 0x2f7fd0, horizon: 0xc3dcec, sun: 0xfff3cf, cloud: 0xffffff, shade: 0xb9cbdc, cover: .5 },
    ground: { grass: ['#5f8a36', '#7ba244', '#4b7430', '#95b356'], dirt: ['#8a6b47', '#a28360', '#6d5236'], rock: ['#8f8d88', '#aaa7a0', '#6f6c68'], sand: ['#d8c493', '#e8d8ac', '#c2ab78'] },
    tint: { a: [.92, 1, .86], b: [1.1, 1.06, .84], dry: [1.32, 1.12, .74] }, dirt: 1, rock: 1,
    water: { shallow: 0x5fb7b0, deep: 0x1d5872, foam: .9 }, stone: 0x9a968d, moss: [.36, .5, .2, .75],
    trees: [['spruce', .4], ['oak', .36], ['birch', .24]], leaf: { oak: [.26, .38, .36], birch: [.23, .5, .46], spruce: [.34, .24, .3], bush: [.26, .42, .36] },
    grass: { h: .245, s: .4, l: .42, n: 1 }, flowers: 1, hills: [0x5e7d4c, 0x8ba0ae, 0xf1f6fb],
  },
  // V3
  winter: {
    name: 'Winter', sun: [24, 150], sunColor: 0xfff0dc, sunI: 2.9, hemi: [0xd5e6fb, 0xc9d3de, 1.05], envI: .5, exposure: .86,
    fog: 0xd3e0ea, fogDensity: .0036, sky: { zenith: 0x6fa3cf, horizon: 0xd3e0ea, sun: 0xffefd6, cloud: 0xffffff, shade: 0xc4d2df, cover: .58 },
    ground: { grass: ['#e6edf4', '#f3f7fb', '#d6e1ec', '#fbfdff'], dirt: ['#b9b3ab', '#d5d5d4', '#8f867b'], rock: ['#8d9299', '#a9afb6', '#6d7279'], sand: ['#dfe8f0', '#eef4f9', '#c9d6e2'] },
    tint: { a: [.97, .99, 1.02], b: [1.02, 1.02, 1.02], dry: [.93, .96, 1.02] }, dirt: .8, rock: .8,
    water: { shallow: 0xb9d8e6, deep: 0x5b93b4, foam: 0, ice: 1 }, stone: 0x9aa0a8, moss: [.93, .96, 1, 1], snow: 1, wall: [1.45, 1.4, 1.4],
    trees: [['spruce', .72], ['dead', .28]], leaf: { spruce: [.38, .2, .27], bush: [.3, .12, .5] },
    grass: { h: .13, s: .28, l: .5, n: .14 }, flowers: 0, hills: [0xc3cfdb, 0xdde6ee, 0xffffff],
    air: { n: 2600, size: .085, color: 0xffffff, fall: 2.6, drift: 1.3, alpha: .85 }, dust: [.93, .95, .98], track: [.42, .5, .6, .6],
  },
  desert: {
    name: 'Desert', sun: [56, 215], sunColor: 0xfff0cf, sunI: 3.7, hemi: [0xcfe2f5, 0xcaa673, 1.0], envI: .5, exposure: .84,
    fog: 0xe9d9ba, fogDensity: .0028, sky: { zenith: 0x3f8fd2, horizon: 0xe9d9ba, sun: 0xfff2cc, cloud: 0xfffaf0, shade: 0xdccdb4, cover: .26 },
    ground: { grass: ['#d9b57c', '#e4c48f', '#c99f65', '#edd2a2'], dirt: ['#b98a56', '#cda06a', '#9a6e40'], rock: ['#b07a50', '#c8926a', '#8c5c3b'], sand: ['#e6cd97', '#f1ddb0', '#d5b87e'] },
    tint: { a: [1, .98, .94], b: [1.05, 1.02, .96], dry: [1.08, .95, .82] }, dirt: .7, rock: 1, dunes: 1,
    water: { shallow: 0x58c7b8, deep: 0x1f7f97, foam: .7 }, stone: 0xc08a5e, moss: [.9, .72, .47, .8], wall: [1.95, 1.7, 1.25],
    trees: [['cactus', .5], ['palm', .38], ['dead', .12]], leaf: { palm: [.24, .42, .42], bush: [.14, .3, .44] },
    grass: { h: .115, s: .34, l: .46, n: .09 }, flowers: 0, hills: [0xcf9d68, 0xb9805a, 0xd9b08a],
    air: { n: 700, size: .05, color: 0xf3dcae, fall: .15, drift: 4.5, alpha: .5 }, dust: [.86, .72, .5], track: [.45, .32, .18, .5],
  },
  evening: {
    name: 'Evening', sun: [14, 118], sunColor: 0xffae68, sunI: 3.9, hemi: [0xa9a4dc, 0x7d7560, 1.9], envI: .5, exposure: .92,
    fog: 0xd99a78, fogDensity: .0030, sky: { zenith: 0x2b2f6e, horizon: 0xf2a56f, sun: 0xffc27a, cloud: 0xffb489, shade: 0x6d5585, cover: .5, stars: .8 },
    ground: { grass: ['#5f8a36', '#7ba244', '#4b7430', '#95b356'], dirt: ['#8a6b47', '#a28360', '#6d5236'], rock: ['#8f8d88', '#aaa7a0', '#6f6c68'], sand: ['#d8c493', '#e8d8ac', '#c2ab78'] },
    tint: { a: [.92, .98, .86], b: [1.1, 1.02, .84], dry: [1.3, 1.06, .7] }, dirt: 1, rock: 1,
    water: { shallow: 0x8aa2ac, deep: 0x41587e, foam: .8 }, stone: 0x9a968d, moss: [.36, .46, .2, .75],
    trees: [['birch', .42], ['spruce', .34], ['oak', .24]], leaf: { oak: [.11, .6, .38], birch: [.13, .68, .46], spruce: [.34, .24, .28], bush: [.1, .5, .36] },
    grass: { h: .17, s: .42, l: .42, n: 1 }, flowers: .5, hills: [0x5c5a63, 0x7b6688, 0xe9b7a6], lamps: 1,
    air: { n: 420, size: .11, color: 0xffe08a, fall: -.12, drift: .5, alpha: .9, glow: 1 },
  },
};

/* ---------------------------------------------------------------- small drawing helpers */
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
const pick = a => a[Math.random() * a.length | 0];
const rand = (a, b) => a + Math.random() * (b - a);
// calls f for every copy that is needed so that the picture repeats without a seam
function tiled(w, h, x, y, r, f) {
  for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < h + r) f(x + ox, y + oy);
}
function noisy(g, w, h, amt) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - .5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0);
}
function repeatTex(c, aniso) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t;
}
// leaves and grass: see-through pixels keep a leaf colour, otherwise they turn black in the distance
function leafTex(c, rgb, aniso) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, a = src[i + 3] / 255;
    for (let k = 0; k < 3; k++) d[o + k] = mix(rgb[k], src[i + k], Math.min(1, a * 1.5));
    d[o + 3] = src[i + 3];
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}

/* ---------------------------------------------------------------- ground */
export function groundTextures(th, aniso) {
  const S = 512, G = th.ground;
  const grass = canvas(S, S, (g, w, h) => {
    g.fillStyle = G.grass[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = pick(G.grass); g.globalAlpha = .1; tiled(w, h, Math.random() * w, Math.random() * h, 60, (x, y) => { g.beginPath(); g.arc(x, y, 15 + i % 40, 0, TAU); g.fill(); }); }
    g.lineCap = 'round';
    for (let i = 0; i < 9500; i++) {
      const a = rand(-2.2, -.9), l = rand(7, 19); g.strokeStyle = pick(G.grass); g.globalAlpha = rand(.25, .8); g.lineWidth = rand(1, 2.4);
      tiled(w, h, Math.random() * w, Math.random() * h, 20, (x, y) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * .5, y + Math.sin(a) * l * .6, x + Math.cos(a) * l + 2, y + Math.sin(a) * l); g.stroke(); });
    }
    g.globalAlpha = 1; noisy(g, w, h, 14);
  });
  const dirt = canvas(S, S, (g, w, h) => {
    g.fillStyle = G.dirt[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { g.fillStyle = pick(G.dirt); g.globalAlpha = .16; const r = rand(6, 46); tiled(w, h, Math.random() * w, Math.random() * h, r, (x, y) => { g.beginPath(); g.ellipse(x, y, r, r * rand(.5, 1), rand(0, 3), 0, TAU); g.fill(); }); }
    for (let i = 0; i < 620; i++) {      // pebbles, lit from above
      const r = rand(1.2, 5), k = rand(120, 185) | 0;
      tiled(w, h, Math.random() * w, Math.random() * h, 8, (x, y) => {
        g.globalAlpha = .35; g.fillStyle = '#2a2016'; g.beginPath(); g.ellipse(x + 1, y + 1.6, r, r * .75, 0, 0, TAU); g.fill();
        g.globalAlpha = .75; g.fillStyle = `rgb(${k},${k * .92 | 0},${k * .8 | 0})`; g.beginPath(); g.ellipse(x, y, r, r * .75, 0, 0, TAU); g.fill();
      });
    }
    g.globalAlpha = 1; noisy(g, w, h, 26);
  });
  const rock = canvas(S, S, (g, w, h) => {
    g.fillStyle = G.rock[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const r = rand(14, 70), n = 5 + (Math.random() * 3 | 0), a0 = rand(0, TAU), rr = Array.from({ length: n }, () => r * rand(.6, 1)); g.fillStyle = pick(G.rock); g.globalAlpha = .22;
      tiled(w, h, Math.random() * w, Math.random() * h, r, (x, y) => { g.beginPath(); rr.forEach((q, k) => g.lineTo(x + Math.cos(a0 + k / n * TAU) * q, y + Math.sin(a0 + k / n * TAU) * q * .7)); g.fill(); });
    }
    for (let i = 0; i < 70; i++) {
      const pts = [[0, 0]]; let a = rand(0, TAU); for (let k = 0; k < 7; k++) { a += rand(-.7, .7); pts.push([pts[k][0] + Math.cos(a) * 14, pts[k][1] + Math.sin(a) * 14]); }
      tiled(w, h, Math.random() * w, Math.random() * h, 100, (x, y) => { for (const [o, c] of [[0, 'rgba(40,38,36,.5)'], [1.6, 'rgba(255,255,255,.22)']]) { g.globalAlpha = 1; g.strokeStyle = c; g.lineWidth = 1.5; g.beginPath(); for (const p of pts) g.lineTo(x + p[0], y + p[1] + o); g.stroke(); } });
    }
    g.globalAlpha = 1; noisy(g, w, h, 24);
  });
  const sand = canvas(S, S, (g, w, h) => {
    g.fillStyle = G.sand[0]; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 1) { const v = Math.sin(y / h * TAU * 14); g.fillStyle = v > 0 ? G.sand[1] : G.sand[2]; g.globalAlpha = Math.abs(v) * .32; for (let x = 0; x < w; x += 8) g.fillRect(x, (y + Math.sin(x / w * TAU * 3) * 8 + Math.sin(x / w * TAU * 7 + 1) * 3 + h) % h, 8, 1); }
    for (let i = 0; i < 180; i++) { g.fillStyle = pick(G.sand); g.globalAlpha = .14; const r = rand(10, 50); tiled(w, h, Math.random() * w, Math.random() * h, r, (x, y) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }); }
    g.globalAlpha = 1; noisy(g, w, h, 20);
  });
  return [grass, dirt, rock, sand].map(c => repeatTex(c, aniso));
}
// four kinds of ground (vertex attribute aW: grass, dirt, rock, sand) that meet along their own unevenness, not in a soft blur
// V4: weather over every landscape. 'rain' is a snowstorm in winter and a sandstorm in the desert
export const WEATHER = ['clear', 'rain', 'fog', 'night'];
export function withWeather(t, name, w) {
  const s = t.sky; if (w === 'fog') return { ...t, fog: name === 'desert' ? 0xd9c9a8 : name === 'evening' ? 0xb99a92 : 0xc3cbcf, thick: .0078, sunI: t.sunI * .4, light: .9, sky: { ...s, zenith: name === 'desert' ? 0xcbb68e : name === 'evening' ? 0x93808c : 0xaab5bc, horizon: name === 'desert' ? 0xd9c9a8 : name === 'evening' ? 0xb99a92 : 0xc3cbcf, cloud: 0xd5dadc, shade: 0xaab2b6, cover: .9, stars: 0 } };
  if (w === 'night') return { ...t, night: 1, lamps: 1, light: .22, sun: [34, t.sun[1] + 40], sunColor: 0x9db4e8, sunI: 1.0, hemi: [0x3c4f82, 0x23262c, 1.25], fog: 0x0d1424, fogDensity: t.fogDensity * 1.5, exposure: 1, sky: { ...s, zenith: 0x050914, horizon: 0x141d33, sun: 0xb8c6ee, cloud: 0x28324c, shade: 0x0d1220, cover: Math.min(.42, s.cover), stars: 1.6 } };
  if (w !== 'rain') return t;
  if (name === 'desert') return { ...t, fog: 0xc99a5c, thick: .0052, sunI: t.sunI * .45, sunColor: 0xffc98a, light: .85, sky: { ...s, zenith: 0xa87a45, horizon: 0xc99a5c, cloud: 0xd0a468, shade: 0xa07443, cover: .8 }, air: { n: 3400, size: .06, color: 0xe8c48a, fall: .6, drift: 17, alpha: .7 }, storm: 1 };
  if (name === 'winter') return { ...t, fog: 0xc2ccd6, thick: .0050, sunI: t.sunI * .4, sky: { ...s, zenith: 0x97a6b4, horizon: 0xc2ccd6, cloud: 0xd3dae1, shade: 0xa3b0bc, cover: .95 }, air: { n: 6500, size: .09, color: 0xffffff, fall: 4.6, drift: 9, alpha: .9 }, storm: 1 };
  const k = name === 'evening'; return { ...t, fog: k ? 0x7d7580 : 0x9aa5ac, fogDensity: t.fogDensity * 1.8, sunI: t.sunI * .28, hemi: [k ? 0x8d89ab : 0xbccad6, t.hemi[1], t.hemi[2] * .95], light: .8, wet: 1, sky: { ...s, zenith: k ? 0x3c3b55 : 0x5f6d79, horizon: k ? 0x7d7580 : 0x9aa5ac, cloud: k ? 0x77707f : 0x97a2aa, shade: k ? 0x45425a : 0x5d6871, cover: 1, stars: 0 }, air: { rain: 1, n: 5200, color: k ? 0xb8b4cc : 0xd2dde6 }, raining: 1 };
}
// rain: short lines that fall around the camera
function rainLines(a) {
  const n = a.n, box = 40, p = new Float32Array(n * 6), s = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const x = Math.random() * box, y = Math.random() * box, z = Math.random() * box, q = Math.random(); p.set([x, y, z, x, y, z], i * 6); s.set([q, 0, q, 1], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); const c = new THREE.Color(a.color);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uC: { value: new THREE.Vector3(c.r ** .45, c.g ** .45, c.b ** .45) } },
    vertexShader: `attribute vec2 aS; uniform float uTime; varying float vA; void main(){ vec3 q = position; float v = 24. + aS.x * 8.; q.y -= uTime * v; q.x += uTime * 3.5; q = cameraPosition + mod(q - cameraPosition, ${box}.) - ${box / 2}.; q += aS.y * vec3(-.1, .75, 0.); vec4 e = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * e; float d = -e.z; vA = .34 * smoothstep(20., 8., d) * smoothstep(.4, 2., d) * (1. - aS.y * .7); }`,
    fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC, vA); }' });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 4; return o;
}
export function groundMaterial(tex, bump, waterY, wet = .62, rain = 0) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97 - rain * .5, metalness: 0, bumpMap: bump, bumpScale: 1.6, envMapIntensity: .3 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tGrass: { value: tex[0] }, tDirt: { value: tex[1] }, tRock: { value: tex[2] }, tSand: { value: tex[3] }, uWaterY: { value: waterY }, uWet: { value: wet } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vW; varying vec3 vP; uniform sampler2D tGrass, tDirt, tRock, tSand; uniform float uWaterY, uWet;
float lum(vec3 c){ return dot(c, vec3(.33)); }`)
      .replace('#include <map_fragment>', `
  vec2 p = vP.xz, q = mat2(.8, -.6, .6, .8) * p;
  vec3 g = mix(texture2D(tGrass, p * .16).rgb, texture2D(tGrass, q * .043).rgb, .42) * vColor.rgb * 1.5;
  vec3 d = mix(texture2D(tDirt, p * .13).rgb, texture2D(tDirt, q * .041).rgb, .35);
  vec3 r = mix(texture2D(tRock, p * .11).rgb, texture2D(tRock, vec2(p.x + p.y, vP.y * 1.5) * .09).rgb, .5);
  vec3 s = mix(texture2D(tSand, p * .15).rgb, texture2D(tSand, q * .05).rgb, .4);
  vec4 w = vW * (vec4(lum(g), lum(d), lum(r), lum(s)) * 1.4 + .35);
  float top = max(max(w.x, w.y), max(w.z, w.w)) - .16;
  w = max(w - top, 0.); w /= w.x + w.y + w.z + w.w;
  vec3 gc = g * w.x + d * w.y + r * w.z + s * w.w;
  gc *= mix(uWet, 1., smoothstep(uWaterY - .1, uWaterY + .55, vP.y));      // wet at the shore
  diffuseColor.rgb = gc;`)
      .replace('#include <color_fragment>', '');
  };
  return m;
}

/* ---------------------------------------------------------------- sky */
const SKY_V = `varying vec3 vD; void main(){ vD = position; vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(c.xy, c.w * .999999, c.w); }`;
const SKY_F = `
varying vec3 vD; uniform vec3 uZenith, uHorizon, uSun, uCloud, uShade, uSunDir; uniform float uTime, uCover, uLinear, uStars;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vD); float y = max(d.y, 0.), sd = max(dot(d, uSunDir), 0.);
  vec3 c = mix(uHorizon, uZenith, pow(y, .52));
  c += uSun * (pow(sd, 6.) * .13 + pow(sd, 60.) * .3);
  if (uStars > 0. && d.y > 0.) { vec2 g = d.xz / (d.y + .3) * 90.; float s = step(.992, h2(floor(g))); c += s * smoothstep(.45, .1, length(fract(g) - .5)) * uStars * smoothstep(.05, .5, y); }
  c += uSun * smoothstep(.9994, .9998, sd) * 2.;
  if (d.y > .01) {
    vec2 p = d.xz / (d.y + .1) * 1.15 + vec2(uTime * .006, uTime * .002);
    float f = fbm(p), k = smoothstep(1. - uCover, 1.22 - uCover, f + .12) * smoothstep(.01, .16, d.y);
    float lit = clamp((f - fbm(p + uSunDir.xz * .22)) * 3.2 + .62, 0., 1.);
    c = mix(c, mix(uShade, uCloud, lit) + uSun * pow(sd, 12.) * .25, k * .93);
  }
  if (uLinear > .5) c = pow(c, vec3(2.2));
  gl_FragColor = vec4(c, 1.);
}`;
const V3 = hex => { const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]; return new THREE.Vector3(...c.map(v => v / 255)); };
export function makeSky(th, sunDir, linear) {
  const k = th.sky;
  const m = new THREE.Mesh(new THREE.SphereGeometry(linear ? 100 : 1000, 32, 24), new THREE.ShaderMaterial({
    vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { uZenith: { value: V3(k.zenith) }, uHorizon: { value: V3(k.horizon) }, uSun: { value: V3(k.sun) }, uCloud: { value: V3(k.cloud) }, uShade: { value: V3(k.shade) },
      uSunDir: { value: sunDir }, uTime: U.uTime, uCover: { value: k.cover }, uLinear: { value: linear ? 1 : 0 }, uStars: { value: k.stars || 0 } } }));
  m.frustumCulled = false; m.renderOrder = 1; return m;
}

/* ---------------------------------------------------------------- water: colour by depth, foam where it meets the land */
export function waterMaterial(th, normal, H, seg, map, waterY) {
  const N = seg + 1, d = new Uint8Array(N * N);
  for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, (waterY - H[i] + .5) / 2 * 255));
  const depth = new THREE.DataTexture(d, N, N, THREE.RedFormat); depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.unpackAlignment = 1; depth.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .07, metalness: 0, transparent: true, normalMap: normal, normalScale: new THREE.Vector2(.16, .16), envMapIntensity: 1 });
  m.userData.extra = depth;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tDepth: { value: depth }, uShallow: { value: new THREE.Color(th.water.shallow) }, uDeep: { value: new THREE.Color(th.water.deep) }, uFoam: { value: th.water.foam }, uTime: U.uTime, uMap: { value: map }, uIce: { value: th.water.ice || 0 } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vXZ; uniform sampler2D tDepth; uniform vec3 uShallow, uDeep; uniform float uFoam, uTime, uMap, uIce;`)
      .replace('#include <map_fragment>', `
  float dp = texture2D(tDepth, (vXZ / (2. * uMap) + .5) * ${(seg / (seg + 1)).toFixed(6)} + ${(.5 / (seg + 1)).toFixed(6)}).r * 2. - .5;
  float rip = texture2D(normalMap, vXZ * .11 + uTime * .012).r + texture2D(normalMap, vXZ * .19 - uTime * .016).g - 1.;
  float edge = dp + rip * .5 + sin(uTime * .9 + vXZ.x * .2 + vXZ.y * .13) * .05;
  float foam = uFoam * (smoothstep(.2, .08, edge) + smoothstep(.06, .0, abs(edge - .42)) * .45);
  diffuseColor.rgb = mix(mix(uShallow, uDeep, smoothstep(.05, 1.25, dp)), vec3(1.), clamp(foam, 0., 1.) * .85);
  diffuseColor.a = max(mix(.45, .93, smoothstep(0., 1., dp)), clamp(foam, 0., 1.) * .9) * smoothstep(-.12, .04, dp);
  if (uIce > .5) { float cr = smoothstep(.035, .0, abs(rip - .03)); diffuseColor.rgb = mix(mix(uShallow, uDeep, smoothstep(.1, 1.5, dp)), vec3(1.), cr * .55 + smoothstep(.5, .0, dp) * .7); diffuseColor.a = .96; }`);
  };
  return m;
}

/* ---------------------------------------------------------------- trees: real leaf shapes on many small cards */
function leafPicture(kind) {
  return canvas(256, 256, (g, w, h) => {
    if (kind === 'spruce') {                 // one branch, from the trunk (bottom) outwards (top), needles to both sides
      for (const [x0, y0, x1, y1, n] of [[128, 256, 128, 6, 300], [128, 225, 30, 140, 120], [128, 225, 226, 140, 120], [128, 165, 44, 82, 100], [128, 165, 212, 82, 100], [128, 105, 72, 36, 70], [128, 105, 184, 36, 70]]) {
        g.strokeStyle = '#5b4630'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        const a = Math.atan2(y1 - y0, x1 - x0);
        for (let i = 0; i < n; i++) {
          const t = i / n, x = mix(x0, x1, t), y = mix(y0, y1, t), l = rand(12, 26) * (1 - t * .5), v = rand(.75, 1.2);
          g.strokeStyle = `rgb(${120 * v | 0},${158 * v | 0},${112 * v | 0})`; g.lineWidth = 2.4;
          for (const s of [-1, 1]) { const b = a + s * rand(.7, 1.15); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); }
        }
      }
    } else if (kind === 'palm') {            // one frond
      g.strokeStyle = '#8f9a55'; g.lineWidth = 7; g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 6); g.stroke();
      for (let i = 0; i < 44; i++) { const t = i / 44, y = mix(236, 10, t), l = 104 * Math.sin(Math.PI * Math.min(1, t * .85 + .15)) + 12, v = rand(.8, 1.15); g.strokeStyle = `rgb(${126 * v | 0},${160 * v | 0},${84 * v | 0})`; g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + s * l * .6, y - 18, 128 + s * l, y + 12); g.stroke(); } }
    } else {
      const [n, a, b] = kind === 'birch' ? [150, 11, 7] : [120, 15, 9];
      for (let i = 0; i < n; i++) {
        const r = Math.sqrt(Math.random()) * 104, t = rand(0, TAU), v = rand(.66, 1.22) * (1.05 - r / 420), x = 128 + Math.cos(t) * r, y = 128 + Math.sin(t) * r;
        g.save(); g.translate(x, y); g.rotate(rand(0, TAU)); g.fillStyle = `rgb(${142 * v | 0},${172 * v | 0},${104 * v | 0})`; g.beginPath(); g.ellipse(0, 0, a * rand(.8, 1.2), b * rand(.8, 1.2), 0, 0, TAU); g.fill();
        g.strokeStyle = `rgba(40,60,20,.25)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-a, 0); g.lineTo(a, 0); g.stroke(); g.restore();
      }
    }
  });
}
const RND = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// quads -> one geometry; every corner has its own normal (as on a ball round the crown) and a shade (dark inside)
function cards(list) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  for (const q of list) { const b = pos.length / 3; q.p.forEach((v, i) => { pos.push(...v); nor.push(...q.n(v)); uv.push(...[[0, 0], [1, 0], [1, 1], [0, 1]][i]); const s = q.s(v); col.push(s, s, s); }); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
function ballCrown(blobs, n, size, seed) {
  const r = RND(seed), out = [], X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), all = blobs.reduce((s, b) => s + b[3] * b[3], 0);
  const cy = blobs.reduce((s, b) => s + b[1], 0) / blobs.length, lo = Math.min(...blobs.map(b => b[1] - b[3])), hi = Math.max(...blobs.map(b => b[1] + b[3]));
  for (const [bx, by, bz, R] of blobs) for (let i = 0, m = Math.round(n * R * R / all); i < m; i++) {
    const y = 1 - 2 * (i + .5) / m, a = i * 2.39996 + seed, s = Math.sqrt(1 - y * y), k = R * (.72 + r() * .28);
    const c = [bx + Math.cos(a) * s * k, by + y * k * .86, bz + Math.sin(a) * s * k], h = size * (.8 + r() * .5) / 2;
    Z.set(Math.cos(a) * s + (r() - .5) * 1.1, y + (r() - .5) * 1.1, Math.sin(a) * s + (r() - .5) * 1.1).normalize(); X.set(r() - .5, r() - .5, r() - .5).cross(Z).normalize(); Y.crossVectors(Z, X);
    out.push({ p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c[0] + (X.x * u + Y.x * v) * h, c[1] + (X.y * u + Y.y * v) * h, c[2] + (X.z * u + Y.z * v) * h]),
      n: v => { const x = v[0] - bx * .4, yy = (v[1] - cy) * .9 + .6, z = v[2] - bz * .4, l = Math.hypot(x, yy, z) || 1; return [x / l, yy / l, z / l]; }, s: v => .5 + .55 * Math.min(1, Math.max(0, (v[1] - lo) / (hi - lo))) });
  }
  return cards(out);
}
function spruceCrown(seed, low) {
  const r = RND(seed), out = [], L = low ? 9 : 14;
  for (let k = 0; k < L; k++) {
    const t = k / (L - 1), y = mix(1.55, 8.5, t), R = mix(2.7, .38, Math.pow(t, .9)), n = Math.round(mix(low ? 7 : 9, 4, t));
    for (let i = 0; i < n; i++) {
      const a = (i + (k % 2) * .5 + (r() - .5) * .4) / n * TAU, c = Math.cos(a), s = Math.sin(a), l = R * (.85 + r() * .3), w = l * .42 + .14, dr = l * mix(.5, .3, t);
      for (const side of [-1, 1]) {          // like a roof: it also has a shape when seen from the side
        const P = (u, v) => { const rr = .05 + v * l; return [c * rr - s * u * w, y - v * dr - Math.abs(u) * w * .42 + (1 - t) * .15, s * rr + c * u * w]; };
        const q = side < 0 ? [P(-1, 0), P(0, 0), P(0, 1), P(-1, 1)] : [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
        out.push({ p: q, half: side, n: v => { const x = v[0] * .62, z = v[2] * .62, yy = .85, m = Math.hypot(x, yy, z); return [x / m, yy / m, z / m]; }, s: v => .42 + .62 * Math.min(1, Math.hypot(v[0], v[2]) / (R * .95)) });
      }
    }
  }
  const g = cards(out), uv = g.attributes.uv;
  for (let i = 0; i < out.length; i++) for (let j = 0; j < 4; j++) uv.setX(i * 4 + j, uv.getX(i * 4 + j) * .5 + (out[i].half < 0 ? 0 : .5));
  return g;
}
function palmCrown(seed) {
  const r = RND(seed), out = [];
  for (let i = 0; i < 13; i++) {
    const a = i / 13 * TAU + r() * .3, c = Math.cos(a), s = Math.sin(a), l = 3 + r() * .7, up = i % 3 ? .75 : 1.3, w = .62;
    const y = t => 6.1 + up * t * 1.6 - t * t * 2.7;
    for (let k = 0; k < 3; k++) { const t0 = k / 3, t1 = (k + 1) / 3, P = (u, t) => [c * t * l - s * u * w, y(t) - Math.abs(u) * .1, s * t * l + c * u * w]; out.push({ p: [P(-1, t0), P(1, t0), P(1, t1), P(-1, t1)], v: [t0, t1], n: v => [v[0] * .2, .95, v[2] * .2], s: () => .75 + r() * .3 }); }
  }
  const g = cards(out), uv = g.attributes.uv;
  out.forEach((q, i) => { for (let j = 0; j < 4; j++) uv.setY(i * 4 + j, q.v[j > 1 ? 1 : 0]); });
  return g;
}
function trunk(r0, r1, h, bend, branches, seed) {
  const r = RND(seed), one = new THREE.CylinderGeometry(r1, r0, h, 8, 4).translate(0, h / 2, 0), p = one.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y / h; p.setX(i, p.getX(i) * (1 + .5 * Math.max(0, .12 - k) / .12) + Math.sin(k * 2.2) * bend); p.setZ(i, p.getZ(i) * (1 + .5 * Math.max(0, .12 - k) / .12)); }
  const parts = [one.toNonIndexed()];
  for (let i = 0; i < branches; i++) { const y = h * (.5 + .45 * i / branches), l = h * (.42 - .2 * i / branches), g = new THREE.CylinderGeometry(r1 * .25, r1 * .7, l, 5).translate(0, l / 2, 0); g.rotateZ(.8 + r() * .35); g.rotateY(i * 2.4 + r()); g.translate(Math.sin(y / h * 2.2) * bend, y, 0); parts.push(g.toNonIndexed()); }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
export function barkTexture(kind) {
  const c = canvas(64, 128, (g, w, h) => {
    if (kind === 'birch') { g.fillStyle = '#e9e6dd'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(40,36,32,${rand(.4, .9)})`; g.fillRect(rand(-10, w), rand(0, h), rand(6, 26), rand(1.5, 5)); } }
    else { g.fillStyle = kind === 'palm' ? '#9a7d55' : '#6e5540'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.fillStyle = pick(['rgba(40,28,18,.35)', 'rgba(170,140,105,.3)']); if (kind === 'palm') g.fillRect(0, i * 9 % h, w, 2); else g.fillRect(rand(0, w), rand(-20, h), rand(1.5, 4), rand(14, 50)); } }
    noisy(g, w, h, 22);
  });
  return repeatTex(c, 2);
}
// material for leaves and grass: lit the same from both sides, moved by the wind
export function leafMaterial(tex, sway, opts = {}) {
  const { grass, ...rest } = opts, m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide, vertexColors: true, ...rest });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind; sh.uniforms.uSnow = U.uSnow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float ph = instanceMatrix[3].x * .21 + instanceMatrix[3].z * .17, bh = max(position.y - ${opts.from || '0.'}, 0.);
  transformed.x += (sin(uTime * 1.7 + ph) + .5 * sin(uTime * 3.9 + ph * 2.3 + position.z)) * bh * ${sway.toFixed(4)} * uWind;
  transformed.z += sin(uTime * 1.3 + ph * 1.4 + position.x) * bh * ${(sway * .7).toFixed(4)} * uWind;
#endif`);
    if (!opts.grass) {     // snow lies on the upper side
      sh.vertexShader = sh.vertexShader.replace('uniform float uTime, uWind;', 'uniform float uTime, uWind; varying float vTop;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvTop = objectNormal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTop; uniform float uSnow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .94, .99), uSnow * smoothstep(.42, .8, vTop + (sampledDiffuseColor.g - .3) * .5) * .92);');
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  delete m.from; return m;
}
const KINDS = {};
// {trunk, crown (or null), bark, leaf}: hit = [height, radius] of the crown for shells
// every n-th card, made bigger: the same tree from far away
function fewCards(g, n) {
  const out = new THREE.BufferGeometry(), all = g.attributes.position.count / 4, take = [], grow = Math.sqrt(n) * .8; for (let i = n >> 1; i < all; i += n) take.push(i);
  for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize, d = new Float32Array(take.length * 4 * s); take.forEach((c, j) => { for (let i = 0; i < 4 * s; i++) d[j * 4 * s + i] = a.array[c * 4 * s + i]; }); out.setAttribute(k, new THREE.BufferAttribute(d, s)); }
  const p = out.attributes.position, idx = [];
  take.forEach((_, j) => { const m = [0, 1, 2].map(k => (p.array[j * 12 + k] + p.array[j * 12 + 3 + k] + p.array[j * 12 + 6 + k] + p.array[j * 12 + 9 + k]) / 4); for (let i = 0; i < 12; i++) p.array[j * 12 + i] = m[i % 3] + (p.array[j * 12 + i] - m[i % 3]) * grow; idx.push(j * 4, j * 4 + 1, j * 4 + 2, j * 4, j * 4 + 2, j * 4 + 3); });
  out.setIndex(idx); return out;
}
export function treeKind(kind, aniso, low) {
  const key = kind + (low ? 'l' : ''); if (KINDS[key]) return KINDS[key];
  const n = low ? 60 : 130, k = {
    spruce: () => [trunk(.36, .05, 7.5, 0, 0, 1), spruceCrown(4, low)],
    oak: () => [trunk(.42, .2, 4.6, .18, 5, 2), ballCrown([[0, 5.1, 0, 2.1], [1.35, 4.4, .5, 1.45], [-1.25, 4.6, .7, 1.5], [.2, 4.5, -1.4, 1.45], [.1, 6.5, .1, 1.4]], n, 1.75, 5)],
    birch: () => [trunk(.24, .08, 7, .3, 5, 3), ballCrown([[.2, 4.3, 0, 1.35], [.3, 5.7, .2, 1.3], [.25, 7, 0, 1], [-.5, 4.9, .5, .95], [.8, 5, -.5, .95]], n, 1.35, 8)],
    bush: () => [null, ballCrown([[0, .5, 0, .8], [.75, .35, .2, .55], [-.6, .4, -.35, .6]], low ? 16 : 34, 1.05, 9)],
    dead: () => [trunk(.34, .08, 6.4, .35, 9, 6), null],
    palm: () => [trunk(.3, .19, 6.2, .5, 0, 7), palmCrown(4).translate(Math.sin(2.2) * .5, 0, 0)],
    cactus: () => { const c = (r, h, x, y, z = 0) => new THREE.CapsuleGeometry(r, h, 5, 10).translate(x, y, z).toNonIndexed(), arm = (s, y, h) => [new THREE.CapsuleGeometry(.24, .9, 4, 8).rotateZ(Math.PI / 2).translate(s * .75, y, 0).toNonIndexed(), c(.24, h, s * 1.2, y + h / 2)]; return [mergeGeometries([c(.42, 4.2, 0, 2.2), ...arm(1, 2.2, 1.5), ...arm(-1, 2.9, 1.2)]), null]; },
  }[kind]();
  const rgb = { spruce: [104, 138, 98], palm: [118, 148, 80] }[kind] || [128, 156, 94];
  const barkMat = kind === 'cactus' ? new THREE.MeshStandardMaterial({ color: 0x5f8c4a, roughness: .85 }) : new THREE.MeshStandardMaterial({ map: barkTexture(kind), roughness: .95, envMapIntensity: .4 });
  const top = k[0] ? k[0].boundingBox || (k[0].computeBoundingBox(), k[0].boundingBox) : null;
  return KINDS[key] = { farTrunk: k[0] && (kind === 'cactus' ? mergeGeometries([new THREE.CylinderGeometry(.3, .36, top.max.y, 5).translate(0, top.max.y / 2, 0), new THREE.BoxGeometry(2.2, .4, .4).translate(0, top.max.y * .5, 0), new THREE.BoxGeometry(.4, 1.4, .4).translate(1.1, top.max.y * .62, 0), new THREE.BoxGeometry(.4, 1.2, .4).translate(-1.1, top.max.y * .6, 0)])
    : kind === 'dead' ? mergeGeometries([new THREE.CylinderGeometry(.08, .34, top.max.y, 4).translate(0, top.max.y / 2, 0), ...[0, 1, 2, 3].map(i => new THREE.CylinderGeometry(.03, .1, 2.6, 3).translate(0, 1.3, 0).rotateZ(.95).rotateY(i * 1.7).translate(0, top.max.y * (.45 + i * .12), 0))]) : new THREE.CylinderGeometry(.14, .34, top.max.y, 4, 1, true).translate(0, top.max.y / 2, 0)), farCrown: k[1] && (kind === 'palm' ? k[1] : fewCards(k[1], kind === 'spruce' ? 9 : 7)), trunk: k[0], crown: k[1], bark: barkMat, leaf: k[1] ? leafMaterial(leafTex(leafPicture(kind), rgb, aniso), kind === 'bush' ? .03 : .011) : null };
}

/* ---------------------------------------------------------------- grass and flowers */
export function grassAssets(aniso) {
  const blades = canvas(256, 128, (g, w, h) => {
    for (let i = 0; i < 96; i++) {
      const x = rand(8, w - 8), lean = rand(-30, 30), ht = rand(24, 122) * (.55 + .45 * Math.sin(x / w * Math.PI)), wd = rand(1.8, 3.6), l = rand(.78, 1.2), gr = g.createLinearGradient(0, h, 0, h - ht);
      gr.addColorStop(0, `rgb(${96 * l | 0},${116 * l | 0},${62 * l | 0})`); gr.addColorStop(1, `rgb(${190 * l | 0},${205 * l | 0},${120 * l | 0})`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - wd, h); g.quadraticCurveTo(x + lean * .3 - wd * .6, h - ht * .6, x + lean, h - ht); g.quadraticCurveTo(x + lean * .3 + wd, h - ht * .6, x + wd, h); g.fill();
    }
  });
  const flower = canvas(128, 128, (g, w, h) => {
    for (let i = 0; i < 7; i++) { const x = rand(20, 108), y = rand(18, 66); g.strokeStyle = '#7d9a4a'; g.lineWidth = 3; g.beginPath(); g.moveTo(mix(x, 64, .4), h); g.quadraticCurveTo(x, 90, x, y); g.stroke(); g.fillStyle = '#ffffff'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.05) * 8, y + Math.sin(k * 1.05) * 8, 6.5, 5, k * 1.05, 0, TAU); g.fill(); } g.fillStyle = '#f0c23c'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); }
  });
  const quads = (w, h, n) => {
    const g = mergeGeometries(Array.from({ length: n }, (_, i) => new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY(i * Math.PI / n))), nr = g.attributes.normal, c = new Float32Array(nr.count * 3), p = g.attributes.position;
    for (let i = 0; i < nr.count; i++) { nr.setXYZ(i, 0, 1, 0); const s = p.getY(i) > .1 ? 1.08 : .8; c.set([s, s, s], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  };
  return { grass: { geo: quads(1.5, .62, 3), mat: leafMaterial(leafTex(blades, [140, 158, 90], aniso), .13, { alphaTest: .36, grass: 1 }) },
    flower: { geo: quads(.9, .9, 2), mat: leafMaterial(leafTex(flower, [190, 200, 160], aniso), .12, { grass: 1 }) } };
}

/* ---------------------------------------------------------------- stones: the ground's rock picture, moss on top */
export function stoneMaterial(tex, th) {
  const m = new THREE.MeshStandardMaterial({ color: th.stone, map: tex, roughness: .92, flatShading: false, envMapIntensity: .35 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uMoss = { value: new THREE.Vector4(...th.moss) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp; varying vec3 vWp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vUp = normalize(mat3(instanceMatrix) * normal).y; vWp = (instanceMatrix * vec4(position, 1.)).xyz;
#else
  vUp = normal.y; vWp = position;
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; varying vec3 vWp; uniform vec4 uMoss;')
      .replace('#include <map_fragment>', `vec3 t0 = mix(texture2D(map, vWp.xz * .23).rgb, texture2D(map, vec2(vWp.x + vWp.z, vWp.y) * .23).rgb, .55);
  diffuseColor.rgb *= t0 * 1.7; float ms = smoothstep(.35, .8, vUp + t0.g * .5 - .2) * uMoss.w; diffuseColor.rgb = mix(diffuseColor.rgb, uMoss.rgb * (.35 + t0.g * .9), ms);`);
  };
  return m;
}

/* ---------------------------------------------------------------- V3: snow, sand or fireflies in the air round every camera */
export function airPoints(a) {
  if (a.rain) return rainLines(a);
  const n = a.n, box = 46, p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([Math.random() * box, Math.random() * box, Math.random() * box], i * 3); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const c = new THREE.Color(a.color), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: a.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: U.uTime, uC: { value: new THREE.Vector3(c.r ** .45, c.g ** .45, c.b ** .45) }, uP: { value: new THREE.Vector4(a.size, a.fall, a.drift, a.alpha) }, uH: { value: 600 }, uGlow: { value: a.glow || 0 } },
    vertexShader: `attribute float aS; uniform float uTime, uH, uGlow; uniform vec4 uP; varying float vA;
void main(){ vec3 q = position; q.y -= uTime * uP.y * (.7 + aS * .6); q.x += uTime * uP.z * (.6 + aS * .8) + sin(uTime * .8 + aS * 40.) * .8; q.z += sin(uTime * .6 + aS * 70.) * 1.1;
  q = cameraPosition + mod(q - cameraPosition, ${box}.) - ${box / 2}.;
  vec4 v = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * v; float d = max(-v.z, .1);
  gl_PointSize = clamp(uP.x * (.6 + aS * .8) * uH * projectionMatrix[1][1] / d, 1., 40.); vA = uP.w * smoothstep(23., 12., d) * smoothstep(.3, 1.6, d) * (uGlow > .5 ? pow(.5 + .5 * sin(uTime * (1. + aS * 2.) + aS * 90.), 3.) : 1.); }`,
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(uC, vA * smoothstep(1., .3, r)); }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; m.userData.disposable = true; return o;
}
/* ---------------------------------------------------------------- V3: marks of the tracks: one strip of 2400 pieces, the oldest is used again */
export class TrackMarks {
  constructor(scene, groundAt) {
    const N = this.N = 2400; this.i = 0; this.groundAt = groundAt;
    this.pos = new Float32Array(N * 12); this.uv = new Float32Array(N * 8); this.born = new Float32Array(N * 4).fill(-1e4);
    const g = new THREE.BufferGeometry(), idx = new Uint16Array(N * 6);
    for (let k = 0; k < N; k++) { idx.set([0, 1, 2, 2, 1, 3].map(v => v + k * 4), k * 6); this.uv.set([0, 0, 1, 0, 0, 1, 1, 1], k * 8); }
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setAttribute('position', this.aP = new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); g.setAttribute('aB', this.aB = new THREE.BufferAttribute(this.born, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uTime: U.uTime, uC: { value: new THREE.Vector4(.2, .15, .09, .5) } },
      vertexShader: 'attribute float aB; uniform float uTime; varying vec2 vUv; varying float vA; void main(){ vUv = uv; vec4 v = modelViewMatrix * vec4(position, 1.); vA = smoothstep(55., 25., uTime - aB) * smoothstep(130., 60., -v.z); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'uniform vec4 uC; varying vec2 vUv; varying float vA; void main(){ float t = smoothstep(.28, .4, abs(fract(vUv.y * 3.) - .5)); float e = smoothstep(0., .14, vUv.x) * smoothstep(1., .86, vUv.x); gl_FragColor = vec4(uC.rgb, uC.a * vA * e * (.55 + .45 * t)); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  clear() { this.born.fill(-1e4); this.aB.needsUpdate = true; }
  // a piece from (x0, z0) to (x1, z1), w wide
  add(x0, z0, x1, z1, w) {
    const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l * w / 2, nz = (x1 - x0) / l * w / 2, k = this.i, o = k * 12; this.i = (k + 1) % this.N;
    [[x0 - nx, z0 - nz], [x0 + nx, z0 + nz], [x1 - nx, z1 - nz], [x1 + nx, z1 + nz]].forEach(([x, z], j) => { this.pos[o + j * 3] = x; this.pos[o + j * 3 + 1] = this.groundAt(x, z) + .045; this.pos[o + j * 3 + 2] = z; });
    this.born.fill(U.uTime.value, k * 4, k * 4 + 4);
    for (const [a, s] of [[this.aP, 12], [this.aB, 4]]) { a.addUpdateRange?.(k * s, s); a.needsUpdate = true; }
  }
}
