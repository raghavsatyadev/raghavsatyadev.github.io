/* Sample 1 · rAF parallax engine, aperture wipe, card depth, pointer depth, theme + reveal */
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
  // Theme-paired screenshots and videos (theme-media.js, loaded before this file).
  var media = window.ThemeMedia;
  if (media) media.init();
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
    if (media) media.prepareSwitch(next, { timeoutMs: 250 });
    onResize();   // the bento now shows the other theme's screenshot: re-measure its over-scan
  });

  /* ---------- Layout cache ---------- */
  var vh = window.innerHeight;
  var items = [];      // scroll-speed layers: { el, speed, fx, wide, cover, top, h }
  var depthEls = [];   // pointer-depth layers: { el, depth }
  var tiles = [];      // gallery device frames: { el, box, top, h }
  var bentos = [];     // bento screenshots: { imgs (light + dark pair), wrap, box, top, h, sc, amp }
  var wipe = null;     // aperture section measurements

  function docTop(el) { return el.getBoundingClientRect().top + window.scrollY; }
  // Layout position that ignores transforms (cards sit inside translated columns).
  function layoutTop(el) { var t = 0; for (var n = el; n; n = n.offsetParent) t += n.offsetTop; return t; }

  function collect() {
    items = Array.prototype.map.call(document.querySelectorAll('[data-speed], [data-fx]'), function (el) {
      var anchor = el.closest('[data-anchor]') || el.parentElement;
      return { el: el, anchor: anchor, speed: parseFloat(el.dataset.speed) || 1, fx: FX[el.dataset.fx] || null, wide: el.hasAttribute('data-wide'), mclamp: parseFloat(el.dataset.mclamp) || 0, cover: anchor.classList.contains('cover'), top: 0, h: 0 };
    });
    tiles = Array.prototype.map.call(document.querySelectorAll('.tile .dev'), function (el) {
      return { el: el, box: el.closest('.tile'), top: 0, h: 0 };
    });
    bentos = [];
    Array.prototype.forEach.call(document.querySelectorAll('.bx'), function (box) {
      var wrap = box.querySelector('.shot, .ide-pane'), imgs = wrap ? Array.prototype.slice.call(wrap.querySelectorAll('img')) : [];
      if (imgs.length) bentos.push({ imgs: imgs, wrap: wrap, box: box, top: 0, h: 0, sc: 1.07, amp: 0 });
    });
    depthEls = Array.prototype.map.call(document.querySelectorAll('.pt[data-depth]'), function (el) {
      return { el: el, depth: parseFloat(el.dataset.depth) || 0 };
    });
    var sec = document.querySelector('.wipe');
    if (sec) {
      wipe = {
        sec: sec, top: 0, h: 0,
        stage: sec.querySelector('.stage'),
        tag: sec.querySelector('.stage-tag'),
        desk: sec.querySelector('[data-wipe="desk"]'),
        phone: sec.querySelector('[data-wipe="phone"]'),
        left: sec.querySelector('.shutter-l'),
        right: sec.querySelector('.shutter-r')
      };
    }
  }

  // Of a light/dark pair only one renders; the hidden one has no box.
  function shownHeight(imgs) {
    for (var i = 0; i < imgs.length; i++) if (imgs[i].offsetHeight > 0) return imgs[i].offsetHeight;
    return 0;
  }

  function measure() {
    vh = window.innerHeight;
    items.forEach(function (it) { it.top = docTop(it.anchor); it.h = it.anchor.offsetHeight; });
    if (wipe) { wipe.top = docTop(wipe.sec); wipe.h = wipe.sec.offsetHeight; wipeSide = 0; }
    tiles.forEach(function (c) { c.top = layoutTop(c.box); c.h = c.box.offsetHeight; });
    bentos.forEach(function (c) {
      c.top = layoutTop(c.box); c.h = c.box.offsetHeight;
      // The scale over-scan must cover the travel, or the frame background shows at the clip edge.
      var ih = shownHeight(c.imgs), slack = Math.max(0, (c.wrap.offsetHeight - ih) / 2);
      c.sc = 1.07; c.amp = 0;
      if (ih > 0) {
        if (slack + (c.sc - 1) * ih / 2 < BENTO_AMP + 1) c.sc = Math.min(1.16, 1 + 2 * (BENTO_AMP + 1 - slack) / ih);
        c.amp = Math.min(BENTO_AMP, Math.max(0, slack + (c.sc - 1) * ih / 2 - 1));
      }
    });
  }

  /* ---------- Per-layer 3D extras: q = cover progress (0..1) or card offset (-1..1) ---------- */
  var BENTO_AMP = 18;
  function px(n) { return Math.round(n * 100) / 100; }
  function r4(n) { return n.toFixed(4); }
  var FX = {
    mid: function (q) { return ' perspective(1600px) rotateY(' + px(-17 - 12 * q) + 'deg) rotateX(' + px(8 + 8 * q) + 'deg) rotateZ(' + px(1.2 + 3 * q) + 'deg) scale(' + r4(1 - 0.1 * q) + ')'; },
    copy: function (q, y, it) {
      var u = clamp(y / (vh * 0.75), 0, 1);
      it.el.style.opacity = r4(1 - 0.75 * u);
      return ' scale(' + r4(1 - 0.05 * u) + ')';
    },
    phone: function (q) { return ' rotate(' + px(5 + 9 * q) + 'deg)'; },
    watch: function (q) { return ' rotate(' + px(-9 - 14 * q) + 'deg)'; },
    pbdesk: function (q) { return ' perspective(1400px) rotateY(' + px(q * -10) + 'deg) rotateX(' + px(q * 5) + 'deg)'; },
    pbphone: function (q) { return ' perspective(1000px) rotateY(' + px(q * 14) + 'deg) rotateX(' + px(q * -8) + 'deg)'; }
  };

  /* ---------- Motion state ---------- */
  var target = window.scrollY, current = target;
  var ptr = { tx: 0, ty: 0, x: 0, y: 0 };
  var raf = 0, chromeOn = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  function setChrome(y) {
    var on = y > 120;
    if (on !== chromeOn) { chromeOn = on; root.classList.toggle('scrolled', on); }
  }

  function renderItems(y) {
    var wide = wideMq.matches, lo = y - vh * 1.4, hi = y + vh * 2.4;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.wide && !wide) { if (it.el.style.transform) it.el.style.transform = ''; continue; }
      if (it.top + it.h < lo || it.top > hi) continue;   // off-screen: skip the work
      var d, q;
      if (it.cover) {
        // Cover layers rest at exactly 0 whatever the cover's height: velocity = speed, offset = (1 - speed) * scrollY.
        d = -clamp(y, 0, it.h + vh);
        q = clamp(y / vh, 0, 1);
      } else {
        // Offset of the anchor's centre from the viewport centre; (speed - 1) * d gives the visual velocity `speed`.
        d = clamp(it.top + it.h / 2 - (y + vh / 2), -vh * 1.2, vh * 1.2);
        q = clamp(-d / vh, -1, 1);
      }
      var ty = (it.speed - 1) * d;
      if (it.mclamp && !wide) ty = clamp(ty, -it.mclamp, it.mclamp);   // below 900px the strong parallax must not climb over the copy
      it.el.style.transform = 'translate3d(0,' + px(ty) + 'px,0)' + (it.fx ? it.fx(q, y, it) : '');
    }
  }

  // -1 as a card enters at the bottom, 0 centred, +1 as it leaves at the top.
  function cardOffset(y, c) { return clamp((y + vh / 2 - (c.top + c.h / 2)) / ((vh + c.h) / 2), -1, 1); }

  function renderCards(y) {
    var wide = wideMq.matches, lo = y - vh * 1.4, hi = y + vh * 2.4, i, c, o;
    for (i = 0; i < tiles.length; i++) {
      c = tiles[i];
      if (c.top + c.h < lo || c.top > hi) continue;
      o = cardOffset(y, c);
      c.el.style.transform = wide
        ? 'perspective(900px) rotateX(' + px(o * -4) + 'deg) scale(' + r4(1 - 0.02 * Math.abs(o)) + ')'
        : 'translate3d(0,' + px(o * -16) + 'px,0) perspective(900px) rotateX(' + px(o * -10) + 'deg) scale(' + r4(1 - 0.05 * Math.abs(o)) + ')';
    }
    for (i = 0; i < bentos.length; i++) {
      c = bentos[i];
      if (c.top + c.h < lo || c.top > hi) continue;
      o = 'translate3d(0,' + px(cardOffset(y, c) * -c.amp) + 'px,0) scale(' + r4(c.sc) + ')';
      for (var k = 0; k < c.imgs.length; k++) c.imgs[k].style.transform = o;
    }
  }

  var wipeSide = 0;   // 0 = live; -1 / 1 = parked at the above / below boundary state
  function renderWipe(y) {
    if (!wipe || !wipe.left) return;
    // Far off-screen: write the boundary state once per side, then idle.
    var side = y + vh < wipe.top - vh * 0.5 ? -1 : y > wipe.top + wipe.h + vh * 0.5 ? 1 : 0;
    if (side && side === wipeSide) return;
    wipeSide = side;
    var span = Math.max(1, wipe.h - vh);
    var t = clamp((y - wipe.top) / span, 0, 1);
    // Begin parting as the section rises into view so the seam is visible on arrival.
    var p = smooth(-0.12, 0.5, (y - wipe.top) / span);
    wipe.left.style.transform = 'translate3d(' + px(-p * 101) + '%,0,0)';
    wipe.right.style.transform = 'translate3d(' + px(p * 101) + '%,0,0)';
    wipe.left.style.visibility = wipe.right.style.visibility = p > 0.995 ? 'hidden' : '';
    wipe.stage.style.transform = 'scale(' + r4(0.82 + 0.21 * p) + ')';
    var drift = (0.5 - t) * vh * 0.14;                          // desktop drifts slowly
    var glide = (0.5 - t) * vh * 0.42 + (1 - p) * vh * 0.28;    // phone glides boldly the other way, rising in as the aperture opens
    wipe.desk.style.transform = 'translate3d(0,' + px(drift) + 'px,0) perspective(1100px) rotateX(' + px(10 * (1 - p)) + 'deg)';
    wipe.phone.style.transform = 'translate3d(0,' + px(glide) + 'px,0)';
    if (wipe.tag) {   // the label rides the desk and fades before it can reach the top edge or the corner chrome
      wipe.tag.style.transform = 'translate3d(0,' + px(drift) + 'px,0)';
      wipe.tag.style.opacity = r4(1 - smooth(0.5, 0.85, t));
    }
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
    renderCards(current);
    renderWipe(current);
    if (current < vh * 1.2) renderPointer();

    if (current !== target || ptrBusy) kick();
  }

  function kick() {
    if (!raf && !reduced && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function clearEl(el) { el.style.transform = ''; el.style.opacity = ''; el.style.visibility = ''; }
  function clearMotion() {
    items.forEach(function (it) { clearEl(it.el); });
    depthEls.forEach(function (d) { clearEl(d.el); });
    tiles.forEach(function (c) { clearEl(c.el); });
    bentos.forEach(function (c) { c.imgs.forEach(clearEl); });
    if (wipe && wipe.left) {
      [wipe.left, wipe.right, wipe.stage, wipe.desk, wipe.phone, wipe.tag].forEach(function (el) { if (el) clearEl(el); });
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
    measure(); renderItems(current); renderCards(current);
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
        if (media && v.dataset.pendingSrc) media.hydrate(v.parentElement || v);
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
        if (en.isIntersecting) {
          // A theme video parked off-screen loads its file now (also with reduced motion or a user pause).
          if (media && en.target.dataset.pendingSrc) media.hydrate(en.target.parentElement || en.target);
          visible.add(en.target);
          tryPlay(en.target);
        }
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
  else { current = target = window.scrollY; renderItems(current); renderCards(current); renderWipe(current); }
})();
