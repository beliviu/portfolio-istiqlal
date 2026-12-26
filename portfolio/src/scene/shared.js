import { CanvasTexture, DirectionalLight, SRGBColorSpace } from "three";

export const FONT = '"Archivo Variable", system-ui, sans-serif';
export const FONT_THIN = '"Italiana", Georgia, serif';
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smooth = (value) => { const t = clamp(value); return t * t * (3 - 2 * t); };
export const damp = (from, to, rate, step) => from + (to - from) * (1 - Math.exp(-rate * step));

// Matahari di angkasa: satu sumber terang dengan bayangan tegas. Sisanya datang dari pantulan di `orbitLight`.
export function addSun(scene, { from, power, bounds, env, mapSize = 1024 }) {
  const sun = new DirectionalLight("#fff4e6", power);
  sun.position.set(...from).normalize().multiplyScalar(20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.radius = 2.4;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  const { camera } = sun.shadow;
  camera.left = -bounds; camera.right = bounds; camera.top = bounds; camera.bottom = -bounds;
  camera.near = 1; camera.far = 50;
  scene.add(sun, sun.target);
  scene.environmentIntensity = env;
}

export function canvasTexture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function disposeScene(scene) {
  scene.traverse((object) => {
    object.geometry?.dispose();
    for (const material of [object.material].flat()) {
      if (!material) continue;
      material.map?.dispose();
      material.dispose();
    }
    object.shadow?.map?.dispose();
    if (object.isInstancedMesh) object.dispose();
  });
}
