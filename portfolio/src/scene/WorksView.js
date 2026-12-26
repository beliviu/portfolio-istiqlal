import { DoubleSide, Group, Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2 } from "three";
import { clamp, damp } from "./shared.js";
import { noiseTexture } from "./space/noise.js";
import { Sky, starPoints } from "./space/sky.js";

/*
 * Layar melengkung berdiri di atas air setenang cermin, di bawah Bima Sakti. Tiap proyek menempati satu arah,
 * jadi pindah proyek = kamera menoleh ke samping. Pantulannya memakai layar yang sama, dibalik dan diriakkan.
 */
const DEG = Math.PI / 180;
const FAR = 4; // jarak kamera ke layar
const EYE = 0.3; // tinggi mata di atas air
const WIDE = { width: 1.936, height: 1.21 };
const RIM = 0.018;
const loader = new TextureLoader();
const load = async (src) => {
  const texture = await loader.loadAsync(src);
  await texture.image.decode?.().catch(() => {}); // dibuka di latar, supaya gerakannya tidak tersendat
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const VERTEX = /* glsl */ `
uniform vec2 u_size; uniform float u_shift, u_near, u_bend, u_mirror, u_base;
varying vec2 v_p; varying float v_high;
void main() {
  v_p = position.xy * (u_size + ${(RIM * 2 + 0.02).toFixed(3)});
  float s = (v_p.x + u_shift) / u_bend;
  v_high = u_base + v_p.y + u_size.y * 0.5;
  vec3 q = vec3(u_bend * sin(s), v_high * (u_mirror > 0.5 ? -1.0 : 1.0), u_bend * (1.0 - cos(s)) + u_near);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
}`;
const FRAGMENT = /* glsl */ `
precision highp float;
uniform vec2 u_size; uniform float u_mix, u_lit, u_mirror, u_time, u_round;
uniform sampler2D u_a, u_b, u_noise;
varying vec2 v_p; varying float v_high;
float box(vec2 p, vec2 half_, float r) { vec2 d = abs(p) - half_ + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
void main() {
  vec2 p = v_p;
  float blur = 0.0;
  if (u_mirror > 0.5) {
    // Makin jauh dari garis air, riaknya makin menggoyang dan mengaburkan bayangan.
    vec2 n = texture2D(u_noise, vec2(p.x * 0.35, v_high * 1.5) + vec2(0.0, u_time * 0.012)).rg + texture2D(u_noise, vec2(p.x * 0.9, v_high * 4.6) - vec2(u_time * 0.02, 0.0)).ba - 1.0;
    p += n * vec2(0.02, 0.05) * (0.3 + v_high * 1.4);
    blur = 2.3 + v_high * 3.0;
  }
  float px = max(fwidth(v_p.y), 1e-5);
  float outer = box(p, u_size * 0.5 + ${RIM.toFixed(3)}, u_round + ${RIM.toFixed(3)});
  float inner = box(p, u_size * 0.5, u_round);
  vec2 uv = p / u_size + 0.5;
  vec3 c = mix(texture2D(u_a, uv, blur).rgb, texture2D(u_b, uv, blur).rgb, u_mix) * u_lit;
  float soft = u_mirror > 0.5 ? 0.02 : px;
  // Bingkai logam gelap dengan garis cahaya tipis di tepi luarnya.
  vec3 frame = vec3(0.006, 0.007, 0.010) + vec3(0.10, 0.12, 0.16) * smoothstep(-px * 2.2, -px * 0.6, outer);
  c = mix(c, frame, smoothstep(-soft, soft, inner));
  float a = 1.0 - smoothstep(-soft, soft, outer);
  if (u_mirror > 0.5) a *= 0.5 * exp(-v_high * 1.5);
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

const WATER = /* glsl */ `
uniform float u_horizon, u_eye, u_yaw; uniform vec2 u_lens;`;
const PAINT = /* glsl */ `
  float over = v_ndc.y - u_horizon;
  vec2 at = v_ndc;
  float down = 0.0;
  if (over < 0.0) {
    down = -over * u_lens.y;
    vec2 ground = vec2(v_ndc.x * u_lens.x, 1.0) * (u_eye / max(down, 0.0006));
    ground = mat2(cos(u_yaw), sin(u_yaw), -sin(u_yaw), cos(u_yaw)) * ground;
    vec2 slope = texture2D(u_noise, ground * 0.22 + u_time * 0.004).rg + texture2D(u_noise, ground * 0.9 - u_time * 0.007).ba - 1.0;
    at = vec2(v_ndc.x + slope.x * 0.02, u_horizon - over + slope.y * 0.07 * min(1.0, down * 6.0));
  }
  float up = max(0.0, at.y - u_horizon);
  vec3 c = milkyway(at) * u_stars * u_band * smoothstep(0.0, 0.35, up + 0.05);
  // Cahaya malam yang tersisa di cakrawala, dan bukit jauh yang menutup garisnya.
  c += vec3(0.016, 0.027, 0.046) * exp(-up * 3.2) + vec3(0.062, 0.040, 0.022) * exp(-up * 13.0);
  float bearing = atan(at.x * u_lens.x) + u_yaw;
  float ridge = texture2D(u_noise, vec2(bearing * 0.55, 0.31)).r * 0.6 + texture2D(u_noise, vec2(bearing * 2.6, 0.77)).g * 0.16;
  ridge = max(0.0, ridge - 0.26) * 0.085;
  c = mix(c, vec3(0.0035, 0.0048, 0.0075), 1.0 - smoothstep(ridge - 0.002, ridge + 0.002, up));
  if (over < 0.0) c = c * mix(0.74, 0.13, smoothstep(0.0, 0.2, down)) + vec3(0.0008, 0.0014, 0.0024);`;

export class WorksView {
  constructor({ projects, at = 0 }) {
    this.anchor = ".work-area";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(33, 1, 0.1, 40);
    this.target = at;
    this.at = at;
    this.pull = 0;
    this.sway = new Vector2();
    this.water = { u_horizon: { value: -0.3 }, u_eye: { value: EYE }, u_yaw: { value: 0 }, u_lens: { value: new Vector2(1, 1) } };
    this.sky = new Sky(this.scene, {
      milky: [0.2, 0.5, 50], band: 0.8, stars: 1, uniforms: this.water, head: WATER, paint: PAINT,
      points: { head: "uniform float u_horizon;", mask: "smoothstep(u_horizon + 0.03, u_horizon + 0.3, at.y)" },
    });
    this.time = { value: 0 };

    const plane = new PlaneGeometry(1, 1, 40, 1);
    this.works = projects.map((project) => {
      const group = new Group();
      const phone = project.device === "phone";
      const panels = (phone ? project.screens : [project.screens[0]]).map((_, index) => {
        const shared = {
          u_size: { value: new Vector2(WIDE.width, WIDE.height) }, u_shift: { value: 0 }, u_near: { value: 0 }, u_bend: { value: 2.3 }, u_base: { value: 0.07 },
          u_a: { value: null }, u_b: { value: null }, u_mix: { value: 0 }, u_lit: { value: 1 }, u_round: { value: phone ? 0.05 : 0.022 }, u_time: this.time, u_noise: { value: noiseTexture() },
        };
        const mesh = (mirror) => {
          const item = new Mesh(plane, new ShaderMaterial({ uniforms: { ...shared, u_mirror: { value: mirror } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, side: DoubleSide, depthWrite: false, toneMapped: false }));
          item.frustumCulled = false;
          item.renderOrder = mirror ? 1 : 2;
          group.add(item);
          return item;
        };
        return { index, shared, meshes: [mesh(1), mesh(0)], shown: phone ? index : 0 };
      });
      this.scene.add(group);
      return { group, panels, phone, screens: project.screens, maps: [], chosen: 0 };
    });

    const first = async (work, index) => {
      const map = await load(work.screens[index].src);
      this.upload?.(map);
      work.maps[index] = map;
      this.dress(work);
      this.wake?.();
    };
    const order = [...this.works].sort((a, b) => Math.abs(this.works.indexOf(a) - at) - Math.abs(this.works.indexOf(b) - at));
    this.ready = Promise.all([
      this.sky.ready, first(order[0], 0),
      // Bintang yang sama, dibalik di permukaan air.
      starPoints(this.sky.uniforms, { head: "uniform float u_horizon;", place: "at.y = 2.0 * u_horizon - at.y;", mask: "smoothstep(u_horizon - 0.02, u_horizon - 0.2, at.y) * 0.32" })
        .then((points) => { points.renderOrder = -7; this.mirrored = points; this.scene.add(points); }),
    ]);
    // Layar lain baru diunduh saat halaman ini didatangi, yang paling dekat dulu.
    this.rest = async () => {
      for (const work of order) if (!work.maps[0]) await first(work, 0);
      for (const work of order) for (let i = 1; i < work.screens.length && !this.gone; i += 1) await first(work, i);
    };
  }

  // Memasang gambar ke tiap panel; ponsel berjejer empat di layar lebar, satu saja di layar tegak.
  dress(work) {
    const row = work.phone && !this.tall;
    for (const panel of work.panels) {
      const wanted = work.maps[row ? panel.index : work.chosen] ?? work.maps[0];
      if (!wanted) { panel.meshes.forEach((mesh) => { mesh.visible = false; }); continue; }
      const { u_a, u_b, u_mix } = panel.shared;
      panel.meshes.forEach((mesh) => { mesh.visible = row || panel.index === 0; });
      if (!u_a.value) { u_a.value = wanted; u_b.value = wanted; } else if (u_b.value !== wanted) {
        if (u_mix.value > 0.5) u_a.value = u_b.value;
        u_b.value = wanted;
        u_mix.value = 0;
      }
    }
  }

  resize(width, height, anchor) {
    const box = anchor ?? { x: 0, y: 0, width, height };
    this.tall = width / height < 0.9;
    const scale = this.tall ? Math.min((width * 0.84) / WIDE.width, (box.height * 0.7) / WIDE.height) : Math.min((width * 0.54) / WIDE.width, (box.height * 0.76) / WIDE.height);
    const shore = box.y + box.height * (this.tall ? 0.76 : 0.84); // garis air di kaki layar
    const horizon = shore - EYE * scale;
    const tan = height / (2 * scale * FAR);
    this.camera.fov = (Math.atan(tan) * 2) / DEG;
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - horizon, width, height);
    this.camera.updateProjectionMatrix();
    this.water.u_horizon.value = 1 - (horizon / height) * 2;
    this.water.u_lens.value.set((tan * width) / height, tan);
    this.sky.resize(width, height, this.tall ? 56 : 42);
    this.sky.look(new Quaternion()); // langit digantung untuk proyek pertama, lalu ikut menoleh

    const room = (box.height * 0.74) / scale;
    this.works.forEach((work) => {
      work.half = WIDE.width / 2;
      if (work.phone) {
        const high = this.tall ? Math.min(room, 2.3) : 1.05;
        const wide = high * (780 / 1688);
        work.panels.forEach((panel) => {
          panel.shared.u_size.value.set(wide, high);
          panel.shared.u_shift.value = this.tall ? 0 : (panel.index - 1.5) * (wide + 0.07);
        });
        work.half = this.tall ? wide / 2 : wide * 2 + 0.105;
      }
      this.dress(work);
    });
    // Jarak antarproyek dihitung dari lebar layarnya, supaya tetangganya selalu mengintip di tepi.
    this.angles = [];
    this.works.forEach((work, index) => {
      const before = this.works[index - 1];
      const angle = before ? this.angles[index - 1] + (before.half + work.half + (this.tall ? 0.09 : 0.45)) / FAR : 0;
      this.angles.push(angle);
      work.group.position.set(Math.sin(angle) * FAR, -EYE, -Math.cos(angle) * FAR);
      work.group.rotation.y = -angle;
    });
  }

  bearing(at) {
    const index = clamp(Math.floor(at), 0, this.angles.length - 2);
    return this.angles[index] + (this.angles[index + 1] - this.angles[index]) * (at - index);
  }

  go(index) { this.target = index; this.pull = 0; this.wake?.(); }

  // Tarikan jari: di ujung kiri dan kanan terasa tertahan.
  lean(amount) {
    const last = this.works.length - 1;
    const blocked = (amount < 0 && this.target === 0) || (amount > 0 && this.target === last);
    this.pull = clamp(amount, -1, 1) * (blocked ? 0.14 : 0.8);
    this.wake?.();
  }

  select(index, screen) {
    const work = this.works[index];
    work.chosen = screen;
    this.dress(work);
    this.wake?.();
  }

  update({ step, time, calm, pointer, here, moving }) {
    if (here && !moving && this.rest) { this.rest().catch(() => {}); this.rest = null; }
    const goal = this.target + this.pull;
    this.at = calm ? goal : damp(this.at, goal, this.pull ? 14 : 5.2, step);
    if (Math.abs(goal - this.at) > 0.0004) this.wake?.();
    const lean = pointer.active && !calm;
    this.sway.x = damp(this.sway.x, lean ? pointer.x : 0, 2, step);
    this.sway.y = damp(this.sway.y, lean ? pointer.y : 0, 2, step);
    const yaw = this.bearing(this.at) + this.sway.x * 0.018;
    this.camera.position.set(this.sway.x * 0.05, this.sway.y * 0.012, 0);
    this.camera.rotation.set(0, -yaw, 0);
    this.camera.updateMatrixWorld();
    this.water.u_yaw.value = yaw;
    this.time.value = calm ? 0 : time % 3600;
    this.sky.uniforms.u_time.value = this.time.value;
    this.sky.look(this.camera.quaternion);

    this.works.forEach((work, index) => {
      const near = clamp(1 - Math.abs(this.at - index));
      const row = work.phone && !this.tall;
      for (const panel of work.panels) {
        const { u_mix, u_lit, u_near } = panel.shared;
        u_mix.value = calm ? 1 : damp(u_mix.value, 1, 6, step);
        const picked = !row || panel.index === work.chosen;
        const lit = (0.26 + 0.7 * near) * (picked ? 1 : 0.5 + 0.5 * (1 - near));
        u_lit.value = calm ? lit : damp(u_lit.value, lit, 6, step);
        u_near.value = calm ? 0 : damp(u_near.value, row && picked ? 0.14 * near : 0, 5, step);
      }
    });
  }

  dispose() {
    this.gone = true;
    this.sky.dispose();
    this.mirrored?.geometry.dispose();
    this.mirrored?.material.dispose();
    for (const work of this.works) {
      work.maps.forEach((map) => map?.dispose());
      work.panels.forEach((panel) => panel.meshes.forEach((mesh) => { mesh.geometry.dispose(); mesh.material.dispose(); }));
    }
  }
}
