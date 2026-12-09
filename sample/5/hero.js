/* Sample 5 · Showcase hero: six builds, mood-shifting accent, swipe deck, tilt rig and inspector views */
(() => {
  "use strict";
  const hero = document.querySelector("[data-hx]");
  if (!hero) return;
  const $ = (s, r = hero) => r.querySelector(s);
  const $$ = (s, r = hero) => Array.from(r.querySelectorAll(s));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const onChange = (mq, fn) => (mq.addEventListener ? mq.addEventListener("change", fn) : mq.addListener(fn));

  const stage = $("[data-hx-stage]");
  const track = $("[data-hx-track]");
  const slides = $$(".hx-slide", track);
  const words = $$(".hx-words span");
  const tabs = $$("[data-hx-go]");
  const count = $("[data-hx-count]");
  const status = $("[data-hx-status]");
  const n = slides.length;
  const pad = (v) => String(v).padStart(2, "0");
  const nameOf = (i) => tabs[i].getAttribute("aria-label");
  let cur = 0;
  let stageVisible = false;

  /* ---------- Videos: play only the active slide's live view while on screen ---------- */
  // Theme videos (theme-media.js, loaded before this file): parked ones get their file when their view shows.
  const media = window.ThemeMedia;
  if (media) media.init();
  const playSafe = (v) => { const r = v.play(); if (r && r.catch) r.catch(() => {}); };
  function syncVideos() {
    $$("video").forEach((v) => {
      const view = v.closest(".hx-view");
      const on = stageVisible && !document.hidden && view.classList.contains("is-on") && view.closest(".hx-slide") === slides[cur];
      if (on && media && v.dataset.pendingSrc) media.hydrate(view);
      if (reduced.matches) { v.controls = true; if (!on && !v.paused) v.pause(); return; }
      v.controls = false;
      if (on && v.dataset.userPaused !== "1") {
        if (v.preload === "none") v.preload = "auto";
        playSafe(v);
      } else if (!v.paused) v.pause();
    });
  }
  // WCAG 2.2.2: each autoplaying video gets its own 44px pause/play button (hidden when the user prefers reduced motion).
  $$("[data-hx-vid]").forEach((btn) => {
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
    const hide = () => { btn.hidden = reduced.matches; };
    onChange(reduced, hide);
    hide();
    paint();
  });

  /* ---------- Inspector view switcher (Overview / screen 2 / Live demo) ---------- */
  function setView(slide, view) {
    $$(".hx-view", slide).forEach((el) => el.classList.toggle("is-on", el.dataset.hxV === view));
    $$("[data-hx-set]", slide).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.hxSet === view)));
    syncVideos();
  }
  slides.forEach((slide) => {
    $$("[data-hx-set]", slide).forEach((b) => b.addEventListener("click", () => setView(slide, b.dataset.hxSet)));
    const shown = $(".hx-view.is-on", slide);
    setView(slide, shown ? shown.dataset.hxV : "a");
  });

  /* ---------- Slide change: accent, wordmark, deck, dock and live region ---------- */
  function go(target, opts = {}) {
    const i = ((target % n) + n) % n;
    if (i === cur && !opts.force) return;
    const dir = opts.dir || (i > cur ? 1 : -1);
    const motion = !reduced.matches;
    const prev = cur;
    cur = i;
    // Focus inside the outgoing slide would be lost once it turns inert, so hand it to the dock tab.
    if (slides[prev].contains(document.activeElement)) opts.focusTab = true;
    if (motion && prev !== i) {
      // Park the incoming slide on the side it enters from (transitions off), then let the spring carry it in.
      const parked = [slides[i], words[i], ...$$(".hx-story, .hx-inspect, .hx-tilt", slides[i])];
      parked.forEach((el) => { el.style.transition = "none"; });
      slides[i].style.setProperty("--from", dir);
      words[i].style.setProperty("--from", dir);
      void slides[i].offsetWidth;
      parked.forEach((el) => { el.style.transition = ""; });
      slides[prev].style.setProperty("--from", -dir);
      words[prev].style.setProperty("--from", -dir);
    }
    slides.forEach((s, k) => {
      const on = k === i;
      s.classList.toggle("is-on", on);
      s.inert = !on;
    });
    words.forEach((w, k) => w.classList.toggle("is-on", k === i));
    tabs.forEach((t, k) => {
      t.setAttribute("aria-selected", String(k === i));
      t.tabIndex = k === i ? 0 : -1;
    });
    // Narrow docks scroll the thumb strip: keep the active thumb centred in view (layout read only on slide change).
    const strip = tabs[i].parentElement;
    if (strip.scrollWidth > strip.clientWidth) {
      const sr = strip.getBoundingClientRect();
      const tr = tabs[i].getBoundingClientRect();
      strip.scrollTo({ left: strip.scrollLeft + (tr.left + tr.width / 2) - (sr.left + sr.width / 2), behavior: motion ? "smooth" : "auto" });
    }
    hero.dataset.slide = String(i);
    count.textContent = `${pad(i + 1)} / ${pad(n)}`;
    if (!opts.silent) status.textContent = `Build ${i + 1} of ${n}: ${nameOf(i)}`;
    if (opts.focusTab) tabs[i].focus();
    syncVideos();
  }

  tabs.forEach((t) => t.addEventListener("click", () => go(+t.dataset.hxGo)));
  $("[data-hx-prev]").addEventListener("click", () => go(cur - 1, { dir: -1 }));
  $("[data-hx-next]").addEventListener("click", () => go(cur + 1, { dir: 1 }));
  document.addEventListener("hx:go", (e) => go(+e.detail, { force: true }));

  /* ---------- Keyboard: arrows anywhere on the stage, Home/End and roving focus on the dock tabs ---------- */
  stage.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, textarea, video[controls]")) return;
    const onTab = e.target.matches("[data-hx-go]");
    let next = null;
    if (e.key === "ArrowRight") next = cur + 1;
    else if (e.key === "ArrowLeft") next = cur - 1;
    else if (onTab && e.key === "Home") next = 0;
    else if (onTab && e.key === "End") next = n - 1;
    if (next === null) return;
    e.preventDefault();
    const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : undefined;
    go(next, { dir, focusTab: onTab });
  });

  /* ---------- Drag / swipe with velocity projection ---------- */
  let drag = null;
  let lastDragEnd = 0;
  const setDx = (px) => stage.style.setProperty("--hx-dx", `${px}px`);
  track.addEventListener("dragstart", (e) => e.preventDefault());
  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("a, button, input, video[controls]")) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, live: false, samples: [{ x: e.clientX, t: e.timeStamp }] };
  });
  track.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.live) {
      if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { drag = null; return; } // vertical: let the page scroll
      if (Math.abs(dx) <= 8 || Math.abs(dx) <= Math.abs(dy)) return;
      drag.live = true;
      drag.w = track.clientWidth || 1; // read layout once when the drag engages, never per move
      stage.dataset.dragging = "";
      const sel = window.getSelection ? window.getSelection() : null;
      if (sel && sel.removeAllRanges) sel.removeAllRanges(); // story text stays selectable; drop any selection the swipe began
      try { track.setPointerCapture(drag.id); } catch (err) { /* pointer already gone */ }
    }
    drag.dx = dx;
    drag.samples.push({ x: e.clientX, t: e.timeStamp });
    if (drag.samples.length > 6) drag.samples.shift();
    setDx(dx / (1 + Math.abs(dx) / drag.w)); // soft rubber band
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.live) return;
    delete stage.dataset.dragging;
    lastDragEnd = performance.now();
    const a = d.samples[0];
    const b = d.samples[d.samples.length - 1];
    const v = b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0; // px per ms
    const projected = reduced.matches ? d.dx : d.dx + v * 180;
    setDx(0);
    if (e.type !== "pointercancel" && Math.abs(projected) > d.w * 0.15) {
      const dir = projected < 0 ? 1 : -1;
      go(cur + dir, { dir });
    }
  }
  track.addEventListener("pointerup", endDrag);
  track.addEventListener("pointercancel", endDrag);
  // Swallow the click that follows a drag so links and figures under the pointer don't fire.
  track.addEventListener("click", (e) => {
    if (performance.now() - lastDragEnd < 350) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  /* ---------- Pointer tilt on the device rig (fine pointers, motion allowed) ---------- */
  let tilt = null;
  let tiltId = 0;
  const tiltOk = () => finePointer.matches && !reduced.matches && !document.hidden;
  function paintTilt() {
    tiltId = 0;
    if (!tilt) return;
    stage.style.setProperty("--hx-ty", `${(tilt.x * 14).toFixed(2)}deg`);
    stage.style.setProperty("--hx-tx", `${(tilt.y * -10).toFixed(2)}deg`);
  }
  function resetTilt() {
    tilt = null;
    if (tiltId) { cancelAnimationFrame(tiltId); tiltId = 0; }
    delete stage.dataset.tilting;
    stage.style.removeProperty("--hx-ty");
    stage.style.removeProperty("--hx-tx");
  }
  // Cache the stage rect so pointermove never forces a synchronous layout read; scroll/resize invalidate it.
  let stageRect = null;
  const dropRect = () => { stageRect = null; };
  addEventListener("scroll", dropRect, { passive: true });
  addEventListener("resize", dropRect, { passive: true });
  stage.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" || !tiltOk()) return;
    stageRect = stage.getBoundingClientRect();
    if (!("tilting" in stage.dataset)) stage.dataset.tilting = "";
  });
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !tiltOk() || "dragging" in stage.dataset) return;
    const r = stageRect || (stageRect = stage.getBoundingClientRect());
    tilt = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
    if (!("tilting" in stage.dataset)) stage.dataset.tilting = "";
    if (!tiltId) tiltId = requestAnimationFrame(paintTilt);
  });
  stage.addEventListener("pointerleave", () => { stageRect = null; resetTilt(); });

  /* ---------- Visibility, tab state and motion preference ---------- */
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => {
      stageVisible = es[es.length - 1].isIntersecting;
      if (!stageVisible) resetTilt();
      syncVideos();
    }, { threshold: 0.25 }).observe(stage);
  } else {
    stageVisible = true;
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) resetTilt();
    syncVideos();
  });
  onChange(reduced, () => {
    resetTilt();
    if (reduced.matches) $$("video").forEach((v) => { if (!v.paused) v.pause(); });
    syncVideos();
  });

  go(0, { force: true, silent: true });
})();
