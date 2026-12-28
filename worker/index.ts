import { DurableObject } from 'cloudflare:workers';
import { EPOCH_DATE, addDays, utcDateString } from '../src/engine/prng';
import { RANGES, metricsPage } from './page';
import { readMessage, summarise, toCsv } from './tally';
import type { Row } from './tally';

/** Holds every total. There is one, named "all". */
export class Metrics extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Without a rowid each count costs one written row, which is what the free plan limits.
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS totals (day TEXT, name TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, name)) WITHOUT ROWID');
  }

  add(day: string, names: string[]): void {
    for (const name of names) {
      this.ctx.storage.sql.exec('INSERT INTO totals VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', day, name);
    }
  }

  since(day: string): Row[] {
    return this.ctx.storage.sql.exec<Row & Record<string, SqlStorageValue>>('SELECT day, name, n FROM totals WHERE day >= ?', day).toArray();
  }
}

const BOTS = /bot|crawl|spider|headless|lighthouse|preview/i;
const MAX_BODY = 1000;

async function sameText(a: string, b: string): Promise<boolean> {
  const digest = (s: string): Promise<ArrayBuffer> => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

/** Checks the password from the browser's sign-in box. The user name can be anything. */
async function signedIn(request: Request, key: string): Promise<boolean> {
  const [scheme, value] = (request.headers.get('Authorization') ?? '').split(' ');
  if (scheme !== 'Basic' || !value) return false;
  try {
    const pair = new TextDecoder().decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0)));
    return await sameText(pair.slice(pair.indexOf(':') + 1), key);
  } catch {
    return false;
  }
}

const PRIVATE = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    const store = ctx.exports.Metrics.getByName('all');
    const today = utcDateString();

    if (url.pathname === '/api/count') {
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
      const site = request.headers.get('Sec-Fetch-Site');
      if (site && site !== 'same-origin') return new Response(null, { status: 403 });
      if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return new Response(null, { status: 413 });
      const message = readMessage(await request.text(), today);
      if (!message) return new Response(null, { status: 400 });
      if (!BOTS.test(request.headers.get('User-Agent') ?? 'bot')) await store.add(message.day, message.names);
      return new Response(null, { status: 204 });
    }

    if (url.pathname === '/metrics' || url.pathname === '/metrics.csv') {
      if (!env.METRICS_KEY) return new Response('Counting is on. To see the numbers, add a secret named METRICS_KEY to this Worker.', { status: 503, headers: PRIVATE });
      if (!(await signedIn(request, env.METRICS_KEY))) {
        return new Response('Sign in to see the metrics.', { status: 401, headers: { ...PRIVATE, 'WWW-Authenticate': 'Basic realm="Quarter metrics", charset="UTF-8"' } });
      }
      if (url.pathname === '/metrics.csv') {
        const days = summarise(await store.since(EPOCH_DATE), EPOCH_DATE, today);
        return new Response(toCsv(days), {
          headers: { ...PRIVATE, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="quarter-metrics-${today}.csv"` },
        });
      }
      const range = RANGES.find((r) => String(r) === url.searchParams.get('days')) ?? 30;
      const start = addDays(today, 1 - range);
      const first = start > EPOCH_DATE ? start : EPOCH_DATE;
      return new Response(metricsPage(summarise(await store.since(first), first, today), range), {
        headers: { ...PRIVATE, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'" },
      });
    }

    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
