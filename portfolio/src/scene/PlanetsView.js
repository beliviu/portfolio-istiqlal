import {
  AdditiveBlending, CatmullRomCurve3, DoubleSide, Group, Mesh, PerspectiveCamera, RingGeometry, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector3,
} from "three";
import { clamp, damp } from "./shared.js";
import { photo } from "./space/files.js";
import { Sky, TONE } from "./space/sky.js";

/*
 * Bumi, Mars, Jupiter, Saturnus: satu planet untuk tiap babak perjalanan, makin baru makin jauh dari rumah.
 * Kamera selalu menghadap pulang, jadi dari Saturnus tiga planet sebelumnya masih kelihatan kecil di kejauhan.
 */
const SUN = new Vector3(-0.78, 0.26, 0.57).normalize();
const RING = { inner: 1.239, outer: 2.33 };
const FIELD = 30;
const LENS = 2 * Math.tan((FIELD * Math.PI) / 360);
// `fill` = jari-jari planet dibanding sisi terpendek ruangnya, `pass` = titik yang dilewati kamera saat meninggalkannya.
const BODIES = [
  { id: "dunia", radius: 0.6, at: [5.4, 10, -75], fill: 0.4, tilt: 0.41, spin: 0.02, start: 2.05, air: "#6fa6ee", glow: 0.6, ocean: 1, power: 1.45, pure: 0.72 },
  { id: "mars", radius: 0.5, at: [0.4, 7.2, -50], fill: 0.4, tilt: 0.44, spin: 0.02, start: 2.2, air: "#d2ab90", glow: 0.2, power: 1.5, pure: 0.58, pass: [2.4, 8.4, -50] },
  { id: "jupiter", radius: 1.2, at: [6.4, 3.6, -26], fill: 0.42, tilt: 0.05, spin: 0.05, start: 3.5, flat: 0.935, gas: 1, power: 1.12, pure: 0.92, pass: [3.2, 6.2, -26] },
  { id: "saturn", radius: 1, at: [0, 0, 0], fill: 0.22, tilt: 0.42, spin: 0.045, start: 0, flat: 0.902, gas: 1, ring: true, power: 1.35, pass: [4.6, 2.7, -1] },
];

const SURFACE_VERTEX = /* glsl */ `
varying vec2 v_uv; varying vec3 v_normal, v_world, v_local;
void main() {
  v_uv = uv; v_local = position;
  v_normal = mat3(modelMatrix) * normal;
  vec4 world = modelMatrix * vec4(position, 1.0);
  v_world = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const SURFACE = /* glsl */ `
precision highp float;
varying vec2 v_uv; varying vec3 v_normal, v_world, v_local;
uniform sampler2D u_map, u_cloud, u_ring;
uniform vec3 u_sun, u_sunLocal, u_air; uniform float u_glow, u_power, u_gas, u_ocean, u_hasRing, u_drift, u_pure;
${TONE}
void main() {
  vec3 N = normalize(v_normal); vec3 V = normalize(cameraPosition - v_world);
  float mu0 = dot(N, u_sun); float mu = max(dot(N, V), 0.0);
  vec3 c = texture2D(u_map, v_uv).rgb; c *= c;
  float sea = u_ocean * smoothstep(0.0, 0.05, c.b - c.r * 1.15);
  c = mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, u_pure);
  float light = u_gas > 0.5 ? pow(clamp((mu0 + 0.06) / 1.06, 0.0, 1.0), 0.9) * pow(mu, 0.22) : clamp(mu0 + 0.02, 0.0, 1.0);
  if (u_ocean > 0.5) {
    vec3 H = normalize(u_sun + V);
    vec2 drift = vec2(u_drift, 0.0);
    float cloud = texture2D(u_cloud, v_uv + drift).r;
    float shadow = texture2D(u_cloud, v_uv + drift + vec2(0.0022, -0.0008)).r;
    c *= 1.0 - 0.45 * shadow * shadow;
    c += sea * (pow(max(dot(N, H), 0.0), 160.0) * 0.3 + pow(max(dot(N, H), 0.0), 30.0) * 0.05) * vec3(1.0, 0.92, 0.78);
    c = mix(c, vec3(0.86, 0.88, 0.9), pow(cloud, 1.4));
  }
  if (u_hasRing > 0.5 && u_sunLocal.y * v_local.y < 0.0) {
    // Bayangan cincin jatuh di badan planet.
    vec3 hit = v_local - u_sunLocal * (v_local.y / u_sunLocal.y);
    float t = (length(hit.xz) - ${RING.inner}) / ${(RING.outer - RING.inner).toFixed(3)};
    if (t > 0.0 && t < 1.0) light *= 1.0 - 0.82 * texture2D(u_ring, vec2(t, 0.5)).a;
  }
  c = c * light * u_power;
  float rim = pow(1.0 - mu, 3.2) * smoothstep(-0.15, 0.45, mu0);
  c = mix(c, c * 0.55 + u_air * u_air * 0.75, rim * u_glow);
  gl_FragColor = vec4(develop(c), 1.0);
}`;
const HAZE = /* glsl */ `
varying vec3 v_normal, v_world; uniform vec3 u_sun, u_air; uniform float u_glow;
void main() {
  float mu = dot(normalize(v_normal), normalize(cameraPosition - v_world));
  float edge = smoothstep(0.0, 0.24, mu) * (1.0 - smoothstep(0.24, 0.5, mu));
  gl_FragColor = vec4(u_air * edge * edge * smoothstep(-0.2, 0.5, dot(normalize(v_normal), u_sun)) * u_glow * 0.75, 1.0);
}`;
const RINGS = /* glsl */ `
precision highp float;
varying vec3 v_local, v_world; uniform sampler2D u_ring; uniform vec3 u_sunLocal; uniform float u_power, u_flat;
${TONE}
void main() {
  float t = (length(v_local.xz) - ${RING.inner}) / ${(RING.outer - RING.inner).toFixed(3)};
  vec4 ring = texture2D(u_ring, vec2(t, 0.5));
  vec3 squash = vec3(1.0, 1.0 / u_flat, 1.0);
  vec3 o = v_local * squash; vec3 d = normalize(u_sunLocal * squash);
  float b = dot(o, d);
  float off = sqrt(max(0.0, dot(o, o) - b * b));
  float light = b > 0.0 ? 1.0 : smoothstep(0.985, 1.02, off);
  vec3 c = ring.rgb * ring.rgb * u_power * (0.02 + light);
  gl_FragColor = vec4(develop(c), ring.a * smoothstep(0.0, 0.01, t) * (1.0 - smoothstep(0.99, 1.0, t)));
}`;

export class PlanetsView {
  constructor({ start = BODIES.length - 1 } = {}) {
    this.anchor = ".planet-area";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(FIELD, 1, 0.1, 160);
    this.target = start;
    this.at = start;
    this.sway = new Vector2();
    this.sky = new Sky(this.scene, { milky: [0.74, 0.02, 66], band: 0.6, stars: 0.8 });
    const ball = new SphereGeometry(1, 128, 80);
    this.planets = BODIES.map((body) => {
      const tilted = new Group();
      tilted.position.set(...body.at);
      tilted.scale.setScalar(body.radius);
      tilted.rotation.set(body.ring ? 0.3 : 0.12, 0, -body.tilt);
      const shared = {
        u_map: { value: null }, u_cloud: { value: null }, u_ring: { value: null }, u_sun: { value: SUN }, u_sunLocal: { value: new Vector3(0, 1, 0) },
        u_air: { value: new Vector3() }, u_glow: { value: body.glow ?? 0 }, u_power: { value: body === BODIES.at(-1) ? body.power : 0 }, u_gas: { value: body.gas ?? 0 },
        u_ocean: { value: body.ocean ?? 0 }, u_pure: { value: body.pure ?? 1 }, u_hasRing: { value: body.ring ? 1 : 0 }, u_drift: { value: 0 }, u_flat: { value: body.flat ?? 1 },
      };
      if (body.air) shared.u_air.value.fromArray([1, 3, 5].map((i) => parseInt(body.air.slice(i, i + 2), 16) / 255));
      const globe = new Mesh(ball.clone().scale(1, body.flat ?? 1, 1), new ShaderMaterial({ uniforms: shared, vertexShader: SURFACE_VERTEX, fragmentShader: SURFACE, toneMapped: false }));
      tilted.add(globe);
      if (body.glow) {
        const haze = new Mesh(ball, new ShaderMaterial({ uniforms: shared, vertexShader: SURFACE_VERTEX, fragmentShader: HAZE, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
        haze.scale.setScalar(1.03);
        tilted.add(haze);
      }
      if (body.ring) {
        const flat = new RingGeometry(RING.inner, RING.outer, 220, 1).rotateX(-Math.PI / 2);
        tilted.add(new Mesh(flat, new ShaderMaterial({ uniforms: shared, vertexShader: SURFACE_VERTEX, fragmentShader: RINGS, transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false })));
      }
      this.scene.add(tilted);
      tilted.updateMatrixWorld(true);
      return { body, tilted, globe, shared };
    });
    const dress = async ({ body, tilted, shared }) => {
      tilted.visible = false;
      const [map, cloud, ring] = await Promise.all([photo(body.id), body.ocean ? photo("dunia-awan") : null, body.ring ? photo("cincin") : null]);
      for (const texture of [map, cloud, ring]) if (texture) this.upload?.(texture);
      Object.assign(shared.u_map, { value: map });
      shared.u_cloud.value = cloud;
      shared.u_ring.value = ring;
      tilted.visible = true;
      this.wake?.();
    };
    const [first, ...rest] = [...this.planets].reverse();
    this.ready = Promise.all([this.sky.ready, dress(first)]);
    for (const { tilted } of rest) tilted.visible = false;
    // Tiga planet lain baru diunduh saat halaman ini didatangi, lalu menyala perlahan di kejauhan.
    this.rest = async () => { for (const planet of rest) await dress(planet); };
  }

  resize(width, height, anchor) {
    const box = anchor ?? { x: 0, y: 0, width, height };
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
    this.camera.updateProjectionMatrix();
    this.sky.resize(width, height, 46);
    const side = Math.min(box.width, box.height);
    const points = [];
    [...BODIES].reverse().forEach((body) => {
      const distance = (body.radius * height) / (LENS * side * body.fill);
      points.push(new Vector3(...body.at).add(new Vector3(0, 0, distance)));
      if (body.pass) points.push(new Vector3(...body.pass));
    });
    this.path = new CatmullRomCurve3(points, false, "centripetal");
  }

  highlight(index) { this.target = index; this.wake?.(); }

  update({ step, time, calm, pointer, here, moving }) {
    if (here && !moving && this.rest) { this.rest().catch(() => {}); this.rest = null; }
    const last = BODIES.length - 1;
    this.at = calm ? this.target : damp(this.at, this.target, 2.6, step);
    if (Math.abs(this.at - this.target) > 0.0005) this.wake?.();
    const lean = pointer.active && !calm;
    this.sway.x = damp(this.sway.x, lean ? pointer.x : 0, 1.6, step);
    this.sway.y = damp(this.sway.y, lean ? pointer.y : 0, 1.6, step);
    this.path.getPoint(clamp((last - this.at) / last), this.camera.position);
    this.camera.rotation.set(this.sway.y * 0.012, -this.sway.x * 0.016, 0);
    this.camera.updateMatrixWorld();
    this.sky.look(this.camera.quaternion);
    const clock = calm ? 0 : time % 36000;
    for (const { body, tilted, globe, shared } of this.planets) {
      globe.rotation.y = body.start + clock * body.spin * 0.4;
      shared.u_drift.value = clock * 0.0002;
      if (tilted.visible) shared.u_power.value = calm ? body.power : damp(shared.u_power.value, body.power, 2, step);
      // Arah matahari dilihat dari planetnya sendiri, untuk bayangan cincin.
      if (body.ring) shared.u_sunLocal.value.copy(SUN).transformDirection(tilted.matrixWorld.clone().invert());
    }
  }

  dispose() {
    this.sky.dispose();
    this.scene.traverse((object) => { object.geometry?.dispose(); object.material?.dispose(); });
  }
}
