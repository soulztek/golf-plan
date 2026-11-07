import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SimpleWorkout } from "../src/SimpleWorkout";
import { SIMPLE_BLOCKS, SimplePhase, simpleItemKey, simpleDoneKey, simpleAllChecked, finishSimpleBlock } from "../src/workoutPlan";
import { mergeGolfStores } from "../src/sync/merge";

let passed = 0;
const test = (name: string, run: () => void) => { run(); passed++; console.log(`PASS ${name}`); };
const checked = (phase: SimplePhase) => Object.fromEntries(SIMPLE_BLOCKS[phase].exercises.map((e) => [simpleItemKey(phase, e.id), true]));
const all = { ...checked("stretch"), ...checked("strength") };

test("15 minutes mobility + 40 minutes strength, including rest", () => {
  for (const phase of ["stretch", "strength"] as const) {
    const b = SIMPLE_BLOCKS[phase];
    assert.equal(b.exercises.reduce((n, e) => n + e.minutes, 0), b.minutes);
    assert.ok(b.exercises.every((e) => e.minutes > 0 && e.cue && e.easier && e.dose));
  }
  assert.equal(SIMPLE_BLOCKS.stretch.minutes + SIMPLE_BLOCKS.strength.minutes, 55);
});
test("stable item IDs are unique and separate from existing drills", () => {
  const ids = (["stretch", "strength"] as const).flatMap((p) => [...SIMPLE_BLOCKS[p].exercises.map((e) => simpleItemKey(p, e.id)), simpleDoneKey(p)]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => id.startsWith("simple:v1:")));
});
test("legacy day without optional fields loads with nothing checked", () => {
  const day = { c: { water: true } };
  assert.equal(simpleAllChecked("stretch", day.drills), false);
  assert.equal(finishSimpleBlock(day, "stretch"), day);
});
test("partial or skipped mobility cannot earn completion", () => {
  const drills = checked("stretch");
  delete drills[simpleItemKey("stretch", "hips")];
  const day = { c: {}, drills };
  assert.equal(finishSimpleBlock(day, "stretch"), day);
});
test("workout cannot finish before stretching, even with all boxes ticked", () => {
  const day = { c: {}, drills: all };
  assert.equal(finishSimpleBlock(day, "strength"), day);
});
const original = { c: { water: true }, drills: { oldDrill: true, ...all }, min: { hips: true }, notes: "Keep my notes", round: { score: "42" } };
const stretched = finishSimpleBlock(original, "stretch");
const finished = finishSimpleBlock(stretched, "strength");
test("completion updates existing check-ins and preserves original data", () => {
  assert.deepEqual(finished.c, { water: true, mobility: true, strength: true });
  assert.equal(finished.drills.oldDrill, true);
  assert.equal(finished.notes, original.notes);
  assert.equal(finished.round, original.round);
  assert.equal(finished.min.hips, true);
  assert.equal(finished.drills[simpleDoneKey("stretch")], true);
  assert.equal(finished.drills[simpleDoneKey("strength")], true);
  assert.equal(original.c.mobility, undefined);
});
test("repeat completion is idempotent and creates no second XP check-in", () => {
  assert.deepEqual(finishSimpleBlock(finished, "strength"), finished);
  assert.deepEqual(Object.keys(finished.c).sort(), ["mobility", "strength", "water"]);
});
test("full session upgrades prior minimum without erasing other minimums", () => {
  const day = { c: { mobility: true, strength: true }, drills: { ...all, [simpleDoneKey("stretch")]: true }, min: { mobility: true, strength: true, hips: true } };
  const result = finishSimpleBlock(finishSimpleBlock(day, "stretch"), "strength");
  assert.equal(result.min.mobility, false);
  assert.equal(result.min.strength, false);
  assert.equal(result.min.hips, true);
});
test("JSON round trip retains checklist and completion", () => {
  const restored = JSON.parse(JSON.stringify(finished));
  assert.equal(simpleAllChecked("strength", restored.drills), true);
  assert.equal(restored.drills[simpleDoneKey("strength")], true);
});
test("existing golf merge retains new progress alongside legacy data", () => {
  const local = { days: { "2026-11-10": finished }, logs: [{ date: "2026-11-10", kind: "speed", value: 98 }] };
  const remote = { days: { "2026-11-10": { c: { protein: true }, drills: { remoteDrill: true } } }, logs: [{ date: "2026-11-09", kind: "speed", value: 97 }] };
  const merged = mergeGolfStores(local, remote);
  assert.equal(merged.days["2026-11-10"].drills[simpleDoneKey("strength")], true);
  assert.equal(merged.days["2026-11-10"].drills.remoteDrill, true);
  assert.equal(merged.days["2026-11-10"].c.protein, true);
  assert.equal(merged.logs.length, 2);
});
const render = (extra: any = {}) => renderToStaticMarkup(<SimpleWorkout date="2026-11-10" drills={{}} strengthDay={true} roundDay={false} testingDay={false} onToggle={() => {}} onFinish={() => {}} onStart={() => {}} timer={() => null} {...extra} />);
test("initial screen clearly orders both stages and locks lifting", () => {
  const html = render();
  assert.ok(html.indexOf("Stretching + mobility") < html.indexOf("Full-body workout"));
  assert.match(html, /Start stretching/);
  assert.match(html, /disabled=""[^>]*>Finish stretching first/);
  assert.match(html, /instead of Strength A\/B, not on top/);
});
test("saved stretching completion unlocks Start workout", () => {
  const html = render({ drills: { [simpleDoneKey("stretch")]: true } });
  assert.match(html, /Start workout/);
  assert.doesNotMatch(html, /Finish stretching first/);
});
test("round, rest and testing days retain recovery messaging", () => {
  assert.match(render({ roundDay: true, strengthDay: false }), /Round day: gentle mobility only/);
  assert.match(render({ strengthDay: false }), /No strength session scheduled/);
  assert.match(render({ testingDay: true }), /Testing day: keep your testing plan/);
});
test("finished day does not offer another workout or duplicate credit", () => {
  const html = render({ drills: finished.drills });
  assert.match(html, /Session complete/);
  assert.doesNotMatch(html, /Start workout/);
  assert.match(html, /no duplicate XP/);
});
console.log(`${passed} workout tests passed.`);
