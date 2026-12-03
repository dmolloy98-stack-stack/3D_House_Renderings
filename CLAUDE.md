# CLAUDE.md

Instructions for Claude (or any AI coding assistant) working in this repository.

## What this repo is

A collection of interactive 3D house walkthroughs, published as a static site with GitHub Pages. There is no build step: whatever is committed to `main` is what gets served.

- Live site: https://dmolloy98-stack-stack.github.io/3D_House_Renderings/
- Pages source: branch `main`, folder `/ (root)`
- The repository is **public**, so everything committed here is publicly readable.

## Layout

```
index.html            home page that lists every project
README.md             overview and proprietary notice
CLAUDE.md             this file
<project-name>/       one folder per project, each with its own index.html
```

Current projects: `avenida-san-carlos-walkthrough/`, which also holds `higgsfield/`, a separate click-to-move photo tour of the same house with its own link (the user chose this folder name; keep it). The tour is plain HTML: one photo per view in `photos/` (listed in tour order in the `SHOTS` array in its `index.html`, each with its floor-plan position and camera direction), a floor-plan map drawn from `../plan.js`, and the six walkthrough video clips in `clips/` (`f1`–`f6`, played back to back by the Watch video button). It also holds `higgsfield-3d/`, an enhanced copy of the 3D walkthrough with its own link: generated material photos in `textures/` (loaded over the procedural ones by `upgradeMaterials` in its `tex.js`), plant models in `models/`, a sunset sky for lighting, and `projector.js`, which paints the photo-tour stills (`../higgsfield/photos/`) onto the model from where each was taken. Changes to the original walkthrough are not copied there automatically. Neither `higgsfield/` nor `higgsfield-3d/` is listed on the home page or in the README any more (the user asked to remove them, Dec 2 2026); keep the folders so already-shared links still work. The home page instead links to the photoreal video walkthrough on the user's Google Drive. The walkthrough folder was renamed twice at the user's request (`avenida-residence/` is gone; `avenida-san-carlos-residence/` is kept only as a tiny redirect page so already-shared links still work, so leave it in place).

## Adding a new project

1. Create a lowercase, hyphenated folder, for example `new-project-name/`.
2. Put the project's `index.html` and every file it needs inside that folder.
3. Add a card for it in the root `index.html` (a comment marks where), including its "Copy link" button.
4. Give the project a "Share link" button like the one in `avenida-san-carlos-walkthrough/index.html`. Also give its `<head>` a clear title and link-preview tags (`og:title`, `og:description`) so texted links show a clean card, so the user can text the link easily.
5. Add its direct link to the "Direct links" list in `README.md`.
6. Commit to `main`, push, then open the live links and confirm they load before telling the user they work.

## Rules

- Keep each project self-contained. Use relative paths (`./app.js`), never absolute ones like `/app.js`, so projects work from their subfolder.
- Libraries load from public CDNs (jsDelivr, Google Fonts). Don't depend on anything that only exists inside Claude or on the user's computer.
- Don't rename or move a project folder without asking: it breaks any link the user has already shared.
- Don't add sensitive details (access codes, personal data, private contact info) to any file. The user decides what appears in each rendering.
- Don't add information about who designed a project or where it came from. The README intentionally leaves that out.
- Keep the proprietary notice in `README.md`. Don't remove or weaken it.
- The user isn't a GitHub expert. Explain changes in plain language and do the Git steps for them.

## Commits

Use short, descriptive commit messages in plain English, for example "Add Maple Street walkthrough".
