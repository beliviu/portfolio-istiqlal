import {
  BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry,
  Matrix4, SphereGeometry, TubeGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { random } from "./random.js";
import { across, groundY, levelY } from "./terrain.js";

const tone = new Color();
// Semua benda dilebur jadi satu mesh. `extra`: x = memancarkan cahaya, y = seberapa mudah tertiup angin.
function paint(geometry, color, { emit = 0, sway = 0, matrix } = {}) {
  let result = geometry.index ? geometry.toNonIndexed() : geometry;
  if (matrix) result = result.applyMatrix4(matrix);
  for (const name of Object.keys(result.attributes)) if (!["position", "normal", "extra", "tint"].includes(name)) result.deleteAttribute(name);
  const count = result.attributes.position.count;
  tone.set(color);
  if (!result.attributes.tint) {
    const tint = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) tint.set([tone.r, tone.g, tone.b], i * 3);
    result.setAttribute("tint", new BufferAttribute(tint, 3));
  }
  if (!result.attributes.extra) {
    const extra = new Float32Array(count * 2);
    for (let i = 0; i < count; i += 1) extra.set([emit, sway], i * 2);
    result.setAttribute("extra", new BufferAttribute(extra, 2));
  }
  return result;
}
const place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new Matrix4()
  .makeTranslation(x, y, z)
  .multiply(new Matrix4().makeRotationY(ry))
  .multiply(new Matrix4().makeRotationX(rx))
  .multiply(new Matrix4().makeRotationZ(rz))
  .multiply(new Matrix4().makeScale(sx, sy, sz));

function limb(from, to, radius, color) {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  return paint(new TubeGeometry(new CatmullRomCurve3([a, a.clone().lerp(b, 0.5), b]), 3, radius, 7), color);
}

/* Pelepah kelapa: tulang daun melengkung dengan helai di kedua sisi. Dipakai juga untuk bayangan di dinding. */
export function frond(length = 2.9, leaflets = 22) {
  const position = [];
  const extra = [];
  const spine = (t) => [length * t * (1 - 0.12 * t), 0.75 * t - 1.75 * t * t];
  const push = (point, t) => { position.push(...point); extra.push(0, t); };
  for (let i = 0; i < leaflets; i += 1) {
    const t = 0.1 + (0.9 * i) / leaflets;
    const [x, y] = spine(t);
    const [x2, y2] = spine(t + 0.036);
    const span = 0.86 * Math.sin(Math.PI * (0.16 + 0.8 * t)) * (length / 2.9);
    for (const side of [-1, 1]) {
      const tip = [x + span * 0.52, y - span * 0.5, side * span];
      push([x, y, side * 0.02], t); push([x2, y2, side * 0.02], t); push(tip, t + 0.1);
    }
  }
  for (let i = 0; i < 7; i += 1) {
    const [x, y] = spine(i / 7);
    const [x2, y2] = spine((i + 1) / 7);
    const w = 0.035 * (1 - i / 8);
    push([x, y + 0.01, -w], i / 7); push([x2, y2 + 0.01, -w], i / 7); push([x, y + 0.01, w], i / 7);
    push([x, y + 0.01, w], i / 7); push([x2, y2 + 0.01, -w], i / 7); push([x2, y2 + 0.01, w], i / 7);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("extra", new BufferAttribute(new Float32Array(extra), 2));
  geometry.computeVertexNormals();
  return geometry;
}

function palm(x, z, height, lean, next) {
  const y = groundY(x, z) - 0.1;
  const turn = next() * 6.283;
  const top = [Math.cos(turn) * lean, height, Math.sin(turn) * lean];
  const curve = new CatmullRomCurve3([
    new Vector3(0, 0, 0), new Vector3(top[0] * 0.12, height * 0.36, top[2] * 0.12),
    new Vector3(top[0] * 0.45, height * 0.72, top[2] * 0.45), new Vector3(...top),
  ]);
  const trunk = new TubeGeometry(curve, 10, 0.13, 7);
  const parts = [paint(trunk, "#6d5442", { matrix: place(x, y, z) })];
  const crown = height / 7;
  for (let i = 0; i < 13; i += 1) {
    const angle = (i / 13) * 6.283 + next() * 0.4;
    const lift = i % 3 === 0 ? 0.62 : i % 3 === 1 ? 0.18 : -0.28;
    parts.push(paint(frond(), i % 4 === 0 ? "#7d9440" : "#54803a", {
      matrix: place(x + top[0], y + top[1], z + top[2], 0, angle, lift, (0.92 + next() * 0.25) * Math.min(1.15, crown)),
    }));
  }
  for (let i = 0; i < 4; i += 1) {
    parts.push(paint(new SphereGeometry(0.13, 8, 6), "#8c7a36", { matrix: place(x + top[0] + Math.cos(i * 1.7) * 0.18, y + top[1] - 0.17, z + top[2] + Math.sin(i * 1.7) * 0.18) }));
  }
  return parts;
}

/* Saung kecil: tempat Fajar duduk dengan laptopnya. */
const SCALE = 1.35;
const [SX, SZ] = across(15, 7.4, 0.5);
export const SAUNG = new Vector3(SX, levelY(15), SZ);
const YAW = -0.32;
export const saungPoint = (x, y, z) => new Vector3(x, y, z).multiplyScalar(SCALE).applyAxisAngle(new Vector3(0, 1, 0), YAW).add(SAUNG);
export const LAMP = saungPoint(-0.1, 2.02, 0.35);
export const DESK = saungPoint(0.1, 1.5, 0.3);

function saung() {
  const parts = [];
  const wood = "#7a5233";
  const pale = "#a9794a";
  for (const x of [-1.15, 1.15]) for (const z of [-0.85, 0.85]) parts.push(paint(new CylinderGeometry(0.06, 0.07, 2.75, 8), wood, { matrix: place(x, 1.3, z) }));
  parts.push(paint(new BoxGeometry(2.62, 0.1, 2.02), pale, { matrix: place(0, 0.78, 0) }));
  for (const z of [-0.95, 0.95]) parts.push(paint(new BoxGeometry(2.7, 0.13, 0.08), wood, { matrix: place(0, 0.7, z) }));
  parts.push(paint(new BoxGeometry(2.4, 0.06, 0.06), pale, { matrix: place(0, 1.24, -0.86) }), paint(new BoxGeometry(2.4, 0.06, 0.06), pale, { matrix: place(0, 1.02, -0.86) }));
  // Atap rumbia tiga lapis.
  [["#7c5f38", 2.25, 0.62, 2.82], ["#94733f", 1.74, 0.62, 3.14], ["#a98548", 1.16, 0.74, 3.5]].forEach(([color, radius, height, y]) => {
    parts.push(paint(new ConeGeometry(radius, height, 4, 1), color, { matrix: place(0, y, 0, 0, 0, 0, 1, 1, 0.84).multiply(new Matrix4().makeRotationY(Math.PI / 4)) }));
  });
  parts.push(paint(new SphereGeometry(0.1, 8, 6), wood, { matrix: place(0, 3.9, 0) }));
  // Tangga
  for (const x of [-0.95, -0.5]) parts.push(limb([x, 0, 1.55], [x, 0.8, 1.0], 0.035, wood));
  for (let i = 0; i < 3; i += 1) parts.push(paint(new BoxGeometry(0.5, 0.05, 0.1), pale, { matrix: place(-0.725, 0.2 + i * 0.22, 1.42 - i * 0.15) }));
  // Lampu gantung
  parts.push(paint(new CylinderGeometry(0.008, 0.008, 0.5, 5), "#1d1712", { matrix: place(-0.1, 2.36, 0.35) }));
  parts.push(paint(new SphereGeometry(0.115, 14, 10), "#ffc46a", { emit: 1, matrix: place(-0.1, 2.02, 0.35) }));

  // Fajar: duduk bersila menghadap laptop.
  const skin = "#b9805a";
  const shirt = "#d8402c";
  const jeans = "#2c3a63";
  const seat = 0.83;
  const px = 0.5;
  const pz = 0.3;
  parts.push(paint(new CapsuleGeometry(0.19, 0.3, 6, 12), shirt, { matrix: place(px, seat + 0.38, pz, 0, 0, 0.16, 1, 1, 1.15) }));
  parts.push(paint(new SphereGeometry(0.155, 16, 12), skin, { matrix: place(px - 0.1, seat + 0.84, pz, 0, 0, 0, 1, 1.12, 0.95) }));
  parts.push(paint(new SphereGeometry(0.17, 16, 12, 0, 6.283, 0, 1.55), "#17110f", { matrix: place(px - 0.065, seat + 0.87, pz, 0, 0, -0.42, 1, 1.1, 1) }));
  for (const side of [-1, 1]) {
    parts.push(limb([px + 0.05, seat + 0.1, pz + side * 0.14], [px - 0.3, seat + 0.12, pz + side * 0.36], 0.085, jeans));
    parts.push(limb([px - 0.3, seat + 0.12, pz + side * 0.36], [px - 0.24, seat + 0.05, pz - side * 0.08], 0.07, jeans));
    parts.push(limb([px - 0.05, seat + 0.58, pz + side * 0.2], [px - 0.16, seat + 0.33, pz + side * 0.27], 0.055, shirt));
    parts.push(limb([px - 0.16, seat + 0.33, pz + side * 0.27], [px - 0.42, seat + 0.29, pz + side * 0.1], 0.042, skin));
  }
  parts.push(paint(new BoxGeometry(0.34, 0.2, 0.62), pale, { matrix: place(px - 0.58, seat + 0.1, pz) }));
  parts.push(paint(new BoxGeometry(0.28, 0.02, 0.44), "#c9ccd2", { matrix: place(px - 0.52, seat + 0.22, pz) }));
  parts.push(paint(new BoxGeometry(0.02, 0.3, 0.44), "#c9ccd2", { matrix: place(px - 0.72, seat + 0.36, pz, 0, 0, 0.28) }));
  parts.push(paint(new BoxGeometry(0.006, 0.26, 0.4), "#9fd6ff", { emit: 0.75, matrix: place(px - 0.703, seat + 0.362, pz, 0, 0, 0.28) }));
  parts.push(paint(new CylinderGeometry(0.05, 0.042, 0.12, 12), "#f3ead8", { matrix: place(px - 0.5, seat + 0.06, pz + 0.55) }));

  const matrix = new Matrix4().makeTranslation(SAUNG.x, SAUNG.y - 0.03, SAUNG.z)
    .multiply(new Matrix4().makeRotationY(YAW)).multiply(new Matrix4().makeScale(SCALE, SCALE, SCALE));
  return parts.map((part) => part.applyMatrix4(matrix));
}

let solid;
export function props() {
  if (solid) return solid;
  const next = random(17);
  const parts = saung();
  for (const [x, z, height, lean] of [
    [11.6, -11.5, 8.2, 1.1], [13.2, -8.8, 6.8, 0.9], [16.5, -16, 8.6, 1.4], [19, -24, 9, 1], [15.4, -30, 8, 1.2], [22, -36, 9, 1.4],
    [-15.5, -21, 7.8, 1.2], [-17.2, -18, 6.6, 0.8], [-20, -31, 8.6, 1.3], [-23, -44, 9, 1], [-25, -40, 8, 1.4], [20.5, -52, 9, 1.2],
  ]) parts.push(...palm(x, z, height, lean, next));
  solid = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return solid;
}

/* Kuntul: badan pipih dan dua sayap yang mengepak di shader. */
export function bird() {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([
    0.46, 0, 0, -0.34, 0.02, -0.06, -0.34, 0.02, 0.06,
    0.2, 0.02, 0, -0.14, 0.02, 0, 0.02, 0.02, 0.36, -0.14, 0.02, 0, -0.16, 0.02, 0.4, 0.02, 0.02, 0.36, 0.02, 0.02, 0.36, -0.16, 0.02, 0.4, -0.22, 0.02, 0.92,
    0.2, 0.02, 0, 0.02, 0.02, -0.36, -0.14, 0.02, 0, -0.14, 0.02, 0, 0.02, 0.02, -0.36, -0.16, 0.02, -0.4, 0.02, 0.02, -0.36, -0.22, 0.02, -0.92, -0.16, 0.02, -0.4,
  ]), 3));
  return geometry;
}
