import { CSSProperties, useEffect, useMemo, useState } from "react";
import { api, Json } from "./api";

/** Number of weeks shown, the current week included. */
const WEEKS = 8;
/** Weeks used for the "recent" half of the trend comparisons. */
const TREND_WEEKS = 4;
/** A run with an average heart rate above this counts as a fast run. */
const FAST_HR = 150;

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};
/** Monday (local time) of the week containing d. */
const mondayOf = (d: Date) => {
  const m = addDays(d, -((d.getDay() + 6) % 7));
  m.setHours(0, 0, 0, 0);
  return m;
};
const weekLabel = (d: Date) => `${d.getDate()} ${d.toLocaleString("en-GB", { month: "short" })}`;
/** Seconds per km as m:ss. */
const fmtPace = (secPerKm: number) => {
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${pad(total % 60)}`;
};

type Run = {
  id: string;
  name: string;
  type: string;
  date: string; // yyyy-MM-dd, local
  km: number;
  seconds: number;
  avgHr: number | null;
  cadence: number | null; // average running cadence, steps per minute
  vo2Max: number | null;
  trainingLoad: number | null;
};

/** Keeps only running activities (outdoor and treadmill) and converts Garmin units to km and seconds. */
const toRun = (a: Json): Run | null => {
  const type = (a.activityType as { typeKey?: string } | undefined)?.typeKey ?? "";
  if (!type.includes("running")) return null;
  const cadence = a.averageRunningCadenceInStepsPerMinute;
  return {
    id: String(a.activityId ?? a.summaryId ?? ""),
    name: String(a.activityName ?? ""),
    type,
    date: String(a.startTimeLocal ?? "").slice(0, 10),
    km: typeof a.distance === "number" ? a.distance / 1000 : 0,
    seconds: typeof a.duration === "number" ? a.duration : 0,
    avgHr: typeof a.averageHR === "number" && a.averageHR > 0 ? a.averageHR : null,
    cadence: typeof cadence === "number" && cadence > 0 ? cadence : null,
    vo2Max: typeof a.vO2MaxValue === "number" && a.vO2MaxValue > 0 ? a.vO2MaxValue : null,
    trainingLoad: typeof a.activityTrainingLoad === "number" ? a.activityTrainingLoad : null,
  };
};

/** Pace over a set of runs: total time divided by total distance. Null if no distance. */
const aggregatePace = (runs: Run[]) => {
  const withDistance = runs.filter((r) => r.km > 0);
  const km = withDistance.reduce((s, r) => s + r.km, 0);
  const sec = withDistance.reduce((s, r) => s + r.seconds, 0);
  return km > 0 ? sec / km : null;
};
const averageHr = (runs: Run[]) => {
  const hrs = runs.map((r) => r.avgHr).filter((h): h is number => h !== null);
  return hrs.length ? hrs.reduce((s, h) => s + h, 0) / hrs.length : null;
};
const averageCadence = (runs: Run[]) => {
  const values = runs.map((r) => r.cadence).filter((c): c is number => c !== null);
  return values.length ? values.reduce((s, c) => s + c, 0) / values.length : null;
};

function WeeklyChart({ points }: { points: { label: string; km: number }[] }) {
  const W = 720;
  const H = 280;
  const L = 48;
  const R = 16;
  const T = 24;
  const B = 40;
  const innerW = W - L - R;
  const innerH = H - T - B;
  const peak = Math.max(0, ...points.map((p) => p.km));
  const max = Math.max(5, Math.ceil(peak / 5) * 5);
  const x = (i: number) => (points.length === 1 ? L + innerW / 2 : L + (i * innerW) / (points.length - 1));
  const y = (km: number) => T + innerH * (1 - km / max);
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.km).toFixed(1)}`)
    .join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Weekly running distance, last 8 weeks">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
          <text x={L - 8} y={y(t) + 4} textAnchor="end" className="axis">
            {Math.round(t)}
          </text>
        </g>
      ))}
      <path d={path} className="line" fill="none" />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.km)} r={5} className="dot">
            <title>{`Week of ${p.label}: ${p.km.toFixed(1)} km`}</title>
          </circle>
          <text x={x(i)} y={y(p.km) - 12} textAnchor="middle" className="value-label">
            {p.km.toFixed(1)}
          </text>
          <text x={x(i)} y={H - 12} textAnchor="middle" className="axis">
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Two-slice pie with the first slice starting at 12 o'clock, plus a legend with percentages. */
type Slice = { label: string; count: number; cls: string; swatch: string };
function SharePie({ first, second }: { first: Slice; second: Slice }) {
  const total = first.count + second.count;
  const cx = 100;
  const cy = 100;
  const r = 90;
  const start = -Math.PI / 2; // 12 o'clock
  const mid = start + (total > 0 ? (first.count / total) * 2 * Math.PI : 0);
  const point = (angle: number) => `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`;
  const slice = (from: number, to: number) =>
    `M${cx},${cy} L${point(from)} A${r},${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${point(to)} Z`;
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

  return (
    <div className="split">
      <svg
        viewBox="0 0 200 200"
        className="pie"
        role="img"
        aria-label={`${pct(first.count)}% ${first.label}, ${pct(second.count)}% ${second.label}`}
      >
        {total === 0 ? (
          <circle cx={cx} cy={cy} r={r} className="pie-empty" />
        ) : first.count === 0 ? (
          <circle cx={cx} cy={cy} r={r} className={second.cls} />
        ) : second.count === 0 ? (
          <circle cx={cx} cy={cy} r={r} className={first.cls} />
        ) : (
          <>
            <path d={slice(start, mid)} className={first.cls} />
            <path d={slice(mid, start + 2 * Math.PI)} className={second.cls} />
          </>
        )}
      </svg>
      <ul className="legend">
        {[first, second].map((s) => (
          <li key={s.label}>
            <span className={`swatch ${s.swatch}`} /> {s.label}: <strong>{pct(s.count)}%</strong> ({s.count})
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function RunningPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /** Monday of each of the last 8 weeks, oldest first. The last entry is this week. */
  const weekStarts = useMemo(() => {
    const monday = mondayOf(new Date());
    return Array.from({ length: WEEKS }, (_, i) => addDays(monday, -7 * (WEEKS - 1 - i)));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .activities(toIso(weekStarts[0]), toIso(new Date()))
      .then((rows) => {
        if (!cancelled) setRuns(rows.map(toRun).filter((r): r is Run => r !== null));
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [weekStarts]);

  const weekly = useMemo(
    () =>
      weekStarts.map((start) => {
        const from = toIso(start);
        const to = toIso(addDays(start, 6));
        const inWeek = runs.filter((r) => r.date >= from && r.date <= to);
        return {
          start,
          label: weekLabel(start),
          km: inWeek.reduce((s, r) => s + r.km, 0),
          count: inWeek.length,
        };
      }),
    [runs, weekStarts],
  );

  const sortedRuns = useMemo(() => [...runs].sort((a, b) => b.date.localeCompare(a.date)), [runs]);

  const insights = useMemo(() => {
    const totalKm = runs.reduce((s, r) => s + r.km, 0);
    const withDistance = runs.filter((r) => r.km > 0);
    const cutoff = toIso(weekStarts[WEEKS - TREND_WEEKS]);
    const recent = runs.filter((r) => r.date >= cutoff);
    const earlier = runs.filter((r) => r.date < cutoff);

    // Easy vs fast: fast means average heart rate over FAST_HR. Runs without a heart rate are left out.
    const withHr = runs.filter((r) => r.avgHr !== null);
    const fastCount = withHr.filter((r) => (r.avgHr ?? 0) > FAST_HR).length;
    const easyCount = withHr.length - fastCount;

    // Treadmill vs road: Garmin's treadmill type is "treadmill_running"; every other running type counts as road.
    const treadmillCount = runs.filter((r) => r.type.includes("treadmill")).length;
    const roadCount = runs.length - treadmillCount;

    const withCadence = runs.filter((r) => r.cadence !== null);

    // Latest VO2 max reading: the most recent run that has one.
    const latestVo2 = runs
      .filter((r) => r.vo2Max !== null)
      .sort((a, b) => b.date.localeCompare(a.date))[0];

    const withLoad = runs.filter((r) => r.trainingLoad !== null);
    const totalLoad = withLoad.reduce((s, r) => s + (r.trainingLoad ?? 0), 0);

    return {
      totalKm,
      avgPerWeek: totalKm / WEEKS,
      runCount: runs.length,
      avgRunKm: withDistance.length ? totalKm / withDistance.length : null,
      easyCount,
      fastCount,
      noHrCount: runs.length - withHr.length,
      treadmillCount,
      roadCount,
      avgCadence: averageCadence(runs),
      cadenceRunCount: withCadence.length,
      latestVo2: latestVo2 ? { value: latestVo2.vo2Max ?? 0, date: latestVo2.date } : null,
      totalLoad,
      loadRunCount: withLoad.length,
      weeksWithoutRun: weekly.filter((w) => w.count === 0).length,
      recentPace: aggregatePace(recent),
      earlierPace: aggregatePace(earlier),
      recentHr: averageHr(recent),
      earlierHr: averageHr(earlier),
    };
  }, [runs, weekly, weekStarts]);

  const paceDelta =
    insights.recentPace !== null && insights.earlierPace !== null
      ? insights.recentPace - insights.earlierPace
      : null;
  const hrDelta =
    insights.recentHr !== null && insights.earlierHr !== null ? insights.recentHr - insights.earlierHr : null;

  const chartPoints = weekly.map((w) => ({ label: w.label, km: w.km }));

  return (
    <main className="app">
      <header className="header">
        <h1>Running</h1>
        <p>Last 8 weeks</p>
      </header>

      <div className="toolbar">
        <a href="#/" className="back">
          ← Back to dashboard
        </a>
        {loading && <span className="status">Loading...</span>}
      </div>

      {error && <div className="error">{error}</div>}

      <section className="card">
        <h2>Weekly distance (km)</h2>
        <WeeklyChart points={chartPoints} />
      </section>

      <section className="pair">
        <div className="card">
          <h2>Easy vs fast runs</h2>
          <SharePie
            first={{ label: "Easy runs", count: insights.easyCount, cls: "pie-easy", swatch: "pie-easy" }}
            second={{
              label: `Fast runs (avg HR over ${FAST_HR})`,
              count: insights.fastCount,
              cls: "pie-fast",
              swatch: "pie-fast",
            }}
          />
          {insights.noHrCount > 0 && (
            <p className="note">
              {insights.noHrCount} run{insights.noHrCount === 1 ? "" : "s"} without a heart rate reading{" "}
              {insights.noHrCount === 1 ? "is" : "are"} not counted.
            </p>
          )}
        </div>
        <div className="card">
          <h2>Treadmill vs road runs</h2>
          <SharePie
            first={{ label: "Road runs", count: insights.roadCount, cls: "pie-road", swatch: "pie-road" }}
            second={{
              label: "Treadmill runs",
              count: insights.treadmillCount,
              cls: "pie-treadmill",
              swatch: "pie-treadmill",
            }}
          />
        </div>
      </section>

      <section className="insights">
        <div className="stat" style={{ "--accent": "var(--orange)" } as CSSProperties}>
          <div className="icon">📏</div>
          <div className="label">Total distance, 8 weeks</div>
          <div className="value">{insights.totalKm.toFixed(1)} km</div>
          <div className="sub">{insights.runCount} runs</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--pink)" } as CSSProperties}>
          <div className="icon">📅</div>
          <div className="label">Average per week</div>
          <div className="value">{insights.avgPerWeek.toFixed(1)} km</div>
          <div className="sub">{insights.weeksWithoutRun} weeks with no run</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--violet)" } as CSSProperties}>
          <div className="icon">📐</div>
          <div className="label">Average run length, 8 weeks</div>
          <div className="value">{insights.avgRunKm !== null ? `${insights.avgRunKm.toFixed(1)} km` : "—"}</div>
          <div className="sub">across {insights.runCount} runs</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--cyan)" } as CSSProperties}>
          <div className="icon">⚡</div>
          <div className="label">Pace, last 4 weeks</div>
          <div className="value">
            {insights.recentPace !== null ? `${fmtPace(insights.recentPace)} /km` : "—"}
          </div>
          <div className="sub">
            {paceDelta === null
              ? "not enough runs to compare"
              : `${Math.abs(paceDelta).toFixed(0)} s/km ${paceDelta < 0 ? "faster" : "slower"} than the 4 weeks before`}
          </div>
        </div>
        <div className="stat" style={{ "--accent": "var(--pink)" } as CSSProperties}>
          <div className="icon">❤️</div>
          <div className="label">Avg run heart rate, last 4 weeks</div>
          <div className="value">{insights.recentHr !== null ? `${Math.round(insights.recentHr)} bpm` : "—"}</div>
          <div className="sub">
            {hrDelta === null
              ? "not enough runs to compare"
              : `${hrDelta > 0 ? "+" : ""}${Math.round(hrDelta)} bpm vs the 4 weeks before`}
          </div>
        </div>
        <div className="stat" style={{ "--accent": "var(--lime)" } as CSSProperties}>
          <div className="icon">🦶</div>
          <div className="label">Average cadence</div>
          <div className="value">
            {insights.avgCadence !== null ? `${Math.round(insights.avgCadence)} spm` : "—"}
          </div>
          <div className="sub">from {insights.cadenceRunCount} runs with cadence</div>
        </div>
        <div className="stat" style={{ "--accent": "var(--violet)" } as CSSProperties}>
          <div className="icon">🫁</div>
          <div className="label">VO2 max, latest reading</div>
          <div className="value">
            {insights.latestVo2 ? insights.latestVo2.value.toFixed(0) : "—"}
          </div>
          <div className="sub">
            {insights.latestVo2 ? `ml/kg/min, from ${insights.latestVo2.date}` : "no VO2 max reading in these runs"}
          </div>
        </div>
        <div className="stat" style={{ "--accent": "var(--orange)" } as CSSProperties}>
          <div className="icon">🏋️</div>
          <div className="label">Training load, 8 weeks</div>
          <div className="value">{insights.loadRunCount > 0 ? Math.round(insights.totalLoad) : "—"}</div>
          <div className="sub">Garmin load across {insights.loadRunCount} runs</div>
        </div>
      </section>

      <section className="card">
        <h2>Recent runs</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Name</th>
                <th>Type</th>
                <th className="num">Distance (km)</th>
                <th className="num">Pace (/km)</th>
                <th className="num">Avg HR</th>
              </tr>
            </thead>
            <tbody>
              {sortedRuns.map((r) => (
                <tr key={r.id}>
                  <td>{r.date}</td>
                  <td className="name">{r.name}</td>
                  <td>{r.type}</td>
                  <td className="num">{r.km.toFixed(2)}</td>
                  <td className="num">{r.km > 0 ? `${fmtPace(r.seconds / r.km)}` : "—"}</td>
                  <td className="num">{r.avgHr !== null ? Math.round(r.avgHr) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {sortedRuns.length === 0 && !loading && (
            <div className="empty">
              No runs in the last 8 weeks. If the data is older than the last sync, press Sync from Garmin on the
              dashboard.
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
