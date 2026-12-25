import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from "three";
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

/* Langit, gunung, dan lautan awan dalam satu fungsi, supaya air sawah memantulkan pemandangan yang sama. */
export const SKY = /* glsl */ `
uniform vec3 u_zenith, u_mid, u_horizon, u_glow, u_cloudLit, u_cloudDark, u_key, u_sky, u_ground, u_fog;
uniform vec3 u_sunDir, u_moonDir, u_keyDir;
uniform float u_stars, u_time;
uniform sampler2D u_noise;

float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

vec3 gradient(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(u_horizon, u_mid, smoothstep(0.0, 0.2, h));
  c = mix(c, u_zenith, smoothstep(0.1, 0.62, h));
  float s = max(dot(d, u_sunDir), 0.0);
  return c + u_glow * (pow(s, 5.0) * 0.22 + pow(s, 32.0) * 0.34 + pow(s, 260.0) * 0.5);
}

float volcano(float a, float centre, float width, float peak, float rough) {
  float d = abs(a - centre) / width;
  float h = peak * pow(max(1.0 - d, 0.0), 1.75);
  float crater = peak * (0.9 + 0.05 * sin(a * 90.0));
  return min(h, crater) + (texture2D(u_noise, vec2(a * 1.4, centre)).g - 0.5) * rough * smoothstep(0.0, 0.3, h / peak);
}

vec3 mountains(vec3 c, vec3 d) {
  float a = atan(d.x, -d.z);
  float e = d.y / max(length(d.xz), 0.001);
  float px = 0.0016;
  float sunSide = 0.5 + 0.5 * dot(normalize(vec2(sin(a), -cos(a))), normalize(u_sunDir.xz + 0.0001));
  vec3 rock = mix(u_ground, u_sky, 0.42) * 0.62;

  // Puncak jauh di kiri, gunung utama di kanan, lalu dua lapis bukit.
  float h1 = volcano(a, -0.5, 0.46, 0.13, 0.02);
  float h2 = volcano(a, 0.36, 0.62, 0.215, 0.014);
  float h3 = 0.018 + 0.05 * texture2D(u_noise, vec2(a * 0.42 + 0.3, 0.37)).r;
  float h4 = -0.012 + 0.05 * texture2D(u_noise, vec2(a * 0.62 + 0.7, 0.77)).b;
  float gully = texture2D(u_noise, vec2(a * 3.2 + e * 0.9, e * 1.1)).b - texture2D(u_noise, vec2(a * 3.2 + e * 0.9 + 0.02, e * 1.1)).b;

  vec3 far = mix(rock, u_fog, 0.6);
  c = mix(c, mix(far, u_fog, smoothstep(0.1, -0.01, e) * 0.75), smoothstep(px, -px, e - h1));
  vec3 main = mix(rock * (1.0 + gully * 1.6) + u_key * max(gully, 0.0) * 0.1, u_fog, 0.24);
  c = mix(c, mix(main, u_fog, smoothstep(0.13, 0.0, e) * 0.85), smoothstep(px, -px, e - h2));
  vec3 hill = mix(rock * 0.8, u_fog, 0.42);
  c = mix(c, mix(hill, u_fog, smoothstep(0.055, 0.0, e) * 0.8), smoothstep(px, -px, e - h3));
  vec3 near = mix(rock * 0.62, u_fog, 0.26);
  c = mix(c, mix(near, u_fog, smoothstep(0.03, -0.03, e) * 0.85), smoothstep(px, -px, e - h4));
  return c + u_glow * sunSide * sunSide * smoothstep(0.14, 0.0, abs(e)) * 0.05;
}

vec3 landscape(vec3 d, float detail) {
  vec3 c = gradient(d);

  if (detail > 0.5) {
    vec2 grid = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))) * 62.0;
    vec2 cell = floor(grid);
    float seed = hash21(cell);
    vec2 spot = vec2(hash21(cell + 7.1), hash21(cell + 3.7)) * 0.7 + 0.15;
    float dist = length(fract(grid) - spot);
    float twinkle = 0.65 + 0.35 * sin(u_time * (1.0 + seed * 3.0) + seed * 60.0);
    c += vec3(0.85, 0.92, 1.0) * u_stars * twinkle * step(0.62, seed) * smoothstep(0.02 + 0.055 * seed * seed, 0.0, dist) * smoothstep(0.04, 0.3, d.y) * 1.6;
    float m = dot(d, u_moonDir);
    float disc = smoothstep(0.99925, 0.9994, m);
    float face = 0.86 + 0.3 * (texture2D(u_noise, d.xy * 5.0).r - 0.5);
    c = mix(c, vec3(1.0, 0.97, 0.88) * face * 1.05, disc * smoothstep(0.5, 0.95, u_stars));
    c += vec3(0.4, 0.52, 0.9) * (pow(max(m, 0.0), 220.0) * 0.32 + pow(max(m, 0.0), 24.0) * 0.1) * u_stars;
  }
  float s = dot(d, u_sunDir);
  c = mix(c, vec3(1.7, 1.5, 1.15) * mix(vec3(1.0), u_key / max(max(u_key.r, u_key.g), 0.001), 0.55), smoothstep(0.99795, 0.99825, s) * smoothstep(-0.1, 0.02, u_sunDir.y));

  // Awan tinggi: sisi yang menghadap matahari lebih terang.
  vec2 p = d.xz / (max(d.y, 0.0) + 0.16) * 0.085 + vec2(u_time * 0.0011, 0.13);
  vec2 stretch = vec2(1.0, 1.9);
  float n = texture2D(u_noise, p * stretch).r * 0.58 + texture2D(u_noise, p * stretch * 2.7 + 0.31).g * 0.3 + texture2D(u_noise, p * stretch * 6.3).b * 0.14;
  float toSun = texture2D(u_noise, (p + u_sunDir.xz * 0.02) * stretch).r * 0.58 + texture2D(u_noise, (p + u_sunDir.xz * 0.02) * stretch * 2.7 + 0.31).g * 0.3 + 0.07;
  float cover = smoothstep(0.5, 0.76, n) * smoothstep(0.03, 0.17, d.y);
  float lit = clamp((n - toSun) * 3.2 + 0.52 + 0.3 * pow(max(s, 0.0), 6.0), 0.0, 1.0);
  c = mix(c, mix(u_cloudDark, u_cloudLit, lit), cover * 0.78);

  c = mountains(c, d);

  // Lautan awan di lembah.
  float low = smoothstep(0.012, -0.03, d.y);
  if (low > 0.0) {
    vec2 q = d.xz / max(-d.y + 0.03, 0.02) * 0.035;
    float w = texture2D(u_noise, q + u_time * 0.0016).r * 0.6 + texture2D(u_noise, q * 2.6 - u_time * 0.0012).g * 0.4;
    float w2 = texture2D(u_noise, q + u_sunDir.xz * 0.03 + u_time * 0.0016).r * 0.6 + 0.2;
    vec3 sea = mix(mix(u_fog, u_cloudDark, 0.34), u_cloudLit, clamp((w - w2) * 2.6 + 0.55, 0.0, 1.0));
    sea += u_glow * pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(u_sunDir.x, 0.0, u_sunDir.z))), 0.0), 24.0) * 0.22;
    c = mix(c, mix(u_fog, sea, smoothstep(0.0, -0.06, d.y)), low * smoothstep(0.1, 0.52, w + low * 0.35));
  }
  return c;
}
`;

export const LIGHT = /* glsl */ `
uniform vec3 u_lampPos;
uniform float u_lamp;
vec3 shade(vec3 albedo, vec3 n, vec3 p) {
  vec3 light = mix(u_ground, u_sky, n.y * 0.5 + 0.5) + u_key * max(dot(n, u_keyDir), 0.0) * 0.62;
  vec3 toLamp = u_lampPos - p;
  float r = dot(toLamp, toLamp);
  light += vec3(1.0, 0.56, 0.2) * u_lamp * (0.35 + 0.65 * max(dot(n, normalize(toLamp)), 0.0)) * 5.0 / (1.6 + r);
  return albedo * light;
}
vec3 haze(vec3 c, vec3 p) {
  vec3 ray = p - cameraPosition;
  float far = length(ray);
  vec3 d = ray / far;
  float amount = 1.0 - exp(-max(far - 14.0, 0.0) * 0.0095);
  amount = max(amount, smoothstep(-6.5, -14.0, p.y));
  vec3 air = u_fog + u_glow * pow(max(dot(d, u_sunDir), 0.0), 8.0) * 0.22;
  return mix(c, air, clamp(amount, 0.0, 1.0));
}
`;

export const FINISH = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor.rgb += (hash21(gl_FragCoord.xy) - 0.5) / 160.0;
`;

// Angin, dan rumput yang menyibak di sekitar kursor.
export const WIND = /* glsl */ `
uniform vec4 u_hand;
uniform float u_gust;
vec2 wind(vec3 root, float phase) {
  float wave = sin(u_time * 1.25 + root.x * 0.34 + root.z * 0.22) * 0.6 + sin(u_time * 2.3 + root.x * 0.9 + phase * 6.0) * 0.28;
  vec2 push = vec2(0.13, 0.04) * (0.7 + wave) * (1.0 + u_gust * 2.2);
  vec2 away = root.xz - u_hand.xz;
  float near = exp(-dot(away, away) * 0.32) * u_hand.w;
  return push + normalize(away + 0.001) * near * 0.85;
}
`;
