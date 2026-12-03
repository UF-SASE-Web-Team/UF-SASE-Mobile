# Database Guide

## Overview

### Environments

Backend developers primarily make schema changes locally. Remote commands are for deploying to staging (or prod). Read more about environment separation [here](https://dev.to/chrismbah/dev-staging-and-production-environments-what-they-mean-in-software-development-90a).

| Environment | Where                                                                                              | Used for                                               | Used by                                                   |
| ----------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------- |
| Local       | Docker on your machine via `supabase start`                                                        | Developing and testing migrations                      | Anyone changing the schema                                |
| Staging     | Supabase project ([sase-app-staging](https://supabase.com/dashboard/project/yoazhfliefswktpszaob)) | Verifying changes in shared, consistent remote project | Everyone. Fronend developers can use this and skip Docker |
| Prod        | Supabase project                                                                                   | Real user data                                         | Leads only.                                               |

## Migrations

A migration is an SQL file that describes an addition to the schema and lives in `supabase/migrations/`.

- Each file starts with a timestamp (e.g., `20261003021032_init_schema`).
- Files run in filename order, each Supabase instance keeps track of migrations its run.
- Migrations are append-only. Never edit one that has been merged, and instead write new ones.
- The migrations folder is the source of truth and chronological history of a database schema.

## Setup

### Local

1. Install and start Docker Desktop.
2. Clone the repo and run `npm install`.
3. Run `npx supabase start`. The first run installs the Supabase stack (Postgres, Auth, Studio, etc.).
4. Access Studio from the URL printed in the terminal.

### Linking Remote

1. Ask lead for Supabase project perms.
2. Run `npx supabase login` and sign in to Supabase account.
3. Run `npx supabase projects list` to find reference id for project.
4. Run `npx supabase link --project-ref <ref-id>`.

## Key Commands

### Local Commands

| Supabase Command                    | Description                                               |
| ----------------------------------- | --------------------------------------------------------- |
| `npx supabase start`                | Start local Supabase stack                                |
| `npx supabase stop`                 | Stop local Supabase stack                                 |
| `npx supabase db reset`             | Resets local DB, run all migrations and `seed.sql`        |
| `npx supabase test db`              | Runs database pgTAP tests in `supabase/tests/`            |
| `npx supabase migration new <name>` | Create a named empty migration file                       |
| `npx supabase db diff -f <name>`    | Generate a named migration file from local Studio changes |

### Remote Commands

| Supabase Command                          | Description                                   |
| ----------------------------------------- | --------------------------------------------- |
| `npx supabase migration list --remote`    | List local and remote migration history       |
| `npx supabase db push --remote --dry-run` | Preview what push would apply                 |
| `npx supabase db push --remote`           | Apply pending migrations to the linked remote |

## Creating Migrations

### Method 1: Write SQL (Preferred)

1. Start local Supabase stack: `npx supabase start`
2. Create a named empty migration file: `npx supabase migration new <descriptive-name>`.
3. Write your SQL in the new file.
4. Update `seed.sql` with mock data if you added a new table or column.
5. Run `npx supabase db reset` to confirm migration applies cleanly.
6. Git commit the migration file when finished.

### Method 2: Studio UI to SQL

1. Start local Supabase stack: `npx supabase start`
2. Make your changes in the local Studio.
3. `npx supabase db diff -f <descriptive-name>`
4. Verify the generated migration.
5. Run `npx supabase db reset` to confirm migration applies cleanly from scratch.
6. Git commit the migration file when finished.

Video: [How to Manage Database Migration Using Supabase CLI - SupabaseTips](https://www.youtube.com/watch?v=Kx5nHBmIxyQ)

## Notes and Best Practices

- Never edit a migration file that has been merged.
- Never change staging or prod schema directly in Studio.
- After pulling new migrations, run `db reset`.
- Always run `db reset` before committing a migration.
- Development data that lives beyond `db reset`'s belongs in `supabase/seeds/`.
- When a migration adds a new table or column, update the corresponding SQL file in `supabase/seeds/`.

---

## Seeding & Baseline Data

Seeding initializes baseline records for local development, staging verification, and production environments. Baseline data is organized into modular seed files in `supabase/seeds/` (e.g. `01_academic_terms.sql`, `03_programs.sql`, `06_events.sql`) that execute in dependency order.

The SQL files are written as idempotent `INSERT ... ON CONFLICT (...) DO UPDATE` statements wrapped in transactions so they can be executed repeatedly and safely without duplicating records or corrupting data.

### Common Seeding Commands

```bash
# Full local reset: runs all migrations and modular seeds
npx supabase db reset

# Apply a specific seed file locally
node scripts/seed.ts --local --only=events

# Update events in production (or use --staging)
node scripts/seed.ts --prod --only=events

# Apply all baseline seeds to a remote environment
node scripts/seed.ts --staging --all
```


---

## Live GBM Quiz

Migration `20261202222342_live_quiz.sql`. Officers write a quiz for a GBM (`quizzes`, `quiz_questions`) and host it from the website's `/live` page; members who are checked in to that GBM play in the app.

- **Tables**: `quizzes`, `quiz_questions`, `quiz_sessions` (one game; questions are copied in at start), `quiz_participants` (scores and ranks, updated on each reveal), `quiz_answers`. All are officer-select-only; everything else goes through RPCs, so members never see a correct answer or a score before the reveal.
- **Game flow**: `start_quiz_session` → `advance_quiz_session` (lobby → question → reveal → leaderboard → … → ended) → `end_quiz_session`. Advance takes the step the host saw, so double clicks never skip a question.
- **Sync**: phones poll `get_quiz_tick` (two primary-key reads). Each question starts after a lead-in longer than two poll intervals so every phone starts together. No Supabase Realtime, so there is no plan-based connection cap.
- **Poll interval**: `app_settings.quiz_poll_ms` (default 2000, clamped 1000–10000). Raise it during a GBM if the database is struggling; no app update needed.
- **Quiz library** (`quiz_library` migration): reusable quizzes are `quizzes` rows with no event, built on the website at `/live/quizzes`. `use_library_quiz` copies one into a GBM. Questions can have an explanation, shown after the reveal.
- **Hosting any time** (`quiz_anytime_hosting` migration): `start_library_quiz_session` runs a library quiz with no GBM. The game gets a 6-digit `join_code` shown on the projector; any signed-in member joins with `join_quiz_by_code`. GBM games still need a check-in.
- **Demo data**: `seeds/10_live_quiz.sql` adds a GBM happening now with a 5-question quiz. Check in with code `123456` to play.

### Load test

`scripts/quiz-load-test.ts` creates throwaway players checked in to a throwaway GBM, plays a full quiz the way the app and website do, prints rate, latency and errors per RPC, checks every answer was saved, and deletes what it made. Pass bar: no failed submits and `get_quiz_tick` p95 under 500 ms. Against production it needs `--allow-production`: it then pauses the Google Form check-in sync for the run (so fake check-ins never reach the real form), turns it back on afterwards (also on Ctrl-C), and dates the test GBM in the past so members never see it.

Players get tokens signed with the project's JWT secret, because sign-in is rate limited. Projects on Supabase's newer signing keys (production) reject those, so use `--sign-in` there: it signs in up to 25 real throwaway accounts and `--poll-multiplier` makes each poll faster, so 25 × 12 produces the load of 300 players.

```bash
# Production (Dec 2026: passed, 0 errors, ~80 req/s, tick p95 72 ms)
SUPABASE_URL=… SUPABASE_ANON_KEY=… SUPABASE_SERVICE_ROLE_KEY=… \
  node scripts/quiz-load-test.ts --allow-production --sign-in --players=25 --poll-multiplier=12
```

```bash
eval "$(npx supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY|JWT_SECRET)=')"
SUPABASE_URL=$API_URL SUPABASE_ANON_KEY=$ANON_KEY SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY \
  SUPABASE_JWT_SECRET=$JWT_SECRET node scripts/quiz-load-test.ts --players=300 --questions=5
```
