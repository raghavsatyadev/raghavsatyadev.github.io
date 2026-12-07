// Theme toggle, reveal-on-scroll and pausing off-screen videos.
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

  // The new theme is uncovered by a circle that grows from the toggle (the same reveal as SCUS); the
  // circle itself is a CSS animation on ::view-transition-new(root) driven by --vt-x/--vt-y/--vt-r.
  // Browsers without View Transitions, and reduced motion, swap at once.
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let activeVt = null;
  let fallbackTimer = 0;

  const endSwitch = () => {
    activeVt = null;
    clearTimeout(fallbackTimer);
    root.classList.remove("theme-switching");
    const st = document.getElementById("vt-origin");
    if (st) st.remove();
    syncThemeMeta();
  };

  const switchTheme = (next, x, y) => {
    clearTimeout(fallbackTimer);
    if (activeVt) {
      try { activeVt.skipTransition(); } catch (e) {}
      activeVt = null;
    }

    if (!document.startViewTransition) {
      root.classList.remove("theme-switching");
      applyTheme(next, false);
      return;
    }

    const viewH = Math.max(innerHeight, document.documentElement.clientHeight);
    const viewW = Math.max(innerWidth, document.documentElement.clientWidth);
    const radius = Math.ceil(Math.hypot(Math.max(x, viewW - x), Math.max(y, viewH - y)));
    const cx = Math.round(x);
    const cy = Math.round(y);
    let st = document.getElementById("vt-origin");
    if (!st) {
      st = document.createElement("style");
      st.id = "vt-origin";
      document.head.appendChild(st);
    }
    st.textContent = `@keyframes theme-reveal{from{clip-path:circle(0px at ${cx}px ${cy}px)}to{clip-path:circle(${radius}px at ${cx}px ${cy}px)}}::view-transition-new(root){clip-path:circle(0px at ${cx}px ${cy}px);animation:theme-reveal 520ms cubic-bezier(0.4,0,0.2,1) both}`;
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
        endSwitch();
      }
    }, 1000);

    vt.finished.catch(() => {}).then(() => {
      // A newer switch owns the class and variables now.
      if (activeVt === vt) endSwitch();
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

  const reduced = reducedMotion.matches;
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
