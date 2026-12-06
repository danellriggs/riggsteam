// Netlify Function: pulls the Mortgage News Daily index rates for the buydown calculator.
// URL on the live site: /.netlify/functions/mnd-rates   (add ?debug=1 for diagnostics)

const SOURCE = "https://www.mortgagenewsdaily.com/mortgage-rates/mnd";
const CACHE_MS = 60 * 60 * 1000; // about one hour

// Case-sensitive labels from the current rate table. Uppercase menu labels like "30 YR FHA" never match.
export const LABELS = {
  fixed30: "30 Yr. Fixed",
  fixed15: "15 Yr. Fixed",
  fha30: "30 Yr. FHA",
  va30: "30 Yr. VA",
  jumbo30: "30 Yr. Jumbo",
};

let cache = null; // { data, at }

export function htmlToText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(br|\/p|\/div|\/td|\/th|\/tr|\/li|\/h\d|\/span|\/a)[^>]*>/gi, " \n ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#?\w+;/g, " ")
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function parseRates(text) {
  const rates = {}, excerpts = {}, missing = [];
  for (const [key, label] of Object.entries(LABELS)) {
    // Label, then only whitespace, then a rate like 6.25% (the "Current" column). History rows are dates, not labels.
    const re = new RegExp("(?:^|[^A-Za-z0-9])" + esc(label) + "\\s+(\\d{1,2}\\.\\d{2,3})%");
    const m = re.exec(text);
    const at = text.indexOf(label);
    excerpts[key] = at >= 0 ? text.slice(Math.max(0, at - 40), at + label.length + 60).replace(/\s+/g, " ") : "(label not found)";
    if (m) {
      const v = parseFloat(m[1]);
      if (v >= 1 && v <= 20) rates[key] = v; else missing.push(key);
    } else missing.push(key);
  }
  let date = null, dateOk = false;
  const d = /Last Updated:\s*(\d{1,2})\/(\d{1,2})\/(\d{2})\b/.exec(text);
  if (d) {
    const mo = +d[1], dy = +d[2], yr = 2000 + +d[3];
    const dt = new Date(Date.UTC(yr, mo - 1, dy));
    const ageDays = (Date.now() - dt.getTime()) / 86400000;
    if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31 && ageDays > -2 && ageDays < 21) {
      date = `${mo}/${dy}/${yr}`; dateOk = true;
    }
  }
  return { rates, excerpts, missing, date, dateOk, ok: missing.length === 0 && dateOk };
}

export default async (req) => {
  const debug = new URL(req.url).searchParams.has("debug");
  const now = Date.now();
  let data, cacheAge = null, fromCache = false, error = null;

  if (cache && now - cache.at < CACHE_MS) {
    data = cache.data; fromCache = true; cacheAge = Math.round((now - cache.at) / 1000);
  } else {
    try {
      const res = await fetch(SOURCE, { headers: { "User-Agent": "Mozilla/5.0 (RiggsTeam calculator)", "Accept": "text/html" } });
      if (!res.ok) throw new Error("Source responded " + res.status);
      const parsed = parseRates(htmlToText(await res.text()));
      data = parsed;
      if (parsed.ok) { cache = { data: parsed, at: now }; cacheAge = 0; }
      else error = "Parsing incomplete: " + (parsed.missing.join(", ") || "") + (parsed.dateOk ? "" : " date");
    } catch (e) {
      error = String(e.message || e);
      if (cache) { data = cache.data; fromCache = true; cacheAge = Math.round((now - cache.at) / 1000); }
    }
  }

  const live = !!(data && data.ok);
  const body = {
    live,
    source: "Mortgage News Daily",
    sourceUrl: SOURCE,
    updated: live ? data.date : null,
    rates: live ? data.rates : null,
    fromCache,
    error: live ? null : (error || "Unavailable"),
  };
  if (debug) {
    body.debug = {
      status: live ? "parsed" : "fallback",
      missing: data ? data.missing : Object.keys(LABELS),
      dateFound: data ? data.date : null,
      cacheAgeSeconds: cacheAge,
      excerpts: data ? data.excerpts : {},
      error,
    };
  }
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Netlify-CDN-Cache-Control": live && !debug ? "public, s-maxage=3600, stale-while-revalidate=600" : "no-store",
    },
  });
};
