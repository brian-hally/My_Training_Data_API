import { CSSProperties, useCallback, useEffect, useMemo, useState } from "react";
import { api, Json } from "./api";

/** How far back the activity list, sync and coach look. */
const WINDOW_DAYS = 30;

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

// Deeper tones so the badge text stays readable on white.
const PALETTE = ["#db2777", "#ea580c", "#0891b2", "#4d7c0f", "#7c3aed", "#b45309"];

/** Garmin activity fields: activityType is an object, startTimeLocal is a string,
 *  distance is meters, duration is seconds. */
const activityTypeOf = (a: Json) => {
  const t = a.activityType as { typeKey?: string } | undefined;
  return t?.typeKey ?? "";
};
/** Stable colour per activity type, so the same sport always gets the same badge. */
const badgeColor = (type: string) => {
  let h = 0;
  for (const c of type) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
};
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};
/** Local date (yyyy-MM-dd) of the most recent Monday, so weekly totals reset each Monday. */
const thisMonday = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const formatMinutes = (seconds: unknown) =>
  typeof seconds === "number" ? (seconds / 60).toFixed(1) : "";
const formatKm = (meters: unknown) =>
  typeof meters === "number" ? (meters / 1000).toFixed(2) : "";

export default function App() {
  const [activities, setActivities] = useState<Json[]>([]);
  const [recentDailies, setRecentDailies] = useState<Json[]>([]); // last 7 days, for resting HR
  const [recentSleep, setRecentSleep] = useState<Json[]>([]); // last 7 days, for sleep score and duration
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const load = useCallback(async () => {
    const to = isoDate(new Date());
    setError(null);
    setLoading(true);
    try {
      const [a, r, s] = await Promise.all([
        api.activities(isoDate(daysAgo(6)), to), // last 7 days, same window as the weekly totals
        api.dailies(isoDate(daysAgo(6)), to), // today plus the 6 days before = 7 days
        api.sleep(isoDate(daysAgo(6)), to),
      ]);
      setActivities(a);
      setRecentDailies(r);
      setRecentSleep(s);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Resting HR is the last 7 days. Running km and training hours start from this Monday.
  const metrics = useMemo(() => {
    const weekStart = thisMonday();
    const hrs = recentDailies
      .map((d) => (d.heartRate as { restingValue?: number } | undefined)?.restingValue)
      .filter((v): v is number => typeof v === "number");
    const restingHr = hrs.length ? Math.round(hrs.reduce((x, y) => x + y, 0) / hrs.length) : null;

    const weekly = activities.filter((a) => String(a.startTimeLocal ?? "").slice(0, 10) >= weekStart);

    const runMeters = weekly
      .filter((a) => activityTypeOf(a).includes("running"))
      .reduce((sum, a) => sum + (typeof a.distance === "number" ? a.distance : 0), 0);

    const totalSeconds = weekly.reduce((sum, a) => sum + (typeof a.duration === "number" ? a.duration : 0), 0);
    const trainingHours = totalSeconds / 3600;

    const scores = recentSleep
      .map((s) => (s.sleepScores as { overall?: { value?: number } } | undefined)?.overall?.value)
      .filter((v): v is number => typeof v === "number");
    const sleepScore = scores.length ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) : null;

    const sleepSecs = recentSleep
      .map((s) => s.sleepTimeSeconds)
      .filter((v): v is number => typeof v === "number" && v > 0);
    const sleepHours = sleepSecs.length ? sleepSecs.reduce((x, y) => x + y, 0) / sleepSecs.length / 3600 : null;

    const avg = (values: number[]) =>
      values.length ? Math.round(values.reduce((x, y) => x + y, 0) / values.length) : null;
    const steps = avg(
      recentDailies
        .map((d) => (d.movement as { steps?: { value?: number } } | undefined)?.steps?.value)
        .filter((v): v is number => typeof v === "number"),
    );
    const calories = avg(
      recentDailies
        .map((d) => (d.calories as { burnedTotal?: number } | undefined)?.burnedTotal)
        .filter((v): v is number => typeof v === "number"),
    );
    const stress = avg(
      recentDailies
        .map((d) => (d.stress as { avgLevel?: number } | undefined)?.avgLevel)
        .filter((v): v is number => typeof v === "number"),
    );

    return {
      steps,
      calories,
      stress,
      restingHr,
      restingDays: hrs.length,
      runKmWeek: runMeters / 1000,
      trainingHours,
      weekStart,
      sleepScore,
      sleepDays: scores.length,
      sleepHours,
    };
  }, [recentDailies, recentSleep, activities]);

  async function sync() {
    setSyncing(true);
    setSyncResult(null);
    setError(null);
    try {
      const counts = await api.sync(isoDate(daysAgo(WINDOW_DAYS)), isoDate(new Date()));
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
      setAnswer(await api.ask(question, WINDOW_DAYS));
    } catch (e) {
      setAnswer(`Error: ${(e as Error).message}`);
    } finally {
      setAsking(false);
    }
  }

  return (
    <main className="app">
      <header className="header">
        <h1>Training Data</h1>
        <p>Your Garmin data, in one place</p>
      </header>

      <div className="toolbar">
        <button onClick={sync} disabled={syncing || loading}>
          {syncing ? "Syncing from Garmin..." : "Sync from Garmin"}
        </button>
        {loading && <span className="status">Loading...</span>}
        {syncResult && <span className="status ok">Saved {syncResult}</span>}
      </div>

      {error && <div className="error">{error}</div>}

      <section className="stats">
        <div className="stat" style={{ "--accent": "var(--pink)" } as CSSProperties}>
          <div className="icon">❤️</div>
          <div className="label">Avg resting HR, 7 days</div>
          <div className="value">{metrics.restingHr !== null ? `${metrics.restingHr} bpm` : "—"}</div>
          <div className="sub">{metrics.restingDays} days with data</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--orange)" } as CSSProperties}>
          <div className="icon">🏃</div>
          <div className="label">Running km, this week</div>
          <div className="value">{metrics.runKmWeek.toFixed(1)}</div>
          <div className="sub">since Monday {metrics.weekStart}</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--violet)" } as CSSProperties}>
          <div className="icon">⏱️</div>
          <div className="label">Training hours, this week</div>
          <div className="value">{metrics.trainingHours.toFixed(1)}</div>
          <div className="sub">since Monday {metrics.weekStart}</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--cyan)" } as CSSProperties}>
          <div className="icon">🌙</div>
          <div className="label">Avg sleep score, 7 days</div>
          <div className="value">{metrics.sleepScore ?? "—"}</div>
          <div className="sub">{metrics.sleepDays} nights with data</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--lime)" } as CSSProperties}>
          <div className="icon">😴</div>
          <div className="label">Avg sleep, 7 days</div>
          <div className="value">{metrics.sleepHours !== null ? `${metrics.sleepHours.toFixed(1)} h` : "—"}</div>
          <div className="sub">per night</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--pink)" } as CSSProperties}>
          <div className="icon">👟</div>
          <div className="label">Avg steps, 7 days</div>
          <div className="value">{metrics.steps !== null ? metrics.steps.toLocaleString() : "—"}</div>
          <div className="sub">per day</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--orange)" } as CSSProperties}>
          <div className="icon">🔥</div>
          <div className="label">Avg calories, 7 days</div>
          <div className="value">{metrics.calories !== null ? metrics.calories.toLocaleString() : "—"}</div>
          <div className="sub">burned per day</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--cyan)" } as CSSProperties}>
          <div className="icon">🧘</div>
          <div className="label">Avg stress, 7 days</div>
          <div className="value">{metrics.stress ?? "—"}</div>
          <div className="sub">stress level, 0–100</div>
        </div>
      </section>

      <section className="card coach">
        <h2>Ask your coach</h2>
        <textarea
          rows={3}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. How has my resting heart rate trended this month?"
        />
        <div className="actions">
          <button onClick={ask} disabled={asking || !question.trim()}>
            {asking ? "Thinking..." : "Ask"}
          </button>
        </div>
        {answer && <div className="answer">{answer}</div>}
      </section>

      <section className="card">
        <h2>Activities, last 7 days</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Start</th>
                <th className="num">Distance (km)</th>
                <th className="num">Duration (min)</th>
              </tr>
            </thead>
            <tbody>
              {activities.map((a) => {
                const type = activityTypeOf(a);
                return (
                  <tr key={String(a.activityId ?? a.summaryId)}>
                    <td className="name">{String(a.activityName ?? "")}</td>
                    <td>
                      <span className="badge" style={{ "--badge": badgeColor(type) } as CSSProperties}>
                        {type}
                      </span>
                    </td>
                    <td>{String(a.startTimeLocal ?? "")}</td>
                    <td className="num">{formatKm(a.distance)}</td>
                    <td className="num">{formatMinutes(a.duration)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {activities.length === 0 && !loading && <div className="empty">No activities in the last 7 days.</div>}
        </div>
      </section>
    </main>
  );
}
