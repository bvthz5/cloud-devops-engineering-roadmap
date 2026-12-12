# Cloud & DevOps Academy (Static Site)

Static interview preparation website built strictly from the repository's Roadmap (`01_roadmap/`) and Questions (`02_Questions/`) folders.

## Scripts

```bash
# 1. Regenerate static JSON data from repository markdown files
npm run prepare-data

# 2. Start local development server (automatically runs prepare-data first)
npm run dev

# 3. Build production static site into code/dist/
npm run build

# 4. Preview the built static site locally
npm run preview
```

## Architecture

- `scripts/prepare-data.mjs` — Scans `02_Questions/` and `01_roadmap/` to generate chunked static JSON bundles inside `public/data/`.
- `src/` — React + TypeScript + Tailwind CSS static frontend featuring:
  - Read Mode & Practice / Flashcard Recall Mode
  - Interactive MCQ Quizzes with instant scoring & explanations
  - Global `Ctrl+K` / `Cmd+K` search across all prepared questions
  - Difficulty, status, and keyword filters
  - Mastery & review flagging persisted in `localStorage`
  - Built-in Google Website Translator (all supported languages loaded dynamically, with `notranslate` protection on code blocks and CLI commands)
  - Clean pure-white ERP study workspace with syntax-highlighted code blocks and copy buttons
- `dist/` — Self-contained static output ready for GitHub Pages, Netlify, Vercel, Cloudflare Pages, or any static file server.

## Deploying to GitHub Pages (via GitHub Actions)

This repository includes [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) to automatically build and publish only `code/dist/` to GitHub Pages whenever `code/` or the workflow file is pushed to `main` (or triggered manually).

1. On GitHub, open **Settings → Pages** for `bvthz5/cloud-devops-engineering-roadmap`.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Commit and push your changes to `main` (or run the workflow manually from the **Actions** tab).
4. Once the **Deploy Static Q&A Site to GitHub Pages** workflow finishes, the site will be live at:
   `https://bvthz5.github.io/cloud-devops-engineering-roadmap/`

> **Note:** `node_modules/`, `dist/`, `public/data/`, and `*.tsbuildinfo` are excluded in [`.gitignore`](./.gitignore) because `public/data/` and `dist/` are regenerated automatically by `npm run prepare-data` and `npm run build`.
