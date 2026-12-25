import {
  AdditiveBlending, Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3,
} from "three";
import { damp, smooth } from "./shared.js";
import { Backdrop } from "./space/backdrop.js";
import { island, pebble } from "./space/props.js";
import { random } from "./space/random.js";
import { noiseTexture } from "./space/shaders.js";

/*
 * Mengorbit rendah di atas planet. Pembuka: matahari terbit dari balik lengkungnya, dan harinya bisa diputar.
 * Kontak: sisi malam planet yang sama, dengan antena yang mengirim sinyal.
 */
const DEG = Math.PI / 180;
const PLANET = 20;
const SHOTS = {
  // `limb` = tinggi tepi planet terhadap tengah layar (derajat), `rock` = letak dan ukuran asteroid.
  hero: { wide: { fov: 38, limb: -3.4, arc: 56, rock: [3.05, -1.75, -9.2], size: 0.82, sun: 6.5 }, tall: { fov: 58, limb: -4, arc: 50, rock: [0.72, -2.45, -9.4], size: 0.74, sun: 4 }, kind: "bendera" },
  night: { wide: { fov: 38, limb: -6, arc: 56, rock: [2.7, -1.35, -8.6], size: 0.95, sun: -30 }, tall: { fov: 58, limb: -7, arc: 50, rock: [0.5, 2.0, -9.8], size: 0.68, sun: -30 }, kind: "antena" },
};
export const SUNRISE = -2.6; // tinggi matahari saat setengah terbit

const SHADE = /* glsl */ `
uniform vec3 u_sunDir, u_sunCol, u_fill, u_sky, u_screen;
uniform float u_sunUp;
vec3 shade(vec3 albedo, vec3 n, vec3 p, vec3 view, float gloss) {
  vec3 light = mix(u_fill, u_sky, n.y * 0.5 + 0.5);
  float ndl = dot(n, u_sunDir);
  light += u_sunCol * max(ndl, 0.0) * u_sunUp;
  vec3 to = u_screen - p;
  float r = dot(to, to);
  light += vec3(0.34, 0.68, 1.0) * max(dot(n, normalize(to)), 0.0) * 0.5 / (0.12 + r * 1.6);
  vec3 c = albedo * light;
  float rim = pow(1.0 - max(dot(-view, n), 0.0), 3.0);
  c += u_sunCol * rim * smoothstep(-0.35, 0.5, ndl) * u_sunUp * (0.35 + gloss * 0.6);
  c += u_sky * rim * 0.5;
  vec3 h = normalize(u_sunDir - view);
  c += u_sunCol * pow(max(dot(n, h), 0.0), 60.0) * gloss * u_sunUp;
  vec3 g = normalize(normalize(to) - view);
  c += vec3(0.4, 0.75, 1.0) * pow(max(dot(n, g), 0.0), 34.0) * gloss * 0.9 / (0.6 + r);
  return c;
}`;

export class OrbitView {
  constructor({ shot = "hero", intro = false } = {}) {
    this.shot = SHOTS[shot];
    this.night = shot === "night";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(38, 1, 0.1, 100);
    this.backdrop = new Backdrop({
      kind: 0, lod: 0.6, spin: 2.2, deep: ["#080419"], nebA: ["#4a37b4", 0.42], nebB: ["#d65a96", 0.2], air: ["#3f93ff", 1.1], dusk: ["#ff7631", 1.7], sunCol: ["#fff1de", 1.55],
    });
    this.scene.add(this.backdrop.mesh);
    const { uniforms } = this.backdrop;

    const { geometry, screen, feed } = island(this.shot.kind);
    this.light = {
      u_sunDir: uniforms.u_sunDir, u_sunUp: uniforms.u_sunUp, u_time: uniforms.u_time, u_noise: { value: noiseTexture() },
      u_sunCol: { value: new Color("#ffc58c").multiplyScalar(2.3) }, u_fill: { value: new Color() }, u_sky: { value: new Color("#8a86cf").multiplyScalar(this.night ? 0.62 : 0.5) },
      u_screen: { value: new Vector3() },
    };
    const solid = (vertexHead, body) => new ShaderMaterial({
      uniforms: this.light,
      vertexShader: `${vertexHead}
        varying vec3 v_pos, v_normal, v_tint, v_local; varying vec2 v_extra;
        void main() { ${body} }`,
      fragmentShader: `${SHADE}
        uniform sampler2D u_noise; varying vec3 v_pos, v_normal, v_tint, v_local; varying vec2 v_extra;
        void main() {
          vec3 view = normalize(v_pos - cameraPosition);
          vec3 n = normalize(v_normal);
          if (dot(n, view) > 0.0) n = -n;
          float stone = step(v_extra.x + v_extra.y, 0.001) * step(v_tint.b, 0.3) * step(0.13, v_tint.b);
          // Dibaca dari tiga arah supaya batunya tidak bergaris di sisi yang curam.
          vec3 k = pow(abs(n), vec3(4.0)); k /= k.x + k.y + k.z;
          vec3 w = texture2D(u_noise, v_local.zy * 0.3).rgb * k.x + texture2D(u_noise, v_local.xz * 0.3).rgb * k.y + texture2D(u_noise, v_local.xy * 0.3).rgb * k.z;
          vec3 fine = texture2D(u_noise, v_local.zy * 1.3).rgb * k.x + texture2D(u_noise, v_local.xz * 1.3).rgb * k.y + texture2D(u_noise, v_local.xy * 1.3).rgb * k.z;
          n = normalize(n + ((w - 0.5) * 0.7 + (fine - 0.5) * 1.1) * stone);
          vec3 albedo = v_tint * mix(1.0, 0.3 + w.g * 0.7 + fine.r * 0.75, stone);
          vec3 c = shade(albedo, n, v_pos, view, v_extra.y);
          c = mix(c, v_tint * 1.7, v_extra.x);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: 2,
    });
    this.rock = new Mesh(geometry, solid("attribute vec3 tint; attribute vec2 extra;", `
      vec4 p = modelMatrix * vec4(position, 1.0);
      v_pos = p.xyz; v_local = position; v_normal = mat3(modelMatrix) * normal; v_tint = tint; v_extra = extra;
      gl_Position = projectionMatrix * viewMatrix * p;`));
    this.rock.frustumCulled = false;
    this.scene.add(this.rock);
    this.screen = screen;
    this.feed = feed;

    // Kerikil yang ikut mengorbit.
    const next = random(8);
    const stones = new InstancedBufferGeometry().copy(pebble());
    const count = 22;
    const spot = [];
    for (let i = 0; i < count; i += 1) spot.push((next() - 0.5) * 9.5, (next() - 0.62) * 3.4, (next() - 0.6) * 5, 0.025 + next() ** 4 * 0.17);
    stones.setAttribute("spot", new InstancedBufferAttribute(new Float32Array(spot), 4));
    stones.instanceCount = count;
    this.stones = new Mesh(stones, solid("uniform float u_time; attribute vec4 spot;", `
      float a = u_time * (0.12 + fract(spot.x * 7.3) * 0.3) + spot.x;
      mat3 turn = mat3(cos(a), 0.0, sin(a), 0.0, 1.0, 0.0, -sin(a), 0.0, cos(a));
      vec3 p = (modelMatrix * vec4(spot.xyz + vec3(sin(u_time * 0.05 + spot.y) * 0.4, sin(u_time * 0.13 + spot.x * 3.0) * 0.12, 0.0), 1.0)).xyz + turn * position * spot.w;
      v_pos = p; v_local = position + spot.xyz; v_normal = turn * normal; v_tint = vec3(0.19, 0.14, 0.23); v_extra = vec2(0.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);`));
    this.stones.frustumCulled = false;
    this.scene.add(this.stones);

    if (this.night) this.addSignal();
    this.lean = { x: 0, y: 0 };
    this.height = this.night ? -62 : intro ? -15 : SUNRISE;
    this.goal = this.night ? -62 : SUNRISE;
    this.intro = intro && !this.night ? 0 : 1;
    this.speed = 0;
    this.pulse = 0;
  }

  addSignal() {
    this.signal = { u_time: this.light.u_time, u_from: { value: new Vector3() }, u_pulse: { value: 0 }, u_size: { value: 1 } };
    const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: this.signal,
      vertexShader: "uniform vec3 u_from; uniform float u_size; varying vec2 v_uv; void main() { v_uv = position.xy; vec4 p = viewMatrix * vec4(u_from, 1.0); p.xy += position.xy * u_size; gl_Position = projectionMatrix * p; }",
      fragmentShader: `uniform float u_time, u_pulse; varying vec2 v_uv;
        void main() {
          float r = length(v_uv);
          float a = acos(clamp(dot(v_uv / max(r, 0.001), normalize(vec2(-0.58, 0.81))), -1.0, 1.0));
          float beam = smoothstep(0.62, 0.42, a);
          float wave = fract(r * 5.0 - u_time * (0.5 + u_pulse * 0.4));
          float ring = smoothstep(0.0, 0.05, wave) * smoothstep(0.2, 0.08, wave);
          float fade = smoothstep(0.05, 0.14, r) * pow(max(1.0 - r, 0.0), 1.2);
          gl_FragColor = vec4(vec3(1.0, 0.76, 0.34) * ring * beam * fade * (0.75 + u_pulse * 1.6), 1.0);
        }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    this.scene.add(mesh);
  }

  send() { this.pulse = 1; this.wake?.(); }

  // Selama ditahan, planetnya berputar dan mataharinya terus naik.
  hold(on) { this.held = on; if (on) this.intro = 1; this.wake?.(); }

  resize(width, height) {
    this.frame = width / height < 0.9 ? this.shot.tall : this.shot.wide;
    const { fov, limb, arc, size } = this.frame;
    this.camera.aspect = width / height;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    const angle = (limb - arc) * DEG;
    this.backdrop.uniforms.u_planet.value.set(0, Math.sin(angle) * PLANET, -Math.cos(angle) * PLANET, PLANET * Math.sin(arc * DEG));
    this.rock.scale.setScalar(size);
  }

  // Letak astronot dalam persen layar, untuk label HTML.
  astronaut() {
    const point = this.rock.localToWorld(new Vector3(0, 1.75, 0.2)).project(this.camera);
    return { x: (point.x * 0.5 + 0.5) * 100, y: (0.5 - point.y * 0.5) * 100 };
  }

  update({ step, time, calm, pointer, pan }) {
    const { uniforms } = this.backdrop;
    const clock = calm ? 30 : time % 3600;
    uniforms.u_time.value = clock;

    if (this.intro < 1) {
      this.intro = calm ? 1 : Math.min(1, this.intro + step / 5);
      this.height = calm ? SUNRISE : -15 + (SUNRISE + 15) * smooth(this.intro);
      this.goal = this.height;
    }
    this.speed = damp(this.speed, this.held ? 46 : 0, this.held ? 1.8 : 3.4, step);
    this.goal += this.speed * step;
    this.height = calm ? this.goal : damp(this.height, this.goal, 6, step);
    uniforms.u_spin.value = 2.2 - this.height * DEG * 0.35 - (calm ? 0 : clock * 0.0035);

    const { sun, rock } = this.frame;
    const h = this.height * DEG;
    const a = sun * DEG;
    uniforms.u_sunDir.value.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
    this.backdrop.sunrise(this.camera.position);
    const day = Math.max(0, uniforms.u_sunDir.value.y);
    this.light.u_fill.value.setRGB(0.12 + day * 0.35, 0.1 + day * 0.5, 0.24 + day * 0.75);

    this.lean.x = damp(this.lean.x, pointer.active ? pointer.x : 0, 2, step);
    this.lean.y = damp(this.lean.y, pointer.active ? pointer.y : 0, 2, step);
    // Kamera benar-benar bergeser ke samping saat halaman berpindah, jadi benda dekat bergerak lebih cepat dari langit.
    this.camera.position.set(this.lean.x * 0.35 - pan * 2.6, this.lean.y * 0.16, 0);
    this.camera.rotation.set(this.lean.y * 0.012, -this.lean.x * 0.03 + pan * 0.1, 0);
    this.camera.updateMatrixWorld();

    const bob = calm ? 0 : clock;
    this.rock.position.set(rock[0], rock[1] + Math.sin(bob * 0.5) * 0.07, rock[2]);
    this.rock.rotation.set(Math.sin(bob * 0.31) * 0.03, -0.3 + Math.sin(bob * 0.17) * 0.07, Math.sin(bob * 0.4) * 0.035);
    this.rock.updateMatrixWorld();
    this.stones.position.copy(this.rock.position);
    this.stones.position.y += 0.6;
    this.rock.localToWorld(this.light.u_screen.value.copy(this.screen));
    if (this.signal) {
      this.pulse = damp(this.pulse, 0, 0.7, step);
      this.signal.u_pulse.value = this.pulse;
      this.signal.u_size.value = 4.2;
      this.rock.localToWorld(this.signal.u_from.value.copy(this.feed));
    }
    this.onFrame?.(this.intro);
  }

  dispose() {
    this.scene.traverse((object) => object.material?.dispose());
    this.backdrop.dispose();
  }
}
