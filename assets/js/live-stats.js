// Hydrates live GitHub & JetBrains Marketplace stats from the `stats` branch snapshot (github.json).
// Static HTML keeps sensible fallbacks when offline or without JS.
(() => {
  const REMOTE = "https://raw.githubusercontent.com/raghavsatyadev/raghavsatyadev.github.io/stats/github.json";
  const CACHE_KEY = "gh-stats:v1";
  const CACHE_MS = 15 * 60e3;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const override = local && new URLSearchParams(location.search).get("gh-src");
  const src = override || REMOTE;
  const nf = new Intl.NumberFormat("en");

  // Always compute years of Android & copyright year locally so they stay accurate even offline.
  const now = new Date();
  const years = Math.max(10, Math.floor((now.getTime() - Date.parse("2016-08-01T00:00:00Z")) / (365.2425 * 864e5)));
  document.querySelectorAll('[data-stat="years"]').forEach((el) => { el.textContent = String(years); });
  document.querySelectorAll("[data-current-year]").forEach((el) => { el.textContent = String(now.getFullYear()); });

  const load = () => {
    if (!override) {
      try {
        const hit = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
        if (hit && Date.now() - hit.at < CACHE_MS && hit.data) return Promise.resolve(hit.data);
      } catch (_) {}
    }
    return fetch(src, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && !override) {
          try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data })); } catch (_) {}
        }
        return data;
      })
      .catch(() => null);
  };

  const SVG_NS = "http://www.w3.org/2000/svg";
  const ICONS = {
    download: [["path", { d: "M12 3v11m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" }]],
    star: [["path", { d: "M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" }]],
  };
  const makeIcon = (name) => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    ICONS[name].forEach(([tag, attrs]) => {
      const node = document.createElementNS(SVG_NS, tag);
      Object.keys(attrs).forEach((k) => node.setAttribute(k, attrs[k]));
      svg.appendChild(node);
    });
    return svg;
  };
  const makeStat = (icon, text, title, cls = "stat-pill") => {
    const span = document.createElement("span");
    span.className = cls;
    if (title) span.title = title;
    if (icon) span.append(makeIcon(icon));
    span.append(document.createTextNode(text));
    return span;
  };

  const apply = (d) => {
    if (!d) return;
    if (d.commitsLabel) {
      document.querySelectorAll('[data-stat="commits"]').forEach((el) => {
        el.textContent = d.commitsLabel;
        if (d.commitsSinceSep2026) el.title = `${nf.format(d.commitsSinceSep2026)} commits since Sep 2026`;
      });
    }
    if (d.repos) {
      document.querySelectorAll("[data-repo-meta]").forEach((el) => {
        const repo = d.repos[el.dataset.repoMeta];
        if (!repo) return;
        const base = (el.dataset.baseMeta || el.textContent.trim()).replace(/\s*·\s*★\s*\d+/, "");
        el.dataset.baseMeta = base;
        const jbKey = el.dataset.jetbrainsDownloads;
        const jbDownloads = jbKey && d.jetbrains && d.jetbrains[jbKey] ? d.jetbrains[jbKey].downloads : 0;
        const downloads = jbDownloads || repo.releaseDownloads || 0;
        const dlTitle = jbDownloads
          ? `${nf.format(jbDownloads)} JetBrains Marketplace installs`
          : `${nf.format(downloads)} GitHub release downloads`;

        const isCardMeta = el.classList.contains("meta");
        const statsWrap = document.createElement("span");
        statsWrap.className = "meta-stats";
        if (repo.latestRelease) statsWrap.append(makeStat(null, repo.latestRelease, "Latest release"));
        if (repo.stars > 0) statsWrap.append(makeStat("star", nf.format(repo.stars), `${nf.format(repo.stars)} GitHub stars`));
        if (downloads > 0) statsWrap.append(makeStat("download", nf.format(downloads), dlTitle));

        if (!statsWrap.childNodes.length) return;
        if (isCardMeta) {
          const stack = document.createElement("span");
          stack.className = "meta-stack";
          stack.textContent = base;
          el.replaceChildren(stack, statsWrap);
        } else {
          el.replaceChildren(document.createTextNode(base + " · "), statsWrap);
        }
      });
      document.querySelectorAll("[data-repo-badges]").forEach((wrap) => {
        const repo = d.repos[wrap.dataset.repoBadges];
        if (!repo || wrap.dataset.hydrated) return;
        wrap.dataset.hydrated = "1";
        if (repo.latestRelease) wrap.append(makeStat(null, repo.latestRelease, "Latest GitHub release", "chip"));
        if (repo.stars > 0) wrap.append(makeStat("star", nf.format(repo.stars), `${nf.format(repo.stars)} GitHub stars`, "chip stat-pill"));
        if (repo.releaseDownloads > 0) {
          wrap.append(makeStat("download", nf.format(repo.releaseDownloads), `${nf.format(repo.releaseDownloads)} GitHub release downloads`, "chip stat-pill"));
        }
      });
    }
  };

  load().then(apply);
})();
