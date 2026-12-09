# Strata — a running coach for Claude Code

Coach one or more runners with Claude. Fitness is built the way strata form: thin layers, laid down week after week, that harden into something that holds. An interview builds a personal plan (a race, a distance, or
a habit), `/session` loads every run and gives structured feedback, and each athlete gets a
password-protected dashboard at `/<slug>` that deploys to Vercel.

It came out of a real 14-week comeback plan with a recurring injury, so it's opinionated about one
thing: **the coach brakes more than it pushes**.

## Screenshots

*Demo athlete with synthetic data.*

![The Plan tab: what's next, this week, plan progress](docs/screenshots/plan.png)

| | |
|---|---|
| ![Day detail with the coach's feedback](docs/screenshots/day-detail.png) | ![Easy-run heart rate against the ceiling](docs/screenshots/easy.png) |
| **Day detail** — the prescription, what was done, and the feedback | **Numbers** — each easy run's average-to-peak HR against the ceiling |
| ![A tracked symptom run by run](docs/screenshots/knee.png) | ![Sleep, HRV and resting HR](docs/screenshots/recovery.png) |
| **Tracked symptom** — streak, every run coloured by symptom, onset trend | **Recovery** — sleep against target, HRV and resting HR against a 30-day band |

![History across goals](docs/screenshots/history.png)

## Install

Strata is a plugin **and** its own marketplace: first you add the marketplace (once), then you
install the plugin from it. Pick whichever place you use Claude Code from.

Replace `ezequieljardim/strata-coach` with a local path (e.g. `/Users/you/strata-coach`) to install
from a folder on your machine instead of GitHub.

### Claude Code in the terminal

Inside a Claude Code session, **one command at a time** (the first one may open a dialog; pasting
both together puts the second inside it):

```
/plugin marketplace add ezequieljardim/strata-coach
```

```
/plugin install strata@strata
```

Then start a new session so the commands load.

### From your shell, without opening a session

```bash
claude plugin marketplace add ezequieljardim/strata-coach
claude plugin install strata@strata
```

Installs for your user, so it's available in every project. Useful when `/plugin` isn't available
where you are.

### Claude desktop app (Code tab)

`/plugin` isn't available in the desktop app. Instead:

1. Add the marketplace once from your shell: `claude plugin marketplace add ezequieljardim/strata-coach`.
2. In a local session, click **+** next to the prompt box → **Plugins** → **Add plugin**, and pick
   **Strata** (or install it from the shell as above — a plugin installed that way showed up in the
   desktop app after opening a new session).
3. Open a new session. Typing `/strata` should list `start`, `session`, `weekly` and `status`.

Plugins aren't available in the app's cloud sessions or in WSL sessions.

### Private repository

If the GitHub repo is private, Claude Code uses your git credentials (`gh auth login`, Keychain, or
an SSH key loaded in `ssh-agent`). With several GitHub accounts, make sure the active one has access
(`gh auth status`, `gh auth switch`).

The `owner/repo` shorthand clones over SSH as `git@github.com`. If that host authenticates as a
different account on your machine (`ssh -T git@github.com` tells you which), add the marketplace
with a full git URL that uses the right SSH host alias instead, e.g.
`claude plugin marketplace add git@github-personal:ezequieljardim/strata-coach.git`.

Background auto-updates can't authenticate over HTTPS: use SSH
or update by hand with `claude plugin marketplace update strata` and `claude plugin update strata`.

### Updating

```bash
claude plugin marketplace update strata
claude plugin update strata
```

Start a new session afterwards. This updates the skill and commands; then run **`/strata:upgrade`**
in your repo to bring its dashboard app up to date and migrate the data if the format changed.

## Use

In an empty folder:

```
/strata:start
```

It creates the project, interviews you (or whoever the plan is for), writes the plan week by week,
and opens the dashboard locally. Run it again in the same folder to add another athlete.

| Command | When |
|---|---|
| `/strata:start [name]` | new project or new athlete |
| `/strata:session [slug]` | after each run: load it and get feedback |
| `/strata:weekly [slug]` | end of the week: progress, repeat or stop |
| `/strata:status [slug]` | read-only: where do I stand |
| `/strata:goal [update\|new] [slug]` | adjust the goal, or close the cycle and start a new one (history kept) |
| `/strata:upgrade` | after updating the plugin: update the app in your repo and migrate its data |
| `/strata:help [command]` | what's available and what to run next |

## Publishing your dashboard (optional)

Everything works locally first: `/strata:start` leaves the project in a folder on your machine and
the dashboard at `http://localhost:5173/<slug>`. Putting it online is optional, and lets you open it
from your phone. At the end of `/strata:start` you'll be asked whether you want it online; say yes
and it walks you through the steps below.

### The flow

```
/strata:start          →  local folder + dashboard on localhost
       ↓
private GitHub repo    →  your plans and health data, versioned and backed up
       ↓
Vercel project         →  deploys the repo; every push redeploys
       ↓
SITE_PASSWORD          →  the site asks for a password before anything loads
       ↓
/strata:session        →  commits and pushes each run → the dashboard updates itself
```

### What you need

- A **GitHub account** and a **private** repo that **you own**. It holds health data: never make it
  public. Vercel only connects personal-account repos to their owner, so each person or household
  has their own.
- A **Vercel account on the Hobby plan**: free, for personal non-commercial use, plenty for this.
- Git's `user.email` in the repo set to an email of that GitHub account. A work email in the global
  git config is the usual reason deploys are rejected.

### Steps

1. **Create the private repo and push**
   ```bash
   gh repo create <name> --private --source . --push
   ```
2. **Import it in Vercel**: vercel.com → Add New → Project → pick the repo. Framework and build
   settings come from `vercel.json`: nothing to change.
3. **Set the password before the first production deploy**: Project → Settings → Environment
   Variables → `SITE_PASSWORD` (and optionally `SITE_USER`, default `coach`), for Production and
   Preview. Redeploy.
4. **Check it's locked**
   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://<your-project>.vercel.app/
   ```
   It must print `401`.
5. On your phone, open the site, log in once (it remembers you for a year), and add it to the home
   screen.

### Good to know

- **Why a password of our own:** on Hobby, Vercel's built-in protection doesn't cover the production
  URL, so the included `middleware.ts` does it. **Without `SITE_PASSWORD` the site is open** — on
  purpose, so a half-done setup doesn't lock you out — so set it before sharing the link.
- **One password per site**: everyone with it sees every athlete in that repo. Fine for a household;
  unrelated people should each have their own repo and project.
- **Without GitHub:** `vercel deploy --prod` from the folder also works, but nothing redeploys when
  you log a run: you'd deploy by hand each time.
- **Updating the app later:** `/strata:upgrade` commits the new version; pushing redeploys.

## What the dashboard shows

Per athlete, at `/<slug>`, three tabs. **Plan**: the next session first, this week day by day,
plan progress week by week, the coach's latest feedback, strength done against planned, and every
week with each day's full prescription and feedback. **Numbers**: volume, easy-run HR against the
ceiling, one section per tracked issue (streak, run by run, onset trend, log, traffic light), the
aerobic engine (pace at a fixed HR, VO2max, cadence), recovery against the athlete's own 30-day
range, a run log and history across goals. **Notes**: the plan's notes as short articles; plus
**Race day** when the cycle has a course. Light by default, dark or system on request. A picker at
`/` when there's more than one athlete.

## What you need

- Claude Code, Node 20+, Python 3, git.
- Optional: a Vercel account (Hobby is enough) and a GitHub repo to publish the dashboard.
- Optional: iPhone + Apple Watch + Mac with Health Auto Export Premium for automatic data. Without
  it — and on Android, where automatic import isn't supported yet (see `ROADMAP.md`) — `/session`
  asks for the numbers, a minute per run. Strava is not supported (its API needs a
  paid subscription per athlete; see `skills/training/reference/ingest.md`).

## What's inside

```
skills/training/            the coaching doctrine and references
  reference/claude-coach/   generic endurance reference, MIT, from felixrieseberg/claude-coach
commands/                   start, session, weekly, status
assets/scaffold/            the dashboard app and tools, with no athletes
scripts/pull-scaffold.sh    refresh the scaffold from a working instance
```

Not medical advice. Symptoms are tracked to bring a clear record to a doctor, never to diagnose.

## Maintaining

- Refresh the dashboard scaffold from a working instance: `scripts/pull-scaffold.sh <instance-repo>`.
  It refuses to copy anything athlete-specific.
- **Bump `version` in `.claude-plugin/plugin.json` with every change you want users to get.**
  `claude plugin update` compares versions: without a bump it reports "already at the latest
  version" and keeps the old copy.
- `claude plugin validate .` before committing.

## License

MIT. `skills/training/reference/claude-coach/` keeps its own MIT license and copyright notice.
