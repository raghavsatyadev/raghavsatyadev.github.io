"""Static integrity check for the site: local links, sitemap, robots, feed, JSON-LD.

Run from the repo root: python .testbench/static_check.py
Paths are compared case-sensitively against git's file list, as GitHub Pages serves them.
"""

import json
import posixpath
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

SITE = "https://raghavsatyadev.github.io"
ATOM = "{http://www.w3.org/2005/Atom}"
SM = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
URL_ATTRS = ("href", "src", "poster", "data-src-light", "data-src-dark", "data-poster-light", "data-poster-dark")
# Sitemap coverage applies to these sections only; colour and sample previews are not public pages.
INDEXED = ("blog/", "projects/", "donate/", "stats/")

errors: list[str] = []


def git_files() -> set[str]:
    out = subprocess.run(
        ["git", "-c", "core.quotepath=off", "ls-files", "--cached", "--others", "--exclude-standard"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    ).stdout
    return {line for line in out.splitlines() if Path(line).is_file()}


FILES = git_files()


class Page(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.refs: list[str] = []
        self.ids: set[str] = set()
        self.jsonld: list[str] = []
        self.canonical = ""
        self.noindex = False
        self._in_jsonld = False

    def handle_starttag(self, tag, attrs):
        a = {k: v or "" for k, v in attrs}
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "script" and a.get("type") == "application/ld+json":
            self._in_jsonld = True
            self.jsonld.append("")
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href", "")
        if tag == "meta":
            if a.get("name") == "robots" and "noindex" in a.get("content", ""):
                self.noindex = True
            if a.get("property") == "og:image" or a.get("name") == "twitter:image":
                self.refs.append(a.get("content", ""))
        if tag == "link" and a.get("rel") in ("preconnect", "dns-prefetch"):
            return
        self.refs.extend(a[k] for k in URL_ATTRS if a.get(k))

    def handle_endtag(self, tag):
        if tag == "script":
            self._in_jsonld = False

    def handle_data(self, data):
        if self._in_jsonld:
            self.jsonld[-1] += data


def resolve(ref: str, base: str) -> tuple[str | None, str]:
    """Return (repo path, fragment) for a local reference, or (None, "") for an external one."""
    ref = ref.strip()
    if ref == SITE or ref.startswith(SITE + "/"):
        ref = ref[len(SITE) :] or "/"
    parts = urlsplit(ref)
    if parts.scheme or parts.netloc:
        return None, ""
    path = unquote(parts.path)
    if not path:
        return base, parts.fragment
    joined = path if path.startswith("/") else posixpath.join(posixpath.dirname(base), path)
    norm = posixpath.normpath(joined).lstrip("/")
    if path.endswith("/") or norm in ("", ".") or posixpath.join(norm, "index.html") in FILES:
        norm = posixpath.join("" if norm == "." else norm, "index.html")
    return norm, parts.fragment


def check_ref(ref: str, base: str, where: str) -> None:
    target, fragment = resolve(ref, base)
    if target is None:
        return
    if target not in FILES:
        errors.append(f"{where}: broken link '{ref}' (no file {target})")
    elif fragment and target in PAGES and fragment not in PAGES[target].ids:
        errors.append(f"{where}: '{ref}' points to a missing id #{fragment}")


PAGES: dict[str, Page] = {}
for name in sorted(f for f in FILES if f.endswith(".html")):
    page = Page()
    page.feed(Path(name).read_text(encoding="utf-8"))
    PAGES[name] = page

for name, page in PAGES.items():
    for ref in page.refs:
        check_ref(ref, name, name)
    for block in page.jsonld:
        try:
            data = json.loads(block)
        except json.JSONDecodeError as exc:
            errors.append(f"{name}: invalid JSON-LD ({exc})")
            continue
        for item in data if isinstance(data, list) else [data]:
            if "@context" not in item or not ("@type" in item or "@graph" in item):
                errors.append(f"{name}: JSON-LD block without @context and @type")

css_count = 0
for name in (f for f in FILES if f.endswith(".css")):
    css_count += 1
    for ref in re.findall(r"url\(\s*['\"]?([^'\")]+)", Path(name).read_text(encoding="utf-8")):
        if not ref.startswith(("data:", "#", "%23")):
            check_ref(ref, name, name)

sitemap = [el.text.strip() for el in ET.parse("sitemap.xml").getroot().iter(f"{SM}loc")]
if len(sitemap) != len(set(sitemap)):
    errors.append("sitemap.xml: duplicate <loc> entries")
for loc in sitemap:
    if not loc.startswith(SITE + "/"):
        errors.append(f"sitemap.xml: off-site URL {loc}")
    check_ref(loc, "sitemap.xml", "sitemap.xml")

for name, page in PAGES.items():
    if not name.endswith("index.html") or page.noindex or not (name == "index.html" or name.startswith(INDEXED)):
        continue
    url = f"{SITE}/{name[: -len('index.html')]}"
    if page.canonical != url:
        errors.append(f"{name}: canonical is '{page.canonical}', expected {url}")
    if url not in sitemap:
        errors.append(f"sitemap.xml: missing {url}")

robots = Path("robots.txt").read_text(encoding="utf-8")
if f"Sitemap: {SITE}/sitemap.xml" not in robots:
    errors.append("robots.txt: Sitemap line missing or wrong")
if re.search(r"^Disallow:\s*/\s*$", robots, re.MULTILINE):
    errors.append("robots.txt: blocks the whole site")

feed = ET.parse("blog/feed.xml").getroot()
for tag in ("title", "id", "updated"):
    if not (feed.findtext(f"{ATOM}{tag}") or "").strip():
        errors.append(f"blog/feed.xml: feed <{tag}> is empty")
entry_urls = set()
for entry in feed.findall(f"{ATOM}entry"):
    link = entry.find(f"{ATOM}link")
    href = link.get("href", "") if link is not None else ""
    entry_urls.add(href)
    check_ref(href, "blog/feed.xml", "blog/feed.xml")
    for tag in ("title", "id", "updated"):
        if not (entry.findtext(f"{ATOM}{tag}") or "").strip():
            errors.append(f"blog/feed.xml: entry {href} has no <{tag}>")
for name in PAGES:
    if name.startswith("blog/") and name != "blog/index.html":
        url = f"{SITE}/{name[: -len('index.html')]}"
        if url not in entry_urls:
            errors.append(f"blog/feed.xml: no entry for {url}")

try:
    json.loads(Path(".well-known/assetlinks.json").read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError) as exc:
    errors.append(f".well-known/assetlinks.json: {exc}")

for name in FILES:
    # Jekyll drops names starting with "_", so such a file would 404 on GitHub Pages.
    if name != "_config.yml" and any(part.startswith("_") for part in name.split("/")):
        errors.append(f"{name}: names starting with '_' are not published")

if errors:
    print(f"{len(errors)} problem(s):")
    print("\n".join(errors[:50]))
    sys.exit(1)
print(f"OK: {len(PAGES)} HTML pages, {css_count} CSS files, {len(sitemap)} sitemap URLs, {len(entry_urls)} feed entries")
