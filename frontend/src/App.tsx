import { useCallback, useEffect, useState } from "react";
import { api, Json } from "./api";

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Garmin start times are unix seconds. Show them as a local date and time. */
const formatStart = (v: unknown) =>
  typeof v === "number" ? new Date(v * 1000).toLocaleString() : "";

export default function App() {
  const [days, setDays] = useState(30);
  const [activities, setActivities] = useState<Json[]>([]);
  const [dailies, setDailies] = useState<Json[]>([]);
  const [sleep, setSleep] = useState<Json[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const range = useCallback(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - days);
    return { from: isoDate(from), to: isoDate(to) };
  }, [days]);

  const load = useCallback(async () => {
    const { from, to } = range();
    setError(null);
    setLoading(true);
    try {
      const [a, d, s] = await Promise.all([api.activities(from, to), api.dailies(from, to), api.sleep(from, to)]);
      setActivities(a);
      setDailies(d);
      setSleep(s);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  async function sync() {
    const { from, to } = range();
    setSyncing(true);
    setSyncResult(null);
    setError(null);
    try {
      const counts = await api.sync(from, to);
      setSyncResult(
        Object.entries(counts)
          .map(([type, n]) => `${type.toLowerCase()}: ${n}`)
          .join(", "),
      );
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  async function ask() {
    setAsking(true);
    setAnswer(null);
    try {
      setAnswer(await api.ask(question, days));
    } catch (e) {
      setAnswer(`Error: ${(e as Error).message}`);
    } finally {
      setAsking(false);
    }
  }

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 960, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Training Data</h1>

      <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
        <label>
          Range:{" "}
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
        </label>
        <button onClick={sync} disabled={syncing || loading}>
          {syncing ? "Syncing from Garmin..." : "Sync from Garmin"}
        </button>
        {loading && <span>Loading...</span>}
        {syncResult && <span>Saved {syncResult}</span>}
      </div>

      {error && <p style={{ color: "crimson" }}>{error}</p>}

      <section>
        <h2>Summary</h2>
        <ul>
          <li>Activities: {activities.length}</li>
          <li>Daily summaries: {dailies.length}</li>
          <li>Sleep records: {sleep.length}</li>
        </ul>
      </section>

      <section>
        <h2>Activities</h2>
        <table width="100%" cellPadding={6} style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th>Type</th>
              <th>Start</th>
              <th>Distance (m)</th>
              <th>Duration (s)</th>
            </tr>
          </thead>
          <tbody>
            {activities.map((a) => (
              <tr key={String(a.activityId ?? a.summaryId)}>
                <td>{String(a.activityType ?? "")}</td>
                <td>{formatStart(a.startTimeInSeconds)}</td>
                <td>{String(a.distanceInMeters ?? "")}</td>
                <td>{String(a.durationInSeconds ?? "")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Ask your coach</h2>
        <textarea
          rows={3}
          style={{ width: "100%" }}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. How has my resting heart rate trended this month?"
        />
        <div>
          <button onClick={ask} disabled={asking || !question.trim()}>
            {asking ? "Thinking..." : "Ask"}
          </button>
        </div>
        {answer && <pre style={{ whiteSpace: "pre-wrap" }}>{answer}</pre>}
      </section>
    </main>
  );
}
