import {
  CanvasTexture, DirectionalLight, HemisphereLight, Shape, ShapeGeometry, SRGBColorSpace,
} from "three";

export const FONT = '"Archivo Variable", system-ui, sans-serif';
export const FONT_SIGN = '"Shrikhand", Georgia, serif';
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smooth = (value) => { const t = clamp(value); return t * t * (3 - 2 * t); };
export const damp = (from, to, rate, step) => from + (to - from) * (1 - Math.exp(-rate * step));

export function addLights(scene, { position, bounds, mapSize = 2048 }) {
  const sky = new HemisphereLight("#ffffff", "#c9d3cb", 1);
  const sun = new DirectionalLight("#fff6ea", 2);
  sun.position.set(...position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mapSize, mapSize);
  sun.shadow.radius = 7;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const { camera } = sun.shadow;
  camera.left = -bounds; camera.right = bounds; camera.top = bounds; camera.bottom = -bounds;
  camera.near = 0.5; camera.far = 70;
  scene.add(sky, sun, sun.target);
  return (palette) => {
    sky.intensity = palette.sky;
    sun.intensity = palette.sun;
    scene.environmentIntensity = palette.env;
  };
}

export function roundedPlane(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  const geometry = new ShapeGeometry(shape, 8);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, (position.getX(i) - x) / width, (position.getY(i) - y) / height);
  }
  return geometry;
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
