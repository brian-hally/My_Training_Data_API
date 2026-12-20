import { useEffect, useState } from "react";
import { api, Json } from "./api";

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export default function App() {
  const [days, setDays] = useState(30);
  const [activities, setActivities] = useState<Json[]>([]);
  const [dailies, setDailies] = useState<Json[]>([]);
  const [sleep, setSleep] = useState<Json[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - days);
    const f = isoDate(from);
    const t = isoDate(to);
    setError(null);
    Promise.all([api.activities(f, t), api.dailies(f, t), api.sleep(f, t)])
      .then(([a, d, s]) => {
        setActivities(a);
        setDailies(d);
        setSleep(s);
      })
      .catch((e: Error) => setError(e.message));
  }, [days]);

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

      <label>
        Range:{" "}
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>7 days</option>
          <option value={30}>30 days</option>
          <option value={90}>90 days</option>
        </select>
      </label>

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
              <th>Start (unix s)</th>
              <th>Distance (m)</th>
              <th>Duration (s)</th>
            </tr>
          </thead>
          <tbody>
            {activities.map((a) => (
              <tr key={String(a.summaryId)}>
                <td>{String(a.activityType ?? "")}</td>
                <td>{String(a.startTimeInSeconds ?? "")}</td>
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
