import assert from "node:assert/strict";
import { test } from "node:test";
import { calculate, run, suggest } from "./formula.js";
import { buildJournal, MENU, sumSides } from "./journal.js";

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

test("rumus hitungan", () => {
  assert.equal(calculate("2*(3+4)"), 14);
  assert.equal(calculate("-2^2+10"), 6);
  assert.equal(calculate("SUM(1;2;3)*2"), 12);
  assert.equal(calculate("200*10%"), 20);
  assert.equal(calculate("1,5+1.5"), 3);
  assert.throws(() => calculate("2+"));
  assert.throws(() => calculate("alert(1)"));
});

test("rumus perintah", () => {
  assert.deepEqual(run("=proyek(2)"), { type: "go", target: "proyek-2" });
  assert.deepEqual(run("kontak"), { type: "go", target: "kontak" });
  assert.equal(run("=CV()").type, "cv");
  assert.match(run("=PROYEK(9)").text, /#REF!/);
  assert.match(run("=1/0").text, /#DIV/);
  assert.match(run("=halo").text, /#NAMA/);
  assert.equal(suggest("=pro").length, 2);
  assert.equal(suggest("=PROYEK(1").length, 1);
});
