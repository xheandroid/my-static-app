"use strict";

/* My Static App — starter script.
   Handles the theme toggle and the Local Service section's dates. */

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

// --- Local Service: today / tomorrow / day after (America/New_York) -------
// The borough calendar is a client-side app: its list URLs look like
//   https://glenrocknj.net/resident/calendar#year=2026&month=12&day=21&view=list
// The fragment is never sent to the server, and the underlying events
// service requires a same-origin session POST (no CORS), so a static page
// cannot fetch it directly. This page therefore embeds a snapshot of the
// schedule (see the cards in index.html) and:
//   * builds each card's source link by filling in year/month/day, and
//   * detects when the snapshot dates no longer match the real
//     today/tomorrow/day-after, then offers links generated for the
//     current dates.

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

function initLocalService() {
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

initLocalService();
