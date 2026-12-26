import {
  Camera, DataTexture, DataUtils, Group, HalfFloatType, LinearFilter, Mesh, PlaneGeometry, RGBAFormat, Scene, ShaderMaterial, Vector2, Vector3,
} from "three";
import { clamp, damp, smooth } from "./shared.js";
import { AIR, LUT, THICK, TOP, buildLut, sunThroughAir } from "./space/atmosphere.js";
import { BIG, photo } from "./space/files.js";
import { hangSky, loadMilky, MILKY, pixelSize, SKY_WIDE, skyUniforms, starPoints, TONE } from "./space/sky.js";

/*
 * Bumi sungguhan dilihat dari orbit, di atas Samudra Hindia, menghadap timur ke arah Pulau Jawa.
 * Daratan, lampu kota, awan, dan langitnya dari citra satelit; udaranya dihitung seperti udara asli.
 */
const DEG = Math.PI / 180;
const SHOTS = {
  // `limb` = letak tepi Bumi dari atas layar, `side` = seberapa jauh matahari dari arah pandang (derajat).
  fajar: {
    lon: 95.5, lat: -9.4, heading: 83, high: 0.135, from: -1.5, to: 1.05,
    wide: { fov: 36, limb: 0.6, side: 9, milky: [0.27, 0.3, 62] }, tall: { fov: 58, limb: 0.52, side: 3, milky: [0.36, 0.3, 70] }, moon: 1,
  },
  // Indonesia malam hari, dari selatan Jawa menghadap utara.
  malam: {
    lon: 103.5, lat: -19, heading: 12, high: 0.2, from: -6.5, to: -6.5,
    wide: { fov: 40, limb: 0.2, side: 62, milky: [1.35, -0.2, 20] }, tall: { fov: 62, limb: 0.2, side: 62, milky: [1.6, -0.1, 20], moon: 1.2 }, moon: 2.2, stars: 0.3,
  },
  // Siang di atas Laut Jawa, untuk latar neraca di halaman Coba.
  siang: {
    lon: 113, lat: -19, heading: 14, high: 0.14, from: 42, to: 42,
    wide: { fov: 44, limb: 0.6, side: -70, milky: [0.2, 0.2, 60] }, tall: { fov: 62, limb: 0.5, side: -70, milky: [0.2, 0.2, 60] }, moon: 0, stars: 0, expose: 0.4,
  },
};
const CROP = { lon: 90, lat: -34, size: 60 };

const f = (value) => { const text = String(value); return /[.e]/.test(text) ? text : `${text}.0`; };
const v3 = (list) => `vec3(${list.map(f).join(",")})`;

const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 u_cam, u_right, u_up, u_fwd, u_sun, u_sunSeen;
uniform vec2 u_tan, u_wide;
uniform float u_time, u_stars, u_sunSize, u_moon, u_dim, u_expose;
uniform mat3 u_sky;
uniform sampler2D u_day, u_night, u_cloud, u_milky, u_noise, u_lut;
varying vec2 v_ndc;

const float PI = 3.14159265;
const float TOP = ${f(TOP)};
const vec3 RAY = ${v3(AIR.rayleigh)};
const vec3 OZONE = ${v3(AIR.ozone)};
const float SUN = 21.0;
const float DECK = ${f((9 * THICK) / 6371)};

vec3 sunLight(float h, float mu) {
  vec2 uv = vec2((mu - ${f(LUT.low)}) / ${f(1 - LUT.low)}, sqrt(clamp(h / (TOP - 1.0), 0.0, 1.0)));
  uv = (clamp(uv, 0.0, 1.0) * vec2(${f(LUT.width - 1)}, ${f(LUT.height - 1)}) + 0.5) / vec2(${f(LUT.width)}, ${f(LUT.height)});
  return texture2D(u_lut, uv).rgb;
}
vec2 place(vec3 n) {
  return (vec2(atan(n.y, n.x), asin(clamp(n.z, -1.0, 1.0))) / ${f(DEG)} - vec2(${f(CROP.lon)}, ${f(CROP.lat)})) / ${f(CROP.size)};
}
float inside(vec2 uv) {
  vec2 e = smoothstep(vec2(0.0), vec2(0.05), uv) * smoothstep(vec2(0.0), vec2(0.05), 1.0 - uv);
  return e.x * e.y;
}
float cloudAt(vec2 uv) {
  float c = texture2D(u_cloud, uv).r * inside(uv);
  float fine = texture2D(u_noise, uv * 23.0).r * 0.6 + texture2D(u_noise, uv * 71.0).g * 0.4;
  return clamp(c + (fine - 0.5) * 1.3 * c * (1.0 - c), 0.0, 1.0);
}
${MILKY}${TONE}

void main() {
  vec3 rd = normalize(u_fwd + u_right * v_ndc.x * u_tan.x + u_up * v_ndc.y * u_tan.y);
  float b = dot(u_cam, rd);
  float rr = dot(u_cam, u_cam);
  float close2 = rr - b * b;
  float mu = dot(rd, u_sun);
  float grain = hash(gl_FragCoord.xy * 0.0137 + fract(u_time * 0.37));

  bool ground = b < 0.0 && close2 < 1.0;
  float lift = b < 0.0 ? sqrt(close2) - 1.0 : 1.0;   // ketinggian terendah yang dilewati garis pandang
  vec3 light = vec3(0.0);
  vec3 through = vec3(1.0);

  if (b < 0.0 && close2 < TOP * TOP) {
    float half_ = sqrt(TOP * TOP - close2);
    float t0 = max(0.0, -b - half_);
    float t1 = ground ? -b - sqrt(1.0 - close2) : -b + half_;
    float span = t1 - t0;
    float phaseR = 0.0596831 * (1.0 + mu * mu);
    const float g = 0.79;
    float phaseM = 0.1193662 * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    vec3 depth = vec3(0.0);
    float before = 0.0;
    for (int i = 0; i < STEPS; i++) {
      float s = (float(i) + 0.35 + grain * 0.5) / float(STEPS);
      float next = float(i + 1) / float(STEPS);
      if (ground) { s = 1.0 - pow(1.0 - s, 1.7); next = 1.0 - pow(1.0 - next, 1.7); }
      float dt = (next - before) * span;
      before = next;
      vec3 p = u_cam + rd * (t0 + s * span);
      float r = length(p);
      float h = r - 1.0;
      float dR = exp(-h / ${f(AIR.heightRayleigh)});
      float dM = exp(-h / ${f(AIR.heightMie)});
      float dO = max(0.0, 1.0 - abs(h - ${f(AIR.ozoneAt)}) / ${f(AIR.ozoneHalf)});
      vec3 loss = RAY * dR + ${f(AIR.mieLoss)} * dM + OZONE * dO;
      vec3 mid = exp(-(depth + loss * dt * 0.5));
      depth += loss * dt;
      float sunMu = dot(p, u_sun) / r;
      vec3 arrive = sunLight(h, sunMu);
      // Cahaya yang memantul berkali-kali membuat senja tetap biru lembut di seberang garis bayangan.
      vec3 again = vec3(0.35, 0.55, 1.0) * 0.016 * smoothstep(-0.2, 0.12, sunMu);
      light += mid * dt * SUN * (RAY * dR * (arrive * phaseR + again) + ${f(AIR.mie)} * dM * (arrive * phaseM + again));
    }
    through = exp(-depth);
  }

  vec3 behind = vec3(0.0);
  if (ground) {
    float t = -b - sqrt(1.0 - close2);
    vec3 n = normalize(u_cam + rd * t);
    vec2 uv = place(n);
    float sunMu = dot(n, u_sun);
    vec3 sunHere = sunLight(0.0002, sunMu) * SUN;
    vec3 sky = vec3(0.24, 0.42, 0.95) * SUN * 0.02 * smoothstep(-0.16, 0.3, sunMu);
    vec3 moon = vec3(0.42, 0.6, 1.0) * 0.05 * u_moon;

    vec3 day = texture2D(u_day, uv).rgb;
    day *= day;
    float land = smoothstep(-0.01, 0.03, max(day.r, day.g) - day.b * 0.95);
    vec3 albedo = mix(day * 0.55 + vec3(0.0, 0.004, 0.012), day * 1.15, land);

    // Awan digambar di lapisan sedikit lebih tinggi, jadi bergeser dari daratannya dan punya bayangan.
    float deck = (1.0 + DECK) * (1.0 + DECK);
    vec3 cn = normalize(u_cam + rd * (-b - sqrt(max(0.0, deck - close2))));
    vec2 cuv = place(cn) + vec2(u_time * 0.000012, 0.0);
    float cloud = cloudAt(cuv);
    vec3 flat_ = u_sun - n * sunMu;
    vec2 toSun = vec2(dot(flat_, normalize(vec3(-n.y, n.x, 0.0))), flat_.z) * 0.95;
    float shade = cloudAt(uv + toSun * DECK / max(sunMu, 0.09));
    float slope = cloudAt(cuv - toSun * 0.0014) - cloudAt(cuv + toSun * 0.0014);

    float slopeM = cloud - cloudAt(cuv + vec2(0.0016, 0.0011));

    float facing = max(sunMu, 0.0);
    vec3 surface = albedo / PI * (sunHere * facing * (1.0 - shade * 0.75) + sky * 2.2 + moon * 3.0);
    // Kilau matahari di laut.
    vec3 h = normalize(u_sun - rd);
    float gloss = pow(max(dot(n, h), 0.0), 260.0) * 2.4 + pow(max(dot(n, h), 0.0), 40.0) * 0.16;
    float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
    surface += (1.0 - land) * (1.0 - shade * 0.8) * gloss * fresnel * sunHere * smoothstep(-0.03, 0.05, sunMu) * 0.5;

    // Lampu kota, meredup begitu pagi datang.
    float lamp = texture2D(u_night, uv).r;
    float glow = texture2D(u_night, uv, 3.0).r * 0.5 + texture2D(u_night, uv, 5.0).r * 0.35;
    float dark = 1.0 - smoothstep(-0.13, 0.03, sunMu);
    lamp *= 0.5 + 0.85 * texture2D(u_noise, uv * 190.0).b; // petak-petak jalan, supaya kotanya tidak jadi satu gumpalan
    vec3 city = mix(vec3(1.0, 0.5, 0.17), vec3(1.0, 0.8, 0.52), lamp) * (pow(lamp, 2.6) * 1.25 + glow * 0.2) * dark * inside(uv);
    surface += city * (1.0 - cloud * 0.8);

    vec3 onCloud = sunLight(DECK, dot(cn, u_sun) + 0.012) * SUN;
    float body = clamp(dot(cn, u_sun) * 1.1 + 0.055 + slope * 1.5 * smoothstep(-0.06, 0.08, dot(cn, u_sun)), 0.0, 1.2);
    vec3 white = 0.8 / PI * (onCloud * body + sky * 1.7 + moon * (4.6 + clamp(slopeM * 7.0, -3.0, 4.0))) + city * 0.14;
    behind = mix(surface, white, smoothstep(0.02, 0.85, cloud) * 0.96);
  } else {
    behind = milkyway(v_ndc) * smoothstep(0.0, 0.05, lift) * u_stars * (1.0 - 0.75 * smoothstep(0.75, 1.0, mu) * min(1.0, u_sunSeen.g + u_sunSeen.r));
    float disc = smoothstep(u_sunSize, u_sunSize * 0.8, acos(clamp(mu, -1.0, 1.0)));
    behind += disc * SUN * 6.0 * vec3(1.0, 0.95, 0.88);
    // Pendar udara malam: garis tipis kehijauan di atas atmosfer.
    float band = (lift - ${f((92 * THICK) / 6371)}) / ${f((7 * THICK) / 6371)};
    light += vec3(0.32, 0.62, 0.3) * (0.006 + 0.012 * u_dim) * exp(-band * band);
  }

  vec3 color = behind * through + light;
  float away = acos(clamp(mu, -1.0, 1.0));
  color += u_sunSeen * (vec3(2.6, 2.45, 2.25) * exp(-away / 0.008) + vec3(0.36, 0.28, 0.21) * exp(-away / 0.028) + vec3(0.05, 0.037, 0.028) * exp(-away / 0.11));
  color = film(color * u_expose);
  color = pow(color, vec3(1.0 / 2.2));
  color *= 1.0 - 0.22 * dot(v_ndc * vec2(0.62, 0.7), v_ndc * vec2(0.62, 0.7));
  color += (hash(gl_FragCoord.yx * 0.0171 + fract(u_time * 0.61)) - 0.5) * 0.016;
  gl_FragColor = vec4(color, 1.0);
}`;

// Bintang hilang di balik Bumi, dan kalah terang di dekat matahari.
const STARS = {
  head: "uniform vec3 u_cam, u_sun, u_sunSeen;",
  place: "float b = dot(u_cam, ray); float lift = b < 0.0 ? sqrt(dot(u_cam, u_cam) - b * b) - 1.0 : 1.0;",
  mask: "smoothstep(0.003, 0.02, lift) * (1.0 - 0.8 * smoothstep(0.8, 0.99, dot(ray, u_sun)) * min(1.0, u_sunSeen.r))",
};

function lutTexture() {
  const data = Uint16Array.from(buildLut(), (value) => DataUtils.toHalfFloat(value));
  const texture = new DataTexture(data, LUT.width, LUT.height, RGBAFormat, HalfFloatType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

let lut = null;

/* Bumi sebagai latar: bisa berdiri sendiri, atau dipasang di belakang benda lain. */
export class EarthBackdrop {
  constructor(shot) {
    this.shot = SHOTS[shot];
    this.group = new Group();
    this.rise = this.shot.from;
    this.sway = new Vector2();
    this.since = 0;
    this.shared = {
      ...skyUniforms(), u_cam: { value: new Vector3() }, u_sun: { value: new Vector3() }, u_sunSeen: { value: new Vector3() },
      u_sunSize: { value: 0.42 * DEG }, u_moon: { value: this.shot.moon },
      // Sengaja seragam, bukan `define`: ketiga halaman jadi memakai satu shader yang sama dan cukup dirakit sekali.
      u_dim: { value: shot === "malam" ? 1 : 0 }, u_expose: { value: this.shot.expose ?? 0.92 },
      u_day: { value: null }, u_night: { value: null }, u_cloud: { value: null }, u_lut: { value: (lut ??= lutTexture()) },
    };
    this.earth = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: this.shared, defines: { STEPS: 16 }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: "varying vec2 v_ndc; void main() { v_ndc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: FRAGMENT,
    }));
    this.earth.frustumCulled = false;
    this.earth.renderOrder = -10;
    this.group.add(this.earth);
    this.ready = this.load();
  }

  async load() {
    const image = async (key, name) => {
      const texture = await photo(name);
      this.upload?.(texture);
      this.shared[key].value = texture;
    };
    // Bintang menyusul belakangan: Buminya boleh tampil duluan.
    if (this.shot.stars !== 0) {
      this.later = Promise.all([image("u_milky", BIG ? "bimasakti" : "bimasakti-1536"), starPoints(this.shared, STARS).then((points) => { this.points = points; this.group.add(points); })])
        .then(() => { this.starry = true; this.wake?.(); }).catch(() => {});
    } else loadMilky().then((texture) => { this.shared.u_milky.value = texture; }).catch(() => {});
    const wait = new Promise((done) => { setTimeout(done, 900); });
    await Promise.all([
      image("u_day", BIG ? "bumi-2048" : "bumi-1024"), image("u_night", BIG ? "malam-4096" : "malam-2048"), image("u_cloud", BIG ? "awan-3072" : "awan-1536"),
    ]);
    // Kalau bintangnya cuma telat sebentar, sekalian ditunggu supaya langitnya tidak berkedip.
    await Promise.race([this.later, wait]);
    if (this.starry) this.glow = 1;
  }

  resize(width, height) {
    const aspect = width / height;
    this.frame = aspect < 0.9 ? this.shot.tall : this.shot.wide;
    this.shared.u_moon.value = this.frame.moon ?? this.shot.moon;
    const tan = Math.tan((this.frame.fov * DEG) / 2);
    this.shared.u_tan.value.set(tan * aspect, tan);
    this.shared.u_wide.value.set(tan * aspect * SKY_WIDE, tan * SKY_WIDE);
    this.shared.u_pixel.value = pixelSize(height);
  }

  aim(time) {
    const { shot, frame, shared } = this;
    const lon = (shot.lon + Math.sin(time * 0.016) * 1.1) * DEG;
    const lat = shot.lat * DEG;
    const up = new Vector3(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat));
    const east = new Vector3(-Math.sin(lon), Math.cos(lon), 0);
    const north = up.clone().cross(east);
    const flat = (degrees) => north.clone().multiplyScalar(Math.cos(degrees * DEG)).addScaledVector(east, Math.sin(degrees * DEG));
    const tilt = (degrees, angle) => flat(degrees).multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
    const eye = 1 + shot.high;
    const dip = Math.acos(1 / eye);
    const heading = shot.heading + this.sway.x * 0.5;
    const pitch = -dip - Math.atan((1 - 2 * frame.limb) * Math.tan((frame.fov * DEG) / 2)) + this.sway.y * 0.25 * DEG;
    shared.u_cam.value.copy(up).multiplyScalar(eye);
    shared.u_fwd.value.copy(tilt(heading, pitch));
    shared.u_right.value.copy(shared.u_fwd.value).cross(up).normalize();
    shared.u_up.value.copy(shared.u_right.value).cross(shared.u_fwd.value);
    shared.u_sun.value.copy(tilt(shot.heading + frame.side, -dip + this.rise * DEG));
    const seen = sunThroughAir(shared.u_cam.value.toArray(), shared.u_sun.value.toArray());
    // Saat baru menyembul, ozon menyisakan merah keunguan; silaunya digeser ke jingga seperti yang ditangkap mata.
    const green = Math.max(seen[1], seen[0] * 0.5);
    shared.u_sunSeen.value.set(seen[0], green, Math.min(seen[2], green * 0.92));

    if (this.skyFor !== frame) { this.skyFor = frame; hangSky(shared, frame.milky); }
  }

  update({ step, time, calm, pointer, moving }) {
    const { shot, shared } = this;
    this.since += step;
    if (this.fixed !== undefined) this.rise = this.fixed;
    else if (calm) this.rise = shot.to;
    else {
      const k = clamp(this.since / 16);
      this.rise = shot.from + (shot.to - shot.from) * (1 - (1 - k) ** 2.2) + Math.sin(Math.max(0, this.since - 16) * 0.05) * 0.25;
    }
    const lean = pointer.active && !calm && !moving;
    this.sway.x = damp(this.sway.x, lean ? pointer.x : 0, 1.6, step);
    this.sway.y = damp(this.sway.y, lean ? pointer.y : 0, 1.6, step);
    shared.u_time.value = calm ? 0 : time % 4000;
    this.glow = calm ? 1 : damp(this.glow ?? 0, this.starry ? 1 : 0, 1.4, step);
    shared.u_stars.value = this.glow * (shot.stars ?? 1) * (1 - 0.35 * smooth((this.rise + 0.5) / 2));
    this.aim(calm ? 0 : this.since);
  }

  dispose() {
    for (const object of [this.earth, this.points]) { object?.geometry.dispose(); object?.material.dispose(); }
  }
}

export class EarthView {
  constructor({ shot = "fajar" } = {}) {
    this.scene = new Scene();
    this.camera = new Camera();
    this.backdrop = new EarthBackdrop(shot);
    this.backdrop.wake = () => this.wake?.();
    this.backdrop.upload = (texture) => this.upload?.(texture);
    this.scene.add(this.backdrop.group);
    this.ready = this.backdrop.ready;
  }

  resize(width, height) { this.backdrop.resize(width, height); }

  update(frame) { this.backdrop.update(frame); }

  dispose() { this.backdrop.dispose(); }
}
