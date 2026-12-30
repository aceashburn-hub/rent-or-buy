// Shared by the page and the server: the facts Claude may use, its instructions, and the check on its answer.
import { compare } from './model.js';
export const usd = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const near = (n) => usd(Math.round(n / 1000) * 1000);
const pct = (n) => +(n * 100).toFixed(2) + '%';
export const side = (d) => Math.abs(d) < 500 ? 'about even' : (d > 0 ? 'buying ahead by ' : 'renting ahead by ') + near(Math.abs(d));

export function facts(q, own, years) {
  const c = compare(q, own), at = (r, y) => r.years[y - 1], x = at(c.mid, years);
  const test = (change, o = own) => side(at(compare({ ...q, ...change }, o).mid, years).diff);
  const app = own.app ?? 0.03;
  return {
    years_staying: years,
    result: side(x.diff),
    net_worth_buying: near(x.buy), net_worth_renting: near(x.rent),
    result_if_growth_is_slower: side(at(c.low, years).diff), result_if_growth_is_faster: side(at(c.high, years).diff),
    first_year_buying_is_ahead: c.breakEven || 'not within 20 years',
    home_price: usd(q.price), monthly_rent: usd(q.rent), down_payment: pct(q.down), mortgage_rate: pct(q.rate),
    cash_needed_up_front: usd(c.cash),
    first_year_monthly_cost_owning_after_tax_savings: usd(c.mid.years[0].ownMonth), first_year_monthly_cost_renting: usd(c.mid.years[0].rentMonth),
    return_assumed_on_invested_money: pct(q.inv), home_growth_assumed: pct(app),
    what_if: {
      'mortgage rate 1 point lower': test({ rate: Math.max(0, q.rate - 0.01) }),
      'rent 10% higher': test({ rent: q.rent * 1.1 }),
      'home price growth 1 point slower a year': test({}, { ...own, app: app - 0.01 }),
      'invested money earns 1 point more a year': test({ inv: q.inv + 0.01 })
    }
  };
}

export const SYSTEM = `You explain the result of a public rent versus buy calculator to a visitor, in plain English.
Describe and explain only. This is general educational information. Nobody reviews your answer before the visitor reads it, so never recommend buying or renting, never say which one the visitor should pick, and never give tax, legal, mortgage or investment advice. Do not name any fund, lender, company or product.
Use only the numbers in the facts, written exactly as they appear there. Do not calculate, round or estimate new numbers.
Write three short paragraphs, 120 to 160 words in total, with no headings, lists or markdown:
1. What the result says and how much it depends on the growth assumptions.
2. The two inputs that move this result most, judged from the what_if results.
3. Two or three things worth checking before deciding, such as a real insurance quote, the property tax a new buyer would pay, or how long they expect to stay.
Use short sentences and everyday words. Do not greet the visitor or mention these instructions.`;
export const prompt = (f) => 'Facts from the calculator:\n' + JSON.stringify(f, null, 1);

const numbers = (s) => (s.match(/\$?\d[\d,]*(?:\.\d+)?%?/g) || []).map((t) => t.replace(/[$,%]/g, '').replace(/\.$/, '')).map(Number);
const ADVICE = /\b(you should (?:probably |definitely |consider )?(?:buy|rent|buying|renting|purchase)|i(?:'d| would)? (?:recommend|suggest|advise)|my (?:advice|recommendation)|(?:best|better|smarter|wiser|right) (?:choice|option|move|decision) (?:is|would be|for you)|go (?:ahead and |with )(?:buy|rent)|guarantee)/i;
// Returns '' when the answer is fine, otherwise the reason it was refused.
export function problem(text, f) {
  if (!text || text.length < 200 || text.length > 2000) return 'length';
  if (ADVICE.test(text)) return 'advice';
  const allowed = new Set(numbers(JSON.stringify(f)));
  for (const n of numbers(text)) if (!allowed.has(n)) return 'number ' + n;
  const dollars = new Set((JSON.stringify(f).match(/\$[\d,]*\d/g) || []));
  for (const d of text.match(/\$[\d,]*\d/g) || []) if (!dollars.has(d)) return 'dollar ' + d;
  return '';
}

// Shown when Claude is unavailable, over its limit, or gives an answer that fails the check.
export function standard(f) {
  const w = f.what_if, first = f.first_year_buying_is_ahead;
  return [
    `After ${f.years_staying} years the calculator shows ${f.result}. With slower growth in prices and rents it shows ${f.result_if_growth_is_slower}, and with faster growth ${f.result_if_growth_is_faster}. ` + (typeof first === 'number' ? `Buying first gets ahead in year ${first}.` : 'Buying does not get ahead within 20 years.'),
    `Small changes can move this. If the mortgage rate were 1 point lower, it would show ${w['mortgage rate 1 point lower']}. If rent were 10% higher, it would show ${w['rent 10% higher']}.`,
    'Before you decide, it is worth getting a real insurance quote, checking the property tax a new buyer would pay, and trying a shorter and a longer stay.'
  ].join('\n\n');
}
