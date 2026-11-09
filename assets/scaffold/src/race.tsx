import { memo, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Detail } from "./calendar";
import { fmtDate, goal, plan, race, sessions, t, WATCH_BLOCK, weekday } from "./lib";
import type { Race, RaceFeature } from "./lib";
import { css } from "./theme";

const num = (x: number) => x.toLocaleString(t.htmlLang, { maximumFractionDigits: 2 });
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (sec: number) => {
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}:${pad(s % 60)}` : `${Math.floor(m / 60)}:${pad(m % 60)}:${pad(s % 60)}`;
};
const featureColor = (f: RaceFeature) => css(f.kind === "up" ? "--orange" : "--green");

/** Seconds at km `at`, using the middle of each split's pace range; null past the last paced split. */
function elapsedAt(r: Race, at: number): number | null {
  let sec = 0;
  for (const s of r.splits) {
    const len = Math.max(0, Math.min(at, s.toKm) - s.fromKm);
    if (!len) continue;
    if (!s.pace) return null;
    sec += len * ((s.pace[0] + s.pace[1]) / 2);
  }
  return sec;
}

function nearest(r: Race, km: number) {
  return r.points.reduce((a, b) => (Math.abs(b[0] - km) < Math.abs(a[0] - km) ? b : a));
}

function RaceMap({ r, hoverKm }: { r: Race; hoverKm: number | null }) {
  const el = useRef<HTMLDivElement>(null);
  const marker = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    const map = L.map(el.current!, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomSnap: 0.25 });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    const between = (a: number, b: number) =>
      r.points.filter((p) => p[0] >= a && p[0] <= b).map((p) => [p[2], p[3]] as L.LatLngTuple);
    const all = between(0, r.courseKm);
    L.polyline(all, { color: css("--bg"), weight: 9, opacity: 0.9 }).addTo(map);
    const route = L.polyline(all, { color: css("--blue"), weight: 5 }).addTo(map);

    const pin = (km: number, html: string, className: string) => {
      const p = nearest(r, km);
      return L.marker([p[2], p[3]], {
        icon: L.divIcon({ html, className, iconSize: undefined }),
        keyboard: false,
      }).addTo(map);
    };
    for (const f of r.features) {
      L.polyline(between(f.fromKm, f.toKm), { color: featureColor(f), weight: 7 }).addTo(map);
      pin((f.fromKm + f.toKm) / 2, f.code, `raceFlag ${f.kind}`).bindTooltip(`${f.name}: ${f.dh}, ${f.grade}`);
    }
    for (let km = 1; km < r.courseKm; km++) pin(km, String(km), km % 2 ? "raceKm odd" : "raceKm");
    for (const s of r.stops) pin(s.km, s.kind === "water" ? "💧" : "✚", `raceStop ${s.kind}`).bindTooltip(`Km ${num(s.km)}: ${s.name}`);
    pin(0, t.race.start, "raceEnd start");
    pin(r.courseKm, t.race.finish, "raceEnd");

    marker.current = L.circleMarker(all[0], { radius: 8, color: css("--ink"), weight: 3, fillColor: css("--card"), fillOpacity: 1, opacity: 0 }).addTo(map);
    map.fitBounds(route.getBounds(), { padding: [30, 40] });
    return () => void map.remove();
  }, [r]);

  useEffect(() => {
    if (!marker.current) return;
    if (hoverKm == null) return void marker.current.setStyle({ opacity: 0, fillOpacity: 0 });
    const p = nearest(r, hoverKm);
    marker.current.setLatLng([p[2], p[3]]).setStyle({ opacity: 1, fillOpacity: 1 }).bringToFront();
  }, [r, hoverKm]);

  return <div ref={el} className="raceMap" />;
}

/** Memoized: hovering re-renders the panel on every mouse move, and the chart doesn't need to. */
const Profile = memo(function Profile({ r, onHover }: { r: Race; onHover: (km: number | null) => void }) {
  const data = useMemo(
    () =>
      r.points.map(([km, h], i) => {
        const nextIsModel = r.points[i + 1] && r.points[i + 1][0] > r.measuredToKm;
        return {
          km,
          measured: km <= r.measuredToKm ? h : null,
          // The last measured point is shared so the two series join without a gap.
          model: km > r.measuredToKm || (km <= r.measuredToKm && nextIsModel) ? h : null,
        };
      }),
    [r],
  );
  const axis = { stroke: css("--axis"), fontSize: 11, tickLine: false, axisLine: { stroke: css("--axis-line") } };
  const [blue, muted] = [css("--blue"), css("--axis")];

  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart
        data={data}
        margin={{ top: 22, right: 14, left: 0, bottom: 0 }}
        onMouseMove={(s) => onHover(typeof s?.activeLabel === "number" ? s.activeLabel : null)}
        onMouseLeave={() => onHover(null)}
      >
        <CartesianGrid stroke={css("--line")} vertical={false} />
        <XAxis {...axis} dataKey="km" type="number" domain={[0, r.courseKm]} ticks={Array.from({ length: Math.floor(r.courseKm) + 1 }, (_, km) => km)} />
        <YAxis {...axis} width={44} domain={["auto", "auto"]} unit=" m" />
        {r.features.map((f) => (
          <ReferenceArea
            key={f.code}
            x1={f.fromKm}
            x2={f.toKm}
            fill={featureColor(f)}
            fillOpacity={0.22}
            ifOverflow="extendDomain"
            label={{ value: f.code, position: "top", fill: css("--soft-ink"), fontSize: 11, fontWeight: 600 }}
          />
        ))}
        <Tooltip
          contentStyle={{ background: css("--card"), border: `1px solid ${css("--axis-line")}`, borderRadius: 8, fontSize: 12 }}
          labelStyle={{ color: css("--ink") }}
          labelFormatter={(km: number) => `Km ${num(km)}`}
          formatter={(v: number, n: string) => [`${Math.round(v)} m`, n]}
        />
        <Area dataKey="measured" name={t.race.measured} stroke={blue} strokeWidth={2} fill={blue} fillOpacity={0.14} isAnimationActive={false} />
        <Area dataKey="model" name={t.race.model} stroke={muted} strokeWidth={2} strokeDasharray="5 4" fill={muted} fillOpacity={0.1} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
});

function PaceBand({ r }: { r: Race }) {
  const kms = Array.from({ length: Math.floor(r.courseKm) }, (_, i) => i + 1);
  const paced = r.splits.filter((s) => s.pace);
  const lastPaced = paced[paced.length - 1].toKm;
  const atLast = elapsedAt(r, lastPaced)!;
  const finish = atLast + (r.courseKm - lastPaced) * r.closingPaceExample;
  return (
    <>
      <div className="tableWrap">
        <table className="raceBand">
          <thead>
            <tr>
              <th>Km</th>
              <th className="n">{t.race.elapsed}</th>
              <th>{t.race.terrain}</th>
            </tr>
          </thead>
          <tbody>
            {kms.map((km) => {
              const sec = elapsedAt(r, km);
              const marks = [
                ...r.features.filter((f) => f.fromKm < km && f.toKm > km - 1).map((f) => f.code),
                ...r.stops.filter((s) => s.km <= km && s.km > km - 1).map((s) => (s.kind === "water" ? "💧" : "✚")),
              ];
              return (
                <tr key={km}>
                  <td>{km}</td>
                  <td className="n">{sec == null ? "—" : clock(sec)}</td>
                  <td>{marks.join(" · ")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="note">{t.race.projection(lastPaced, clock(atLast), clock(r.closingPaceExample), clock(finish))}</p>
    </>
  );
}

export default function RacePanel() {
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const r = race!;
  const raceDay = plan.weeks.flatMap((w) => w.days).find((d) => d.date === goal.date);
  const detail = raceDay?.workouts.find((w) => w.type === "race")?.detail ?? "";
  const watchAt = detail.search(new RegExp(WATCH_BLOCK.source, "m"));
  const lastWeek = plan.weeks[plan.weeks.length - 1];

  return (
    <>
      <section className="card full raceHero">
        <div>
          <p className="kicker">{t.race.goal}</p>
          <p className="raceTime">{r.goalTime}</p>
          <p className="meta">{r.goalPace} · {r.start} → {r.finish}</p>
        </div>
        <div className="stats">
          <div className="stat"><span className="v">{num(r.courseKm)}</span><span className="l">km</span></div>
          <div className="stat"><span className="v">+{r.climbM}</span><span className="l">{t.race.climb}</span></div>
          <div className="stat"><span className="v">-{r.descentM}</span><span className="l">{t.race.descent}</span></div>
          {goal.time && <div className="stat"><span className="v">{goal.time}</span><span className="l">{t.race.gun}</span></div>}
        </div>
      </section>

      <section className="card full">
        <h2>{t.race.map}</h2>
        <RaceMap r={r} hoverKm={hoverKm} />
        <ul className="raceLegend">
          <li><i style={{ background: "var(--orange)" }} />{t.race.up}</li>
          <li><i style={{ background: "var(--green)" }} />{t.race.down}</li>
          <li>💧 {t.race.water}</li>
          <li>✚ {t.race.medical}</li>
        </ul>
      </section>

      <section className="card full">
        <h2>{t.race.profile}</h2>
        <p className="sub">{t.race.profileSub}</p>
        <Profile r={r} onHover={setHoverKm} />
        <ul className="raceLegend">
          <li><i style={{ background: "var(--blue)" }} />{t.race.measured}</li>
          <li><i className="dashed" />{t.race.model}</li>
        </ul>
        <div className="raceFeatures">
          {r.features.map((f) => (
            <article key={f.code} onMouseEnter={() => setHoverKm((f.fromKm + f.toKm) / 2)} onMouseLeave={() => setHoverKm(null)}>
              <span className={`raceFlag ${f.kind}`}>{f.code}</span>
              <div>
                <h3>{f.name}</h3>
                <p className="raceNums">Km {num(f.fromKm)}-{num(f.toKm)} · {f.dh} · {f.grade}</p>
                <p>{f.cue}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="note">{r.profileNote}</p>
      </section>

      <section className="card full">
        <h2>{t.race.strategy}</h2>
        <div className="raceSplits">
          {r.splits.map((s) => (
            <article key={s.fromKm} style={{ flexGrow: s.toKm - s.fromKm }}>
              <span className="raceNums">Km {num(s.fromKm)}-{num(s.toKm)}</span>
              <h3>{s.name}</h3>
              <p className="racePace">{s.pace ? (s.pace[0] === s.pace[1] ? clock(s.pace[0]) : `${clock(s.pace[0])}-${clock(s.pace[1])}`) : "—"}</p>
              <p>{s.cue}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>{t.race.band}</h2>
        <p className="sub">{t.race.bandSub}</p>
        <PaceBand r={r} />
      </section>

      <section className="card">
        <h2>{t.race.schedule}</h2>
        <ol className="raceSchedule">
          {r.schedule.map((x) => (
            <li key={x.time}><time>{x.time}</time><span>{x.what}</span></li>
          ))}
        </ol>
        <h2 className="raceSubhead">{t.race.finalWeek}</h2>
        <ul className="raceWeek">
          {lastWeek.sessions.map((s) => (
            <li key={s.date} className={sessions.some((x) => x.date === s.date && x.done) ? "done" : ""}>
              <time>{weekday(s.date)} {fmtDate(s.date)}</time>
              <span>{s.name}</span>
            </li>
          ))}
        </ul>
      </section>

      {watchAt >= 0 && (
        <section className="card full">
          <h2>{t.watchWorkout}</h2>
          <pre className="raceWatch">{detail.slice(watchAt)}</pre>
          {raceDay && <button className="raceOpen" onClick={() => setShowDetail(true)}>{t.race.fullSession}</button>}
        </section>
      )}
      {showDetail && raceDay && <Detail day={raceDay} onClose={() => setShowDetail(false)} />}
    </>
  );
}
