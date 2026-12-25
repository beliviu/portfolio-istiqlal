import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry } from "three";
import { random } from "./random.js";

/*
 * Terasering dibangun dari garis kontur, bukan dari peta tinggi: tiap undakan punya tepi yang rapi.
 * Garis ke-k adalah z = rim(k, x); makin besar k makin tinggi dan makin dekat ke kamera.
 */
export const LEVELS = 38;
const RISE = 0.56;
const TREAD = 4.5;
const FIRST = -74;
const HALF = 47;
const HOME = 18; // undakan di kaki kamera
export const levelY = (k) => (k - HOME) * RISE;

const bowl = (x) => {
  const side = x > 1.5 ? (x - 1.5) / 25 : (1.5 - x) / 30;
  return 58 * side * side + 3.4 * Math.sin(x * 0.19 + 0.6);
};
export function rim(k, x) {
  const drift = Math.sin(x * 0.13 + k * 0.55) * 0.75 + Math.sin(x * 0.31 - k * 0.83) * 0.42 + Math.sin(k * 2.4) * 0.38
    + Math.sin(x * 0.17 + k * 0.17) * 2.6 + Math.sin(x * 0.29 - k * 0.12 + 2) * 1.5 * Math.min(1, Math.abs(x) / 9);
  return FIRST + k * TREAD - bowl(x) + drift;
}
const slope = (k, x) => (rim(k, x + 0.05) - rim(k, x - 0.05)) / 0.1;

// Dari titik di tepi undakan k, melangkah tegak lurus sampai kaki undakan berikutnya.
export function across(k, x, t) {
  const m = slope(k, x);
  const gap = rim(k + 1, x) - rim(k, x);
  const x2 = x - (m * gap) / (1 + m * m);
  const z1 = rim(k, x);
  return [x + (x2 - x) * t, z1 + (rim(k + 1, x2) - z1) * t];
}

export function groundY(x, z) {
  let low = 0;
  let high = LEVELS;
  while (high - low > 1) { const middle = (low + high) >> 1; if (rim(middle, x) <= z) low = middle; else high = middle; }
  return levelY(low);
}

const cache = new Map();
export function terrain(compact) {
  if (!cache.has(compact)) cache.set(compact, build(compact));
  return cache.get(compact);
}

function build(compact) {
  const columns = compact ? 190 : 320;
  const next = random(2026);
  const xs = Array.from({ length: columns + 1 }, (_, i) => {
    const t = (i / columns) * 2 - 1;
    return HALF * (0.62 * t + 0.38 * t ** 3);
  });

  // Petak: tiap undakan dibagi pematang melintang; isinya air, bibit, atau padi lebat.
  const plots = Array.from({ length: LEVELS }, (_, k) => {
    const list = [];
    let from = -HALF;
    while (from < HALF) {
      const to = Math.min(HALF + 1, from + 6 + next() * 12);
      const kind = next();
      const growth = kind < 0.42 ? 0 : kind < 0.68 ? 0.35 : kind < 0.93 ? 0.85 : 1;
      list.push({ from, to, growth, tint: next(), k });
      from = to;
    }
    return list;
  });
  const plotAt = (k, x) => plots[k].find((plot) => x < plot.to) ?? plots[k].at(-1);

  const earth = { position: [], normal: [], grass: [], index: [] };
  const water = { position: [], plot: [], index: [] };
  const visible = (z) => z > -108 && z < 30;

  for (let k = 0; k < LEVELS; k += 1) {
    const y = levelY(k);
    for (let i = 0; i <= columns; i += 1) {
      const x = xs[i];
      const m = slope(k, x);
      const length = Math.hypot(m, 1);
      const nx = -m / length; // arah masuk ke undakan
      const nz = 1 / length;
      const z = rim(k, x);
      const lip = 0.12 + 0.04 * Math.sin(x * 1.7 + k);
      const rings = [
        [-0.2, y - RISE - 0.05, 0, 0.35, 0.25], [-0.02, y + lip * 0.55, 0.1, 0.35, 0.75],
        [0.1, y + lip, 0.85, 0.1, 1], [0.3, y + lip, 0.95, -0.1, 0.9], [0.5, y - 0.04, 0.5, -0.8, 0.35],
      ];
      for (const [inward, height, up, out, grass] of rings) {
        earth.position.push(x + nx * inward, height, z + nz * inward);
        const n = Math.hypot(up, out);
        earth.normal.push((-nx * out) / n, up / n || 0.1, (-nz * out) / n);
        earth.grass.push(grass);
      }
      const [x2, z2] = across(k, x, 1);
      const plot = plotAt(k, x);
      water.position.push(x + nx * 0.4, y, z + nz * 0.4, x2, y, z2);
      water.plot.push(plot.growth, plot.tint, plot.growth, plot.tint);
      if (i === columns || !visible(z)) continue;
      const a = (k * (columns + 1) + i) * 5;
      for (let r = 0; r < 4; r += 1) earth.index.push(a + r, a + r + 5, a + r + 1, a + r + 1, a + r + 5, a + r + 6);
      const b = (k * (columns + 1) + i) * 2;
      water.index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }

  // Pematang melintang di antara petak.
  for (const row of plots) for (const plot of row.slice(0, -1)) {
    const { k, to: x } = plot;
    if (k >= LEVELS - 1 || !visible(rim(k, x))) continue;
    const y = levelY(k);
    const base = earth.position.length / 3;
    const [ax, az] = across(k, x, 0);
    const [bx, bz] = across(k, x, 1);
    const long = Math.hypot(bx - ax, bz - az) || 1;
    const sx = (bz - az) / long;
    const sz = -(bx - ax) / long;
    for (let j = 0; j <= 4; j += 1) {
      const px = ax + ((bx - ax) * j) / 4;
      const pz = az + ((bz - az) * j) / 4;
      for (const [side, height, up, grass] of [[-0.3, -0.05, 0.4, 0.3], [-0.11, 0.1, 0.95, 0.95], [0.11, 0.1, 0.95, 0.95], [0.3, -0.05, 0.4, 0.3]]) {
        earth.position.push(px + sx * side, y + height, pz + sz * side);
        const flat = Math.sign(side) * Math.sqrt(1 - up * up);
        earth.normal.push(sx * flat, up, sz * flat);
        earth.grass.push(grass);
      }
      if (j < 4) for (let r = 0; r < 3; r += 1) {
        const a = base + j * 4 + r;
        earth.index.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
      }
    }
  }

  const earthGeometry = new BufferGeometry();
  earthGeometry.setAttribute("position", new BufferAttribute(new Float32Array(earth.position), 3));
  earthGeometry.setAttribute("normal", new BufferAttribute(new Float32Array(earth.normal), 3));
  earthGeometry.setAttribute("grass", new BufferAttribute(new Float32Array(earth.grass), 1));
  earthGeometry.setIndex(earth.index);
  const waterGeometry = new BufferGeometry();
  waterGeometry.setAttribute("position", new BufferAttribute(new Float32Array(water.position), 3));
  waterGeometry.setAttribute("plot", new BufferAttribute(new Float32Array(water.plot), 2));
  waterGeometry.setIndex(water.index);

  return { earth: earthGeometry, water: waterGeometry, tufts: plant(plotAt, compact, next) };
}

/* Rumpun padi dan rumput pematang: satu bentuk, ribuan salinan. */
const SAUNG_SPOT = across(15, 7.4, 0.5);
function plant(plotAt, compact, next) {
  const limit = compact ? 9000 : 26000;
  const reach = compact ? 34 : 46;
  const roots = [];
  const looks = [];
  const add = (x, y, z, height, spread, tone) => {
    roots.push(x, y, z, next() * 6.283);
    looks.push(height, spread, tone, next());
  };
  const eye = [0, 13];
  for (let tries = 0; tries < limit * 7 && roots.length / 4 < limit; tries += 1) {
    // Lebih rapat di dekat kamera.
    const far = 3 + reach * next() ** 1.25;
    const angle = (next() - 0.5) * 1.75;
    const x0 = eye[0] + Math.sin(angle) * far;
    const z0 = eye[1] - Math.cos(angle) * far;
    if (Math.hypot(x0 - SAUNG_SPOT[0], z0 - SAUNG_SPOT[1]) < 2.7) continue;
    let k = 0;
    while (k < LEVELS - 2 && rim(k + 1, x0) <= z0) k += 1;
    const plot = plotAt(k, x0);
    const gap = rim(k + 1, x0) - rim(k, x0);
    const t = (z0 - rim(k, x0)) / gap;
    const edge = (t * gap) / Math.hypot(slope(k, x0), 1);
    const y = levelY(k);
    if (edge < 0.42) {
      add(x0, y + 0.08, z0, 0.16 + next() * 0.24, 0.8, 0.15 + next() * 0.3);
    } else if (plot.growth > 0 && Math.abs(x0 - plot.to) > 0.4) {
      if (plot.growth < 0.5) {
        // Bibit ditanam berbaris.
        const row = 0.42;
        const x = Math.round(x0 / row) * row + (next() - 0.5) * 0.07;
        const z = Math.round((z0 - rim(k, x0)) / row) * row + rim(k, x0);
        if (z < rim(k, x) + 0.6 || z > rim(k + 1, x) - 0.35) continue;
        add(x, y - 0.03, z, 0.3 + next() * 0.12, 0.62, 0.55 + plot.tint * 0.2);
      } else {
        if (t > 0.97) continue;
        add(x0, y - 0.03, z0, 0.62 + next() * 0.26, 1.15, plot.growth === 1 ? 1 : 0.4 + plot.tint * 0.35);
      }
    } else if (t > 0.9) {
      add(x0, y, z0, 0.14 + next() * 0.2, 0.7, 0.2);
    }
  }

  const position = [];
  const along = [];
  const index = [];
  const blades = compact ? 5 : 6;
  for (let i = 0; i < blades; i += 1) {
    const angle = (i / blades) * 6.283 + 0.4;
    const lean = 0.2 + (i % 3) * 0.13;
    const height = 1 - (i % 2) * 0.22;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const base = position.length / 3;
    for (const [t, w] of [[0, 0.036], [0.5, 0.03], [1, 0]]) {
      const bend = lean * t * t;
      const y = height * t * (1 - 0.14 * t);
      if (w) {
        position.push(c * (bend + 0.05) - s * w, y, s * (bend + 0.05) + c * w, c * (bend + 0.05) + s * w, y, s * (bend + 0.05) - c * w);
        along.push(t, t);
      } else { position.push(c * (bend + 0.05), y, s * (bend + 0.05)); along.push(t); }
    }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("along", new BufferAttribute(new Float32Array(along), 1));
  geometry.setIndex(index);
  geometry.setAttribute("root", new InstancedBufferAttribute(new Float32Array(roots), 4));
  geometry.setAttribute("look", new InstancedBufferAttribute(new Float32Array(looks), 4));
  geometry.instanceCount = roots.length / 4;
  return geometry;
}
