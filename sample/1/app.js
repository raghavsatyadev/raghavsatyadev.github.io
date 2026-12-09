/* Sample 1 · rAF parallax engine, aperture wipe, pointer depth, theme + reveal */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wideMq = window.matchMedia('(min-width: 900px)');
  var fineMq = window.matchMedia('(hover: hover) and (pointer: fine)');
  var reduced = reduceMq.matches;

  /* ---------- Theme ---------- */
  var themeBtn = document.querySelector('[data-theme-toggle]');
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(t, save) {
    root.dataset.theme = t;
    if (themeMeta) themeMeta.setAttribute('content', t === 'dark' ? '#08090d' : '#f7f5f0');
    if (themeBtn) themeBtn.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    if (save) { try { localStorage.setItem('s1-theme', t); } catch (e) { /* private mode */ } }
  }
  applyTheme(root.dataset.theme === 'light' ? 'light' : 'dark', false);
  if (themeBtn) themeBtn.addEventListener('click', function () {
    applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
  });

  /* ---------- Layout cache ---------- */
  var vh = window.innerHeight;
  var items = [];      // scroll-speed layers: { el, speed, wide, top, h }
  var depthEls = [];   // pointer-depth layers: { el, depth }
  var wipe = null;     // aperture section measurements

  function docTop(el) { return el.getBoundingClientRect().top + window.scrollY; }

  function collect() {
    items = Array.prototype.map.call(document.querySelectorAll('[data-speed]'), function (el) {
      return { el: el, anchor: el.closest('[data-anchor]') || el.parentElement, speed: parseFloat(el.dataset.speed) || 1, wide: el.hasAttribute('data-wide'), top: 0, h: 0 };
    });
    depthEls = Array.prototype.map.call(document.querySelectorAll('.pt[data-depth]'), function (el) {
      return { el: el, depth: parseFloat(el.dataset.depth) || 0 };
    });
    var sec = document.querySelector('.wipe');
    if (sec) {
      wipe = {
        sec: sec, top: 0, h: 0,
        stage: sec.querySelector('.stage'),
        desk: sec.querySelector('[data-wipe="desk"]'),
        phone: sec.querySelector('[data-wipe="phone"]'),
        left: sec.querySelector('.shutter-l'),
        right: sec.querySelector('.shutter-r')
      };
    }
  }

  function measure() {
    vh = window.innerHeight;
    items.forEach(function (it) { it.top = docTop(it.anchor); it.h = it.anchor.offsetHeight; });
    if (wipe) { wipe.top = docTop(wipe.sec); wipe.h = wipe.sec.offsetHeight; }
  }

  /* ---------- Motion state ---------- */
  var target = window.scrollY, current = target;
  var ptr = { tx: 0, ty: 0, x: 0, y: 0 };
  var raf = 0, chromeOn = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function px(n) { return Math.round(n * 100) / 100; }

  function setChrome(y) {
    var on = y > 120;
    if (on !== chromeOn) { chromeOn = on; root.classList.toggle('scrolled', on); }
  }

  function renderItems(y) {
    var wide = wideMq.matches;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.wide && !wide) { if (it.el.style.transform) it.el.style.transform = ''; continue; }
      // Offset of the anchor's centre from the viewport centre; (speed - 1) * d gives the visual velocity `speed`.
      var d = clamp(it.top + it.h / 2 - (y + vh / 2), -vh * 1.2, vh * 1.2);
      it.el.style.transform = 'translate3d(0,' + px((it.speed - 1) * d) + 'px,0)';
    }
  }

  function renderWipe(y) {
    if (!wipe || !wipe.left) return;
    var span = Math.max(1, wipe.h - vh);
    var t = clamp((y - wipe.top) / span, 0, 1);
    // Begin parting as the section rises into view so the seam is visible on arrival.
    var p = smooth(-0.12, 0.5, (y - wipe.top) / span);
    wipe.left.style.transform = 'translate3d(' + px(-p * 101) + '%,0,0)';
    wipe.right.style.transform = 'translate3d(' + px(p * 101) + '%,0,0)';
    wipe.left.style.visibility = wipe.right.style.visibility = p > 0.995 ? 'hidden' : '';
    wipe.stage.style.transform = 'scale(' + (0.9 + 0.1 * p).toFixed(4) + ')';
    var drift = (0.5 - t) * vh * 0.1;           // desktop drifts slowly
    var rise = (1 - p) * vh * 0.18;              // phone rises in as the aperture opens
    wipe.desk.style.transform = 'translate3d(0,' + px(drift) + 'px,0)';
    wipe.phone.style.transform = 'translate3d(0,' + px(drift * 1.35 * 2.2 + rise) + 'px,0)';
  }

  function renderPointer() {
    for (var i = 0; i < depthEls.length; i++) {
      var d = depthEls[i];
      d.el.style.transform = 'translate3d(' + px(ptr.x * d.depth) + 'px,' + px(ptr.y * d.depth * 0.6) + 'px,0)';
    }
  }

  function frame() {
    raf = 0;
    current += (target - current) * 0.14;
    if (Math.abs(target - current) < 0.08) current = target;
    ptr.x += (ptr.tx - ptr.x) * 0.08;
    ptr.y += (ptr.ty - ptr.y) * 0.08;
    var ptrBusy = Math.abs(ptr.tx - ptr.x) > 0.001 || Math.abs(ptr.ty - ptr.y) > 0.001;

    renderItems(current);
    renderWipe(current);
    if (current < vh * 1.2) renderPointer();

    if (current !== target || ptrBusy) kick();
  }

  function kick() {
    if (!raf && !reduced && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function clearMotion() {
    items.forEach(function (it) { it.el.style.transform = ''; });
    depthEls.forEach(function (d) { d.el.style.transform = ''; });
    if (wipe && wipe.left) {
      [wipe.left, wipe.right, wipe.stage, wipe.desk, wipe.phone].forEach(function (el) { el.style.transform = ''; el.style.visibility = ''; });
    }
  }

  /* ---------- Events ---------- */
  window.addEventListener('scroll', function () {
    target = window.scrollY;
    setChrome(target);
    kick();
  }, { passive: true });

  var resizeT = 0;
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () { measure(); target = window.scrollY; kick(); }, 120);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('load', onResize);
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(document.body);

  var cover = document.querySelector('.cover');
  if (cover) {
    cover.addEventListener('pointermove', function (e) {
      if (!fineMq.matches || reduced) return;
      ptr.tx = (e.clientX / window.innerWidth) * 2 - 1;
      ptr.ty = (e.clientY / window.innerHeight) * 2 - 1;
      kick();
    }, { passive: true });
    cover.addEventListener('pointerleave', function () { ptr.tx = 0; ptr.ty = 0; kick(); });
  }

  function syncCue() { root.classList.toggle('cue-paused', document.hidden || !cueVisible || reduced); }
  var cueVisible = true;

  document.addEventListener('visibilitychange', function () {
    syncCue();
    if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } pauseVideos(); }
    else { target = window.scrollY; kick(); playVisible(); }
  });

  function stopMotion() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    clearTimeout(resizeT);
    ptr.tx = ptr.ty = ptr.x = ptr.y = 0;
    clearMotion();
  }

  function onReduceChange() {
    reduced = reduceMq.matches;
    syncCue();
    syncVideoControls();
    if (reduced) { stopMotion(); pauseVideos(); }
    else { measure(); current = target = window.scrollY; kick(); playVisible(); }
  }
  if (reduceMq.addEventListener) reduceMq.addEventListener('change', onReduceChange);
  else if (reduceMq.addListener) reduceMq.addListener(onReduceChange);
  function onWideChange() {
    if (reduced) return;
    measure(); renderItems(current);
  }
  if (wideMq.addEventListener) wideMq.addEventListener('change', onWideChange);
  else if (wideMq.addListener) wideMq.addListener(onWideChange);

  var cueEl = document.querySelector('.scroll-cue');
  if (cueEl && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      cueVisible = entries[entries.length - 1].isIntersecting;
      syncCue();
    }).observe(cueEl);
  }

  /* ---------- Videos: play only when visible ---------- */
  var videos = Array.prototype.slice.call(document.querySelectorAll('video[data-play]'));
  var visible = new Set();
  var userPaused = new Set();   // videos the visitor paused by hand stay paused
  var toggles = Array.prototype.slice.call(document.querySelectorAll('[data-video-toggle]'));
  function videoFor(btn) { var box = btn.closest('.dev') || btn.parentElement; return box && box.querySelector('video[data-play]'); }
  function syncToggle(btn) {
    var v = videoFor(btn);
    if (!v) return;
    var playing = !v.paused && !v.ended;
    btn.dataset.state = playing ? 'playing' : 'paused';
    btn.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
  }
  function syncVideoControls() {
    // Reduced motion: no autoplay, so show native controls and hide the overlay toggle.
    videos.forEach(function (v) { v.controls = reduced; });
    toggles.forEach(function (btn) { btn.hidden = reduced; syncToggle(btn); });
  }
  function tryPlay(v) {
    if (reduced || document.hidden || userPaused.has(v)) return;
    var pr = v.play();
    if (pr && pr.catch) pr.catch(function () { /* autoplay refused: poster stays */ });
  }
  function pauseVideos() { videos.forEach(function (v) { v.pause(); }); }
  videos.forEach(function (v) {
    ['play', 'pause', 'ended'].forEach(function (ev) { v.addEventListener(ev, function () { toggles.forEach(syncToggle); }); });
  });
  toggles.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var v = videoFor(btn);
      if (!v) return;
      if (v.paused || v.ended) {
        userPaused.delete(v);
        var pr = v.play();
        if (pr && pr.catch) pr.catch(function () { /* blocked: leave the button on Play */ });
      } else {
        userPaused.add(v);
        v.pause();
      }
    });
  });
  syncVideoControls();
  function playVisible() { visible.forEach(tryPlay); }
  if ('IntersectionObserver' in window) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { visible.add(en.target); tryPlay(en.target); }
        else { visible.delete(en.target); en.target.pause(); }
      });
    }, { threshold: 0.2 });
    videos.forEach(function (v) { vio.observe(v); });
  }

  /* ---------- Reveal on scroll ---------- */
  var rvEls = document.querySelectorAll('.rv');
  if (reduced || !('IntersectionObserver' in window)) {
    Array.prototype.forEach.call(rvEls, function (el) { el.classList.add('in'); });
  } else {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); rio.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    Array.prototype.forEach.call(rvEls, function (el) { rio.observe(el); });
  }

  /* ---------- Boot ---------- */
  collect();
  measure();
  setChrome(window.scrollY);
  syncCue();
  if (reduced) clearMotion();
  else { current = target = window.scrollY; renderItems(current); renderWipe(current); }
})();
