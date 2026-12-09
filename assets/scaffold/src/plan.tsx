import { useState } from "react";
import { AllWeeks, Detail, WeekDays, dayState } from "./calendar";
import { Strength } from "./panels";
import {
  allStrength,
  currentWeek,
  fmtDate,
  isActiveCycle,
  lastFeedback,
  plan,
  planDayAny,
  t,
  TODAY,
  totals,
  weekday,
  weeklySummary,
} from "./lib";
import type { PlanDay, Workout } from "./lib";

const dayOf = (date: string) => plan.weeks.flatMap((w) => w.days).find((d) => d.date === date);

/** One workout told big: what it is, its numbers, one line of what it asks. */
function Session({ w }: { w: Workout }) {
  return (
    <div className="session">
      <p className="sessionKind">{t.workoutTypes[w.type] ?? w.type}</p>
      <h2 className="sessionName">{w.name}</h2>
      <dl className="sessionNums">
        {w.km > 0 && <div><dt>km</dt><dd>{w.km}</dd></div>}
        {w.min > 0 && <div><dt>min</dt><dd>{w.min}</dd></div>}
        {w.zone && w.zone !== "N/A" && <div><dt>{t.zoneCols.zone}</dt><dd>{w.zone}</dd></div>}
      </dl>
      {w.desc && <p className="sessionDesc">{w.desc}</p>}
    </div>
  );
}

/** What to do today, or next: the reason the app gets opened. */
function Today({ show }: { show: (d: PlanDay) => void }) {
  const today = dayOf(TODAY);
  const todayWork = today?.workouts.filter((w) => w.sport !== "rest") ?? [];
  const todayDone = today ? dayState(today) === "done" : false;
  // Strength days count: upper body on Tue/Thu is part of the plan, not an extra.
  const nextDay = plan.weeks
    .flatMap((w) => w.days)
    .find((d) => d.date > TODAY && d.workouts.some((w) => w.sport !== "rest") && dayState(d) !== "done");
  // Today leads when there is work left; otherwise what comes next does.
  const lead = todayWork.length && !todayDone ? today! : nextDay;
  if (!lead) return null;                         // the plan is over: nothing to lead with

  return (
    <section className="today" aria-labelledby="today-h">
      <div className="todayHead">
        <h2 id="today-h" className="label">
          {lead === today ? t.home.today : t.home.next}
          {lead !== today && <span className="when">{weekday(lead.date)} {fmtDate(lead.date)}</span>}
        </h2>
        {lead !== today && (
          <p className="todayNote">{todayWork.length && todayDone ? `${t.home.today}: ${t.home.done.toLowerCase()}.` : t.home.restToday}</p>
        )}
      </div>
      {lead.workouts.filter((w) => w.sport !== "rest").map((w, i) => <Session key={i} w={w} />)}
      <button type="button" className="primary" onClick={() => show(lead)}>{t.home.seeSession}</button>
    </section>
  );
}

/** Twenty cells, one per week: where you are in the plan and how each week went. */
function WeekStrip() {
  const r = weeklySummary();
  return (
    <ol className="weekStrip" aria-label={t.home.weekStrip}>
      {r.map((s) => {
        const f = s.plannedKm ? Math.min(s.actualKm / s.plannedKm, 1) : 0;
        const cls = [
          s.week === currentWeek.n ? "current" : "",
          s.deload ? "deload" : "",
          s.week > currentWeek.n ? "future" : "",
        ].join(" ");
        return (
          <li key={s.week} className={cls} title={t.home.kmOf(s.week, s.actualKm, s.plannedKm)}>
            <span className="track"><span className="fill" style={{ "--f": f } as React.CSSProperties} /></span>
            <span className="wk">{s.week}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Progress() {
  const tot = totals();
  const pct = tot.kmPlanned ? Math.round((tot.kmDone / tot.kmPlanned) * 100) : 0;
  return (
    <section className="block" aria-labelledby="progress-h">
      <h2 id="progress-h">{t.planProgress}</h2>
      <p className="sub">{currentWeek.phase}: {currentWeek.focus}</p>
      <dl className="figures">
        <div><dt>{t.sessions}</dt><dd>{tot.sessionsDone}<small>/{tot.sessionsTotal}</small></dd></div>
        <div><dt>{t.kmRun}</dt><dd>{tot.kmDone}<small>/{tot.kmPlanned}</small></dd></div>
        <div><dt>{t.ofTotalVolume}</dt><dd>{pct}%</dd></div>
        <div><dt>{t.moving}</dt><dd>{Math.floor(tot.minutes / 60)}h {tot.minutes % 60}m</dd></div>
      </dl>
      <WeekStrip />
      <p className="caption">{t.home.weekStrip}</p>
    </section>
  );
}

/** The coach's last word, so the next session starts from it. */
function LastWord({ show }: { show: (d: PlanDay) => void }) {
  const s = lastFeedback;
  if (!s?.feedback) return null;
  const f = s.feedback;
  return (
    <section className="block" aria-labelledby="last-h">
      <h2 id="last-h">{t.home.lastFeedback}</h2>
      <p className="sub">{f.title}</p>
      <p className={"fbVerdict " + f.light}>{f.verdict}</p>
      <p className={"fbNext " + f.next.level}>
        <b>{t.next[f.next.level]}: {f.next.action}</b> {f.next.why}
      </p>
      <button type="button" className="secondary" onClick={() => show(dayOf(s.date) ?? { date: s.date, workouts: [] })}>
        {t.seeMore}
      </button>
    </section>
  );
}

export function PlanPanel() {
  const [detail, setDetail] = useState<PlanDay | null>(null);
  return (
    <>
      <div className="planTop">
        {isActiveCycle && <Today show={setDetail} />}
        <section className="block thisWeek" aria-labelledby="week-h">
          <h2 id="week-h">{t.home.thisWeek}</h2>
          <p className="sub">{t.home.weekOf(currentWeek.n, plan.weeks.length)}: {currentWeek.phase}</p>
          <WeekDays w={currentWeek} show={setDetail} />
        </section>
      </div>
      <div className="planGrid">
        <Progress />
        {isActiveCycle && <LastWord show={setDetail} />}
      </div>
      {allStrength.length > 0 && (
        <section id="strength" className="statSec" aria-labelledby="strength-h">
          <h2 id="strength-h">{t.tabs.strength}</h2>
          <div className="blocks">
            <Strength open={(date) => setDetail(planDayAny(date) ?? { date, workouts: [] })} />
          </div>
        </section>
      )}
      <section className="block" aria-labelledby="weeks-h">
        <h2 id="weeks-h">{t.home.allWeeks}</h2>
        <p className="sub">{t.calendarSub(plan.weeks.length, plan.weeks.reduce((a, w) => a + w.sessions.length, 0))}</p>
        <AllWeeks show={setDetail} />
      </section>
      {detail && <Detail day={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
