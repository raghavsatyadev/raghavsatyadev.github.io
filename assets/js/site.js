// Theme toggle, reveal-on-scroll and pausing off-screen videos.
(function () {
  const root = document.documentElement;
  root.classList.add("js");

  const saved = localStorage.getItem("theme");
  if (saved === "light" || saved === "dark") root.dataset.theme = saved;

  const isDark = () =>
    root.dataset.theme ? root.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches;

  const sunSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  const moonSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const syncThemeMeta = () => {
    if (themeMeta) themeMeta.setAttribute("content", isDark() ? "#121614" : "#f9f8f3");
  };
  syncThemeMeta();

  const syncs = [];
  const applyTheme = (next, deferMeta) => {
    root.dataset.theme = next;
    localStorage.setItem("theme", next);
    syncs.forEach((sync) => sync());
    if (!deferMeta) syncThemeMeta();
  };

  // The new theme is uncovered by a circle that grows from the toggle (the same reveal as SCUS).
  // Browsers without View Transitions, and reduced motion, swap at once.
  let activeVt = null;
  let activeAnim = null;
  let fallbackTimer = 0;

  const switchTheme = (next, x, y) => {
    clearTimeout(fallbackTimer);
    if (activeAnim) {
      try { activeAnim.cancel(); } catch (e) {}
      activeAnim = null;
    }
    if (activeVt) {
      try { activeVt.skipTransition(); } catch (e) {}
      activeVt = null;
    }

    if (!document.startViewTransition) {
      root.classList.remove("theme-switching");
      applyTheme(next, false);
      return;
    }

    root.classList.add("theme-switching");
    // A transition that never starts (hidden tab) must not leave the toggle dead.
    let applied = false;
    const apply = () => {
      if (applied) return;
      applied = true;
      clearTimeout(fallbackTimer);
      applyTheme(next, true);
    };
    const vt = document.startViewTransition(apply);
    activeVt = vt;
    fallbackTimer = setTimeout(() => {
      if (!applied && activeVt === vt) {
        apply();
        syncThemeMeta();
        root.classList.remove("theme-switching");
        activeVt = null;
      }
    }, 1000);

    const viewH = Math.max(innerHeight, document.documentElement.clientHeight, screen.height || 0);
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, viewH - y));
    vt.ready
      .then(() => {
        if (activeVt !== vt) return;
        activeAnim = root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 520, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "both", pseudoElement: "::view-transition-new(root)" },
        );
        return activeAnim.finished;
      })
      .catch(() => {});

    vt.finished
      .catch(() => {})
      .then(() => {
        if (activeVt !== vt) return;
        activeVt = null;
        activeAnim = null;
        clearTimeout(fallbackTimer);
        root.classList.remove("theme-switching");
        syncThemeMeta();
      });
  };

  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    const sync = () => {
      btn.innerHTML = isDark() ? sunSvg : moonSvg;
      btn.setAttribute("aria-label", isDark() ? "Switch to light theme" : "Switch to dark theme");
    };
    syncs.push(sync);
    sync();
    btn.addEventListener("click", () => {
      const r = btn.getBoundingClientRect();
      switchTheme(isDark() ? "light" : "dark", r.left + r.width / 2, r.top + r.height / 2);
    });
  });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!("IntersectionObserver" in window)) {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const revealer = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-visible"); revealer.unobserve(e.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".reveal").forEach((el) => revealer.observe(el));

  const player = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const v = e.target;
      if (e.isIntersecting && !reduced) v.play().catch(() => {});
      else v.pause();
    });
  }, { threshold: 0.25 });
  document.querySelectorAll("video[data-autoplay]").forEach((v) => player.observe(v));

  // Open all page and external links in a new tab (keep same-page #anchors and mailto: in place).
  document.querySelectorAll("a[href]").forEach((a) => {
    const href = (a.getAttribute("href") || "").trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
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
