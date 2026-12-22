"use strict";

/* My Static App — starter script.
   Handles the theme toggle, the AP News / Local Service / Local News
   tabs, the Local Service section's dates, and the live AP and Patch
   headlines. */

// Footer year
document.getElementById("year").textContent = String(new Date().getFullYear());

// --- Theme toggle (persisted in localStorage; defaults to system preference)
const themeToggle = document.getElementById("theme-toggle");

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  themeToggle.textContent = isDark ? "Light mode" : "Dark mode";
  themeToggle.setAttribute("aria-pressed", String(isDark));
}

applyTheme(
  localStorage.getItem("theme") ||
    (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
);

themeToggle.addEventListener("click", () => {
  const next =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", next);
  applyTheme(next);
});

// --- Tabs: one panel (AP News / Local Service / Local News) at a time ----
// The selected panel's id is kept in the URL fragment (e.g. #local-news)
// via history.replaceState, so existing links/bookmarks still work.
// Without JavaScript both panels are shown stacked (see the <noscript>
// style in index.html).

function initTabs() {
  const tabs = Array.from(
    document.querySelectorAll('[role="tab"][aria-controls]')
  );
  if (!tabs.length) return;

  const panels = tabs.map((tab) =>
    document.getElementById(tab.getAttribute("aria-controls"))
  );
  if (panels.some((panel) => !panel)) return;

  function activateTab(tab, { focus = false, updateHash = true } = {}) {
    tabs.forEach((candidate, index) => {
      const selected = candidate === tab;
      candidate.setAttribute("aria-selected", String(selected));
      candidate.tabIndex = selected ? 0 : -1;
      panels[index].hidden = !selected;
    });
    if (focus) tab.focus();
    if (updateHash) {
      history.replaceState(null, "", `#${tab.getAttribute("aria-controls")}`);
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));

    // Arrow keys move between tabs (Home/End jump to first/last), per the
    // ARIA tabs pattern; activation follows focus.
    tab.addEventListener("keydown", (event) => {
      let targetIndex = null;
      if (event.key === "ArrowRight") {
        targetIndex = (index + 1) % tabs.length;
      } else if (event.key === "ArrowLeft") {
        targetIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === "Home") {
        targetIndex = 0;
      } else if (event.key === "End") {
        targetIndex = tabs.length - 1;
      }
      if (targetIndex !== null) {
        event.preventDefault();
        activateTab(tabs[targetIndex], { focus: true });
      }
    });
  });

  function activateFromHash() {
    const tab = tabs.find(
      (candidate) =>
        `#${candidate.getAttribute("aria-controls")}` === location.hash
    );
    if (tab) activateTab(tab, { updateHash: false });
  }

  activateFromHash();
  window.addEventListener("hashchange", activateFromHash);
}

initTabs();

// --- Local Service: today / tomorrow / day after (America/New_York) -------
// The borough calendar's events endpoint is a plain GET (no session or
// token), but it sends no CORS headers and the borough site's WAF
// challenges datacenter/proxy fetchers, so a browser cannot fetch it
// live. Instead a scheduled GitHub Actions job
// (.github/workflows/update-local-service.yml, running
// scripts/update_local_service.py) fetches the events into the
// same-origin local-service.json; this script renders the current
// three days from that JSON whenever its window covers them. The
// static cards embedded in index.html are the fallback (no-JS, or JSON
// missing/stale): their dates are checked against today, and when they
// no longer match, links for the current dates are offered instead.

const TIME_ZONE = "America/New_York";
const RELATIVE_LABELS = ["Today", "Tomorrow", "Day after tomorrow"];

function newYorkParts(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const byType = {};
  for (const part of parts) byType[part.type] = part.value;
  return {
    year: Number(byType.year),
    month: Number(byType.month),
    day: Number(byType.day),
  };
}

function datePlusDays(parts, offset) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offset));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    date,
  };
}

function isoDate({ year, month, day }) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

function sourceUrl({ year, month, day }) {
  return `https://glenrocknj.net/resident/calendar#year=${year}&month=${month}&day=${day}&view=list`;
}

function formatDay(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

function initLocalServiceSnapshot() {
  const cards = document.querySelectorAll(".day-card[data-date]");
  if (!cards.length) return;

  const todayParts = newYorkParts(new Date());
  let snapshotIsCurrent = true;

  cards.forEach((card, index) => {
    const [year, month, day] = card.dataset.date.split("-").map(Number);
    const cardParts = { year, month, day };

    // Each card always links to its own day's parameterized list view.
    const sourceLink = card.querySelector("[data-source-link]");
    if (sourceLink) sourceLink.href = sourceUrl(cardParts);

    const expected = datePlusDays(todayParts, index);
    if (isoDate(expected) === card.dataset.date) {
      const label = card.querySelector("[data-relative]");
      if (label) label.textContent = RELATIVE_LABELS[index];
    } else {
      snapshotIsCurrent = false;
    }
  });

  if (snapshotIsCurrent) return;

  const staleNote = document.getElementById("schedule-stale");
  const staleLinks = document.getElementById("schedule-stale-links");
  if (!staleNote || !staleLinks) return;

  RELATIVE_LABELS.forEach((label, index) => {
    const expected = datePlusDays(todayParts, index);
    const link = document.createElement("a");
    link.href = sourceUrl(expected);
    link.textContent = `${label} (${formatDay(expected.date)})`;
    staleLinks.appendChild(link);
    if (index < RELATIVE_LABELS.length - 1) {
      staleLinks.appendChild(document.createTextNode(" · "));
    }
  });
  staleNote.hidden = false;
}

function formatFullDay(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

// Event starts from the borough endpoint are floating local wall times
// ("2026-12-22" for all-day, "2026-12-22T19:00:00" otherwise), so the
// date and time labels are read straight from the string components.
function formatEventTime(event) {
  const match = event.start.match(/T(\d{2}):(\d{2})/);
  if (event.allDay || !match) return "All day";
  let hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour}:${match[2]} ${suffix}`;
}

async function renderLocalServiceFromJson(todayParts) {
  const grid = document.querySelector(".schedule-grid");
  if (!grid) return false;

  const response = await fetch("local-service.json", { cache: "no-cache" });
  if (!response.ok) return false;
  const data = await response.json();
  if (!Array.isArray(data.events) || !data.windowStart || !data.windowEnd) {
    return false;
  }

  const days = RELATIVE_LABELS.map((label, index) => ({
    label,
    parts: datePlusDays(todayParts, index),
  }));
  // Only use the JSON while its fetch window covers all three days;
  // otherwise the embedded snapshot below is the fresher source.
  if (
    isoDate(days[0].parts) < data.windowStart ||
    isoDate(days[days.length - 1].parts) >= data.windowEnd
  ) {
    return false;
  }

  const fragment = document.createDocumentFragment();
  for (const { label, parts } of days) {
    const dateKey = isoDate(parts);
    const card = document.createElement("article");
    card.className = "day-card";
    card.dataset.date = dateKey;

    const relative = document.createElement("p");
    relative.className = "day-relative";
    relative.textContent = label;
    card.appendChild(relative);

    const heading = document.createElement("h2");
    const time = document.createElement("time");
    time.dateTime = dateKey;
    time.textContent = formatFullDay(parts.date);
    heading.appendChild(time);
    card.appendChild(heading);

    const list = document.createElement("ul");
    list.className = "event-list";
    const dayEvents = data.events.filter(
      (event) => typeof event.start === "string" && event.start.slice(0, 10) === dateKey
    );
    if (!dayEvents.length) {
      const item = document.createElement("li");
      item.textContent = "No events scheduled.";
      list.appendChild(item);
    }
    for (const event of dayEvents) {
      let url;
      try {
        url = new URL(event.url);
      } catch {
        continue;
      }
      if (
        url.protocol !== "https:" ||
        !(url.hostname === "glenrocknj.net" || url.hostname.endsWith(".glenrocknj.net")) ||
        !event.title
      ) {
        continue;
      }
      const item = document.createElement("li");
      const eventTime = document.createElement("span");
      eventTime.className = "event-time";
      eventTime.textContent = formatEventTime(event);
      item.appendChild(eventTime);
      item.appendChild(document.createTextNode(" "));
      const link = document.createElement("a");
      link.href = url.href;
      link.textContent = event.title;
      item.appendChild(link);
      list.appendChild(item);
    }
    card.appendChild(list);

    const source = document.createElement("p");
    source.className = "day-source";
    const sourceLink = document.createElement("a");
    sourceLink.href = sourceUrl(parts);
    sourceLink.textContent = "View this day on the borough calendar ↗";
    source.appendChild(sourceLink);
    card.appendChild(source);

    fragment.appendChild(card);
  }

  grid.replaceChildren(fragment);
  const staleNote = document.getElementById("schedule-stale");
  if (staleNote) staleNote.hidden = true;
  return true;
}

async function initLocalService() {
  try {
    if (await renderLocalServiceFromJson(newYorkParts(new Date()))) return;
  } catch {
    // Fall through to the embedded snapshot cards.
  }
  initLocalServiceSnapshot();
}

initLocalService();

// --- Local News: top 5 Patch headlines, fetched live ----------------------
// The headlines are taken from the edition page itself
// (https://patch.com/new-jersey/ridgewood), in the order Patch presents
// them there: the article cards in its #newsfeed section. That order is
// editorial (hero story first, then the feed) and includes nearby
// communities' stories Patch features on this page — e.g. a Franklin
// Lakes story filed under the Wyckoff edition — which an RSS feed
// filtered to /new-jersey/ridgewood/ URLs would miss. Patch returns
// CORS headers reflecting the requesting Origin for both the page and
// its RSS feed (https://patch.com/feeds/new-jersey/ridgewood), so this
// static page can fetch them directly from the browser — no proxy or
// server needed. Only each headline's title is shown, linked to the
// article on Patch. The RSS feed is kept as a fallback if the homepage
// markup or fetch fails.

const PATCH_PAGE_URL = "https://patch.com/new-jersey/ridgewood";
const PATCH_FEED_URL = "https://patch.com/feeds/new-jersey/ridgewood";

function toPatchArticleUrl(href) {
  let url;
  try {
    url = new URL(href, PATCH_PAGE_URL);
  } catch {
    return null;
  }
  if (url.protocol === "http:") url.protocol = "https:";
  if (
    url.protocol !== "https:" ||
    !(url.hostname === "patch.com" || url.hostname.endsWith(".patch.com")) ||
    url.pathname.includes("/business/")
  ) {
    return null;
  }
  return url;
}

async function fetchPatchHeadlinesFromPage() {
  const response = await fetch(PATCH_PAGE_URL);
  if (!response.ok) throw new Error(`Patch page: HTTP ${response.status}`);
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, "text/html");

  let anchors = doc.querySelectorAll("#newsfeed article h2 a");
  if (!anchors.length) anchors = doc.querySelectorAll("article h2 a");

  const items = [];
  const seen = new Set();
  for (const anchor of anchors) {
    if (items.length >= 5) break;
    const title = anchor.textContent.trim();
    const url = toPatchArticleUrl(anchor.getAttribute("href") || "");
    if (!title || !url || seen.has(url.href)) continue;
    seen.add(url.href);
    items.push({ title, url });
  }
  return items;
}

async function fetchPatchHeadlinesFromFeed() {
  const response = await fetch(PATCH_FEED_URL);
  if (!response.ok) throw new Error(`Patch feed: HTTP ${response.status}`);
  const xmlText = await response.text();

  const doc = new DOMParser().parseFromString(xmlText, "text/xml");
  if (doc.querySelector("parsererror")) {
    throw new Error("Patch feed: invalid XML");
  }

  const items = [];
  for (const item of doc.querySelectorAll("item")) {
    if (items.length >= 5) break;
    const title = item.querySelector("title")?.textContent.trim();
    const url = toPatchArticleUrl(
      item.querySelector("link")?.textContent.trim() || ""
    );
    if (!title || !url) continue;
    items.push({ title, url });
  }
  return items;
}

async function initLocalNews() {
  const list = document.getElementById("local-news-list");
  if (!list) return;

  const showError = () => {
    list.textContent = "";
    const item = document.createElement("li");
    item.className = "news-status";
    item.appendChild(
      document.createTextNode("Headlines couldn't be loaded. ")
    );
    const link = document.createElement("a");
    link.href = PATCH_PAGE_URL;
    link.textContent = "Read Ridgewood-Glen Rock news on Patch";
    item.appendChild(link);
    list.appendChild(item);
  };

  let items = [];
  try {
    items = await fetchPatchHeadlinesFromPage();
  } catch {
    items = [];
  }
  if (!items.length) {
    try {
      items = await fetchPatchHeadlinesFromFeed();
    } catch {
      items = [];
    }
  }
  if (!items.length) {
    showError();
    return;
  }

  list.textContent = "";
  for (const { title, url } of items) {
    const li = document.createElement("li");
    li.className = "news-item";
    const link = document.createElement("a");
    link.href = url.href;
    link.textContent = title;
    li.appendChild(link);
    list.appendChild(li);
  }
}

initLocalNews();

// --- AP News: top 5 AP headlines, fetched live ----------------------------
// apnews.com itself discontinued its RSS feeds in 2024, sends no CORS
// headers, and answers fetchers with a bot-check page, so a browser
// cannot fetch the official site directly. AP does publish its Top
// Stories picks on its own verified Flipboard account; that feed's
// items link straight to apnews.com articles. It sends no CORS headers
// either, so it is fetched through the Jina AI reader proxy
// (r.jina.ai), which returns the feed as markdown with CORS headers;
// headlines are parsed from its markdown heading links. Only each
// item's title is shown, linked to the article on apnews.com.

const AP_FEED_URL =
  "https://flipboard.com/@associatedpress/top-stories-u7govdf1z.rss";
const AP_PAGE_URL = "https://apnews.com/";
const AP_FEED_PROXY_URL = `https://r.jina.ai/${AP_FEED_URL}`;

async function initApNews() {
  const list = document.getElementById("ap-news-list");
  if (!list) return;

  const showError = () => {
    list.textContent = "";
    const item = document.createElement("li");
    item.className = "news-status";
    item.appendChild(
      document.createTextNode("Headlines couldn't be loaded. ")
    );
    const link = document.createElement("a");
    link.href = AP_PAGE_URL;
    link.textContent = "Read top news on APNews.com";
    item.appendChild(link);
    list.appendChild(item);
  };

  try {
    const response = await fetch(AP_FEED_PROXY_URL);
    if (!response.ok) throw new Error(`AP feed: HTTP ${response.status}`);
    const markdown = await response.text();

    list.textContent = "";
    for (const match of markdown.matchAll(
      /^### \[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/gm
    )) {
      if (list.children.length >= 5) break;

      const title = match[1].trim();
      const href = match[2].trim();
      if (!title || !href) continue;

      const url = new URL(href, AP_PAGE_URL);
      if (url.protocol === "http:") url.protocol = "https:";
      if (
        url.protocol !== "https:" ||
        !(url.hostname === "apnews.com" || url.hostname.endsWith(".apnews.com"))
      ) {
        continue;
      }
      for (const key of [...url.searchParams.keys()]) {
        if (key.startsWith("utm_")) url.searchParams.delete(key);
      }

      const li = document.createElement("li");
      li.className = "news-item";
      const link = document.createElement("a");
      link.href = url.href;
      link.textContent = title;
      li.appendChild(link);
      list.appendChild(li);
    }

    if (!list.children.length) showError();
  } catch {
    showError();
  }
}

initApNews();
