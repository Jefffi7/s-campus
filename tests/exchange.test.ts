import assert from "node:assert/strict";
import { test } from "node:test";
import { findNeeds, planNeeds, surplusOf, type Line, type Place } from "../src/lib/exchange.ts";

const place = (id: string, over: Partial<Place> = {}): Place => ({ id, name: id, kind: "classroom", floor: 1, available: true, building_id: "b1", building: "B1", x: 0, z: 0, ...over });
const line = (classroom_id: string, required: number, working: number, over: Partial<Line> = {}): Line => ({ classroom_id, resource_id: "chair", required, working, reserved: 0, incoming: 0, ...over });
const run = (lines: Line[], places: Place[]) => planNeeds(findNeeds(lines, places), lines, places);

test("needs 10, sources have 7 and 5: takes 7 then 3", () => {
  const [p] = run([line("A", 30, 20), line("B", 30, 37), line("C", 30, 35)], ["A", "B", "C"].map((i) => place(i)));
  assert.deepEqual(p.moves.map((m) => [m.source_id, m.quantity]), [["B", 7], ["C", 3]]);
  assert.equal(p.remaining, 0);
});
test("never promises the same surplus twice and never drains a source", () => {
  const lines = [line("A", 10, 4), line("B", 10, 5), line("C", 10, 18)];
  const plans = run(lines, ["A", "B", "C"].map((i) => place(i)));
  const taken = plans.flatMap((p) => p.moves).reduce((n, m) => n + m.quantity, 0);
  assert.equal(taken, 8);
  assert.equal(plans.reduce((n, p) => n + p.remaining, 0), 3);
});
test("reserved units are not surplus, incoming units reduce the shortage", () => {
  assert.equal(surplusOf(line("A", 10, 18, { reserved: 6 })), 2);
  assert.equal(findNeeds([line("A", 10, 4, { incoming: 6 })], [place("A")]).length, 0);
});
test("with equal stock the nearer room ranks first", () => {
  const [p] = run([line("A", 10, 5), line("far", 10, 15), line("near", 10, 15)], [place("A"), place("far", { building_id: "b2", x: 30 }), place("near")]);
  assert.equal(p.moves[0].source_id, "near");
});
test("closed rooms give but do not ask", () => {
  const lines = [line("closed", 10, 0), line("A", 10, 10)];
  assert.equal(run(lines, [place("closed", { available: false }), place("A")]).length, 0);
});
