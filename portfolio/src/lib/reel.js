/*
 * Gulungan: saat berpindah bagian, semua panel mengecil dan melengkung seperti rol film.
 * Fungsi di file ini murni hitungan, pemasangannya ada di useReel.js.
 */
const clamp = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => { const t = clamp(value); return t * t * (3 - 2 * t); };

// Seberapa jauh halaman sedang berada di antara dua panel. `edge` = panel yang batas atasnya sedang di layar.
export function reelAt(tops, y, height) {
  for (let i = 1; i < tops.length; i += 1) {
    const t = 1 - (tops[i] - y) / height;
    if (t > 0 && t < 1) return { edge: i, t, amount: smooth(t / 0.36) * smooth((1 - t) / 0.36) };
  }
  return { edge: 0, t: 0, amount: 0 };
}

// Panel yang sedang menempati tengah layar.
export function currentPanel(tops, y, height) {
  let index = 0;
  tops.forEach((top, i) => { if (top <= y + height / 2) index = i; });
  return index;
}

// Ke mana halaman mendarat kalau berhenti di tengah gulungan.
export function landing(tops, y, height, direction) {
  const { edge, t } = reelAt(tops, y, height);
  if (!edge || t < 0.015 || t > 0.985) return null;
  const forward = direction > 0 ? t > 0.16 : t > 0.84;
  return forward ? tops[edge] : tops[edge] - height;
}

// Potongan panel mengikuti badan rol: paling lebar di tengah layar, menyempit ke atas dan bawah.
export function barrel({ top, height, width, centre, view, amount, steps = 14 }) {
  const gap = view * 0.045 * amount;
  const from = Math.max(gap, centre - view * 1.7 - top);
  const to = Math.min(height - gap, centre + view * 1.7 - top);
  if (to <= from) return "inset(50%)";
  const right = [];
  const left = [];
  for (let i = 0; i <= steps; i += 1) {
    const y = from + ((to - from) * i) / steps;
    const d = (top + y - centre) / view;
    const inset = Math.min(0.4, 0.075 * d * d) * width * amount;
    left.push(`${inset.toFixed(1)}px ${y.toFixed(1)}px`);
    right.push(`${(width - inset).toFixed(1)}px ${y.toFixed(1)}px`);
  }
  return `polygon(${[...left, ...right.reverse()].join(",")})`;
}

export function mixHex(a, b, t) {
  const read = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [from, to] = [read(a), read(b)];
  return `rgb(${from.map((value, i) => Math.round(value + (to[i] - value) * t)).join(" ")})`;
}
