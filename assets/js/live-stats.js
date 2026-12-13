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
        const base = el.dataset.baseMeta || el.textContent.trim();
        el.dataset.baseMeta = base;
        const parts = [base];
        if (repo.latestRelease && !base.includes(repo.latestRelease)) parts.push(repo.latestRelease);
        if (repo.stars > 0 && !/★/.test(base)) parts.push(`★ ${nf.format(repo.stars)}`);
        else if (repo.stars > 0 && /★\s*\d+/.test(base)) {
          parts[0] = base.replace(/★\s*\d+/, `★ ${nf.format(repo.stars)}`);
        }
        if (repo.releaseDownloads > 0) parts.push(`↓ ${nf.format(repo.releaseDownloads)}`);
        el.textContent = parts.join(" · ");
      });
      document.querySelectorAll("[data-repo-badges]").forEach((wrap) => {
        const repo = d.repos[wrap.dataset.repoBadges];
        if (!repo || wrap.dataset.hydrated) return;
        wrap.dataset.hydrated = "1";
        const addChip = (text, title) => {
          const s = document.createElement("span");
          s.className = "chip";
          s.textContent = text;
          if (title) s.title = title;
          wrap.append(s);
        };
        if (repo.latestRelease) addChip(repo.latestRelease, "Latest GitHub release");
        if (repo.stars > 0) addChip(`★ ${nf.format(repo.stars)}`, "GitHub stars");
        if (repo.releaseDownloads > 0) addChip(`↓ ${nf.format(repo.releaseDownloads)}`, "GitHub release downloads");
      });
    }
    if (d.jetbrains) {
      document.querySelectorAll("[data-jetbrains-downloads]").forEach((el) => {
        const jb = d.jetbrains[el.dataset.jetbrainsDownloads];
        if (!jb || !jb.downloads) return;
        const cur = el.textContent.trim();
        if (!cur.includes("installs")) el.textContent = `${cur} · ${nf.format(jb.downloads)} installs`;
      });
    }
  };

  load().then(apply);
})();
