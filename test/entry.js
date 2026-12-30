// The real server code with stand-ins for Claude and the bot check. A price of $1,000 makes Claude refuse, $2,000 makes it give advice.
import { handle } from '../worker/index.js';
import { facts, standard } from '../site/explain.js';
export { DayCount } from '../worker/index.js';
const create = async (a) => {
  const F = JSON.parse(a.messages[0].content.split('\n').slice(1).join('\n')), text = standard(F);
  return { stop_reason: F.home_price === '$1,000' ? 'refusal' : 'end_turn', content: [{ type: 'text', text: F.home_price === '$2,000' ? text + ' You should buy.' : text }] };
};
const check = async (_, o) => {
  const t = o.body.get('response');
  if (t === 'down') throw new Error('bot check is down');
  return Response.json({ success: t === 'good' || t === 'elsewhere', hostname: t === 'elsewhere' ? 'evil.example' : 'localhost' });
};
export default { fetch: (r, e) => handle(r, { ...e, DAILY_MAX: r.headers.get('x-test-max') || e.DAILY_MAX, ANTHROPIC_API_KEY: r.headers.get('x-test-off') ? '' : e.ANTHROPIC_API_KEY }, { beta: { messages: { create } } }, check) };
