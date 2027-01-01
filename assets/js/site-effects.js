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
