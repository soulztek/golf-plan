import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuddyPanel, ShareSheet } from "../src/BuddyPanel";
import { APP_URL, CARD_H, CARD_W, NOTE_MAX, buildShareCardModel, cleanHighlight, drawShareCard, formatCardDate, shareFileName, shareText, smsLink, wrapLines } from "../src/lib/shareCard";
import { buddyError, buildCheckinPayload, buildKudosPayload, completedSessions, createInvite, displayInviteCode, giveKudos, normalizeInviteCode, postCheckin, redeemInvite, shapeFeed, unfriend } from "../src/lib/buddy";

let passed = 0;
const test = (name: string, run: () => void | Promise<void>) => { const r = run(); const done = () => { passed++; console.log(`PASS ${name}`); }; return r && (r as any).then ? (r as Promise<void>).then(done) : done(); };

// ---- recording fakes ----
function fakeCtx() {
  const texts: string[] = []; const ctx: any = { fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "left", textBaseline: "alphabetic", rects: 0,
    fillRect() { ctx.rects++; }, fillText(t: string) { texts.push(t); }, measureText(t: string) { return { width: t.length * 20 }; }, beginPath() {}, arc() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {}, roundRect() {} };
  return { ctx, texts };
}
function fakeApi() {
  const calls: any[] = [];
  const chain = (table: string) => { const rec: any = { table, ops: [] }; calls.push(rec);
    const p: any = new Proxy({}, { get: (_t, k: string) => { if (k === "then") return (res: any) => res({ data: [], error: null }); return (...args: any[]) => { rec.ops.push([k, ...args]); return p; }; } }); return p; };
  return { calls, api: { from: chain, rpc: (name: string, args?: any) => { calls.push({ rpc: name, args }); return Promise.resolve({ data: name === "create_friend_invite" ? "ABCD2345" : [{ friend_id: "f1", display_name: "Sam" }], error: null }); } } as any };
}

// ---- Option 1: share card ----
test("date label is calendar-exact and rejects junk", () => {
  assert.equal(formatCardDate("2026-12-01"), "Tue, Dec 1");
  assert.equal(formatCardDate("2026-02-30"), "");
  assert.equal(formatCardDate("tomorrow"), "");
});
test("highlight is one line and capped at 140 characters", () => {
  assert.equal(cleanHighlight("  new\n\nPR   today "), "new PR today");
  assert.equal(cleanHighlight("x".repeat(300)).length, NOTE_MAX);
  assert.equal(cleanHighlight(undefined), "");
});
test("card model: Full/Minimum label, title fallback, long titles trimmed", () => {
  assert.equal(buildShareCardModel({ title: "Strength A", kind: "minimum", date: "2026-12-01" }).kindLabel, "Minimum");
  assert.equal(buildShareCardModel({ title: "TheStack", kind: "full", date: "2026-12-01" }).kindLabel, "Full");
  assert.equal(buildShareCardModel({ title: " ", kind: "full", date: "2026-12-01" }).title, "Training session");
  assert.equal(buildShareCardModel({ title: "y".repeat(90), kind: "full", date: "2026-12-01" }).title.length, 60);
});
test("share text and filenames", () => {
  const m = buildShareCardModel({ title: "Strength A", kind: "minimum", date: "2026-12-01", highlight: "solid" });
  assert.equal(shareText(m), `Strength A done (minimum) · Tue, Dec 1\n“solid”\nGolf Speed Plan ${APP_URL}`);
  assert.equal(shareFileName(m), "golf-speed-plan-2026-12-01-strength-a.png");
  assert.ok(smsLink("a b&c").startsWith("sms:?&body=a%20b%26c"));
});
test("card draws a 1080x1350 minimalist layout with no guilt wording", () => {
  assert.deepEqual([CARD_W, CARD_H], [1080, 1350]);
  const { ctx, texts } = fakeCtx(); drawShareCard(ctx, buildShareCardModel({ title: "Strength A", kind: "full", date: "2026-12-01", highlight: "Felt strong" }));
  const all = texts.join(" | ");
  for (const want of ["Golf Speed Plan", "Strength A", "Full", "Tue, Dec 1", "“Felt strong”"]) assert.ok(all.includes(want), want);
  assert.ok(!/miss|streak|rank|leader|behind|skipped|failed/i.test(all), all);
});
test("long text wraps and truncates with an ellipsis", () => {
  const { ctx } = fakeCtx(); const lines = wrapLines(ctx, "one two three four five six seven eight nine ten", 100, 2);
  assert.equal(lines.length, 2); assert.ok(lines[1].endsWith("…"));
});

// ---- Completed sessions ----
test("only finished training sessions are shareable, never habits", () => {
  const rec = { c: { water: true, protein: true, bed: true, strength: true, speed: true, mobility: false }, min: { speed: true } };
  const s = completedSessions(rec, (k) => (k === "strength" ? "Strength A + power primer (6:32)" : k));
  assert.deepEqual(s.map((x) => [x.title, x.kind]), [["Strength A", "full"], ["TheStack", "minimum"]]);
  assert.deepEqual(completedSessions(undefined, (k) => k), []);
  assert.deepEqual(completedSessions({ c: { water: true } }, (k) => k), []);
});

// ---- Option 2: validation + payload privacy ----
test("check-in payload is whitelisted: Lists, notes and user_data can't leak", () => {
  const dirty: any = { title: "Strength A", kind: "full", date: "2026-12-01", note: " solid\nwork ", lists: { l1: "private" }, notes: "my diary", user_data: { x: 1 }, email: "me@x.com", user_id: "someone-else" };
  const r = buildCheckinPayload(dirty); assert.ok(r.ok);
  if (r.ok) { assert.deepEqual(Object.keys(r.payload).sort(), ["note", "session_date", "session_kind", "session_title"]); assert.equal(r.payload.note, "solid work"); assert.ok(!JSON.stringify(r.payload).includes("private") && !JSON.stringify(r.payload).includes("diary")); }
});
test("check-in validation", () => {
  assert.equal(buildCheckinPayload({ title: "", kind: "full", date: "2026-12-01" }).ok, false);
  assert.equal(buildCheckinPayload({ title: "A", kind: "huge" as any, date: "2026-12-01" }).ok, false);
  assert.equal(buildCheckinPayload({ title: "A", kind: "full", date: "12/01/2026" }).ok, false);
  assert.equal(buildCheckinPayload({ title: "A", kind: "full", date: "2026-12-01", note: "z".repeat(141) }).ok, false);
  const ok = buildCheckinPayload({ title: "A", kind: "minimum", date: "2026-12-01", note: "  " }); assert.ok(ok.ok && ok.payload.note === null);
});
test("props validation: only 👏 🔥 💪, one line max 140", () => {
  assert.equal(buildKudosPayload({ checkinId: "c1", emoji: "🍕" }).ok, false);
  assert.equal(buildKudosPayload({ checkinId: "", emoji: "🔥" }).ok, false);
  assert.equal(buildKudosPayload({ checkinId: "c1", emoji: "💪", note: "z".repeat(141) }).ok, false);
  const r = buildKudosPayload({ checkinId: "c1", emoji: "🔥", note: " solid work " }); assert.ok(r.ok && r.payload.note === "solid work");
});
test("invite codes: normalize, reject look-alikes, display", () => {
  assert.equal(normalizeInviteCode("abcd-2345"), "ABCD2345");
  assert.equal(normalizeInviteCode(" abcd 2345 "), "ABCD2345");
  assert.equal(normalizeInviteCode("ABCD234"), null);
  assert.equal(normalizeInviteCode("ABCD23O5"), null);
  assert.equal(displayInviteCode("ABCD2345"), "ABCD-2345");
});
test("feed: newest first, own vs buddy, kudos visibility, no streak/missed fields", () => {
  const rows: any[] = [
    { id: "1", user_id: "me", session_title: "TheStack", session_kind: "full", session_date: "2026-11-30", note: null, created_at: "2026-11-30T12:00:00Z", checkin_kudos: [{ id: "k1", user_id: "f1", emoji: "🔥", note: "nice" }] },
    { id: "2", user_id: "f1", session_title: "Strength B", session_kind: "minimum", session_date: "2026-12-01", note: "short but done", created_at: "2026-12-01T12:00:00Z", checkin_kudos: [{ id: "k2", user_id: "me", emoji: "👏", note: null }] },
  ];
  const feed = shapeFeed(rows, "me", [{ friend_id: "f1", display_name: "Sam", since: "" }]);
  assert.deepEqual(feed.map((f) => f.id), ["2", "1"]);
  assert.equal(feed[0].who, "Sam"); assert.equal(feed[0].kudosFromMe?.emoji, "👏"); assert.equal(feed[0].kindLabel, "Minimum");
  assert.equal(feed[1].who, "You"); assert.deepEqual(feed[1].kudosReceived, [{ emoji: "🔥", note: "nice", from: "Sam" }]);
  assert.ok(!/miss|streak|rank/i.test(JSON.stringify(feed)));
});
test("friendly errors: offline, tables not live, invite codes", () => {
  assert.match(buddyError(new Error("TypeError: Failed to fetch")), /No connection/);
  assert.match(buddyError({ code: "PGRST205", message: "Could not find the table 'public.workout_checkins' in the schema cache" }), /isn't switched on/);
  assert.match(buddyError({ code: "P0001", message: "Invite code not found or expired. Ask your buddy for a fresh one." }), /^Invite code not found/);
  assert.match(buddyError({ code: "28000", message: "Sign in first" }), /Sign in/);
  assert.equal(buddyError({ message: "internal detail leak" }), "Something didn't go through. Try again in a moment.");
});

// ---- Supabase calls hit only the buddy tables / RPCs, with minimal payloads ----
(async () => {
  await test("postCheckin upserts ONLY workout_checkins with the 4-field payload", async () => {
    const f = fakeApi(); const built = buildCheckinPayload({ title: "TheStack", kind: "full", date: "2026-12-01", note: "good" }); assert.ok(built.ok);
    if (built.ok) await postCheckin(f.api, built.payload);
    assert.equal(f.calls.length, 1); assert.equal(f.calls[0].table, "workout_checkins");
    const [op, payload, opts] = f.calls[0].ops[0]; assert.equal(op, "upsert");
    assert.deepEqual(Object.keys(payload).sort(), ["note", "session_date", "session_kind", "session_title"]); assert.equal(opts.onConflict, "user_id,session_date,session_title");
  });
  await test("giveKudos inserts first time, updates only emoji+note afterwards", async () => {
    let f = fakeApi(); await giveKudos(f.api, { checkinId: "c1", emoji: "🔥", note: "yes" });
    assert.equal(f.calls[0].ops[0][0], "insert");
    f = fakeApi(); await giveKudos(f.api, { checkinId: "c1", emoji: "💪", existingId: "k1" });
    assert.equal(f.calls[0].ops[0][0], "update"); assert.deepEqual(Object.keys(f.calls[0].ops[0][1]).sort(), ["emoji", "note"]);
    await assert.rejects(giveKudos(f.api, { checkinId: "c1", emoji: "🍕" }));
  });
  await test("invite RPCs and unfriend use canonical pair order", async () => {
    const f = fakeApi(); assert.equal(await createInvite(f.api), "ABCD2345");
    const b = await redeemInvite(f.api, "abcd-2345"); assert.equal(b?.display_name, "Sam");
    assert.deepEqual(f.calls[1], { rpc: "redeem_friend_invite", args: { p_code: "ABCD2345" } });
    await assert.rejects(redeemInvite(f.api, "nope"));
    await unfriend(f.api, "zzz", "aaa");
    const ops = f.calls[2].ops; assert.equal(f.calls[2].table, "friendships"); assert.deepEqual(ops.slice(1).map((o: any) => o.slice(1)), [["user_a", "aaa"], ["user_b", "zzz"]]);
  });

  // ---- UI ----
  const cloudOut: any = { ready: true, session: null, email: null, status: "off", lastSync: null, error: "", household: null, members: [], pending: "" };
  const cloudIn: any = { ...cloudOut, session: { user: { id: "me" } }, email: "me@x.com", status: "synced" };
  const sessions = [{ key: "strength", title: "Strength A", kind: "full" as const }, { key: "speed", title: "TheStack", kind: "minimum" as const }];
  await test("signed out: share still works, friendly sign-in prompt, no buddy controls", () => {
    const html = renderToStaticMarkup(<BuddyPanel cloud={cloudOut} today="2026-12-01" sessions={sessions} onOpenSettings={() => {}} />);
    assert.ok(html.includes("Today&#x27;s wins") && html.includes("Strength A") && html.includes("Share card"));
    assert.ok(html.includes("Train with a buddy") && html.includes("Sign in") && html.includes("works without signing in"));
    assert.ok(!html.includes("Post to buddy") && !html.includes("Connect a buddy") && !html.includes("Finished sessions"));
  });
  await test("signed in: connect flow and quiet empty feed", () => {
    const html = renderToStaticMarkup(<BuddyPanel cloud={cloudIn} today="2026-12-01" sessions={[]} onOpenSettings={() => {}} />);
    assert.ok(html.includes("Connect a buddy") && html.includes("Make my invite code") && html.includes("Have a code?") && html.includes("Finished sessions"));
    assert.ok(html.includes("Finish a session and it shows up here"));
    assert.ok(!/miss|streak|leaderboard|rank/i.test(html), "no guilt or ranking words");
  });
  await test("share sheet offers Text my buddy, Download PNG, Copy text and states what is shared", () => {
    const html = renderToStaticMarkup(<ShareSheet session={{ title: "Strength A", kind: "full", date: "2026-12-01" }} onClose={() => {}} />);
    for (const w of ["Share your session", "Text my buddy", "Download PNG", "Copy text", "Only the session name"]) assert.ok(html.includes(w), w);
    assert.ok(html.includes('role="dialog"') && html.includes('maxLength="140"'));
  });
  console.log(`\n${passed} buddy tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
