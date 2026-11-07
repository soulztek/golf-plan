/** Personal checklists. Per-field LWW registers preserve independent edits.
 * Deletions are permanent tombstones: a stale device cannot resurrect an item.
 * Keep tombstones indefinitely; do not compact without a device acknowledgement protocol.
 */
export interface Cell<T> { value: T; at: number; }
export interface PersonalList { id: string; createdAt: number; name: Cell<string>; deletedAt?: number; }
export interface ListTask { id: string; listId: string; createdAt: number; text: Cell<string>; done: Cell<boolean>; deletedAt?: number; }
export interface ListData { lists: Record<string, PersonalList>; tasks: Record<string, ListTask>; }
export const emptyLists = (): ListData => ({ lists: Object.create(null), tasks: Object.create(null) });
const object = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
const time = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
const cell = (x: any, type: "string" | "boolean") => object(x) && typeof x.value === type && time(x.at);
export function normalizeLists(input: unknown): ListData {
  const out = emptyLists();
  if (!object(input)) return out;
  for (const [id, x] of Object.entries(object(input.lists) ? input.lists : {})) {
    if (!id || !object(x) || x.id !== id || !time(x.createdAt) || !cell(x.name, "string") || !x.name.value.trim()) continue;
    Object.defineProperty(out.lists, id, { value: { id, createdAt: x.createdAt, name: { value: x.name.value, at: x.name.at }, ...(time(x.deletedAt) ? { deletedAt: x.deletedAt } : {}) }, enumerable: true, writable: true, configurable: true });
  }
  for (const [id, x] of Object.entries(object(input.tasks) ? input.tasks : {})) {
    if (!id || !object(x) || x.id !== id || typeof x.listId !== "string" || !time(x.createdAt) || !cell(x.text, "string") || !x.text.value.trim() || !cell(x.done, "boolean")) continue;
    Object.defineProperty(out.tasks, id, { value: { id, listId: x.listId, createdAt: x.createdAt, text: { value: x.text.value, at: x.text.at }, done: { value: x.done.value, at: x.done.at }, ...(time(x.deletedAt) ? { deletedAt: x.deletedAt } : {}) }, enumerable: true, writable: true, configurable: true });
  }
  return out;
}
const pick = <T extends string | boolean>(a: Cell<T>, b: Cell<T>): Cell<T> => a.at > b.at || (a.at === b.at && JSON.stringify(a.value) >= JSON.stringify(b.value)) ? a : b;
const tombstone = (a?: number, b?: number) => a === undefined ? b : b === undefined ? a : Math.max(a, b);
export function mergeLists(left: unknown, right: unknown): ListData {
  const a = normalizeLists(left), b = normalizeLists(right), out = emptyLists();
  for (const id of [...new Set([...Object.keys(a.lists), ...Object.keys(b.lists)])].sort()) {
    const l = a.lists[id], r = b.lists[id];
    Object.defineProperty(out.lists, id, { value: l && r ? { id, createdAt: Math.min(l.createdAt, r.createdAt), name: pick(l.name, r.name), deletedAt: tombstone(l.deletedAt, r.deletedAt) } : l || r, enumerable: true });
  }
  for (const id of [...new Set([...Object.keys(a.tasks), ...Object.keys(b.tasks)])].sort()) {
    const l = a.tasks[id], r = b.tasks[id];
    Object.defineProperty(out.tasks, id, { value: l && r ? { id, listId: [l.listId, r.listId].sort()[0], createdAt: Math.min(l.createdAt, r.createdAt), text: pick(l.text, r.text), done: pick(l.done, r.done), deletedAt: tombstone(l.deletedAt, r.deletedAt) } : l || r, enumerable: true });
  }
  return out;
}
/** Advance beyond every timestamp already seen, including if the wall clock moved backwards. */
function nextTime(data: ListData, now: number): number {
  let latest = 0;
  for (const x of Object.values(data.lists)) latest = Math.max(latest, x.createdAt, x.name.at, x.deletedAt || 0);
  for (const x of Object.values(data.tasks)) latest = Math.max(latest, x.createdAt, x.text.at, x.done.at, x.deletedAt || 0);
  return Math.max(time(now) ? now : 0, latest + 1);
}
export type ListAction =
  | { type: "add-list"; id: string; name: string }
  | { type: "rename-list"; id: string; name: string }
  | { type: "delete-list"; id: string }
  | { type: "add-task"; id: string; listId: string; text: string }
  | { type: "edit-task"; id: string; text: string }
  | { type: "set-done"; id: string; done: boolean }
  | { type: "delete-task"; id: string };
export function updateLists(input: ListData | undefined, action: ListAction, now = Date.now()): ListData {
  const data = normalizeLists(input), at = nextTime(data, now);
  const list = Object.hasOwn(data.lists, action.id) ? data.lists[action.id] : undefined;
  const task = Object.hasOwn(data.tasks, action.id) ? data.tasks[action.id] : undefined;
  const withList = (x: PersonalList) => ({ ...data, lists: { ...data.lists, [x.id]: x } });
  const withTask = (x: ListTask) => ({ ...data, tasks: { ...data.tasks, [x.id]: x } });
  switch (action.type) {
    case "add-list": return !action.id || list || !action.name.trim() ? data : withList({ id: action.id, createdAt: at, name: { value: action.name.trim(), at } });
    case "rename-list": return !list || list.deletedAt !== undefined || !action.name.trim() ? data : withList({ ...list, name: { value: action.name.trim(), at } });
    case "delete-list": return !list || list.deletedAt !== undefined ? data : withList({ ...list, deletedAt: at });
    case "add-task": {
      const parent = Object.hasOwn(data.lists, action.listId) ? data.lists[action.listId] : undefined;
      return !action.id || task || !parent || parent.deletedAt !== undefined || !action.text.trim() ? data : withTask({ id: action.id, listId: action.listId, createdAt: at, text: { value: action.text.trim(), at }, done: { value: false, at } });
    }
    case "edit-task": return !task || task.deletedAt !== undefined || !action.text.trim() ? data : withTask({ ...task, text: { value: action.text.trim(), at } });
    case "set-done": return !task || task.deletedAt !== undefined ? data : withTask({ ...task, done: { value: action.done, at } });
    case "delete-task": return !task || task.deletedAt !== undefined ? data : withTask({ ...task, deletedAt: at });
  }
}
export const visibleLists = (data: ListData) => Object.values(data.lists).filter((x) => x.deletedAt === undefined).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
export const visibleTasks = (data: ListData, listId: string) => !Object.hasOwn(data.lists, listId) || data.lists[listId].deletedAt !== undefined ? [] : Object.values(data.tasks).filter((x) => x.listId === listId && x.deletedAt === undefined).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

/** Reconcile list registers even on a clean same-account cloud pull. Whole-store
 * uploads can race: retaining both replicas here repairs an overwritten upload
 * on the next sync. The cloud hook skips this on an account switch.
 */
export function reconcileGolfLists<T extends { lists?: ListData }>(local: T, remote: T): T {
  return { ...remote, lists: mergeLists(local.lists, remote.lists) };
}
