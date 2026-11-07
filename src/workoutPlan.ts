/** A repeatable session, not an extra daily lifting prescription.
 * Minutes are time budgets INCLUDING rest, equipment setup and transitions.
 * Stable drill IDs reuse the existing local-first / cloud-merged day records.
 */
export type SimplePhase = "stretch" | "strength";
export interface SimpleExercise {
  id: string;
  name: string;
  minutes: number;
  dose: string;
  cue: string;
  easier: string;
}
export interface SimpleBlock {
  title: string;
  minutes: number;
  exercises: SimpleExercise[];
}
export const SIMPLE_BLOCKS: Record<SimplePhase, SimpleBlock> = {
  stretch: {
    title: "Stretching + mobility", minutes: 15,
    exercises: [
      { id: "walk", name: "Easy walk or march", minutes: 2, dose: "2 minutes at an easy pace", cue: "Warm up gently; you should be able to talk.", easier: "March slowly beside a support." },
      { id: "hips", name: "90/90 hip switches", minutes: 3, dose: "2 × 6 each side, slowly", cue: "Turn the knees in a comfortable range; no hip pinching.", easier: "Hands behind you, smaller range; or lying knee rolls." },
      { id: "hamstrings", name: "Active lying hamstring raises", minutes: 3, dose: "2 × 6 each side", cue: "Lift and lower smoothly; keep a soft knee, not a forced stretch.", easier: "Bend the knee more and lift lower." },
      { id: "back", name: "Open books", minutes: 3, dose: "2 × 5 each side", cue: "Keep knees stacked; let your chest turn gently.", easier: "Smaller reach with a pillow under the knees." },
      { id: "ankles", name: "Knee-to-wall ankle rocks", minutes: 2, dose: "1 × 10 each side", cue: "Keep the heel down and knee tracking over the toes.", easier: "Move the foot closer to the wall." },
      { id: "shoulders", name: "Band pull-aparts", minutes: 2, dose: "2 × 10 easy reps", cue: "Ribs down; gently draw shoulder blades together.", easier: "Use a lighter band or unresisted arm reaches." },
    ],
  },
  strength: {
    title: "Full-body workout", minutes: 40,
    exercises: [
      { id: "setup", name: "Set up + light practice sets", minutes: 5, dose: "1–2 light sets of your first lift; rehearse bench setup", cue: "Check space and equipment. Warm up with less than your working load.", easier: "Rehearse the hinge and press without weights." },
      { id: "trap", name: "Trap bar deadlift", minutes: 8, dose: "2 × 6 · rest 90 seconds between sets", cue: "Push the floor away with a flat back. No max effort.", easier: "Light kettlebell from a raised, stable surface; or a bodyweight glute bridge." },
      { id: "bench", name: "Dumbbell bench press", minutes: 8, dose: "2 × 8 · rest 90 seconds between sets", cue: "Lower under control; keep feet planted. Use manageable dumbbells.", easier: "Lighter dumbbells or wall push-ups." },
      { id: "row", name: "Bench-supported dumbbell row", minutes: 7, dose: "2 × 8 each side · rest 60–90 seconds between sets", cue: "Support one hand on the bench; pull without twisting your back.", easier: "Use a lighter dumbbell or a light band row." },
      { id: "squat", name: "Supported split squat", minutes: 6, dose: "2 × 6 each side · rest 60–90 seconds between sets", cue: "Hold a support; keep the front heel down. Start with bodyweight.", easier: "Shorten the range or use sit-to-stands." },
      { id: "core", name: "Standing band Pallof press", minutes: 6, dose: "2 × 8 each side · rest 60 seconds between sets", cue: "Secure the band at chest height; press out without rotating.", easier: "Lighter band, wider stance, shorter reach." },
    ],
  },
};
export const simpleItemKey = (phase: SimplePhase, id: string) => `simple:v1:${phase}:${id}`;
export const simpleDoneKey = (phase: SimplePhase) => simpleItemKey(phase, "done");
export function simpleAllChecked(phase: SimplePhase, drills: Record<string, boolean> = {}): boolean {
  return SIMPLE_BLOCKS[phase].exercises.every((e) => !!drills[simpleItemKey(phase, e.id)]);
}
/** Preserve every existing record field. One shared mobility/strength credit per day,
 * even when someone also completes the original routine or repeats this session.
 */
export function finishSimpleBlock<T extends {
  c: Record<string, boolean | undefined>;
  drills?: Record<string, boolean>;
  min?: Record<string, boolean | undefined>;
}>(day: T, phase: SimplePhase): T {
  if (!simpleAllChecked(phase, day.drills)) return day;
  if (phase === "strength" && !day.drills?.[simpleDoneKey("stretch")]) return day;
  const key = phase === "stretch" ? "mobility" : "strength";
  return { ...day, drills: { ...day.drills, [simpleDoneKey(phase)]: true },
    c: { ...day.c, [key]: true }, min: { ...day.min, [key]: false } };
}
