import assert from "node:assert/strict";
import { test } from "node:test";
import { solarScene } from "./solar.mjs";

for (const [date, dawn, dusk] of [
  ["2026-06-21", "04:55", "20:18"],
  ["2026-12-21", "08:00", "17:00"],
  ["2028-02-29", "07:10", "18:20"],
]) {
  test(date, () => {
    const at = time => solarScene(new Date(date + "T" + time + ":00Z"));
    assert.equal(at("00:00"), "noche");
    assert.equal(at(dawn), "amanecer");
    assert.equal(at("12:30"), "dia");
    assert.equal(at(dusk), "atardecer");
    assert.equal(at("22:30"), "noche");
  });
}
