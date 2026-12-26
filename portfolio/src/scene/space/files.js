import { ClampToEdgeWrapping, NoColorSpace, RedFormat, RGFormat, TextureLoader } from "three";
import { BIG } from "../../film/early.js";

export { BIG };

// Peta hitam putih cukup satu saluran: memori kartu grafisnya jadi seperempat, penting untuk laptop tanpa kartu grafis khusus.
const SLIM = [[/^(malam|awan|dunia-awan)/, RedFormat], [/^bulan-relief/, RGFormat]];

// Beberapa halaman memakai foto yang sama, jadi unduhannya dibagi.
const store = new Map();
const loader = new TextureLoader();

export function once(name, start) {
  if (!store.has(name)) store.set(name, start());
  return store.get(name);
}

export const photo = (name) => once(name, async () => {
  const texture = await loader.loadAsync(`/langit/${name}.webp`);
  await texture.image.decode?.().catch(() => {}); // dibuka di latar, supaya gerakannya tidak tersendat
  texture.colorSpace = NoColorSpace; // shader langitnya mengolah warnanya sendiri
  texture.wrapS = ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.format = SLIM.find(([pattern]) => pattern.test(name))?.[1] ?? texture.format;
  return texture;
});
