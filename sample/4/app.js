/* Sample 4 · Studio Scroll — one requestAnimationFrame scroll engine plus the hero, studio, bench and marquee controllers. */
(function () {
  "use strict";
  var D = window.SAMPLE4;
  if (!D) return;
  var doc = document;
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  var mqReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var mqMobile = window.matchMedia("(max-width: 767px)");
  var reduced = mqReduce.matches;
  var metaTheme = $('meta[name="theme-color"]');

  /* ---------- math ---------- */
  function clamp(v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function smoothstep(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- engine: read everything first, then write ---------- */
  var drivers = [], running = false, idle = 0, vel = 0, vh = window.innerHeight, lastY = window.scrollY;
  function pinProgress(rect) { var span = rect.height - vh; return span > 0 ? clamp(-rect.top / span) : (rect.top < 0 ? 1 : 0); }
  function drive(section, fn) {
    var d = { el: section, fn: fn, on: true, rect: null };
    drivers.push(d);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) { d.on = es[es.length - 1].isIntersecting; kick(); }, { rootMargin: "25% 0px" }).observe(section);
    }
    return d;
  }
  function frame() {
    var y = window.scrollY, dy = y - lastY, i, d;
    lastY = y;
    vel = lerp(vel, dy, 0.16);
    for (i = 0; i < drivers.length; i++) { d = drivers[i]; if (d.on) d.rect = d.el.getBoundingClientRect(); }
    for (i = 0; i < drivers.length; i++) { d = drivers[i]; if (d.on && d.rect) d.fn(d.rect, vel); }
    var heroBusy = heroTick();
    idle = (dy !== 0 || Math.abs(vel) > 0.05 || heroBusy) ? 0 : idle + 1;
    if (idle < 4) window.requestAnimationFrame(frame); else running = false;
  }
  function kick() { if (!running) { running = true; idle = 0; window.requestAnimationFrame(frame); } }
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", function () { vh = window.innerHeight; measureBands(); kick(); });

  /* ---------- ACT 1 · hero controller ---------- */
  var heroEl = $("[data-hero]"), stage = $("[data-stage]"), rig = $("[data-rig]"), copy = $("[data-hero-copy]");
  var wordWrap = $(".hero-word"), wordEl = $("[data-hero-word]"), viewsEl = $("[data-views]"), dock = $("[data-dock]");
  var countEl = $("[data-count]"), statusEl = $("[data-hero-status]");
  var hero = { idx: 0, view: 0, drag: 0, off: 0, wordOff: 0, dragging: false, viewsFor: -1, inView: true };
  var toneEl = heroEl;
  var ICONS = '<svg class="i-play" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M5 3l8 5-8 5z"/></svg><svg class="i-pause" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M4 3h3v10H4zM9 3h3v10H9z"/></svg>';
  function field(name) { return $('[data-f="' + name + '"]', heroEl); }
  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  function setTone(el) { toneEl = el; if (metaTheme) metaTheme.setAttribute("content", el.getAttribute("data-tone")); }
  function setMood(w) {
    var s = heroEl.style, m = w.mood;
    s.setProperty("--bg1", m.bg1); s.setProperty("--bg2", m.bg2);
    s.setProperty("--mood-ink", m.ink); s.setProperty("--mood-accent", m.accent);
    heroEl.setAttribute("data-tone", m.bg1);
    if (toneEl === heroEl) setTone(heroEl);
  }
  function fill(w, i) {
    field("kicker").textContent = pad(i + 1) + " · " + w.kicker;
    field("name").textContent = w.name; field("name").style.setProperty("--len", w.name.length);
    field("sub").textContent = w.sub;
    field("desc").textContent = w.desc;
    field("tags").innerHTML = w.tags.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
    field("statn").textContent = w.stat.n;
    field("statl").textContent = w.stat.label;
    field("platform").textContent = w.platform;
    field("privacy").textContent = w.privacy;
    field("stack").textContent = w.stack;
    field("page").href = "/projects/" + w.slug + "/";
    field("gh").href = w.gh;
    field("page").setAttribute("aria-label", "Open the " + w.name + " project page");
    field("gh").setAttribute("aria-label", w.name + " on GitHub");
    wordEl.textContent = w.word;
  }
  function devHTML(it) {
    var m = it.m, inner;
    if (m.video) {
      inner = '<video muted loop playsinline preload="none" width="' + m.w + '" height="' + m.h + '" poster="' + m.poster + '" src="' + m.src + '" aria-label="' + esc(m.alt) + '"' + (reduced ? " controls" : "") + "></video>" +
        (reduced ? "" : '<button class="vid-toggle" type="button" data-vid-toggle data-state="paused" aria-label="Play video">' + ICONS + "</button>");
    } else {
      inner = '<img src="' + m.src + '" width="' + m.w + '" height="' + m.h + '" alt="' + esc(m.alt) + '" draggable="false" decoding="async">';
    }
    return '<figure class="dev dev--' + it.kind + '" style="--ar:' + m.w + " / " + m.h + '">' + inner + "</figure>";
  }
  function syncToggle(v) {
    var b = v.parentNode.querySelector("[data-vid-toggle]");
    if (!b) return;
    var on = !v.paused;
    b.setAttribute("data-state", on ? "playing" : "paused");
    b.setAttribute("aria-label", on ? "Pause video" : "Play video");
  }
  function playSafe(v) { var p = v.play(); if (p && p.catch) p.catch(function () { syncToggle(v); }); }
  /* AUTO marks a video our code paused, so a pause the user chose is never resumed */
  var AUTO = "data-auto-paused";
  function pauseAuto() { $$("video", rig).forEach(function (v) { if (!v.paused) { v.setAttribute(AUTO, ""); v.pause(); } }); }
  function resumeAuto() {
    if (reduced || doc.hidden || !hero.inView) return;
    $$("video[" + AUTO + "]", rig).forEach(function (v) { v.removeAttribute(AUTO); playSafe(v); });
  }
  function renderRig(dir) {
    var v = D.worlds[hero.idx].views[hero.view];
    var hadFocus = rig.contains(doc.activeElement);
    $$("video", rig).forEach(function (old) { old.pause(); old.removeAttribute("src"); old.load(); });
    rig.className = "rig rig--" + v.items.map(function (i) { return i.kind; }).join("-");
    rig.innerHTML = '<div class="rig-inner">' + v.items.map(devHTML).join("") + "</div>";
    if (!reduced) { rig.style.setProperty("--dir", dir < 0 ? -1 : 1); rig.classList.add("is-enter"); }
    if (hadFocus) stage.focus({ preventScroll: true });
    var vid = $("video", rig);
    if (!vid) return;
    vid.addEventListener("play", function () { syncToggle(vid); });
    vid.addEventListener("pause", function () { syncToggle(vid); });
    if (!reduced && hero.inView && !doc.hidden) playSafe(vid);
  }
  /* rebuild the view buttons only for a new build; otherwise flip aria-pressed in place so focus stays put */
  function renderViews() {
    var btns = $$("[data-view]", viewsEl);
    if (hero.viewsFor !== hero.idx) {
      var hadFocus = viewsEl.contains(doc.activeElement);
      viewsEl.innerHTML = D.worlds[hero.idx].views.map(function (v, i) {
        return '<button type="button" data-view="' + i + '" aria-pressed="' + (i === hero.view) + '">' + esc(v.label) + "</button>";
      }).join("");
      hero.viewsFor = hero.idx;
      btns = $$("[data-view]", viewsEl);
      if (hadFocus && btns[hero.view]) btns[hero.view].focus();
      return;
    }
    btns.forEach(function (b, i) { b.setAttribute("aria-pressed", i === hero.view ? "true" : "false"); });
  }
  function show(i, dir, silent) {
    var n = D.worlds.length;
    i = (i + n) % n;
    hero.idx = i; hero.view = 0; hero.off = 0;
    var w = D.worlds[i];
    setMood(w); fill(w, i); renderViews();
    if (!(silent && $(".dev", rig))) renderRig(dir); /* boot keeps the static LCP rig from index.html */
    $$("button", dock).forEach(function (b, k) { b.setAttribute("aria-current", k === i ? "true" : "false"); });
    countEl.textContent = pad(i + 1) + " / " + pad(n);
    if (!reduced && !silent) { restart(copy, "is-swap"); restart(wordWrap, "is-swap"); }
    if (!silent) statusEl.textContent = w.name + ", build " + (i + 1) + " of " + n;
  }
  function step(d) { show(hero.idx + d, d); }

  dock.innerHTML = D.worlds.map(function (w, i) {
    return '<button type="button" data-go="' + i + '" aria-label="Show ' + esc(w.name) + ", build " + (i + 1) + " of " + D.worlds.length + '"><img src="' + w.thumb.src + '" width="' + w.thumb.w + '" height="' + w.thumb.h + '" alt="" decoding="async"><span aria-hidden="true">' + pad(i + 1) + "</span></button>";
  }).join("");
  dock.addEventListener("click", function (e) {
    var b = e.target.closest("[data-go]");
    if (b) { var to = +b.getAttribute("data-go"); if (to !== hero.idx) show(to, to > hero.idx ? 1 : -1); }
  });
  $("[data-prev]").addEventListener("click", function () { step(-1); });
  $("[data-next]").addEventListener("click", function () { step(1); });
  viewsEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-view]");
    if (!b) return;
    var to = +b.getAttribute("data-view");
    if (to === hero.view) return;
    var dir = to > hero.view ? 1 : -1;
    hero.view = to; renderViews(); renderRig(dir);
  });
  rig.addEventListener("click", function (e) {
    var b = e.target.closest("[data-vid-toggle]");
    if (!b) return;
    var v = b.parentNode.querySelector("video");
    v.removeAttribute(AUTO);
    if (v.paused) playSafe(v); else v.pause();
  });
  heroEl.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest(".topbar, video[controls]")) return;
    var n = D.worlds.length, inDock = !!e.target.closest(".dock-thumbs");
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "Home") { if (hero.idx !== 0) show(0, -1); }
    else if (e.key === "End") { if (hero.idx !== n - 1) show(n - 1, 1); }
    else return;
    e.preventDefault();
    if (inDock) { var nb = $$("button", dock)[hero.idx]; if (nb) nb.focus(); }
  });

  /* drag / swipe: 6px threshold before capture so taps on buttons still click */
  var ptr = null, dragEndAt = -1000;
  stage.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || e.target.closest("button, a, video[controls]")) return;
    ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, lx: e.clientX, lt: e.timeStamp, v: 0, active: false };
  });
  stage.addEventListener("pointermove", function (e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    var dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    if (!ptr.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { ptr = null; return; }
      if (Math.abs(dx) < 6) return;
      ptr.active = true;
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
      stage.classList.add("is-dragging");
      hero.dragging = true;
    }
    var dt = Math.max(1, e.timeStamp - ptr.lt);
    ptr.v = lerp(ptr.v, (e.clientX - ptr.lx) / dt, 0.5);
    ptr.lx = e.clientX; ptr.lt = e.timeStamp; ptr.dx = dx;
    hero.drag = dx;
    kick();
  });
  function endDrag(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    var p = ptr;
    ptr = null;
    if (!p.active) return;
    stage.classList.remove("is-dragging");
    hero.dragging = false;
    dragEndAt = e.timeStamp;
    var th = Math.min(90, stage.clientWidth * 0.18);
    var go = (p.dx < -th || p.v < -0.6) ? 1 : (p.dx > th || p.v > 0.6) ? -1 : 0;
    hero.off = hero.drag; hero.drag = 0;
    if (go && e.type === "pointerup") step(go);
    kick();
  }
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("click", function (e) {
    if (e.timeStamp - dragEndAt < 350) { e.preventDefault(); e.stopPropagation(); dragEndAt = -1000; }
  }, true);

  function heroTick() {
    if (reduced) { rig.style.transform = ""; wordEl.style.transform = ""; return false; }
    hero.off = hero.dragging ? hero.drag : lerp(hero.off, 0, 0.14);
    if (Math.abs(hero.off) < 0.2) hero.off = 0;
    hero.wordOff = lerp(hero.wordOff, hero.off * 0.45, 0.08);
    if (Math.abs(hero.wordOff) < 0.2) hero.wordOff = 0;
    var damp = hero.off / (1 + Math.abs(hero.off) / 400);
    rig.style.transform = hero.off ? "translate3d(" + damp.toFixed(1) + "px,0,0) rotate(" + (damp * 0.012).toFixed(3) + "deg)" : "";
    wordEl.style.transform = hero.wordOff ? "translate3d(" + hero.wordOff.toFixed(1) + "px,0,0)" : "";
    return hero.dragging || hero.off !== 0 || hero.wordOff !== 0;
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      hero.inView = es[es.length - 1].isIntersecting;
      if (hero.inView) resumeAuto(); else pauseAuto();
    }).observe(heroEl);
  }
  doc.addEventListener("visibilitychange", function () { if (doc.hidden) pauseAuto(); else resumeAuto(); });

  /* ---------- ACT 2 · pinned 5-beat studio ---------- */
  var craft = $("[data-craft]"), shots = $$("[data-shot]"), beatsEl = $("[data-beats]");
  var chaptersEl = $("[data-chapters]"), hud = $("[data-hud]"), ticks = $$("li", $("[data-ticks]"));
  var NB = D.beats.length, activeBeat = -1;
  beatsEl.innerHTML = D.beats.map(function (b, i) {
    var stats = b.stats.map(function (s) { return "<div><b>" + esc(s[0]) + "</b><span>" + esc(s[1]) + "</span></div>"; }).join("");
    var acts = b.actions ? '<div class="beat-actions">' + b.actions.map(function (a, k) {
      return '<a class="pill ' + (k ? "pill-stone" : "pill-ink") + '" href="' + a[1] + '">' + esc(a[0]) + "</a>";
    }).join("") + "</div>" : "";
    return '<article class="beat" id="beat-' + (i + 1) + '" data-side="' + b.side + '" aria-labelledby="beat-h' + (i + 1) + '">' +
      '<p class="beat-n mono">' + pad(i + 1) + " / " + pad(NB) + " · " + esc(b.chip) + "</p>" +
      '<h3 id="beat-h' + (i + 1) + '">' + esc(b.title) + '</h3><p class="beat-sub">' + esc(b.sub) + "</p>" +
      '<p class="beat-body">' + esc(b.body) + '</p><div class="beat-stats">' + stats + "</div>" + acts + "</article>";
  }).join("");
  chaptersEl.innerHTML = D.beats.map(function (b, i) {
    return '<a href="#beat-' + (i + 1) + '" data-jump="' + i + '"><span>' + pad(i + 1) + "</span>" + esc(b.chip) + "</a>";
  }).join("");
  var beatEls = $$(".beat", beatsEl), chapterEls = $$("a", chaptersEl);
  chaptersEl.addEventListener("click", function (e) {
    var a = e.target.closest("[data-jump]");
    if (!a) return;
    e.preventDefault();
    var i = +a.getAttribute("data-jump");
    var top = craft.getBoundingClientRect().top + window.scrollY;
    var span = craft.offsetHeight - vh;
    var to = i >= NB - 1 ? top + span : Math.min(top + span, top + span * (i / (NB - 1)) + 2);
    window.scrollTo({ top: Math.round(to), behavior: reduced ? "auto" : "smooth" });
  });
  /* keep the active chapter pill visible inside the horizontally scrolling .chapters row (never the page) */
  function revealChapter(c) {
    if (chaptersEl.scrollWidth <= chaptersEl.clientWidth + 1) return;
    var br = chaptersEl.getBoundingClientRect(), cr = c.getBoundingClientRect();
    var left = chaptersEl.scrollLeft + (cr.left - br.left) - (br.width - cr.width) / 2;
    chaptersEl.scrollTo({ left: Math.max(0, Math.round(left)), behavior: reduced ? "auto" : "smooth" });
  }
  drive(craft, function (rect) {
    var f = pinProgress(rect) * (NB - 1);
    var base = Math.floor(f), t = f - base;
    var cross = smoothstep(0.55, 0.98, t);
    shots.forEach(function (s, k) {
      var op = k === base ? 1 : (k === base + 1 ? cross : 0);
      if (k === 0 && f <= 0) op = 1;
      s.style.opacity = op.toFixed(3);
      s.style.transform = reduced ? "" : "scale(" + (1 + 0.045 * clamp((f - k + 1) / 2)).toFixed(4) + ")";
    });
    beatEls.forEach(function (el, k) {
      var dist = f - k, op = 1 - smoothstep(0.16, 0.46, Math.abs(dist));
      el.style.opacity = op.toFixed(3);
      el.style.visibility = op < 0.02 ? "hidden" : "visible";
      var py = mqMobile.matches ? clamp(dist * -36, -8, 8) : dist * -36;
      el.style.transform = reduced ? "" : "translate3d(0," + py.toFixed(1) + "px,0)";
    });
    var act = clamp(Math.round(f), 0, NB - 1);
    if (act !== activeBeat) {
      activeBeat = act;
      hud.textContent = pad(act + 1);
      ticks.forEach(function (tk, k) { tk.classList.toggle("on", k === act); });
      chapterEls.forEach(function (c, k) { if (k === act) c.setAttribute("aria-current", "step"); else c.removeAttribute("aria-current"); });
      revealChapter(chapterEls[act]);
    }
  });

  /* ---------- ACT 3 · on the bench ---------- */
  // Dark .bcard stages show the dark screenshot; white .gcard tiles show the light one.
  function shotHTML(p, light) {
    var m = p.shot;
    return '<div class="bshot bshot--' + p.kind + '"><img src="' + ((light && m.srcLight) || m.src) + '" width="' + m.w + '" height="' + m.h + '" alt="' + esc(m.alt) + '" loading="lazy" decoding="async"></div>';
  }
  var bySlug = {};
  D.projects.forEach(function (p) { bySlug[p.slug] = p; });
  var heroSlugs = D.worlds.map(function (w) { return w.slug; });
  $("[data-bench-hero]").innerHTML = D.worlds.map(function (w) {
    var p = bySlug[w.slug], m = w.mood;
    return '<a class="bcard" href="/projects/' + p.slug + '/" data-tags="' + p.tags + '" style="--c-bg:' + m.bg2 + ";--c-ink:" + m.ink + ";--c-acc:" + m.accent + '">' +
      '<div class="bcard-stage"><span class="bcard-mark" aria-hidden="true">' + w.name.replace(/[^A-Z]/g, "").slice(0, 2) + "</span>" + shotHTML(p) + "</div>" +
      '<div class="bcard-body"><div class="bcard-top"><h3>' + esc(p.name) + '</h3><span class="label mono">' + esc(p.label) + "</span></div>" +
      "<p>" + esc(p.line) + '</p><span class="metric">' + esc(p.metric) + '</span><span class="go">Explore <span aria-hidden="true">→</span></span></div></a>';
  }).join("");
  $("[data-bench-grid]").innerHTML = D.projects.filter(function (p) { return heroSlugs.indexOf(p.slug) < 0; }).map(function (p) {
    return '<a class="gcard" href="/projects/' + p.slug + '/" data-tags="' + p.tags + '"><div class="gcard-media">' + shotHTML(p, true) + "</div>" +
      '<div class="gcard-body"><span class="label mono">' + esc(p.label) + "</span><h3>" + esc(p.name) + "</h3><p>" + esc(p.line) + '</p><span class="metric">' + esc(p.metric) + "</span></div></a>";
  }).join("");
  var cards = $$(".bcard, .gcard"), filterBtns = $$("[data-filter]");
  var filterStatus = $("[data-filter-status]"), emptyEl = $("[data-bench-empty]");
  filterBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var f = btn.getAttribute("data-filter"), shown = 0;
      filterBtns.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      cards.forEach(function (c) {
        var ok = f === "all" || (" " + c.getAttribute("data-tags") + " ").indexOf(" " + f + " ") >= 0;
        c.hidden = !ok;
        if (ok) shown++;
      });
      filterStatus.textContent = "Showing " + shown + " of " + cards.length;
      emptyEl.hidden = shown > 0;
    });
  });

  /* ---------- ACT 4 · scroll-velocity marquee ---------- */
  var story = $("#story"), bands = $$("[data-band]"), segW = [];
  function measureBands() { segW = bands.map(function (b) { return b.firstElementChild.getBoundingClientRect().width || 1; }); }
  drive(story, function (rect, v) {
    if (reduced) return;
    var travel = (vh - rect.top) * 0.4, skew = clamp(v * 0.3, -7, 7);
    bands.forEach(function (b, k) {
      var dir = +b.getAttribute("data-band"), w = segW[k] || 1, x = ((travel % w) + w) % w;
      var tx = dir < 0 ? -x : x - w;
      b.style.transform = "translate3d(" + tx.toFixed(1) + "px,0,0) skewX(" + (dir * -skew).toFixed(2) + "deg)";
    });
  });

  /* ---------- theme-color follows the section under the top edge ---------- */
  if ("IntersectionObserver" in window) {
    var toneIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) setTone(e.target); });
    }, { rootMargin: "0px 0px -94% 0px" });
    $$("[data-tone]").forEach(function (el) { toneIO.observe(el); });
  }

  /* ---------- reduced motion: live switch ---------- */
  function onReduce(e) {
    reduced = e.matches;
    renderRig(1);
    if (reduced) {
      bands.forEach(function (b) { b.style.transform = ""; });
      shots.forEach(function (s) { s.style.transform = ""; });
      beatEls.forEach(function (b) { b.style.transform = ""; });
    }
    kick();
  }
  if (mqReduce.addEventListener) mqReduce.addEventListener("change", onReduce);
  else if (mqReduce.addListener) mqReduce.addListener(onReduce);

  /* ---------- boot ---------- */
  show(0, 1, true);
  measureBands();
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { measureBands(); kick(); });
  kick();
})();
