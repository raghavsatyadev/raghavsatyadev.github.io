// Colour previews only: site.js writes the default palette's surface hex into theme-color on load and on
// every theme toggle. Re-point the browser bar at this palette's own --md-surface for the active theme.
(function () {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const root = document.documentElement;
  const sync = () => {
    if (root.classList.contains("theme-switching")) return;
    const want = getComputedStyle(root).getPropertyValue("--md-surface").trim();
    if (want && meta.getAttribute("content") !== want) meta.setAttribute("content", want);
  };
  new MutationObserver(sync).observe(meta, { attributes: true, attributeFilter: ["content"] });
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", sync);
  sync();
})();
