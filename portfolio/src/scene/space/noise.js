import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from "three";
import { random } from "./random.js";

// Empat derau halus yang bisa diulang tanpa sambungan, disimpan di satu tekstur supaya murah dibaca.
let noise;
export function noiseTexture() {
  if (noise) return noise;
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let channel = 0; channel < 4; channel += 1) {
    const next = random(91 + channel * 17);
    const total = new Float32Array(size * size);
    let weight = 0;
    for (const [cells, strength] of [[8, 1], [16, 0.55], [32, 0.3], [64, 0.16]]) {
      const grid = Float32Array.from({ length: cells * cells }, next);
      weight += strength;
      for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
        const gx = (x / size) * cells; const gy = (y / size) * cells;
        const ix = Math.floor(gx); const iy = Math.floor(gy);
        const fx = (gx - ix) ** 2 * (3 - 2 * (gx - ix)); const fy = (gy - iy) ** 2 * (3 - 2 * (gy - iy));
        const at = (a, b) => grid[((iy + b) % cells) * cells + ((ix + a) % cells)];
        total[y * size + x] += strength * ((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy);
      }
    }
    for (let i = 0; i < total.length; i += 1) data[i * 4 + channel] = Math.min(255, Math.max(0, ((total[i] / weight - 0.5) * 1.7 + 0.5) * 255));
  }
  noise = new DataTexture(data, size, size, RGBAFormat);
  noise.wrapS = RepeatWrapping;
  noise.wrapT = RepeatWrapping;
  noise.magFilter = LinearFilter;
  noise.minFilter = LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;
  return noise;
}
