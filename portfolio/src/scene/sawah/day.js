import { Color, Vector3 } from "three";

/*
 * Satu hari dalam lima keadaan cahaya. Waktu berupa angka melingkar 0..5:
 * 0 subuh, 1 fajar, 2 siang, 3 senja, 4 malam, lalu kembali ke subuh.
 */
export const DAY_LENGTH = 5;

const KEYS = [
  { // subuh
    zenith: ["#0a1238", 1], mid: ["#2c2f74", 1], horizon: ["#c06a86", 0.9], glow: ["#ff7350", 0.55],
    cloudLit: ["#d0708c", 0.8], cloudDark: ["#26285e", 0.9], key: ["#8d97ea", 0.5], sky: ["#5a5ca6", 0.75],
    ground: ["#231f48", 0.8], fog: ["#8f6390", 0.85], stars: 0.75, lamp: 1, fireflies: 0.5, azimuth: 11, height: -9,
  },
  { // fajar
    zenith: ["#3f74c6", 0.95], mid: ["#eaa6a0", 0.95], horizon: ["#ffb25e", 1.05], glow: ["#ffab3f", 1.7],
    cloudLit: ["#ffd3ad", 1.05], cloudDark: ["#bd7f9f", 0.9], key: ["#ffb970", 2.5], sky: ["#b9a0cc", 0.85],
    ground: ["#6b5560", 0.8], fog: ["#f9b48c", 0.88], stars: 0, lamp: 0.45, fireflies: 0, azimuth: 7.5, height: 5.2,
  },
  { // siang
    zenith: ["#2673cf", 0.95], mid: ["#7dbfec", 0.95], horizon: ["#d8eef0", 0.95], glow: ["#fff0c4", 0.3],
    cloudLit: ["#ffffff", 1.05], cloudDark: ["#a5c1d8", 0.95], key: ["#fff1d2", 2.5], sky: ["#a9cfec", 0.95],
    ground: ["#6e7d46", 0.75], fog: ["#cfe7ea", 0.9], stars: 0, lamp: 0, fireflies: 0, azimuth: -4, height: 50,
  },
  { // senja
    zenith: ["#352c78", 0.95], mid: ["#d2527a", 0.95], horizon: ["#ff873c", 1], glow: ["#ff5a22", 1.6],
    cloudLit: ["#ff9670", 1], cloudDark: ["#64366f", 0.9], key: ["#ff7a3c", 2.1], sky: ["#9066a6", 0.8],
    ground: ["#4c2f44", 0.8], fog: ["#ef8263", 0.85], stars: 0.12, lamp: 0.9, fireflies: 0.35, azimuth: -12, height: 5,
  },
  { // malam
    zenith: ["#040a26", 1], mid: ["#0f2058", 1], horizon: ["#2d4d8a", 0.8], glow: ["#000000", 0],
    cloudLit: ["#46639e", 0.7], cloudDark: ["#0b1538", 1], key: ["#a3bcff", 0.8], sky: ["#33488a", 0.75],
    ground: ["#0d1434", 0.9], fog: ["#24407a", 0.7], stars: 1, lamp: 1.35, fireflies: 1, azimuth: -28, height: -26,
  },
];
const COLORS = ["zenith", "mid", "horizon", "glow", "cloudLit", "cloudDark", "key", "sky", "ground", "fog"];
const NUMBERS = ["stars", "lamp", "fireflies", "azimuth", "height"];

const FRAMES = KEYS.map((key) => {
  const frame = {};
  for (const name of COLORS) frame[name] = new Color(key[name][0]).multiplyScalar(key[name][1]);
  for (const name of NUMBERS) frame[name] = key[name];
  return frame;
});

export const direction = (azimuth, height, into = new Vector3()) => {
  const a = (azimuth * Math.PI) / 180;
  const h = (height * Math.PI) / 180;
  return into.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
};
export const MOON = direction(6.5, 15);

export const dayUniforms = () => ({
  ...Object.fromEntries(COLORS.map((name) => [`u_${name}`, { value: new Color() }])),
  u_stars: { value: 0 }, u_lamp: { value: 0 }, u_fireflies: { value: 0 },
  u_sunDir: { value: new Vector3() }, u_moonDir: { value: MOON.clone() }, u_keyDir: { value: new Vector3() },
});

export function applyDay(uniforms, time) {
  const wrapped = ((time % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH;
  const index = Math.floor(wrapped);
  const from = FRAMES[index];
  const to = FRAMES[(index + 1) % DAY_LENGTH];
  const raw = wrapped - index;
  const k = raw * raw * (3 - 2 * raw);
  for (const name of COLORS) uniforms[`u_${name}`].value.copy(from[name]).lerp(to[name], k);
  for (const name of ["stars", "lamp", "fireflies"]) uniforms[`u_${name}`].value = from[name] + (to[name] - from[name]) * k;
  const height = from.height + (to.height - from.height) * k;
  direction(from.azimuth + (to.azimuth - from.azimuth) * k, height, uniforms.u_sunDir.value);
  // Sesudah matahari tenggelam, bulan yang menerangi.
  const sun = Math.min(1, Math.max(0, (height + 7) / 9));
  uniforms.u_keyDir.value.copy(MOON).lerp(uniforms.u_sunDir.value, sun).normalize();
}
