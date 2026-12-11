// Visitor stats from GoatCounter (cookie-free analytics). A daily GitHub Action (.github/workflows/stats.yml)
// saves a public snapshot to the `stats` branch; this file loads it, works out plain-language insights,
// and draws the slim strip in every page footer. /stats/ uses window.siteStats for its charts.
(() => {
  const REMOTE = "https://raw.githubusercontent.com/raghavsatyadev/raghavsatyadev.github.io/stats/stats.json";
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // Local preview only: ?stats-src=/tmp/stats-sample.json swaps in a test file.
  const src = (local && new URLSearchParams(location.search).get("stats-src")) || REMOTE;
  const NS = "http://www.w3.org/2000/svg";
  const nf = new Intl.NumberFormat("en");
  const fmt = (n) => nf.format(n);
  const day = (iso, opts = { day: "numeric", month: "short" }) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
  const sum = (rows) => rows.reduce((a, r) => a + r.n, 0);
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  let pending;
  const load = () => pending || (pending = fetch(src, { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (d && Array.isArray(d.days) ? d : null))
    .catch(() => null));

  const pageName = (p) => (p.path === "/" ? "the home page" : p.title.replace(/\s*·\s*Raghav Satyadev$/, ""));

  // Each insight needs enough data to mean something; with a young site most stay hidden.
  function insights(d) {
    const out = [];
    const reads = d.pages.filter((p) => p.path !== "/");
    if (reads.length && reads[0].n >= 3) out.push({ key: "page", text: `Most read: ${pageName(reads[0])}`, href: reads[0].path });
    const active = d.days.filter((x) => x.n > 0).length;
    if (d.days.length >= 14 && d.total >= 30) {
      const byDay = Array(7).fill(0);
      d.days.forEach((x) => { byDay[new Date(x.d + "T00:00:00Z").getUTCDay()] += x.n; });
      out.push({ key: "weekday", text: `Busiest weekday: ${WEEKDAYS[byDay.indexOf(Math.max(...byDay))]}` });
    }
    if (d.search >= 3 && d.total) out.push({ key: "search", text: `${Math.round((d.search / d.total) * 100)}% arrive from search` });
    if (d.countries.length) out.push({ key: "country", text: `Most visitors from ${d.countries[0].name}` });
    if (d.devices) {
      const all = d.devices.phone + d.devices.tablet + d.devices.desktop;
      const phone = Math.round(((d.devices.phone + d.devices.tablet) / all) * 100);
      out.push({ key: "device", text: phone >= 50 ? `${phone}% read on a phone or tablet` : `${100 - phone}% read on a computer` });
    }
    if (d.sources.length) out.push({ key: "source", text: `Top referrer: ${d.sources[0].name}` });
    if (!out.length && active) out.push({ key: "new", text: `Counting since ${day(d.launched)}` });
    return out;
  }

  const svg = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };

  // 30 thin bars, each day's visits; empty days keep a 1px stub so the timeline still reads.
  function sparkline(days) {
    const last = days.slice(-30);
    const max = Math.max(1, ...last.map((x) => x.n));
    const w = 4, gap = 2, h = 28;
    const s = svg("svg", { viewBox: `0 0 ${last.length * (w + gap) - gap} ${h}`, class: "spark", "aria-hidden": "true", focusable: "false" });
    last.forEach((x, i) => {
      const bh = x.n ? Math.max(3, (x.n / max) * h) : 1;
      s.append(svg("rect", { x: i * (w + gap), y: h - bh, width: w, height: bh, rx: x.n ? 1.5 : 0.5, class: x.n ? "" : "zero" }));
    });
    return s;
  }

  function strip(d) {
    const footer = document.querySelector(".site-footer");
    if (!footer || !d.total || footer.querySelector(".footer-stats")) return;
    const last30 = sum(d.days.slice(-30));
    const list = insights(d);
    const pick = list[Math.floor(Date.now() / 864e5) % list.length];
    const wrap = document.createElement("div");
    wrap.className = "page footer-stats";
    const a = document.createElement("a");
    a.href = "/stats/";
    a.className = "footer-stats-link";
    a.setAttribute("aria-label", `${fmt(d.total)} visits since ${day(d.launched, { month: "long", year: "numeric" })}, ${fmt(last30)} in the last 30 days. Open site stats.`);
    a.innerHTML = `<span class="fs-total"><b>${fmt(d.total)}</b> visits since ${day(d.launched, { month: "short", year: "numeric" })}</span>`;
    a.append(sparkline(d.days));
    if (pick) {
      const s = document.createElement("span");
      s.className = "fs-insight";
      s.textContent = pick.text;
      a.append(s);
    }
    a.insertAdjacentHTML("beforeend", '<span class="fs-more">Site stats<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>');
    wrap.append(a);
    footer.prepend(wrap);
  }

  window.siteStats = { load, insights, fmt, day, sum, svg, pageName, WEEKDAYS };
  load().then((d) => d && strip(d));
})();
