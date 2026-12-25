import assert from "node:assert/strict";
import { test } from "node:test";
import { applyDay, dayUniforms } from "../scene/sawah/day.js";
import { LEVELS, rim } from "../scene/sawah/terrain.js";
import { buildJournal, MENU, sumSides } from "./journal.js";
import { barrel, currentPanel, landing, mixHex, reelAt } from "./reel.js";

test("jurnal selalu seimbang untuk semua kombinasi pesanan", () => {
  for (let a = 0; a <= 9; a += 1) for (let b = 0; b <= 9; b += 1) for (let c = 0; c <= 9; c += 1) {
    for (const method of ["tunai", "qris"]) {
      const journal = buildJournal({ kopi: a, matcha: b, roti: c }, method);
      assert.equal(journal.debit, journal.kredit);
    }
  }
});

test("satu es kopi susu tunai", () => {
  const { lines, total } = buildJournal({ kopi: 1 }, "tunai");
  assert.equal(total, 26400);
  const amount = (id) => lines.find((line) => line.id === id).amount;
  assert.equal(amount("jual"), MENU[0].price);
  assert.equal(amount("pajak"), 2400);
  assert.equal(amount("hpp"), amount("stok"));
  assert.equal(lines.find((line) => line.id === "kas").code, "1-1100");
});

test("QRIS masuk ke akun QRIS, pesanan kosong tanpa jurnal", () => {
  assert.equal(buildJournal({ roti: 2 }, "qris").lines.find((line) => line.id === "kas").code, "1-1150");
  assert.deepEqual(buildJournal({}).lines, []);
});

test("baris curang ketahuan tidak seimbang", () => {
  const { lines } = buildJournal({ kopi: 1 });
  assert.equal(sumSides([...lines, { side: "kredit", amount: 1 }]).balanced, false);
});

const TOPS = [0, 800, 1600, 3000];

test("gulungan hanya aktif di antara dua panel", () => {
  assert.equal(reelAt(TOPS, 0, 800).amount, 0);
  assert.equal(reelAt(TOPS, 800, 800).amount, 0);
  assert.equal(reelAt(TOPS, 1900, 800).amount, 0); // di dalam panel yang lebih tinggi dari layar
  const middle = reelAt(TOPS, 400, 800);
  assert.equal(middle.edge, 1);
  assert.equal(middle.amount, 1);
});

test("berhenti di tengah selalu mendarat di tepi panel sesuai arah", () => {
  assert.equal(landing(TOPS, 400, 800, 1), 800);
  assert.equal(landing(TOPS, 400, 800, -1), 0);
  assert.equal(landing(TOPS, 40, 800, 1), 0);
  assert.equal(landing(TOPS, 2600, 800, -1), 2200); // kembali ke dasar panel yang tinggi
  assert.equal(landing(TOPS, 800, 800, 1), null);
});

test("panel yang aktif mengikuti tengah layar", () => {
  assert.deepEqual([0, 399, 401, 2700].map((y) => currentPanel(TOPS, y, 800)), [0, 0, 1, 3]);
});

test("potongan panel tetap utuh saat gulungan diam dan menyempit di tepi", () => {
  const box = { top: 0, height: 800, width: 1000, centre: 400, view: 800, steps: 2 };
  assert.equal(barrel({ ...box, amount: 0 }), "polygon(0.0px 0.0px,0.0px 400.0px,0.0px 800.0px,1000.0px 800.0px,1000.0px 400.0px,1000.0px 0.0px)");
  const rows = barrel({ ...box, amount: 1 }).match(/[\d.]+(?=px [\d.]+px)/g).map(Number);
  assert.ok(rows[0] > rows[1]);
});

test("campuran warna", () => {
  assert.equal(mixHex("#000000", "#ffffff", 0.5), "rgb(128 128 128)");
});

test("garis undakan sawah tidak pernah saling memotong", () => {
  for (let k = 0; k < LEVELS; k += 1) for (let x = -47; x <= 47; x += 0.25) {
    assert.ok(rim(k + 1, x) - rim(k, x) > 0.9, `undakan ${k} di x=${x}`);
  }
});

test("hari menyambung dari malam ke subuh", () => {
  const [before, after] = [dayUniforms(), dayUniforms()];
  applyDay(before, 4.9999);
  applyDay(after, 5);
  assert.ok(Math.abs(before.u_zenith.value.r - after.u_zenith.value.r) < 1e-3);
  assert.ok(Math.abs(before.u_stars.value - after.u_stars.value) < 1e-3);
});
