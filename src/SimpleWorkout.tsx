import React, { ReactNode, useEffect, useRef, useState } from "react";
import { CARD, I } from "./Shell";
import { SIMPLE_BLOCKS, SimplePhase, simpleAllChecked, simpleDoneKey, simpleItemKey } from "./workoutPlan";

type Props = {
  date: string;
  drills: Record<string, boolean>;
  strengthDay: boolean;
  roundDay: boolean;
  testingDay: boolean;
  onToggle: (key: string) => void;
  onFinish: (phase: SimplePhase) => void;
  onStart: (phase: SimplePhase) => void;
  timer: (phase: SimplePhase) => ReactNode;
  onShare?: () => void;
};
const button: React.CSSProperties = { minHeight: 48, padding: "12px 18px", borderRadius: 18, border: "none", background: "var(--ink)", color: "var(--on-ink)", fontSize: 15, fontWeight: 600, cursor: "pointer", width: "100%" };

export function SimpleWorkout(props: Props) {
  const [active, setActive] = useState<SimplePhase | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { setActive(null); }, [props.date]);
  const stretchDone = !!props.drills[simpleDoneKey("stretch")];
  const strengthDone = !!props.drills[simpleDoneKey("strength")];
  const start = (phase: SimplePhase) => { setActive(phase); props.onStart(phase); };
  useEffect(() => { if (active) titleRef.current?.focus(); }, [active]);
  return <div style={{ display: "grid", gap: 14 }}>
    <header>
      <h1 style={{ fontSize: 28, letterSpacing: -0.5, margin: "20px 0 4px" }}>Workout</h1>
      <p style={{ color: "var(--text2)", margin: 0 }}>15 minutes stretching. Then 40 minutes lifting. Same simple routine.</p>
    </header>
    <div style={{ ...CARD, padding: 16, fontSize: 14, lineHeight: "21px", display: "grid", gap: 8 }}>
      <strong>{props.testingDay ? "Testing day: keep your testing plan; skip this strength session." : props.roundDay ? "Round day: gentle mobility only. Save lifting for a strength day." : props.strengthDay ? "Strength day: use this instead of Strength A/B, not on top of it." : "No strength session scheduled today. Mobility is enough."}</strong>
      <span>Lift on Tuesday and Thursday, with recovery between sessions. Keep Thursday lighter before Friday golf. Do not add catch-up workouts on rest or speed days.</span>
      <details><summary style={{ cursor: "pointer", minHeight: 32 }}>Load + safety</summary>
        <p style={{ margin: "4px 0 0" }}>Use easy-to-moderate loads (RPE 6–7 at most), leaving about 3–4 reps in reserve. Stop for sharp pain, hip pinching, cramping or dizziness. Never force a stretch. If symptoms persist, get professional advice.</p>
      </details>
    </div>
    {(["stretch", "strength"] as SimplePhase[]).map((phase, index) => {
      const block = SIMPLE_BLOCKS[phase];
      const done = phase === "stretch" ? stretchDone : strengthDone;
      const locked = phase === "strength" && !stretchDone;
      const open = active === phase && !done;
      return <section key={phase} aria-labelledby={`simple-${phase}`} style={{ ...CARD, padding: 16, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {I(done ? "check" : phase === "stretch" ? "layers" : "workout", 22)}
          <h2 id={`simple-${phase}`} ref={open ? titleRef : undefined} tabIndex={-1} style={{ margin: 0, fontSize: 19, lineHeight: "25px" }}>{index + 1}. {block.title} · {block.minutes} min</h2>
        </div>
        {done ? <div role="status" style={{ color: "var(--link)", fontWeight: 600 }}>Done for today. {phase === "strength" ? "Recover—no extra sets needed." : "Your warm-up is logged."}</div> : <>
          <div style={{ fontSize: 13, color: "var(--text2)", lineHeight: "19px" }}>{phase === "stretch" ? "Gentle moving stretches and control. No deep holds before lifting." : "Time budgets include rests, setup and transitions. Finish your reps, then rest; do not fill spare time with extra sets. Stop at the planned end, even if a set is unfinished."}</div>
          {open ? <>
            {props.timer(phase)}
            <div style={{ display: "grid", gap: 10 }}>
              {block.exercises.map((exercise) => <div key={exercise.id} style={{ paddingBottom: 10, borderBottom: "1px solid var(--border)" }}>
                <label style={{ display: "flex", gap: 12, alignItems: "flex-start", minHeight: 48, cursor: "pointer" }}>
                  <input type="checkbox" checked={!!props.drills[simpleItemKey(phase, exercise.id)]} onChange={() => props.onToggle(simpleItemKey(phase, exercise.id))} style={{ width: 24, height: 24, margin: "4px 0", flexShrink: 0, accentColor: "var(--accent)" }} />
                  <span style={{ display: "grid", gap: 4 }}><strong style={{ fontSize: 15 }}>{exercise.name} · {exercise.minutes} min</strong><span style={{ fontSize: 14, color: "var(--text2)" }}>{exercise.dose}</span><span style={{ fontSize: 13, color: "var(--text2)", lineHeight: "19px" }}>{exercise.cue}</span></span>
                </label>
                <details style={{ marginLeft: 36, fontSize: 13, color: "var(--text2)" }}><summary style={{ minHeight: 32, cursor: "pointer" }}>Easier option</summary>{exercise.easier}</details>
              </div>)}
            </div>
            <p style={{ fontSize: 13, margin: 0, color: "var(--text2)" }}>Tick each movement after you do it. The timer guides you; it never logs completion automatically.</p>
            <button style={{ ...button, opacity: simpleAllChecked(phase, props.drills) ? 1 : 0.5 }} disabled={!simpleAllChecked(phase, props.drills)} onClick={() => { props.onFinish(phase); setActive(null); }}>{phase === "stretch" ? "Finish stretching" : "Finish workout"}</button>
          </> : <>
            <details><summary style={{ minHeight: 36, cursor: "pointer", fontSize: 14 }}>See the routine</summary><ol style={{ paddingLeft: 22, margin: "0 0 8px", display: "grid", gap: 10 }}>{block.exercises.map((e) => <li key={e.id} style={{ fontSize: 14, lineHeight: "20px" }}><strong>{e.name} · {e.minutes} min</strong><br />{e.dose}<br /><span style={{ color: "var(--text2)" }}>{e.cue} Easier: {e.easier}</span></li>)}</ol></details>
            <button disabled={locked} style={{ ...button, opacity: locked ? 0.5 : 1 }} onClick={() => start(phase)}>{locked ? "Finish stretching first" : phase === "stretch" ? "Start stretching" : "Start workout"}</button>
          </>}
        </>}
      </section>;
    })}
    {strengthDone && props.onShare && <button style={{ ...button, background: "var(--fill2)", color: "var(--text)" }} onClick={props.onShare}>Share this session</button>}
    {strengthDone && <p role="status" style={{ margin: 0, fontSize: 14, color: "var(--text2)" }}>Session complete. Your existing mobility and strength check-ins are updated—no duplicate XP.</p>}
  </div>;
}
