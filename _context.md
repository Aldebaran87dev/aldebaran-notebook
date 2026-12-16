# aldebaran-notebook — _context.md
updated: 2026-12-16

- **What it is:** a PWA for reading and notes, served from GitHub Pages.
- **Current state:** active. Most recent change added the Ballistic tab (2026-12-16).
- **Constraint — this repository is PUBLIC.** Verified 2026-09-02 against the GitHub API. Keep personal, financial, and unrelated-project material out of this tree entirely, including out of this file.
- **Ballistic tab (2026-12):** a timed reading drill (page read, RSVP, quizzes). It reads `ballistic-pool.json` and writes `ballistic-log.json` in the private data repo; dev builds write `ballistic-log-dev.json` instead. Pure logic in `src/ballistic/`, checked by `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON src/ballistic/logic.check.mjs`.
- **Paired backend:** a separate Cloudflare Worker project holds the API. It is a different directory and is not covered here.
- Known cross-project web and mobile gotchas (iOS zoom, CSS quirks) are collected outside this repo.
