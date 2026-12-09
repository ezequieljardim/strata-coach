import { lazy, Suspense, useEffect, useState } from "react";
import { StatsPanel, statSections } from "./panels";
import { PlanPanel } from "./plan";
import { NotesPanel } from "./calendar";
import { ThemePicker } from "./ThemePicker";
import { useTheme } from "./theme";
import { athleteNames, config, currentWeek, cycle, cycles, cycleUrl, slugs, daysUntil, goal, goalDate, isActiveCycle, plan, race, slug, t, weekday } from "./lib";

// Its own chunk: the map library only loads for whoever opens this tab.
const RacePanel = lazy(() => import("./race"));

type Route = { tab: string; section?: string };

/**
 * The tab lives in the URL hash so it can be linked and survives a reload. A section of
 * Números is a hash of its own (#easy), and the old tab names (#runs, #context…) still land
 * where their content went.
 */
function resolve(hash: string, tabs: string[]): Route {
  const h = decodeURIComponent(hash.replace(/^#/, ""));
  if (tabs.includes(h)) return { tab: h };
  if (h === "progress" || h === "calendar") return { tab: "plan" };
  if (h === "strength") return { tab: "plan", section: "strength" };
  const sec = statSections().find((s) => s.id === h || s.legacy.includes(h));
  if (sec) return { tab: "stats", section: sec.id };
  return { tab: "plan" };
}

export default function App() {
  const hasNotes = !!(config.zones || plan.notes.length);
  const tabs = [
    { id: "plan", label: t.tabs.plan },
    { id: "stats", label: t.tabs.stats },
    ...(race ? [{ id: "race", label: t.tabs.race }] : []),
    ...(hasNotes ? [{ id: "notes", label: t.tabs.notes }] : []),
  ];
  const ids = tabs.map((x) => x.id);
  const [route, setRoute] = useState<Route>(() => resolve(location.hash, ids));

  useEffect(() => {
    const onHash = () => setRoute(resolve(location.hash, ids));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Landing on a section (#easy) scrolls to it once its tab has rendered.
  useEffect(() => {
    if (route.section) document.getElementById(route.section)?.scrollIntoView({ block: "start" });
  }, [route]);

  const setTab = (id: string) => {
    setRoute({ tab: id });
    history.replaceState(null, "", id === "plan" ? location.pathname : `#${id}`);
    window.scrollTo({ top: 0 });
  };

  const theme = useTheme();
  const left = daysUntil(goalDate);
  const g = goal;
  // A race is titled by its name; other goals by what they aim at, so the target isn't repeated below.
  const title = g.name ?? g.target ?? (g.distanceKm ? `${g.distanceKm} km` : config.athlete.name);
  const [footA, footCode, footB] = t.footer(slug!);
  const more = [g.target !== title ? g.target : null, g.place].filter(Boolean) as string[];

  return (
    <div className="app">
      <header className="top">
        <div className="race">
          <h1>{title}</h1>
          <p className="when">
            <span>{weekday(goalDate)} {goalDate.split("-").reverse().join("/")}</span>
            {g.time && <span>{g.time}</span>}
            {isActiveCycle && <span>{t.home.weekOf(currentWeek.n, plan.weeks.length)}, {currentWeek.phase}</span>}
          </p>
          {more.length > 0 && (
            <details className="goalMore">
              <summary>{t.home.goalDetails}</summary>
              {more.map((x, i) => <p key={i}>{x}</p>)}
            </details>
          )}
        </div>
        {isActiveCycle ? (
          // Past race day with the cycle not closed yet: no negative countdown.
          left >= 0 && <p className="countdown">
            <span className="n">{left}</span>
            <span className="l">{t.day(left)}</span>
          </p>
        ) : (
          <p className="countdown past">
            <span className="n">{cycle.result?.time ?? t.cycleStatus[cycle.status]}</span>
            {cycle.result?.summary && <span className="l">{cycle.result.summary}</span>}
          </p>
        )}
      </header>

      {!isActiveCycle && (
        <p className="pastBanner">
          {t.viewingPast} <a href={cycleUrl(config.activeCycle)}>{t.backToCurrent}</a>
        </p>
      )}

      <nav className="tabs" aria-label={t.home.tabsLabel}>
        {tabs.map((x) => (
          <button
            type="button"
            key={x.id}
            aria-current={route.tab === x.id ? "page" : undefined}
            onClick={() => setTab(x.id)}
          >
            {x.label}
          </button>
        ))}
      </nav>

      <main key={theme.resolved} className={"tab-" + route.tab}>
        {route.tab === "plan" && <PlanPanel />}
        {route.tab === "stats" && <StatsPanel />}
        {route.tab === "race" && <Suspense fallback={null}><RacePanel /></Suspense>}
        {route.tab === "notes" && <NotesPanel />}
      </main>

      <footer>
        <div className="settings">
          {slugs.length > 1 && (
            <label className="pick">
              <span>{t.athlete}</span>
              <select value={slug!} onChange={(e) => (location.href = `/${e.target.value}`)}>
                {slugs.map((s) => <option key={s} value={s}>{athleteNames[s]}</option>)}
              </select>
            </label>
          )}
          {cycles.length > 1 && (
            <label className="pick">
              <span>{t.cycle}</span>
              <select value={cycle.id} onChange={(e) => (location.href = cycleUrl(e.target.value))}>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {(c.goal.name ?? c.goal.target ?? c.id) + ", " + t.cycleStatus[c.status]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ThemePicker mode={theme.mode} onChange={theme.setMode} t={t} />
        </div>
        <p>
          {config.athlete.name}. {footA} <code>{footCode}</code> {footB}
        </p>
      </footer>
    </div>
  );
}
