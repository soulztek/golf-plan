// Post-session share card: a calm 1080x1350 PNG, plus matching plain text.
// Pure helpers (model + text + drawing against a canvas-like context) so everything is unit-testable.
// Privacy: the card model contains ONLY title, Full/Minimum, date and an optional one-line highlight.
// It never receives the day record, Lists, logs or notes.

export type SessionKind = "full" | "minimum";
export const NOTE_MAX = 140;
export const APP_URL = "https://soulztek.github.io/golf-plan/";
export const CARD_W = 1080;
export const CARD_H = 1350;

export interface ShareCardModel { header: string; title: string; kindLabel: string; kind: SessionKind; dateLabel: string; date: string; highlight: string; }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-12-01" -> "Tue, Dec 1". Calendar math only (no time zones), so the label never shifts a day. */
export function formatCardDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "";
  return `${DAYS[dt.getUTCDay()]}, ${MONTHS[mo - 1]} ${d}`;
}

/** One line, collapsed whitespace, at most NOTE_MAX characters. Empty -> "". */
export function cleanHighlight(raw: unknown): string {
  const s = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
  return s.length > NOTE_MAX ? s.slice(0, NOTE_MAX).trimEnd() : s;
}

export function buildShareCardModel(input: { title: string; kind: SessionKind; date: string; highlight?: string }): ShareCardModel {
  const title = String(input.title || "").replace(/\s+/g, " ").trim().slice(0, 60) || "Training session";
  const kind: SessionKind = input.kind === "minimum" ? "minimum" : "full";
  return { header: "Golf Speed Plan", title, kind, kindLabel: kind === "minimum" ? "Minimum" : "Full", date: input.date, dateLabel: formatCardDate(input.date), highlight: cleanHighlight(input.highlight) };
}

export function shareText(m: ShareCardModel): string {
  const lines = [`${m.title} done (${m.kindLabel.toLowerCase()})${m.dateLabel ? " · " + m.dateLabel : ""}`];
  if (m.highlight) lines.push(`“${m.highlight}”`);
  lines.push(`Golf Speed Plan ${APP_URL}`);
  return lines.join("\n");
}
export const shareFileName = (m: ShareCardModel) => `golf-speed-plan-${m.date || "session"}-${m.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "session"}.png`;
export const smsLink = (text: string) => `sms:?&body=${encodeURIComponent(text)}`;

// Minimal slice of CanvasRenderingContext2D that we use (lets tests pass a recording fake).
export interface Ctx2D {
  fillStyle: any; strokeStyle: any; lineWidth: number; font: string; textAlign: any; textBaseline: any;
  fillRect(x: number, y: number, w: number, h: number): void; fillText(t: string, x: number, y: number): void;
  measureText(t: string): { width: number }; beginPath(): void; arc(x: number, y: number, r: number, a: number, b: number): void;
  fill(): void; stroke(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void;
  roundRect?(x: number, y: number, w: number, h: number, r: number): void;
}

export function wrapLines(ctx: Pick<Ctx2D, "measureText">, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(" ").filter(Boolean); const lines: string[] = []; let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth || !cur) cur = next; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const kept = lines.slice(0, maxLines); kept[maxLines - 1] = kept[maxLines - 1].replace(/[\s.,;:!?-]*$/, "") + "…"; return kept; }
  return lines;
}

const FONT = '-apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';

/** Draws the card. White space first: header, a big title, one pill, the date, an optional quote, a quiet footer. */
export function drawShareCard(ctx: Ctx2D, m: ShareCardModel): void {
  ctx.fillStyle = "#f7f9f8"; ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(60, 60, CARD_W - 120, CARD_H - 120);
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  // header with a small line-style flag mark
  ctx.strokeStyle = "#1f7a4d"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(130, 190); ctx.lineTo(130, 130); ctx.lineTo(176, 148); ctx.lineTo(130, 166); ctx.stroke();
  ctx.fillStyle = "#1c2420"; ctx.font = `600 40px ${FONT}`; ctx.fillText(m.header, 200, 172);
  // title
  ctx.fillStyle = "#1c2420"; ctx.font = `700 112px ${FONT}`;
  const titleLines = wrapLines(ctx, m.title, CARD_W - 260, 3);
  let y = 480; for (const l of titleLines) { ctx.fillText(l, 130, y); y += 130; }
  // pill
  const pillW = m.kind === "minimum" ? 250 : 170, pillY = y + 10;
  ctx.fillStyle = m.kind === "minimum" ? "#e8efe9" : "#1f7a4d";
  if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(130, pillY, pillW, 76, 38); ctx.fill(); } else ctx.fillRect(130, pillY, pillW, 76);
  ctx.fillStyle = m.kind === "minimum" ? "#1f5f3f" : "#ffffff"; ctx.font = `600 36px ${FONT}`; ctx.fillText(m.kindLabel, 130 + (m.kind === "minimum" ? 40 : 36), pillY + 51);
  ctx.fillStyle = "#6a746f"; ctx.font = `400 40px ${FONT}`; ctx.fillText(m.dateLabel, 130 + pillW + 36, pillY + 52);
  // highlight
  if (m.highlight) {
    ctx.fillStyle = "#1c2420"; ctx.font = `400 50px ${FONT}`;
    let qy = pillY + 220; for (const l of wrapLines(ctx, `“${m.highlight}”`, CARD_W - 260, 5)) { ctx.fillText(l, 130, qy); qy += 72; }
  }
  // footer
  ctx.fillStyle = "#9aa39e"; ctx.font = `400 32px ${FONT}`; ctx.fillText("Done is done.", 130, CARD_H - 130);
}

export function renderShareCardCanvas(m: ShareCardModel): HTMLCanvasElement {
  const canvas = document.createElement("canvas"); canvas.width = CARD_W; canvas.height = CARD_H;
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Canvas isn't available in this browser.");
  drawShareCard(ctx as unknown as Ctx2D, m);
  return canvas;
}
export function cardToBlob(m: ShareCardModel): Promise<Blob> {
  const canvas = renderShareCardCanvas(m);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}

export type ShareResult = "shared" | "cancelled" | "unsupported";
/** Native share sheet with the PNG when the browser allows files, otherwise text only. */
export async function nativeShare(m: ShareCardModel): Promise<ShareResult> {
  const nav: any = typeof navigator !== "undefined" ? navigator : null;
  if (!nav || typeof nav.share !== "function") return "unsupported";
  try {
    const text = shareText(m);
    let data: any = { title: `${m.title} · Golf Speed Plan`, text };
    try {
      const blob = await cardToBlob(m); const file = new File([blob], shareFileName(m), { type: "image/png" });
      if (typeof nav.canShare === "function" && nav.canShare({ files: [file] })) data = { title: data.title, text, files: [file] };
    } catch (_e) { /* text-only share is fine */ }
    await nav.share(data); return "shared";
  } catch (e: any) { return e && e.name === "AbortError" ? "cancelled" : "unsupported"; }
}
export async function downloadCard(m: ShareCardModel): Promise<void> {
  const blob = await cardToBlob(m); const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = shareFileName(m); document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch (_e) {
    try { const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (_e2) { return false; }
  }
}
