/* Sample 3 — Swiss Editorial Bento + Interactive Device Deck */
(() => {
  'use strict';
  const root = document.documentElement;
  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reduceMq.matches;

  /* ---------- theme ---------- */
  const themeBtn = document.querySelector('[data-theme-toggle]');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const syncTheme = () => {
    const dark = root.dataset.theme === 'dark';
    themeBtn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    metaTheme.setAttribute('content', dark ? '#0d0e11' : '#f5f4ef');
  };
  if (!root.dataset.theme) root.dataset.theme = 'light';
  syncTheme();
  // Theme-paired screenshots and videos (theme-media.js, loaded before this file).
  const media = window.ThemeMedia;
  if (media) media.init();
  themeBtn.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('s3-theme', root.dataset.theme); } catch (e) { /* private mode */ }
    syncTheme();
    if (media) media.prepareSwitch(root.dataset.theme, { timeoutMs: 250 });
  });

  /* ---------- spotlight deck ---------- */
  const deck = document.querySelector('[data-deck]');
  const cards = [...deck.querySelectorAll('.dcard')];
  const dots = [...document.querySelectorAll('.dots i')];
  const numEl = document.querySelector('[data-deck-num]');
  const live = document.querySelector('[data-deck-live]');
  const n = cards.length;
  let idx = 0;

  const dotsBox = document.querySelector('.dots');
  const render = () => {
    // don't hide a card that still owns focus: hand it to the new front card
    const ae = document.activeElement;
    if (ae && ae !== document.body && cards.some((c, i) => i !== idx && c.contains(ae))) {
      (cards[idx].querySelector('a') || deck).focus({ preventScroll: true });
    }
    cards.forEach((card, i) => {
      const pos = (i - idx + n) % n;
      card.style.setProperty('--pos', pos);
      card.dataset.pos = pos;
      const front = pos === 0;
      card.setAttribute('aria-hidden', String(!front));
      card.querySelectorAll('a').forEach((a) => { a.tabIndex = front ? 0 : -1; });
    });
    dots.forEach((d, i) => {
      d.classList.toggle('on', i === idx);
      d.style.setProperty('--x', i * 14 + (i > idx ? 20 : 0)); // slot 28px wide for the active pill
    });
    dotsBox.style.setProperty('--ix', idx * 14);
    numEl.textContent = String(idx + 1).padStart(2, '0');
    live.textContent = `${idx + 1} of ${n}: ${cards[idx].dataset.name}`;
  };

  const flingTimers = new WeakMap();
  const clearFling = (card) => {
    clearTimeout(flingTimers.get(card));
    flingTimers.delete(card);
    card.classList.remove('flung-r');
    card.style.zIndex = '';
  };
  const flingOut = (card, right) => {
    if (reduced()) return;
    clearTimeout(flingTimers.get(card)); // a newer fling owns the cleanup
    card.classList.add('flung');
    card.classList.toggle('flung-r', !!right);
    card.style.zIndex = '20';
    flingTimers.set(card, setTimeout(() => {
      flingTimers.delete(card);
      card.classList.remove('flung', 'flung-r');
      card.style.zIndex = '';
    }, 340));
  };
  const flyIn = (card) => {
    if (reduced()) return;
    clearFling(card);
    card.classList.add('dragging', 'flung');
    void card.offsetWidth; // commit the off-stage start position
    card.classList.remove('dragging', 'flung');
  };
  const goTo = (target, dir) => {
    target = (target + n) % n;
    if (target === idx) return;
    const old = cards[idx];
    idx = target;
    if (dir < 0) flyIn(cards[idx]); else flingOut(old, false);
    render();
  };
  const next = () => goTo(idx + 1, 1);
  const prev = () => goTo(idx - 1, -1);

  document.querySelector('[data-deck-next]').addEventListener('click', next);
  document.querySelector('[data-deck-prev]').addEventListener('click', prev);
  deck.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  });
  document.addEventListener('keydown', (e) => {
    const a = document.activeElement;
    if (a && a !== document.body && a !== root) return; // let focused widgets own arrows
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const r = deck.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    e.preventDefault();
    if (e.key === 'ArrowRight') next(); else prev();
  });

  // drag / swipe the front card; tap a back card to bring it forward
  let drag = null;
  let suppressClick = false;
  deck.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const card = e.target.closest('.dcard');
    if (!card || card.dataset.pos !== '0') return;
    drag = { card, x: e.clientX, y: e.clientY, dx: 0, moved: false, id: e.pointerId };
  });
  deck.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) return;
      if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; } // vertical scroll wins
      drag.moved = true;
      drag.card.classList.add('dragging');
      try { drag.card.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    drag.dx = dx;
    drag.card.style.setProperty('--dx', dx.toFixed(1));
  });
  const endDrag = () => {
    if (!drag) return;
    const { card, dx, moved } = drag;
    drag = null;
    card.classList.remove('dragging');
    card.style.removeProperty('--dx');
    if (!moved) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    if (dx < -60) next();
    else if (dx > 60) { const old = card; idx = (idx - 1 + n) % n; flingOut(old, true); flyIn(cards[idx]); render(); }
  };
  deck.addEventListener('pointerup', endDrag);
  deck.addEventListener('pointercancel', endDrag);
  deck.addEventListener('click', (e) => {
    if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
    const card = e.target.closest('.dcard');
    if (card && card.dataset.pos !== '0') { e.preventDefault(); goTo(cards.indexOf(card), 1); }
  }, true);
  deck.addEventListener('dragstart', (e) => e.preventDefault());
  render();

  /* ---------- in-tile screen switchers ---------- */
  document.querySelectorAll('[data-switch]').forEach((tile, t) => {
    const tabs = [...tile.querySelectorAll('[role="tab"]')];
    const stage = tile.querySelector('[role="tabpanel"]');
    const shots = [...stage.querySelectorAll('.shot')];
    stage.id = `s3-stage-${t}`;
    tabs.forEach((tab, i) => {
      tab.id = `s3-tab-${t}-${i}`;
      tab.setAttribute('aria-controls', stage.id);
    });
    const select = (i, focus) => {
      tabs.forEach((tab, j) => {
        const on = i === j;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
      });
      shots.forEach((s, j) => s.classList.toggle('is-on', i === j));
      if (media) media.hydrate(shots[i]);   // a theme video parked in a hidden screen loads when shown
      stage.setAttribute('aria-labelledby', tabs[i].id);
      stage.removeAttribute('aria-label');
      if (focus) tabs[i].focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(i, false));
      tab.addEventListener('keydown', (e) => {
        const map = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
        if (!(e.key in map)) return;
        e.preventDefault();
        e.stopPropagation();
        select((map[e.key] + tabs.length) % tabs.length, true);
      });
    });
    select(0, false);
  });

  /* ---------- ticker: enough copies to cover any viewport ---------- */
  const track = document.querySelector('[data-ticker]');
  const tickerBox = track.parentElement;
  const tickerBtn = document.querySelector('[data-ticker-toggle]');
  const PER = 6; // slides per copy
  const base = [...track.children].slice(0, PER);
  let copies = track.children.length / PER;
  let copyW = 0;
  const addCopy = () => {
    base.forEach((s) => { const c = s.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.appendChild(c); });
    copies += 1;
  };
  addCopy(); // the third copy
  const measureTicker = () => {
    copyW = track.children[PER].offsetLeft - track.children[0].offsetLeft;
    // the strip must stay >= one copy + the viewport wide at every offset (ultrawide screens)
    while (copyW > 0 && copies * copyW < copyW + innerWidth + 8 && copies < 40) {
      addCopy();
    }
  };
  measureTicker();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureTicker(); syncTicker(); });

  // rAF runs only while the ticker is on screen, the tab is visible, motion is allowed and it isn't paused
  let tickerVisible = false;
  let tickerPaused = false;
  let tickerRaf = 0;
  let drift = 0;
  let last = 0;
  const tickerRuns = () => tickerVisible && !document.hidden && !reduced() && !tickerPaused && copyW > 0;
  const tickerFrame = (now) => {
    tickerRaf = 0;
    if (!tickerRuns()) return;
    const dt = Math.min(64, now - last);
    last = now;
    drift += dt * 0.03;
    track.style.setProperty('--tk', (-((drift + scrollY * 0.35) % copyW)).toFixed(1));
    tickerRaf = requestAnimationFrame(tickerFrame);
  };
  function syncTicker() {
    if (tickerRuns()) {
      if (!tickerRaf) { last = performance.now(); tickerRaf = requestAnimationFrame(tickerFrame); }
    } else if (tickerRaf) {
      cancelAnimationFrame(tickerRaf);
      tickerRaf = 0;
    }
  }
  new IntersectionObserver(([en]) => { tickerVisible = en.isIntersecting; syncTicker(); }).observe(tickerBox);
  document.addEventListener('visibilitychange', syncTicker);
  tickerBtn.hidden = reduced();
  tickerBtn.addEventListener('click', () => {
    tickerPaused = !tickerPaused;
    tickerBtn.setAttribute('aria-pressed', String(tickerPaused));
    tickerBtn.firstElementChild.textContent = tickerPaused ? '▶' : '❚❚';
    syncTicker();
  });

  /* ---------- scroll-driven bits ---------- */
  const bar = document.querySelector('.progress span');
  const railFill = document.querySelector('.rail-line span');
  const railLinks = [...document.querySelectorAll('[data-rail]')];
  const railTargets = railLinks.map((a) => document.querySelector(a.getAttribute('href')));
  const mastCopy = document.querySelector('[data-depth]');
  const pbPhone = document.querySelector('[data-parallax]');
  const wide = matchMedia('(min-width: 1024px)');

  const onScroll = () => {
    const y = scrollY;
    const max = Math.max(1, root.scrollHeight - innerHeight);
    const p = Math.min(1, Math.max(0, y / max));
    bar.style.setProperty('--p', p.toFixed(4));
    railFill.style.setProperty('--p', p.toFixed(4));
    let active = 0;
    railTargets.forEach((el, i) => { if (el && el.getBoundingClientRect().top < innerHeight * 0.4) active = i; });
    railLinks.forEach((a, i) => {
      a.classList.toggle('on', i === active);
      if (i === active) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (reduced()) return;
    if (wide.matches) {
      const k = Math.min(y, 700) / 700;
      mastCopy.style.setProperty('--dy', `${(k * 70).toFixed(1)}px`);
      mastCopy.style.setProperty('--do', (1 - k * 0.45).toFixed(3));
    } else {
      mastCopy.style.removeProperty('--dy');
      mastCopy.style.removeProperty('--do');
    }
    if (pbPhone) {
      const r = pbPhone.parentElement.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) {
        const off = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
        pbPhone.style.setProperty('--py', `${Math.max(-22, Math.min(22, off * 44)).toFixed(1)}px`);
      }
    }
  };

  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; onScroll(); });
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', () => { measureTicker(); syncTicker(); queue(); });
  onScroll();

  // reduced motion toggled live: drop every inline motion value, or stop/resume the loops
  reduceMq.addEventListener('change', () => {
    if (reduced()) {
      ['--dy', '--do'].forEach((v) => mastCopy.style.removeProperty(v)); // back to full opacity
      mastCopy.style.opacity = '';
      if (pbPhone) pbPhone.style.removeProperty('--py');
      track.style.removeProperty('--tk');
    } else {
      onScroll();
    }
    tickerBtn.hidden = reduced();
    syncTicker();
  });

  /* ---------- index row hover peek ---------- */
  const peek = document.querySelector('.peek');
  const peekImg = peek.querySelector('img');
  let activePeekRow = null;
  const syncPeekSrc = (el) => {
    const srcEl = el || activePeekRow || peekImg;
    if (!srcEl) return;
    const src = (root.dataset.theme === 'dark' ? srcEl.dataset.previewDark : srcEl.dataset.previewLight) || srcEl.dataset.preview;
    if (src && peekImg.getAttribute('src') !== src) peekImg.src = src;
  };
  syncPeekSrc(peekImg);
  themeBtn.addEventListener('click', () => { syncPeekSrc(); });
  const canPeek = matchMedia('(hover: hover) and (min-width: 900px)');
  let peekW = 240;
  let peekH = 180;
  let peekRaf = 0;
  let px = 0;
  let py = 0;
  const measurePeek = () => { peekW = peek.offsetWidth || 240; peekH = peek.offsetHeight || 180; };
  const placePeek = () => {
    peekRaf = 0;
    const x = Math.min(innerWidth - peekW - 16, px + 24);
    const y = Math.max(16, Math.min(innerHeight - peekH - 16, py - peekH / 2));
    peek.style.setProperty('--x', `${x}px`);
    peek.style.setProperty('--y', `${y}px`);
  };
  const schedulePeek = (e) => { px = e.clientX; py = e.clientY; if (!peekRaf) peekRaf = requestAnimationFrame(placePeek); };
  peekImg.addEventListener('load', measurePeek);
  addEventListener('resize', measurePeek);
  document.querySelectorAll('.idx-list a').forEach((a) => {
    a.addEventListener('pointerenter', (e) => {
      if (!canPeek.matches) return;
      activePeekRow = a;
      syncPeekSrc(a);
      measurePeek(); // once per hover, never on pointermove
      px = e.clientX; py = e.clientY;
      placePeek();
      peek.classList.add('on');
    });
    a.addEventListener('pointermove', (e) => { if (canPeek.matches) schedulePeek(e); });
    a.addEventListener('pointerleave', () => {
      cancelAnimationFrame(peekRaf);
      peekRaf = 0;
      peek.classList.remove('on');
    });
  });
})();
