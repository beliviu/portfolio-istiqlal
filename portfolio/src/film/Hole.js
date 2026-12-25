import {
  Camera, ClampToEdgeWrapping, FramebufferTexture, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
} from "three";
import { noiseTexture } from "../scene/space/shaders.js";

/*
 * Pindah halaman lewat lubang hitam. Lintasan cahaya di sekitarnya dihitung sekali saja dan disimpan sebagai peta:
 * untuk tiap titik di layar, di mana cahayanya menembus piringan gas. Saat pindah, layar tinggal membaca peta itu.
 * Satuan panjang = jari-jari horizon lubang hitamnya.
 */
const REACH = { x: 12.5, low: -6, high: 9.5 };
const MAP = { width: 512, height: 640, strips: 16 };
const VERTEX = "varying vec2 v_uv; void main() { v_uv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

const TRACE = /* glsl */ `
precision highp float;
varying vec2 v_uv;
void main() {
  vec2 q = vec2(v_uv.x * ${REACH.x}, mix(${REACH.low}.0, ${REACH.high}, v_uv.y));
  const float tilt = 0.165, far = 22.0;
  vec3 back = vec3(0.0, sin(tilt), cos(tilt));
  vec3 up = vec3(0.0, cos(tilt), -sin(tilt));
  vec3 p = back * far;
  vec3 v = normalize(-back * far + vec3(1.0, 0.0, 0.0) * q.x + up * q.y);
  vec3 spin = cross(p, v);
  float h2 = dot(spin, spin);
  vec2 hit[2];
  hit[0] = vec2(0.0); hit[1] = vec2(0.0);
  int found = 0;
  bool caught = false;
  for (int i = 0; i < 420; i++) {
    float r = length(p);
    float dt = clamp(0.032 * r, 0.02, 0.9);
    v += -1.5 * h2 * p / pow(r, 5.0) * dt;
    vec3 next = p + v * dt;
    if (p.y * next.y < 0.0 && found < 2) {
      vec3 c = mix(p, next, p.y / (p.y - next.y));
      hit[found] = c.xz / dot(c.xz, c.xz); // dibalik supaya "tidak kena" = 0 dan nilainya menyambung mulus
      found++;
    }
    p = next;
    if (r < 1.0) { caught = true; break; }
    if (r > 24.0 && dot(p, v) > 0.0) break;
  }
  if (caught && found < 1) hit[0] = vec2(0.9, 0.0);
  gl_FragColor = vec4(hit[0], hit[1]);
}`;

const COMPOSE = /* glsl */ `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_page, u_map, u_noise;
uniform float u_t, u_time, u_aspect;
const float TAU = 6.2831853;

float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
vec3 page(vec2 p) {
  vec2 uv = p / vec2(u_aspect, 1.0) + 0.5;
  uv = abs(uv); uv = 1.0 - abs(1.0 - uv); // di luar layar dicerminkan
  return texture2D(u_page, clamp(uv, 0.001, 0.999)).rgb;
}
vec4 gas(vec2 hit) {
  float k = length(hit);
  if (k < 0.08 || k > 0.42) return vec4(0.0);
  float r = 1.0 / k;
  float angle = atan(hit.y, hit.x);
  float turn = angle / TAU + u_time * 1.15 * pow(r, -1.5);
  float a = texture2D(u_noise, vec2(turn * 1.0, r * 0.31)).r;
  float b = texture2D(u_noise, vec2(turn * 3.0 + 0.3, r * 1.07)).g;
  float c = texture2D(u_noise, vec2(turn * 5.0, r * 2.9)).b;
  float body = clamp(a * 0.7 + b * 0.95 + c * 0.7 - 0.72, 0.0, 1.2);
  float edge = smoothstep(2.5, 3.2, r) * smoothstep(10.8, 4.6, r);
  float heat = pow(3.0 / r, 1.7);
  vec3 tone = mix(vec3(1.0, 0.36, 0.11), vec3(1.0, 0.8, 0.55), smoothstep(0.12, 0.75, heat));
  float toward = 1.0 + 0.42 * hit.x / k; // sisi yang bergerak mendekat lebih terang
  float dense = edge * (0.1 + body);
  return vec4(tone * (0.16 + heat * 1.9) * dense * toward * toward * 1.35, clamp(dense * 1.25, 0.0, 1.0));
}
vec3 film(vec3 x) { return 1.0 - exp(-x); }

void main() {
  vec2 p = (v_uv - 0.5) * vec2(u_aspect, 1.0);
  float corner = 0.5 * length(vec2(u_aspect, 1.0));
  float d = length(p);
  vec2 dir = p / max(d, 1e-5);
  vec3 color;

  if (u_t < 0.5) {
    // Mendekat: ukurannya tumbuh berlipat ganda, seperti jatuh ke arahnya.
    float s = clamp(u_t / 0.47, 0.0, 1.0);
    float unit = 0.0026 * exp(s * 5.6) * smoothstep(0.0, 0.06, s) * (corner / 0.943);
    float roll = -0.2 + s * 0.42;
    vec2 q = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * p / unit;
    q.y += 1.3 * smoothstep(0.35, 0.95, s);          // jatuhnya ke bagian yang gelap, bukan ke piringannya
    float b = length(q);
    dir = normalize(q * mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) + 1e-5);
    float bend = 34.0 / max(b, 0.6);                 // pembelokan cahaya latar
    float twist = 9.0 / (b * b + 5.0) * (0.4 + s);
    float cs = cos(twist), sn = sin(twist);
    vec2 bent = mat2(cs, sn, -sn, cs) * dir;
    color = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float pull = 1.0 + s * s * 0.05 * float(i);
      color += page(bent * (b - bend) * unit * pull) * 0.25;
    }
    color *= smoothstep(2.55, 3.05, b) * (1.0 - 0.55 * s * s);
    color = pow(color, vec3(2.2));

    vec2 at = vec2(abs(q.x) / ${REACH.x}, (q.y - ${REACH.low}.0) / ${REACH.high - REACH.low});
    if (at.x < 1.0 && at.y > 0.0 && at.y < 1.0) {
      vec4 map = texture2D(u_map, at);
      // Di batas bayangan petanya melompat; daerah lompatan itu dibuat transparan supaya tepinya bersih.
      vec2 dx = vec2(${1 / MAP.width}, 0.0), dy = vec2(0.0, ${1 / MAP.height});
      vec4 leap = abs(texture2D(u_map, at + dx) - texture2D(u_map, at - dx)) + abs(texture2D(u_map, at + dy) - texture2D(u_map, at - dy));
      float calmFront = 1.0 - smoothstep(0.16, 0.34, leap.x + leap.y), calmBack = 1.0 - smoothstep(0.16, 0.34, leap.z + leap.w);
      vec2 side = vec2(q.x < 0.0 ? -1.0 : 1.0, 1.0);
      vec4 front = gas(map.xy * side) * calmFront;
      vec4 back = gas(map.zw * side) * calmBack;
      color = mix(mix(color, vec3(0.0), back.a) + back.rgb, vec3(0.0), front.a) + front.rgb;
    }
    float ring = (b - 2.62) / 0.045;
    color += vec3(1.0, 0.84, 0.64) * 0.5 * exp(-ring * ring);
    color += vec3(1.0, 0.5, 0.2) * 0.035 * exp(-max(b - 2.6, 0.0) * 0.5) * step(2.6, b);
    color = pow(film(color * 1.25), vec3(1.0 / 2.2));
    color *= 1.0 - smoothstep(0.86, 1.0, s);
  } else {
    // Keluar: halaman tujuan muncul di mulut lubang, lalu membuka sampai memenuhi layar.
    float s = clamp((u_t - 0.5) / 0.5, 0.0, 1.0);
    float open = 1.0 - pow(1.0 - s, 2.6);
    float mouth = corner * mix(0.015, 1.12, open);
    float x = d / mouth;
    float settle = smoothstep(0.55, 1.0, s);
    float twist = (1.0 - open) * 1.5 * x;
    float cs = cos(twist), sn = sin(twist);
    vec2 bent = mat2(cs, sn, -sn, cs) * dir;
    float bulge = mix(asin(min(x, 1.0)) / 1.5708 * 0.75 + x * 0.25, x, settle);
    float reach = mix(corner, mouth, settle);
    vec3 inside = page(mix(bent * bulge * reach, p, smoothstep(0.86, 1.0, s)));
    vec3 echo = page(bent * corner / max(x, 1.0)) * exp(-(x - 1.0) * 3.2) * 0.8;
    float soft = 0.012 + 0.02 * (1.0 - s);
    color = mix(inside * mix(0.55, 1.0, smoothstep(0.0, 0.4, s)), echo, smoothstep(1.0 - soft, 1.0 + soft, x));
    float ring = (x - 1.0) / 0.014;
    color += (vec3(1.0, 0.93, 0.84) * 0.5 * exp(-ring * ring) + vec3(1.0, 0.8, 0.62) * 0.13 * exp(-abs(x - 1.0) * 9.0)) * (1.0 - smoothstep(0.35, 0.85, s));
  }
  color += (hash(gl_FragCoord.xy * 0.0137 + u_t) - 0.5) * 0.012;
  gl_FragColor = vec4(color, 1.0);
}`;

export class Hole {
  constructor(renderer) {
    this.renderer = renderer;
    this.camera = new Camera();
    this.plane = new PlaneGeometry(2, 2);
    this.map = new WebGLRenderTarget(MAP.width, MAP.height, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.map.texture.wrapS = ClampToEdgeWrapping;
    const pass = (options) => {
      const mesh = new Mesh(this.plane, new ShaderMaterial({ vertexShader: VERTEX, depthTest: false, depthWrite: false, toneMapped: false, ...options }));
      mesh.frustumCulled = false;
      const scene = new Scene();
      scene.add(mesh);
      return scene;
    };
    this.uniforms = {
      u_page: { value: null }, u_map: { value: this.map.texture }, u_noise: { value: noiseTexture() }, u_t: { value: 0 }, u_time: { value: 0 }, u_aspect: { value: 1 },
    };
    this.trace = pass({ fragmentShader: TRACE });
    this.compose = pass({ fragmentShader: COMPOSE, uniforms: this.uniforms });
    this.strip = 0;
  }

  get ready() { return this.strip >= MAP.strips; }

  // Petanya dihitung sepotong-sepotong di waktu luang supaya halaman tidak tersendat.
  prepare() {
    if (this.ready) return;
    const { renderer, map } = this;
    const height = MAP.height / MAP.strips;
    map.scissorTest = true;
    map.scissor.set(0, this.strip * height, MAP.width, height);
    renderer.setRenderTarget(map);
    renderer.render(this.trace, this.camera);
    renderer.setRenderTarget(null);
    this.strip += 1;
  }

  // Program shadernya dikompilasi duluan, bukan saat menunya diklik.
  warm() { this.resize(); this.renderer.compileAsync(this.compose, this.camera).catch(() => {}); }

  resize() {
    const size = this.renderer.getDrawingBufferSize(new Vector2());
    const page = this.uniforms.u_page.value;
    if (page && page.image.width === size.x && page.image.height === size.y) return;
    page?.dispose();
    const next = new FramebufferTexture(size.x, size.y);
    next.minFilter = LinearFilter;
    next.magFilter = LinearFilter;
    this.uniforms.u_page.value = next;
    this.uniforms.u_aspect.value = size.x / size.y;
  }

  // Dipanggil sesudah halaman tergambar di canvas: gambarnya disalin, lalu dilukis ulang lewat lubang hitam.
  draw(t, time) {
    this.resize();
    this.renderer.copyFramebufferToTexture(this.uniforms.u_page.value);
    this.uniforms.u_t.value = t;
    this.uniforms.u_time.value = time % 600;
    this.renderer.render(this.compose, this.camera);
  }

  dispose() {
    this.map.dispose();
    this.plane.dispose();
    this.uniforms.u_page.value?.dispose();
    for (const scene of [this.trace, this.compose]) scene.children[0].material.dispose();
  }
}
