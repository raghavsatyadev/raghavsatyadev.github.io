// Shows an EQ shared from OpenEQ. The data sits after "#" in the address, so it stays in the browser.
// Everything in it is untrusted: numbers are checked and clamped, text is only ever set as textContent,
// and the links on the page are rebuilt from the cleaned values, never from the address itself.
// The rules mirror SharePayload.kt in the OpenEQ app: change both together.
(function () {
  "use strict";
  const PAGE = "https://raghavsatyadev.github.io/openeq/eq/#";
  const APP = "io.github.raghavsatyadev.openeq";
  const RELEASES = "https://github.com/raghavsatyadev/OpenEQ/releases/latest";
  const MAX_BANDS = 64, MAX_NAME = 80, MAX_LINK = 16384;
  const TYPES = {
    PK: ["Peak", "PK PEQ PEAK PEAKING MODAL BELL"],
    LSQ: ["Low shelf", "LS LSC LSQ LOWSHELF LOW_SHELF LSF"],
    HSQ: ["High shelf", "HS HSC HSQ HIGHSHELF HIGH_SHELF HSF"],
    LPF: ["Low pass", "LP LPQ LPF LOWPASS"],
    HPF: ["High pass", "HP HPQ HPF HIGHPASS"],
    BPF: ["Band pass", "BP BPF BANDPASS"],
    NO: ["Notch", "NO NOTCH"],
    APF: ["All pass", "AP APF ALLPASS"],
  };
  const ALIASES = new Map();
  Object.keys(TYPES).forEach((code) => TYPES[code][1].split(" ").forEach((alias) => ALIASES.set(alias, code)));
  const usesGain = (band) => band.type === "PK" || band.type === "LSQ" || band.type === "HSQ";
  const isAudible = (band) => band.on && (!usesGain(band) || band.gain !== 0);

  // ---------- Reading the link ----------
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const number = (text) => {
    const trimmed = (text || "").trim();
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(trimmed)) return null;
    const value = Number(trimmed);
    return Number.isFinite(value) ? value : null;
  };
  // Control and text-direction characters could fake what the page shows.
  const cleanName = (text) =>
    [...text.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, MAX_NAME)]
      .filter((char) => !/^[\ud800-\udfff]$/.test(char)).join("");

  const readBand = (row) => {
    const cells = row.replace(/^!/, "").split(",");
    const type = ALIASES.get(cells[0].trim().toUpperCase());
    const freq = number(cells[1]), gain = number(cells[2]), q = number(cells[3]);
    if (!type || freq === null || freq < 20 || freq > 20000 || gain === null || q === null || q <= 0) return null;
    return { type, freq, gain: clamp(gain, -24, 24), q: clamp(q, 0.05, 50), on: !row.startsWith("!") };
  };

  const fields = (text) => {
    const params = new URLSearchParams(text);
    return (key) => params.getAll(key).pop();
  };

  /** "empty" without any data, "broken" when no band can be read, else the cleaned EQ. */
  const readLink = () => {
    const hash = location.hash.slice(1), search = location.search.slice(1);
    if (!hash && !search) return "empty";
    if (hash.length > MAX_LINK || search.length > MAX_LINK) return "broken";
    let field = fields(hash);
    if (field("b") === undefined) field = fields(search);
    if (field("b") === undefined) return hash ? "broken" : "empty";
    const rows = field("b").split(";").filter((row) => row.trim());
    const bands = rows.slice(0, MAX_BANDS).map(readBand);
    const good = bands.filter(Boolean);
    if (rows.length && !good.length) return "broken";
    return {
      name: cleanName(field("n") || ""),
      preamp: clamp(number(field("p")) || 0, -24, 0),
      bands: good,
      skipped: rows.length - good.length,
      newer: field("v") !== "1",
    };
  };

  const compact = (value) => String(Number(value.toFixed(4)));
  const writeQuery = (eq) =>
    "v=1&n=" + encodeURIComponent(eq.name) + "&p=" + compact(eq.preamp) + "&b=" +
    eq.bands.map((b) => (b.on ? "" : "!") + [b.type, compact(b.freq), compact(b.gain), compact(b.q)].join(",")).join(";");

  // ---------- Response (RBJ cookbook, as BiquadMath.kt) ----------
  const RATE = 48000;
  const biquad = (band) => {
    const w = 2 * Math.PI * band.freq / RATE, c = Math.cos(w), alpha = Math.sin(w) / (2 * band.q);
    const a = Math.pow(10, band.gain / 40), s = 2 * Math.sqrt(a) * alpha;
    switch (band.type) {
      case "PK": return [1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a];
      case "LSQ": return [a * (a + 1 - (a - 1) * c + s), 2 * a * (a - 1 - (a + 1) * c), a * (a + 1 - (a - 1) * c - s),
        a + 1 + (a - 1) * c + s, -2 * (a - 1 + (a + 1) * c), a + 1 + (a - 1) * c - s];
      case "HSQ": return [a * (a + 1 + (a - 1) * c + s), -2 * a * (a - 1 + (a + 1) * c), a * (a + 1 + (a - 1) * c - s),
        a + 1 - (a - 1) * c + s, 2 * (a - 1 - (a + 1) * c), a + 1 - (a - 1) * c - s];
      case "LPF": return [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha];
      case "HPF": return [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha];
      case "BPF": return [alpha, 0, -alpha, 1 + alpha, -2 * c, 1 - alpha];
      case "NO": return [1, -2 * c, 1, 1 + alpha, -2 * c, 1 - alpha];
      default: return [1 - alpha, -2 * c, 1 + alpha, 1 + alpha, -2 * c, 1 - alpha];
    }
  };
  const level = (k, freq) => {
    const phi = 4 * Math.pow(Math.sin(Math.PI * freq / RATE), 2);
    const power = (x, y, z) => Math.pow(x + y + z, 2) + (x * z * phi - (y * (x + z) + 4 * x * z)) * phi;
    const tiny = 1e-30;
    return 10 * Math.log10(Math.max(power(k[0], k[1], k[2]), tiny) / Math.max(power(k[3], k[4], k[5]), tiny));
  };
  const responseOf = (bands) => {
    const filters = bands.filter(isAudible).map(biquad);
    return (freq) => filters.reduce((sum, k) => sum + level(k, freq), 0);
  };

  // ---------- Drawing ----------
  const SVG_NS = "http://www.w3.org/2000/svg";
  const chart = document.getElementById("eq-chart");
  const add = (parent, tag, attrs, text) => {
    const node = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach((key) => node.setAttribute(key, attrs[key]));
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  };
  const signed = (value) => {
    const text = compact(Math.abs(Number(value.toFixed(1))));
    return text === "0" ? "0" : (value < 0 ? "−" : "+") + text;
  };
  const hertz = (freq) => (freq >= 1000 ? compact(Number((freq / 1000).toFixed(2))) + " kHz" : compact(Number(freq.toFixed(1))) + " Hz");

  const draw = (eq) => {
    const width = Math.max(240, Math.round(chart.clientWidth)), height = width < 560 ? 230 : 330;
    const left = 34, right = width - 10, top = 14, bottom = height - 26;
    const response = responseOf(eq.bands);
    const steps = 320;
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const freq = 20 * Math.pow(1000, i / steps);
      points.push([freq, response(freq)]);
    }
    // Narrow peaks can fall between two steps, so the band centres are drawn too.
    eq.bands.filter(isAudible).forEach((band) => points.push([band.freq, response(band.freq)]));
    points.sort((a, b) => a[0] - b[0]);
    const highest = points.reduce((a, b) => (b[1] > a[1] ? b : a)), lowest = points.reduce((a, b) => (b[1] < a[1] ? b : a));
    const peak = Math.max(Math.abs(highest[1]), Math.min(24, Math.abs(lowest[1])));
    const limit = [6, 12, 18, 24, 36, 48].find((step) => peak <= step) || 60;
    const x = (freq) => left + (right - left) * Math.log(freq / 20) / Math.log(1000);
    const y = (db) => top + (bottom - top) * (limit - clamp(db, -limit, limit)) / (2 * limit);

    chart.replaceChildren();
    chart.setAttribute("viewBox", "0 0 " + width + " " + height);
    chart.setAttribute("height", String(height));
    chart.setAttribute("aria-label", eq.bands.some(isAudible)
      ? "EQ curve from 20 Hz to 20 kHz. Highest point " + signed(highest[1]) + " dB at " + hertz(highest[0]) +
        ", lowest point " + signed(lowest[1]) + " dB at " + hertz(lowest[0]) + "."
      : "Flat EQ curve from 20 Hz to 20 kHz.");
    const defs = add(chart, "defs", {});
    const fade = add(defs, "linearGradient", { id: "eq-fade", x1: "0", y1: "0", x2: "0", y2: "1" });
    [["0", "0.34"], ["0.5", "0.04"], ["1", "0.34"]].forEach(([offset, opacity]) =>
      add(fade, "stop", { class: "eq-stop", offset, "stop-opacity": opacity }));
    [-limit, -limit / 2, 0, limit / 2, limit].forEach((db) => {
      add(chart, "line", { class: db === 0 ? "eq-zero" : "eq-grid", x1: left, x2: right, y1: y(db), y2: y(db) });
      add(chart, "text", { class: "eq-tick", x: left - 6, y: y(db) + 4, "text-anchor": "end" }, signed(db));
    });
    [[20, "20"], [100, "100"], [1000, "1k"], [10000, "10k"], [20000, "20k"]].forEach(([freq, label]) => {
      add(chart, "line", { class: "eq-grid", x1: x(freq), x2: x(freq), y1: top, y2: bottom });
      if (freq === 10000 && width < 420) return;
      const anchor = freq === 20 ? "start" : freq === 20000 ? "end" : "middle";
      add(chart, "text", { class: "eq-tick", x: x(freq), y: height - 6, "text-anchor": anchor }, label);
    });
    const path = "M" + points.map(([freq, db]) => x(freq).toFixed(1) + " " + y(db).toFixed(1)).join("L");
    add(chart, "path", { class: "eq-fill", fill: "url(#eq-fade)", d: path + "L" + right + " " + y(0) + "L" + left + " " + y(0) + "Z" });
    add(chart, "path", { class: "eq-line", d: path });
    eq.bands.filter(isAudible).forEach((band) =>
      add(chart, "circle", { class: "eq-dot", cx: x(band.freq).toFixed(1), cy: y(response(band.freq)).toFixed(1), r: "4.5" }));
  };

  // ---------- Page ----------
  const byId = (id) => document.getElementById(id);
  const main = byId("main"), status = byId("eq-status"), open = byId("eq-open"), copy = byId("eq-copy");
  const isAndroid = /Android/i.test(navigator.userAgent);
  let shown = null;

  const show = (view) => ["eq-view", "eq-empty", "eq-broken"].forEach((id) => { byId(id).hidden = id !== view; });
  const count = (n, word) => n + " " + word + (n === 1 ? "" : "s");

  const fillTable = (bands) => {
    byId("eq-bands").replaceChildren(...bands.map((band) => {
      const row = document.createElement("tr");
      if (!band.on) row.className = "is-off";
      const type = TYPES[band.type][0] + (band.on ? "" : " (off)");
      [type, hertz(band.freq), usesGain(band) ? signed(band.gain) + " dB" : "none", compact(Number(band.q.toFixed(2)))].forEach((text, i) => {
        const cell = document.createElement(i ? "td" : "th");
        if (!i) cell.scope = "row";
        cell.textContent = text;
        row.appendChild(cell);
      });
      return row;
    }));
  };

  const render = () => {
    const eq = readLink();
    status.textContent = "";
    shown = typeof eq === "string" ? null : eq;
    if (!shown) {
      document.title = "Shared EQ · OpenEQ";
      show(eq === "empty" ? "eq-empty" : "eq-broken");
      return;
    }
    const name = eq.name || "Shared EQ";
    document.title = name + " · OpenEQ";
    byId("eq-name").textContent = name;
    byId("eq-summary").textContent = count(eq.bands.length, "band") + ", preamp " + signed(eq.preamp) + " dB";
    const notes = [];
    if (eq.newer) notes.push("This link was made by a newer OpenEQ version, so some details may be missing.");
    if (eq.skipped) notes.push(count(eq.skipped, "band") + " could not be shown and " + (eq.skipped === 1 ? "is" : "are") + " left out.");
    byId("eq-note").textContent = notes.join(" ");
    byId("eq-note").hidden = !notes.length;
    byId("eq-table").hidden = !eq.bands.length;
    byId("eq-flat").hidden = !!eq.bands.length;
    fillTable(eq.bands);
    if (isAndroid) {
      open.href = "intent://eq?" + writeQuery(eq) + "#Intent;scheme=openeq;package=" + APP +
        ";S.browser_fallback_url=" + encodeURIComponent(RELEASES) + ";end";
    }
    show("eq-view");
    draw(eq);
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const box = document.createElement("textarea");
      box.value = text;
      box.className = "eq-copybox";
      document.body.appendChild(box);
      box.select();
      let done = false;
      try { done = document.execCommand("copy"); } catch (err) {}
      box.remove();
      copy.focus();
      return done;
    }
  };

  open.hidden = !isAndroid;
  copy.classList.add(isAndroid ? "btn-tonal" : "btn-filled");
  byId("eq-hint-android").hidden = !isAndroid;
  byId("eq-hint-other").hidden = isAndroid;
  copy.addEventListener("click", async () => {
    if (!shown) return;
    const done = await copyText(PAGE + writeQuery(shown));
    status.textContent = done ? "Link copied" : "Your browser blocked copying. Copy the address from the address bar.";
  });
  // "#main" would replace the EQ in the address, so the skip link only moves the focus.
  document.querySelector(".skip-link").addEventListener("click", (ev) => {
    ev.preventDefault();
    main.focus();
  });
  window.addEventListener("hashchange", render);
  let lastWidth = 0;
  new ResizeObserver(() => {
    if (!shown || chart.clientWidth === lastWidth) return;
    lastWidth = chart.clientWidth;
    draw(shown);
  }).observe(chart.parentElement);
  render();
})();
