(function () {
  const C = window.BuydownCalc;
  const TEXT_TO = "+19284580507";
  const $ = id => document.getElementById(id);
  const money = (n, d = 0) => (n < 0 ? "-" : "") + Math.abs(n).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = n => (Math.round(n * 1000) / 1000).toFixed(3).replace(/0$/, "") + "%";
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------------- live rates
  const SAMPLE = { fixed30: 6.5, fixed15: 5.75, fha30: 6.25, va30: 6.25, jumbo30: 6.75 }; // example only, never shown as live
  const CHIPS = [
    { key: "fixed30", label: "30-yr fixed", type: "Conventional", term: 30 },
    { key: "fixed15", label: "15-yr fixed", type: "Conventional", term: 15 },
    { key: "fha30", label: "30-yr FHA", type: "FHA", term: 30 },
    { key: "va30", label: "30-yr VA", type: "VA", term: 30 },
    { key: "jumbo30", label: "30-yr Jumbo", type: "Jumbo", term: 30 },
  ];
  let feed = { live: false, rates: SAMPLE, updated: null };
  let manualRate = false;

  function matchingChip() {
    const t = $("loanType").value, term = +$("term").value;
    return CHIPS.find(c => c.type === t && c.term === term) || null;
  }

  function renderChips() {
    const m = matchingChip();
    $("chips").innerHTML = CHIPS.map(c => {
      const v = feed.rates[c.key];
      const usable = m && m.key === c.key;
      return `<button type="button" class="chip-rate${usable ? " match" : ""}" data-key="${c.key}" ${usable ? "" : 'aria-disabled="true"'} title="${usable ? "Use this rate" : "Doesn't match the loan type and term selected"}">${esc(c.label)} <strong>${v != null ? v.toFixed(2) + "%" : "n/a"}</strong>${feed.live ? "" : " <em>example</em>"}</button>`;
    }).join("");
    $("rateStatus").textContent = feed.live
      ? `Live from Mortgage News Daily, updated ${feed.updated}.`
      : "Live rates are unavailable right now. Showing example rates (not live). Enter your rate manually.";
    $("rateStatus").className = feed.live ? "rate-status live" : "rate-status sample";
    $("rateNote").textContent = m ? "" : "Mortgage News Daily doesn't publish an index for this loan type and term. Please enter a rate manually.";
  }

  function autoRate() {
    if (manualRate) return;
    const m = matchingChip();
    if (feed.live && m && feed.rates[m.key] != null) $("rate").value = feed.rates[m.key];
    else $("rate").value = "";
  }

  async function loadRates() {
    const debug = new URLSearchParams(location.search).has("debug");
    try {
      const r = await fetch("/.netlify/functions/mnd-rates" + (debug ? "?debug=1" : ""), { cache: "no-store" });
      const j = await r.json();
      if (j.live && j.rates) feed = { live: true, rates: j.rates, updated: j.updated };
      if (debug) {
        const box = $("debug"); box.hidden = false;
        box.textContent = JSON.stringify(j, null, 2); // text only, never HTML
      }
    } catch (e) {
      if (debug) { const box = $("debug"); box.hidden = false; box.textContent = "Fetch failed: " + e; }
    }
    renderChips(); autoRate(); run();
  }

  // ---------------- inputs
  function num(id) { const v = $(id).value.trim(); return v === "" ? null : parseFloat(v); }

  function read() {
    return {
      price: num("price"), downPct: num("down"), rate: num("rate"), term: +$("term").value,
      loanType: $("loanType").value, occupancy: $("occupancy").value,
      ccMode: document.querySelector('input[name="ccMode"]:checked').value, ccValue: num("cc"),
      credit: num("credit"), tempType: document.querySelector('input[name="temp"]:checked').value,
      startPointsPct: num("startPts") ?? 0, ratePerPoint: num("perPoint") ?? 0.25,
    };
  }

  function validate(i) {
    const e = [];
    if (i.price == null) e.push("Enter the sales price.");
    else if (i.price <= 0) e.push("Sales price must be more than $0.");
    if (i.downPct == null || i.downPct < 0 || i.downPct >= 100) e.push("Down payment must be between 0% and 99.99%.");
    if (i.rate == null) e.push("Enter or choose a note rate.");
    else if (i.rate <= 0 || i.rate > 20) e.push("Note rate should be between 0% and 20%.");
    if (i.ccValue == null || i.ccValue < 0) e.push("Enter estimated closing costs and prepaids (or leave the $20,000 default).");
    if (i.credit == null) e.push("Enter a seller credit amount ($0 is okay).");
    else if (i.credit < 0) e.push("Seller credit can't be negative.");
    if (i.startPointsPct < 0 || i.startPointsPct > 5) e.push("Starting-rate points should be between 0% and 5%.");
    if (i.ratePerPoint <= 0 || i.ratePerPoint > 1) e.push("Rate drop per point should be between 0.01 and 1.");
    return e;
  }

  // ---------------- render
  let last = null;

  function run() {
    const i = read();
    $("ptsLabel").textContent = `Starting-rate points cost (${(i.startPointsPct || 0)}% already assumed)`;
    syncSlider(i);
    const errs = validate(i);
    const out = $("results");
    if (errs.length) {
      out.hidden = true; last = null;
      $("errors").innerHTML = errs.map(e => `<li>${esc(e)}</li>`).join("");
      $("errors").hidden = false;
      return;
    }
    $("errors").hidden = true; out.hidden = false;
    const r = C.compute(i);
    last = { i, r };
    renderRecs(i, r); renderCards(i, r); renderTable(i, r); renderSchedule(i, r); renderWarnings(i, r); renderPrintHead(i);
  }

  function names(list) { return list.map(o => o.name).join(" and "); }

  function renderRecs(i, r) {
    const R = r.rec, box = $("recs");
    if (!R.anyEligible) {
      box.innerHTML = `<p class="rec-none">None of these three options works cleanly with these numbers. Some need extra funds or a pricing or eligibility review. Let's review this scenario together: text or call Danell at 928.458.0507.</p>`;
      return;
    }
    const y1 = R.year1, y1Temp = y1.some(o => o.key === "temp");
    const items = [
      ["Lowest monthly payment in year 1", y1.length > 1 ? `Tie: ${names(y1)}` : names(y1),
        y1.length ? `${money(y1[0].year1)}/mo principal and interest in year 1.` + (y1Temp ? ` With the temporary buydown, the payment rises each year until it reaches ${money(r.base)}/mo in year ${(C.TEMP[i.tempType] || []).length + 1}.` : "") : ""],
      ["Lowest payments over 3 years", R.three.length > 1 ? `Tie: ${names(R.three)}` : names(R.three),
        R.three.length ? (R.three[0].save3 < 1 ? "No payment savings over 36 months with these numbers." : `About ${money(R.three[0].save3)} less in principal and interest payments over the first 36 months.`) : ""],
      ["Least cash needed at closing", R.cash.length > 1 ? `Tie: ${names(R.cash)}` : names(R.cash),
        R.cash.length ? `About ${money(R.cash[0].cash)} total for down payment, remaining closing costs and points.` : ""],
    ];
    box.innerHTML = `<div class="rec-grid">${items.map(([t, w, d]) => `<div class="rec"><p class="rec-q">${t}</p><p class="rec-a">${esc(w || "Review with Danell")}</p><p>${esc(d)}</p></div>`).join("")}</div>
      <p class="fine">These compare the three options shown. Using the seller credit only for closing costs could need even less cash than these buydown options. Options that need extra funds or a pricing or eligibility review are left out of the recommendations.</p>`;
  }

  function renderCards(i, r) {
    $("cards").innerHTML = r.opts.map(o => `
      <div class="opt card${o.review.length || o.extraNeeded > 0.005 ? " flagged" : ""}">
        <h3>${esc(o.name)}</h3>
        <p class="big">${money(o.year1)}<span>/mo year 1</span></p>
        <ul>
          <li>Saves ${money(o.save1)}/mo in year 1</li>
          <li>3-year payment savings: ${money(o.save3)}</li>
          ${o.key === "price" ? `<li>New price ${money(o.price)}, new loan ${money(o.loan)}</li><li>Down payment drops by ${money(o.downDrop)} (separate from payment savings)</li>` : ""}
          ${o.key === "temp" ? `<li>Note rate stays ${pct(i.rate)}. Payment rises to ${money(o.after)}/mo after the buydown ends.</li><li>Buydown cost ${money(o.extraCost)}</li>` : ""}
          ${o.key === "perm" ? `<li>Estimated rate ${pct(o.rate)} (${pct(o.cut)} lower)</li><li>Additional points cost ${money(o.extraCost)}</li>` : ""}
          <li>Cash needed at closing: ${money(o.cash)}</li>
        </ul>
        ${o.extraNeeded > 0.005 ? `<p class="warn">Needs ${money(o.extraNeeded)} more to fund the buydown.</p>` : ""}
        ${o.review.filter(x => !x.startsWith("Needs extra")).map(x => `<p class="warn">Review: ${esc(x)}</p>`).join("")}
      </div>`).join("");
  }

  function renderTable(i, r) {
    const [A, B, D] = r.opts;
    const rows = [
      ["Sales price", o => money(o.price)],
      ["Loan amount", o => money(o.loan)],
      ["Note rate", o => o.key === "temp" ? `${pct(i.rate)} (starts at ${pct(o.schedule[0].rate)})` : pct(o.rate)],
      ["First-year monthly payment", o => money(o.year1)],
      ["Monthly payment after temporary relief ends", o => money(o.after)],
      ["First-year monthly savings", o => money(o.save1)],
      ["3-year payment savings", o => money(o.save3)],
      ["Down payment", o => money(o.down)],
      ["Starting-rate points cost", o => money(o.startPts)],
      ["Additional buydown cost", o => money(o.extraCost)],
      ["Credit available for closing costs", o => money(o.creditForCC)],
      ["Credit applied to closing costs", o => money(o.appliedCC)],
      ["Buyer-paid closing costs remaining", o => money(o.buyerCC)],
      ["Buyer-paid starting points", o => money(o.buyerPts)],
      ["Points or subsidy funding shortfall", o => money(o.extraNeeded)],
      ["Estimated total cash needed at closing", o => money(o.cash)],
      ["Unusable excess credit (not cash back)", o => money(o.excess)],
      ["Sales price minus proposed concession", o => money(o.sellerNet)],
    ];
    $("table").innerHTML = `<thead><tr><th>Item</th>${r.opts.map(o => `<th>${esc(o.name)}</th>`).join("")}</tr></thead><tbody>` +
      rows.map(([l, f]) => `<tr><th scope="row">${l}</th>${r.opts.map(o => `<td>${f(o)}</td>`).join("")}</tr>`).join("") + "</tbody>";
  }

  function renderSchedule(i, r) {
    const B = r.opts[1];
    $("schedTitle").textContent = `Temporary ${i.tempType} buydown payment schedule`;
    $("sched").innerHTML = `<thead><tr><th>Period</th><th>Rate paid</th><th>Monthly P&amp;I</th><th>Monthly savings</th></tr></thead><tbody>` +
      B.schedule.map(s => `<tr><th scope="row">${s.label}</th><td>${pct(s.rate)}</td><td>${money(s.pay)}</td><td>${money(s.save || 0)}</td></tr>`).join("") + "</tbody>";
  }

  function renderWarnings(i, r) {
    const L = r.limit, w = [];
    w.push(`Seller concession limit: ${L.label}` + (L.amount != null ? ` = ${money(L.amount)} on this price.` : "."));
    if (L.excess > 0.005) w.push(`This credit is ${money(L.excess)} over the limit. The excess generally can't be used.`);
    if (i.loanType === "Conventional") w.push("Conventional limits assume the appraised value supports the sales price. If it comes in lower, the lower value controls.");
    if (L.va) w.push("VA: ordinary closing costs and normal discount points are treated separately from VA's 4% seller-concession limit. Temporary buydown funds and some other items may count toward the 4%. Review with Danell.");
    r.flags.forEach(f => { if (!w.includes(f) && !f.startsWith("The seller credit is above")) w.push(f); });
    $("warnings").innerHTML = w.map(x => `<li>${esc(x)}</li>`).join("");
  }

  function renderPrintHead(i) {
    const rows = [
      ["Sales price", money(i.price)], ["Down payment", i.downPct + "%"], ["Loan type", i.loanType], ["Property use", i.occupancy],
      ["Term", i.term + " years"], ["Note rate", pct(i.rate) + (manualRate ? " (entered manually)" : feed.live ? ` (Mortgage News Daily, ${feed.updated})` : " (entered)")],
      ["Closing costs and prepaids", i.ccMode === "pct" ? i.ccValue + "% of price" : money(i.ccValue)], ["Seller credit", money(i.credit)],
      ["Temporary buydown", i.tempType], ["Starting-rate points assumed", i.startPointsPct + "%"], ["Rate drop per additional point", i.ratePerPoint + "%"],
    ];
    $("pInputs").innerHTML = rows.map(([a, b]) => `<div><span>${a}</span><strong>${esc(b)}</strong></div>`).join("");
    const re = ["rName", "rBroker", "rPhone", "rEmail"].map(id => $(id).value.trim()).filter(Boolean);
    $("pRealtor").textContent = re.length ? "Prepared for: " + re.join(" · ") : "";
    $("pRate").textContent = manualRate || !feed.live ? "Rate entered by the user." : `Mortgage News Daily index, updated ${feed.updated}. Not a rate quote.`;
    $("pDate").textContent = "Prepared " + new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }

  // ---------------- summary text
  function summary() {
    if (!last) return "";
    const { i, r } = last, [A, B, D] = r.opts;
    const tag = o => o.review.length || o.extraNeeded > 0.005 ? " (needs review)" : "";
    const recs = r.rec.anyEligible
      ? `Lowest year 1 payment: ${names(r.rec.year1)}. Lowest payments over 3 years: ${names(r.rec.three)}. Least cash at closing: ${names(r.rec.cash)}.`
      : "None of the options works cleanly. Let's review together.";
    return `Seller credit scenario: ${money(i.price)} price, ${i.downPct}% down, ${i.loanType} ${i.occupancy.toLowerCase()}, ${i.term} yr at ${pct(i.rate)}, seller credit ${money(i.credit)}.
Price reduction: ${money(A.year1)}/mo, 3-yr savings ${money(A.save3)}, cash ${money(A.cash)}${tag(A)}
Temporary ${i.tempType}: ${money(B.year1)}/mo year 1, rises to ${money(B.after)}, 3-yr savings ${money(B.save3)}, cash ${money(B.cash)}${tag(B)}
Permanent: ${pct(D.rate)} est, ${money(D.year1)}/mo, 3-yr savings ${money(D.save3)}, cash ${money(D.cash)}${tag(D)}
${recs}
Principal and interest only. Illustration, not a rate quote. Can you take a look?`;
  }

  // ---------------- slider sync
  function syncSlider(i) {
    const s = $("creditSlider");
    const max = i.price ? Math.max(5000, Math.ceil(i.price * 0.1 / 500) * 500) : 50000;
    s.max = max;
    if (document.activeElement !== s && i.credit != null) s.value = Math.min(i.credit, max);
  }

  // ---------------- wire up
  document.addEventListener("DOMContentLoaded", () => {
    const form = $("calcForm");
    form.addEventListener("input", e => {
      if (e.target.id === "creditSlider") $("credit").value = e.target.value;
      if (e.target.id === "rate") manualRate = e.target.value.trim() !== "";
      if (e.target.name === "ccMode") {
        const pctMode = e.target.value === "pct";
        $("cc").value = pctMode ? 4 : 20000;
        $("ccUnit").textContent = pctMode ? "% of sales price" : "dollars";
      }
      run();
    });
    form.addEventListener("change", e => {
      if (e.target.id === "loanType" || e.target.id === "term") { renderChips(); autoRate(); run(); }
    });
    $("chips").addEventListener("click", e => {
      const b = e.target.closest(".chip-rate"); if (!b) return;
      if (b.getAttribute("aria-disabled")) { $("rateNote").textContent = "That index doesn't match the loan type and term selected."; return; }
      const v = feed.rates[b.dataset.key];
      if (v != null) { $("rate").value = v; manualRate = false; run(); }
    });
    $("useLive").addEventListener("click", () => { manualRate = false; autoRate(); run(); });
    $("printBtn").addEventListener("click", () => { $("breakdown").open = true; window.print(); });
    $("textBtn").addEventListener("click", () => {
      if (!last) { run(); if (!last) return; }
      location.href = `sms:${TEXT_TO}?&body=${encodeURIComponent(summary())}`;
    });
    $("copyBtn").addEventListener("click", async () => {
      if (!last) return;
      const t = summary();
      try { await navigator.clipboard.writeText(t); $("copyMsg").textContent = "Copied!"; $("copyFallback").hidden = true; }
      catch (e) { const f = $("copyFallback"); f.hidden = false; f.value = t; f.focus(); f.select(); $("copyMsg").textContent = "Copy the text below."; }
    });
    window.addEventListener("beforeprint", () => { $("breakdown").open = true; });
    renderChips(); autoRate(); run(); loadRates();
  });
})();
