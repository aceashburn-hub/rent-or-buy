// Writes the Claude explanation. Accepts numbers only, works the result out again itself, and stores nothing but a daily count.
import { DurableObject } from 'cloudflare:workers';
import Anthropic from '@anthropic-ai/sdk';
import { INPUTS, GROWTH, YEARS } from '../site/model.js';
import { facts, problem, prompt, SYSTEM } from '../site/explain.js';

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// Logs which step failed and the error code. Never the visitor's numbers, address or the text.
const failed = (step, detail) => console.error('explain failed: ' + step, detail);

// Returns clean numbers, or null if anything is missing, out of range or not a number.
export function clean(body) {
  const q = {}, own = {}, ok = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
  if (!body || typeof body.q !== 'object' || !body.q || !YEARS.includes(body.years)) return null;
  for (const k in INPUTS) { if (!ok(body.q[k], INPUTS[k][1], INPUTS[k][2])) return null; q[k] = body.q[k]; }
  for (const k in GROWTH.mid) if (body.own?.[k] !== undefined) { if (!ok(body.own[k], -0.1, 0.25)) return null; own[k] = body.own[k]; }
  return { q, own, years: body.years };
}

export async function handle(req, env, client, check = fetch) {
  const url = new URL(req.url);
  if (url.pathname !== '/rent-or-buy/api/explain') return reply(404, {});
  if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) return reply(403, {});
  if (!env.ANTHROPIC_API_KEY || !env.TURNSTILE_SECRET) return reply(503, { reason: 'off' }); // the page shows its own summary
  const raw = await req.text();
  if (raw.length > 5000) return reply(413, {});
  let body; try { body = JSON.parse(raw); } catch { return reply(400, {}); }
  const input = clean(body);
  if (!input) return reply(400, {});

  const ip = req.headers.get('cf-connecting-ip') || '';
  if (!(await env.PER_VISITOR.limit({ key: ip })).success) return reply(429, { reason: 'limit' });
  const form = new FormData(); form.set('secret', env.TURNSTILE_SECRET); form.set('response', String(body.token || '')); form.set('remoteip', ip);
  let human; try { human = await (await check('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })).json(); } catch (e) { failed('bot check unreachable', String(e?.name)); return reply(502, { reason: 'check' }); }
  if (!human.success || human.hostname !== url.hostname) { failed('bot check', JSON.stringify([human['error-codes'], human.hostname])); return reply(403, { reason: 'check' }); }
  const day = new Date().toISOString().slice(0, 10);
  if (!(await env.DAY.get(env.DAY.idFromName('site')).take(day, Number(env.DAILY_MAX)))) return reply(429, { reason: 'limit' });

  const f = facts(input.q, input.own, input.years);
  try {
    const m = await client.beta.messages.create({
      model: 'claude-opus-5-6', max_tokens: 4000, output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      system: SYSTEM, messages: [{ role: 'user', content: prompt(f) }]
    });
    if (m.stop_reason !== 'end_turn') { failed('Claude stopped', m.stop_reason); return reply(502, { reason: 'stopped' }); }
    const text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    const why = problem(text, f);
    if (why) failed('answer check', why);
    return why ? reply(502, { reason: 'checked' }) : reply(200, { text });
  } catch (e) {
    failed('Claude', e instanceof Anthropic.APIError ? `${e.status} ${e.error?.error?.type} ${String(e.error?.error?.message).slice(0, 200)}` : String(e?.name));
    if (e instanceof Anthropic.RateLimitError) return reply(429, { reason: 'limit' });
    if (e instanceof Anthropic.APIError) return reply(502, { reason: 'claude' });
    throw e;
  }
}

// One count for the whole site, so the daily maximum is exact.
export class DayCount extends DurableObject {
  async take(day, max) {
    const seen = (await this.ctx.storage.get('count')) || {}, n = seen.day === day ? seen.n : 0;
    if (n >= max) return false;
    await this.ctx.storage.put('count', { day, n: n + 1 }); return true;
  }
}

export default { fetch: (req, env) => handle(req, env, new Anthropic({ apiKey: env.ANTHROPIC_API_KEY || 'off', timeout: 30_000, maxRetries: 1 })) };
