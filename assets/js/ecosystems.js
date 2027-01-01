// Ecosystem filter pills and clickable "Pairs with" sibling chips on the portfolio homepage.
(() => {
  const projects = [...document.querySelectorAll("[data-project]")];
  if (!projects.length) return;

  const ECOSYSTEMS = {
    "audio-media": {
      label: "Audio & Media",
      blurb: "Music playback, parametric EQ, bulk YouTube lookup, self-hosted Jellyfin setup, and a cleaner Android TV.",
    },
    "local-first": {
      label: "Phone & PC Local-First",
      blurb: "Android phones and Windows PCs working together over local Wi-Fi with no cloud account.",
      flagship: { id: "proj-jobfinder", label: "Jump to flagship JobFinder" },
    },
    "android-tools": {
      label: "Android Power Tools",
      blurb: "Desktop mirroring and MCP control, IDE ADB shortcuts, developer-mode shielding, and GitHub release updates.",
    },
    "ai-dev": {
      label: "AI Dev Tooling",
      blurb: "Shared agent rules and routing, cross-platform E2E test verification, and self-hosted tool building.",
    },
    "shared-utils": {
      label: "Shared Library & Utilities",
      blurb: "Shared Compose Multiplatform modules, app-showcase utilities, and focused offline apps.",
    },
  };

  const LABELS = {
    jobfinder: "JobFinder",
    tvfreedom: "TVFreedom",
    grammarfix: "GrammarFix",
    cashbackpicker: "CashbackPicker",
    camerabutton: "CameraButton",
    openeq: "OpenEQ",
    releasedeck: "ReleaseDeck",
    dashlink: "DashLink",
    scus: "SCUS",
    bys: "BulkYoutubeSearch",
    androidworld: "AndroidWorld",
    phonebackup: "PhoneBackup",
    openplayer: "OpenPlayer",
    wardenplus: "WardenPlus",
    "agent-workflow": "agent-workflow",
    testbench: "TestBench",
    appkit: "AppKit",
    moreapps: "MoreApps",
    "adb-menu": "ADB Menu",
    deskdeck: "DeskDeck",
    "media-server-setup-kit": "media-server-setup-kit",
    devexai: "DevExAI",
  };

  const PAIRS = {
    openplayer: ["openeq", "media-server-setup-kit", "appkit", "releasedeck"],
    openeq: ["openplayer", "appkit", "releasedeck"],
    bys: ["openplayer", "releasedeck"],
    "media-server-setup-kit": ["openplayer", "deskdeck", "tvfreedom"],
    tvfreedom: ["media-server-setup-kit", "androidworld", "releasedeck"],
    jobfinder: ["deskdeck", "appkit", "releasedeck"],
    deskdeck: ["phonebackup", "jobfinder", "dashlink", "media-server-setup-kit"],
    phonebackup: ["deskdeck", "dashlink", "appkit", "releasedeck"],
    dashlink: ["deskdeck", "phonebackup", "appkit", "releasedeck"],
    androidworld: ["wardenplus", "adb-menu", "testbench", "agent-workflow"],
    "adb-menu": ["androidworld", "wardenplus"],
    wardenplus: ["androidworld", "adb-menu", "appkit", "releasedeck"],
    releasedeck: ["openplayer", "wardenplus", "jobfinder", "openeq"],
    "agent-workflow": ["testbench", "devexai", "androidworld"],
    testbench: ["agent-workflow", "androidworld", "devexai"],
    devexai: ["agent-workflow", "testbench"],
    appkit: ["jobfinder", "openplayer", "openeq", "wardenplus"],
    moreapps: ["appkit", "releasedeck"],
    grammarfix: ["appkit", "releasedeck"],
    cashbackpicker: ["appkit", "releasedeck"],
    scus: ["appkit", "releasedeck"],
    camerabutton: ["releasedeck", "wardenplus"],
  };

  const bySlug = new Map(projects.map((el) => [el.dataset.project, el]));
  const buttons = [...document.querySelectorAll("[data-eco-filter]")];
  const searchInput = document.getElementById("proj-search");
  const searchClear = document.getElementById("proj-search-clear");
  const summaryEl = document.getElementById("eco-summary");
  const spotlightList = document.querySelector("#projects .spotlight-list");
  const primaryGrid = document.querySelector("#projects .project-grid");
  const ossSection = document.getElementById("open-source");
  const flagshipEl = projects.find((el) => el.classList.contains("flagship")) || null;
  const filterables = projects.filter((el) => !el.classList.contains("flagship"));
  // Snapshot each project's own text before appending dynamic "Pairs with" chips so search never false-matches siblings.
  projects.forEach((el) => {
    el.dataset.searchText = ((el.textContent || "") + " " + (el.dataset.project || "")).toLowerCase();
  });
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let activeFilter = "all";
  let searchQuery = "";
  let highlightTimer = 0;
  let lastHighlighted = null;

  const getScroller = () => (document.body.scrollHeight > document.body.clientHeight ? document.body : document.documentElement);

  const scrollToEl = (el) => {
    const scroller = getScroller();
    const bar = document.querySelector(".app-bar");
    const offset = (bar ? bar.getBoundingClientRect().height : 64) + 18;
    const top = Math.max(0, scroller.scrollTop + el.getBoundingClientRect().top - offset);
    scroller.scrollTo({ top, behavior: reducedMotion.matches ? "auto" : "smooth" });
  };

  const applyFilter = (eco) => {
    activeFilter = eco;
    buttons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.ecoFilter === eco));
    });

    let visibleCount = 0;
    filterables.forEach((el) => {
      const ecoMatch = eco === "all" || el.dataset.ecosystem === eco;
      const hay = el.dataset.searchText || (el.textContent || "").toLowerCase();
      const textMatch = !searchQuery || hay.includes(searchQuery);
      const show = ecoMatch && textMatch;
      el.hidden = !show;
      if (show) {
        el.classList.add("is-visible");
        visibleCount++;
      }
    });
    const flagshipMatches = Boolean(
      flagshipEl &&
      (eco === "all" || flagshipEl.dataset.ecosystem === eco) &&
      searchQuery &&
      (flagshipEl.dataset.searchText || "").includes(searchQuery)
    );
    const totalMatches = visibleCount + (flagshipMatches ? 1 : 0);

    const syncContainer = (container) => {
      if (!container) return;
      const hasVisible = [...container.querySelectorAll("[data-project]")].some((el) => !el.hidden);
      container.hidden = !hasVisible;
    };
    syncContainer(spotlightList);
    syncContainer(primaryGrid);
    syncContainer(ossSection);

    if (summaryEl) {
      const info = ECOSYSTEMS[eco];
      if (searchQuery) {
        summaryEl.hidden = false;
        const strong = document.createElement("strong");
        strong.textContent = totalMatches === 0
          ? `No projects match "${searchQuery}". `
          : `${totalMatches} ${totalMatches === 1 ? "project" : "projects"} matching "${searchQuery}". `;
        summaryEl.replaceChildren(strong);
        if (flagshipMatches) {
          const link = document.createElement("a");
          link.href = "#proj-jobfinder";
          link.textContent = "Jump to flagship JobFinder";
          link.addEventListener("click", (ev) => {
            ev.preventDefault();
            jumpToProject("jobfinder");
          });
          summaryEl.append(link);
        }
      } else if (!info) {
        summaryEl.hidden = true;
        summaryEl.replaceChildren();
      } else {
        summaryEl.hidden = false;
        const strong = document.createElement("strong");
        strong.textContent = info.label + ": ";
        summaryEl.replaceChildren(strong, document.createTextNode(info.blurb));
        if (info.flagship) {
          const link = document.createElement("a");
          link.href = "#" + info.flagship.id;
          link.textContent = info.flagship.label;
          link.addEventListener("click", (ev) => {
            ev.preventDefault();
            jumpToProject("jobfinder");
          });
          summaryEl.append(document.createTextNode(" "), link);
        }
      }
    }
  };

  const jumpToProject = (slug) => {
    const target = bySlug.get(slug);
    if (!target) return;
    if (target.hidden && (activeFilter !== "all" || searchQuery)) {
      if (searchInput) searchInput.value = "";
      if (searchClear) searchClear.hidden = true;
      searchQuery = "";
      applyFilter("all");
    }
    target.classList.add("is-visible");
    scrollToEl(target);

    if (lastHighlighted && lastHighlighted !== target) {
      lastHighlighted.classList.remove("is-highlighted");
    }
    clearTimeout(highlightTimer);
    target.classList.remove("is-highlighted");
    void target.offsetWidth;
    target.classList.add("is-highlighted");
    lastHighlighted = target;
    highlightTimer = setTimeout(() => {
      target.classList.remove("is-highlighted");
      if (lastHighlighted === target) lastHighlighted = null;
    }, 2200);

    const focusTarget = target.querySelector("h2, h3 a, a.stretched") || target;
    if (!focusTarget.hasAttribute("tabindex") && focusTarget.tagName !== "A") {
      focusTarget.setAttribute("tabindex", "-1");
    }
    focusTarget.focus({ preventScroll: true });
  };

  // Render compact "Pairs with" chips on every project block.
  projects.forEach((el) => {
    const slug = el.dataset.project;
    const related = (PAIRS[slug] || []).filter((id) => bySlug.has(id));
    if (!related.length) return;

    const row = document.createElement("div");
    row.className = "pairs-row";
    row.setAttribute("aria-label", "Pairs with related projects");

    const label = document.createElement("span");
    label.className = "pairs-label";
    label.textContent = "Pairs with";
    row.append(label);

    related.forEach((targetSlug) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "pair-chip";
      chip.dataset.jump = targetSlug;
      chip.textContent = LABELS[targetSlug] || targetSlug;
      chip.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        jumpToProject(targetSlug);
      });
      row.append(chip);
    });

    if (el.classList.contains("flagship")) {
      el.append(row);
    } else if (el.classList.contains("spotlight")) {
      const copyCol = el.firstElementChild;
      if (copyCol) copyCol.append(row);
    } else {
      const meta = el.querySelector(".meta");
      if (meta) el.insertBefore(row, meta);
      else el.append(row);
    }
  });

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      applyFilter(btn.dataset.ecoFilter || "all");
    });
  });

  if (searchInput) {
    const syncSearch = () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      if (searchClear) searchClear.hidden = searchInput.value.length === 0;
      applyFilter(activeFilter);
    };
    searchInput.addEventListener("input", syncSearch);
    if (searchClear) {
      searchClear.addEventListener("click", () => {
        searchInput.value = "";
        syncSearch();
        searchInput.focus();
      });
    }
  }
})();
