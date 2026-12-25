import {
  BoxGeometry, BufferAttribute, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, IcosahedronGeometry, LatheGeometry,
  Matrix4, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { random } from "./random.js";

const tone = new Color();
// Semua benda dilebur jadi satu mesh. `extra`: x = memancarkan cahaya, y = seberapa mengilap.
function paint(geometry, color, { emit = 0, gloss = 0, matrix } = {}) {
  let result = geometry.index ? geometry.toNonIndexed() : geometry;
  if (matrix) result = result.applyMatrix4(matrix);
  for (const name of Object.keys(result.attributes)) if (!["position", "normal"].includes(name)) result.deleteAttribute(name);
  const count = result.attributes.position.count;
  tone.set(color);
  const tint = new Float32Array(count * 3);
  const extra = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) { tint.set([tone.r, tone.g, tone.b], i * 3); extra.set([emit, gloss], i * 2); }
  result.setAttribute("tint", new BufferAttribute(tint, 3));
  result.setAttribute("extra", new BufferAttribute(extra, 2));
  return result;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new Matrix4()
  .makeTranslation(x, y, z)
  .multiply(new Matrix4().makeRotationY(ry))
  .multiply(new Matrix4().makeRotationX(rx))
  .multiply(new Matrix4().makeRotationZ(rz))
  .multiply(new Matrix4().makeScale(sx, sy, sz));

function limb(points, radius, color, options) {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  const parts = [paint(new TubeGeometry(curve, 10, radius, 10), color, options)];
  for (const point of [points[0], points.at(-1)]) parts.push(paint(new SphereGeometry(radius, 10, 8), color, { ...options, matrix: at(...point) }));
  return parts;
}

/* Asteroid: bola yang dipenyok, dengan kawah dan puncak agak datar untuk duduk. */
export function asteroid(detail = 26, seed = 4, flat = true) {
  const next = random(seed);
  const holes = Array.from({ length: 15 }, () => {
    const v = new Vector3(next() - 0.5, next() * 0.9 - 0.55, next() - 0.5).normalize();
    return { v, r: 0.16 + next() ** 2 * 0.36 };
  });
  const waves = Array.from({ length: 9 }, (_, i) => ({ v: new Vector3(next() - 0.5, next() - 0.5, next() - 0.5).normalize().multiplyScalar(1.4 + i * 1.1), p: next() * 6, a: 0.13 / (1 + i * 0.75) }));
  const raw = new IcosahedronGeometry(1, detail);
  raw.deleteAttribute("uv");
  raw.deleteAttribute("normal");
  const geometry = mergeVertices(raw);
  const { position } = geometry.attributes;
  const point = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i).normalize();
    let height = 1;
    for (const { v, p, a } of waves) height += Math.sin(point.dot(v) * 3 + p) * a;
    for (const { v, r } of holes) {
      const d = point.distanceTo(v) / r;
      if (d < 1.35) height += d < 1 ? -0.3 * r * (1 - d * d) + 0.09 * r * d ** 6 : 0.09 * r * (1 - (d - 1) / 0.35);
    }
    point.multiplyScalar(height);
    if (flat && point.y > 0.6) point.y = 0.6 + (point.y - 0.6) * 0.16;
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/* Fajar versi astronot: duduk bersila menghadap laptop, menghadap ke -x. */
const WHITE = "#e9e6ee";
const ORANGE = "#ff7a2e";
function astronaut() {
  const gloss = { gloss: 0.25 };
  const parts = [
    paint(new CapsuleGeometry(0.27, 0.26, 8, 18), WHITE, { ...gloss, matrix: at(0.02, 0.43, 0, 0, 0, 0.14, 0.92, 1, 1.05) }),
    paint(new BoxGeometry(0.24, 0.52, 0.44), "#c9c4d6", { ...gloss, matrix: at(0.32, 0.5, 0, 0, 0, 0.14) }),
    paint(new BoxGeometry(0.05, 0.3, 0.3), ORANGE, { matrix: at(0.45, 0.52, 0, 0, 0, 0.14) }),
    paint(new SphereGeometry(0.315, 28, 20), WHITE, { ...gloss, matrix: at(-0.08, 0.98, 0) }),
    paint(new SphereGeometry(0.272, 28, 20), "#1c1430", { gloss: 1, matrix: at(-0.17, 0.98, 0, 0, 0, 0, 1, 0.86, 0.98) }),
    paint(new TorusGeometry(0.236, 0.03, 10, 32), ORANGE, { matrix: at(-0.255, 0.98, 0, 0, Math.PI / 2, 0, 1.08, 0.93, 1) }),
    paint(new TorusGeometry(0.2, 0.045, 10, 28), "#b9b3c9", { matrix: at(-0.03, 0.73, 0, Math.PI / 2, 0, 0) }),
    paint(new CylinderGeometry(0.01, 0.01, 0.3, 6), "#b9b3c9", { matrix: at(0.38, 0.9, 0.14) }),
    paint(new SphereGeometry(0.03, 10, 8), "#ff5a3c", { emit: 1, matrix: at(0.38, 1.06, 0.14) }),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      ...limb([[0.06, 0.15, side * 0.16], [-0.34, 0.24, side * 0.4], [-0.44, 0.13, side * 0.36]], 0.118, WHITE, gloss),
      ...limb([[-0.44, 0.13, side * 0.36], [-0.42, 0.1, side * 0.1], [-0.36, 0.09, -side * 0.12]], 0.104, WHITE, gloss),
      paint(new CapsuleGeometry(0.105, 0.14, 6, 12), ORANGE, { matrix: at(-0.38, 0.1, -side * 0.22, Math.PI / 2, 0, 0) }),
      ...limb([[0, 0.66, side * 0.27], [-0.14, 0.48, side * 0.38], [-0.26, 0.42, side * 0.3]], 0.092, WHITE, gloss),
      ...limb([[-0.26, 0.42, side * 0.3], [-0.42, 0.41, side * 0.2], [-0.52, 0.4, side * 0.13]], 0.078, WHITE, gloss),
      paint(new SphereGeometry(0.085, 14, 10), ORANGE, { matrix: at(-0.56, 0.4, side * 0.12, 0, 0, 0, 1.15, 0.8, 1) }),
      paint(new TorusGeometry(0.098, 0.022, 8, 20), ORANGE, { matrix: at(-0.1, 0.52, side * 0.36, 0.9, 0.7, 0) }),
    );
  }
  // Laptop melayang sedikit di atas pangkuan.
  parts.push(
    paint(new BoxGeometry(0.36, 0.025, 0.54), "#d4d2dc", { gloss: 0.5, matrix: at(-0.62, 0.34, 0) }),
    paint(new BoxGeometry(0.025, 0.37, 0.54), "#d4d2dc", { gloss: 0.5, matrix: at(-0.87, 0.52, 0, 0, 0, 0.3) }),
    paint(new BoxGeometry(0.006, 0.32, 0.49), "#8fd0ff", { emit: 1, matrix: at(-0.853, 0.522, 0, 0, 0, 0.3) }),
  );
  return parts;
}
export const SCREEN = new Vector3(-0.78, 0.56, 0);

function flag(x, y, z) {
  return [
    paint(new CylinderGeometry(0.018, 0.022, 1.25, 8), "#d8d4e2", { gloss: 0.6, matrix: at(x, y + 0.6, z) }),
    paint(new CylinderGeometry(0.012, 0.012, 0.66, 6), "#d8d4e2", { gloss: 0.6, matrix: at(x + 0.32, y + 1.2, z, 0, 0, Math.PI / 2) }),
    paint(new BoxGeometry(0.62, 0.2, 0.014), "#e0262b", { matrix: at(x + 0.33, y + 1.09, z) }),
    paint(new BoxGeometry(0.62, 0.2, 0.014), "#f7f4f2", { matrix: at(x + 0.33, y + 0.89, z) }),
  ];
}

function dish(x, y, z) {
  const bowl = Array.from({ length: 14 }, (_, i) => new Vector2((i / 13) * 0.82, ((i / 13) * 0.82) ** 2 * 0.42));
  const head = at(x, y + 1.32, z, 0, 0, 0.62);
  const on = (matrix) => head.clone().multiply(matrix);
  return [
    paint(new LatheGeometry(bowl, 36), "#f0edf5", { gloss: 0.3, matrix: head.clone() }),
    paint(new TorusGeometry(0.82, 0.028, 8, 48), ORANGE, { matrix: on(at(0, 0.282, 0, Math.PI / 2)) }),
    paint(new SphereGeometry(0.075, 14, 10), "#ffd36b", { emit: 1, matrix: on(at(0, 0.72, 0)) }),
    ...[0, 1, 2].flatMap((i) => {
      const a = (i / 3) * 6.283;
      return limb([[Math.cos(a) * 0.62, 0.17, Math.sin(a) * 0.62], [0, 0.7, 0]], 0.013, "#b9b3c9").map((part) => part.applyMatrix4(head));
    }),
    paint(new CylinderGeometry(0.09, 0.12, 0.95, 14), "#b9b3c9", { gloss: 0.4, matrix: at(x + 0.06, y + 0.75, z) }),
    paint(new SphereGeometry(0.17, 16, 12), "#8c86a0", { gloss: 0.4, matrix: at(x + 0.02, y + 1.26, z) }),
    ...[0, 1, 2].flatMap((i) => { const a = (i / 3) * 6.283 + 0.4; return limb([[x + 0.06, y + 0.6, z], [x + 0.06 + Math.cos(a) * 0.5, y - 0.06, z + Math.sin(a) * 0.4]], 0.035, "#8c86a0"); }),
  ];
}
export const FEED = new Vector3(-1.55, 0.6, -0.1).add(new Vector3(-Math.sin(0.62) * 0.72, 1.32 + Math.cos(0.62) * 0.72, 0));

const cache = new Map();
export function island(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const rock = paint(asteroid().applyMatrix4(new Matrix4().makeScale(2.5, 1.35, 1.75)), "#857a88");
  const top = 0.84;
  const seat = kind === "antena" ? at(0.62, top, 0.35) : at(0.15, top, 0.25);
  const parts = [rock, ...astronaut().map((part) => part.applyMatrix4(seat))];
  if (kind === "antena") parts.push(...dish(-1.35, top - 0.08, -0.1));
  else parts.push(...flag(1.2, top - 0.1, -0.35));
  const solid = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  const result = { geometry: solid, screen: SCREEN.clone().applyMatrix4(seat), feed: FEED.clone().setX(FEED.x + 0.2).setY(FEED.y + top - 0.68) };
  cache.set(kind, result);
  return result;
}

export const pebble = () => asteroid(3, 11, false);
