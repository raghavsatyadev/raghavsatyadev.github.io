/* Sample 2 · Precision Dark Studio */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const wide = matchMedia("(min-width: 960px)");
  const THEME_KEY = "sample2-theme";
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
  function observeVisible(el, cb) {
    if (!el || !("IntersectionObserver" in window)) { cb(true); return; }
    new IntersectionObserver((es) => cb(es[es.length - 1].isIntersecting)).observe(el);
  }

  /* ---------- Theme ---------- */
  const themeBtn = $("[data-theme-toggle]");
  function setTheme(t) {
    root.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* storage off */ }
    themeBtn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = t === "dark" ? "#090a0f" : "#fafbfc";
  }
  const toggleTheme = () => setTheme(root.dataset.theme === "light" ? "dark" : "light");
  themeBtn.addEventListener("click", toggleTheme);
  setTheme(root.dataset.theme === "light" ? "light" : "dark");

  /* ---------- Shortcut labels ---------- */
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  if (isMac) $$("[data-mod]").forEach((k) => { k.textContent = "⌘K"; });

  /* ---------- Hero deck depth ---------- */
  const deckInner = $("[data-deck] .deck-inner");
  if (deckInner) {
    let tx = 0, ty = 0, deckVisible = false;
    const paint = frame(() => {
      deckInner.style.setProperty("--rx", `${tx * 7}deg`);
      deckInner.style.setProperty("--ry", `${-ty * 5}deg`);
      deckInner.style.setProperty("--sy", `${Math.min(window.scrollY * 0.06, 36)}px`);
    });
    const queue = () => { if (deckVisible && !reduced.matches && !document.hidden) paint.queue(); };
    observeVisible($("[data-deck]"), (v) => { deckVisible = v; if (v) queue(); else paint.cancel(); });
    window.addEventListener("pointermove", (e) => {
      if (!finePointer.matches) return;
      tx = e.clientX / innerWidth - 0.5;
      ty = e.clientY / innerHeight - 0.5;
      queue();
    }, { passive: true });
    window.addEventListener("scroll", queue, { passive: true });
    clearFx.push(() => ["--rx", "--ry", "--sy"].forEach((k) => deckInner.style.removeProperty(k)));
  }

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
      if (v.paused) { delete v.dataset.userPaused; playSafe(v); }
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
  function place() {
    panels.forEach((p, i) => {
      const slot = $(".ch-slot", chapters[i]);
      if (wide.matches && host) { if (p.parentElement !== host) host.insertBefore(p, host.firstChild); }
      else if (p.parentElement !== slot) slot.appendChild(p);
    });
    setActive(active);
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
    }, { threshold: 0.35 });
    panels.forEach((p) => panelIO.observe(p));
  }

  // Subtle parallax on the pinned stage.
  const parallax = frame(() => {
    const r = theater.getBoundingClientRect();
    const prog = Math.min(Math.max(-r.top / Math.max(r.height - innerHeight, 1), 0), 1);
    host.style.setProperty("--par", `${(0.5 - prog) * 18}px`);
  });
  window.addEventListener("scroll", () => {
    if (!theaterVisible || reduced.matches || !wide.matches || !host || document.hidden) return;
    parallax.queue();
  }, { passive: true });
  clearFx.push(() => { if (host) host.style.removeProperty("--par"); });
  observeVisible(theater, (v) => { theaterVisible = v; if (!v) parallax.cancel(); syncVideos(); });

  /* ---------- Card spotlight + tilt ---------- */
  const cards = $$(".matrix .card");
  let rectEpoch = 0; // bumped on scroll/resize so cached card rects are re-measured
  const bump = () => { rectEpoch++; };
  window.addEventListener("scroll", bump, { passive: true });
  window.addEventListener("resize", bump);
  cards.forEach((card) => {
    let rect = null, epoch = -1, px = 0, py = 0;
    const move = frame(() => {
      if (!rect || epoch !== rectEpoch) { rect = card.getBoundingClientRect(); epoch = rectEpoch; }
      const x = (px - rect.left) / rect.width, y = (py - rect.top) / rect.height;
      card.style.setProperty("--mx", `${x * 100}%`);
      card.style.setProperty("--my", `${y * 100}%`);
      if (finePointer.matches && !reduced.matches) {
        card.style.setProperty("--ty", `${(x - 0.5) * 7}deg`);
        card.style.setProperty("--tx", `${(0.5 - y) * 7}deg`);
      }
    });
    card.addEventListener("pointerenter", () => { rect = null; });
    card.addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; move.queue(); }, { passive: true });
    card.addEventListener("pointerleave", () => {
      move.cancel(); rect = null;
      card.style.setProperty("--tx", "0deg");
      card.style.setProperty("--ty", "0deg");
    });
  });
  clearFx.push(() => cards.forEach((c) => { c.style.removeProperty("--tx"); c.style.removeProperty("--ty"); }));

  /* ---------- Matrix filters ---------- */
  const tabs = $$(".filters [data-filter]");
  const status = $("[data-filter-status]");
  function applyFilter(filter, label) {
    const tokens = filter.split(" ");
    let shown = 0;
    cards.forEach((c) => {
      const tags = c.dataset.tags.split(" ");
      const ok = filter === "all" || tokens.some((t) => tags.includes(t));
      c.hidden = !ok;
      if (ok) shown++;
    });
    tabs.forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.filter === filter)));
    if (status) status.textContent = `Showing ${shown} of ${cards.length}${filter === "all" ? "" : " · " + label}`;
  }
  tabs.forEach((t) => t.addEventListener("click", () => applyFilter(t.dataset.filter, t.textContent.trim())));

  /* ---------- Command palette ---------- */
  const dlg = $("#cmdk");
  const input = $("#cmdk-input");
  const list = $("#cmdk-list");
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
    { group: "Go to", title: "Design sample 1", hint: "/sample/1/", icon: "1", keys: "sample design", run: () => go("/sample/1/") },
    { group: "Go to", title: "Design sample 3", hint: "/sample/3/", icon: "3", keys: "sample design", run: () => go("/sample/3/") },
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
    if (reduced.matches) { frames.forEach((f) => f.cancel()); clearFx.forEach((fn) => fn()); }
    syncVideos();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) frames.forEach((f) => f.cancel());
    syncVideos();
  });
})();
