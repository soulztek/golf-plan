// Buddy: share a finished session as a card (works signed out) and, when signed in, check in with a 1-on-1 training buddy.
// Calm by design: completed sessions only, no streaks, no missed days, no rankings, nothing posts without a tap.
import React, { useCallback, useEffect, useState } from "react";
import { CARD, I } from "./Shell";
import { CloudApi, sb } from "./sync/cloud";
import { APP_URL, ShareCardModel, buildShareCardModel, copyText, downloadCard, nativeShare, renderShareCardCanvas, shareText, smsLink, NOTE_MAX } from "./lib/shareCard";
import { Buddy, CompletedSession, FeedItem, KUDOS, buddyError, buildCheckinPayload, createInvite, currentInvite, displayInviteCode, giveKudos, listBuddies, loadFeed, normalizeInviteCode, postCheckin, redeemInvite, removeKudos, shapeFeed, unfriend } from "./lib/buddy";

const pill = (soft?: boolean, small?: boolean): React.CSSProperties => ({ minHeight: small ? 40 : 48, padding: small ? "0 14px" : "0 18px", borderRadius: 999, border: "none", background: soft ? "var(--fill2)" : "var(--ink)", color: soft ? "var(--text)" : "var(--on-ink)", fontSize: small ? 14 : 15, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 });
const field: React.CSSProperties = { width: "100%", minHeight: 46, padding: "10px 14px", borderRadius: 14, border: "none", background: "var(--fill2)", color: "var(--text)", fontSize: 16, boxSizing: "border-box" };
const muted: React.CSSProperties = { fontSize: 14, lineHeight: "20px", color: "var(--text2)", margin: 0 };
const kindPill = (kind: string): React.CSSProperties => ({ fontSize: 12.5, fontWeight: 600, padding: "3px 10px", borderRadius: 999, background: kind === "minimum" ? "var(--fill2)" : "var(--ink)", color: kind === "minimum" ? "var(--text2)" : "var(--on-ink)" });
const prettyDate = (iso: string) => buildShareCardModel({ title: "x", kind: "full", date: iso }).dateLabel;

/** Bottom sheet: preview + Share / Download / Copy / Text my buddy. */
export function ShareSheet(props: { session: { title: string; kind: "full" | "minimum"; date: string }; onClose: () => void }) {
  const [highlight, setHighlight] = useState("");
  const [msg, setMsg] = useState("");
  const [img, setImg] = useState("");
  const model: ShareCardModel = buildShareCardModel({ ...props.session, highlight });
  useEffect(() => { try { setImg(renderShareCardCanvas(model).toDataURL("image/png")); } catch (_e) { setImg(""); } }, [model.title, model.kind, model.date, model.highlight]);
  const canNative = typeof navigator !== "undefined" && typeof (navigator as any).share === "function";
  const text = shareText(model);
  return <div role="dialog" aria-modal="true" aria-label="Share your session" style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={props.onClose}>
    <div onClick={(e) => e.stopPropagation()} style={{ ...CARD, width: "100%", maxWidth: 520, maxHeight: "92vh", overflowY: "auto", borderRadius: "24px 24px 0 0", padding: "20px 20px calc(env(safe-area-inset-bottom) + 20px)", display: "grid", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <strong style={{ fontSize: 19 }}>Share your session</strong>
        <button onClick={props.onClose} aria-label="Close" style={{ ...pill(true, true), width: 40, padding: 0 }}>{I("x", 18)}</button>
      </div>
      {img ? <img src={img} alt={`Share card: ${model.title}, ${model.kindLabel}`} style={{ width: "100%", maxWidth: 260, margin: "0 auto", borderRadius: 14, boxShadow: "var(--shadow)" }} /> : <p style={muted}>Preview isn't available here, but sharing the text still works.</p>}
      <input value={highlight} maxLength={NOTE_MAX} onChange={(e) => setHighlight(e.target.value)} placeholder="Add a one-line highlight (optional)" aria-label="Highlight" style={field} />
      <div style={{ display: "grid", gap: 10 }}>
        {canNative && <button style={pill()} onClick={async () => { const r = await nativeShare(model); if (r === "unsupported") setMsg("Sharing isn't available here. Try Download or Copy."); else if (r === "shared") setMsg("Shared."); }}>{I("share", 18)} Share</button>}
        <a href={smsLink(text)} style={{ ...pill(canNative), textDecoration: "none" }}>{I("send", 18)} Text my buddy</a>
        <div style={{ display: "flex", gap: 10 }}>
          <button style={{ ...pill(true), flex: 1 }} onClick={async () => { try { await downloadCard(model); setMsg("Image saved. Add it to a story or message."); } catch (_e) { setMsg("Couldn't make the image on this device."); } }}>Download PNG</button>
          <button style={{ ...pill(true), flex: 1 }} onClick={async () => setMsg((await copyText(text)) ? "Copied." : "Couldn't copy. Select the text instead.")}>Copy text</button>
        </div>
      </div>
      <div role="status" aria-live="polite" style={{ ...muted, minHeight: 20 }}>{msg}</div>
      <p style={{ ...muted, fontSize: 12.5 }}>Only the session name, Full or Minimum, the date and your highlight are included. Nothing else leaves your phone.</p>
    </div>
  </div>;
}

function KudosBar(props: { item: FeedItem; busy: boolean; onGive: (emoji: string, note: string) => void; onRemove: (id: string) => void }) {
  const mine = props.item.kudosFromMe;
  const [open, setOpen] = useState(false); const [note, setNote] = useState(mine?.note || "");
  const [emoji, setEmoji] = useState(mine?.emoji || "👏");
  return <div style={{ display: "grid", gap: 8 }}>
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      {KUDOS.map((k) => <button key={k} disabled={props.busy} aria-label={`Send ${k}`} aria-pressed={mine?.emoji === k} onClick={() => { setEmoji(k); props.onGive(k, note); }} style={{ ...pill(mine?.emoji !== k, true), width: 48, padding: 0, fontSize: 20 }}>{k}</button>)}
      <button style={{ ...pill(true, true), background: "transparent", color: "var(--text2)" }} onClick={() => setOpen(!open)}>{open ? "Hide" : mine?.note ? "Edit line" : "Add a line"}</button>
      {mine && <button style={{ ...pill(true, true), background: "transparent", color: "var(--text3)" }} onClick={() => props.onRemove(mine.id)}>Undo</button>}
    </div>
    {open && <div style={{ display: "flex", gap: 8 }}>
      <input value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="Solid work" aria-label="Note for your buddy" style={field} />
      <button style={pill(false, true)} disabled={props.busy} onClick={() => props.onGive(emoji, note)}>Send</button>
    </div>}
    {mine && <p style={{ ...muted, fontSize: 13 }}>You sent {mine.emoji}{mine.note ? ` “${mine.note}”` : ""}</p>}
  </div>;
}

export function BuddyPanel(props: { cloud: CloudApi; today: string; sessions: CompletedSession[]; onOpenSettings: () => void }) {
  const { cloud } = props;
  const me = cloud.session?.user.id || null;
  const [sheet, setSheet] = useState<{ title: string; kind: "full" | "minimum"; date: string } | null>(null);
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [invite, setInvite] = useState<string | null>(null);
  const [codeIn, setCodeIn] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [postingKey, setPostingKey] = useState<string | null>(null); const [postNote, setPostNote] = useState("");
  const [confirmUnfriend, setConfirmUnfriend] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!me) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) { setErr("You're offline. Your own plan still works."); return; }
    setLoading(true); setErr("");
    try {
      const api = sb("golf");
      const [bs, rows, inv] = await Promise.all([listBuddies(api), loadFeed(api), currentInvite(api)]);
      setBuddies(bs); setFeed(shapeFeed(rows, me, bs)); setInvite(inv);
    } catch (e) { setErr(buddyError(e)); }
    setLoading(false);
  }, [me]);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (fn: () => Promise<void>, ok?: string) => { setBusy(true); setErr(""); setMsg(""); try { await fn(); if (ok) setMsg(ok); await refresh(); } catch (e) { setErr(buddyError(e)); } setBusy(false); };
  const hasBuddy = buddies.length > 0;
  const inviteMessage = (code: string) => `Join me on Golf Speed Plan. Open ${APP_URL} → More → Buddy, tap "Have a code?" and enter ${displayInviteCode(code)}.`;

  return <div style={{ display: "grid", gap: 16, paddingTop: 8 }}>
    <section style={{ ...CARD, padding: 18, display: "grid", gap: 12 }} aria-labelledby="wins-h">
      <h2 id="wins-h" style={{ margin: 0, fontSize: 19 }}>Today's wins</h2>
      {props.sessions.length === 0 ? <p style={muted}>Finish a session and it shows up here, ready to share.</p> : props.sessions.map((s) => {
        const posted = feed.find((f) => f.mine && f.date === props.today && f.title === s.title);
        return <div key={s.key} style={{ display: "grid", gap: 10, paddingBottom: 12, borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>{I("check", 20)}<strong style={{ fontSize: 16, flex: 1 }}>{s.title}</strong><span style={kindPill(s.kind)}>{s.kind === "minimum" ? "Minimum" : "Full"}</span></div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={pill(false, true)} onClick={() => setSheet({ title: s.title, kind: s.kind, date: props.today })}>{I("share", 16)} Share card</button>
            {me && hasBuddy && <button style={pill(true, true)} onClick={() => { setPostingKey(postingKey === s.key ? null : s.key); setPostNote(posted?.note || ""); }}>{I("users", 16)} {posted ? "Update buddy post" : "Share with buddy"}</button>}
          </div>
          {postingKey === s.key && <div style={{ display: "grid", gap: 8 }}>
            <input value={postNote} maxLength={NOTE_MAX} onChange={(e) => setPostNote(e.target.value)} placeholder="One line for your buddy (optional)" aria-label="One line for your buddy" style={field} />
            <button style={pill()} disabled={busy} onClick={() => {
              const built = buildCheckinPayload({ title: s.title, kind: s.kind, date: props.today, note: postNote });
              if (!built.ok) { setErr(built.error); return; }
              run(async () => { await postCheckin(sb("golf"), built.payload); setPostingKey(null); setPostNote(""); }, `Shared with ${buddies.map((b) => b.display_name).join(" and ")}.`);
            }}>Post to buddy</button>
            <p style={{ ...muted, fontSize: 12.5 }}>Your buddy sees the session name, Full or Minimum, the date and this line. Nothing else.</p>
          </div>}
        </div>;
      })}
      {!me && <p style={{ ...muted, fontSize: 13 }}>The share card works without signing in.</p>}
    </section>

    {!me ? <section style={{ ...CARD, padding: 18, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>{I("users", 22)}<h2 style={{ margin: 0, fontSize: 19 }}>Train with a buddy</h2></div>
      <p style={muted}>Sign in to link up with one friend, share finished sessions and send each other props. Your lists, logs and notes stay private to you.</p>
      <button style={pill()} onClick={props.onOpenSettings}>Sign in</button>
    </section> : <>
      <section style={{ ...CARD, padding: 18, display: "grid", gap: 12 }} aria-labelledby="buddy-h">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>{I("users", 22)}<h2 id="buddy-h" style={{ margin: 0, fontSize: 19, flex: 1 }}>{hasBuddy ? "Your buddy" : "Connect a buddy"}</h2><button style={pill(true, true)} onClick={refresh} disabled={loading || busy}>{loading ? "Loading…" : "Refresh"}</button></div>
        {buddies.map((b) => <div key={b.friend_id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <strong style={{ flex: 1, fontSize: 16 }}>{b.display_name}</strong>
          {confirmUnfriend === b.friend_id ? <><button style={pill(false, true)} disabled={busy} onClick={() => { setConfirmUnfriend(null); run(() => unfriend(sb("golf"), me, b.friend_id), "Disconnected."); }}>Yes, disconnect</button><button style={pill(true, true)} onClick={() => setConfirmUnfriend(null)}>Keep</button></> : <button style={pill(true, true)} onClick={() => setConfirmUnfriend(b.friend_id)}>Disconnect</button>}
        </div>)}
        <details open={!hasBuddy}>
          <summary style={{ minHeight: 40, cursor: "pointer", fontSize: 14.5, fontWeight: 600 }}>{hasBuddy ? "Add or switch buddy" : "Link up with a friend"}</summary>
          <div style={{ display: "grid", gap: 12, paddingTop: 8 }}>
            {invite ? <div style={{ display: "grid", gap: 8 }}>
              <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 3, textAlign: "center", padding: "10px 0" }} aria-label="Your invite code">{displayInviteCode(invite)}</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button style={{ ...pill(true), flex: 1 }} onClick={async () => setMsg((await copyText(inviteMessage(invite))) ? "Invite copied." : "Couldn't copy.")}>Copy</button>
                <a style={{ ...pill(false), flex: 1, textDecoration: "none" }} href={smsLink(inviteMessage(invite))}>{I("send", 16)} Text it</a>
              </div>
              <p style={{ ...muted, fontSize: 12.5 }}>Works once, for 48 hours.</p>
            </div> : <button style={pill()} disabled={busy} onClick={() => run(async () => { setInvite(await createInvite(sb("golf"))); })}>Make my invite code</button>}
            <div style={{ display: "grid", gap: 8 }}>
              <label style={{ fontSize: 14, color: "var(--text2)" }} htmlFor="buddy-code">Have a code?</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input id="buddy-code" value={codeIn} onChange={(e) => setCodeIn(e.target.value)} placeholder="ABCD-EFGH" autoCapitalize="characters" autoCorrect="off" style={{ ...field, letterSpacing: 2 }} />
                <button style={pill(false)} disabled={busy || !normalizeInviteCode(codeIn)} onClick={() => run(async () => { const b = await redeemInvite(sb("golf"), codeIn); setCodeIn(""); setMsg(b ? `Connected with ${b.display_name}.` : "Connected."); })}>Connect</button>
              </div>
            </div>
          </div>
        </details>
      </section>

      <section style={{ ...CARD, padding: 18, display: "grid", gap: 14 }} aria-labelledby="feed-h">
        <h2 id="feed-h" style={{ margin: 0, fontSize: 19 }}>Finished sessions</h2>
        {feed.length === 0 ? <p style={muted}>{hasBuddy ? "When you or your buddy post a finished session, it shows up here." : "Your shared sessions will show up here."}</p> : feed.map((f) => <div key={f.id} style={{ display: "grid", gap: 8, paddingBottom: 14, borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}><strong style={{ fontSize: 16 }}>{f.who}</strong><span style={{ color: "var(--text3)", fontSize: 13.5 }}>{prettyDate(f.date)}</span></div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ fontSize: 16 }}>{f.title}</span><span style={kindPill(f.kind)}>{f.kindLabel}</span></div>
          {f.note && <p style={{ ...muted, color: "var(--text)" }}>“{f.note}”</p>}
          {f.mine ? f.kudosReceived.map((k, i) => <p key={i} style={{ ...muted, fontSize: 14 }}>{k.emoji} {k.from}{k.note ? `: “${k.note}”` : ""}</p>) : <KudosBar key={`${f.id}-${f.kudosFromMe?.id || "new"}`} item={f} busy={busy} onGive={(emoji, note) => run(() => giveKudos(sb("golf"), { checkinId: f.id, emoji, note, existingId: f.kudosFromMe?.id }))} onRemove={(id) => run(() => removeKudos(sb("golf"), id))} />}
        </div>)}
      </section>
    </>}
    <div role="status" aria-live="polite" style={{ ...muted, minHeight: 20 }}>{err ? <span style={{ color: "var(--text)" }}>{err}</span> : msg}</div>
    {sheet && <ShareSheet session={sheet} onClose={() => setSheet(null)} />}
  </div>;
}
