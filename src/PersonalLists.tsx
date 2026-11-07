import React, { useEffect, useState } from "react";
import { CARD } from "./Shell";
import { ListAction, ListData, ListTask, normalizeLists, visibleLists, visibleTasks } from "./listData";
const control: React.CSSProperties = { minHeight: 44, borderRadius: 12, border: "1px solid var(--border-strong)", background: "var(--card)", color: "var(--text)", padding: "10px 12px", fontSize: 15 };
const button: React.CSSProperties = { ...control, cursor: "pointer", fontWeight: 600 };
const input: React.CSSProperties = { ...control, flex: 1, width: "100%", minWidth: 0 };
export function PersonalLists(props: { data?: ListData; onAction: (action: ListAction) => void }) {
  const data = normalizeLists(props.data), lists = visibleLists(data);
  const [selectedId, setSelectedId] = useState("");
  const [newName, setNewName] = useState("");
  const [newTask, setNewTask] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [status, setStatus] = useState("");
  const selected = lists.find((x) => x.id === selectedId) || lists[0];
  const tasks = selected ? visibleTasks(data, selected.id) : [];
  // A list may disappear after another device deletes it. Never carry an
  // unfinished draft into the fallback list without the user's choice.
  useEffect(() => { setNewTask(""); setEditing(null); setRenaming(null); }, [selected?.id]);
  const addList = (e: React.FormEvent) => {
    e.preventDefault(); if (!newName.trim()) return;
    const id = crypto.randomUUID();
    props.onAction({ type: "add-list", id, name: newName });
    setSelectedId(id); setNewName(""); setStatus("List created.");
  };
  const listForm = <form onSubmit={addList} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
    <input style={input} aria-label="New list name" maxLength={80} placeholder="List name" value={newName} onChange={(e) => setNewName(e.target.value)} />
    <button style={button} disabled={!newName.trim()} type="submit">Create list</button>
  </form>;
  const row = (task: ListTask) => <li key={task.id} style={{ listStyle: "none", ...CARD, padding: 12, display: "grid", gap: 8 }}>
    {editing?.id === task.id ? <form onSubmit={(e) => { e.preventDefault(); if (!editing.text.trim()) return; props.onAction({ type: "edit-task", id: task.id, text: editing.text }); setEditing(null); setStatus("Task saved."); }} style={{ display: "grid", gap: 8 }}>
      <input autoFocus aria-label="Edit task text" maxLength={300} style={input} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
      <div style={{ display: "flex", gap: 8 }}><button style={button} disabled={!editing.text.trim()} type="submit">Save</button><button style={button} type="button" onClick={() => setEditing(null)}>Cancel</button></div>
    </form> : <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
      <label style={{ display: "flex", flex: 1, alignItems: "flex-start", gap: 10, minHeight: 44, cursor: "pointer", overflowWrap: "anywhere" }}>
        <span style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center" }}><input type="checkbox" checked={task.done.value} onChange={(e) => { props.onAction({ type: "set-done", id: task.id, done: e.target.checked }); setStatus(e.target.checked ? "Task completed." : "Task reopened."); }} style={{ width: 24, height: 24, accentColor: "var(--accent)" }} /></span>
        <span style={{ paddingTop: 11, textDecoration: task.done.value ? "line-through" : undefined, color: task.done.value ? "var(--text2)" : "var(--text)" }}>{task.text.value}</span>
      </label>
      <details><summary aria-label={`Options for ${task.text.value}`} style={{ minWidth: 44, minHeight: 44, padding: "10px 0", cursor: "pointer", fontSize: 13 }}>Edit</summary>
        <div style={{ display: "grid", gap: 8 }}><button style={button} onClick={() => setEditing({ id: task.id, text: task.text.value })}>Edit task</button><button style={button} onClick={() => { if (window.confirm(`Delete task “${task.text.value}”? This cannot be undone.`)) { props.onAction({ type: "delete-task", id: task.id }); setStatus("Task deleted."); } }}>Delete</button></div>
      </details>
    </div>}
  </li>;
  return <div style={{ display: "grid", gap: 14 }}>
    <p style={{ margin: 0, color: "var(--text2)", fontSize: 14 }}>A place to put things down, then tick them off. No streaks or pressure. These are checklists—not timed reminders or alarms.</p>
    {lists.length ? <>
      <label style={{ display: "grid", gap: 6, fontSize: 14 }}>Your list<select aria-label="Choose a list" style={{ ...control, width: "100%" }} value={selected.id} onChange={(e) => { setSelectedId(e.target.value); setEditing(null); setRenaming(null); setNewTask(""); }}>
        {lists.map((x) => <option key={x.id} value={x.id}>{x.name.value}</option>)}
      </select></label>
      <details style={{ ...CARD, padding: 14 }}><summary style={{ minHeight: 44, cursor: "pointer", paddingTop: 10 }}>New list</summary>{listForm}</details>
      <section style={{ ...CARD, padding: 16, display: "grid", gap: 10 }} aria-label="Selected list">
        <h2 style={{ margin: 0, fontSize: 20, overflowWrap: "anywhere" }}>{selected.name.value}</h2>
        <div style={{ fontSize: 13, color: "var(--text2)" }}>{tasks.filter((x) => !x.done.value).length} left · {tasks.filter((x) => x.done.value).length} done</div>
        <form onSubmit={(e) => { e.preventDefault(); if (!newTask.trim()) return; props.onAction({ type: "add-task", id: crypto.randomUUID(), listId: selected.id, text: newTask }); setNewTask(""); setStatus("Task added."); }} style={{ display: "flex", gap: 8 }}>
          <input aria-label="New task" style={input} maxLength={300} placeholder="Add one thing…" value={newTask} onChange={(e) => setNewTask(e.target.value)} />
          <button type="submit" style={{ ...button, background: "var(--ink)", color: "var(--on-ink)" }} disabled={!newTask.trim()}>Add</button>
        </form>
        <details><summary style={{ minHeight: 44, cursor: "pointer", paddingTop: 10 }}>Manage list</summary>
          {renaming?.id === selected.id ? <form style={{ display: "grid", gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (!renaming.name.trim()) return; props.onAction({ type: "rename-list", id: selected.id, name: renaming.name }); setRenaming(null); setStatus("List renamed."); }}>
            <input aria-label="Rename list" autoFocus maxLength={80} style={input} value={renaming.name} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} />
            <div style={{ display: "flex", gap: 8 }}><button style={button} type="submit" disabled={!renaming.name.trim()}>Save name</button><button style={button} type="button" onClick={() => setRenaming(null)}>Cancel</button></div>
          </form> : <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button style={button} onClick={() => setRenaming({ id: selected.id, name: selected.name.value })}>Rename list</button>
            <button style={button} onClick={() => { if (window.confirm(`Delete “${selected.name.value}” and its ${tasks.length} tasks? This cannot be undone.`)) { props.onAction({ type: "delete-list", id: selected.id }); setEditing(null); setRenaming(null); setNewTask(""); setStatus("List deleted."); } }}>Delete list</button>
          </div>}
        </details>
      </section>
      {tasks.some((x) => !x.done.value) ? <ul aria-label="Tasks to do" style={{ margin: 0, padding: 0, display: "grid", gap: 8 }}>{tasks.filter((x) => !x.done.value).map(row)}</ul> : <p style={{ fontSize: 14, color: "var(--text2)", margin: 0 }}>{tasks.length ? "All done. Nothing to catch up on." : "This list is empty. Add your first task above."}</p>}
      {tasks.some((x) => x.done.value) && <details style={{ ...CARD, padding: 14 }}><summary style={{ minHeight: 44, cursor: "pointer", paddingTop: 10 }}>Completed ({tasks.filter((x) => x.done.value).length})</summary><ul aria-label="Completed tasks" style={{ margin: 0, padding: 0, display: "grid", gap: 8 }}>{tasks.filter((x) => x.done.value).map(row)}</ul></details>}
    </> : <section style={{ ...CARD, padding: 16, display: "grid", gap: 12 }}><h2 style={{ margin: 0, fontSize: 19 }}>Create your first list</h2>{listForm}</section>}
    <div role="status" aria-live="polite" style={{ fontSize: 13 }}>{status}</div>
    <p style={{ fontSize: 12, color: "var(--text2)", margin: 0 }}>Saved on this device and included in your golf backup. Sign in under Settings to sync with your account. Signing out does not erase local lists—use your own device. No Remember The Milk account is connected.</p>
  </div>;
}
