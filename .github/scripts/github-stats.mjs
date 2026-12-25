// Builds the public GitHub & JetBrains Marketplace snapshot (github.json) for the portfolio and GitHub profile.
// Runs in .github/workflows/stats.yml and writes to the `stats` branch alongside stats.json.
// Usage: GITHUB_TOKEN=... node github-stats.mjs <out.json>
import { writeFileSync } from "node:fs";

const OWNER = "raghavsatyadev";
const SINCE = "2026-09-01";
const ANDROID_START = "2016-08-01";
const JETBRAINS_PLUGIN_ID = 28868; // adb-menu
const REPOS = [
  "JobFinder",
  "PhoneBackup",
  "AndroidWorld",
  "CashbackPicker",
  "OpenPlayer",
  "OpenEQ",
  "ReleaseDeck",
  "DashLink",
  "TVFreedom",
  "GrammarFix",
  "SimpleCricketUmpireScorer",
  "BulkYoutubeSearch",
  "CameraButton",
  "WardenPlus",
  "agent-workflow",
  "TestBench",
  "adb-menu",
  "DeskDeck",
  "MoreApps",
  "AppKit",
  "media-server-setup-kit",
  "DevExAI",
];

const token = process.env.GH_STATS_TOKEN || process.env.GITHUB_TOKEN || "";
const out = process.argv[2] || "github.json";

const ghHeaders = {
  Accept: "application/vnd.github+json",
  "User-Agent": "raghavsatyadev-portfolio-stats",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function ghJson(url) {
  const res = await fetch(url, { headers: ghHeaders });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

// GitHub GraphQL contributionsCollection spans at most 1 year per query, so slice by calendar year.
async function fetchCommitsSince(sinceIso, now) {
  if (!token) return null;
  let total = 0;
  let cursor = new Date(`${sinceIso}T00:00:00Z`);
  while (cursor < now) {
    const nextYear = new Date(Date.UTC(cursor.getUTCFullYear() + 1, 0, 1));
    const to = nextYear < now ? nextYear : now;
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: { ...ghHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        query: `query($login: String!, $from: DateTime!, $to: DateTime!) {
          user(login: $login) {
            contributionsCollection(from: $from, to: $to) {
              totalCommitContributions
              restrictedContributionsCount
            }
          }
        }`,
        variables: { login: OWNER, from: cursor.toISOString(), to: to.toISOString() },
      }),
    });
    if (!res.ok) throw new Error(`GraphQL: HTTP ${res.status}`);
    const body = await res.json();
    if (body.errors) throw new Error(`GraphQL: ${body.errors[0].message}`);
    const c = body.data?.user?.contributionsCollection;
    total += (c?.totalCommitContributions || 0) + (c?.restrictedContributionsCount || 0);
    cursor = to;
  }
  return total;
}

function formatCompactPlus(n) {
  if (n >= 1000) return `${(Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, "")}k+`;
  return `${Math.floor(n / 10) * 10}+`;
}

async function fetchRepo(name) {
  const repo = await ghJson(`https://api.github.com/repos/${OWNER}/${name}`);
  let latestRelease = null;
  let releaseDate = null;
  let releaseDownloads = 0;
  try {
    const releases = await ghJson(`https://api.github.com/repos/${OWNER}/${name}/releases?per_page=100`);
    if (Array.isArray(releases) && releases.length) {
      const stable = releases.find((r) => !r.draft && !r.prerelease) || releases.find((r) => !r.draft);
      if (stable) {
        latestRelease = stable.tag_name || null;
        releaseDate = stable.published_at || null;
      }
      for (const r of releases) {
        for (const a of r.assets || []) releaseDownloads += a.download_count || 0;
      }
    }
  } catch (_) {}
  return {
    stars: repo.stargazers_count || 0,
    latestRelease,
    releaseDate,
    releaseDownloads,
    pushedAt: repo.pushed_at || null,
  };
}

async function fetchJetBrainsPlugin(id) {
  try {
    const res = await fetch(`https://plugins.jetbrains.com/api/plugins/${id}`, {
      headers: { "User-Agent": "raghavsatyadev-portfolio-stats" },
    });
    if (!res.ok) return null;
    const j = await res.json();
    return { downloads: j.downloads || 0, name: j.name || "ADB Menu" };
  } catch (_) {
    return null;
  }
}

const now = new Date();
const yearsOfAndroid = Math.max(
  10,
  Math.floor((now.getTime() - Date.parse(`${ANDROID_START}T00:00:00Z`)) / (365.2425 * 864e5)),
);

const commitsSinceSep2026 = await fetchCommitsSince(SINCE, now);
const repos = {};
let totalReleaseDownloads = 0;
let totalStars = 0;

for (const name of REPOS) {
  try {
    const info = await fetchRepo(name);
    repos[name] = info;
    totalReleaseDownloads += info.releaseDownloads;
    totalStars += info.stars;
  } catch (err) {
    console.warn(`Skipped ${name}: ${err.message}`);
  }
}

const jb = await fetchJetBrainsPlugin(JETBRAINS_PLUGIN_ID);

const snapshot = {
  generated: now.toISOString(),
  since: SINCE,
  androidStart: ANDROID_START,
  yearsOfAndroid,
  commitsSinceSep2026,
  commitsLabel: commitsSinceSep2026 != null ? formatCompactPlus(commitsSinceSep2026) : null,
  totalStars,
  totalReleaseDownloads,
  jetbrains: jb ? { "adb-menu": jb } : {},
  repos,
};

writeFileSync(out, JSON.stringify(snapshot, null, 1) + "\n");
console.log(
  `Wrote ${out}: ${commitsSinceSep2026 ?? "?"} commits (${snapshot.commitsLabel ?? "?"}), ` +
    `${Object.keys(repos).length} repos, ${totalStars} stars, ${totalReleaseDownloads} release downloads`,
);
