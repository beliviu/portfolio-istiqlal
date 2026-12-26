/*
 * Hitungan gerak strip film. Semua halaman bersusun ke bawah; kamera mundur, filmnya bergulir satu bingkai, lalu maju lagi.
 * File ini murni angka supaya bisa dites tanpa browser.
 */
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;

export const DURATION = 900;
export const WHEEL_LIMIT = 140; // satu putaran roda (100) baru menarik, dua putaran memindahkan
const PEEK = 0.09;

// Jarak antarbingkai dibuat pas: saat kamera mundur penuh, bingkai tetangga tepat di luar layar,
// jadi tidak pernah ada lebih dari dua halaman yang harus digambar.
export function frameOf(width, height) {
  const depth = width < height ? 0.13 : 0.15;
  const scale = 1 - depth;
  return { width, height, depth, gap: Math.ceil((height * (1 - scale)) / (2 * scale)) + 12 };
}

export function rectOf(index, pos, pull, { width, height, depth, gap }) {
  const scale = 1 - depth * pull;
  const top = (index - pos) * (height + gap);
  return { x: (width / 2) * (1 - scale), y: height / 2 + (top - height / 2) * scale, width: width * scale, height: height * scale, scale };
}

export function moveAt(t, { from, to, pull }) {
  if (t >= 1) return { pos: to, pull: 0 };
  const back = t < 0.3 ? pull + (1 - pull) * easeOut(t / 0.3) : t > 0.66 ? 1 - easeInOut((t - 0.66) / 0.34) : 1;
  return { pos: from + (to - from) * easeInOut(clamp((t - 0.06) / 0.84)), pull: back };
}

export function springAt(t, { from, to, pull }) {
  if (t >= 1) return { pos: to, pull: 0 };
  const k = easeOut(t);
  return { pos: from + (to - from) * k, pull: pull * (1 - k) };
}

/*
 * Lewat lubang hitam: halaman lama tersedot ke tengah, layar gelap sesaat, lalu halaman tujuan membuka dari sana.
 * `fall` 0..1 dibaca mesin 3D, `size`, `turn`, dan `fade` dipakai untuk tulisannya.
 */
export const FALL = 1700;
export function fallAt(t, { from, to }) {
  if (t >= 1) return { pos: to, pull: 0, fall: 0 };
  if (t < 0.5) {
    const k = clamp(t / 0.34);
    return { pos: from, pull: 0, fall: Math.max(t, 1e-4), text: { size: 1 - 0.94 * k ** 2.4, turn: 32 * k ** 2, fade: 1 - k ** 2 } };
  }
  const k = easeOut(clamp((t - 0.66) / 0.34));
  return { pos: to, pull: 0, fall: t, text: { size: 0.9 + 0.1 * k, turn: 0, fade: k } };
}

export const durationOf = (steps) => Math.min(1900, DURATION + (Math.abs(steps) - 1) * 170);

// Tarikan jari atau roda: makin jauh makin berat, dan tidak pernah lewat dari batas intip.
export function tug(amount, limit, blocked = false) {
  const reach = (blocked ? 0.35 : 1) * PEEK * Math.tanh(amount / limit);
  return { shift: reach, pull: Math.min(0.75, Math.abs(reach) / PEEK) };
}

export function releaseOf(distance, speed, size) {
  const far = Math.abs(distance) > Math.min(110, size * 0.18);
  const quick = Math.abs(speed) > 0.45 && Math.abs(distance) > 28 && Math.sign(speed) === Math.sign(distance);
  return far || quick ? Math.sign(distance) : 0;
}

/*
 * Roda tetikus dan trackpad mengirim sisa inersia lama sesudah jari diangkat. Gerbang ini terkunci sesudah pindah
 * dan baru terbuka lagi kalau rodanya sempat diam, atau ada dorongan baru yang jelas lebih kuat.
 */
export class WheelGate {
  constructor(limit = WHEEL_LIMIT) {
    this.limit = limit;
    this.sum = 0;
    this.last = -Infinity;
    this.size = 0;
    this.until = -Infinity;
    this.locked = false;
  }

  lock(until) { this.locked = true; this.until = until; this.sum = 0; }

  feed(delta, time) {
    const quiet = time - this.last;
    const size = Math.abs(delta);
    const before = this.size;
    this.last = time;
    this.size = size;
    if (this.locked) {
      const fresh = quiet > 130 || size > before * 1.6 + 14;
      if (time < this.until || !fresh) return 0;
      this.locked = false;
      this.sum = 0;
    }
    if (quiet > 260 || Math.sign(delta) !== Math.sign(this.sum)) this.sum = 0;
    this.sum += delta;
    return Math.abs(this.sum) >= this.limit ? Math.sign(this.sum) : 0;
  }
}
