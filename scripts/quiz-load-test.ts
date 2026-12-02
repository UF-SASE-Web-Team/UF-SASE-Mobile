/// <reference types="node" />

// Load test for the live GBM quiz.
//
// Creates throwaway members checked in to a throwaway GBM, then plays a whole
// quiz the way the app does (jittered polling of get_quiz_tick, one answer per
// question, one result and leaderboard fetch per phase) while a host loop
// advances the game like the website does. Prints request rate, latency and
// errors per RPC, checks every answer landed, then deletes everything it made.
//
// Local:
//   eval "$(npx supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY|JWT_SECRET)=')"
//   SUPABASE_URL=$API_URL SUPABASE_ANON_KEY=$ANON_KEY SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY \
//   SUPABASE_JWT_SECRET=$JWT_SECRET node scripts/quiz-load-test.ts --players=300
//
// Players are given tokens signed with the project's JWT secret instead of
// signing in, because sign-in is rate limited (30 per 5 minutes per IP).
// Never runs against production.

import crypto from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';

export const PROD_PROJECT_REF = 'lbauzxflhubvbnrkbprp';

export interface LoadTestOptions {
  players: number;
  questions: number;
  timeLimitSeconds: number;
  keep: boolean;
}

export function parseLoadTestArgs(argv: string[]): LoadTestOptions {
  const num = (name: string, fallback: number) => {
    const raw = argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
    const value = raw === undefined ? fallback : Number(raw);
    if (!Number.isInteger(value) || value < 1)
      throw new Error(`--${name} must be a positive whole number`);
    return value;
  };
  return {
    players: num('players', 300),
    questions: num('questions', 5),
    timeLimitSeconds: num('time-limit', 10),
    keep: argv.includes('--keep'),
  };
}

export function isProductionUrl(url: string): boolean {
  return url.includes(PROD_PROJECT_REF);
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function mintJwt(secret: string, sub: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64url(
    JSON.stringify({
      sub,
      role: 'authenticated',
      aud: 'authenticated',
      iat: now,
      exp: now + 3 * 3600,
    }),
  );
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  return `${header}.${payload}.${base64url(signature)}`;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
const jitter = (ms: number) => ms * (0.8 + Math.random() * 0.4);

interface Tick {
  session_id: string;
  status: 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'ended';
  position: number | null;
  question: { options: string[]; time_limit_seconds: number } | null;
  question_started_at: string | null;
  question_ends_at: string | null;
  server_now: string;
  poll_ms: number;
  answered_count?: number;
}

class Metrics {
  private samples = new Map<string, number[]>();
  private errors = new Map<string, Map<string, number>>();
  startedAt = Date.now();

  async time<T>(
    name: string,
    call: () => PromiseLike<{ data: T; error: { message: string } | null }>,
  ) {
    const start = performance.now();
    const { data, error } = await call();
    const list = this.samples.get(name) ?? [];
    list.push(performance.now() - start);
    this.samples.set(name, list);
    if (error) {
      const byMessage = this.errors.get(name) ?? new Map<string, number>();
      byMessage.set(error.message, (byMessage.get(error.message) ?? 0) + 1);
      this.errors.set(name, byMessage);
      return null;
    }
    return data;
  }

  errorCount(name: string): number {
    return [...(this.errors.get(name)?.values() ?? [])].reduce((a, b) => a + b, 0);
  }

  p95(name: string): number {
    return percentile(
      [...(this.samples.get(name) ?? [])].sort((a, b) => a - b),
      95,
    );
  }

  print() {
    const seconds = (Date.now() - this.startedAt) / 1000;
    const rows = [...this.samples.entries()].map(([name, list]) => {
      const sorted = [...list].sort((a, b) => a - b);
      return {
        rpc: name,
        calls: list.length,
        'per sec': (list.length / seconds).toFixed(1),
        'p50 ms': percentile(sorted, 50).toFixed(0),
        'p95 ms': percentile(sorted, 95).toFixed(0),
        'p99 ms': percentile(sorted, 99).toFixed(0),
        errors: this.errorCount(name),
      };
    });
    console.table(rows);
    for (const [name, byMessage] of this.errors) {
      for (const [message, count] of byMessage) console.log(`  ${name}: ${count} × ${message}`);
    }
  }
}

async function playAsMember(client: SupabaseClient, sessionId: string, metrics: Metrics) {
  await sleep(Math.random() * 3000);
  const joined = await metrics.time('join_quiz_session', () =>
    client.rpc('join_quiz_session', { p_session_id: sessionId }),
  );
  if (!joined) return;

  let answeredPosition = -1;
  let resultFor = '';
  let leaderboardFor = -1;
  let pollMs = 2000;

  for (;;) {
    const tick = (await metrics.time('get_quiz_tick', () =>
      client.rpc('get_quiz_tick', { p_session_id: sessionId }),
    )) as Tick | null;
    if (!tick) {
      await sleep(jitter(pollMs * 2));
      continue;
    }
    pollMs = tick.poll_ms;
    if (tick.status === 'ended') return;

    const offset = Date.parse(tick.server_now) - Date.now();
    const position = tick.position ?? -1;

    if (tick.status === 'question' && tick.question && answeredPosition !== position) {
      answeredPosition = position;
      const startsIn = Date.parse(tick.question_started_at!) - offset - Date.now();
      const limitMs = tick.question.time_limit_seconds * 1000;
      const thinkMs = 400 + Math.random() * limitMs * 0.6;
      const option = Math.floor(Math.random() * tick.question.options.length);
      void sleep(startsIn + thinkMs).then(() =>
        metrics.time('submit_quiz_answer', () =>
          client.rpc('submit_quiz_answer', {
            p_session_id: sessionId,
            p_position: position,
            p_option: option,
          }),
        ),
      );
    }

    if (tick.status === 'reveal' && resultFor !== `${position}`) {
      resultFor = `${position}`;
      void sleep(Math.random() * 2000).then(() =>
        metrics.time('get_my_quiz_result', () =>
          client.rpc('get_my_quiz_result', { p_session_id: sessionId }),
        ),
      );
    }

    if (tick.status === 'leaderboard' && leaderboardFor !== position) {
      leaderboardFor = position;
      void sleep(Math.random() * 2000).then(() =>
        metrics.time('get_quiz_leaderboard', () =>
          client.rpc('get_quiz_leaderboard', { p_session_id: sessionId, p_limit: 5 }),
        ),
      );
    }

    const answered = tick.status === 'question' && answeredPosition === position;
    await sleep(jitter(answered ? pollMs * 2 : pollMs));
  }
}

async function host(client: SupabaseClient, sessionId: string, players: number, metrics: Metrics) {
  const hostState = () =>
    metrics.time('get_quiz_host_state', () =>
      client.rpc('get_quiz_host_state', { p_session_id: sessionId }),
    ) as Promise<Tick | null>;
  const advance = async (state: Tick) => {
    const next = (await metrics.time('advance_quiz_session', () =>
      client.rpc('advance_quiz_session', {
        p_session_id: sessionId,
        p_expected_status: state.status,
        p_expected_position: state.position,
      }),
    )) as Tick | null;
    if (!next) throw new Error('Host could not advance the quiz');
    console.log(
      `  host → ${next.status}${next.position === null ? '' : ` (question ${next.position + 1})`}`,
    );
    return next;
  };

  // Let everyone join.
  const joinDeadline = Date.now() + 15000;
  let state = (await hostState())!;
  while (Date.now() < joinDeadline) {
    state = (await hostState()) ?? state;
    if ((state as unknown as { participant_count: number }).participant_count >= players) break;
    await sleep(1000);
  }

  state = await advance(state);
  for (;;) {
    if (state.status === 'question') {
      // Advance when time is up or everyone has answered, like the website.
      for (;;) {
        await sleep(1000);
        const now = (await hostState()) ?? state;
        const offset = Date.parse(now.server_now) - Date.now();
        const remaining = Date.parse(state.question_ends_at!) - offset - Date.now();
        if (remaining < -1500 || (now.answered_count ?? 0) >= players) break;
      }
    } else {
      await sleep(4000);
    }
    state = await advance(state);
    if (state.status === 'ended') return;
  }
}

export async function runLoadTest(argv: string[] = process.argv.slice(2)): Promise<boolean> {
  const options = parseLoadTestArgs(argv);
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const jwtSecret = process.env.SUPABASE_JWT_SECRET;
  if (!url || !anonKey || !serviceKey || !jwtSecret) {
    throw new Error(
      'Set SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_JWT_SECRET.',
    );
  }
  if (isProductionUrl(url)) throw new Error('Refusing to load test production.');

  const { createClient } = await import('@supabase/supabase-js');
  const noSession = { persistSession: false, autoRefreshToken: false };
  const admin = createClient(url, serviceKey, { auth: noSession });
  const clientFor = (userId: string) =>
    createClient(url, anonKey, {
      auth: noSession,
      global: { headers: { Authorization: `Bearer ${mintJwt(jwtSecret, userId)}` } },
    });

  // Check-ins post to the real Google Form when that sync is on.
  const { data: formSync } = await admin
    .from('app_settings')
    .select('value')
    .eq('key', 'google_form_checkin_enabled')
    .maybeSingle();
  if (formSync?.value?.trim().toLowerCase() === 'true') {
    throw new Error('Google Form check-in sync is on here; the test would submit fake check-ins.');
  }

  const runId = crypto.randomBytes(3).toString('hex');
  const userIds: string[] = [];
  let eventId: string | null = null;
  const metrics = new Metrics();

  const createUser = async (name: string) => {
    const { data, error } = await admin.auth.admin.createUser({
      email: `loadtest-${runId}-${name}@example.test`,
      password: crypto.randomBytes(16).toString('hex'),
      email_confirm: true,
      user_metadata: { username: `lt${runId}${name}`, full_name: `Load Test ${name}` },
    });
    if (error) throw error;
    userIds.push(data.user.id);
    return data.user.id;
  };

  try {
    console.log(`Run ${runId}: creating ${options.players} players…`);
    const hostId = await createUser('host');
    {
      const { error } = await admin.from('profiles').update({ role: 'officer' }).eq('id', hostId);
      if (error) throw error;
    }
    const playerIds: string[] = [];
    for (let start = 0; start < options.players; start += 25) {
      const batch = Array.from(
        { length: Math.min(25, options.players - start) },
        (_, i) => `p${start + i}`,
      );
      playerIds.push(...(await Promise.all(batch.map(createUser))));
    }

    const now = Date.now();
    const { data: event, error: eventError } = await admin
      .from('events')
      .insert({
        title: `Load test GBM ${runId}`,
        type: 'gbm',
        starts_at: new Date(now - 10 * 60_000).toISOString(),
        ends_at: new Date(now + 2 * 3600_000).toISOString(),
        location_name: 'Load test',
        points_value: 0,
      })
      .select('id')
      .single();
    if (eventError) throw eventError;
    eventId = event.id as string;

    for (let start = 0; start < playerIds.length; start += 500) {
      const { error } = await admin.from('check_ins').insert(
        playerIds.slice(start, start + 500).map((user_id) => ({
          event_id: eventId,
          user_id,
          method: 'manual' as const,
        })),
      );
      if (error) throw error;
    }

    const hostClient = clientFor(hostId);
    const questions = Array.from({ length: options.questions }, (_, i) => ({
      prompt: `Load test question ${i + 1}`,
      options: ['A', 'B', 'C', 'D'],
      correct_option: i % 4,
      time_limit_seconds: options.timeLimitSeconds,
    }));
    {
      const { error } = await hostClient.rpc('save_quiz', {
        p_event_id: eventId,
        p_title: `Load test ${runId}`,
        p_questions: questions,
      });
      if (error) throw error;
    }
    const { data: started, error: startError } = await hostClient.rpc('start_quiz_session', {
      p_event_id: eventId,
    });
    if (startError) throw startError;
    const sessionId = (started as Tick).session_id;

    console.log(`Playing ${options.questions} questions with ${options.players} players…`);
    metrics.startedAt = Date.now();
    await Promise.all([
      host(hostClient, sessionId, options.players, metrics),
      ...playerIds.map((id) => playAsMember(clientFor(id), sessionId, metrics)),
    ]);
    await sleep(2500); // let the last result and leaderboard fetches finish

    metrics.print();

    const { count: answers } = await admin
      .from('quiz_answers')
      .select('*', { count: 'exact', head: true })
      .eq('session_id', sessionId);
    const expected = options.players * options.questions;
    const tickP95 = metrics.p95('get_quiz_tick');
    const failedSubmits = metrics.errorCount('submit_quiz_answer');

    console.log(`\nAnswers saved: ${answers}/${expected}`);
    console.log(`Failed submits: ${failedSubmits}`);
    console.log(`Tick p95: ${tickP95.toFixed(0)} ms (pass bar 500 ms)`);
    const passed = answers === expected && failedSubmits === 0 && tickP95 < 500;
    console.log(passed ? '\nPASS' : '\nFAIL');
    return passed;
  } finally {
    if (options.keep) {
      console.log(`Kept test data (run ${runId}).`);
    } else {
      console.log('Cleaning up…');
      if (eventId) {
        await admin.from('quiz_sessions').delete().eq('event_id', eventId);
        await admin.from('check_ins').delete().eq('event_id', eventId);
        await admin.from('events').delete().eq('id', eventId);
      }
      for (let start = 0; start < userIds.length; start += 25) {
        await Promise.all(
          userIds.slice(start, start + 25).map((id) => admin.auth.admin.deleteUser(id)),
        );
      }
    }
  }
}

const isMain =
  (typeof require !== 'undefined' && require.main === module) ||
  Boolean(process.argv[1] && process.argv[1].includes('quiz-load-test'));

if (isMain) {
  runLoadTest()
    .then((passed) => {
      if (!passed) process.exitCode = 1;
    })
    .catch((err) => {
      console.error('Load test failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
