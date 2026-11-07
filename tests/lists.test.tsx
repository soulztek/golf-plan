import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PersonalLists } from "../src/PersonalLists";
import { ListData, emptyLists, normalizeLists, updateLists, mergeLists, reconcileGolfLists, visibleLists, visibleTasks } from "../src/listData";
import { mergeGolfStores, stableJson } from "../src/sync/merge";
let passed = 0;
const test = (name: string, run: () => void) => { run(); passed++; console.log(`PASS ${name}`); };
const list = updateLists(undefined, { type: "add-list", id: "l1", name: " Practice " }, 100);
const base = updateLists(list, { type: "add-task", id: "t1", listId: "l1", text: " Pack tees " }, 110);
const edit = (d: ListData, text: string, at: number) => updateLists(d, { type: "edit-task", id: "t1", text }, at);
const done = (d: ListData, checked: boolean, at: number) => updateLists(d, { type: "set-done", id: "t1", done: checked }, at);
const del = (d: ListData, at: number) => updateLists(d, { type: "delete-task", id: "t1" }, at);
const eq = (a: unknown, b: unknown) => assert.equal(stableJson(a), stableJson(b));
test("older stores default to empty checklists without fake entries", () => {
  eq(normalizeLists(undefined), { lists: {}, tasks: {} });
  eq(normalizeLists(null), emptyLists());
  assert.equal(visibleLists(emptyLists()).length, 0);
});
test("normalization rejects malformed entries and timestamps", () => {
  const bad = { lists: { bad: { id: "wrong", name: { value: "x", at: 1 }, createdAt: 0 } }, tasks: { bad: { id: "bad", listId: "l1", createdAt: 0, text: { value: "x", at: NaN }, done: { value: true, at: 0 } } } };
  eq(normalizeLists(bad), emptyLists());
});
test("add list and task trims text, keeps stable IDs and timestamps", () => {
  assert.equal(base.lists.l1.name.value, "Practice");
  assert.equal(base.tasks.t1.text.value, "Pack tees");
  assert.equal(base.tasks.t1.done.value, false);
  assert.equal(base.tasks.t1.createdAt, 110);
});
test("whitespace-only submissions and orphan tasks are rejected", () => {
  eq(updateLists(base, { type: "add-list", id: "blank", name: " " }), base);
  eq(updateLists(base, { type: "add-task", id: "blank", listId: "l1", text: " " }), base);
  eq(updateLists(base, { type: "add-task", id: "orphan", listId: "missing", text: "x" }), base);
});
test("rename list and edit task preserve original IDs and creation times", () => {
  const x = updateLists(edit(base, "Pack balls", 120), { type: "rename-list", id: "l1", name: "Golf bag" }, 130);
  assert.equal(x.lists.l1.name.value, "Golf bag");
  assert.equal(x.lists.l1.createdAt, 100);
  assert.equal(x.tasks.t1.createdAt, 110);
  assert.equal(x.tasks.t1.text.value, "Pack balls");
  assert.equal(base.tasks.t1.text.value, "Pack tees");
});
test("check then uncheck retains the newer false value", () => {
  const x = done(done(base, true, 120), false, 130);
  assert.equal(x.tasks.t1.done.value, false);
  assert.equal(mergeLists(x, done(base, true, 120)).tasks.t1.done.value, false);
});
test("newer text edit survives a stale device completion", () => {
  const a = edit(base, "Pack balls", 120), b = done(base, true, 130);
  const merged = mergeLists(a, b);
  assert.equal(merged.tasks.t1.text.value, "Pack balls");
  assert.equal(merged.tasks.t1.done.value, true);
});
test("concurrent additions and list rename are unioned", () => {
  const a = updateLists(base, { type: "add-task", id: "t2", listId: "l1", text: "Glove" }, 120);
  const b = updateLists(base, { type: "rename-list", id: "l1", name: "Bag" }, 130);
  const merged = mergeLists(a, b);
  assert.equal(visibleTasks(merged, "l1").length, 2);
  assert.equal(merged.lists.l1.name.value, "Bag");
});
test("task deletion hides the task and keeps a tombstone", () => {
  const x = del(base, 120);
  assert.equal(visibleTasks(x, "l1").length, 0);
  assert.equal(x.tasks.t1.deletedAt, 120);
});
test("stale or later offline edits cannot resurrect deleted tasks", () => {
  const a = del(base, 120), b = edit(done(base, true, 9000), "Offline edit", 9001);
  assert.equal(visibleTasks(mergeLists(a, base), "l1").length, 0);
  assert.equal(visibleTasks(mergeLists(a, b), "l1").length, 0);
  eq(updateLists(a, { type: "add-task", id: "t1", listId: "l1", text: "Reuse deleted ID" }, 10000), a);
});
test("list deletion hides children added on a stale device", () => {
  const a = updateLists(base, { type: "delete-list", id: "l1" }, 120);
  const b = updateLists(base, { type: "add-task", id: "t2", listId: "l1", text: "Offline task" }, 9000);
  const merged = mergeLists(a, b);
  assert.equal(visibleLists(merged).length, 0);
  assert.equal(visibleTasks(merged, "l1").length, 0);
  assert.ok(merged.tasks.t2);
  eq(updateLists(a, { type: "add-task", id: "new", listId: "l1", text: "No" }), a);
});
test("logical clock advances when wall clock goes backwards", () => {
  const x = done(edit(base, "Changed", 9000), true, 1);
  assert.equal(x.tasks.t1.done.at, 9001);
});
test("same-timestamp conflicts resolve deterministically in either order", () => {
  const a = edit(base, "A", 120), b = edit(base, "B", 120);
  eq(mergeLists(a, b), mergeLists(b, a));
  eq(mergeLists(done(base, true, 120), done(base, false, 120)), mergeLists(done(base, false, 120), done(base, true, 120)));
});
test("merge is commutative, associative and idempotent", () => {
  const a = edit(base, "A", 130), b = done(base, true, 140), c = del(base, 150);
  eq(mergeLists(a, b), mergeLists(b, a));
  eq(mergeLists(mergeLists(a, b), c), mergeLists(a, mergeLists(b, c)));
  eq(mergeLists(a, a), a);
});
test("JSON backup round trip retains tasks, completion and tombstones", () => {
  const x = updateLists(done(base, true, 120), { type: "add-list", id: "l2", name: "Empty" }, 130);
  const y = updateLists(x, { type: "delete-list", id: "l2" }, 140);
  eq(normalizeLists(JSON.parse(JSON.stringify(y))), y);
});
test("golf merge preserves check-ins, workout IDs, logs and list conflicts", () => {
  const local = { lists: edit(base, "Balls", 120), days: { "2026-11-07": { c: { strength: true }, drills: { "simple:v1:strength:done": true } } }, logs: [{ date: "2026-11-07", kind: "speed", value: 98 }] };
  const remote = { lists: done(base, true, 130), days: { "2026-11-07": { c: { mobility: true } } }, logs: [] };
  const x = mergeGolfStores(local, remote);
  assert.equal(x.lists.tasks.t1.done.value, true);
  assert.equal(x.lists.tasks.t1.text.value, "Balls");
  assert.equal(x.days["2026-11-07"].c.strength, true);
  assert.equal(x.days["2026-11-07"].c.mobility, true);
  assert.equal(x.days["2026-11-07"].drills["simple:v1:strength:done"], true);
  assert.equal(x.logs.length, 1);
});
test("clean same-account pull repairs overwritten list uploads only", () => {
  const local = { lists: edit(base, "Local", 120), days: { local: true } };
  const remote = { lists: done(base, true, 130), days: { remote: true } };
  const result = reconcileGolfLists(local, remote);
  assert.equal(result.lists.tasks.t1.text.value, "Local");
  assert.equal(result.lists.tasks.t1.done.value, true);
  eq(result.days, remote.days);
});
test("clean pull retains deleted entries instead of resurrecting", () => {
  const x = reconcileGolfLists({ lists: del(base, 120) }, { lists: base });
  assert.equal(visibleTasks(x.lists, "l1").length, 0);
});
test("edits made while a sync upload is in flight survive the final apply", () => {
  const snapshot = { lists: base };
  const inFlightResult = { lists: done(base, true, 120) };
  const latest = { lists: edit(base, "Edited during upload", 130) };
  const applied = reconcileGolfLists(latest, inFlightResult);
  assert.equal(applied.lists.tasks.t1.text.value, "Edited during upload");
  assert.equal(applied.lists.tasks.t1.done.value, true);
  assert.notEqual(stableJson(applied), stableJson(snapshot));
});
test("prototype-like IDs do not alter object prototypes", () => {
  const x = updateLists(emptyLists(), { type: "add-list", id: "__proto__", name: "Safe" }, 100);
  assert.equal(visibleLists(mergeLists(x, emptyLists())).length, 1);
  assert.equal(({} as any).name, undefined);
});
test("empty UI explains checklists versus timed reminders", () => {
  const html = renderToStaticMarkup(<PersonalLists onAction={() => {}} />);
  assert.match(html, /Create your first list/);
  assert.match(html, /not timed reminders or alarms/);
  assert.match(html, /Signing out does not erase local lists/);
  assert.doesNotMatch(html, /Pack tees/);
});
test("populated UI has accessible inputs, checkbox and completed section", () => {
  const x = updateLists(base, { type: "add-task", id: "t2", listId: "l1", text: "Water" }, 120);
  const html = renderToStaticMarkup(<PersonalLists data={done(x, true, 130)} onAction={() => {}} />);
  assert.match(html, /aria-label="Choose a list"/);
  assert.match(html, /aria-label="New task"/);
  assert.match(html, /type="checkbox"/);
  assert.match(html, /Completed \(1\)/);
  assert.match(html, /1 left/);
});
test("task text is escaped, not rendered as HTML", () => {
  const html = renderToStaticMarkup(<PersonalLists data={edit(base, "<script>bad</script>", 120)} onAction={() => {}} />);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});
console.log(`${passed} checklist tests passed.`);
