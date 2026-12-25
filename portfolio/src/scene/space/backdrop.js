import { BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";
import { FINISH, SKY, skyUniforms } from "./shaders.js";

const ball = new SphereGeometry(10, 24, 16);

/* Latar angkasa selebar layar. Digambar terakhir, jadi piksel yang tertutup benda lain tidak ikut dihitung. */
export class Backdrop {
  constructor({ kind = 0, ring = false, lod = 0, ...look }) {
    this.uniforms = skyUniforms(look);
    this.mesh = new Mesh(ball, new ShaderMaterial({
      uniforms: this.uniforms,
      defines: { KIND: kind, LOD: lod.toFixed(1), ...(ring ? { RING: 1 } : {}) },
      vertexShader: "varying vec3 v_dir; void main() { v_dir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: `${SKY} varying vec3 v_dir; void main() { gl_FragColor = vec4(landscape(cameraPosition, normalize(v_dir)), 1.0); ${FINISH} }`,
      side: BackSide, depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.toPlanet = new Vector3();
  }

  // Menaruh planet lewat posisi di layar (0..1) dan jari-jari dalam piksel, supaya komposisinya sama di semua ukuran.
  place(camera, height, x, y, radius) {
    const ray = new Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    const angle = Math.atan((radius / height) * 2 * Math.tan((camera.fov * Math.PI) / 360));
    this.uniforms.u_planet.value.set(...ray.multiplyScalar(300).add(camera.position).toArray(), 300 * Math.sin(angle));
  }

  // Seberapa banyak matahari yang muncul dari balik planet, 0..1.
  sunrise(from) {
    const { x, y, z, w } = this.uniforms.u_planet.value;
    this.toPlanet.set(x, y, z).sub(from);
    const edge = Math.asin(Math.min(1, w / this.toPlanet.length()));
    const above = this.uniforms.u_sunDir.value.angleTo(this.toPlanet) - edge;
    const radius = Math.acos(this.uniforms.u_sunSize.value);
    this.uniforms.u_sunUp.value = Math.min(1, Math.max(0, (above + radius) / (radius * 2)));
    return this.uniforms.u_sunUp.value;
  }

  dispose() { this.mesh.material.dispose(); }
}
