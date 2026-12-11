// Builds the public stats snapshot shown in the site footer and on /stats/.
// Runs daily in .github/workflows/stats.yml with a read-only GoatCounter API key.
// Usage: GOATCOUNTER_TOKEN=... node goatcounter-stats.mjs <out.json>
// Privacy: only aggregates leave GoatCounter. Countries, sources, screen classes, browsers and systems
// below MIN visits are folded away, and referrers are cut to their hostname.
import { writeFileSync } from "node:fs";

const SITE = "https://raghav.goatcounter.com/api/v0";
const LAUNCH = "2026-12-11"; // first day GoatCounter recorded this site
const DAYS = 90;
const MIN = 3;
const token = process.env.GOATCOUNTER_TOKEN;
const out = process.argv[2] || "stats.json";
if (!token) { console.error("GOATCOUNTER_TOKEN is not set"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hour = (d) => d.toISOString().slice(0, 13) + ":00:00Z";
const now = new Date();
const from = new Date(Math.max(Date.parse(LAUNCH + "T00:00:00Z"), now.getTime() - DAYS * 864e5));
const range = `start=${encodeURIComponent(hour(from))}&end=${encodeURIComponent(hour(new Date(now.getTime() + 36e5)))}`;

// GoatCounter allows 4 requests a second: run one call at a time, with a gap.
async function get(path) {
  for (let tries = 0; ; tries++) {
    const res = await fetch(`${SITE}${path}`, { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
    if (res.status === 429 && tries < 3) { await sleep(2000 * (tries + 1)); continue; }
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
    await sleep(350);
    return res.json();
  }
}

const list = async (page, limit = 20) => {
  const j = await get(`/stats/${page}?${range}&limit=${limit}`);
  return (j.stats || []).map((s) => ({ name: s.name || "", n: s.count || 0, scheme: s.ref_scheme }));
};
const keep = (rows, top) => rows.filter((r) => r.name && r.n >= MIN).slice(0, top).map(({ name, n }) => ({ name, n }));

// Daily visits, oldest first, with empty days filled in so the chart has no gaps.
const total = await get(`/stats/total?${range}`);
const byDay = new Map((total.stats || []).map((s) => [s.day, s.daily || 0]));
const days = [];
for (let d = new Date(from.toISOString().slice(0, 10) + "T00:00:00Z"); d <= now; d = new Date(d.getTime() + 864e5)) {
  const key = d.toISOString().slice(0, 10);
  days.push({ d: key, n: byDay.get(key) || 0 });
}

const hits = await get(`/stats/hits?${range}&limit=10`);
const pages = (hits.hits || []).filter((h) => !h.event).slice(0, 8).map((h) => ({ path: h.path, title: h.title || h.path, n: h.count || 0 }));

// Referrers: hostnames only (no paths or query strings), merged by host. Empty name = direct visit.
const sourcesRaw = await list("toprefs", 40);
const direct = sourcesRaw.filter((r) => !r.name).reduce((a, r) => a + r.n, 0);
const hosts = new Map();
let search = 0;
for (const r of sourcesRaw) {
  if (!r.name) continue;
  const host = r.name.replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0].replace(/^www\./, "");
  hosts.set(host, (hosts.get(host) || 0) + r.n);
  if (r.scheme === "g") search += r.n;
}
const sources = keep([...hosts].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n), 6);

// Screen classes from GoatCounter's size buckets.
const sizes = await list("sizes");
const device = { phone: 0, tablet: 0, desktop: 0 };
for (const s of sizes) {
  const k = /phone/i.test(s.name) ? "phone" : /tablet/i.test(s.name) ? "tablet" : /monitor|computer/i.test(s.name) ? "desktop" : null;
  if (k) device[k] += s.n;
}
const deviceTotal = device.phone + device.tablet + device.desktop;

const snapshot = {
  generated: now.toISOString(),
  launched: LAUNCH,
  total: days.reduce((a, d) => a + d.n, 0),
  days,
  pages,
  sources,
  direct,
  search,
  countries: keep(await list("locations"), 6),
  browsers: keep(await list("browsers"), 5),
  systems: keep(await list("systems"), 5),
  devices: deviceTotal >= MIN ? device : null,
};

writeFileSync(out, JSON.stringify(snapshot, null, 1) + "\n");
console.log(`Wrote ${out}: ${snapshot.total} visits over ${days.length} days, ${pages.length} pages`);
