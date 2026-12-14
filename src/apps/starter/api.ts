// Starter's API client. Talks only to /api/starter, never to another app's API.
export const API_BASE = "/api/starter";

export type Note = { id: string; title: string; body: string; createdAt: string; updatedAt: string };

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(API_BASE + path, {
    ...init,
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
  });
  const value: any = await r.json().catch(() => ({ error: "The API returned an invalid response" }));
  if (!r.ok) throw new Error(value.error || "Request failed");
  return value as T;
}

export const starterApi = {
  health: () => call<{ ok: boolean; mode: string; storage: boolean }>("/health"),
  listNotes: () => call<{ notes: Note[] }>("/notes").then((r) => r.notes),
  createNote: (title: string, body: string) =>
    call<Note>("/notes", { method: "POST", body: JSON.stringify({ title, body }) }),
  updateNote: (id: string, title: string, body: string) =>
    call<Note>("/notes/" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify({ title, body }) }),
  deleteNote: (id: string) => call<{ ok: true }>("/notes/" + encodeURIComponent(id), { method: "DELETE" }),
};
