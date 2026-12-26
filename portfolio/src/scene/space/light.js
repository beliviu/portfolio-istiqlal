import { BackSide, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, ShaderMaterial, SphereGeometry } from "three";

/* Cahaya sekitar untuk benda logam dan plastik: angkasa gelap, matahari di kanan atas, pantulan biru Bumi dari bawah. */
export function orbitLight() {
  const scene = new Scene();
  const dome = new Mesh(new SphereGeometry(20, 32, 16), new ShaderMaterial({
    side: BackSide,
    vertexShader: "varying vec3 v_dir; void main() { v_dir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 v_dir; void main() {
      float down = smoothstep(0.1, -0.75, v_dir.y);
      vec3 c = vec3(0.018, 0.022, 0.034) + vec3(0.16, 0.27, 0.46) * down + vec3(0.1, 0.17, 0.3) * exp(-abs(v_dir.y + 0.08) * 16.0);
      gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(dome);
  const panel = (x, y, z, width, height, power, tint) => {
    const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: tint }));
    mesh.material.color.multiplyScalar(power);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  panel(9, 9, 7, 5, 5, 16, "#fff3e2");
  panel(-11, 5, 5, 1.6, 9, 2.4, "#cfe0ff");
  return scene;
}
