import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4,
} from "three";
import { damp, smooth } from "./shared.js";
import { applyDay, DAY_LENGTH, dayUniforms } from "./sawah/day.js";
import { Kites } from "./sawah/kites.js";
import { bird, DESK, LAMP, props } from "./sawah/props.js";
import { random } from "./sawah/random.js";
import { FINISH, LIGHT, noiseTexture, SKY, WIND } from "./sawah/shaders.js";
import { groundY, terrain } from "./sawah/terrain.js";

/*
 * Sawah terasering dengan satu hari penuh di dalamnya. Dipakai tiga kali: pembuka (jam bebas diputar),
 * layang-layang saat senja, dan malam untuk kontak.
 */
const SHOTS = {
  // Kamera, titik yang dilihat, sudut pandang; `tall` untuk layar tegak.
  hero: { from: [0, 4.9, 14.5], to: [0.4, 3.7, -20], fov: 40, tall: { from: [3.4, 5.6, 15], to: [5.2, 4.7, -20], fov: 54 } },
  kites: { from: [-3, 4.3, 13], to: [-2, 8, -20], fov: 44, tall: { from: [-3, 4.3, 13], to: [-3, 7.4, -20], fov: 60 } },
  night: { from: [1.2, 2.8, 3.5], to: [2.6, 2.6, -20], fov: 40, tall: { from: [6, 3.4, 6], to: [8.2, -6.6, -20], fov: 52 } },
};
const RIPPLES = 5;

export class SawahView {
  constructor({ shot = "hero", time = 0, intro = false, kites = null, anchor = null } = {}) {
    this.shot = SHOTS[shot];
    this.anchor = anchor;
    this.time = time;
    this.goal = time;
    this.intro = intro ? 0 : 1;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(40, 1, 0.2, 400);
    const compact = window.innerWidth < 760 || (navigator.hardwareConcurrency ?? 8) <= 4;

    this.shared = {
      ...dayUniforms(),
      u_time: { value: 0 }, u_noise: { value: noiseTexture() }, u_lampPos: { value: LAMP.clone() },
      u_hand: { value: new Vector4(0, 0, 0, 0) }, u_gust: { value: 0 }, u_pixel: { value: 1 },
      u_ripples: { value: Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -99, 0)) },
    };
    applyDay(this.shared, time);
    this.material = (vertexShader, fragmentShader, options = {}) => new ShaderMaterial({ uniforms: this.shared, vertexShader, fragmentShader, ...options });

    const { earth, water, tufts } = terrain(compact);
    this.addSky();
    this.addGround(earth, water);
    this.addTufts(tufts);
    this.addProps();
    this.addBirds();
    this.addMist();
    this.addFireflies(shot === "night" ? 150 : 60);
    if (kites) { this.kites = new Kites(kites, this); this.scene.add(this.kites.group); }

    this.hand = new Vector3();
    this.strength = 0;
    this.lean = { x: 0, y: 0 };
    this.nextRipple = 0;
    this.lastRipple = new Vector3();
  }

  mesh(geometry, material, order = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }

  addSky() {
    // Digambar terakhir supaya piksel yang tertutup tanah tidak dihitung.
    const material = this.material(/* glsl */ `
      varying vec3 v_dir;
      void main() { v_dir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }
    `, `${SKY}
      varying vec3 v_dir;
      void main() { gl_FragColor = vec4(landscape(normalize(v_dir), 1.0), 1.0); ${FINISH} }
    `, { side: BackSide, depthWrite: false });
    this.mesh(new SphereGeometry(10, 32, 20), material, 5);
  }

  addGround(earth, water) {
    this.mesh(earth, this.material(/* glsl */ `
      attribute float grass; varying vec3 v_pos, v_normal; varying float v_grass;
      void main() { v_pos = position; v_normal = normal; v_grass = grass; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
    `, `${SKY}${LIGHT}
      varying vec3 v_pos, v_normal; varying float v_grass;
      void main() {
        float a = texture2D(u_noise, v_pos.xz * 0.13).r;
        float b = texture2D(u_noise, vec2(v_pos.x + v_pos.z, v_pos.y * 2.4) * 0.42).g;
        vec3 soil = mix(vec3(0.085, 0.05, 0.03), vec3(0.17, 0.1, 0.055), b);
        vec3 leaf = mix(vec3(0.07, 0.15, 0.03), vec3(0.2, 0.3, 0.06), a * 0.7 + b * 0.4);
        vec3 albedo = mix(soil, leaf, smoothstep(0.12, 0.5, v_grass + (b - 0.5) * 0.7));
        vec3 n = normalize(v_normal + vec3(a - 0.5, 0.0, b - 0.5) * 0.9);
        vec3 c = shade(albedo, n, v_pos) * (0.5 + 0.5 * smoothstep(0.1, 0.8, v_grass));
        vec3 view = normalize(v_pos - cameraPosition);
        c += leaf * u_key * pow(max(dot(view, u_keyDir), 0.0), 3.0) * 0.5 * v_grass;
        gl_FragColor = vec4(haze(c, v_pos), 1.0); ${FINISH}
      }
    `, { side: DoubleSide }));

    this.mesh(water, this.material(/* glsl */ `
      attribute vec2 plot; varying vec3 v_pos; varying vec2 v_plot;
      void main() { v_pos = position; v_plot = plot; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }
    `, `${SKY}${LIGHT}
      uniform vec4 u_ripples[${RIPPLES}];
      varying vec3 v_pos; varying vec2 v_plot;
      void main() {
        vec3 view = v_pos - cameraPosition;
        float far = length(view);
        view /= far;
        vec2 q = v_pos.xz * 0.11;
        vec2 slope = (texture2D(u_noise, q + u_time * vec2(0.011, 0.006)).rg - 0.5) * 0.05
          + (texture2D(u_noise, q * 3.7 - u_time * vec2(0.012, 0.018)).ba - 0.5) * 0.034;
        slope *= 1.0 / (1.0 + far * 0.03);
        for (int i = 0; i < ${RIPPLES}; i++) {
          vec2 away = v_pos.xz - u_ripples[i].xy;
          float r = length(away);
          float age = u_time - u_ripples[i].z;
          float ring = sin((r - age * 2.1) * 8.0) * exp(-abs(r - age * 2.1) * 2.4) * exp(-age * 1.1) * step(0.0, age);
          slope += away / (r + 0.05) * ring * 0.11;
        }
        vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
        vec3 ray = reflect(view, n);
        ray.y = abs(ray.y) + 0.004;
        float fresnel = 0.2 + 0.8 * pow(1.0 - max(dot(-view, n), 0.0), 3.0);
        vec3 mud = shade(vec3(0.1, 0.075, 0.05), vec3(0.0, 1.0, 0.0), v_pos);
        vec3 c = mix(mud, landscape(normalize(ray), 0.0), fresnel);
        c += u_key * pow(max(dot(ray, u_keyDir), 0.0), 420.0) * 1.6;

        // Pantulan lampu saung memanjang di air.
        vec3 mirror = vec3(u_lampPos.x, 2.0 * v_pos.y - u_lampPos.y, u_lampPos.z) - cameraPosition;
        vec2 off = normalize(mirror).xy / max(-normalize(mirror).z, 0.1) - (view.xy + slope * vec2(1.2, 2.0)) / max(-view.z, 0.1);
        c += vec3(1.0, 0.55, 0.2) * u_lamp * exp(-abs(off.x) * 90.0 - abs(off.y) * 13.0) * 0.8;

        // Petak yang sudah hijau; di kejauhan rumpunnya cukup berupa warna.
        float lush = smoothstep(0.5, 0.85, v_plot.x) * 0.94 + step(0.2, v_plot.x) * (1.0 - step(0.5, v_plot.x)) * smoothstep(16.0, 48.0, far) * 0.4;
        float blade = texture2D(u_noise, v_pos.xz * vec2(0.9, 0.5)).g;
        vec3 leaf = mix(vec3(0.1, 0.2, 0.035), vec3(0.24, 0.33, 0.05), v_plot.y * 0.6 + blade * 0.5);
        leaf = mix(leaf, vec3(0.42, 0.29, 0.06), step(0.95, v_plot.x) * 0.8);
        vec3 field = shade(leaf, normalize(vec3(blade - 0.5, 1.2, blade - 0.5)), v_pos) * (0.55 + 0.55 * blade);
        field += leaf * u_key * pow(max(dot(view, u_keyDir), 0.0), 4.0) * 0.8;
        c = mix(c, field, lush);
        gl_FragColor = vec4(haze(c, v_pos), 1.0); ${FINISH}
      }
    `, { side: DoubleSide }));
  }

  addTufts(geometry) {
    this.mesh(geometry, this.material(`
      uniform float u_time;
      attribute float along; attribute vec4 root, look; varying vec3 v_pos; varying float v_along, v_tone, v_seed;
      ${WIND}
      void main() {
        float c = cos(root.w), s = sin(root.w);
        vec3 p = position * vec3(look.y, 1.0, look.y);
        p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) * look.x;
        p.xz += wind(root.xyz, look.w) * along * along * look.x;
        p.y *= 1.0 - 0.2 * along * exp(-dot(root.xz - u_hand.xz, root.xz - u_hand.xz) * 0.32) * u_hand.w;
        v_pos = root.xyz + p; v_along = along; v_tone = look.z; v_seed = look.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(v_pos, 1.0);
      }
    `, `${SKY}${LIGHT}
      varying vec3 v_pos; varying float v_along, v_tone, v_seed;
      void main() {
        vec3 young = mix(vec3(0.09, 0.2, 0.03), vec3(0.3, 0.44, 0.06), v_tone);
        vec3 leaf = mix(young, vec3(0.62, 0.43, 0.1), smoothstep(0.92, 1.0, v_tone));
        leaf *= (0.4 + 0.75 * v_along) * (0.8 + 0.4 * v_seed);
        vec3 view = normalize(v_pos - cameraPosition);
        vec3 c = shade(leaf, normalize(vec3(v_seed - 0.5, 1.5, 0.35)), v_pos);
        // Daun tembus cahaya saat matahari ada di belakangnya.
        c += leaf * u_key * (pow(max(dot(view, u_keyDir), 0.0), 3.0) * 1.5 + 0.12) * v_along;
        gl_FragColor = vec4(haze(c, v_pos), 1.0); ${FINISH}
      }
    `, { side: DoubleSide }));
  }

  addProps() {
    this.mesh(props(), this.material(`
      uniform float u_time;
      attribute vec3 tint; attribute vec2 extra; varying vec3 v_pos, v_normal, v_tint; varying vec2 v_extra;
      ${WIND}
      void main() {
        vec3 p = position;
        float s = extra.y * extra.y;
        p += vec3(sin(u_time * 1.1 + position.x * 0.5) * 0.12, sin(u_time * 1.7 + position.z * 2.0 + position.x) * 0.1, cos(u_time * 1.3 + position.z) * 0.08) * s * (1.0 + u_gust * 2.0);
        v_pos = p; v_normal = normal; v_tint = tint; v_extra = extra;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `, `${SKY}${LIGHT}
      varying vec3 v_pos, v_normal, v_tint; varying vec2 v_extra;
      void main() {
        vec3 view = normalize(v_pos - cameraPosition);
        vec3 n = normalize(v_normal);
        if (dot(n, view) > 0.0) n = -n;
        vec3 c = shade(v_tint, n, v_pos);
        c += v_tint * u_key * pow(max(dot(view, u_keyDir), 0.0), 4.0) * step(0.001, v_extra.y) * 1.3;
        c += u_key * pow(1.0 - max(dot(-view, n), 0.0), 4.0) * max(dot(view, u_keyDir), 0.0) * 0.14;
        c = haze(c, v_pos);
        c = mix(c, v_tint * (0.55 + u_lamp * 1.5), v_extra.x);
        gl_FragColor = vec4(c, 1.0); ${FINISH}
      }
    `, { side: DoubleSide }));

    // Cahaya lampu dan layar laptop yang merembes ke udara.
    const glow = new PlaneGeometry(1, 1);
    for (const [spot, size, color] of [[LAMP, 6, "1.0, 0.56, 0.2"], [DESK, 1.9, "0.4, 0.7, 1.0"]]) {
      const mesh = this.mesh(glow, this.material(`
        varying vec2 v_uv;
        void main() { v_uv = uv * 2.0 - 1.0; vec4 p = viewMatrix * vec4(${spot.toArray().map((n) => n.toFixed(3)).join(", ")}, 1.0); p.xy += position.xy * ${size.toFixed(1)}; p.z += 0.8; gl_Position = projectionMatrix * p; }
      `, `
        uniform float u_lamp; varying vec2 v_uv;
        void main() { float r = max(1.0 - length(v_uv), 0.0); gl_FragColor = vec4(vec3(${color}) * (pow(r, 3.0) * 0.42 + pow(r, 12.0) * 0.5) * u_lamp, 1.0); }
      `, { transparent: true, depthWrite: false, blending: AdditiveBlending }), 8);
      mesh.name = "cahaya";
    }
  }

  addBirds() {
    const source = bird();
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute("position", source.attributes.position);
    const next = random(5);
    // Terbang membentuk huruf V yang tidak terlalu rapi.
    const place = Array.from({ length: 9 }, (_, i) => {
      const wing = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
      return [-Math.abs(wing) * 1.35 + next() * 0.5, next() * 0.7, wing * 1.15 + next() * 0.4, next()];
    }).flat();
    geometry.setAttribute("spot", new InstancedBufferAttribute(new Float32Array(place), 4));
    geometry.instanceCount = 9;
    this.mesh(geometry, this.material(`
      uniform float u_time; attribute vec4 spot; varying vec3 v_pos;
      void main() {
        float trip = mod(u_time * 0.021 + 0.36, 1.0);
        float beat = sin(u_time * 7.0 + spot.w * 6.0) * (0.55 + 0.45 * sin(u_time * 0.8 + spot.w * 5.0));
        vec3 p = position;
        p.y += abs(position.z) * beat * 0.75;
        p += vec3(spot.x, spot.y - abs(p.z) * 0.1 + sin(u_time + spot.w * 6.0) * 0.18, spot.z);
        p += vec3(mix(-46.0, 52.0, trip), 8.0 + 3.0 * sin(trip * 6.0), -36.0 - 14.0 * trip);
        v_pos = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `, `${SKY}${LIGHT}
      varying vec3 v_pos;
      void main() { gl_FragColor = vec4(haze(vec3(0.9) * (u_sky * 0.75 + u_key * 0.22), v_pos), 1.0); ${FINISH} }
    `, { side: DoubleSide }));
  }

  addMist() {
    const geometry = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(1, 1);
    geometry.setIndex(plane.index);
    geometry.setAttribute("position", plane.attributes.position);
    geometry.setAttribute("uv", plane.attributes.uv);
    const banks = [[-14, -3.4, -24, 46], [12, -4.6, -34, 54], [-4, -6, -46, 80], [22, -3, -50, 60], [-26, -3.4, -52, 60], [2, -8, -62, 110]];
    geometry.setAttribute("bank", new InstancedBufferAttribute(new Float32Array(banks.flat()), 4));
    geometry.instanceCount = banks.length;
    this.mesh(geometry, this.material(`
      attribute vec4 bank; varying vec2 v_uv; varying float v_seed;
      void main() { v_uv = uv; v_seed = bank.x; gl_Position = projectionMatrix * viewMatrix * vec4(bank.xyz + vec3(position.x * bank.w, position.y * bank.w * 0.17, 0.0), 1.0); }
    `, `${SKY}
      uniform float u_lamp; varying vec2 v_uv; varying float v_seed;
      void main() {
        vec2 q = v_uv * vec2(0.5, 0.16) + vec2(v_seed * 0.13 + u_time * 0.0035, v_seed * 0.07);
        float n = texture2D(u_noise, q).r * 0.65 + texture2D(u_noise, q * 2.6 + u_time * 0.003).b * 0.35;
        vec2 edge = smoothstep(vec2(0.0), vec2(0.34, 0.5), v_uv) * smoothstep(vec2(0.0), vec2(0.34, 0.5), 1.0 - v_uv);
        gl_FragColor = vec4(u_fog, smoothstep(0.32, 0.8, n) * edge.x * edge.y * 0.8); ${FINISH}
      }
    `, { transparent: true, depthWrite: false }), 6);
  }

  addFireflies(count) {
    const next = random(33);
    const spots = [];
    for (let i = 0; i < count; i += 1) {
      const x = (next() - 0.42) * 26;
      const z = 8 - next() * 30;
      spots.push(x, groundY(x, z) + 0.5 + next() ** 1.6 * 3.2, z, next());
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("spot", new BufferAttribute(new Float32Array(spots), 4));
    const points = new Points(geometry, this.material(`
      uniform float u_time, u_fireflies, u_pixel; uniform vec4 u_hand; attribute vec4 spot; varying float v_on;
      void main() {
        float s = spot.w * 40.0;
        vec3 p = spot.xyz + vec3(sin(u_time * 0.5 + s) + sin(u_time * 0.23 + s * 2.0), sin(u_time * 0.7 + s * 1.7) * 0.5, cos(u_time * 0.41 + s) + sin(u_time * 0.31 + s)) * 0.8;
        // Sebagian mendekat ke kursor.
        vec3 target = u_hand.xyz + vec3(sin(u_time * 1.6 + s), 1.0 + 0.6 * sin(u_time * 1.9 + s * 1.3), cos(u_time * 1.4 + s * 1.9)) * (0.5 + spot.w);
        p = mix(p, target, u_hand.w * 0.75 * step(distance(p, u_hand.xyz), 6.5) * step(0.4, fract(s)));
        v_on = u_fireflies * smoothstep(-0.2, 0.8, sin(u_time * (0.9 + spot.w) + s));
        vec4 view = viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(u_pixel * 0.16 / -view.z, 2.0, 60.0) * (v_on > 0.01 ? 1.0 : 0.0);
        gl_Position = projectionMatrix * view;
      }
    `, `
      varying float v_on;
      void main() { float r = max(1.0 - length(gl_PointCoord * 2.0 - 1.0), 0.0); gl_FragColor = vec4((vec3(0.85, 1.0, 0.3) * pow(r, 2.0) * 0.55 + vec3(1.0, 1.0, 0.75) * pow(r, 8.0)) * v_on, 1.0); }
    `, { transparent: true, depthWrite: false, blending: AdditiveBlending }));
    points.frustumCulled = false;
    points.renderOrder = 9;
    this.scene.add(points);
  }

  setTheme() {}

  setTime(time, instant = false) {
    // Selalu lewat jalan terdekat di lingkaran hari.
    const turn = ((time - this.goal) % DAY_LENGTH + DAY_LENGTH * 1.5) % DAY_LENGTH - DAY_LENGTH / 2;
    this.goal += turn;
    this.intro = 1;
    if (instant) this.time = this.goal;
    this.wake?.();
  }

  // Selama ditahan, hari berjalan maju.
  hold(on) { this.held = on; this.wake?.(); }

  resize(width, height, anchor) {
    const aspect = width / height;
    const { shot } = this;
    this.frame = aspect < 0.9 ? shot.tall : shot;
    this.camera.aspect = aspect;
    this.camera.fov = this.frame.fov;
    this.size = { width, height };
    this.kites?.arrange(anchor);
  }

  // Titik di tanah yang ditunjuk kursor.
  pick(x, y) {
    const ray = new Vector3(x, y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    if (ray.y > -0.02) return null;
    for (let distance = 2; distance < 60; distance += 0.4) {
      const point = this.camera.position.clone().addScaledVector(ray, distance);
      if (point.y <= groundY(point.x, point.z)) return point;
    }
    return null;
  }

  ripple(point) {
    this.shared.u_ripples.value[this.nextRipple].set(point.x, point.z, this.shared.u_time.value, 0);
    this.nextRipple = (this.nextRipple + 1) % RIPPLES;
    this.lastRipple.copy(point);
  }

  tap(x, y) { const point = this.pick(x, y); if (point) this.ripple(point); this.wake?.(); }

  // Posisi titik dunia dalam persen canvas, untuk label HTML.
  locate(point) {
    const at = point.clone().project(this.camera);
    return { x: (at.x * 0.5 + 0.5) * 100, y: (0.5 - at.y * 0.5) * 100 };
  }
  desk() { return this.locate(DESK); }

  update({ step, time, calm, pointer }) {
    const { shared } = this;
    shared.u_time.value = calm ? 40 : time % 3600;
    shared.u_pixel.value = this.size.height * 2;

    if (calm && this.intro < 1) { this.intro = 1; this.goal = 1; this.time = this.goal; }
    if (this.intro < 1) {
      // Matahari terbit saat halaman dibuka.
      this.intro = Math.min(1, this.intro + step / 5.2);
      this.time = smooth(this.intro);
      this.goal = this.time;
    }
    if (this.held) this.goal += step * 0.62;
    this.time = calm ? this.goal : damp(this.time, this.goal, 3.2, step);
    applyDay(shared, this.time);
    this.onTime?.(((this.time % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH, this.intro);

    const active = pointer.inside && !calm;
    this.lean.x = damp(this.lean.x, active ? pointer.x : 0, 2.2, step);
    this.lean.y = damp(this.lean.y, active ? pointer.y : 0, 2.2, step);
    const settle = 1 - smooth(this.intro);
    const { from, to, fov } = this.frame;
    this.camera.position.set(from[0] + this.lean.x * 0.55, from[1] + this.lean.y * 0.22 + settle * 2.6, from[2] + settle * 5);
    this.camera.fov = fov;
    this.camera.lookAt(to[0] + this.lean.x * 1.1, to[1] + this.lean.y * 0.5, to[2]);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    const point = active ? this.pick(pointer.x, pointer.y) : null;
    if (point) {
      const speed = point.distanceTo(this.hand);
      this.hand.lerp(point, 1 - Math.exp(-9 * step));
      if (speed > 0.2 && point.distanceTo(this.lastRipple) > 1.3) this.ripple(point);
    }
    this.strength = damp(this.strength, point ? 1 : 0, 4, step);
    shared.u_hand.value.set(this.hand.x, this.hand.y, this.hand.z, this.strength);
    shared.u_gust.value = damp(shared.u_gust.value, this.held ? 1 : 0, 2.5, step);
    this.kites?.update({ step, time: shared.u_time.value, calm });
  }

  dispose() {
    // Bentuk tanah dan benda dipakai bersama, jadi hanya material yang dibuang.
    this.scene.traverse((object) => object.material?.dispose());
    this.kites?.dispose();
  }
}
