// Buddy data layer: validation, the opt-in check-in payload, completed-session detection and Supabase calls.
// Zero-guilt by construction: nothing here looks at missed days, streaks or rankings.
import type { SupabaseClient } from "@supabase/supabase-js";
import { NOTE_MAX, SessionKind } from "./shareCard";

export const KUDOS = ["👏", "🔥", "💪"] as const;
export type Kudos = (typeof KUDOS)[number];

// ---------- Completed sessions (from the local day record) ----------
// Habit boxes (water, sleep, protein...) are never shareable. Only training sessions are.
const SHARE_TITLES: Record<string, string> = { mobility: "Mobility", strength: "Strength", speed: "TheStack", wedges: "Wedges", putting: "Putting", sim: "GSPro sim round", eighteen: "18 holes", nine: "9 holes", hips: "Hip block", hipmini: "Hip mini-block", recovery: "Recovery" };
export interface CompletedSession { key: string; title: string; kind: SessionKind; }
export function completedSessions(rec: { c?: Record<string, boolean | undefined>; min?: Record<string, boolean | undefined> } | undefined, labelOf: (key: string) => string): CompletedSession[] {
  if (!rec || !rec.c) return [];
  const out: CompletedSession[] = [];
  for (const key of Object.keys(SHARE_TITLES)) {
    if (!rec.c[key]) continue;
    let title = SHARE_TITLES[key];
    if (key === "strength") { const m = /Strength\s+([AB])\b/i.exec(labelOf(key) || ""); if (m) title = `Strength ${m[1].toUpperCase()}`; }
    out.push({ key, title, kind: rec.min && rec.min[key] ? "minimum" : "full" });
  }
  return out;
}

// ---------- Validation ----------
export function cleanNote(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const s = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
  if (s.length > NOTE_MAX) return { ok: false, error: `Keep it to one line, ${NOTE_MAX} characters max.` };
  return { ok: true, value: s || null };
}
const CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/;
export function normalizeInviteCode(raw: string): string | null {
  const s = String(raw || "").toUpperCase().replace(/[\s-]/g, "");
  return CODE_RE.test(s) ? s : null;
}
export const displayInviteCode = (code: string) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The ONLY object ever sent to workout_checkins. Whitelisted fields; anything else passed in is dropped. */
export interface CheckinPayload { session_title: string; session_kind: SessionKind; session_date: string; note: string | null; }
export function buildCheckinPayload(input: { title: string; kind: SessionKind; date: string; note?: string }): { ok: true; payload: CheckinPayload } | { ok: false; error: string } {
  const title = String(input.title || "").replace(/\s+/g, " ").trim();
  if (!title || title.length > 60) return { ok: false, error: "That session needs a name." };
  if (input.kind !== "full" && input.kind !== "minimum") return { ok: false, error: "Pick Full or Minimum." };
  if (!DATE_RE.test(String(input.date))) return { ok: false, error: "That date doesn't look right." };
  const n = cleanNote(input.note); if (!n.ok) return n;
  return { ok: true, payload: { session_title: title, session_kind: input.kind, session_date: input.date, note: n.value } };
}
export function buildKudosPayload(input: { checkinId: string; emoji: string; note?: string }): { ok: true; payload: { checkin_id: string; emoji: Kudos; note: string | null } } | { ok: false; error: string } {
  if (!input.checkinId) return { ok: false, error: "Missing session." };
  if (!(KUDOS as readonly string[]).includes(input.emoji)) return { ok: false, error: "Pick 👏, 🔥 or 💪." };
  const n = cleanNote(input.note); if (!n.ok) return n;
  return { ok: true, payload: { checkin_id: input.checkinId, emoji: input.emoji as Kudos, note: n.value } };
}

// ---------- Feed shaping ----------
export interface KudosRow { id: string; user_id: string; emoji: string; note: string | null }
export interface CheckinRow { id: string; user_id: string; session_title: string; session_kind: SessionKind; session_date: string; note: string | null; created_at: string; checkin_kudos?: KudosRow[] }
export interface Buddy { friend_id: string; display_name: string; since: string }
export interface FeedItem { id: string; mine: boolean; who: string; title: string; kind: SessionKind; kindLabel: string; date: string; note: string; kudosFromMe: KudosRow | null; kudosReceived: { emoji: string; note: string; from: string }[] }

export function shapeFeed(rows: CheckinRow[], me: string, buddies: Buddy[]): FeedItem[] {
  const names = new Map(buddies.map((b) => [b.friend_id, b.display_name]));
  return rows.slice().sort((a, b) => (a.session_date === b.session_date ? b.created_at.localeCompare(a.created_at) : b.session_date.localeCompare(a.session_date))).map((r) => {
    const mine = r.user_id === me; const ks = r.checkin_kudos || [];
    return {
      id: r.id, mine, who: mine ? "You" : names.get(r.user_id) || "Buddy", title: r.session_title, kind: r.session_kind, kindLabel: r.session_kind === "minimum" ? "Minimum" : "Full", date: r.session_date, note: r.note || "",
      kudosFromMe: mine ? null : ks.find((k) => k.user_id === me) || null,
      kudosReceived: mine ? ks.map((k) => ({ emoji: k.emoji, note: k.note || "", from: names.get(k.user_id) || "Buddy" })) : [],
    };
  });
}

// ---------- Errors ----------
export function buddyError(e: any): string {
  const m = String((e && (e.message || e.error_description)) || e || "");
  const code = String((e && e.code) || "");
  if (/failed to fetch|network|load failed/i.test(m)) return "No connection. Your own plan still works; try again when you're online.";
  if (code === "42P01" || code === "PGRST205" || code === "PGRST202" || /schema cache|does not exist|could not find the (table|function)/i.test(m)) return "Buddy isn't switched on for this account yet. The share card still works.";
  if (/invite code/i.test(m)) return m.replace(/^.*?(invite code)/i, (_x, w) => w.charAt(0).toUpperCase() + w.slice(1)).replace(/^ERROR:\s*/i, "");
  if (code === "28000" || /sign in first|jwt/i.test(m)) return "Sign in to use Buddy.";
  return "Something didn't go through. Try again in a moment.";
}

// ---------- Supabase calls (all go through RLS + the RPCs defined in golf-friends-setup.sql) ----------
export async function createInvite(api: SupabaseClient): Promise<string> { const { data, error } = await api.rpc("create_friend_invite"); if (error) throw error; return String(data); }
export async function redeemInvite(api: SupabaseClient, code: string): Promise<Buddy | null> {
  const clean = normalizeInviteCode(code); if (!clean) throw new Error("Invite code should be 8 letters and numbers.");
  const { data, error } = await api.rpc("redeem_friend_invite", { p_code: clean }); if (error) throw error;
  const r: any = Array.isArray(data) ? data[0] : data; return r ? { friend_id: r.friend_id, display_name: r.display_name, since: new Date().toISOString() } : null;
}
export async function listBuddies(api: SupabaseClient): Promise<Buddy[]> { const { data, error } = await api.rpc("list_buddies"); if (error) throw error; return (data || []) as Buddy[]; }
export async function currentInvite(api: SupabaseClient): Promise<string | null> {
  const { data, error } = await api.from("friend_invites").select("code,expires_at").gt("expires_at", new Date().toISOString()).limit(1); if (error) throw error;
  return data && data[0] ? String(data[0].code) : null;
}
export async function unfriend(api: SupabaseClient, me: string, friendId: string): Promise<void> {
  const [a, b] = me < friendId ? [me, friendId] : [friendId, me]; // same canonical order as the CHECK (user_a < user_b)
  const { error } = await api.from("friendships").delete().eq("user_a", a).eq("user_b", b); if (error) throw error;
}
export async function postCheckin(api: SupabaseClient, payload: CheckinPayload): Promise<void> {
  const { error } = await api.from("workout_checkins").upsert(payload, { onConflict: "user_id,session_date,session_title" }); if (error) throw error;
}
export async function loadFeed(api: SupabaseClient): Promise<CheckinRow[]> {
  const { data, error } = await api.from("workout_checkins").select("id,user_id,session_title,session_kind,session_date,note,created_at,checkin_kudos(id,user_id,emoji,note)").order("session_date", { ascending: false }).order("created_at", { ascending: false }).limit(30);
  if (error) throw error; return (data || []) as unknown as CheckinRow[];
}
export async function giveKudos(api: SupabaseClient, input: { checkinId: string; emoji: string; note?: string; existingId?: string | null }): Promise<void> {
  const p = buildKudosPayload(input); if (!p.ok) throw new Error(p.error);
  // Update my existing props (only emoji + note are updatable by design), otherwise insert a new row.
  const { error } = input.existingId
    ? await api.from("checkin_kudos").update({ emoji: p.payload.emoji, note: p.payload.note }).eq("id", input.existingId)
    : await api.from("checkin_kudos").insert(p.payload);
  if (error) throw error;
}
export async function removeKudos(api: SupabaseClient, kudosId: string): Promise<void> { const { error } = await api.from("checkin_kudos").delete().eq("id", kudosId); if (error) throw error; }
