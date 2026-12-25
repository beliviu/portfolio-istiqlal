/*
 * Udara Bumi yang sebenarnya: Rayleigh (biru), Mie (kabut di sekitar matahari), dan ozon.
 * Satuan panjang = jari-jari Bumi. Murni angka supaya bisa dites tanpa browser.
 */
export const EARTH_KM = 6371;
export const THICK = 1.5; // lapisan udara ditebalkan sedikit supaya garis birunya terbaca di layar kecil
const KM = THICK / EARTH_KM;
export const TOP = 1 + 100 * KM;
export const AIR = {
  rayleigh: [5.8e-3, 13.5e-3, 33.1e-3].map((v) => v / KM),
  mie: 3.2e-3 / KM,
  mieLoss: 3.6e-3 / KM,
  ozone: [0.65e-3, 1.88e-3, 0.085e-3].map((v) => v / KM),
  heightRayleigh: 8 * KM,
  heightMie: 1.2 * KM,
  ozoneAt: 25 * KM,
  ozoneHalf: 15 * KM,
};
export const LUT = { width: 256, height: 48, low: -0.3 };

const densities = (h) => [
  Math.exp(-h / AIR.heightRayleigh),
  Math.exp(-h / AIR.heightMie),
  Math.max(0, 1 - Math.abs(h - AIR.ozoneAt) / AIR.ozoneHalf),
];

// Berapa banyak cahaya yang selamat dari titik setinggi `h` menuju matahari yang cosinus sudutnya `mu`.
export function transmittance(h, mu, steps = 40) {
  const r = 1 + Math.max(0, h);
  const b = r * mu;
  if (b < 0 && r * r * (1 - mu * mu) < 1) return [0, 0, 0]; // tertutup Bumi
  const length = -b + Math.sqrt(Math.max(0, b * b - r * r + TOP * TOP));
  const sum = [0, 0, 0];
  for (let i = 0; i < steps; i += 1) {
    const t = ((i + 0.5) / steps) * length;
    const d = densities(Math.sqrt(r * r + t * t + 2 * b * t) - 1);
    for (let k = 0; k < 3; k += 1) sum[k] += (d[k] * length) / steps;
  }
  return AIR.rayleigh.map((ray, k) => Math.exp(-(ray * sum[0] + AIR.mieLoss * sum[1] + AIR.ozone[k] * sum[2])));
}

// Cahaya matahari yang sampai ke mata, dari posisi kamera di luar atmosfer.
export function sunThroughAir(eye, sun) {
  const b = eye[0] * sun[0] + eye[1] * sun[1] + eye[2] * sun[2];
  const rr = eye[0] ** 2 + eye[1] ** 2 + eye[2] ** 2;
  const gap = b * b - rr + TOP * TOP;
  if (b > 0 || gap < 0) return [1, 1, 1];
  const t = -b - Math.sqrt(gap);
  const p = eye.map((v, i) => v + sun[i] * t);
  const r = Math.hypot(...p);
  return transmittance(r - 1, (p[0] * sun[0] + p[1] * sun[1] + p[2] * sun[2]) / r, 80);
}

export function buildLut() {
  const { width, height, low } = LUT;
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const h = (y / (height - 1)) ** 2 * (TOP - 1);
    for (let x = 0; x < width; x += 1) {
      data.set([...transmittance(h, low + (x / (width - 1)) * (1 - low)), 1], (y * width + x) * 4);
    }
  }
  return data;
}
