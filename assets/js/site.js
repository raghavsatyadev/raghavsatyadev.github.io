// Dark/Light theme toggle, reveal-on-scroll and pausing off-screen videos.
(function () {
  const root = document.documentElement;
  root.classList.add("js");

  // Only links to other websites open in a new tab; page, #anchor, mailto: and tel: links stay put.
  document.querySelectorAll("a[href]").forEach((a) => {
    let url;
    try { url = new URL(a.getAttribute("href").trim(), location.href); } catch (e) { return; }
    if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname !== location.hostname) {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
  });

  // Respect saved override first, otherwise follow OS prefers-color-scheme: light (defaulting to Dark if unset/dark).
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  const osLightMq = matchMedia("(prefers-color-scheme: light)");
  root.dataset.theme = (saved === "light" || saved === "dark") ? saved : (osLightMq.matches ? "light" : "dark");

  const isDark = () => root.dataset.theme !== "light";

  // Theme icons are built as SVG nodes (never parsed from markup strings).
  const SVG_NS = "http://www.w3.org/2000/svg";
  const icon = (parts) => {
    const svg = document.createElementNS(SVG_NS, "svg");
    const attrs = { width: "20", height: "20", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
      "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
    Object.keys(attrs).forEach((k) => svg.setAttribute(k, attrs[k]));
    parts.forEach(([tag, a]) => {
      const node = document.createElementNS(SVG_NS, tag);
      Object.keys(a).forEach((k) => node.setAttribute(k, a[k]));
      svg.appendChild(node);
    });
    return svg;
  };
  const sunIcon = () => icon([["circle", { cx: "12", cy: "12", r: "4" }],
    ["path", { d: "M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" }]]);
  const moonIcon = () => icon([["path", { d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" }]]);
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const syncThemeMeta = () => {
    if (!themeMeta) return;
    const surface = getComputedStyle(root).getPropertyValue("--md-surface").trim();
    themeMeta.setAttribute("content", surface || (isDark() ? "#0f1219" : "#f8f9fc"));
  };
  syncThemeMeta();
  // Theme videos and posters (theme-media.js, loaded before this file): load the current theme's files.
  const media = window.ThemeMedia;
  if (media) media.init();

  const syncs = [];
  const applyTheme = (next, deferMeta, persist = true) => {
    root.dataset.theme = next;
    if (persist) {
      saved = next;
      try { localStorage.setItem("theme", next); } catch (e) {}
    }
    syncs.forEach((sync) => sync());
    if (!deferMeta) syncThemeMeta();
  };
  if (osLightMq.addEventListener) {
    osLightMq.addEventListener("change", (ev) => {
      if (saved === "light" || saved === "dark") return;
      const next = ev.matches ? "light" : "dark";
      applyTheme(next, false, false);
      if (media) media.prepareSwitch(next, { isStale: () => false, timeoutMs: 250 });
    });
  }

  // The new theme is uncovered by a soft-edged circle that grows from the toggle on a spring curve; the
  // circle itself is a CSS mask animation on ::view-transition-new(root) driven by --vt-r.
  // Browsers without View Transitions, and reduced motion, swap at once.
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  // The reveal radius as one CSS linear() easing (fractions of the full radius): the circle grows out of
  // the toggle to 10%, glides back to 8%, then sweeps to the far corner. Each leg is a sine ease that
  // starts and ends at rest, so the turn near the button is soft and the landing is calm.
  const REVEAL_MS = 1000;
  const REVEAL_FEATHER = 36;   // px width of the blurred seam between the two themes
  const GROW_TO = 0.10;        // first peak near the toggle
  const EASE_BACK = 0.02;      // how far it glides back before the sweep
  const GROW_END = 0.30;       // fraction of the run: grow 0-30%, ease back 30-55%, sweep 55-100%
  const BACK_END = 0.55;
  const revealEase = (n = 96) => {
    const out = (u) => Math.sin((u * Math.PI) / 2);
    const io = (u) => (1 - Math.cos(u * Math.PI)) / 2;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const p = i / n;
      const v = p < GROW_END ? GROW_TO * out(p / GROW_END)
        : p < BACK_END ? GROW_TO - EASE_BACK * io((p - GROW_END) / (BACK_END - GROW_END))
        : (GROW_TO - EASE_BACK) + (1 - GROW_TO + EASE_BACK) * io((p - BACK_END) / (1 - BACK_END));
      pts.push((i === n ? 1 : v).toFixed(4));
    }
    return `linear(${pts.join(",")})`;
  };
  let activeVt = null;
  let fallbackTimer = 0;
  let switchSeq = 0;   // a newer switch makes an older one's pending media work stale

  const endSwitch = () => {
    activeVt = null;
    clearTimeout(fallbackTimer);
    root.classList.remove("theme-switching");
    const st = document.getElementById("vt-origin");
    if (st) st.remove();
    syncThemeMeta();
  };

  const getCssZoom = (el) => {
    if (el && typeof el.currentCSSZoom === "number" && el.currentCSSZoom > 0) return el.currentCSSZoom;
    let z = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const cz = parseFloat(getComputedStyle(node).zoom);
      if (cz > 0 && cz !== 1) z *= cz;
    }
    return z;
  };

  // Android Chrome sizes ::view-transition to 100lvh (covering the dynamic toolbar area), while
  // getBoundingClientRect() measures from below the top address bar (crbug.com/390459301).
  const measureVtMetrics = (viewH, zoom) => {
    if (!/Android/i.test(navigator.userAgent)) return { vtH: viewH, topOffset: 0 };
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;left:0;top:0;width:1px;height:100lvh;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const lvh = probe.getBoundingClientRect().height / zoom;
    probe.remove();
    const extra = lvh - viewH;
    if (extra <= 2) return { vtH: viewH, topOffset: 0 };
    // Top + bottom toolbars (~112px) split roughly evenly; a single top bar is all of extra (~56px).
    return { vtH: lvh, topOffset: extra >= 96 ? extra / 2 : extra };
  };

  const switchTheme = (next, x, y, zoom = 1) => {
    const seq = ++switchSeq;
    const isStale = () => seq !== switchSeq;
    clearTimeout(fallbackTimer);
    if (activeVt) {
      try { activeVt.skipTransition(); } catch (e) {}
      activeVt = null;
    }

    if (!document.startViewTransition || reducedMotion.matches) {
      root.classList.remove("theme-switching");
      applyTheme(next, false);
      if (media) media.prepareSwitch(next, { isStale, timeoutMs: 250 });
      return;
    }

    const z = zoom > 0 ? zoom : 1;
    const viewH = Math.max(innerHeight, document.documentElement.clientHeight) / z;
    const viewW = Math.max(innerWidth, document.documentElement.clientWidth) / z;
    const { vtH, topOffset } = measureVtMetrics(viewH, z);
    const ox = x / z;
    const oy = y / z + topOffset;
    const radius = Math.ceil(Math.hypot(Math.max(ox, viewW - ox), Math.max(oy, vtH - oy)));
    const cx = Math.round(ox);
    const cy = Math.round(oy);
    let st = document.getElementById("vt-origin");
    if (!st) {
      st = document.createElement("style");
      st.id = "vt-origin";
      document.head.appendChild(st);
    }
    // A radial mask (not clip-path) so the light/dark seam is a soft, blurred band. --vt-r is a registered
    // <length> (base.css), so the radius animates smoothly along revealEase.
    const end = radius + REVEAL_FEATHER;
    const grad = `radial-gradient(circle at ${cx}px ${cy}px,#000 calc(var(--vt-r) - ${REVEAL_FEATHER}px),transparent var(--vt-r))`;
    st.textContent = `@keyframes theme-reveal{from{--vt-r:0px}to{--vt-r:${end}px}}::view-transition-new(root){--vt-r:0px;-webkit-mask-image:${grad};mask-image:${grad};animation:theme-reveal ${REVEAL_MS}ms ${revealEase()} both}`;
    root.classList.add("theme-switching");

    // A transition that never starts (hidden tab) must not leave the toggle dead.
    // Cap the pre-snapshot media wait tightly (120ms) so mobile taps start the circular reveal immediately
    // instead of freezing while unbuffered opposite-theme videos download over the network.
    let applied = false;
    const apply = async () => {
      if (applied || isStale()) return;
      applied = true;
      clearTimeout(fallbackTimer);
      applyTheme(next, true);
      if (media) await media.prepareSwitch(next, { isStale, timeoutMs: 120 });
    };
    const vt = document.startViewTransition(apply);
    activeVt = vt;
    fallbackTimer = setTimeout(() => {
      if (!applied && activeVt === vt) {
        apply();
        endSwitch();
      }
    }, REVEAL_MS + 400);

    vt.finished.catch(() => {}).then(() => {
      // A newer switch owns the class and variables now.
      if (activeVt === vt) endSwitch();
    });
  };

  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    const sync = () => {
      btn.replaceChildren(isDark() ? sunIcon() : moonIcon());
      btn.setAttribute("aria-label", isDark() ? "Switch to light theme" : "Switch to dark theme");
    };
    syncs.push(sync);
    sync();
    btn.addEventListener("click", () => {
      const r = btn.getBoundingClientRect();
      switchTheme(isDark() ? "light" : "dark", r.left + r.width / 2, r.top + r.height / 2, getCssZoom(btn));
    });
  });

  // Looping autoplay videos without native controls get a keyboard-accessible pause/play toggle (WCAG 2.2.2).
  const pauseIcon = () => icon([["rect", { x: "6", y: "5", width: "4", height: "14", rx: "1", fill: "currentColor", stroke: "none" }],
    ["rect", { x: "14", y: "5", width: "4", height: "14", rx: "1", fill: "currentColor", stroke: "none" }]]);
  const playIcon = () => icon([["polygon", { points: "7,5 19,12 7,19", fill: "currentColor", stroke: "none" }]]);
  const soundOffIcon = () => icon([["path", { d: "M11 5L6 9H2v6h4l5 4V5z" }], ["line", { x1: "23", y1: "9", x2: "17", y2: "15" }], ["line", { x1: "17", y1: "9", x2: "23", y2: "15" }]]);
  const soundOnIcon = () => icon([["path", { d: "M11 5L6 9H2v6h4l5 4V5z" }], ["path", { d: "M15.5 8.5a5 5 0 0 1 0 7" }], ["path", { d: "M19 5a9.5 9.5 0 0 1 0 14" }]]);
  const vidSyncs = [];
  document.querySelectorAll("video[data-autoplay]:not([controls])").forEach((v) => {
    const shell = v.closest(".vid-shell") || v.parentElement;
    if (!shell || shell.querySelector(".vid-toggle")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vid-toggle";
    const syncBtn = () => {
      const paused = v.dataset.userPaused === "true" || (reducedMotion.matches && v.dataset.userPaused !== "false");
      btn.replaceChildren(paused ? playIcon() : pauseIcon());
      btn.setAttribute("aria-label", paused ? "Play video" : "Pause video");
    };
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const currentlyPaused = v.dataset.userPaused === "true" || (reducedMotion.matches && v.dataset.userPaused !== "false");
      const nextPaused = !currentlyPaused;
      v.dataset.userPaused = String(nextPaused);
      if (media && v.hasAttribute("data-theme-video") && media.setUserPaused) {
        media.setUserPaused(v, nextPaused);
      } else if (nextPaused) {
        v.pause();
      } else {
        v.play().catch(() => {});
      }
      syncBtn();
    });
    syncBtn();
    vidSyncs.push(syncBtn);
    shell.appendChild(btn);

    const voiceHost = v.closest('[data-voice="true"]');
    if (voiceHost && !shell.querySelector(".vid-sound")) {
      const sBtn = document.createElement("button");
      sBtn.type = "button";
      sBtn.className = "vid-sound";
      let soundOn = false;
      let startedOnce = false;
      const syncSound = () => {
        sBtn.setAttribute("aria-pressed", String(soundOn));
        sBtn.setAttribute("aria-label", soundOn ? "Mute film sound" : "Turn film sound on and play from start");
        const txt = document.createElement("span");
        txt.textContent = soundOn ? "Sound on" : "Sound off";
        sBtn.replaceChildren(soundOn ? soundOnIcon() : soundOffIcon(), txt);
      };
      sBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        soundOn = !soundOn;
        const restart = soundOn && !startedOnce;
        if (soundOn) startedOnce = true;
        if (media && v.hasAttribute("data-theme-video") && media.setSound) {
          media.setSound(v, soundOn, restart);
        } else {
          if (restart) {
            try { v.currentTime = 0; } catch (e) {}
          }
          v.muted = !soundOn;
          if (soundOn) {
            v.dataset.userPaused = "false";
            v.play().catch(() => {});
          }
        }
        syncSound();
        vidSyncs.forEach((fn) => fn());
      });
      syncSound();
      shell.appendChild(sBtn);
    }
  });

  // Reduce-motion can be switched on or off mid-session: pause when enabled, resume in-view unpaused videos when disabled.
  const inViewVideos = new Set();
  if (reducedMotion.addEventListener) reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      document.querySelectorAll("video[data-autoplay]").forEach((v) => {
        if (v.dataset.userPaused === "false") delete v.dataset.userPaused;
        if (media && v.hasAttribute("data-theme-video")) media.setInView(v, false);
        else v.pause();
      });
    } else {
      inViewVideos.forEach((v) => {
        if (v.dataset.userPaused === "true") return;
        if (media && v.hasAttribute("data-theme-video")) media.setInView(v, true);
        else v.play().catch(() => {});
      });
    }
    vidSyncs.forEach((fn) => fn());
  });

  // Smooth-scroll same-page #anchor links directly on the active scroll container (body on this site)
  // so taps in the sticky app-bar respond immediately even during momentum scroll on mobile Chrome.
  const hashNavLinks = [...document.querySelectorAll('.nav a[href^="#"]')];
  const setActiveNav = (hash) => {
    hashNavLinks.forEach((link) => {
      if (hash && link.getAttribute("href") === hash) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  let navLockUntil = 0;
  const getScroller = () => (document.body.scrollHeight > document.body.clientHeight ? document.body : document.documentElement);
  const scrollToTarget = (target, smooth) => {
    const scroller = getScroller();
    const bar = document.querySelector(".app-bar");
    const offset = (bar ? bar.getBoundingClientRect().height : 64) + 8;
    const top = Math.max(0, scroller.scrollTop + target.getBoundingClientRect().top - offset);
    scroller.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
  };
  document.addEventListener("click", (ev) => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const a = ev.target && ev.target.closest && ev.target.closest("a[href]");
    if (!a || a.target || a.hasAttribute("download")) return;
    const raw = (a.getAttribute("href") || "").trim();
    if (!raw || raw === "#") return;
    let url;
    try { url = new URL(raw, location.href); } catch (e) { return; }
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.search !== location.search || !url.hash) return;
    let id;
    try { id = decodeURIComponent(url.hash.slice(1)); } catch (e) { return; }
    const target = document.getElementById(id);
    if (!target) return;
    ev.preventDefault();
    if (location.hash !== url.hash) history.pushState(null, "", url.hash);
    if (a.closest(".nav")) {
      navLockUntil = Date.now() + 900;
      setActiveNav(url.hash);
    }
    scrollToTarget(target, !reducedMotion.matches);
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });
  if (hashNavLinks.length) {
    const sections = hashNavLinks
      .map((a) => ({ hash: a.getAttribute("href"), el: document.getElementById(a.getAttribute("href").slice(1)) }))
      .filter((s) => s.el);
    let spyRaf = 0;
    const syncNav = () => {
      spyRaf = 0;
      if (Date.now() < navLockUntil) return;
      const scroller = getScroller();
      if (scroller.scrollTop < 120) { setActiveNav(null); return; }
      const bar = document.querySelector(".app-bar");
      const cutoff = (bar ? bar.getBoundingClientRect().height : 64) + 48;
      let active = null;
      for (const s of sections) {
        if (s.el.getBoundingClientRect().top <= cutoff) active = s.hash;
      }
      setActiveNav(active);
    };
    const onScroll = () => { if (!spyRaf) spyRaf = requestAnimationFrame(syncNav); };
    document.body.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  // Progressive reveal: elements stay visible (opacity: 1) by default. Only below-the-fold items
  // receive .js-reveal for a gentle vertical settle when scrolled into view.
  const revealEls = [...document.querySelectorAll(".reveal")];
  if (!("IntersectionObserver" in window)) {
    revealEls.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const revealer = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-visible"); revealer.unobserve(e.target); }
    });
  }, { rootMargin: "0px 0px -4% 0px" });
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;
  revealEls.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.top < vh * 1.05) {
      el.classList.add("is-visible");
    } else {
      el.classList.add("js-reveal");
      revealer.observe(el);
    }
  });

  const player = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting) inViewVideos.add(v);
      else inViewVideos.delete(v);
      const userPaused = v.dataset.userPaused === "true";
      const allowPlay = e.isIntersecting && !userPaused && (!reducedMotion.matches || v.dataset.userPaused === "false");
      if (media && v.hasAttribute("data-theme-video")) {
        media.setInView(v, allowPlay);
        return;
      }
      if (allowPlay) v.play().catch(() => {});
      else v.pause();
    });
  }, { threshold: 0.25 });
  document.querySelectorAll("video[data-autoplay]").forEach((v) => player.observe(v));
})();

// Hero vector shapes, pointer parallax, card cursor-tracked tonal light and pausing off-screen sections.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  let uid = 0;

  document.querySelectorAll(".hero-shapes .shape").forEach((el) => {
    const m = /d='([^']+)'/.exec(getComputedStyle(el).getPropertyValue("--shape-mask"));
    if (!m) return;
    let d = m[1];
    try { d = decodeURIComponent(d); } catch (e) {}
    const id = "m3e-shape-" + ++uid;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 200 200");
    svg.setAttribute("shape-rendering", "geometricPrecision");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const defs = document.createElementNS(NS, "defs");
    const grad = document.createElementNS(NS, "linearGradient");
    grad.setAttribute("id", id + "-g");
    grad.setAttribute("x1", "0.1"); grad.setAttribute("y1", "0");
    grad.setAttribute("x2", "0.9"); grad.setAttribute("y2", "1");
    ["g0", "g1"].forEach((cls, i) => {
      const stop = document.createElementNS(NS, "stop");
      stop.setAttribute("class", cls);
      stop.setAttribute("offset", String(i));
      grad.appendChild(stop);
    });
    defs.appendChild(grad);
    const clip = document.createElementNS(NS, "clipPath");
    clip.setAttribute("id", id);
    const clipPath = document.createElementNS(NS, "path");
    clipPath.setAttribute("d", d);
    clip.appendChild(clipPath);
    defs.appendChild(clip);
    const fill = document.createElementNS(NS, "path");
    fill.setAttribute("class", "shape-fill");
    fill.setAttribute("d", d);
    fill.style.fill = "url(#" + id + "-g)";
    const rim = document.createElementNS(NS, "path");
    rim.setAttribute("class", "shape-rim");
    rim.setAttribute("d", d);
    rim.setAttribute("clip-path", "url(#" + id + ")");
    svg.append(defs, fill, rim);
    el.appendChild(svg);
    el.classList.add("is-vector");
  });

  // Pointer parallax: a damped spring (mouse only) eases --hx/--hy toward the pointer; each shape moves
  // by its own --depth. The loop stops once settled, and never runs on touch or with reduced motion.
  const field = document.querySelector(".hero-shapes");
  const hero = field && field.parentElement;
  if (hero) {
    let tx = 0, ty = 0, x = 0, y = 0, vx = 0, vy = 0, raf = 0, last = 0;
    const write = () => {
      field.style.setProperty("--hx", x.toFixed(4));
      field.style.setProperty("--hy", y.toFixed(4));
    };
    const step = (t) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
      last = t;
      vx += ((tx - x) * 70 - vx * 14) * dt;
      vy += ((ty - y) * 70 - vy * 14) * dt;
      x += vx * dt;
      y += vy * dt;
      write();
      const moving = Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(vx) + Math.abs(vy) > 0.0005;
      raf = moving ? requestAnimationFrame(step) : 0;
      if (!moving) last = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(step); };
    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || !fine.matches || reduced.matches) return;
      const r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      kick();
    }, { passive: true });
    hero.addEventListener("pointerleave", () => { tx = ty = 0; if (x || y) kick(); });
    reduced.addEventListener("change", () => {
      if (!reduced.matches) return;
      cancelAnimationFrame(raf);
      raf = last = tx = ty = x = y = vx = vy = 0;
      write();
    });
  }

  // Cursor light: cards, spotlights, bento stats and the flagship read --mx/--my (set once per frame) for a tonal glow.
  let target = null, cx = 0, cy = 0, frame = 0;
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !fine.matches || reduced.matches) return;
    const el = e.target.closest && e.target.closest(".card, .spotlight, .flagship, .stat");
    if (!el) return;
    target = el; cx = e.clientX; cy = e.clientY;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const r = target.getBoundingClientRect();
      target.style.setProperty("--mx", (cx - r.left).toFixed(1) + "px");
      target.style.setProperty("--my", (cy - r.top).toFixed(1) + "px");
    });
  }, { passive: true });

  // Pause endless loops while their section is off-screen, and everything while the tab is hidden.
  const syncHidden = () => document.documentElement.classList.toggle("is-doc-hidden", document.hidden);
  document.addEventListener("visibilitychange", syncHidden);
  syncHidden();
  if ("IntersectionObserver" in window) {
    const idle = new IntersectionObserver((entries) => {
      entries.forEach((e) => e.target.classList.toggle("is-idle", !e.isIntersecting));
    });
    document.querySelectorAll(".hero, .post-hero, .gallery-head, .flagship, .spotlight, .contact-card, .get-card, .donate-card").forEach((el) => idle.observe(el));
  }
})();

// Download buttons marked data-release="owner/repo" follow the newest GitHub release: the label
// shows its version and the link goes straight to the asset ending in data-asset (.apk, .msi).
// Without the API (offline, rate limit) they keep pointing at the releases/latest page.
(() => {
  const buttons = document.querySelectorAll("a[data-release]");
  if (!buttons.length) return;
  const latest = (repo) => {
    const key = "release:" + repo;
    try {
      const hit = JSON.parse(sessionStorage.getItem(key) || "null");
      if (hit && Date.now() - hit.at < 3600e3) return Promise.resolve(hit.data);
    } catch (e) {}
    return fetch("https://api.github.com/repos/" + repo + "/releases/latest", {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((json) => {
        const data = {
          tag: json.tag_name,
          assets: (json.assets || []).map((a) => ({ name: a.name, url: a.browser_download_url })),
        };
        try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch (e) {}
        return data;
      });
  };
  const requests = {};
  buttons.forEach((a) => {
    const repo = a.dataset.release;
    requests[repo] = requests[repo] || latest(repo);
    requests[repo].then((data) => {
      if (!data || !data.tag) return;
      a.textContent = "Download " + data.tag;
      const suffix = (a.dataset.asset || "").toLowerCase();
      const asset = suffix && data.assets.find((x) => x.name.toLowerCase().endsWith(suffix));
      if (asset) a.href = asset.url;
    }).catch(() => {});
  });
})();

// Footer visitor stats (stats.js): loaded only when the footer comes near the screen, so it costs
// nothing for readers who never scroll that far. /stats/ includes stats.js itself.
(() => {
  const footer = document.querySelector(".site-footer");
  if (!footer || document.querySelector('script[src$="/assets/js/stats.js"]')) return;
  const add = () => {
    const s = document.createElement("script");
    s.src = "/assets/js/stats.js";
    s.defer = true;
    document.head.append(s);
  };
  if (!("IntersectionObserver" in window)) return add();
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); add(); }
  }, { rootMargin: "600px 0px" });
  io.observe(footer);
})();
