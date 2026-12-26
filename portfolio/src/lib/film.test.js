import assert from "node:assert/strict";
import { test } from "node:test";
import { Loop } from "../film/Loop.js";
import { DURATION, durationOf, fallAt, frameOf, moveAt, rectOf, releaseOf, springAt, tug, WHEEL_LIMIT, WheelGate } from "../film/motion.js";

const SIZES = [[390, 844], [360, 640], [820, 1180], [1280, 720], [1920, 1080], [2560, 1080]];

test("saat diam, satu halaman tepat memenuhi layar", () => {
  for (const [w, h] of SIZES) {
    const box = rectOf(3, 3, 0, frameOf(w, h));
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, w, h]);
  }
});

test("tidak pernah lebih dari dua halaman terlihat, dan luasnya tidak lebih dari satu layar", () => {
  for (const [w, h] of SIZES) {
    const frame = frameOf(w, h);
    for (let i = 0; i <= 200; i += 1) {
      const { pos, pull } = moveAt(i / 200, { from: 2, to: 3, pull: 0.5 });
      const seen = [0, 1, 2, 3, 4, 5].map((page) => rectOf(page, pos, pull, frame)).filter((box) => box.y < h - 0.5 && box.y + box.height > 0.5);
      const area = seen.reduce((sum, box) => sum + (Math.min(h, box.y + box.height) - Math.max(0, box.y)) * box.width, 0);
      assert.ok(seen.length <= 2, `${seen.length} halaman di ${w}x${h}`);
      assert.ok(area <= w * h * 1.001);
    }
  }
});

test("gerakan mulai dari posisi tarikan, tidak pernah berbalik, dan mengunci pas di tujuan", () => {
  for (const [from, to, pull] of [[2, 3, 0], [2.08, 3, 0.7], [4.9, 4, 0.6], [0, 7, 0]]) {
    const start = moveAt(0, { from, to, pull });
    assert.ok(Math.abs(start.pos - from) < 1e-9 && Math.abs(start.pull - pull) < 1e-9);
    let last = from;
    for (let i = 1; i <= 100; i += 1) {
      const { pos } = moveAt(i / 100, { from, to, pull });
      assert.ok((pos - last) * Math.sign(to - from) >= -1e-9);
      last = pos;
    }
    assert.deepEqual(moveAt(1, { from, to, pull }), { pos: to, pull: 0 });
  }
  assert.deepEqual(springAt(1, { from: 2.05, to: 2, pull: 0.6 }), { pos: 2, pull: 0 });
  assert.equal(durationOf(1), DURATION);
  assert.ok(durationOf(7) <= 1900);
});

test("tarikan kecil hanya mengintip, tarikan besar memindahkan", () => {
  assert.ok(tug(5000, 130).shift < 0.1);
  assert.ok(tug(5000, 130, true).shift < 0.04);
  assert.equal(releaseOf(20, 0.1, 390), 0);
  assert.equal(releaseOf(90, 0.1, 390), 1);
  assert.equal(releaseOf(-40, -0.9, 390), -1);
  assert.equal(releaseOf(40, -0.9, 390), 0);
});

// Satu usapan trackpad: naik cepat, lalu sisa inersia panjang yang makin kecil.
function swipe(gate, start, peak = 60, length = 70) {
  let moves = 0;
  for (let i = 0; i < length; i += 1) {
    const time = start + i * 16;
    const size = i < 6 ? (peak * (i + 1)) / 6 : peak * 0.94 ** (i - 6);
    if (gate.feed(size, time)) { moves += 1; gate.lock(time + 1080); }
  }
  return moves;
}

test("satu usapan trackpad memindahkan tepat satu halaman, termasuk sisa inersianya", () => {
  for (const peak of [40, 60, 120, 200]) {
    const gate = new WheelGate();
    assert.equal(swipe(gate, 0, peak), 1, `puncak ${peak}`);
    assert.equal(swipe(gate, 1800, peak), 1, `usapan kedua, puncak ${peak}`);
  }
});

test("satu klik roda tetikus belum memindahkan, dua klik memindahkan", () => {
  const gate = new WheelGate();
  assert.ok(WHEEL_LIMIT > 120);
  assert.equal(gate.feed(100, 0), 0);
  assert.equal(gate.feed(100, 90), 1);
  const slow = new WheelGate();
  assert.equal(slow.feed(100, 0), 0);
  assert.equal(slow.feed(100, 900), 0);
});

test("lewat lubang hitam: halaman berganti tepat saat layar gelap, dan selesai dalam keadaan bersih", () => {
  let last = 1;
  for (let i = 0; i <= 400; i += 1) {
    const t = i / 400;
    const now = fallAt(t, { from: 1, to: 6 });
    assert.equal(now.pos, t < 0.5 ? 1 : 6);
    if (t < 0.5) { assert.ok(now.text.fade <= last + 1e-9); last = now.text.fade; }
    if (t > 0.36 && t < 0.64) assert.ok(now.text.fade < 0.001, "tulisan tidak boleh kelihatan saat gelap");
  }
  assert.deepEqual(fallAt(1, { from: 1, to: 6 }), { pos: 6, pull: 0, fall: 0 });
  assert.ok(fallAt(0, { from: 1, to: 6 }).fall > 0);
});

test("membangunkan putaran dari dalam proses menggambar tidak melahirkan putaran kedua", () => {
  const queue = [];
  let drawn = 0;
  const loop = new Loop(() => { drawn += 1; loop.wake(); return true; }, { ask: (run) => queue.push(run), drop: () => {} });
  loop.wake();
  loop.wake();
  for (let frame = 1; frame <= 60; frame += 1) {
    const due = queue.splice(0);
    assert.equal(due.length, 1, `bingkai ${frame} digambar ${due.length} kali`);
    due.forEach((run) => run(frame * 16));
  }
  assert.equal(drawn, 60);
});

test("putaran tidur sendiri setelah tidak ada yang bergerak, dan bisa dibangunkan lagi", () => {
  const queue = [];
  const seen = [];
  const loop = new Loop((now, elapsed) => { seen.push(elapsed); return false; }, { ask: (run) => queue.push(run), drop: () => {} });
  loop.wake();
  let frame = 0;
  while (queue.length && frame < 500) { frame += 1; queue.splice(0).forEach((run) => run(frame * 16)); }
  assert.equal(frame, 90);
  loop.wake();
  queue.splice(0).forEach((run) => run(99999));
  assert.equal(seen.at(-1), 16, "setelah tidur lama, waktunya tidak boleh melompat");
  loop.stop();
  queue.length = 0;
  loop.wake();
  assert.equal(queue.length, 0);
});
