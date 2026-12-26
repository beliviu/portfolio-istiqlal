import { CustomBlending, Mesh, NoColorSpace, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, SrcAlphaFactor, Vector2, Vector3 } from "three";
import { BIG, photo } from "./files.js";
import { TONE } from "./sky.js";

/*
 * Bulan dari foto dan pengukuran tinggi wahana LRO. Digambar sebagai satu cakram yang dihitung per piksel, jadi tepinya selalu bulat halus.
 * Permukaannya berdebu, bukan bola licin: pantulannya memakai hukum Lommel-Seeliger, makanya cakramnya terang rata sampai ke tepi.
 */
export class Moon {
  constructor({ sun = [-0.8, 0.3, 0.45] } = {}) {
    this.uniforms = {
      u_at: { value: new Vector2() }, u_size: { value: new Vector2(1, 1) }, u_edge: { value: 0.002 }, u_turn: { value: new Vector2() },
      u_sun: { value: new Vector3(...sun).normalize() }, u_map: { value: null }, u_relief: { value: null },
    };
    this.mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      // Bukan `transparent`, supaya tetap digambar sebelum kartunya.
      uniforms: this.uniforms, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: "uniform vec2 u_at, u_size; varying vec2 v_p; void main() { v_p = position.xy * 1.01; gl_Position = vec4(u_at + v_p * u_size, 0.0, 1.0); }",
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 v_p; uniform float u_edge; uniform vec2 u_turn; uniform vec3 u_sun; uniform sampler2D u_map, u_relief;
        ${TONE}
        vec3 spin(vec3 v, float a, float b) {
          v.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * v.yz;
          v.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * v.xz;
          return v;
        }
        void main() {
          float r = length(v_p);
          if (r > 1.0 + u_edge) discard;
          vec3 N = vec3(v_p, sqrt(max(0.0, 1.0 - r * r)));
          vec3 S = spin(N, u_turn.x, u_turn.y);
          vec2 uv = vec2(atan(S.x, S.z), asin(clamp(S.y, -1.0, 1.0))) / 3.14159265 + 0.5;
          vec3 tone = texture2D(u_map, uv).rgb;
          vec3 n = vec3(texture2D(u_relief, uv).xy * 2.0 - 1.0, 0.0);
          n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy)));
          vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), S));
          vec3 rough = normalize(east * n.x + cross(S, east) * n.y + S * n.z);
          vec3 L = spin(u_sun, u_turn.x, u_turn.y);
          float flatLight = dot(S, L);
          float light = max(0.0, dot(rough, L)) * smoothstep(-0.06, 0.05, flatLight);
          float shade = 2.0 * light / (light + max(N.z, 0.08));
          vec3 c = tone * tone * (shade * 1.05 * vec3(1.0, 0.985, 0.955) + vec3(0.010, 0.013, 0.019));
          gl_FragColor = vec4(develop(c), 1.0 - smoothstep(1.0 - u_edge, 1.0 + u_edge, r));
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -7;
    const size = BIG ? 2048 : 1024;
    this.ready = Promise.all([photo(`bulan-${size}`), photo(`bulan-relief-${size}`)]).then(([map, relief]) => {
      relief.colorSpace = NoColorSpace;
      this.uniforms.u_map.value = map;
      this.uniforms.u_relief.value = relief;
      return [map, relief];
    });
  }

  // Letak dan jari-jari dalam piksel, dihitung dari kiri atas layar.
  place(width, height, x, y, radius) {
    this.uniforms.u_at.value.set((x / width) * 2 - 1, 1 - (y / height) * 2);
    this.uniforms.u_size.value.set((radius * 2) / width, (radius * 2) / height);
    this.uniforms.u_edge.value = 0.8 / radius;
  }
}
