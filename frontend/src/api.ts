// Typed-ish client for the Spring API. Requests are same-origin; the load balancer
// handles Cognito login and sends the session cookie automatically.

export type Json = Record<string, unknown>;

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`/api${path}?${qs}`, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  activities: (from: string, to: string) => get<Json[]>("/activities", { from, to }),
  dailies: (from: string, to: string) => get<Json[]>("/dailies", { from, to }),
  sleep: (from: string, to: string) => get<Json[]>("/sleep", { from, to }),

  /** Pulls the range from Garmin into storage. Returns the number of items saved per type. */
  async sync(from: string, to: string): Promise<Record<string, number>> {
    const qs = new URLSearchParams({ from, to }).toString();
    const res = await fetch(`/api/garmin/sync?${qs}`, { method: "POST", credentials: "same-origin" });
    if (!res.ok) throw new Error(`sync failed: ${res.status}`);
    return res.json() as Promise<Record<string, number>>;
  },

  async ask(question: string, days: number): Promise<string> {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ question, days }),
    });
    if (!res.ok) throw new Error(`coach failed: ${res.status}`);
    const body = (await res.json()) as { answer: string };
    return body.answer;
  },
};
