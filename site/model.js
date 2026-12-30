// Rent versus buy math. Same method as the spreadsheet: both households start with the same cash
// and spend the same each month; whoever pays less invests the difference.
export const YEARS = [3, 5, 7, 10, 20];
export const GROWTH = {
  low: { infl: 0.02, app: 0.02, rg: 0.02, ig: 0.04, hg: 0.03 },
  mid: { infl: 0.025, app: 0.03, rg: 0.03, ig: 0.05, hg: 0.04 },
  high: { infl: 0.03, app: 0.04, rg: 0.04, ig: 0.06, hg: 0.05 }
};
// Every input: [suggested value, lowest, highest]. Rates are fractions.
export const INPUTS = {
  price: [450000, 1, 1e8], rent: [2400, 1, 1e6], hs: [1860, 100, 50000], rs: [1370, 100, 50000],
  down: [0.2, 0, 1], rate: [0.0721, 0, 0.3], term: [30, 1, 40], cc: [0.03, 0, 0.2], pts: [0, 0, 0.1], bmove: [0, 0, 1e7], pmi: [0.01, 0, 0.05],
  ptax: [0.011, 0, 0.1], ins: [2400, 0, 1e6], hoa: [0, 0, 1e5], maint: [0.005, 0, 0.1], big: [0.005, 0, 0.1], util: [0, 0, 1e5], sc: [0.06, 0, 0.2],
  dep: [1, 0, 12], rins: [20, 0, 1e5], rup: [0, 0, 1e6], ren: [0, 0, 1e5], park: [0, 0, 1e5],
  inv: [0.053, -0.05, 0.2], mrg: [0.22, 0, 0.5], single: [0, 0, 1], inc: [150000, 0, 1e8], osalt: [5000, 0, 1e7], oded: [0, 0, 1e7]
};
export const defaults = () => Object.fromEntries(Object.entries(INPUTS).map(([k, v]) => [k, v[0]]));

// Federal rules by year. Review each January.
const SALT = { 2027: [40804, 510050], 2028: [41212, 515151], 2029: [41624, 520302] };

export function run(q, g, horizon = 20) {
  const loan = q.price * (1 - q.down), n = q.term * 12, r = q.rate / 12;
  const pay = r ? loan * r * (1 + r) ** n / ((1 + r) ** n - 1) : loan / n;
  const k = (1 + q.inv * (1 - q.mrg)) ** (1 / 12), deposit = q.rent * q.dep;
  const cash = q.price * (q.down + q.cc) + loan * q.pts + q.bmove;
  let renter = cash - deposit - q.rup, buyer = 0, bal = loan;
  let ownSum = cash, rentSum = deposit + q.rup; // every payment, grown at the investment return
  const out = [];
  for (let y = 0; y < horizon; y++) {
    const f = (1 + g.infl) ** y, yr = 2027 + y, months = [];
    let b = bal, interest = 0, own12 = 0, rent12 = 0, pmi12 = 0;
    for (let m = 0; m < 12; m++) {
      const i = b * r, p = Math.min(b, pay - i);
      months.push([b, i, p]); interest += i; b -= p;
    }
    let [cap, start] = SALT[yr] || [10000, Infinity];
    if (q.inc > start) cap = Math.max(10000, cap - 0.3 * (q.inc - start));
    const tax = q.price * (1 + g.app) ** y * q.ptax;
    const itemized = interest * Math.min(1, 750000 / Math.max(1, bal)) + Math.min(cap, tax + q.osalt * f) + q.oded * f;
    const saving = Math.max(0, itemized - (q.single ? 16600 : 33200) * f) * q.mrg;
    for (let m = 0; m < 12; m++) {
      const [open, i, p] = months[m];
      let own = i + p + tax / 12 + q.ins * (1 + g.ig) ** y / 12 + q.hoa * (1 + g.hg) ** y + q.price * (q.maint + q.big) * f / 12 + q.util * f - saving / 12;
      if (q.down < 0.2 && open > 0.8 * q.price) { own += loan * q.pmi / 12; pmi12 += loan * q.pmi / 12; }
      let rent = q.rent * (1 + g.rg) ** y + (q.rins + q.park) * f;
      if (m === 0 && y) rent += q.ren * f;
      renter *= k; buyer *= k; ownSum = ownSum * k + own; rentSum = rentSum * k + rent;
      own12 += own; rent12 += rent;
      if (own > rent) renter += own - rent; else buyer += rent - own;
    }
    bal = b;
    const value = q.price * (1 + g.app) ** (y + 1), sell = value * q.sc;
    const gain = 0.15 * Math.max(0, value - sell - q.price - (q.single ? 250000 : 500000));
    const home = value - bal - sell - gain, N = 12 * (y + 1);
    const level = Math.abs(k - 1) < 1e-12 ? 1 / N : (k - 1) / (k ** N - 1);
    out.push({
      year: y + 1, buy: home + buyer, rent: renter + deposit, diff: home + buyer - renter - deposit,
      ownMonth: own12 / 12, rentMonth: rent12 / 12,
      // What leaves the bank account each month, averaged over the year. The tax saving comes later, with the tax return.
      ownCash: (own12 + saving) / 12, saving: saving / 12,
      parts: { loan: months.reduce((t, [, i, p]) => t + i + p, 0) / 12, tax: tax / 12, ins: q.ins * (1 + g.ig) ** y / 12, hoa: q.hoa * (1 + g.hg) ** y, upkeep: q.price * (q.maint + q.big) * f / 12, util: q.util * f, pmi: pmi12 / 12,
        rent: q.rent * (1 + g.rg) ** y, rins: q.rins * f, park: q.park * f, ren: y ? q.ren * f / 12 : 0 },
      buyFt: (ownSum - home) * level / q.hs, rentFt: (rentSum - deposit) * level / q.rs
    });
  }
  return { years: out, cash };
}

// All three growth outlooks. `own` holds growth rates the visitor changed. They become the middle case,
// and the slower and faster cases keep the same distance from it.
export function compare(q, own = {}) {
  const o = {};
  for (const name in GROWTH) { const g = { ...GROWTH[name] }; for (const k in own) g[k] += own[k] - GROWTH.mid[k]; o[name] = run(q, g); }
  const first = (r) => r.years.find((x) => x.diff > 0)?.year || 0, breakEven = first(o.mid);
  // The year renting goes back in front after buying first got ahead, or 0.
  const back = breakEven && o.mid.years.find((x) => x.year > breakEven && x.diff < 0)?.year || 0;
  const loan = q.price * (1 - q.down);
  const upfront = { down: q.price * q.down, closing: q.price * q.cc, points: loan * q.pts, moving: q.bmove, deposit: q.rent * q.dep, fees: q.rup };
  return { ...o, cash: o.mid.cash, upfront, breakEven, back, breakEvenLow: first(o.low), breakEvenHigh: first(o.high) };
}
