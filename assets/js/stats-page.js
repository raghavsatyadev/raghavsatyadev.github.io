// /stats/ charts, drawn from the snapshot stats.js loads (window.siteStats). Plain SVG and HTML, styled by
// tokens.css so light and dark themes just work. Every chart has a text or table form for screen readers.
(() => {
  const S = window.siteStats;
  const main = document.querySelector(".stats-page");
  if (!S || !main) return;
  const $ = (k) => main.querySelector(`[data-stat="${k}"]`);
  const show = (k) => { $(k).hidden = false; };
  const { fmt, day, sum, svg } = S;
  const safeHref = (u) => {
    const s = String(u || "").trim();
    return s.startsWith("/") || s.startsWith("https://") || s.startsWith("http://") ? s : "#";
  };

  function tiles(d) {
    const last7 = sum(d.days.slice(-7));
    const prev7 = sum(d.days.slice(-14, -7));
    const best = d.days.reduce((a, x) => (x.n > a.n ? x : a), d.days[0]);
    const active = d.days.filter((x) => x.n > 0).length || 1;
    let change = "the last 7 days";
    if (d.days.length >= 14 && prev7 > 0) {
      const pct = Math.round(((last7 - prev7) / prev7) * 100);
      change = `last 7 days, ${pct >= 0 ? "up" : "down"} ${Math.abs(pct)}% on the week before`;
    }
    const rows = [
      [fmt(d.total), `visits since ${day(d.launched, { day: "numeric", month: "short", year: "numeric" })}`],
      [fmt(last7), change],
      [fmt(best.n), `on ${day(best.d, { weekday: "short", day: "numeric", month: "short" })}, the busiest day`],
      [fmt(Math.round(d.total / active)), "visits on an average active day"],
    ];
    $("tiles").innerHTML = rows.map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join("");
    show("tiles");
  }

  // Rounds the axis top up to 1, 2 or 5 × 10^n so gridlines land on readable numbers.
  const niceMax = (v) => {
    const p = 10 ** Math.floor(Math.log10(Math.max(1, v)));
    return [1, 2, 5, 10].map((m) => m * p).find((m) => m >= v);
  };

  function dayChart(d) {
    const host = $("days-chart");
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.hidden = true;
    const draw = () => {
      const W = host.clientWidth || 600, H = 220, padL = 34, padB = 26, padT = 10;
      const n = d.days.length, top = niceMax(Math.max(...d.days.map((x) => x.n), 4));
      const slot = (W - padL) / n, bw = Math.max(2, Math.min(22, slot - 2));
      const y = (v) => H - padB - (v / top) * (H - padB - padT);
      const s = svg("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img",
        "aria-label": `Bar chart of daily visits from ${day(d.days[0].d)} to ${day(d.days[n - 1].d)}, peaking at ${fmt(Math.max(...d.days.map((x) => x.n)))}.` });
      [0, top / 2, top].forEach((v) => {
        s.append(svg("line", { x1: padL, x2: W, y1: y(v), y2: y(v), class: v ? "grid" : "base" }));
        const t = svg("text", { x: padL - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" });
        t.textContent = fmt(v);
        s.append(t);
      });
      const bars = d.days.map((x, i) => {
        const cx = padL + slot * i + slot / 2;
        const h = Math.max(x.n ? 2 : 0, y(0) - y(x.n));
        // Bar with a rounded top that sits square on the baseline.
        const r = Math.min(4, bw / 2, h);
        const x0 = cx - bw / 2, y0 = y(0) - h;
        const p = svg("path", { class: "bar", d: h ? `M${x0},${y(0)}V${y0 + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${y(0)}Z` : "" });
        s.append(p);
        return { x: cx, el: p, ...x };
      });
      // The middle date only fits when it is far enough from both ends.
      const mid = Math.floor((n - 1) / 2);
      const labels = n > 1 ? [0, ...(slot * mid >= 72 ? [mid] : []), n - 1] : [0];
      labels.forEach((i, k) => {
        const t = svg("text", { x: bars[i].x, y: H - 6, class: "tick", "text-anchor": n === 1 ? "middle" : k === 0 ? "start" : k === labels.length - 1 ? "end" : "middle" });
        t.textContent = day(d.days[i].d);
        s.append(t);
      });
      host.replaceChildren(s, tip);
      // Hover and touch: the nearest day lights up and a tooltip shows its count.
      const pick = (e) => {
        const r = s.getBoundingClientRect();
        const i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - padL) / slot)));
        bars.forEach((b, j) => b.el.classList.toggle("on", j === i));
        const b = bars[i];
        tip.innerHTML = `<b>${fmt(b.n)}</b> visit${b.n === 1 ? "" : "s"}<span>${day(b.d, { weekday: "short", day: "numeric", month: "short" })}</span>`;
        tip.hidden = false;
        tip.style.left = `${Math.min(Math.max(b.x, 60), W - 60)}px`;
        tip.style.top = `${Math.max(y(b.n) - 8, 30)}px`;
      };
      s.addEventListener("pointermove", pick);
      s.addEventListener("pointerdown", pick);
      s.addEventListener("pointerleave", () => { tip.hidden = true; bars.forEach((b) => b.el.classList.remove("on")); });
    };
    draw();
    let w = host.clientWidth;
    new ResizeObserver(() => { if (host.clientWidth !== w) { w = host.clientWidth; draw(); } }).observe(host);
    $("days-table").tBodies[0].innerHTML = d.days.slice().reverse().map((x) => `<tr><td>${day(x.d, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</td><td>${fmt(x.n)}</td></tr>`).join("");
    $("days-note").textContent = `The last ${d.days.length} day${d.days.length === 1 ? "" : "s"}. Hover or tap a bar for its count.`;
    show("days-section");
  }

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Ranked lists as labelled bars; the value is always printed, so colour never carries meaning alone.
  function hbars(key, rows, label = (r) => esc(r.name), empty = "Not enough visits yet.") {
    const el = $(key);
    if (!rows.length) { el.outerHTML = `<p class="empty" data-stat="${key}">${empty}</p>`; return; }
    const max = Math.max(...rows.map((r) => r.n));
    el.innerHTML = rows.map((r) => `<li><span class="hb-label">${label(r)}</span><span class="hb-value">${fmt(r.n)}</span><span class="hb-track" aria-hidden="true"><span style="width:${Math.max(2, (r.n / max) * 100)}%"></span></span></li>`).join("");
  }

  function devices(d) {
    const el = $("devices");
    const all = d.devices ? d.devices.phone + d.devices.tablet + d.devices.desktop : 0;
    if (!all) { el.innerHTML = '<p class="empty">Not enough visits yet.</p>'; return; }
    const parts = [["phone", "Phone"], ["tablet", "Tablet"], ["desktop", "Computer"]].filter(([k]) => d.devices[k] > 0);
    const pct = (k) => Math.round((d.devices[k] / all) * 100);
    el.innerHTML = `<div class="seg" role="img" aria-label="${parts.map(([k, l]) => `${l} ${pct(k)}%`).join(", ")}">${parts.map(([k]) => `<span class="seg-${k}" style="flex-grow:${d.devices[k]}"></span>`).join("")}</div>
      <ul class="seg-legend" aria-hidden="true">${parts.map(([k, l]) => `<li><i class="seg-${k}"></i>${l} <b>${pct(k)}%</b></li>`).join("")}</ul>`;
  }

  function render(d) {
    if (!d || !d.total) {
      $("status").textContent = d ? "No visits counted yet. Check back in a day or two." : "Stats aren't available right now. Try again later.";
      main.dataset.state = "empty";
      return;
    }
    $("status").hidden = true;
    main.dataset.state = "ready";
    const ago = Math.round((Date.now() - Date.parse(d.generated)) / 36e5);
    $("updated").textContent = `Updated ${ago < 1 ? "within the hour" : `${ago} hour${ago === 1 ? "" : "s"} ago`}.`;
    tiles(d);
    dayChart(d);
    const list = S.insights(d);
    if (list.length) {
      $("insights").innerHTML = list.map((i) => `<li>${i.href ? `<a href="${esc(safeHref(i.href))}">${esc(i.text)}</a>` : esc(i.text)}</li>`).join("");
      show("insights-section");
    }
    hbars("pages", d.pages, (r) => `<a href="${esc(safeHref(r.path))}">${esc(S.pageName(r).replace(/^the home page$/, "Home page"))}</a>`);
    const sources = d.direct >= 3 ? [...d.sources, { name: "Direct or app links", n: d.direct }].sort((a, b) => b.n - a.n) : d.sources;
    hbars("sources", sources);
    hbars("countries", d.countries);
    devices(d);
    hbars("browsers", d.browsers);
    hbars("systems", d.systems);
    show("breakdowns");
  }

  S.load().then(render);
})();
