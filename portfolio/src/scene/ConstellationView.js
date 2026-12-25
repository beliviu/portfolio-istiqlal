import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3 } from "three";
import { canvasTexture, damp, disposeScene, FONT_SIGN } from "./shared.js";
import { Backdrop } from "./space/backdrop.js";
import { COMMON, noiseTexture, SURFACE } from "./space/shaders.js";

/* Rasi perjalanan: satu planet untuk tiap babak, disambung garis cahaya yang berjalan ke babak sekarang. */
const SPOTS = [
  { at: [-3.55, -1.75], size: 1.12, kind: 0, spin: 1.4, colors: ["#000", "#000", "#000"], air: "#4a9dff" },
  { at: [-1.35, 1.3], size: 0.8, kind: 3, spin: 0, colors: ["#8a3410", "#f7a233", "#ffe9b8"], air: "#ffb04a" },
  { at: [1.05, -0.95], size: 0.86, kind: 2, spin: 2, colors: ["#23408f", "#5a84e6", "#c9dcff"], air: "#6f9cff" },
  { at: [3.35, 1.4], size: 1.3, kind: 1, spin: 0.6, colors: ["#0c4a3c", "#2fae86", "#d8ffe2"], air: "#5affc0", ring: true },
];
const QUAD = 2.5;
const SUN = new Vector3(-0.62, 0.5, 0.6).normalize();

function planet({ kind, colors, air, ring, spin }) {
  const [a, b, c] = colors.map((hex) => ({ value: new Color(hex) }));
  const uniforms = { u_noise: { value: noiseTexture() }, u_time: { value: 0 }, u_spin: { value: spin }, u_sun: { value: SUN }, u_air: { value: new Color(air) }, u_pA: a, u_pB: b, u_pC: c, u_hot: { value: 0 } };
  return new Mesh(new PlaneGeometry(QUAD * 2, QUAD * 2), new ShaderMaterial({
    uniforms,
    defines: { KIND: kind, ...(ring ? { RING: 1 } : {}) },
    vertexShader: "varying vec2 v_at; void main() { v_at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `${COMMON}${SURFACE}
      uniform vec3 u_sun, u_air; uniform float u_spin, u_hot; varying vec2 v_at;
      void main() {
        float r = length(v_at);
        float px = fwidth(r);
        vec3 c = vec3(0.0); float alpha = 0.0;
        // Halo di luar tepi, lebih terang di sisi matahari.
        float lit = smoothstep(-1.0, 1.0, dot(v_at / max(r, 0.001), normalize(u_sun.xy)));
        float fade = smoothstep(${QUAD.toFixed(1)}, 1.4, r);
        c += u_air * (exp(-max(r - 1.0, 0.0) * 9.0) * (0.12 + lit * 0.5) + exp(-max(r - 1.0, 0.0) * 2.4) * (0.1 + u_hot * 0.4)) * fade;
        float inside = smoothstep(px, -px, r - 1.0);
        if (r < 1.0 + px) {
          vec3 n = vec3(v_at, sqrt(max(1.0 - r * r, 0.0)));
          float cs = cos(u_spin), sn = sin(u_spin);
          #if KIND == 1 || KIND == 3
            vec3 m = vec3(n.x * 0.94 + n.y * 0.342, n.y * 0.94 - n.x * 0.342, n.z); m = vec3(m.x * cs - m.z * sn, m.y, m.x * sn + m.z * cs);
          #else
            vec3 m = vec3(n.x, n.y * cs - n.z * sn, n.y * sn + n.z * cs);
          #endif
          Ground g = ground(m, 1.4);
          float sun = dot(n, u_sun) + g.bump * 0.16;
          float day = smoothstep(-0.08, 0.5, sun);
          vec3 body = mix(g.color * 1.9, vec3(1.0), g.cloud * 0.8) * day * 1.35 + g.color * 0.09;
          body += vec3(1.0, 0.56, 0.2) * g.lights * (1.0 - g.cloud) * smoothstep(0.1, -0.1, sun) * 1.4;
          body += u_air * pow(1.0 - n.z, 2.6) * (0.1 + day * 0.9);
          c = mix(c, body, inside); alpha = inside;
        }
        #ifdef RING
          vec2 q = vec2(v_at.x * 0.94 + v_at.y * 0.342, v_at.y * 0.94 - v_at.x * 0.342);
          float rr = length(vec2(q.x, q.y / 0.27));
          float band = smoothstep(1.38, 1.44, rr) * smoothstep(2.2, 2.12, rr) * (0.35 + 0.75 * tex(vec2(rr * 1.6, 0.3), 0.0).g) * (1.0 - 0.8 * smoothstep(0.04, 0.0, abs(rr - 1.84)));
          band *= q.y < 0.0 ? 1.0 : 1.0 - inside;
          c = mix(c, mix(u_pB, u_pC, 0.55) * (0.35 + 0.9 * smoothstep(1.3, -1.0, v_at.x)), band); alpha = max(alpha, band);
        #endif
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, premultipliedAlpha: true, depthWrite: false,
  }));
}

function path(from, to, index) {
  const start = new Vector3(...from.at, 0);
  const end = new Vector3(...to.at, 0);
  const line = end.clone().sub(start);
  const length = line.length();
  const mesh = new Mesh(new PlaneGeometry(length, 0.5), new ShaderMaterial({
    uniforms: { u_time: { value: 0 }, u_len: { value: length }, u_ends: { value: [from.size + 0.22, to.size + 0.22] }, u_index: { value: index } },
    vertexShader: "varying vec2 v_uv; void main() { v_uv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform float u_time, u_len, u_index, u_ends[2]; varying vec2 v_uv;
      void main() {
        float along = v_uv.x * u_len;
        float y = (v_uv.y - 0.5) * 0.5;
        float keep = smoothstep(u_ends[0], u_ends[0] + 0.1, along) * smoothstep(u_ends[1], u_ends[1] + 0.1, u_len - along);
        float dash = smoothstep(0.075, 0.05, abs(fract(along / 0.24) - 0.5) * 0.24);
        float core = smoothstep(0.022, 0.012, abs(y)) * dash;
        float ride = fract(u_time * 0.16) * 4.2 - u_index;
        float spark = exp(-pow((v_uv.x - ride) * u_len, 2.0) * 7.0);
        vec3 c = vec3(1.0, 0.86, 0.62) * (core * 0.75 + spark * (exp(-y * y * 900.0) * 1.8 + exp(-y * y * 90.0) * 0.5));
        gl_FragColor = vec4(c * keep, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  }));
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.position.z = -0.05;
  mesh.rotation.z = Math.atan2(line.y, line.x);
  return mesh;
}

export class ConstellationView {
  constructor({ items }) {
    this.anchor = ".rasi-area";
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(26, 1, 1, 80);
    this.backdrop = new Backdrop({ kind: 2, deep: ["#0d0526"], nebA: ["#7a2f8e", 0.5], nebB: ["#ff6f7f", 0.3], stars: 1.25, haze: 0 });
    this.scene.add(this.backdrop.mesh);
    this.paths = SPOTS.slice(1).map((spot, index) => path(SPOTS[index], spot, index));
    this.planets = SPOTS.map((spot, index) => {
      const group = new Group();
      const body = planet(spot);
      body.scale.setScalar(spot.size);
      const label = new Mesh(new PlaneGeometry(1.7, 0.62), new MeshBasicMaterial({
        transparent: true, depthWrite: false, toneMapped: false,
        map: canvasTexture(512, 188, (context, width, height) => {
          context.font = `128px ${FONT_SIGN}`;
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillStyle = "#fff6e6";
          context.fillText(items[index].label, width / 2, height / 2);
        }),
      }));
      label.position.set(0, -spot.size - (spot.ring ? 0.52 : 0.4), 0.1);
      label.renderOrder = 3;
      group.position.set(...spot.at, 0);
      group.add(body, label);
      return { group, body, spot, grow: 1 };
    });
    this.scene.add(...this.paths, ...this.planets.map(({ group }) => group));
    this.active = -1;
    this.lean = 0;
  }

  highlight(index) { this.active = index; this.wake?.(); }

  resize(width, height, anchor) {
    const box = anchor ?? { x: 0, y: 0, width, height };
    const scale = Math.min(box.width / 10.4, box.height / 7);
    this.distance = height / scale / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.span = width / scale;
    this.camera.aspect = width / height;
    this.camera.near = Math.max(0.5, this.distance * 0.3);
    this.camera.far = this.distance + 30;
    this.camera.setViewOffset(width, height, width / 2 - (box.x + box.width / 2), height / 2 - (box.y + box.height / 2), width, height);
  }

  update({ step, time, calm, pointer, pan }) {
    const clock = calm ? 12 : time % 3600;
    this.backdrop.uniforms.u_time.value = clock;
    this.lean = damp(this.lean, pointer.active && !calm ? pointer.x : 0, 2, step);
    this.camera.position.set(this.lean * 0.5 - pan * this.span * 0.16, 0, this.distance);
    this.camera.rotation.set(0, this.lean * 0.012 + pan * 0.05, 0);
    this.paths.forEach((line) => { line.material.uniforms.u_time.value = clock; });
    this.planets.forEach((item, index) => {
      const { uniforms } = item.body.material;
      const hot = this.active === index;
      item.grow = calm ? 1 : damp(item.grow, hot ? 1.16 : 1, 7, step);
      uniforms.u_time.value = clock;
      uniforms.u_spin.value = item.spot.spin + (calm ? 0 : clock * (index % 2 ? 0.06 : -0.045));
      uniforms.u_hot.value = damp(uniforms.u_hot.value, hot ? 1 : index === SPOTS.length - 1 && !calm ? 0.3 + Math.sin(clock * 1.6) * 0.2 : 0, 6, step);
      item.group.scale.setScalar(item.grow);
      item.group.position.y = item.spot.at[1] + (calm ? 0 : Math.sin(clock * 0.5 + index * 1.8) * 0.05);
    });
  }

  dispose() { this.backdrop.dispose(); disposeScene(this.scene); }
}
