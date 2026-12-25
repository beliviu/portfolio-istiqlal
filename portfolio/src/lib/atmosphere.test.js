import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLut, LUT, sunThroughAir, transmittance } from "../scene/space/atmosphere.js";

test("matahari di atas kepala hampir putih, di cakrawala memerah, di balik Bumi gelap", () => {
  const [r, g, b] = transmittance(0, 1);
  assert.ok(r > 0.85 && g > 0.75 && b > 0.6, `${r} ${g} ${b}`);
  const low = transmittance(0, 0.01);
  assert.ok(low[0] > low[1] * 1.5 && low[1] > low[2] * 1.5, low.join(" "));
  assert.deepEqual(transmittance(0, -0.2), [0, 0, 0]);
});

test("dari orbit, cahaya matahari penuh, lalu meredup, lalu hilang di balik Bumi", () => {
  const eye = [1.135, 0, 0];
  const dip = Math.acos(1 / 1.135);
  const seen = (degrees) => { const a = -dip + (degrees * Math.PI) / 180; return sunThroughAir(eye, [Math.sin(a), Math.cos(a), 0]); };
  assert.ok(seen(8)[2] > 0.99);
  assert.ok(seen(0.4)[0] < seen(1.6)[0]);
  assert.ok(seen(-1)[0] < 1e-3);
});

test("peta cahaya terisi penuh tanpa nilai rusak", () => {
  const data = buildLut();
  assert.equal(data.length, LUT.width * LUT.height * 4);
  assert.ok(data.every((value) => value >= 0 && value <= 1));
});
