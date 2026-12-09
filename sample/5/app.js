/* Sample 5 · Showcase Studio (Sample 2 page logic; the hero lives in hero.js) */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const wide = matchMedia("(min-width: 960px)");
  const THEME_KEY = "sample5-theme";
  const onChange = (mq, fn) => (mq.addEventListener ? mq.addEventListener("change", fn) : mq.addListener(fn));

  // rAF helpers: every frame loop registers here so it can be cancelled when the tab hides or motion is reduced.
  const frames = [];
  const clearFx = [];
  function frame(fn) {
    let id = 0;
    const f = {
      queue() { if (!id) id = requestAnimationFrame(() => { id = 0; fn(); }); },
      cancel() { if (id) { cancelAnimationFrame(id); id = 0; } }
    };
    frames.push(f);
    return f;
  }
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const put = (el, vars) => { for (const k in vars) el.style.setProperty(k, vars[k]); };
  const unset = (el, keys) => keys.forEach((k) => el.style.removeProperty(k));
  const motionOk = () => !reduced.matches && !document.hidden;
  function observeVisible(el, cb) {
    if (!el || !("IntersectionObserver" in window)) { cb(true); return; }
    new IntersectionObserver((es) => cb(es[es.length - 1].isIntersecting)).observe(el);
  }

  /* ---------- Theme ---------- */
  const themeBtn = $("[data-theme-toggle]");
  // Theme-paired screenshots and videos (theme-media.js, loaded before this file).
  const media = window.ThemeMedia;
  function setTheme(t, user) {
    root.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* storage off */ }
    themeBtn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = t === "dark" ? "#090a0f" : "#fafbfc";
    if (user && media) media.prepareSwitch(t, { timeoutMs: 250 });
  }
  const toggleTheme = () => setTheme(root.dataset.theme === "light" ? "dark" : "light", true);
  themeBtn.addEventListener("click", toggleTheme);
  setTheme(root.dataset.theme === "light" ? "light" : "dark");
  if (media) media.init();

  /* ---------- Shortcut labels ---------- */
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  if (isMac) $$("[data-mod]").forEach((k) => { k.textContent = "⌘K"; });

  /* ---------- Theater: views, placement, active chapter ---------- */
  const chapters = $$(".chapter");
  const panels = $$(".stage-panel");
  const host = $("[data-stage-host]");
  const countEl = $("[data-stage-count]");
  const barEl = $("[data-stage-bar]");
  const statusEl = $("[data-stage-status]");
  const theater = $(".theater");
  const visiblePanels = new Set();
  let active = 0;
  let theaterVisible = false;

  function panelShown(p) {
    if (document.hidden) return false;
    if (p.parentElement === host) return theaterVisible && p.classList.contains("is-active");
    return visiblePanels.has(p);
  }
  const playSafe = (v) => { const r = v.play(); if (r && r.catch) r.catch(() => {}); };
  function syncVideos() {
    $$(".stage-panel video").forEach((v) => {
      const on = v.closest(".v").classList.contains("is-on") && panelShown(v.closest(".stage-panel"));
      // A view just shown loads its parked theme file (also with reduced motion or a user pause).
      if (on && media && v.dataset.pendingSrc) media.hydrate(v.closest(".v") || v);
      if (reduced.matches) { v.controls = true; if (!on && !v.paused) v.pause(); return; }
      v.controls = false;
      if (on && v.dataset.userPaused !== "1") playSafe(v); else if (!v.paused) v.pause();
    });
  }
  // WCAG 2.2.2: every autoplaying theater video has its own pause/play button.
  $$("[data-vid-toggle]").forEach((btn) => {
    const v = $("video", btn.parentElement);
    const paint = () => {
      btn.dataset.state = v.paused ? "paused" : "playing";
      btn.setAttribute("aria-label", v.paused ? "Play video" : "Pause video");
    };
    v.addEventListener("play", paint);
    v.addEventListener("pause", paint);
    btn.addEventListener("click", () => {
      if (v.paused) {
        delete v.dataset.userPaused;
        if (media && v.dataset.pendingSrc) media.hydrate(v.parentElement || v);
        playSafe(v);
      }
      else { v.dataset.userPaused = "1"; v.pause(); }
    });
    onChange(reduced, () => { btn.hidden = reduced.matches; });
    btn.hidden = reduced.matches;
    paint();
  });
  function setView(panel, view) {
    panel.dataset.view = view;
    $$("[data-v]", panel).forEach((el) => el.classList.toggle("is-on", el.dataset.v === view));
    $$(".pills button", panel).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.set === view)));
    syncVideos();
  }
  panels.forEach((p) => {
    setView(p, p.dataset.view);
    $$(".pills button", p).forEach((b) => b.addEventListener("click", () => setView(p, b.dataset.set)));
  });

  function setActive(i) {
    active = i;
    chapters.forEach((c, n) => c.classList.toggle("is-active", n === i));
    panels.forEach((p, n) => p.classList.toggle("is-active", n === i));
    if (countEl) countEl.textContent = `0${i + 1} / 0${chapters.length}`;
    if (barEl) barEl.style.setProperty("--p", String((i + 1) / chapters.length));
    if (statusEl) statusEl.textContent = `Flagship ${i + 1} of ${chapters.length}: ${$(".ch-num span", chapters[i]).textContent}`;
    syncVideos();
  }

  // Stage parallax. Desktop: pinned host drifts (+-36px) and inner layers (grid / frames / watch) slide at distinct speeds.
  // Mobile: each visible panel pitches in 3D and its grid, device frames and (ch. 04) phone vs watch glide independently.
  const PX_VARS = ["--par", "--bg-y", "--fg-y", "--watch-y", "--px-rx"];
  const parallax = frame(() => {
    if (wide.matches) {
      const r = theater.getBoundingClientRect();
      const t = 0.5 - clamp(-r.top / Math.max(r.height - innerHeight, 1), 0, 1);
      put(host, { "--par": `${t * 72}px`, "--bg-y": `${t * -56}px`, "--fg-y": `${t * 44}px`, "--watch-y": `${t * -64}px` });
      return;
    }
    // Read pass (rects of the unrotated slots, so the pitch never feeds back), then write pass: no interleaving.
    const h = innerHeight;
    const reads = Array.from(visiblePanels, (p) => {
      const r = (p.parentElement || p).getBoundingClientRect();
      return { p, n: clamp((r.top + r.height / 2 - h * 0.5) / (h * 0.6), -1, 1) };
    });
    reads.forEach(({ p, n }) => {
      const duo = p.classList.contains("stage-duo");
      put(p, { // +-14px max so devices never clip the chrome bar or cover the view pills
        "--px-rx": `${n > 0 ? -7 * n : -5 * n}deg`, "--bg-y": `${n * -30}px`,
        "--fg-y": `${n * (duo ? -14 : 14)}px`, "--watch-y": `${duo ? n * 14 : 0}px`
      });
    });
  });
  const queuePx = () => { if (host && motionOk() && (wide.matches ? theaterVisible : visiblePanels.size)) parallax.queue(); };
  const clearPx = () => { if (host) unset(host, PX_VARS); panels.forEach((p) => unset(p, PX_VARS)); };
  function place() {
    clearPx();
    panels.forEach((p, i) => {
      const slot = $(".ch-slot", chapters[i]);
      if (wide.matches && host) { if (p.parentElement !== host) host.insertBefore(p, host.firstChild); }
      else if (p.parentElement !== slot) slot.appendChild(p);
    });
    setActive(active);
    queuePx();
  }
  onChange(wide, place);
  place();

  if ("IntersectionObserver" in window) {
    const chapterIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) setActive(chapters.indexOf(e.target)); });
    }, { rootMargin: "-45% 0px -45% 0px" });
    chapters.forEach((c) => chapterIO.observe(c));
    const panelIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) visiblePanels.add(e.target); else visiblePanels.delete(e.target); });
      syncVideos();
      queuePx();
    }, { threshold: 0.35 });
    panels.forEach((p) => panelIO.observe(p));
  }

  window.addEventListener("scroll", queuePx, { passive: true });
  window.addEventListener("resize", queuePx);
  clearFx.push(clearPx);
  observeVisible(theater, (v) => { theaterVisible = v; if (v) queuePx(); else parallax.cancel(); syncVideos(); });

  /* ---------- Matrix: 3D scroll wave + hover / touch tilt ---------- */
  const matrix = $("#matrix");
  const grid = $(".matrix");
  const cards = $$(".matrix .card");
  const CARD_VARS = ["--tx", "--ty", "--sc", "--ix", "--iy", "--glare-o", "--mx", "--my"];
  const RESTING = { "--tx": "0deg", "--ty": "0deg", "--sc": "1", "--ix": "0px", "--iy": "0px", "--glare-o": "0" };
  let rectEpoch = 0; // bumped on scroll/resize so cached card rects are re-measured
  let matrixVisible = false;
  // Layout box from untransformed offsets, so card tilt never feeds back into its own measurement.
  const layoutRect = (card, g) => ({ left: g.left + card.offsetLeft, top: g.top + card.offsetTop, width: card.offsetWidth, height: card.offsetHeight });

  const wave = frame(() => {
    // Read pass: all layout reads first (one layout), then a write pass with no reads in between.
    const g = grid.getBoundingClientRect(), h = innerHeight, reads = [];
    let i = 0;
    cards.forEach((card) => {
      if (card.hidden) return;
      const k = i++ % 2 === 0 ? 1 : -1;
      if (card.dataset.active === "1") return;
      reads.push({ card, k, n: clamp((g.top + card.offsetTop + card.offsetHeight / 2 - h * 0.5) / (h * 0.55), -1, 1) });
    });
    reads.forEach(({ card, k, n }) => {
      const sweep = (n + 1) / 2;
      put(card, {
        "--tx": `${n > 0 ? -12 * n : -9 * n}deg`, "--ty": `${k * n * 4.5}deg`, "--sc": String(1 - Math.abs(n) * 0.05),
        "--iy": `${n * -12}px`, "--ix": `${-k * n * 6}px`,
        "--mx": `${20 + sweep * 60}%`, "--my": `${15 + sweep * 70}%`,
        "--glare-o": String(Math.max(0, 1 - Math.abs(n) * 1.15) * 0.85)
      });
    });
  });
  const queueWave = () => { if (matrixVisible && motionOk()) wave.queue(); };
  window.addEventListener("scroll", () => { rectEpoch++; queueWave(); }, { passive: true });
  window.addEventListener("resize", () => { rectEpoch++; queueWave(); });
  observeVisible(matrix, (v) => { matrixVisible = v; if (v) queueWave(); else wave.cancel(); });

  const resetCards = []; // per-card cleanup hooks (pending frame / settle timer / cached rect)
  cards.forEach((card) => {
    let rect = null, epoch = -1, px = 0, py = 0, kind = "mouse", settleTimer = 0;
    resetCards.push(() => { move.cancel(); clearTimeout(settleTimer); rect = null; epoch = -1; });
    const move = frame(() => {
      if (!rect || epoch !== rectEpoch) { rect = layoutRect(card, grid.getBoundingClientRect()); epoch = rectEpoch; }
      const x = clamp((px - rect.left) / rect.width, 0, 1), y = clamp((py - rect.top) / rect.height, 0, 1);
      const vars = { "--mx": `${x * 100}%`, "--my": `${y * 100}%` };
      if (!reduced.matches) {
        const touch = kind === "touch", tilt = touch ? 16 : 21, shift = touch ? 16 : 20;
        Object.assign(vars, {
          "--ty": `${(x - 0.5) * tilt}deg`, "--tx": `${(0.5 - y) * tilt}deg`, "--sc": touch ? "1" : "1.02",
          "--ix": `${-(x - 0.5) * shift}px`, "--iy": `${-(y - 0.5) * shift}px`, "--glare-o": "1"
        });
      }
      put(card, vars);
    });
    const engage = (e) => {
      kind = e.pointerType === "touch" ? "touch" : "mouse";
      px = e.clientX; py = e.clientY;
      clearTimeout(settleTimer); delete card.dataset.settle;
      card.dataset.active = "1";
      move.queue();
    };
    const release = () => {
      move.cancel(); rect = null;
      if (card.dataset.active !== "1") return;
      delete card.dataset.active;
      card.dataset.settle = "1";
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { delete card.dataset.settle; }, 450);
      if (matrixVisible && motionOk()) wave.queue();
      else if (reduced.matches) unset(card, CARD_VARS);
      else put(card, RESTING);
    };
    card.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") engage(e); });
    card.addEventListener("pointerdown", engage, { passive: true });
    card.addEventListener("pointermove", (e) => {
      if (card.dataset.active !== "1") { engage(e); return; }
      px = e.clientX; py = e.clientY; move.queue();
    }, { passive: true });
    card.addEventListener("pointerleave", release);
    card.addEventListener("pointerup", (e) => { if (e.pointerType === "touch") release(); });
    card.addEventListener("pointercancel", release);
  });
  clearFx.push(() => cards.forEach((c) => { unset(c, CARD_VARS); delete c.dataset.active; delete c.dataset.settle; }));

  /* ---------- Matrix filters ---------- */
  const tabs = $$(".filters [data-filter]");
  const status = $("[data-filter-status]");
  function applyFilter(filter, label) {
    const tokens = filter.split(" ");
    let shown = 0;
    resetCards.forEach((fn) => fn());
    cards.forEach((c) => {
      delete c.dataset.active; delete c.dataset.settle; // hidden cards must not keep a stale hover tilt
      const tags = c.dataset.tags.split(" ");
      const ok = filter === "all" || tokens.some((t) => tags.includes(t));
      c.hidden = !ok;
      if (ok) shown++;
    });
    tabs.forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.filter === filter)));
    if (status) status.textContent = `Showing ${shown} of ${cards.length}${filter === "all" ? "" : " · " + label}`;
    rectEpoch++; queueWave();
  }
  tabs.forEach((t) => t.addEventListener("click", () => applyFilter(t.dataset.filter, t.textContent.trim())));

  /* ---------- Command palette ---------- */
  const dlg = $("#cmdk");
  const input = $("#cmdk-input");
  const list = $("#cmdk-list");
  const cmdkStatus = $("[data-cmdk-status]");
  let announceId = 0;
  // Debounced so screen readers hear the settled count, not every keystroke.
  const announce = (msg) => {
    clearTimeout(announceId);
    announceId = setTimeout(() => { if (cmdkStatus && dlg.open) cmdkStatus.textContent = msg; }, 350);
  };
  let lastFocus = null, results = [], sel = 0, focusMoved = false;

  const scrollToId = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" });
    return el;
  };
  // In-page commands move focus to their target; the dialog's close handler must not steal it back.
  const focusEl = (el) => {
    if (!el) return;
    if (!el.matches("a[href], button, input, select, textarea, [tabindex]")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
    focusMoved = true;
  };
  const jump = (id) => () => focusEl(scrollToId(id));
  const go = (href) => { location.href = href; };
  const platform = (tag, label) => () => {
    applyFilter(tag, label);
    scrollToId("matrix");
    focusEl(tabs.find((t) => t.dataset.filter === tag) || status);
  };
  const linkFrom = (sel) => { const a = $(sel); return a ? a.getAttribute("href") : "#contact"; };

  const commands = [];
  cards.forEach((c) => {
    const name = $("h3", c).textContent.trim();
    const badge = $(".badge", c).textContent.trim();
    commands.push({ group: "Projects", title: name, hint: badge, icon: name[0], keys: c.dataset.tags, run: () => go(c.getAttribute("href")) });
  });
  // Showcase slides: switch the hero build (hero.js listens for "hx:go"), then bring the hero and its tab into focus.
  document.querySelectorAll("[data-hx-go]").forEach((t) => {
    const name = t.getAttribute("aria-label");
    commands.push({ group: "Showcase", title: `Show ${name} in the hero`, hint: "hero", icon: "◆", keys: `showcase hero slide build ${name}`, run: () => {
      document.dispatchEvent(new CustomEvent("hx:go", { detail: +t.dataset.hxGo }));
      scrollToId("top");
      focusEl(t);
    } });
  });
  [["Android", "android"], ["Desktop", "desktop"], ["On-Device AI", "ai"], ["Wear OS", "wear"], ["DevTools", "devtools"]].forEach(([label, tag]) => {
    commands.push({ group: "Filter by platform", title: `Show ${label} projects`, hint: "filter", icon: "#", keys: `platform ${tag}`, run: platform(tag, label) });
  });
  commands.push(
    { group: "Actions", title: "Toggle light / dark theme", hint: "theme", icon: "◐", keys: "theme mode light dark", run: toggleTheme },
    { group: "Actions", title: "Show all projects", hint: "filter", icon: "#", keys: "reset clear all", run: platform("all", "All") },
    { group: "Actions", title: "Send an email", hint: "mailto", icon: "@", keys: "contact mail hire", run: () => go(linkFrom(".term-links a[href^='mailto:']")) },
    { group: "Jump to", title: "Flagship theater", hint: "#theater", icon: "↓", keys: "section chapters", run: jump("theater") },
    { group: "Jump to", title: "Experience timeline", hint: "#timeline", icon: "↓", keys: "section career work", run: jump("timeline") },
    { group: "Jump to", title: "Writing", hint: "#writing", icon: "↓", keys: "section blog posts", run: jump("writing") },
    { group: "Jump to", title: "Contact terminal", hint: "#contact", icon: "↓", keys: "section email", run: jump("contact") },
    { group: "Go to", title: "Sample 1", hint: "/sample/1/", icon: "1", keys: "sample design", run: () => go("/sample/1/") },
    { group: "Go to", title: "Sample 2 · Precision Dark Studio", hint: "/sample/2/", icon: "2", keys: "sample design dark studio", run: () => go("/sample/2/") },
    { group: "Go to", title: "Sample 3", hint: "/sample/3/", icon: "3", keys: "sample design", run: () => go("/sample/3/") },
    { group: "Go to", title: "Sample 4 · Studio Scroll", hint: "/sample/4/", icon: "4", keys: "sample design studio scroll", run: () => go("/sample/4/") },
    { group: "Go to", title: "Sample 5 · Showcase Studio (this page)", hint: "/sample/5/", icon: "5", keys: "sample design showcase hero", run: () => go("/sample/5/") },
    { group: "Go to", title: "All design samples", hint: "/sample/", icon: "▦", keys: "samples index compare", run: () => go("/sample/") },
    { group: "Go to", title: "Blog", hint: "/blog/", icon: "✎", keys: "posts writing", run: () => go("/blog/") },
    { group: "Go to", title: "Live portfolio", hint: "/", icon: "~", keys: "home site", run: () => go("/") },
    { group: "Go to", title: "GitHub", hint: "github", icon: "⌥", keys: "code source", run: () => go(linkFrom(".term-links a[href*='github.com']")) },
    { group: "Go to", title: "LinkedIn", hint: "linkedin", icon: "in", keys: "profile", run: () => go(linkFrom(".term-links a[href*='linkedin.com']")) }
  );

  // Subsequence fuzzy match: rewards word starts and consecutive hits.
  function fuzzy(q, text) {
    const t = text.toLowerCase();
    let ti = 0, score = 0, prev = -2;
    const hits = [];
    for (const ch of q) {
      if (ch === " ") continue;
      const at = t.indexOf(ch, ti);
      if (at < 0) return null;
      score += 1 + (at === prev + 1 ? 3 : 0) + (at === 0 || /[\s\-·/]/.test(t[at - 1]) ? 2 : 0);
      hits.push(at); prev = at; ti = at + 1;
    }
    return { score: score - t.length * 0.01, hits };
  }
  const esc = (c) => c.replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  function highlight(text, hits) {
    const set = new Set(hits);
    return Array.from(text).map((c, i) => (set.has(i) ? `<mark>${esc(c)}</mark>` : esc(c))).join("");
  }

  function render() {
    const q = input.value.trim().toLowerCase();
    results = [];
    commands.forEach((c) => {
      if (!q) { results.push({ c, hits: [], score: 0 }); return; }
      const m = fuzzy(q, c.title);
      const k = m ? null : fuzzy(q, `${c.keys} ${c.hint} ${c.group}`);
      if (m) results.push({ c, hits: m.hits, score: m.score + 10 });
      else if (k) results.push({ c, hits: [], score: k.score });
    });
    if (q) results.sort((a, b) => b.score - a.score);
    sel = Math.min(sel, Math.max(results.length - 1, 0));
    list.innerHTML = "";
    if (!results.length) {
      const li = document.createElement("li");
      li.className = "cmdk-empty"; li.setAttribute("role", "presentation");
      li.textContent = `No results for “${input.value.trim()}”`;
      list.appendChild(li);
      input.removeAttribute("aria-activedescendant");
      if (q) announce(`No results for ${input.value.trim()}`);
      return;
    }
    let group = "";
    results.forEach((r, i) => {
      if (!q && r.c.group !== group) {
        group = r.c.group;
        const g = document.createElement("li");
        g.className = "cmdk-group"; g.setAttribute("role", "presentation"); g.textContent = group;
        list.appendChild(g);
      }
      const li = document.createElement("li");
      li.className = "cmdk-item"; li.id = `cmdk-opt-${i}`; li.setAttribute("role", "option");
      li.innerHTML = `<span class="ic" aria-hidden="true"></span><span class="t">${highlight(r.c.title, r.hits)}</span><span class="h"></span>`;
      $(".ic", li).textContent = r.c.icon;
      $(".h", li).textContent = r.c.hint;
      li.addEventListener("pointermove", () => { if (sel !== i) select(i, false); });
      li.addEventListener("click", () => run(i));
      list.appendChild(li);
    });
    select(sel, false);
    if (q) announce(`${results.length} ${results.length === 1 ? "result" : "results"}`);
  }
  function select(i, scroll = true) {
    if (!results.length) return;
    sel = (i + results.length) % results.length;
    $$(".cmdk-item", list).forEach((el, n) => el.setAttribute("aria-selected", String(n === sel)));
    const el = document.getElementById(`cmdk-opt-${sel}`);
    input.setAttribute("aria-activedescendant", el.id);
    if (scroll) el.scrollIntoView({ block: "nearest" });
  }
  function run(i) {
    const r = results[i];
    if (!r) return;
    closePalette();
    r.c.run();
  }
  function openPalette() {
    if (dlg.open) return;
    lastFocus = document.activeElement; focusMoved = false;
    input.value = ""; sel = 0; render();
    dlg.showModal();
    input.focus();
  }
  function closePalette() { if (dlg.open) dlg.close(); }

  dlg.addEventListener("close", () => {
    clearTimeout(announceId); // Esc closes without closePalette, so reset the live region here
    if (cmdkStatus) cmdkStatus.textContent = "";
    if (!focusMoved && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    focusMoved = false;
  });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) closePalette(); });
  input.addEventListener("input", () => { sel = 0; render(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); select(sel + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); select(sel - 1); }
    else if (e.key === "Home") { e.preventDefault(); select(0); }
    else if (e.key === "End") { e.preventDefault(); select(results.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); run(sel); }
  });
  $$("[data-cmdk-open]").forEach((b) => b.addEventListener("click", openPalette));
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (dlg.open) closePalette(); else openPalette();
    }
  });

  /* ---------- Motion + tab visibility ---------- */
  onChange(reduced, () => {
    if (reduced.matches) {
      $$(".stage-panel video").forEach((v) => { if (!v.paused) v.pause(); });
      frames.forEach((f) => f.cancel()); clearFx.forEach((fn) => fn());
    } else window.dispatchEvent(new Event("scroll")); // motion re-enabled: repaint scroll-driven layers
    syncVideos();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) frames.forEach((f) => f.cancel());
    else window.dispatchEvent(new Event("scroll"));
    syncVideos();
  });
})();
