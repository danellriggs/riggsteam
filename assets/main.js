// Menu
const menuBtn = document.querySelector(".menu-btn");
const nav = document.getElementById("mainnav");
if (menuBtn) menuBtn.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", open);
});
document.querySelectorAll(".ddbtn").forEach(b => b.addEventListener("click", e => {
  const dd = b.parentElement, was = dd.classList.contains("open");
  document.querySelectorAll(".dd.open").forEach(x => x.classList.remove("open"));
  if (!was) dd.classList.add("open");
  b.setAttribute("aria-expanded", !was);
  e.stopPropagation();
}));
document.addEventListener("click", () => document.querySelectorAll(".dd.open").forEach(x => x.classList.remove("open")));

// Calculators
const $ = (s, r = document) => r.querySelector(s);
const num = el => parseFloat(el && el.value) || 0;
const money = n => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pmt = (rate, years, principal) => {
  const r = rate / 100 / 12, n = years * 12;
  return r === 0 ? principal / n : principal * r / (1 - Math.pow(1 + r, -n));
};

const pay = $("#payment");
if (pay) {
  const f = k => $(`[data-c="${k}"]`, pay);
  const run = () => {
    const price = num(f("price")), down = num(f("down")), rate = num(f("rate"));
    const out = $('[data-out="payment"]', pay);
    if (!price || !rate) { out.textContent = "Add a home price and a rate to see an estimate."; return; }
    const loan = price * (1 - down / 100);
    const pi = pmt(rate, num(f("term")) || 30, loan);
    const total = pi + num(f("tax")) / 12 + num(f("ins")) / 12 + num(f("hoa"));
    out.innerHTML = `<strong>${money(total)}/mo</strong>Principal & interest ${money(pi)} · Loan amount ${money(loan)}`;
  };
  pay.addEventListener("input", run);
}

const aff = $("#afford");
if (aff) {
  const f = k => $(`[data-a="${k}"]`, aff);
  const run = () => {
    const inc = num(f("income")), rate = num(f("rate")), out = $('[data-out="afford"]', aff);
    if (!inc || !rate) { out.textContent = "Add your income and a rate to see an estimate."; return; }
    const maxPay = inc * 0.43 - num(f("debts")) - num(f("tih"));
    if (maxPay <= 0) { out.textContent = "Based on these numbers, let's talk through options together."; return; }
    const r = rate / 100 / 12, n = 360;
    const loan = r === 0 ? maxPay * n : maxPay * (1 - Math.pow(1 + r, -n)) / r;
    out.innerHTML = `<strong>About ${money(loan + num(f("down")))}</strong>Estimated price range with a loan around ${money(loan)} and a principal & interest payment near ${money(maxPay)}/mo`;
  };
  aff.addEventListener("input", run);
}

const debt = $("#debt");
if (debt) {
  const list = $('[data-d="list"]', debt);
  const addRow = () => {
    const row = document.createElement("div");
    row.className = "debt-row";
    row.innerHTML = `<input placeholder="Debt (e.g. Visa)" aria-label="Debt name"><input type="number" placeholder="Balance" aria-label="Balance" data-bal><input type="number" placeholder="Monthly pmt" aria-label="Monthly payment" data-pay><button type="button" aria-label="Remove">×</button>`;
    row.querySelector("button").onclick = () => { row.remove(); run(); };
    list.appendChild(row);
  };
  const run = () => {
    let bal = 0, cur = 0;
    list.querySelectorAll(".debt-row").forEach(r => { bal += num(r.querySelector("[data-bal]")); cur += num(r.querySelector("[data-pay]")); });
    const rate = num($('[data-d="rate"]', debt)), term = num($('[data-d="term"]', debt)), out = $('[data-out="debt"]', debt);
    if (!bal || !rate || !term) { out.textContent = "Add your debts, a rate and a term to compare."; return; }
    const np = pmt(rate, term, bal), diff = cur - np, totalNew = np * term * 12;
    out.innerHTML = `<strong>${money(np)}/mo</strong>Today: ${money(cur)}/mo on ${money(bal)} in balances. ${diff > 0 ? "About " + money(diff) + " less each month." : "Not lower each month with these numbers."} Total paid on the new loan over ${term} years: ${money(totalNew)}.`;
  };
  $('[data-d="add"]', debt).onclick = () => addRow();
  addRow(); addRow();
  debt.addEventListener("input", run);
}

// ---- more calculators
const val = (box, attr, k) => num(box.querySelector(`[${attr}="${k}"]`));
const setOut = (box, k, h) => { box.querySelector(`[data-out="${k}"]`).innerHTML = h; };
const calc = (id, fn) => { const box = document.getElementById(id); if (box) { box.addEventListener("input", () => fn(box)); box.addEventListener("change", () => fn(box)); } };

calc("rentown", box => {
  const v = k => val(box, "data-r", k);
  const rent = v("rent"), price = v("price"), rate = v("rate"), yrs = v("years") || 5;
  if (!rent || !price || !rate) return setOut(box, "rentown", "Fill in rent, price and a rate to compare.");
  const loan = price * (1 - v("down") / 100), p = pmt(rate, 30, loan), own = p + v("tih");
  const r = rate / 100 / 12, n = yrs * 12;
  const bal = r === 0 ? loan - p * n : loan * Math.pow(1 + r, n) - p * (Math.pow(1 + r, n) - 1) / r;
  const value = price * Math.pow(1 + v("appr") / 100, yrs);
  setOut(box, "rentown", `<strong>${money(own)}/mo to own</strong>vs. ${money(rent)}/mo rent today. After ${yrs} years: estimated equity about ${money(value - bal)} (home value ${money(value)} minus loan balance ${money(bal)}). Rent paid: ${money(rent * n)}.`);
});

calc("refi", box => {
  const v = k => val(box, "data-f", k);
  const cur = v("cur"), loan = v("loan"), rate = v("rate");
  if (!cur || !loan || !rate) return setOut(box, "refi", "Fill in your payment, new loan and a rate.");
  const np = pmt(rate, v("term") || 30, loan), save = cur - np, cost = v("cost");
  if (save <= 0) return setOut(box, "refi", `<strong>${money(np)}/mo</strong>That's not lower than today's payment with these numbers.`);
  setOut(box, "refi", `<strong>Save about ${money(save)}/mo</strong>New payment ${money(np)}. You'd break even on ${money(cost)} in costs in about ${Math.ceil(cost / save)} months.`);
});

calc("payoff", box => {
  const v = k => val(box, "data-p", k);
  const bal = v("bal"), rate = v("rate"), yrs = v("years"), extra = v("extra");
  if (!bal || !rate || !yrs) return setOut(box, "payoff", "Fill in your balance, rate and years left.");
  const r = rate / 100 / 12, base = pmt(rate, yrs, bal);
  let b = bal, m = 0, int = 0;
  while (b > 0.01 && m < 1200) { const i = b * r; int += i; b = b + i - (base + extra); m++; }
  const baseInt = base * yrs * 12 - bal;
  setOut(box, "payoff", `<strong>Paid off ${Math.max(0, yrs * 12 - m)} months sooner</strong>About ${money(Math.max(0, baseInt - int))} less in interest. Payment ${money(base)} + ${money(extra)} extra.`);
});

calc("dscr", box => {
  const v = k => val(box, "data-d2", k);
  const rent = v("rent"), price = v("price"), rate = v("rate");
  if (!rent || !price || !rate) return setOut(box, "dscr", "Fill in rent, price and a rate.");
  const piti = pmt(rate, 30, price * (1 - v("down") / 100)) + v("tih"), ratio = rent / piti;
  setOut(box, "dscr", `<strong>DSCR ${ratio.toFixed(2)}</strong>Rent ${money(rent)} vs. full payment ${money(piti)}/mo. ${ratio >= 1 ? "The rent covers the payment." : "The rent doesn't fully cover the payment. Some programs still allow this. Let's talk."}`);
});

calc("bankstmt", box => {
  const v = k => val(box, "data-b", k);
  const dep = v("dep"), months = +box.querySelector('[data-b="months"]').value, type = box.querySelector('[data-b="type"]').value;
  if (!dep) return setOut(box, "bankstmt", "Add your total eligible deposits.");
  const exp = type === "business" ? (v("exp") || 50) : 0, inc = dep / months * (1 - exp / 100);
  setOut(box, "bankstmt", `<strong>About ${money(inc)}/mo</strong>Estimated qualifying income from ${months} months of ${type} deposits${exp ? ` with a ${exp}% expense factor` : ""}.`);
});

calc("assets", box => {
  const v = k => val(box, "data-a2", k);
  const a = v("assets"), m = v("months") || 240;
  if (!a) return setOut(box, "assets", "Add your eligible assets.");
  const inc = a / m + v("other");
  setOut(box, "assets", `<strong>About ${money(inc)}/mo</strong>${money(a)} over ${m} months${v("other") ? " plus your other income" : ""}.`);
});

calc("cashclose", box => {
  const v = k => val(box, "data-c2", k);
  const price = v("price");
  if (!price) return setOut(box, "cashclose", "Add a home price.");
  const down = price * v("down") / 100, cc = v("cc"), credit = Math.min(v("credit"), cc), total = down + cc - credit - v("em");
  setOut(box, "cashclose", `<strong>About ${money(Math.max(0, total))}</strong>Down payment ${money(down)} + closing costs ${money(cc)}${credit ? ` minus seller credit ${money(credit)}` : ""}${v("em") ? ` minus earnest money ${money(v("em"))}` : ""}.`);
});
