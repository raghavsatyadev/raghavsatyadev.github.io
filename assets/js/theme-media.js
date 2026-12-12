// Theme-aware media: every <video data-theme-video> carries data-src-light/-dark and data-poster-light/-dark
// and sits in a .vid-shell over a decoded poster of each theme (img.vid-poster.only-light/.only-dark).
// Visible videos keep a pre-buffered twin <video> for the opposite theme right inside .vid-shell so switching
// themes never calls v.load() or re-fetches over the network: the standby video seeks in-place to the exact
// currentTime, waits for the seeked frame to paint, and swaps atomically before View Transitions snapshots.
(function () {
  "use strict";
  if (window.ThemeMedia) return;

  var root = document.documentElement;
  var darkMq = matchMedia("(prefers-color-scheme: dark)");
  var reducedMq = matchMedia("(prefers-reduced-motion: reduce)");
  var LAZY_MARGIN = 320;
  var SWITCH_MARGIN = 220;
  var VIDEO_SEL = "video[data-theme-video]";
  var HOST_SEL = ".vid-shell, .phone, .desktop, .watch, .card-media, figure, .shot, .dev, .v, .hx-view";
  var READY_EVENTS = ["loadeddata", "canplay", "playing"];
  var noop = function () {};
  var inited = false;
  var io = null;
  var warmedPosters = {};

  function currentTheme() {
    var t = root.dataset.theme;
    return t === "dark" || (!t && darkMq.matches) ? "dark" : "light";
  }

  function otherTheme(theme) {
    return theme === "dark" ? "light" : "dark";
  }

  function sources(v, theme) {
    var dark = theme === "dark";
    return { src: v.dataset[dark ? "srcDark" : "srcLight"], poster: v.dataset[dark ? "posterDark" : "posterLight"] };
  }

  function isInViewport(el, marginPx) {
    var r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) {
      var host = (el.parentElement && el.parentElement.closest(HOST_SEL)) || el.parentElement;
      if (!host) return false;
      r = host.getBoundingClientRect();
    }
    if (r.width === 0 && r.height === 0) return false;
    var m = marginPx || 0;
    return r.bottom >= -m && r.top <= innerHeight + m && r.right >= -m && r.left <= innerWidth + m;
  }

  function isShown(el, marginPx) {
    return isInViewport(el, marginPx) && getComputedStyle(el).visibility !== "hidden";
  }

  function decodeImg(img) {
    return new Promise(function (resolve) {
      try { img.loading = "eager"; } catch (e) {}
      var decode = function () {
        if (!img.decode || !img.naturalWidth) return resolve();
        img.decode().then(resolve, resolve);
      };
      if (img.complete) return decode();
      img.addEventListener("load", decode, { once: true });
      img.addEventListener("error", function () { resolve(); }, { once: true });
    });
  }

  function slowNet() {
    var c = navigator.connection;
    if (!c) return { skip: false, no3g: false };
    var t = c.effectiveType || "";
    return { skip: !!c.saveData || t === "slow-2g" || t === "2g", no3g: t === "3g" };
  }

  function allVideos(container) {
    var scope = container || document;
    var list = Array.prototype.slice.call(scope.querySelectorAll ? scope.querySelectorAll(VIDEO_SEL) : []);
    if (scope.matches && scope.matches(VIDEO_SEL)) list.unshift(scope);
    return list;
  }

  // Wait until the browser actually composites the current video frame before View Transitions captures.
  function waitPainted(el, cb) {
    var called = false;
    var done = function () { if (!called) { called = true; cb(); } };
    if (typeof el.requestVideoFrameCallback === "function" && !el.paused) {
      el.requestVideoFrameCallback(function () { done(); });
      setTimeout(done, 80);
      return;
    }
    requestAnimationFrame(function () { requestAnimationFrame(done); });
  }

  function trackEl(el) {
    if (el._tmTracked) return;
    el._tmTracked = true;
    var reveal = function () {
      if (!el._tmHold && el.getAttribute("src")) el.classList.remove("is-loading");
    };
    READY_EVENTS.forEach(function (ev) { el.addEventListener(ev, reveal); });
    el.addEventListener("loadedmetadata", function () { if (el.controls) reveal(); });
  }

  // Each <video data-theme-video> owns a pair: primary (initial theme) + lazy twin (opposite theme).
  // Neither element changes its src once assigned, so switching themes never reloads over the network.
  function getPair(primary) {
    if (primary._tmPair) return primary._tmPair;
    var initial = currentTheme();
    var pair = {
      primary: primary,
      activeTheme: initial,
      wantPlay: false,
      slots: {},
      token: null
    };
    pair.slots[initial] = primary;
    primary._tmPair = pair;
    trackEl(primary);
    return pair;
  }

  function ensureSlot(pair, theme) {
    if (pair.slots[theme]) return pair.slots[theme];
    var p = pair.primary;
    var s = sources(p, theme);
    if (!s.src) return null;
    var twin = document.createElement("video");
    twin.className = "vid-twin is-standby is-loading";
    twin.muted = true;
    twin.defaultMuted = true;
    twin.loop = p.loop;
    twin.playsInline = true;
    twin.controls = p.controls;
    twin.setAttribute("muted", "");
    twin.setAttribute("playsinline", "");
    if (p.loop) twin.setAttribute("loop", "");
    if (p.controls) twin.setAttribute("controls", "");
    if (p.width) twin.width = p.width;
    if (p.height) twin.height = p.height;
    var label = p.getAttribute("aria-label");
    if (label) twin.setAttribute("aria-label", label);
    twin.setAttribute("aria-hidden", "true");
    if (s.poster) twin.poster = s.poster;
    twin.preload = "none";
    twin.dataset.slotTheme = theme;
    trackEl(twin);
    var shell = p.parentElement;
    if (shell) shell.appendChild(twin);
    pair.slots[theme] = twin;
    return twin;
  }

  function loadSlot(pair, theme, preload) {
    var el = ensureSlot(pair, theme);
    if (!el) return null;
    var s = sources(pair.primary, theme);
    if (!s.src) return el;
    delete el.dataset.pendingSrc;
    if (s.poster && el.getAttribute("poster") !== s.poster) el.poster = s.poster;
    if (el.getAttribute("src") === s.src) {
      if (el.readyState >= 2) el.classList.remove("is-loading");
      return el;
    }
    el.classList.add("is-loading");
    el.preload = preload;
    el.src = s.src;
    el.load();
    return el;
  }

  function parkSlot(pair, theme) {
    var el = pair.slots[theme];
    if (!el) return;
    var s = sources(pair.primary, theme);
    if (!s.src) return;
    el.pause();
    el.classList.add("is-loading");
    el.dataset.pendingSrc = s.src;
    el.preload = "none";
    if (el.hasAttribute("src")) { el.removeAttribute("src"); el.load(); }
  }

  function setVisibleSlot(pair, theme) {
    pair.activeTheme = theme;
    pair.primary.dataset.activeTheme = theme;
    ["light", "dark"].forEach(function (k) {
      var el = pair.slots[k];
      if (!el) return;
      if (k === theme) {
        el.classList.remove("is-standby");
        el.removeAttribute("aria-hidden");
      } else {
        el.pause();
        el.classList.add("is-standby");
        el.setAttribute("aria-hidden", "true");
      }
    });
  }

  function warmStandby(pair) {
    var net = slowNet();
    if (net.skip || net.no3g) return;
    var other = otherTheme(pair.activeTheme);
    var s = sources(pair.primary, other);
    if (!s.src) return;
    if (s.poster && !warmedPosters[s.poster]) {
      warmedPosters[s.poster] = true;
      var im = new Image();
      im.src = s.poster;
      if (im.decode) im.decode().catch(noop);
    }
    loadSlot(pair, other, "auto");
  }

  function keptPreload(v) {
    var p = v.getAttribute("preload");
    return p && p !== "none" ? p : "metadata";
  }

  function playActive(pair) {
    var el = pair.slots[pair.activeTheme];
    if (!el || reducedMq.matches) return;
    if (!el.getAttribute("src") || el.dataset.pendingSrc) loadSlot(pair, pair.activeTheme, "auto");
    var pr = el.play();
    if (pr && pr.catch) pr.catch(noop);
  }

  function setInView(v, inView) {
    var pair = getPair(v);
    pair.wantPlay = !!inView;
    var el = pair.slots[pair.activeTheme];
    if (inView) {
      loadSlot(pair, pair.activeTheme, "auto");
      playActive(pair);
      warmStandby(pair);
    } else if (el) {
      el.pause();
    }
  }

  function hydrate(container) {
    var theme = currentTheme();
    allVideos(container).forEach(function (v) {
      var pair = getPair(v);
      setVisibleSlot(pair, theme);
      loadSlot(pair, theme, "auto");
      if (pair.wantPlay) playActive(pair);
      warmStandby(pair);
    });
  }

  function init() {
    if (inited) return;
    inited = true;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var v = e.target;
          if (!e.isIntersecting) return;
          if (getComputedStyle(v).visibility === "hidden") return;
          var pair = getPair(v);
          var el = pair.slots[pair.activeTheme];
          if (!el || !el.getAttribute("src") || el.dataset.pendingSrc) {
            loadSlot(pair, pair.activeTheme, keptPreload(v));
          }
          warmStandby(pair);
        });
      }, { rootMargin: LAZY_MARGIN + "px 0px" });
    }
    var theme = currentTheme();
    allVideos().forEach(function (v) {
      var pair = getPair(v);
      setVisibleSlot(pair, theme);
      if (io) io.observe(v);
      if (!io || isShown(v, LAZY_MARGIN)) {
        loadSlot(pair, theme, keptPreload(v));
        warmStandby(pair);
      } else {
        parkSlot(pair, theme);
      }
    });

    var warmOther = function () { warmup(otherTheme(currentTheme())); };
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-toggle]"), function (btn) {
      ["pointerenter", "focus", "pointerdown"].forEach(function (ev) { btn.addEventListener(ev, warmOther, { passive: true }); });
    });

    var onScheme = function () { if (!root.dataset.theme) prepareSwitch(currentTheme(), { timeoutMs: 500 }); };
    if (darkMq.addEventListener) darkMq.addEventListener("change", onScheme);
    else if (darkMq.addListener) darkMq.addListener(onScheme);
  }

  function warmup(targetTheme) {
    var net = slowNet();
    if (net.skip) return;
    Array.prototype.forEach.call(document.querySelectorAll("img.only-" + targetTheme), function (img) {
      if (isShown(img, SWITCH_MARGIN)) decodeImg(img);
    });
    if (net.no3g) return;
    allVideos().forEach(function (v) {
      if (!isShown(v, SWITCH_MARGIN)) return;
      var pair = getPair(v);
      var s = sources(v, targetTheme);
      if (!s.src) return;
      if (s.poster && !warmedPosters[s.poster]) {
        warmedPosters[s.poster] = true;
        var im = new Image();
        im.src = s.poster;
        if (im.decode) im.decode().catch(noop);
      }
      loadSlot(pair, targetTheme, "auto");
    });
  }

  function swapVisible(pair, targetTheme, isStale) {
    var prevTheme = pair.activeTheme;
    var prevEl = pair.slots[prevTheme];
    var wasPlaying = (prevEl && !prevEl.paused && !prevEl.ended) || pair.wantPlay;
    var d0 = prevEl ? prevEl.duration : 0;
    var prevTime = d0 > 0 && isFinite(d0) && !prevEl._tmHold ? prevEl.currentTime : (pair.lastTime || 0);
    var ratio = d0 > 0 && isFinite(d0) && !prevEl._tmHold ? (prevEl.currentTime / d0) : (pair.lastRatio || 0);
    var prevDur = d0 > 0 && isFinite(d0) && !prevEl._tmHold ? d0 : (pair.lastDur || 0);
    pair.lastTime = prevTime;
    pair.lastRatio = ratio;
    pair.lastDur = prevDur;

    var nextEl = loadSlot(pair, targetTheme, "auto");
    if (!nextEl) return null;

    var token = {};
    pair.token = token;
    nextEl._tmHold = true;

    return new Promise(function (resolve) {
      var done = false;
      var finish = function () {
        if (done) return;
        done = true;
        if (pair.token === token) {
          nextEl._tmHold = false;
          nextEl.classList.remove("is-loading");
          setVisibleSlot(pair, targetTheme);
          if (wasPlaying && !isStale() && !reducedMq.matches) {
            var pr = nextEl.play();
            if (pr && pr.catch) pr.catch(noop);
          }
          waitPainted(nextEl, resolve);
        } else {
          resolve();
        }
      };

      var seekAndReveal = function () {
        if (pair.token !== token) return resolve();
        var d = nextEl.duration;
        var target = (prevDur > 0 && Math.abs(d - prevDur) <= 0.5 && prevTime > 0.03)
          ? Math.min(d - 0.05, prevTime)
          : (ratio > 0.01 && d > 0 && isFinite(d) ? Math.min(d - 0.05, ratio * d) : 0);
        if (!(target > 0.02) || Math.abs((nextEl.currentTime || 0) - target) < 0.04) {
          return finish();
        }
        var t = setTimeout(finish, 300);
        nextEl.addEventListener("seeked", function () { clearTimeout(t); finish(); }, { once: true });
        try { nextEl.currentTime = target; } catch (e) { clearTimeout(t); finish(); }
      };

      if (nextEl.readyState >= 2) {
        seekAndReveal();
      } else {
        nextEl.addEventListener("loadeddata", seekAndReveal, { once: true });
        nextEl.addEventListener("error", function () {
          if (pair.token === token) {
            nextEl._tmHold = false;
            setVisibleSlot(pair, targetTheme);
          }
          resolve();
        }, { once: true });
      }
    });
  }

  function prepareSwitch(targetTheme, opts) {
    opts = opts || {};
    var isStale = opts.isStale || function () { return false; };
    var timeoutMs = opts.timeoutMs == null ? 900 : opts.timeoutMs;
    var tasks = [];
    Array.prototype.forEach.call(document.querySelectorAll("img.only-" + targetTheme), function (img) {
      if (isShown(img, SWITCH_MARGIN)) tasks.push(decodeImg(img));
    });
    allVideos().forEach(function (v) {
      var pair = getPair(v);
      var s = sources(v, targetTheme);
      if (!s.src) return;
      if (pair.activeTheme === targetTheme && pair.slots[targetTheme] && pair.slots[targetTheme].getAttribute("src") === s.src) return;
      if (isShown(v, SWITCH_MARGIN)) {
        var p = swapVisible(pair, targetTheme, isStale);
        if (p) tasks.push(p);
      } else {
        setVisibleSlot(pair, targetTheme);
        parkSlot(pair, targetTheme);
      }
    });
    if (!tasks.length) return Promise.resolve();
    return Promise.race([
      Promise.allSettled ? Promise.allSettled(tasks) : Promise.all(tasks.map(function (t) { return t.catch(noop); })),
      new Promise(function (r) { setTimeout(r, timeoutMs); })
    ]).then(noop);
  }

  window.ThemeMedia = {
    currentTheme: currentTheme,
    init: init,
    warmup: warmup,
    prepareSwitch: prepareSwitch,
    hydrate: hydrate,
    setInView: setInView
  };
})();
