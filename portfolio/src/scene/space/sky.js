import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Matrix3, Matrix4, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector2, Vector3,
} from "three";
import { clamp } from "../shared.js";
import { BIG, once, photo } from "./files.js";
import { noiseTexture } from "./noise.js";

/*
 * Langit malam sungguhan: foto Bima Sakti dan 9.000 bintang dari katalog, digambar tajam di ukuran layar apa pun.
 * Bintang difoto dengan lensa sedikit lebih lebar dari adegannya supaya pitanya terlihat utuh.
 */
const DEG = Math.PI / 180;
export const SKY_WIDE = 1.8;
const celestial = (ra, dec) => new Vector3(Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG));

export const skyUniforms = () => ({
  u_right: { value: new Vector3(1, 0, 0) }, u_up: { value: new Vector3(0, 1, 0) }, u_fwd: { value: new Vector3(0, 0, -1) },
  u_tan: { value: new Vector2(1, 1) }, u_wide: { value: new Vector2(1, 1) }, u_sky: { value: new Matrix3() },
  u_stars: { value: 1 }, u_pixel: { value: 1 }, u_time: { value: 0 }, u_milky: { value: null }, u_noise: { value: noiseTexture() },
});

export const MILKY = /* glsl */ `
vec3 milkyway(vec2 ndc) {
  vec3 s = u_sky * normalize(u_fwd + u_right * ndc.x * u_wide.x + u_up * ndc.y * u_wide.y);
  float lod = smoothstep(0.55, 0.95, abs(s.z)) * 6.0; // di kutub petanya bergaris memusat, jadi dihaluskan
  vec3 c = textureLod(u_milky, vec2(0.5 - atan(s.y, s.x) / 6.2831853, asin(clamp(s.z, -1.0, 1.0)) / 3.14159265 + 0.5), lod).rgb;
  return c * c * 0.8;
}`;
export const TONE = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 develop(vec3 c) { return pow(film(c * 0.92), vec3(1.0 / 2.2)) + (hash(gl_FragCoord.yx * 0.0171) - 0.5) * 0.014; }`;

// Memutar bola langit supaya pusat Bima Sakti jatuh di titik (x, y) pada layar, dengan pitanya miring `slant` derajat.
export function hangSky({ u_fwd, u_right, u_up, u_wide, u_sky }, [x, y, slant]) {
  const toward = u_fwd.value.clone().addScaledVector(u_right.value, (x * 2 - 1) * u_wide.value.x).addScaledVector(u_up.value, (1 - y * 2) * u_wide.value.y).normalize();
  const along = u_right.value.clone().multiplyScalar(Math.cos(slant * DEG)).addScaledVector(u_up.value, Math.sin(slant * DEG));
  along.addScaledVector(toward, -along.dot(toward)).normalize();
  const world = new Matrix3().setFromMatrix4(new Matrix4().makeBasis(toward, along, toward.clone().cross(along)));
  const core = celestial(266.4, -28.94);
  const pole = celestial(192.86, 27.13);
  const galaxy = new Matrix3().setFromMatrix4(new Matrix4().makeBasis(core, pole.clone().cross(core).normalize(), pole));
  u_sky.value.copy(galaxy.multiply(world.transpose()));
}

export const pixelSize = (height) => Math.min(window.devicePixelRatio || 1, 2) * clamp(height / 900, 0.8, 1.4);
export const loadMilky = () => photo(BIG ? "bimasakti" : "bimasakti-1536");

/*
 * `mask` adalah potongan GLSL yang mengembalikan terang bintang di titik layar `at`; dipakai untuk menutupnya dengan Bumi atau cakrawala.
 * Digambar di kedalaman terjauh, jadi benda di depannya selalu menutupi.
 */
export async function starPoints(uniforms, { head = "", place = "", mask = "1.0" } = {}) {
  const buffer = await once("bintang", () => fetch("/langit/bintang.bin").then((answer) => answer.arrayBuffer()));
  const raw = new Int16Array(buffer);
  const count = raw.length / 6;
  const position = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) for (let k = 0; k < 3; k += 1) { position[i * 3 + k] = raw[i * 6 + k] / 32767; tint[i * 3 + k] = raw[i * 6 + 3 + k] / 32767; }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("tint", new BufferAttribute(tint, 3));
  const points = new Points(geometry, new ShaderMaterial({
    uniforms, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec3 tint;
      uniform vec3 u_right, u_up, u_fwd;
      uniform vec2 u_tan, u_wide; uniform float u_pixel, u_stars; uniform mat3 u_sky;
      ${head}
      varying vec3 v_tint;
      void main() {
        vec3 d = normalize(position) * u_sky;
        float ahead = dot(d, u_fwd);
        vec2 at = vec2(dot(d, u_right) / u_wide.x, dot(d, u_up) / u_wide.y) / max(ahead, 0.01);
        vec3 ray = normalize(u_fwd + u_right * at.x * u_tan.x + u_up * at.y * u_tan.y);
        ${place}
        vec3 c = tint * tint * 40.0;
        float power = max(c.r, max(c.g, c.b));
        gl_Position = ahead > 0.05 ? vec4(at, 0.9999, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = clamp(0.9 + pow(power, 0.42) * 0.62, 1.0, 3.6) * u_pixel + 1.0;
        v_tint = c / power * clamp(pow(power, 0.55) * 0.55, 0.12, 1.0) * u_stars * (${mask});
      }`,
    fragmentShader: "varying vec3 v_tint; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(v_tint * pow(max(0.0, 1.0 - d), 1.6) * 1.5, 1.0); }",
  }));
  points.frustumCulled = false;
  points.renderOrder = -8;
  return points;
}

/* Langit polos untuk adegan berkamera biasa. `extra` menambah potongan shader, misalnya cermin air. */
export class Sky {
  constructor(scene, { milky = [0.3, 0.3, 60], band = 1, stars = 1, uniforms = {}, head = "", paint = "vec3 c = milkyway(v_ndc) * u_stars * u_band;", points = {} } = {}) {
    this.milky = milky;
    this.uniforms = { ...skyUniforms(), u_band: { value: band }, ...uniforms };
    this.uniforms.u_stars.value = stars;
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: this.uniforms, depthWrite: false, depthTest: false, toneMapped: false,
      vertexShader: "varying vec2 v_ndc; void main() { v_ndc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `precision highp float; varying vec2 v_ndc;
        uniform vec3 u_right, u_up, u_fwd; uniform vec2 u_tan, u_wide; uniform mat3 u_sky; uniform float u_stars, u_time, u_band; uniform sampler2D u_milky, u_noise;
        ${MILKY}${TONE}${head}
        void main() { ${paint} gl_FragColor = vec4(develop(c), 1.0); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    scene.add(this.mesh);
    this.ready = Promise.all([
      loadMilky().then((texture) => { this.uniforms.u_milky.value = texture; }),
      starPoints(this.uniforms, points).then((mesh) => { this.points = mesh; scene.add(mesh); }),
    ]);
  }

  // `field` = tinggi pandang langit dalam derajat; tidak harus sama dengan kamera adegannya.
  resize(width, height, field = 40) {
    const tan = Math.tan((field * DEG) / 2);
    this.uniforms.u_tan.value.set((tan * width) / height, tan);
    this.uniforms.u_wide.value.copy(this.uniforms.u_tan.value).multiplyScalar(SKY_WIDE);
    this.uniforms.u_pixel.value = pixelSize(height);
    this.hung = false;
  }

  look(quaternion) {
    const { u_right, u_up, u_fwd } = this.uniforms;
    u_right.value.set(1, 0, 0).applyQuaternion(quaternion);
    u_up.value.set(0, 1, 0).applyQuaternion(quaternion);
    u_fwd.value.set(0, 0, -1).applyQuaternion(quaternion);
    if (!this.hung) { this.hung = true; hangSky(this.uniforms, this.milky); }
  }

  dispose() {
    for (const object of [this.mesh, this.points]) { object?.geometry.dispose(); object?.material.dispose(); }
  }
}
