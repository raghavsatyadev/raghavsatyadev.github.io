// Theme-aware media: every <video data-theme-video> carries data-src-light/-dark and data-poster-light/-dark
// and sits in a .vid-shell over a decoded poster of each theme (img.vid-poster.only-light/.only-dark).
// init() loads the current theme's file (lazily when off-screen), warmup() pre-fetches the other theme
// while the pointer is on the toggle, and prepareSwitch() swaps visible media to the new theme and
// resolves once it is ready (or after timeoutMs), so a View Transition can capture the finished frame.
// Pages and samples call ThemeMedia.hydrate(container) when a tab or panel reveals a video.
(function () {
  "use strict";
  if (window.ThemeMedia) return;

  var root = document.documentElement;
  var darkMq = matchMedia("(prefers-color-scheme: dark)");
  var reducedMq = matchMedia("(prefers-reduced-motion: reduce)");
  var LAZY_MARGIN = 320;
  var SWITCH_MARGIN = 200;
  var VIDEO_SEL = "video[data-theme-video]";
  var HOST_SEL = ".vid-shell, .phone, .desktop, .watch, .card-media, figure, .shot, .dev, .v, .hx-view";
  var READY_EVENTS = ["loadeddata", "canplay", "playing"];
  var noop = function () {};
  var inited = false;
  var io = null;
  var warmers = [];   // detached <video> elements buffering the other theme: { url, el }, oldest first
  var warmedPosters = {};

  function currentTheme() {
    var t = root.dataset.theme;
    return t === "dark" || (!t && darkMq.matches) ? "dark" : "light";
  }

  function sources(v, theme) {
    var dark = theme === "dark";
    return { src: v.dataset[dark ? "srcDark" : "srcLight"], poster: v.dataset[dark ? "posterDark" : "posterLight"] };
  }

  // An element hidden with display:none has no box, so measure its frame instead.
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

  // Inactive tabs/panels in the samples (.v, .hx-view, .hx-slide, .stage .shot) hide with visibility, which inherits.
  function isShown(el, marginPx) {
    return isInViewport(el, marginPx) && getComputedStyle(el).visibility !== "hidden";
  }

  function decodeImg(img) {
    return new Promise(function (resolve) {
      try { img.loading = "eager"; } catch (e) { /* old browsers */ }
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

  // Each video reveals itself (drops .is-loading) once it has a frame, unless a switch is holding it for a seek.
  // An error keeps .is-loading on, so the poster underneath stays in view.
  function track(v) {
    if (v._tmTracked) return;
    v._tmTracked = true;
    var reveal = function () { if (!v._tmHold && v.getAttribute("src")) v.classList.remove("is-loading"); };
    READY_EVENTS.forEach(function (ev) { v.addEventListener(ev, reveal); });
    // With native controls showing (reduced motion) the poster frame is enough; never hide the controls.
    v.addEventListener("loadedmetadata", function () { if (v.controls) reveal(); });
  }

  // Load the theme's file now. Returns false when the right file is already in place.
  function loadNow(v, theme, preload) {
    var s = sources(v, theme);
    if (!s.src) return false;
    v.dataset.activeTheme = theme;
    delete v.dataset.pendingSrc;
    if (s.poster && v.getAttribute("poster") !== s.poster) v.poster = s.poster;
    if (v.getAttribute("src") === s.src) { if (v.readyState >= 2) v.classList.remove("is-loading"); return false; }
    v._tmToken = {};
    v._tmHold = false;
    v.classList.add("is-loading");
    v.preload = preload;
    v.src = s.src;
    v.load();
    return true;
  }

  // Park the theme's file until the video comes near the viewport or its panel is shown.
  function park(v, theme) {
    var s = sources(v, theme);
    if (!s.src) return;
    v.dataset.activeTheme = theme;
    if (s.poster && v.getAttribute("poster") !== s.poster) v.poster = s.poster;
    if (v.getAttribute("src") === s.src) { delete v.dataset.pendingSrc; return; }
    v._tmToken = {};
    v._tmHold = false;
    v.pause();
    v.classList.add("is-loading");
    v.dataset.pendingSrc = s.src;
    v.preload = "none";
    if (v.hasAttribute("src")) { v.removeAttribute("src"); v.load(); }
    // Re-observing fires a fresh callback, so a video already inside the lazy margin hydrates at once.
    if (io) { io.unobserve(v); io.observe(v); }
  }

  function keptPreload(v) {
    var p = v.getAttribute("preload");
    return p && p !== "none" ? p : "metadata";
  }

  function hydrate(container) {
    var theme = currentTheme();
    allVideos(container).forEach(function (v) {
      track(v);
      if (v.dataset.pendingSrc || v.dataset.activeTheme !== theme) loadNow(v, theme, "auto");
    });
  }

  function init() {
    if (inited) return;
    inited = true;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var v = e.target;
          if (!e.isIntersecting || !v.dataset.pendingSrc) return;
          if (getComputedStyle(v).visibility === "hidden") return;
          loadNow(v, v.dataset.activeTheme || currentTheme(), keptPreload(v));
        });
      }, { rootMargin: LAZY_MARGIN + "px 0px" });
    }
    var theme = currentTheme();
    allVideos().forEach(function (v) {
      track(v);
      if (io) io.observe(v);
      if (!io || isShown(v, LAZY_MARGIN)) loadNow(v, theme, keptPreload(v));
      else park(v, theme);
    });

    var warmOther = function () { warmup(currentTheme() === "dark" ? "light" : "dark"); };
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-toggle]"), function (btn) {
      ["pointerenter", "focus", "pointerdown"].forEach(function (ev) { btn.addEventListener(ev, warmOther, { passive: true }); });
    });

    var onScheme = function () { if (!root.dataset.theme) prepareSwitch(currentTheme(), { timeoutMs: 250 }); };
    if (darkMq.addEventListener) darkMq.addEventListener("change", onScheme);
    else if (darkMq.addListener) darkMq.addListener(onScheme);
  }

  function warmVideo(url) {
    for (var i = 0; i < warmers.length; i++) if (warmers[i].url === url) return;
    if (warmers.length >= 2) {
      var old = warmers.shift();
      old.el.removeAttribute("src");
      old.el.load();
    }
    var el = document.createElement("video");
    el.muted = el.playsInline = true;
    el.setAttribute("playsinline", "");
    el.preload = "auto";
    el.src = url;
    warmers.push({ url: url, el: el });
  }

  function warmup(targetTheme) {
    var net = slowNet();
    if (net.skip) return;
    Array.prototype.forEach.call(document.querySelectorAll("img.only-" + targetTheme), function (img) {
      if (isShown(img, SWITCH_MARGIN)) decodeImg(img);
    });
    if (net.no3g) return;
    var warmed = 0;
    allVideos().forEach(function (v) {
      if (warmed >= 2 || !isShown(v, SWITCH_MARGIN)) return;
      var s = sources(v, targetTheme);
      if (!s.src || v.getAttribute("src") === s.src) return;
      warmed++;
      if (s.poster && !warmedPosters[s.poster]) {
        warmedPosters[s.poster] = true;
        var im = new Image();
        im.src = s.poster;
        if (im.decode) im.decode().catch(noop);
      }
      warmVideo(s.src);
    });
  }

  // Swap a visible video in place: the decoded poster shows underneath while the new file loads,
  // then it seeks to the same point in the loop and resumes if it was playing.
  // Remembers the last valid playback time/ratio across rapid back-and-forth theme switches.
  function swapVisible(v, targetTheme, isStale) {
    var wasPlaying = (!v.paused && !v.ended) || !!v._tmWasPlaying;
    var d0 = v.duration;
    var prevTime = d0 > 0 && isFinite(d0) && !v._tmHold ? v.currentTime : (v._tmLastTime || 0);
    var ratio = d0 > 0 && isFinite(d0) && !v._tmHold ? (v.currentTime / d0) : (v._tmLastRatio || 0);
    var prevDur = d0 > 0 && isFinite(d0) && !v._tmHold ? d0 : (v._tmLastDur || 0);
    v._tmLastTime = prevTime;
    v._tmLastRatio = ratio;
    v._tmLastDur = prevDur;
    v._tmWasPlaying = wasPlaying;
    if (!loadNow(v, targetTheme, "auto")) return null;
    var token = v._tmToken;
    v._tmHold = true;
    return new Promise(function (resolve) {
      var done = false;
      var finish = function () {
        if (done) return;
        done = true;
        if (v._tmToken === token) {
          v._tmHold = false;
          v._tmWasPlaying = false;
          v.classList.remove("is-loading");
          if (wasPlaying && !isStale() && !reducedMq.matches) {
            var pr = v.play();
            if (pr && pr.catch) pr.catch(noop);
          }
        }
        resolve();
      };
      // Stays registered past the caller's timeout, so a slow file still reveals and resumes when it lands.
      v.addEventListener("loadeddata", function () {
        if (v._tmToken !== token || v.dataset.activeTheme !== targetTheme) return resolve();
        var d = v.duration;
        var target = (prevDur > 0 && Math.abs(d - prevDur) <= 0.5 && prevTime > 0.05)
          ? Math.min(d - 0.05, prevTime)
          : (ratio > 0.01 && d > 0 && isFinite(d) ? Math.min(d - 0.05, ratio * d) : 0);
        if (!(target > 0.02)) return finish();
        var t = setTimeout(finish, 160);
        v.addEventListener("seeked", function () { clearTimeout(t); finish(); }, { once: true });
        try { v.currentTime = target; } catch (e) { clearTimeout(t); finish(); }
      }, { once: true });
      v.addEventListener("error", function () {
        if (v._tmToken === token) v._tmHold = false;
        resolve();
      }, { once: true });
    });
  }

  function prepareSwitch(targetTheme, opts) {
    opts = opts || {};
    var isStale = opts.isStale || function () { return false; };
    var timeoutMs = opts.timeoutMs == null ? 420 : opts.timeoutMs;
    var tasks = [];
    Array.prototype.forEach.call(document.querySelectorAll("img.only-" + targetTheme), function (img) {
      if (isShown(img, SWITCH_MARGIN)) tasks.push(decodeImg(img));
    });
    allVideos().forEach(function (v) {
      track(v);
      var s = sources(v, targetTheme);
      if (!s.src) return;
      if (v.dataset.activeTheme === targetTheme && v.getAttribute("src") === s.src && !v.dataset.pendingSrc) return;
      if (isShown(v, SWITCH_MARGIN)) {
        var p = swapVisible(v, targetTheme, isStale);
        if (p) tasks.push(p);
      } else {
        park(v, targetTheme);
      }
    });
    if (!tasks.length) return Promise.resolve();
    return Promise.race([
      Promise.allSettled ? Promise.allSettled(tasks) : Promise.all(tasks.map(function (t) { return t.catch(noop); })),
      new Promise(function (r) { setTimeout(r, timeoutMs); })
    ]).then(noop);
  }

  window.ThemeMedia = { currentTheme: currentTheme, init: init, warmup: warmup, prepareSwitch: prepareSwitch, hydrate: hydrate };
})();
