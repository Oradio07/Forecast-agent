# CHANGELOG

All changes below were **ADDED** on top of the original Bastion design system (`stitch_animated_multi_page_showcase_website (3).zip`). Nothing from the original design, colors, fonts, layout, HUD corner brackets, vertical stepper, gauge, shields, or existing animations was removed.

## Phase 0 — `spec-driven-development`
- Audited all 7 project skills in `.claude/skills/` and all 6 HTML pages from the design zip.
- Created `SPEC.md` defining goals, routes, API contract, 10 model inputs, animation plan, performance budget, accessibility checklist, and test plan.

## Phase 1 — `performance-optimization`, `frontend-ui-engineering`
- Built unified multi-page site served by FastAPI (`pages/index.html`, `pages/about.html`, `pages/gateway.html`, `pages/workflow.html`, `pages/contact.html`, `pages/app.html`) with working routes: `/`, `/about`, `/gateway`, `/workflow`, `/contact`, `/app`.
- Extracted the 916 KB embedded base64 hero image from `01_home_hero_desktop/code.html` into `/static/img/hero-sentry.webp` (`75.7 KB`, **91.7% smaller**).
- Reduced `pages/index.html` from **`1,278,814 B` → `55,695 B`** (**95.6% smaller**).
- Optimized all 7 other zip artworks into WebP inside `/static/img/`, set `width`/`height`, `loading="lazy" decoding="async"` below the fold, and `<link rel="preload" as="image">` + `fetchpriority="high"` on the hero image.
- Replaced invented copy (`Credential Stuffing` → `Brute Force`, `Student / Freelancer` → `Employee`, `hello@bastion-sentry.dev` → `TODO: team-email@example.com`, `MON–SAT // 09:00–19:00 UTC` → `TODO: Team Hours`, `[STREAMLIT APP URL]` → `/app`).

## Phase 2 — FastAPI Model Integration (`server.py` + `/app`)
- Kept `server.py` beginner-readable and commented; loads `model.pkl` with `scikit-learn==1.6.1`.
- Wired `POST /api/diagnose` with real `predict_proba()` for all 8 attacks, `baselineRisk` mean, `+0.20` expert boost ranking, numeric validation (`400` on out-of-range/invalid values), and `attackFocus` pinning.
- Added Steps 06–10 (`ADVANCED (OPTIONAL)`) to `/app` using real dataset categories and min/max ranges (`mitigation_method`, `attack_severity` `1–10`, `attack_duration_min` `1–300`, `response_time_min` `1–180`, `attackFocus`).
- Wired Run Diagnosis & Re-run buttons to `await window.SENTRY_runDiagnosis()` first, with a visible `BACKEND OFFLINE – DEMO DATA` alert banner if `/api/diagnose` is unreachable.

## Phase 3 — `frontend-design`, `taste-skill`, `accessibility-engineering`
- Vendored `lenis.min.js`, `gsap.min.js`, and `ScrollTrigger.min.js` locally in `/static/vendor/` (no CDN dependency during the demo).
- Added shared `/static/css/bastion.css` and `/static/js/bastion-motion.js`:
  - Cross-page View Transitions (`@view-transition { navigation: auto; }`)
  - Scrubbed top scroll progress indicator
  - Lenis smooth scroll synced with GSAP `ScrollTrigger`
  - Clip-path headline reveals, fade+translateY section reveals, staggered chips/shields, scrubbed SVG stroke draw-in, hero artwork parallax, magnetic/pressed pill CTAs
  - Full `prefers-reduced-motion: reduce` support, JS-disabled visibility safety (`.js-anim-ready`), keyboard `:focus-visible` rings, `44px` mobile touch targets, and `aria-live="polite"` on dynamic results.
