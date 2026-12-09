import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  allRuns,
  allSessions,
  baseline,
  config,
  context,
  cycles,
  cycleUrl,
  fmtDate,
  isEasyRun,
  fmtPace,
  paceAtHrTarget,
  pace,
  planDayAny,
  plan,
  series,
  strength,
  strengthFlags,
  symptomFreeStreak,
  t,
  TODAY,
  topKg,
  weeklySummary,
} from "./lib";
import type { TrackedIssue } from "./lib";
import { Detail } from "./calendar";
import { css } from "./theme";

// Chart colors come from the CSS theme tokens. They're read on every render of the panel,
// and App remounts <main> with the theme as key, so a theme switch repaints them.
let INK = "", BLUE = "", ORANGE = "", RED = "", GREEN = "", GREY = "", GRID = "", BAND = "";
let axisProps = { stroke: "", fontSize: 11, tickLine: false, axisLine: { stroke: "" } };
let tooltipColors = { bg: "", line: "", ink: "" };
function readColors() {
  [INK, BLUE, ORANGE, RED, GREEN, GREY, GRID, BAND] = ["--ink", "--blue", "--orange", "--chart-red", "--green", "--chart-grey", "--line", "--band"].map(css);
  axisProps = { stroke: css("--axis"), fontSize: 11, tickLine: false, axisLine: { stroke: css("--axis-line") } };
  tooltipColors = { bg: css("--card"), line: css("--axis-line"), ink: css("--ink") };
}

const MARGIN = { top: 8, right: 14, left: 6, bottom: 0 };

function tooltipStyle() {
  return {
    contentStyle: { background: tooltipColors.bg, border: `1px solid ${tooltipColors.line}`, borderRadius: 4, fontSize: 12 },
    labelStyle: { color: tooltipColors.ink },
  };
}

/** Y axis with reserved width so labels never get clipped; the unit goes in the tooltip. */
function yAxis(extra: Record<string, unknown> = {}) {
  return {
    ...axisProps,
    width: 40,
    tickFormatter: (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1)),
    ...extra,
  };
}

function tip(unit: string) {
  return {
    ...tooltipStyle(),
    formatter: (v: number | number[], n: string) =>
      [`${Array.isArray(v) ? v.join("–") : v} ${unit}`, n] as [string, string],
  };
}

/** A sub-block inside a section: a title, an optional one-line why, its content. */
function Block({ title, sub, children, wide }: { title: string; sub?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={"block" + (wide ? " wide" : "")}>
      <h3>{title}</h3>
      {sub && <p className="sub">{sub}</p>}
      {children}
    </div>
  );
}

/** One figure and its label: the number is the content. */
function Fig({ v, l, tone }: { v: React.ReactNode; l: string; tone?: "good" | "bad" }) {
  return (
    <div className={tone ?? ""}>
      <dt>{l}</dt>
      <dd>{v}</dd>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="statSec" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      <div className="blocks">{children}</div>
    </section>
  );
}

// ------------------------------------------------------------ volume

function Volume() {
  const r = weeklySummary();
  return (
    <Block title={t.weeklyVolume} sub={t.weeklyVolumeSub} wide>
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={r} margin={MARGIN}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...yAxis()} />
          <Tooltip {...tip(t.units.km)} />
          <Bar isAnimationActive={false} dataKey="plannedKm" name={t.plan} fill={GREY} radius={[2, 2, 0, 0]} />
          <Bar isAnimationActive={false} dataKey="actualKm" name={t.actual} fill={INK} radius={[2, 2, 0, 0]} />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="legend">
        <span><i style={{ background: GREY }} /> {t.plan}</span>
        <span><i style={{ background: INK }} /> {t.actual}</span>
      </p>
    </Block>
  );
}

// ------------------------------------------------------------ easy days

/** Each easy run as a bar from average to peak HR against the easy-day ceiling. */
function EasyRuns() {
  const cap = config.rules.easyDayHrCap as number | undefined;
  const easy = allRuns.filter((r) => isEasyRun(r) && r.avgHr && r.maxHr).slice(-16);
  if (!cap || !easy.length) return null;
  const data = easy.map((r) => ({ date: fmtDate(r.date), range: [r.avgHr!, r.maxHr!], over: r.maxHr! > cap }));
  const under = data.filter((d) => !d.over).length;

  return (
    <Block title={t.stats.easyTitle} sub={t.stats.easySub(cap)} wide>
      <dl className="figures small">
        <Fig v={<>{under}<small>/{data.length}</small></>} l={t.stats.underCap} tone={under * 2 >= data.length ? "good" : "bad"} />
      </dl>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={MARGIN}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" {...axisProps} />
          <YAxis {...yAxis({ domain: [100, 200] })} />
          <Tooltip {...tip(t.units.bpm)} />
          <ReferenceLine y={cap} stroke={GREEN} strokeDasharray="4 4"
            label={{ value: String(cap), fill: GREEN, fontSize: 11, position: "insideTopLeft" }} />
          <Bar isAnimationActive={false} dataKey="range" name={`${t.avgHr} – ${t.maxHr}`} radius={2} barSize={10}>
            {data.map((d, i) => <Cell key={i} fill={d.over ? RED : INK} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="legend">
        <span><i style={{ background: INK }} /> {t.stats.underCapLegend}</span>
        <span><i style={{ background: RED }} /> {t.stats.overCap}</span>
      </p>
    </Block>
  );
}

// ------------------------------------------------------------ tracked issue

function Tracked({ issue }: { issue: TrackedIssue }) {
  const km = issue.keyMetric;
  const streak = symptomFreeStreak(issue.id);
  const recent = allRuns.slice(-24).map((r) => {
    const rep = r.tracked?.[issue.id];
    const state = r.pendingReport ? "pending" : rep?.present ? "symptom" : "none";
    return { date: fmtDate(r.date), km: r.km, state };
  });
  const color = { none: GREEN, symptom: RED, pending: GREY } as Record<string, string>;
  const weekly = weeklySummary().map((s) => ({ ...s, value: s.tracked[issue.id] }));
  const hasMetric = km && weekly.some((s) => s.value != null);
  const reported = allSessions.filter((s) => s.tracked?.[issue.id]?.present);
  const numeric = (type: string) => type === "number" || type === "scale";
  const lastReport = reported[reported.length - 1];

  return (
    <>
      <Block title={issue.chart?.title ?? issue.label} sub={t.stats.stripSub} wide>
        <dl className="figures small">
          <Fig v={streak} l={t.stats.streak} tone={streak >= 3 ? "good" : undefined} />
          {lastReport && <Fig v={fmtDate(lastReport.date)} l={t.stats.lastSymptom} />}
        </dl>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={recent} margin={MARGIN}>
            <XAxis dataKey="date" {...axisProps} interval="preserveStartEnd" />
            <YAxis {...yAxis()} />
            <Tooltip {...tip(t.units.km)} />
            <Bar isAnimationActive={false} dataKey="km" name={t.kmRun} radius={[2, 2, 0, 0]}>
              {recent.map((d, i) => <Cell key={i} fill={color[d.state]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <p className="legend">
          <span><i style={{ background: GREEN }} /> {t.stats.noSymptom}</span>
          <span><i style={{ background: RED }} /> {t.stats.symptom}</span>
          <span><i style={{ background: GREY }} /> {t.stats.pending}</span>
        </p>
        {issue.chart?.subtitle && <p className="caption">{issue.chart.subtitle}</p>}
      </Block>

      {hasMetric && km && (
        <Block title={km.label} sub={t.allTimeSub}>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={weekly} margin={MARGIN}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...yAxis()} />
              <Tooltip {...tip(km.unit)} />
              {km.baseline && (
                <ReferenceLine y={km.baseline.value} stroke={RED} strokeDasharray="4 4"
                  label={{ value: km.baseline.label, fill: RED, fontSize: 10, position: "insideTopLeft" }} />
              )}
              <Line isAnimationActive={false} type="monotone" dataKey="value" name={km.label} stroke={ORANGE} strokeWidth={2} dot={{ r: 3 }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </Block>
      )}

      {reported.length > 0 && (
        <Block title={t.trackedLog} wide>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>{t.date}</th>
                  {issue.fields.map((f) => (
                    <th key={f.id} className={numeric(f.type) ? "n" : undefined}>{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...reported].reverse().map((s) => (
                  <tr key={s.date}>
                    <td>{fmtDate(s.date)}</td>
                    {issue.fields.map((f) => (
                      <td key={f.id} className={numeric(f.type) ? "n" : undefined}>
                        {String(s.tracked![issue.id][f.id] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>
      )}

      {issue.trafficLight && (
        <details className="block wide lightsBox">
          <summary>{t.trafficLight}</summary>
          <dl className="lights">
            <div className="green"><dt>{t.lights.green}</dt><dd>{issue.trafficLight.green}</dd></div>
            <div className="yellow"><dt>{t.lights.yellow}</dt><dd>{issue.trafficLight.yellow}</dd></div>
            <div className="red"><dt>{t.lights.red}</dt><dd>{issue.trafficLight.red}</dd></div>
          </dl>
        </details>
      )}
    </>
  );
}

// ------------------------------------------------------------ engine

function Engine() {
  const easy = allRuns.filter(isEasyRun);
  const atHr = easy.filter((r) => r.paceAtHr != null).map((r) => ({ date: fmtDate(r.date), value: r.paceAtHr! }));
  // Easy runs since the last one with a value: none held steady near the target HR.
  let gap = 0;
  for (let i = easy.length - 1; i >= 0 && easy[i].paceAtHr == null; i--) gap++;
  // Ticks on whole and half minutes per km: 7:30, 8:00, 8:30, never 7:44.
  const lo = Math.floor(Math.min(...atHr.map((d) => d.value)) * 2) / 2;
  const hi = Math.ceil(Math.max(...atHr.map((d) => d.value)) * 2) / 2;
  const halfMinutes = Array.from({ length: Math.round((hi - lo) * 2) + 1 }, (_, i) => lo + i / 2);
  const vo2 = series("vo2max", 120);
  const cad = config.cadence;
  const cadence = allRuns.filter((r) => r.cadence).slice(-24).map((r) => ({ date: fmtDate(r.date), value: r.cadence }));

  return (
    <>
      {atHr.length > 1 && (
        <Block title={t.stats.paceHr(paceAtHrTarget)} sub={t.stats.paceHrSub(paceAtHrTarget)}>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={atHr} margin={MARGIN}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="date" {...axisProps} interval="preserveStartEnd" />
              <YAxis {...yAxis({ reversed: true, domain: [lo, hi], ticks: halfMinutes, tickFormatter: fmtPace })} />
              <Tooltip {...tooltipStyle()} formatter={(v: number, n: string) => [`${fmtPace(v)} /km`, n]} />
              <Line isAnimationActive={false} type="monotone" dataKey="value" name={t.stats.paceHr(paceAtHrTarget)} stroke={INK} strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
          {gap > 0 && <p className="note">{t.stats.paceHrGap(gap, paceAtHrTarget)}</p>}
        </Block>
      )}
      {vo2.length > 1 && (
        <Block title={t.stats.vo2} sub={t.stats.vo2Sub}>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={vo2} margin={MARGIN}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="date" {...axisProps} interval="preserveStartEnd" />
              <YAxis {...yAxis({ domain: ["dataMin - 1", "dataMax + 1"] })} />
              <Tooltip {...tip("ml/kg/min")} />
              <Line isAnimationActive={false} type="monotone" dataKey="value" name={t.stats.vo2} stroke={BLUE} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Block>
      )}
      {cad && cadence.length > 1 && (
        <Block title={t.cadence} sub={t.cadenceSub(cad.base, cad.target, cad.reference)} wide>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={cadence} margin={MARGIN}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="date" {...axisProps} interval="preserveStartEnd" />
              <YAxis {...yAxis({ domain: [145, 185] })} />
              <Tooltip {...tip(t.units.spm)} />
              <ReferenceLine y={cad.target} stroke={GREEN} strokeDasharray="4 4"
                label={{ value: `${t.target} ${cad.target}`, fill: GREEN, fontSize: 10, position: "insideTopLeft" }} />
              <Line isAnimationActive={false} type="monotone" dataKey="value" name={t.cadence} stroke={INK} strokeWidth={2} dot={{ r: 3 }} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </Block>
      )}
    </>
  );
}

// ------------------------------------------------------------ recovery

const avg = (v: number[]) => (v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null);

/** A daily metric against the athlete's own 30-day band. */
function Banded({ field, title, sub, unit, color }: { field: "hrv" | "restingHr"; title: string; sub: string; unit: string; color: string }) {
  const data = series(field, 45);
  const band = baseline(field);
  if (data.length < 2) return null;
  return (
    <Block title={title} sub={sub}>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={MARGIN}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" {...axisProps} interval="preserveStartEnd" />
          <YAxis {...yAxis({ domain: ["dataMin - 3", "dataMax + 3"] })} />
          <Tooltip {...tip(unit)} />
          {band && <ReferenceArea y1={band.lo} y2={band.hi} fill={BAND} fillOpacity={1} stroke="none" ifOverflow="extendDomain" />}
          <Line isAnimationActive={false} type="monotone" dataKey="value" name={title} stroke={color} strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </Block>
  );
}

function Recovery() {
  const target = context.sleepTarget;
  const sleep = series("sleep", 30).map((d) => ({ ...d, under: d.value < target }));
  const last7 = series("sleep", 7).map((d) => d.value);
  const under = sleep.filter((d) => d.under).length;
  const rhr7 = avg(series("restingHr", 7).map((d) => d.value));
  const hrv7 = avg(series("hrv", 7).map((d) => d.value));
  const weight = series("weight", 60);

  return (
    <>
      <Block title={t.sleep} sub={t.sleepSub} wide>
        <dl className="figures small">
          <Fig v={<>{avg(last7) ?? "—"}<small> h</small></>} l={`${t.mean}, ${t.stats.last7}`} tone={(avg(last7) ?? 0) >= target ? "good" : "bad"} />
          <Fig v={<>{under}<small>/{sleep.length}</small></>} l={t.nightsUnder(target)} />
          <Fig v={rhr7 ?? "—"} l={`${t.restingHrShort}, ${t.stats.last7}`} />
          <Fig v={hrv7 ?? "—"} l={`${t.stats.hrv}, ${t.stats.last7}`} />
        </dl>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={sleep} margin={MARGIN}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="date" {...axisProps} interval="preserveStartEnd" />
            <YAxis {...yAxis({ domain: [0, 10] })} />
            <Tooltip {...tip(t.units.h)} />
            <ReferenceLine y={target} stroke={GREEN} strokeDasharray="4 4"
              label={{ value: t.targetH(target), fill: GREEN, fontSize: 10, position: "insideTopLeft" }} />
            <Bar isAnimationActive={false} dataKey="value" name={t.hours} radius={[2, 2, 0, 0]}>
              {sleep.map((d, i) => <Cell key={i} fill={d.under ? ORANGE : INK} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </Block>
      <Banded field="hrv" title={t.stats.hrv} sub={t.stats.hrvSub} unit={t.stats.ms} color={BLUE} />
      <Banded field="restingHr" title={t.restingHr} sub={t.stats.rhrBandSub} unit={t.units.bpm} color={INK} />
      {weight.length > 1 && (
        <Block title={t.weight} sub={t.weightSub} wide>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={weight} margin={MARGIN}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="date" {...axisProps} interval="preserveStartEnd" />
              <YAxis {...yAxis({ domain: ["dataMin - 0.5", "dataMax + 0.5"] })} />
              <Tooltip {...tip(t.units.kg)} />
              <Line isAnimationActive={false} type="monotone" dataKey="value" name={t.weight} stroke={INK} strokeWidth={2} dot={{ r: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </Block>
      )}
    </>
  );
}

// ------------------------------------------------------------ strength

/** Planned strength by kind ("Fuerza tren superior + core (40 min)" → "Fuerza tren superior + core"). */
function strengthKinds() {
  const kind = (name: string) => name.split(/[(,]/)[0].trim();
  const planned = plan.weeks
    .flatMap((w) => w.days)
    .flatMap((d) => d.workouts.filter((x) => x.sport === "strength").map((x) => ({ date: d.date, kind: kind(x.name) })))
    .filter((p) => p.date < TODAY || strength.some((w) => w.date === p.date));
  return [...new Set(planned.map((p) => p.kind))].map((k) => {
    const days = planned.filter((p) => p.kind === k);
    return { kind: k, planned: days.length, done: days.filter((p) => strength.some((w) => w.date === p.date)).length };
  }).sort((a, b) => b.planned - a.planned);
}

export function Strength({ open }: { open: (date: string) => void }) {
  readColors();
  const colors = [INK, ORANGE, GREEN, BLUE, RED, GREY];
  const kinds = strengthKinds();
  const last = strength[strength.length - 1];
  const loaded = [...new Set(strength.flatMap((w) => w.exercises.filter((e) => topKg(e.sets) != null).map((e) => e.name)))];
  const loads = strength
    .filter((w) => w.exercises.some((e) => topKg(e.sets) != null))
    .map((w) => ({
      date: fmtDate(w.date),
      ...Object.fromEntries(w.exercises.map((e) => [e.name, topKg(e.sets)]).filter(([, v]) => v != null)),
    }));
  const tested = strength.filter((w) => w.tests?.length);
  const testNames = [...new Set(tested.flatMap((w) => w.tests!.map((x) => `${x.name} (${x.unit})`)))];
  const flags = [...strength].reverse().flatMap((w) => strengthFlags(w).map((f) => ({ date: w.date, f })));

  return (
    <>
      <Block title={t.strength.inPlan} sub={t.strength.inPlanSub}>
        <dl className="figures small">
          {kinds.map((k) => <Fig key={k.kind} v={<>{k.done}<small>/{k.planned}</small></>} l={k.kind} />)}
          {last && <Fig v={fmtDate(last.date)} l={t.strength.lastSession} />}
        </dl>
      </Block>
      <Block title={t.strength.alerts} sub={t.strength.alertsSub}>
        {flags.length ? (
          <ul className="fbList flags">
            {flags.map((x, i) => <li key={i}><b>{fmtDate(x.date)}</b> {x.f}</li>)}
          </ul>
        ) : (
          <p className="fbPara">{t.strength.noAlerts}</p>
        )}
      </Block>

      {loaded.length > 0 && (
        <Block title={t.strength.loads} sub={t.strength.loadsSub}>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={loads} margin={MARGIN}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="date" {...axisProps} />
              <YAxis {...yAxis({ domain: [0, "auto"] })} />
              <Tooltip {...tip(t.units.kg)} />
              {loaded.map((n, i) => (
                <Line key={n} isAnimationActive={false} type="monotone" dataKey={n} name={n} stroke={colors[i % colors.length]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
              ))}
            </LineChart>
          </ResponsiveContainer>
          <p className="legend">
            {loaded.map((n, i) => <span key={n}><i style={{ background: colors[i % colors.length] }} /> {n}</span>)}
          </p>
        </Block>
      )}

      {tested.length > 0 && (
        <Block title={t.strength.tests} sub={t.strength.testsSub} wide>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>{t.strength.cols.date}</th>
                  {testNames.map((n) => <th key={n} className="n">{n}</th>)}
                </tr>
              </thead>
              <tbody>
                {tested.map((w) => (
                  <tr key={w.id}>
                    <td>{fmtDate(w.date)}</td>
                    {testNames.map((n) => {
                      const x = w.tests!.find((y) => `${y.name} (${y.unit})` === n);
                      return <td key={n} className="n">{x ? x.value : "—"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Block>
      )}

      <Block title={t.strength.log} wide>
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>{t.strength.cols.date}</th>
                <th>{t.strength.cols.session}</th>
                <th className="n">{t.strength.cols.min}</th>
                <th className="n">{t.strength.cols.hr}</th>
                <th className="n">{t.strength.alerts}</th>
                <th><span className="visually-hidden">{t.seeMore}</span></th>
              </tr>
            </thead>
            <tbody>
              {[...strength].reverse().map((w) => (
                <tr key={w.id}>
                  <td>{fmtDate(w.date)}</td>
                  <td>{w.name}</td>
                  <td className="n">{w.minutes ?? "—"}</td>
                  <td className="n">{w.avgHr ? `${w.avgHr}/${w.maxHr}` : "—"}</td>
                  <td className="n">{strengthFlags(w).length || ""}</td>
                  <td><button type="button" className="more" onClick={() => open(w.date)}>{t.seeMore}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>
    </>
  );
}

// ------------------------------------------------------------ log

function RunLog({ open }: { open: (date: string) => void }) {
  const cap = config.rules.easyDayHrCap as number | undefined;
  const trackShoes = config.gear?.trackShoes !== false;
  return (
    <Block title={t.allRuns} wide>
      <div className="tableWrap">
        <table className="pinFirst">
          <thead>
            <tr>
              <th>{t.date}</th>
              <th className="n">{t.runCols.km}</th>
              <th className="n">{t.runCols.pace}</th>
              <th className="n">{t.runCols.avgHr}</th>
              <th className="n">{t.runCols.maxHr}</th>
              <th className="n">{t.runCols.cad}</th>
              <th className="n">{t.runCols.rpe}</th>
              <th>{t.stats.light}</th>
              {trackShoes && <th>{t.runCols.shoes}</th>}
              <th><span className="visually-hidden">{t.seeMore}</span></th>
            </tr>
          </thead>
          <tbody>
            {[...allRuns].reverse().map((s) => {
              const hot = cap && s.maxHr && isEasyRun(s) && s.maxHr > cap;
              const light = s.feedback?.light;
              return (
                <tr key={s.date + s.minutes}>
                  <td>{fmtDate(s.date)}<span className="yy">/{s.date.slice(2, 4)}</span></td>
                  <td className="n">{s.km}</td>
                  <td className="n">{pace(s.km, s.minutes)}</td>
                  <td className="n">{s.avgHr ?? "—"}</td>
                  <td className={"n" + (hot ? " hot" : "")}>{s.maxHr ?? "—"}</td>
                  <td className="n">{s.cadence ?? "—"}</td>
                  <td className="n">{s.rpe ?? "—"}</td>
                  <td>{light ? <span className={"light " + light}>{t.stats.lightWord[light]}</span> : "—"}</td>
                  {trackShoes && <td>{s.shoes ?? "—"}</td>}
                  <td><button type="button" className="more" onClick={() => open(s.date)}>{t.seeMore}</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Block>
  );
}

// ------------------------------------------------------------ history

const month = (date: string) => date.slice(0, 7);
const monthLabel = (m: string) => `${m.slice(5)}/${m.slice(2, 4)}`;

function History() {
  const km = new Map<string, number>();
  for (const r of allRuns) km.set(month(r.date), (km.get(month(r.date)) ?? 0) + r.km);
  const volume = [...km].sort(([a], [b]) => a.localeCompare(b)).map(([m, v]) => ({ label: monthLabel(m), km: +v.toFixed(1) }));

  return (
    <>
      <Block title={t.cycles} wide>
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>{t.cycleCols.goal}</th>
                <th>{t.cycleCols.dates}</th>
                <th>{t.cycleCols.status}</th>
                <th>{t.cycleCols.result}</th>
                <th className="n">{t.cycleCols.runs}</th>
                <th className="n">{t.cycleCols.km}</th>
              </tr>
            </thead>
            <tbody>
              {cycles.map((c) => {
                const rs = allRuns.filter((r) => r.cycle === c.id);
                return (
                  <tr key={c.id} className={c.id === config.activeCycle ? "current" : ""}>
                    <td><a className="cycleLink" href={cycleUrl(c.id)}>{c.goal.name ?? c.goal.target ?? c.id}</a></td>
                    <td>{fmtDate(c.from)}/{c.from.slice(2, 4)} – {fmtDate(c.to)}/{c.to.slice(2, 4)}</td>
                    <td>{t.cycleStatus[c.status]}</td>
                    <td className="wrap">{c.result ? [c.result.time, c.result.summary].filter(Boolean).join(", ") : "—"}</td>
                    <td className="n">{rs.length}</td>
                    <td className="n">{+rs.reduce((a, b) => a + b.km, 0).toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Block>

      <Block title={t.monthlyVolume} sub={t.monthlyVolumeSub} wide>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={volume} margin={MARGIN}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis {...yAxis()} />
            <Tooltip {...tip(t.units.km)} />
            <Bar isAnimationActive={false} dataKey="km" name={t.kmRun} fill={INK} radius={[2, 2, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Block>
    </>
  );
}

// ------------------------------------------------------------ the tab

/** Sections in the order the questions get asked; old tab links land on their section. */
export function statSections() {
  return [
    { id: "volume", label: t.stats.volume, legacy: ["progress"] },
    { id: "easy", label: t.stats.easy, legacy: ["runs"] },
    ...config.tracked.map((x) => ({ id: `tracked-${x.id}`, label: x.label, legacy: [`tracked:${x.id}`] })),
    { id: "engine", label: t.stats.engine, legacy: [] },
    { id: "recovery", label: t.stats.recovery, legacy: ["context"] },
    { id: "log", label: t.stats.log, legacy: [] },
    { id: "history", label: t.stats.history, legacy: ["history"] },
  ];
}

export function StatsPanel() {
  readColors();
  const [open, setOpen] = useState<string | null>(null);
  const secs = statSections();
  const day = open ? planDayAny(open) ?? { date: open, workouts: [] } : null;

  return (
    <>
      <nav className="jump" aria-label={t.stats.jump}>
        {secs.map((s) => <a key={s.id} href={`#${s.id}`}>{s.label}</a>)}
      </nav>

      <Section id="volume" title={t.stats.volume}><Volume /></Section>
      <Section id="easy" title={t.stats.easy}><EasyRuns /></Section>
      {config.tracked.map((issue) => (
        <Section key={issue.id} id={`tracked-${issue.id}`} title={issue.label}><Tracked issue={issue} /></Section>
      ))}
      <Section id="engine" title={t.stats.engineTitle}><Engine /></Section>
      <Section id="recovery" title={t.stats.recoveryTitle}><Recovery /></Section>
      <Section id="log" title={t.stats.log}><RunLog open={setOpen} /></Section>
      <Section id="history" title={t.stats.history}><History /></Section>

      {day && <Detail day={day} onClose={() => setOpen(null)} />}
    </>
  );
}
