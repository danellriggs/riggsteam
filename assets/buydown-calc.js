// Pure calculation engine for the seller credit / buydown calculator.
// Full precision everywhere; rounding happens only for display.
(function (root) {
  function pmt(ratePct, years, principal) {
    if (!(principal > 0)) return 0;
    const n = years * 12, r = ratePct / 100 / 12;
    if (r <= 0) return principal / n;
    return principal * r / (1 - Math.pow(1 + r, -n));
  }

  // Seller concession limit as a fraction of price, or null when it can't be a single number.
  function concessionLimit(loanType, occupancy, downPct) {
    if (loanType === "Conventional") {
      if (occupancy === "Investment") return { pct: 0.02, label: "2% (Conventional investment property)" };
      if (downPct < 10) return { pct: 0.03, label: "3% (Conventional, less than 10% down)" };
      if (downPct < 25) return { pct: 0.06, label: "6% (Conventional, 10% to 24.99% down)" };
      return { pct: 0.09, label: "9% (Conventional, 25% or more down)" };
    }
    if (loanType === "FHA") return { pct: 0.06, label: "6% (FHA)" };
    if (loanType === "VA") return { pct: 0.04, label: "4% VA seller concession limit (separate from ordinary closing costs and normal discount points)", va: true };
    return { pct: null, label: "Varies by investor (Jumbo)" };
  }

  const TEMP = { "1-0": [1], "2-1": [2, 1], "3-2-1": [3, 2, 1] };

  function compute(inp) {
    const price = inp.price, dp = inp.downPct / 100, rate = inp.rate, term = inp.term;
    const credit = inp.credit;
    const ccOf = p => (inp.ccMode === "pct" ? p * inp.ccValue / 100 : inp.ccValue);
    const ptsPct = inp.startPointsPct / 100;
    const loan = price * (1 - dp), down = price * dp, cc = ccOf(price);
    const base = pmt(rate, term, loan);
    const startPts = loan * ptsPct;
    const lim = concessionLimit(inp.loanType, inp.occupancy, inp.downPct);
    const limitAmt = lim.pct != null ? lim.pct * price : null;

    const flags = []; // scenario-level warnings
    if ((inp.loanType === "FHA" || inp.loanType === "VA") && inp.occupancy !== "Primary")
      flags.push(`${inp.loanType} loans are for primary residences. This occupancy needs review with Danell.`);
    if (inp.loanType === "Jumbo") flags.push("Jumbo seller concession limits and buydown rules vary by investor. Review with Danell.");
    const occBad = (inp.loanType === "FHA" || inp.loanType === "VA") && inp.occupancy !== "Primary";

    // ---------- A. Price reduction
    const aPrice = Math.max(0, price - credit), aLoan = aPrice * (1 - dp), aDown = aPrice * dp;
    const aPay = pmt(rate, term, aLoan), aCC = ccOf(aPrice), aPts = aLoan * ptsPct;
    const A = {
      key: "price", name: "Price reduction",
      price: aPrice, loan: aLoan, rate, down: aDown,
      year1: aPay, after: aPay, save1: base - aPay, save3: (base - aPay) * 36,
      startPts: aPts, extraCost: 0, creditForCC: 0, appliedCC: 0, buyerCC: aCC,
      buyerPts: aPts, extraNeeded: 0, excess: 0,
      cash: aDown + aCC + aPts, sellerNet: aPrice, downDrop: down - aDown,
      review: [], schedule: [{ label: `Years 1 to ${term}`, rate, pay: aPay }],
    };
    if (occBad) A.review.push("Occupancy");
    if (credit > price) A.review.push("Price reduction is larger than the price");

    // ---------- B. Temporary buydown
    const steps = TEMP[inp.tempType] || TEMP["2-1"];
    let subsidy = 0; const sched = [];
    steps.forEach((s, i) => {
      const r = Math.max(0, rate - s), p = pmt(r, term, loan);
      subsidy += (base - p) * 12;
      sched.push({ label: `Year ${i + 1}`, rate: r, pay: p, save: base - p });
    });
    sched.push({ label: `Years ${steps.length + 1} to ${term}`, rate, pay: base, save: 0 });
    const bPtsCovered = Math.min(credit, startPts);
    const bAfterPts = credit - bPtsCovered;
    const bSubCovered = Math.min(bAfterPts, subsidy);
    const bExtra = subsidy - bSubCovered;
    const bForCC = bAfterPts - bSubCovered;
    const bApplied = Math.min(bForCC, cc);
    const B = {
      key: "temp", name: `Temporary ${inp.tempType} buydown`,
      price, loan, rate, down,
      year1: sched[0].pay, after: base, save1: base - sched[0].pay, save3: subsidy,
      startPts, extraCost: subsidy, creditForCC: bForCC, appliedCC: bApplied, buyerCC: cc - bApplied,
      buyerPts: startPts - bPtsCovered, extraNeeded: bExtra, excess: bForCC - bApplied,
      cash: down + (cc - bApplied) + (startPts - bPtsCovered) + bExtra, sellerNet: price - credit,
      review: [], schedule: sched, steps: steps.length,
    };
    if (bExtra > 0.005) B.review.push("Needs extra funds for the buydown");
    if (occBad) B.review.push("Occupancy");
    if (inp.occupancy === "Investment") B.review.push("Temporary buydowns generally aren't available on investment properties");
    if (inp.loanType === "Jumbo") B.review.push("Jumbo rules vary by investor");
    if (limitAmt != null && credit > limitAmt + 0.005) B.review.push("Credit is above the program limit");
    if (lim.va && subsidy > 0) {
      B.review.push("VA: temporary buydown funds may count toward the 4% concession limit");
    }

    // ---------- C. Permanent buydown
    const cPtsCovered = Math.min(credit, startPts);
    const budget = Math.max(0, credit - startPts);
    const ratePerPoint = inp.ratePerPoint; // % rate drop per 1 point
    let cut = 0, cCost = 0;
    if (budget > 0 && ratePerPoint > 0 && loan > 0) {
      const costPerStep = loan * (0.125 / ratePerPoint) / 100;
      const raw = (budget / loan * 100) * ratePerPoint;
      let n = Math.round(raw / 0.125);
      n = Math.min(n, Math.floor(rate / 0.125 + 1e-9));
      while (n > 0 && n * costPerStep > budget + 0.005) n--;
      cut = n * 0.125; cCost = n * costPerStep;
    }
    const cRate = Math.max(0, rate - cut), cPay = pmt(cRate, term, loan);
    const cForCC = budget - cCost, cApplied = Math.min(cForCC, cc);
    const C = {
      key: "perm", name: "Permanent buydown",
      price, loan, rate: cRate, down,
      year1: cPay, after: cPay, save1: base - cPay, save3: (base - cPay) * 36,
      startPts, extraCost: cCost, creditForCC: cForCC, appliedCC: cApplied, buyerCC: cc - cApplied,
      buyerPts: startPts - cPtsCovered, extraNeeded: 0, excess: cForCC - cApplied,
      cash: down + (cc - cApplied) + (startPts - cPtsCovered), sellerNet: price - credit,
      cut, review: [], schedule: [{ label: `Years 1 to ${term}`, rate: cRate, pay: cPay }],
    };
    if (cut > 0.75 + 1e-9) C.review.push("Large rate reduction: lender pricing review needed");
    if (occBad) C.review.push("Occupancy");
    if (inp.loanType === "Jumbo") C.review.push("Jumbo rules vary by investor");
    if (limitAmt != null && credit > limitAmt + 0.005) C.review.push("Credit is above the program limit");
    if (lim.va && cCost > 0) C.review.push("VA: confirm additional discount points are treated as normal points");

    const opts = [A, B, C];

    // ---------- Recommendations (only options with no review items or extra funds)
    const ok = opts.filter(o => o.review.length === 0 && o.extraNeeded <= 0.005);
    const pick = (fn, better) => {
      if (!ok.length) return [];
      let best = ok[0];
      ok.forEach(o => { if (better(fn(o), fn(best))) best = o; });
      return ok.filter(o => Math.abs(fn(o) - fn(best)) < 1); // ties within $1
    };
    const rec = {
      year1: pick(o => o.year1, (a, b) => a < b - 1),
      three: pick(o => o.save3, (a, b) => a > b + 1),
      cash: pick(o => o.cash, (a, b) => a < b - 1),
      anyEligible: ok.length > 0,
    };

    const limitInfo = {
      label: lim.label, pct: lim.pct, amount: limitAmt,
      excess: limitAmt != null ? Math.max(0, credit - limitAmt) : 0, va: !!lim.va,
    };
    if (limitAmt != null && credit > limitAmt + 0.005)
      flags.push(`The seller credit is above the ${lim.label} limit by ${Math.round(credit - limitAmt).toLocaleString("en-US", {style:"currency",currency:"USD",maximumFractionDigits:0})}.`);

    return { base, loan, down, cc, startPts, opts, rec, limit: limitInfo, flags, subsidy };
  }

  const api = { pmt, compute, concessionLimit, TEMP };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BuydownCalc = api;
})(this);
