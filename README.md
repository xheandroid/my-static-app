# My Static App

A single-page static app built with plain HTML, CSS and JavaScript — no
frameworks, no build step — ready to publish on GitHub Pages.

## Run locally

Either open `index.html` directly in your browser, or serve it:

```bash
cd ~/Code/my-static-app
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Local Service section

The page's first (and currently only) section shows the **Glen Rock
Borough** schedule for today, tomorrow and the day after tomorrow,
taken from the resident calendar at
<https://glenrocknj.net/resident/calendar>.

Each day's card links to that day's parameterized list view, e.g. for
2026-12-21:

```
https://glenrocknj.net/resident/calendar#year=2026&month=12&day=21&view=list
```

Implementation notes:

- The borough calendar is a JavaScript app (Joomla DP Calendar): the
  `#year/month/day` fragment is client-side state, and its underlying
  events service requires a same-origin session POST protected by a
  CSRF token (no CORS). A static page therefore cannot fetch it live.
- Instead, this page embeds a **snapshot** of the next three days
  (currently December 21–23, 2026) as static HTML cards in `index.html`.
- `app.js` recomputes today/tomorrow/day-after in the
  `America/New_York` timezone on every load: while the snapshot dates
  match, it labels them Today/Tomorrow/Day after tomorrow; once they
  roll over, it shows a notice with links generated for the current
  three dates. Refresh the snapshot cards when they go stale (or wire
  up a scheduled updater later).

## Publish on GitHub Pages

1. Create a **public** repository on GitHub (named e.g. `my-static-app`;
   free GitHub Pages hosting requires a public repo).
2. Push this folder to it:
   ```bash
   cd ~/Code/my-static-app
   git init -b main
   git add .
   git commit -m "Initial static app"
   # then either: gh repo create my-static-app --public --source=. --push
   # or: add the GitHub remote manually and `git push -u origin main`
   ```
3. In the repo: **Settings → Pages → Build and deployment → Source:
   Deploy from a branch**, branch `main`, folder `/(root)`, Save.
4. After a minute your app is live at
   `https://<your-username>.github.io/my-static-app/`
   Push to `main` to redeploy.

> Tip: keep `index.html` at the repository root — GitHub Pages serves it
> as the site's entry point. You can also attach a custom domain under
> Settings → Pages after registering one.

## Project structure

```
my-static-app/
├── index.html   # page structure & content (Local Service cards live here)
├── style.css    # all styling (theme colours are CSS variables in :root)
└── app.js       # behaviour: theme toggle + Local Service date logic
```

## Customize it

- **Identity:** change the `<title>`, meta description, header brand and
  section copy in `index.html`.
- **Colours:** edit `--accent`, `--accent-dark` etc. in `:root` at the
  top of `style.css` (dark-mode overrides live right below).
- **Schedule cards:** edit the three `.day-card` articles in
  `index.html` (dates via `data-date` / `<time datetime>`, events in the
  list, and each card's parameterized source link).
