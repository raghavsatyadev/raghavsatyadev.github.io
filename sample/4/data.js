/* Sample 4 content. Every fact here mirrors the live portfolio (/ and /projects/<slug>/). */
(function () {
  "use strict";
  var M = "/projects/"; // each project keeps its files in /projects/<slug>/media/
  // Media comes as -light / -dark pairs (posters as -light-poster / -dark-poster). This sample has no theme toggle:
  // the hero worlds sit on dark moods, so src is the dark copy; bench shots also carry srcLight for the white cards.
  // Logos are single files with no theme pair.
  function th(path, t) { path = path.replace("/", "/media/"); return M + (/-logo-|\/tv-/.test(path) ? path : path.replace(/(-poster)?(\.\w+)$/, "-" + t + "$1$2")); }
  function img(path, w, h, alt) { return { src: th(path, "dark"), srcLight: th(path, "light"), w: w, h: h, alt: alt }; }
  function vid(path, poster, w, h, label) { return { video: true, src: th(path, "dark"), poster: th(poster, "dark"), w: w, h: h, alt: label }; }

  /* Six flagship worlds for the mood-shifting hero. kind: desk | phone | tv */
  var worlds = [
    {
      slug: "jobfinder", name: "JobFinder", word: "JOBFINDER", kicker: "Desktop + Phone",
      mood: { bg1: "#112142", bg2: "#1c3566", ink: "#f6f4ef", accent: "#8eb8ff" },
      sub: "Be one of the first to apply.",
      desc: "Checks your saved searches on LinkedIn, Indeed, Glassdoor and a dozen other job boards, has a local AI filter out the jobs you don’t want, and scores your resume against the rest.",
      tags: ["Compose Multiplatform", "Local AI", "ATS score"],
      stat: { n: "13+", label: "job boards, plus any other as a custom board" },
      platform: "Windows MSI · Linux .deb · Android APK", privacy: "No account, no server, no telemetry",
      stack: "Compose Multiplatform · Room · Koin · JCEF · Ktor",
      gh: "https://github.com/raghavsatyadev/JobFinder",
      thumb: img("jobfinder/jobfinder-logo-256.png", 256, 256, ""),
      views: [
        { label: "Overview", items: [{ kind: "desk", m: img("jobfinder/desktop-jobs.jpg", 1200, 750, "JobFinder desktop app listing new jobs from saved searches") }, { kind: "phone", m: img("jobfinder/phone-jobs.jpg", 420, 910, "JobFinder Android app showing the same jobs, paired with the PC") }] },
        { label: "ATS review", items: [{ kind: "desk", m: img("jobfinder/desktop-ats.jpg", 1200, 750, "JobFinder ATS review with match score and missing keywords") }, { kind: "phone", m: img("jobfinder/phone-job.jpg", 420, 910, "A job opened in the JobFinder Android app") }] },
        { label: "Video", items: [{ kind: "desk", m: vid("jobfinder/desktop.mp4", "jobfinder/desktop-poster.jpg", 1680, 1050, "JobFinder desktop tour: jobs, a job’s ATS review and resume edits") }] }
      ]
    },
    {
      slug: "cashbackpicker", name: "CashbackPicker", word: "CASHBACK", kicker: "Android · UPI",
      mood: { bg1: "#3d0f1e", bg2: "#64172f", ink: "#fdf3f5", accent: "#ff8fa8" },
      sub: "The right card for every QR scan.",
      desc: "Scan any shop’s UPI QR code and it tells you which of your RuPay credit cards, and which UPI app, pays the most cashback right now, after monthly caps and minimums.",
      tags: ["UPI", "RuPay", "Jetpack Compose"],
      stat: { n: "90d", label: "replayed in an honest “What if”" },
      platform: "Android", privacy: "No card numbers, no affiliate links",
      stack: "Kotlin · Jetpack Compose · UPI · RuPay",
      gh: "https://github.com/raghavsatyadev/CashbackPicker",
      thumb: img("cashbackpicker/wallet.jpg", 420, 936, ""),
      views: [
        { label: "Wallet + Pick", items: [{ kind: "phone", m: img("cashbackpicker/wallet.jpg", 420, 936, "CashbackPicker wallet with RuPay credit cards as a swipeable deck") }, { kind: "phone", m: img("cashbackpicker/recommend.jpg", 420, 932, "CashbackPicker recommending the best card and UPI app for a payment") }] },
        { label: "What if", items: [{ kind: "phone", m: img("cashbackpicker/what-if.jpg", 420, 932, "CashbackPicker What if replaying the last 90 days of payments") }, { kind: "phone", m: img("cashbackpicker/insights.jpg", 420, 932, "CashbackPicker Insights screen") }] },
        { label: "Video", items: [{ kind: "phone", m: vid("cashbackpicker/demo.mp4", "cashbackpicker/demo-poster.jpg", 380, 854, "CashbackPicker tour: Home, the card wallet, Insights and What if") }] }
      ]
    },
    {
      slug: "phonebackup", name: "PhoneBackup", word: "PHONEBACKUP", kicker: "Desktop + Phone",
      mood: { bg1: "#142b23", bg2: "#214739", ink: "#f1f7f4", accent: "#7ee2b8" },
      sub: "Gigabytes off the phone, every file checked.",
      desc: "Backs up an Android phone to a PC over USB or home Wi-Fi: live speed and time left, pause and resume even after a dropped cable, and a check of every copied file.",
      tags: ["Compose Desktop", "Go", "adb"],
      stat: { n: "6-digit", label: "Wi-Fi pairing code, confirmed once on the phone" },
      platform: "Windows · macOS · Linux · Android", privacy: "No cloud, no accounts",
      stack: "Compose Desktop · Go · adb",
      gh: "https://github.com/raghavsatyadev/PhoneBackup",
      thumb: img("phonebackup/library.jpg", 420, 840, ""),
      views: [
        { label: "Overview", items: [{ kind: "desk", m: img("phonebackup/backup.jpg", 1280, 800, "PhoneBackup desktop app with a button to connect a phone over Wi-Fi") }, { kind: "phone", m: img("phonebackup/pairing.jpg", 420, 840, "PhoneBackup pairing with a PC over Wi-Fi") }] },
        { label: "Library", items: [{ kind: "phone", m: img("phonebackup/library.jpg", 420, 840, "PhoneBackup library grid of photos stored on the PC") }, { kind: "phone", m: img("phonebackup/categories.jpg", 420, 840, "PhoneBackup categories screen") }] },
        { label: "Video", items: [{ kind: "phone", m: vid("phonebackup/demo.mp4", "phonebackup/demo-poster.jpg", 380, 854, "PhoneBackup Android app tour") }] }
      ]
    },
    {
      slug: "grammarfix", name: "GrammarFix", word: "GRAMMARFIX", kicker: "On-device LLM",
      mood: { bg1: "#361c0d", bg2: "#5c3016", ink: "#fbf4ec", accent: "#ffb870" },
      sub: "Fixes your writing. Keeps it on the phone.",
      desc: "A Grammarly-style writing assistant built in three days. An on-device Qwen3 model fixes text in any app, and no text leaves the phone.",
      tags: ["llama.cpp", "Qwen3", "Offline"],
      stat: { n: "3 days", label: "from idea to a working app" },
      platform: "Android", privacy: "Works offline; your text never leaves the device",
      stack: "Kotlin · llama.cpp · Qwen3",
      gh: "https://github.com/raghavsatyadev/GrammarFix",
      thumb: img("grammarfix/tones.jpg", 420, 910, ""),
      views: [
        { label: "Overview", items: [{ kind: "phone", m: img("grammarfix/insights-phone.jpg", 420, 872, "GrammarFix private insights counting words polished and fixes applied") }, { kind: "phone", m: img("grammarfix/tones.jpg", 420, 910, "GrammarFix tone choices") }] },
        { label: "Model", items: [{ kind: "phone", m: img("grammarfix/model.jpg", 420, 910, "GrammarFix model screen") }, { kind: "phone", m: img("grammarfix/setup.jpg", 420, 910, "GrammarFix setup") }] },
        { label: "Video", items: [{ kind: "phone", m: vid("grammarfix/demo.mp4", "grammarfix/demo-poster.jpg", 480, 998, "GrammarFix fixing text in a notes app") }] }
      ]
    },
    {
      slug: "androidworld", name: "AndroidWorld", word: "ANDROIDWORLD", kicker: "Compose Desktop + MCP",
      mood: { bg1: "#0c232d", bg2: "#143d4d", ink: "#eff8fb", accent: "#6fd9f5" },
      sub: "Every Android chore in one desktop app.",
      desc: "Logcat with filters, app data editors, quick device toggles, scrcpy screen share and AVD management. Its MCP server lets Claude Code see and drive the selected device.",
      tags: ["Compose Desktop", "MCP", "scrcpy"],
      stat: { n: "~20 ms", label: "for an AI assistant to read the screen" },
      platform: "Windows · macOS · Linux", privacy: "Local MCP server on your own machine",
      stack: "Compose Desktop · adb · scrcpy · MCP",
      gh: "https://github.com/raghavsatyadev/AndroidWorld",
      thumb: img("androidworld/device.jpg", 1280, 812, ""),
      views: [
        { label: "Device", items: [{ kind: "desk", m: img("androidworld/device.jpg", 1280, 812, "AndroidWorld device screen showing a connected emulator and the app in front") }] },
        { label: "Logcat", items: [{ kind: "desk", m: img("androidworld/logcat.jpg", 1280, 812, "AndroidWorld logcat with filters") }] },
        { label: "Video", items: [{ kind: "desk", m: vid("androidworld/demo.mp4", "androidworld/demo-poster.jpg", 1280, 720, "AndroidWorld desktop app tour") }] }
      ]
    },
    {
      slug: "tvfreedom", name: "TVFreedom", word: "TVFREEDOM", kicker: "Phone + Google TV",
      mood: { bg1: "#211438", bg2: "#38205e", ink: "#f6f2fc", accent: "#c7a6ff" },
      sub: "Your TV, minus the ads.",
      desc: "Finds any Android TV, Google TV or Fire TV on the Wi-Fi and turns off its ads, tracking and auto-installed apps over adb. You check every change first, and Restore undoes it all.",
      tags: ["adb", "mDNS", "No root"],
      stat: { n: "131+", label: "TV models covered by built-in community lists" },
      platform: "Android phone → Android TV · Google TV · Fire TV", privacy: "No computer, no root; Gemini Nano optional",
      stack: "Kotlin · adb over Wi-Fi · mDNS",
      gh: "https://github.com/raghavsatyadev/TVFreedom",
      thumb: img("tvfreedom/setup.jpg", 420, 937, ""),
      views: [
        { label: "Setup", items: [{ kind: "tv", m: img("tvfreedom/tv-allow-debugging.jpg", 1280, 720, "A TV asking to allow debugging from the phone") }, { kind: "phone", m: img("tvfreedom/setup.jpg", 420, 937, "TVFreedom setup walking you through the choices before finding your TV") }] },
        { label: "Pick a TV", items: [{ kind: "phone", m: img("tvfreedom/pick-tv.jpg", 420, 937, "TVFreedom listing TVs found on the Wi-Fi") }, { kind: "phone", m: img("tvfreedom/connecting.jpg", 420, 937, "TVFreedom connecting screen") }] },
        { label: "Video", items: [{ kind: "phone", m: vid("tvfreedom/demo.mp4", "tvfreedom/demo-poster.jpg", 480, 1070, "TVFreedom finding a TV") }] }
      ]
    }
  ];

  /* Five locked-camera studio beats. side: l | r (desktop copy column). */
  var beats = [
    {
      chip: "Android", title: "Native Android", sub: "10 years in Kotlin & Jetpack Compose", side: "l",
      body: "From nine Android apps on the edX platform to Wi-Fi printer setup for a 50K+ download app with 95% fewer connection errors.",
      stats: [["10", "years of Android"], ["50K+", "downloads on an app I shipped"], ["150%", "client growth leading a team of 5"]]
    },
    {
      chip: "Local AI", title: "On-Device AI", sub: "Zero-cloud LLMs & local inference", side: "r",
      body: "GrammarFix runs Qwen3 on the phone through llama.cpp and was built in three days. JobFinder filters jobs with a local Ollama model by default, and TVFreedom offers Gemini Nano as an optional extra.",
      stats: [["3 days", "GrammarFix, idea to working app"], ["8", "on-device tools for a voice assistant"], ["0", "bytes of your text sent off the phone"]]
    },
    {
      chip: "Multiplatform", title: "Multiplatform", sub: "Compose on phone, desktop & wrist", side: "l",
      body: "JobFinder shares one Compose Multiplatform codebase across desktop and Android, and SCUS was rebuilt in it. PhoneBackup and AndroidWorld are Compose Desktop apps, CameraButton runs on Wear OS, and OpenPlayer’s shared code is moving to Compose Multiplatform.",
      stats: [["3", "desktop OSes: Windows, macOS, Linux"], ["3", "JobFinder installers: MSI, .deb, APK"], ["5", "engineers led on a CMP tracking app"]]
    },
    {
      chip: "Agentic", title: "Agentic Workflows", sub: "Reproduce, fix & verify on real devices", side: "r",
      body: "DevExAI turns a tool idea posted in Slack into a safety-checked, Claude-Opus-planned, AI-reviewed tool, built in three days with 164 tests. AndroidWorld’s MCP server lets an AI assistant read the screen and tap through the app.",
      stats: [["~320", "AI-paired commits in two months"], ["~20 ms", "AndroidWorld screen read"], ["164", "tests in DevExAI"]]
    },
    {
      chip: "Shipped", title: "Shipped Craft", sub: "14 public builds, kept small on purpose", side: "r",
      body: "Apps, desktop tools, a Maven Central library and an IDE plugin. Each has screens, the latest release and the source; most need no account and send nothing to a server.",
      stats: [["14", "public projects"], ["0", "on Google Play yet"]],
      actions: [["All 14 builds ↓", "#work"], ["Engineering blog →", "/blog/"]]
    }
  ];

  /* All 14 projects. tags drive the bench filter: android desktop ai tvwear devtools */
  var projects = [
    { slug: "jobfinder", name: "JobFinder", tags: "android desktop ai", label: "Desktop · Android", line: "Checks your saved job searches, filters them with a local AI and scores your resume. No account, no server.", metric: "13+ job boards", shot: img("jobfinder/desktop-jobs.jpg", 1200, 750, "JobFinder desktop jobs list"), kind: "desk" },
    { slug: "cashbackpicker", name: "CashbackPicker", tags: "android", label: "Android", line: "Scan a UPI QR code and it picks the RuPay card and UPI app that pay the most cashback, after caps.", metric: "90-day What if", shot: img("cashbackpicker/home.jpg", 420, 936, "CashbackPicker home screen"), kind: "phone" },
    { slug: "phonebackup", name: "PhoneBackup", tags: "android desktop", label: "Desktop · Android", line: "Backs up a phone to your PC over USB or Wi-Fi, pauses and resumes safely and checks every file.", metric: "Windows · macOS · Linux", shot: img("phonebackup/backup.jpg", 704, 396, "PhoneBackup desktop copying a Music folder"), kind: "desk" },
    { slug: "grammarfix", name: "GrammarFix", tags: "android ai", label: "On-device AI", line: "A Grammarly-style assistant: an on-device Qwen3 model fixes text in any app, fully offline.", metric: "Built in 3 days", shot: img("grammarfix/tones.jpg", 420, 910, "GrammarFix tone choices"), kind: "phone" },
    { slug: "androidworld", name: "AndroidWorld", tags: "desktop ai devtools", label: "Desktop · MCP", line: "Logcat, app data editors, device toggles, scrcpy and AVDs in one app, plus an MCP server for AI agents.", metric: "~20 ms screen read", shot: img("androidworld/device.jpg", 1280, 812, "AndroidWorld device screen"), kind: "desk" },
    { slug: "tvfreedom", name: "TVFreedom", tags: "android tvwear", label: "Android → TV", line: "Turns off ads, tracking and auto-installed apps on Android TVs over adb. Restore undoes it all.", metric: "131+ TV models", shot: img("tvfreedom/setup.jpg", 420, 937, "TVFreedom setup screen"), kind: "phone" },
    { slug: "devexai", name: "DevExAI", tags: "ai devtools", label: "AI agents", line: "A tool idea posted in Slack is safety-checked, planned with Claude Opus, built, AI-reviewed and published.", metric: "164 tests", shot: img("devexai/flow-poster.jpg", 1280, 720, "DevExAI pipeline from a Slack idea to a published tool"), kind: "desk" },
    { slug: "scus", name: "Simple Cricket Umpire Scorer", tags: "android", label: "Android", line: "Open-source, offline cricket scorer with tally-counter controls, rebuilt in Compose Multiplatform.", metric: "No ads, no accounts", shot: img("scus/scoring.jpg", 420, 936, "Scoring a live cricket match with large plus and minus buttons"), kind: "phone" },
    { slug: "bys", name: "BulkYoutubeSearch", tags: "android", label: "Android", line: "Searches YouTube for a whole list of songs at once and keeps a found-songs library with a player.", metric: "Rotates your own API keys", shot: img("bys/found-songs.jpg", 420, 825, "A searchable library of found songs"), kind: "phone" },
    { slug: "camerabutton", name: "CameraButton", tags: "tvwear", label: "Wear OS", line: "Turns the watch into a Bluetooth camera shutter that pairs as a keyboard. Nothing to install on the phone.", metric: "3 · 5 · 10 s timer", shot: img("camerabutton/remote.jpg", 450, 450, "A round watch used as a camera shutter button"), kind: "watch" },
    { slug: "openplayer", name: "OpenPlayer", tags: "android", label: "Android", line: "A PixelPlayerOSS fork free of Google services: offline playback plus Navidrome and Jellyfin streaming.", metric: "Media3 · MIT", shot: img("openplayer/now-playing.jpg", 420, 933, "OpenPlayer Now Playing screen"), kind: "phone" },
    { slug: "agent-workflow", name: "agent-workflow", tags: "ai devtools", label: "DevTools", line: "My whole AI coding setup in one repo: skills, hooks, plugins, MCP servers and agent rules.", metric: "One install script", shot: img("agent-workflow/console-pipelines.png", 1360, 900, "Agent Workflow console pipelines"), kind: "desk" },
    { slug: "moreapps", name: "MoreApps", tags: "android desktop devtools", label: "Library", line: "Compose Multiplatform library on Maven Central: a More apps showcase and update prompts from one JSON file.", metric: "★ 4 on GitHub", shot: img("moreapps/dialog.jpg", 420, 780, "MoreApps dialog listing apps"), kind: "phone" },
    { slug: "adb-menu", name: "ADB Menu", tags: "devtools", label: "JetBrains plugin", line: "One-click Android chores inside Android Studio and IntelliJ IDEA. A maintained fork of adb-idea.", metric: "17 one-click ADB commands", shot: img("adb-menu/toolwindow.jpg", 1920, 1080, "ADB Menu tool window in Android Studio"), kind: "desk" }
  ];

  window.SAMPLE4 = { worlds: worlds, beats: beats, projects: projects };
})();
