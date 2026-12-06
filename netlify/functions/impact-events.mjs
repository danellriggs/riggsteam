// Netlify Function: upcoming Impact Elite Coaching events for the home page and /events/.
// Pulls Lender + Realtor Tactic Hours, events featuring Danell, and The Lab dates.
// URL on the live site: /.netlify/functions/impact-events   (add ?debug=1 for diagnostics)

const BASE = "https://www.impactelitecoaching.com";
const CACHE_MS = 60 * 60 * 1000;
const MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];
let cache = null;

export function kindOf(e) {
  const t = (e.title || "");
  const text = t + " " + (e.body || "") + " " + (e.excerpt || "");
  if (/lender\s+tactic/i.test(t)) return "Lender Tactic Hour";
  if (/(realtor|agent)\s+tactic/i.test(t)) return "Realtor Tactic Hour";
  if (/\blab\b/i.test(t)) return "The Lab";
  if (/danell/i.test(text)) return "Featuring Danell";
  return null;
}

export function pickEvents(json, now = Date.now()) {
  const seen = new Set();
  return [...(json.upcoming || []), ...(json.past || [])]
    .filter(e => e && e.title && (e.endDate || e.startDate) > now)
    .map(e => ({ e, kind: kindOf(e) }))
    .filter(x => x.kind && !seen.has(x.e.id) && seen.add(x.e.id))
    .sort((a, b) => a.e.startDate - b.e.startDate)
    .slice(0, 12)
    .map(({ e, kind }) => ({
      kind, title: e.title,
      start: new Date(e.startDate).toISOString(),
      end: new Date(e.endDate || e.startDate).toISOString(),
      url: e.fullUrl ? BASE + e.fullUrl : BASE + "/events",
      danell: /danell/i.test((e.title || "") + (e.body || "") + (e.excerpt || "")),
    }));
}

// The Lab page states dates like "April 14–15th" without a year: use the next time those dates come around.
export function parseLab(html, now = new Date()) {
  const txt = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ");
  const m = txt.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?\s*(?:[-–—]|to)\s*(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d\d))?/i);
  if (!m) return null;
  const mon = MONTHS.indexOf(m[1].toLowerCase());
  let year = m[4] ? +m[4] : now.getUTCFullYear();
  let start = new Date(Date.UTC(year, mon, +m[2], 15));
  if (!m[4] && start < now) { year += 1; start = new Date(Date.UTC(year, mon, +m[2], 15)); }
  const end = new Date(Date.UTC(year, mon, +m[3], 23));
  if (end < now) return null;
  const venue = (txt.match(/Four Seasons Hotel [A-Z][a-z]+/) || txt.match(/Four Seasons [A-Z][a-z]+/) || [""])[0];
  return { kind: "The Lab", title: "The Lab: Live Coaching Event for Mortgage Lenders and Real Estate Agents",
    start: start.toISOString(), end: end.toISOString(), allDay: true, venue, url: BASE + "/thelab", danell: false };
}

async function get(url, json) {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (askdanell.com)" } });
  return json ? r.json() : r.text();
}

export default async (req) => {
  const debug = new URL(req.url).searchParams.has("debug");
  if (!cache || Date.now() - cache.at > CACHE_MS || debug) {
    const out = { live: true, events: [], source: BASE + "/events", fetched: new Date().toISOString() };
    try { out.events = pickEvents(await get(BASE + "/events?format=json", true)); }
    catch (err) { out.live = false; if (debug) out.error = String(err); }
    try {
      const lab = parseLab(await get(BASE + "/thelab", false));
      if (lab && !out.events.some(e => e.kind === "The Lab" && Math.abs(Date.parse(e.start) - Date.parse(lab.start)) < 4 * 864e5)) out.events.push(lab);
    } catch (err) { if (debug) out.labError = String(err); }
    out.events.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    if (!out.live && cache) return Response.json(cache.data);
    cache = { at: Date.now(), data: out };
  }
  return Response.json(cache.data, {
    headers: { "Cache-Control": "public, max-age=900", "Netlify-CDN-Cache-Control": "public, durable, max-age=3600, stale-while-revalidate=86400" },
  });
};
