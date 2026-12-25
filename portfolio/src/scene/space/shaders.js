import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, Vector3, Vector4 } from "three";
import { random } from "./random.js";

// Empat derau halus yang bisa diulang tanpa sambungan, disimpan di satu tekstur supaya murah dibaca.
let noise;
export function noiseTexture() {
  if (noise) return noise;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let channel = 0; channel < 4; channel += 1) {
    const next = random(91 + channel * 17);
    const total = new Float32Array(size * size);
    let weight = 0;
    for (const [cells, strength] of [[8, 1], [16, 0.55], [32, 0.3], [64, 0.16]]) {
      const grid = Float32Array.from({ length: cells * cells }, next);
      weight += strength;
      for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
        const gx = (x / size) * cells; const gy = (y / size) * cells;
        const ix = Math.floor(gx); const iy = Math.floor(gy);
        const fx = (gx - ix) ** 2 * (3 - 2 * (gx - ix)); const fy = (gy - iy) ** 2 * (3 - 2 * (gy - iy));
        const at = (a, b) => grid[((iy + b) % cells) * cells + ((ix + a) % cells)];
        total[y * size + x] += strength * ((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy);
      }
    }
    for (let i = 0; i < total.length; i += 1) data[i * 4 + channel] = Math.min(255, Math.max(0, ((total[i] / weight - 0.5) * 1.7 + 0.5) * 255));
  }
  noise = new DataTexture(data, size, size, RGBAFormat);
  noise.wrapS = RepeatWrapping;
  noise.wrapT = RepeatWrapping;
  noise.magFilter = LinearFilter;
  noise.minFilter = LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}

export const FINISH = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor.rgb += (hash21(gl_FragCoord.xy) - 0.5) / 150.0;
`;

export const COMMON = /* glsl */ `
uniform sampler2D u_noise;
uniform float u_time;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec4 tex(vec2 p, float lod) { return textureLod(u_noise, p, lod); }
`;

/*
 * Permukaan planet. `m` = titik di bola satuan yang sudah ikut berputar. Tekstur dibungkus mengelilingi sumbu x
 * dengan kelipatan bulat, jadi tidak ada garis sambungan.
 * KIND: 0 bumi, 1 kopi, 2 bulan, 3 planet ungu, 4 merah berbatu, 5 hijau.
 */
export const SURFACE = /* glsl */ `
uniform vec3 u_pA, u_pB, u_pC;
struct Ground { vec3 color; float cloud; float water; float lights; float bump; };
vec2 wrap(vec3 m, float k) { return vec2(atan(m.y, m.z) / 6.28318, m.x / 6.28318) * k; }

float craters(vec2 p, float lod) {
  float h = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = i == 0 ? 9.0 : i == 1 ? 21.0 : 46.0;
    vec2 q = p * k;
    vec2 cell = floor(q);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = cell + vec2(x, y);
      vec2 w = vec2(mod(c.x, k), c.y);
      float seed = hash21(w + float(i) * 9.7);
      if (seed < 0.45) continue;
      vec2 at = c + 0.25 + 0.5 * vec2(hash21(w + 3.1), hash21(w + 8.3));
      float r = length(q - at) / (0.14 + 0.3 * hash21(w + 5.7));
      h += (smoothstep(1.0, 0.72, r) * -0.75 + smoothstep(0.32, 0.0, abs(r - 1.04)) * 0.5) / float(i + 1);
    }
  }
  return h;
}

Ground ground(vec3 m, float lod) {
  Ground g = Ground(vec3(0.0), 0.0, 0.0, 0.0, 0.0);
#if KIND == 0
  float a = tex(wrap(m, 2.0) + 0.17, lod).r * 0.62 + tex(wrap(m, 7.0), lod).g * 0.28 + tex(wrap(m, 23.0), lod + 1.0).b * 0.14;
  float land = smoothstep(0.52, 0.56, a);
  float dry = tex(wrap(m, 5.0) + 0.4, lod).b;
  vec3 soil = mix(vec3(0.05, 0.14, 0.05), vec3(0.3, 0.21, 0.1), smoothstep(0.42, 0.7, dry));
  vec3 sea = mix(vec3(0.006, 0.035, 0.11), vec3(0.015, 0.14, 0.2), smoothstep(0.4, 0.53, a));
  g.color = mix(sea, soil, land);
  g.water = 1.0 - land;
  vec2 drift = vec2(0.0, u_time * 0.0004);
  float c = tex(wrap(m, 3.0) + drift + 0.6, lod).g * 0.5 + tex(wrap(m, 9.0) + drift * 2.0 + tex(wrap(m, 3.0), lod).rb * 0.12, lod).r * 0.36 + tex(wrap(m, 31.0), lod + 0.5).b * 0.2;
  g.cloud = smoothstep(0.52, 0.8, c);
  float town = tex(wrap(m, 11.0) + 0.3, lod).a;
  float spark = tex(wrap(m, 173.0), lod).r * tex(wrap(m, 257.0), lod).g;
  float road = smoothstep(0.045, 0.0, abs(tex(wrap(m, 41.0), lod).b - 0.5));
  g.lights = land * smoothstep(0.44, 0.76, town) * (smoothstep(0.26, 0.5, spark) * 0.9 + road * 0.35 * smoothstep(0.5, 0.8, town)) + land * smoothstep(0.58, 0.9, town) * 0.1;
#elif KIND == 1 || KIND == 3
  // Pita awan yang dipilin, seperti susu dituang ke kopi.
  vec2 p = vec2(atan(m.x, m.z) / 6.28318, m.y * 0.5);
  float bend = tex(p * vec2(2.0, 2.4) + vec2(u_time * 0.0012, 0.0), lod).r - 0.5;
  float swirl = tex(p * vec2(5.0, 7.0) + vec2(-u_time * 0.0018, bend * 0.5), lod).g - 0.5;
  float y = m.y + bend * 0.16 + swirl * 0.07;
  float band = tex(vec2(0.31, y * 0.62), 0.0).b * 0.6 + tex(vec2(p.x * 4.0 + y * 1.4, y * 3.4), lod).r * 0.4;
  g.color = mix(u_pA, u_pB, smoothstep(0.32, 0.56, band));
  g.color = mix(g.color, u_pC, smoothstep(0.56, 0.74, band + swirl * 0.35));
  float fine = tex(p * vec2(17.0, 26.0) + swirl, lod).b;
  g.color *= 0.82 + 0.36 * fine;
#else
  vec2 p = wrap(m, 1.0);
  float a = tex(p * 3.0 + 0.2, lod).r;
  float b = tex(p * 11.0, lod).g;
  g.bump = craters(p, lod);
  g.color = mix(u_pA, u_pB, smoothstep(0.3, 0.7, a)) * (0.72 + 0.5 * b) * (1.0 + 0.5 * g.bump);
  g.color = mix(g.color, u_pC, smoothstep(0.6, 0.85, b * 0.6 + a * 0.5) * 0.6);
#endif
  return g;
}
`;

/* Bintang, nebula, matahari, planet, dan atmosfernya: satu fungsi, satu kali gambar selebar layar. */
export const SKY = `${COMMON}${SURFACE}` + /* glsl */ `
uniform vec3 u_deep, u_nebA, u_nebB, u_sunDir, u_sunCol, u_air, u_dusk;
uniform vec4 u_planet;
uniform float u_sunSize, u_sunUp, u_stars, u_spin, u_glow, u_haze;

vec3 starfield(vec2 p, float cells, float size, float keep) {
  vec2 q = p * cells;
  vec2 cell = floor(q);
  float seed = hash21(cell);
  vec2 at = vec2(hash21(cell + 7.1), hash21(cell + 3.7)) * 0.7 + 0.15;
  float r = length(fract(q) - at);
  float twinkle = 0.7 + 0.3 * sin(u_time * (0.8 + seed * 2.6) + seed * 60.0);
  vec3 tint = mix(vec3(1.0, 0.78, 0.6), vec3(0.68, 0.82, 1.0), hash21(cell + 1.9));
  float body = smoothstep(size, 0.0, r) + pow(max(1.0 - r * 2.6, 0.0), 6.0) * 0.2;
  return tint * step(keep, seed) * body * twinkle * (0.35 + 1.3 * seed * seed);
}

vec3 space(vec3 d) {
  vec2 p = vec2(atan(d.x, -d.z), d.y);
  vec2 q = p * 0.16 + vec2(0.31, 0.12);
  vec2 warp = tex(q * 1.3 + u_time * 0.0004, 0.0).rg - 0.5;
  float n = tex(q + warp * 0.22, 0.0).b * 0.55 + tex(q * 2.7 + warp * 0.4, 0.0).r * 0.3 + tex(q * 7.0, 0.0).g * 0.15;
  float m = tex(q * 0.8 + 0.5 - warp * 0.2, 0.0).a;
  float dust = tex(q * 2.1 + warp * 0.6 + 0.7, 0.0).g;
  vec3 c = u_deep;
  c += u_nebA * smoothstep(0.42, 0.86, n) * (0.35 + 0.9 * m);
  c += u_nebB * smoothstep(0.52, 0.9, n * 0.6 + m * 0.5) * 0.9;
  c *= 1.0 - 0.6 * smoothstep(0.52, 0.8, dust) * smoothstep(0.35, 0.6, n);
  c += (starfield(p, 46.0, 0.05, 0.55) + starfield(p + 3.3, 17.0, 0.034, 0.72) * 1.7) * u_stars * (0.6 + 0.6 * m);
  return c;
}

vec3 planetLight(vec3 n, vec3 d, vec3 m, float lod) {
  Ground g = ground(m, lod);
  float sun = dot(n, u_sunDir) + g.bump * 0.16;
  float day = smoothstep(-0.05, 0.34, sun);
  float dusk = smoothstep(-0.16, 0.03, sun) * smoothstep(0.34, 0.04, sun);
  vec3 warm = mix(u_sunCol, u_dusk, dusk * 0.85);
  vec3 c = g.color * warm * day * 1.25;
  c += vec3(0.95, 0.97, 1.0) * g.cloud * warm * (day * 0.8 + dusk * 0.4) - c * g.cloud * 0.8 * day;
  c += g.color * (u_nebA * 0.25 + u_deep * 1.2);
  vec3 h = normalize(u_sunDir - d);
  c += warm * g.water * (1.0 - g.cloud) * pow(max(dot(n, h), 0.0), 90.0) * 1.7 * smoothstep(-0.02, 0.1, sun);
  c += vec3(1.0, 0.56, 0.2) * g.lights * (1.0 - g.cloud * 0.75) * smoothstep(0.08, -0.14, sun) * 1.9;
  float edge = pow(1.0 - max(dot(n, -d), 0.0), 3.2);
  c = mix(c, u_air * (0.05 + day * 1.05) + u_dusk * dusk * 0.75, edge * u_haze);
  return c;
}

vec3 landscape(vec3 o, vec3 d) {
  vec3 c = space(d);
  float s = dot(d, u_sunDir);
  float disc = smoothstep(u_sunSize - 0.00012, u_sunSize + 0.00008, s);
  c = mix(c, vec3(2.6, 2.3, 1.8), disc);

  vec3 oc = o - u_planet.xyz;
  float b = dot(oc, d);
  float q = dot(oc, oc);
  float R = u_planet.w;
  float disc2 = b * b - q + R * R;
  vec3 back = c;
#ifdef RING
  vec3 axis = normalize(vec3(0.36, 1.0, 0.42));
  float rt = -dot(oc, axis) / dot(d, axis);
  vec3 rp = oc + d * rt;
  float rr = length(rp) / R;
  float ringA = smoothstep(1.32, 1.38, rr) * smoothstep(2.3, 2.2, rr) * (0.25 + 0.95 * tex(vec2(rr * 1.7, 0.4), 0.0).r) * (1.0 - 0.85 * smoothstep(0.03, 0.0, abs(rr - 1.86)));
  ringA *= step(0.0, rt);
  float shade = dot(rp, u_sunDir) < 0.0 && length(cross(rp, u_sunDir)) < R ? 0.12 : 1.0;
  vec3 ringC = mix(u_pB, u_pC, tex(vec2(rr * 2.9, 0.8), 0.0).g) * u_sunCol * 0.95 * shade;
#endif
  if (b < 0.0) {
    if (disc2 > 0.0) {
      float t = -b - sqrt(disc2);
      vec3 n = (oc + d * t) / R;
      float cs = cos(u_spin), sn = sin(u_spin);
#if KIND == 1 || KIND == 3
      vec3 m = vec3(n.x * 0.94 + n.y * 0.342, n.y * 0.94 - n.x * 0.342, n.z);
      m = vec3(m.x * cs - m.z * sn, m.y, m.x * sn + m.z * cs);
#else
      vec3 m = vec3(n.x, n.y * cs - n.z * sn, n.y * sn + n.z * cs);
#endif
      float grazing = max(dot(n, -d), 0.04);
      float lod = clamp(log2(0.42 / grazing) + LOD, 0.0, 6.0);
      c = planetLight(n, d, m, lod);
      float soft = smoothstep(0.0, 0.0016 * R * R, disc2);
      c = mix(back, c, soft);
#ifdef RING
      if (rt > 0.0 && rt < t) c = mix(c, ringC, ringA);
#endif
    }
#ifdef RING
    else c = mix(c, ringC, ringA);
#endif
    // Atmosfer: kulit tipis yang menyala di sisi matahari.
    float h = sqrt(max(q - b * b, 0.0)) - R;
    vec3 near = normalize(oc - d * b);
    float lit = smoothstep(-0.34, 0.34, dot(near, u_sunDir));
    float hot = pow(max(s, 0.0), 14.0);
    float shell = h > 0.0 ? exp(-h / (R * 0.011)) * 0.95 + exp(-h / (R * 0.045)) * 0.3 : exp(h / (R * 0.02)) * 0.5;
    vec3 air = mix(u_air, u_dusk, clamp(hot * 1.3 + (1.0 - lit) * 0.35, 0.0, 1.0));
    c += air * shell * u_haze * (0.06 + lit * (0.55 + hot * 2.4) * (0.35 + 0.65 * u_glow));
  }
#ifdef RING
  else c = mix(c, ringC, ringA);
#endif

  // Silau matahari: melebar tipis seperti lensa film.
  vec3 side = normalize(cross(u_sunDir, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(side, u_sunDir);
  vec2 f = vec2(dot(d, side), dot(d, up));
  float r = length(f);
  float a = atan(f.y, f.x);
  float front = step(0.0, s);
  vec3 flare = vec3(1.0, 0.62, 0.3) * (0.020 / (r + 0.03)) * exp(-r * 2.6)
    + vec3(1.0, 0.8, 0.55) * exp(-abs(f.y) * 210.0) * exp(-abs(f.x) * 3.4) * 0.5
    + vec3(1.0, 0.72, 0.4) * pow(0.5 + 0.5 * cos(a * 6.0 + 0.4), 30.0) * exp(-r * 11.0) * 0.5
    + vec3(1.0, 0.44, 0.24) * exp(-r * 5.2) * 0.26;
  c += flare * front * u_sunUp * u_glow;
  return c;
}
`;

const linear = ([hex, power = 1]) => new Color(hex).multiplyScalar(power);
export function skyUniforms(look) {
  const colors = {
    deep: ["#0b0620"], nebA: ["#5a2a8c", 0.35], nebB: ["#d2527a", 0.2], sunCol: ["#fff0da", 1.5], air: ["#4a9dff", 1], dusk: ["#ff7a35", 1.5],
    pA: ["#3b1c10"], pB: ["#a5673a"], pC: ["#f3dcb9"], ...look,
  };
  return {
    ...Object.fromEntries(["deep", "nebA", "nebB", "sunCol", "air", "dusk", "pA", "pB", "pC"].map((name) => [`u_${name}`, { value: linear(colors[name]) }])),
    u_noise: { value: noiseTexture() }, u_time: { value: 0 },
    u_sunDir: { value: new Vector3(0.3, 0.4, -1).normalize() }, u_sunSize: { value: 0.99962 }, u_sunUp: { value: 0 },
    u_planet: { value: new Vector4(0, -400, -100, 1) }, u_spin: { value: look.spin ?? 0 }, u_stars: { value: look.stars ?? 1 },
    u_glow: { value: look.glow ?? 1 }, u_haze: { value: look.haze ?? 1 },
  };
}
