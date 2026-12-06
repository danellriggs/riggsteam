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
