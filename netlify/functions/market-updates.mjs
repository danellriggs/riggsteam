// Pulls Danell's sent "What's Up in Lending" Partner Edition campaigns from the
// Mailchimp archive feed and serves them to askdanell.com.
//   /.netlify/functions/market-updates          -> JSON list (newest first)
//   /market-update/<slug>/  (via redirect, ?slug=) -> full web page for one issue
// Every send shows up automatically. Cell number is swapped for the office line,
// Realtor-only sections and Mailchimp footer links are removed.

const FEED = "https://us18.campaign-archive.com/feed?u=9856e4a61fcfae9e411d2a00d&id=751244158a";
const OFFICE = "928.458.0507";
const OFFICE_TEL = "+19284580507";

// Which campaigns count as the public market update
const IS_UPDATE = /partner\s+edition/i;
// Sections that stay in the Realtor email only (any block whose heading matches)
const PARTNER_ONLY = /talking\s*points|agent\s*script|for\s+(my\s+)?agents|partner[-\s]only|realtor[-\s]only|share\s+with\s+your\s+buyers|text\s+to\s+your\s+clients/i;

const cdata = (s) => (s || "").replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "").trim();
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return m ? cdata(m[1]) : ""; };
const strip = (h) => h.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/&#39;|&rsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/[͏‌­]/g, "").replace(/\s+/g, " ").trim();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function removeTagged(h) {
  const open = /<(table|div|tr|td|section|tbody)\b[^>]*(data-web="hide"|class="[^"]*\bweb-hide\b[^"]*")[^>]*>/i;
  for (let guard = 0; guard < 50; guard++) {
    const m = open.exec(h);
    if (!m) break;
    const name = m[1].toLowerCase();
    const re = new RegExp(`<${name}\\b[^>]*>|</${name}>`, "gi");
    re.lastIndex = m.index + m[0].length;
    let depth = 1, end = -1, t;
    while ((t = re.exec(h))) {
      depth += t[0][1] === "/" ? -1 : 1;
      if (depth === 0) { end = t.index + t[0].length; break; }
    }
    h = h.slice(0, m.index) + (end > 0 ? h.slice(end) : "");
    if (end < 0) break;
  }
  return h;
}

function cleanEmail(html) {
  let h = html;
  // explicit markers
  h = h.replace(/<!--\s*web:hide\s*-->[\s\S]*?<!--\s*\/web:hide\s*-->/gi, "");
  // Mailchimp preheader filler and tracking
  h = h.replace(/<div style="display:\s*none;[^"]*"[^>]*>[\s\S]*?<\/div>/i, "");
  h = h.replace(/\*\|[A-Z_:]+\|\*/g, "");
  // drop top-level sections that are Realtor-only or the unsubscribe footer
  h = h.replace(/<tbody data-block-id="[^"]*" class="mceWrapper">[\s\S]*?<\/tbody>(?=\s*(<tbody data-block-id="[^"]*" class="mceWrapper">|<\/table>))/g, (sec) => {
    const t = strip(sec);
    if (/unsubscribe|update your preferences|view email in browser/i.test(t)) return "";
    const heads = (sec.match(/<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>/gi) || []).map(strip).join(" | ");
    if (PARTNER_ONLY.test(heads) || /^\s*(realtor|partner)[-\s]only/i.test(t)) return "";
    return sec;
  });
  // anything carrying data-web="hide" or class web-hide (custom templates), nested tags handled
  h = removeTagged(h);
  // footer links that may sit outside sections
  h = h.replace(/<a[^>]*(unsubscribe|profile\?u=|forward\?u=|\[UNIQID\])[^>]*>[\s\S]*?<\/a>/gi, "");
  // cell number -> office number, everywhere
  h = h.replace(/(tel:|sms:)\+?1?[\s.\-()]*928[\s.\-()]*830[\s.\-]*6942/gi, (m, p) => p + OFFICE_TEL);
  h = h.replace(/\(?928\)?[\s.\-]*830[\s.\-]*6942/g, OFFICE);
  h = h.replace(/(cell|mobile|text)\s*:?\s*(?=928\.458\.0507)/gi, "");
  // links open in a new tab when shown inside the site frame
  h = h.replace(/<head>/i, '<head><base target="_blank">');
  return h;
}

let cache = { at: 0, items: [] };
async function getItems() {
  if (Date.now() - cache.at < 10 * 60 * 1000 && cache.items.length) return cache.items;
  const r = await fetch(FEED, { headers: { "user-agent": "askdanell.com market update" } });
  if (!r.ok) throw new Error("feed " + r.status);
  const xml = await r.text();
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const title = tag(it, "title");
    const link = tag(it, "link");
    const body = tag(it, "content:encoded") || tag(it, "description");
    if (!IS_UPDATE.test(title + " " + strip(body).slice(0, 4000))) continue;
    const date = new Date(tag(it, "pubDate"));
    const slug = (link.split("/").filter(Boolean).pop() || date.toISOString().slice(0, 10)).replace(/[^a-z0-9-]/gi, "").toLowerCase();
    const html = cleanEmail(body);
    const text = strip(html.replace(/<head>[\s\S]*?<\/head>/i, ""));
    items.push({
      title, slug, link: `/market-update/${slug}/`,
      date: date.toISOString(),
      dateLabel: date.toLocaleDateString("en-US", { timeZone: "America/Phoenix", year: "numeric", month: "long", day: "numeric" }),
      summary: text.slice(0, 280).replace(/\s\S*$/, "") + (text.length > 280 ? "..." : ""),
      text, html,
    });
  }
  items.sort((a, b) => b.date.localeCompare(a.date));
  cache = { at: Date.now(), items };
  return items;
}

function issuePage(it, all) {
  const others = all.filter((x) => x.slug !== it.slug).slice(0, 8)
    .map((x) => `<li><a href="${x.link}">${esc(x.dateLabel)} · ${esc(x.title)}</a></li>`).join("");
  const schema = {
    "@context": "https://schema.org", "@type": "Article", headline: it.title, datePublished: it.date,
    author: { "@type": "Person", name: "Danell Riggs", url: "https://askdanell.com/about/" },
    publisher: { "@type": "Organization", name: "The Riggs Team at CrossCountry Mortgage", url: "https://askdanell.com/" },
    mainEntityOfPage: "https://askdanell.com" + it.link, description: it.summary,
  };
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(it.title)} | Prescott Market Update | Danell Riggs</title>
<meta name="description" content="${esc(it.summary)}">
<link rel="canonical" href="https://askdanell.com${it.link}">
<meta property="og:title" content="${esc(it.title)}"><meta property="og:description" content="${esc(it.summary)}"><meta property="og:type" content="article">
<link rel="stylesheet" href="/assets/styles.css">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
<style>.mu-frame{width:100%;border:0;min-height:900px;background:#fff;border-radius:14px}.mu-wrap{max-width:760px;margin:0 auto;padding:32px 20px}.mu-text{position:absolute;left:-9999px}</style>
</head><body>
<main class="mu-wrap">
<p class="eyebrow"><a href="/">askdanell.com</a> · <a href="/market-update/">Market Update</a></p>
<h1>${esc(it.title)}</h1>
<p class="fine">What's Up in Lending · ${esc(it.dateLabel)} · Danell Riggs, The Riggs Team at CrossCountry Mortgage</p>
<iframe class="mu-frame" id="mu" title="${esc(it.title)}" sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin" srcdoc="${esc(it.html)}"></iframe>
<div class="mu-text">${esc(it.text)}</div>
<p><a class="btn btn-forest" href="/contact/">Talk to Danell about your numbers</a> <a class="btn btn-ghost" href="/market-update/">All market updates</a></p>
${others ? `<h2>More updates</h2><ul class="links">${others}</ul>` : ""}
<p class="fine">Rates and figures are as of the date of each update and are not a rate quote or commitment to lend. Call ${OFFICE} for your own numbers. Danell Riggs NMLS 420524 · CrossCountry Mortgage, LLC NMLS 3029 · Equal Housing Opportunity.</p>
</main>
<script>const f=document.getElementById('mu');f.addEventListener('load',()=>{try{f.style.height=(f.contentDocument.documentElement.scrollHeight+20)+'px'}catch(e){}});</script>
</body></html>`;
}

export default async (req) => {
  const url = new URL(req.url);
  const slug = (url.searchParams.get("slug") || "").replace(/[^a-z0-9-]/gi, "").toLowerCase();
  try {
    const items = await getItems();
    if (slug) {
      const it = items.find((x) => x.slug === slug);
      if (!it) return Response.redirect(new URL("/market-update/", url), 302);
      return new Response(issuePage(it, items), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=900" } });
    }
    const list = items.map(({ html, text, ...rest }) => rest);
    return Response.json({ updated: new Date().toISOString(), items: list }, { headers: { "cache-control": "public, max-age=900" } });
  } catch (e) {
    if (slug) return Response.redirect(new URL("/market-update/", url), 302);
    return Response.json({ items: [], error: "feed unavailable" }, { status: 200 });
  }
};
