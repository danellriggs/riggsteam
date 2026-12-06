// Netlify Function: upcoming Realtor / Agent Tactic Hours from the Impact Elite Coaching events calendar.
// URL on the live site: /.netlify/functions/tactic-hours   (add ?debug=1 for diagnostics)

const BASE = "https://www.impactelitecoaching.com";
const SOURCE = BASE + "/events?format=json";
const CACHE_MS = 60 * 60 * 1000; // about one hour
let cache = null;

export function pickTacticHours(json, now = Date.now()) {
  const all = [...(json.upcoming || []), ...(json.past || [])];
  return all
    .filter(e => /tactic/i.test(e.title || "") && /(realtor|agent)/i.test(e.title || ""))
    .filter(e => (e.endDate || e.startDate) > now)
    .sort((a, b) => a.startDate - b.startDate)
    .slice(0, 4)
    .map(e => ({
      title: e.title,
      start: new Date(e.startDate).toISOString(),
      end: new Date(e.endDate || e.startDate).toISOString(),
      url: e.fullUrl ? BASE + e.fullUrl : BASE + "/events",
    }));
}

export default async (req) => {
  const debug = new URL(req.url).searchParams.has("debug");
  if (!cache || Date.now() - cache.at > CACHE_MS || debug) {
    try {
      const r = await fetch(SOURCE, { headers: { "User-Agent": "Mozilla/5.0 (askdanell.com)", Accept: "application/json" } });
      const j = await r.json();
      cache = { at: Date.now(), data: { live: true, events: pickTacticHours(j), source: BASE + "/events", fetched: new Date().toISOString(),
        ...(debug ? { status: r.status, upcoming: (j.upcoming || []).length, past: (j.past || []).length } : {}) } };
    } catch (err) {
      const fallback = { live: false, events: [], source: BASE + "/events", error: debug ? String(err) : undefined };
      return Response.json(cache ? cache.data : fallback, { headers: { "Cache-Control": "public, max-age=300" } });
    }
  }
  return Response.json(cache.data, {
    headers: { "Cache-Control": "public, max-age=900", "Netlify-CDN-Cache-Control": "public, durable, max-age=3600, stale-while-revalidate=86400" },
  });
};
