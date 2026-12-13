# SPEC: Bastion // SENTRY — Cyber Prevention Advisor (V1)

> **Event:** TRIGON 2.0 Doomsday Data Hackathon (12–13 Dec 2026)  
> **Skills applied:** `spec-driven-development`, `frontend-design`, `frontend-ui-engineering`, `taste-skill`, `performance-optimization`, `accessibility-engineering`, `webapp-testing`

## 1. Objective & Scope
Build the complete, polished, multi-page **Bastion** showcase website and connect its **SENTRY** prevention advisor agent directly to the trained scikit-learn `RandomForestClassifier` pipeline (`model.pkl`) with zero fake numbers.

- **Audience:** Everyday users, students, freelancers, small teams, and hackathon judges.
- **Core honesty guarantee:** The synthetic dataset (`100,000` rows, `15` columns, `0` nulls, `0` duplicates) has a `50/50` outcome split; both Logistic Regression (`50.08%`, ROC-AUC `0.4997`) and Random Forest (`49.54%`, ROC-AUC `0.4937`) score ~`50%`. The ML model provides an honest baseline risk (`~50%`), ranking uses the `+0.20` expert relevance boost, and protection % is a transparent expert heuristic.
- **Mandatory caption wherever protection/risk % appears:**  
  `"Protection % is a heuristic from security best practices, not learned from the dataset."`

## 2. Tech Stack
- **Backend:** Python `3.12`, FastAPI, Uvicorn, Pydantic, Pandas, Joblib, `scikit-learn==1.6.1` (exact version matching Colab notebook Step 12).
- **Frontend:** Existing Bastion static HTML pages served from FastAPI (`templates/` or `pages/`), Tailwind CSS (existing design system preserved), shared `/static/css/bastion.css`, `/static/js/bastion-motion.js`, local images in `/static/img/`.
- **Motion (vendored locally in `/static/vendor/` when reachable, with graceful vanilla fallback):** Lenis smooth scroll, GSAP + ScrollTrigger, CSS `@keyframes`, `IntersectionObserver`, View Transitions API (`@view-transition { navigation: auto; }` + JS clip/fade fallback).
- **Testing:** Python Playwright (`webapp-testing` skill) for route checks, console/404 checks, API flows, shield math, reduced motion, 390px/1440px overflow checks, and presentation screenshots in `/docs/screenshots/`.

## 3. Routes & Multi-Page Architecture
| Route | Source | Purpose |
|---|---|---|
| `/` | `01_home_hero_desktop` → `pages/index.html` | Hero showcase, value prop, ticker, preview cards (extracted base64 hero image to `/static/img/` + optimized WebP) |
| `/about` | `02_about_desktop` → `pages/about.html` | Project story, inspiration, honest modeling philosophy |
| `/gateway` | `03_agent_gateway_desktop` → `pages/gateway.html` | Launchpad into `/app` with real attack/role/tool preview (no `Credential Stuffing` or `Student / Freelancer`) |
| `/workflow` | `04_map_workflow_desktop` → `pages/workflow.html` | 5-step interactive workflow map with scrubbed SVG stroke draw-in |
| `/contact` | `05_contact_desktop` → `pages/contact.html` | Contact form (demo mode) with `TODO` placeholder contact details (no fake `hello@bastion-sentry.dev`) |
| `/app` | `06_sentry_agent_app_desktop` → `pages/app.html` | Live SENTRY advisor: 5 required + 5 optional advanced steps, real `/api/diagnose` predictions, 7-shield heuristic vault |

Shared navigation across all 6 pages: `Home (/)`, `About (/about)`, `Agent (/gateway)`, `Map (/workflow)`, `Contact (/contact)`, and primary pill CTA `LIVE APP ↗ (/app)`. Active link highlighted consistently.

## 4. API Contract (`server.py`)
- `GET /api/health` → `{ "status": "ok", "sklearn_version": "1.6.1", "model_loaded": true }`
- `POST /api/diagnose`
  - **Request JSON:**
    - Required: `role`, `industry`, `target`, `location`, `tool`
    - Optional (defaults applied): `mitigation` (`"Patch"`), `severity` (`5`, range `1–10`), `duration` (`150`, range `1–300`), `response` (`90`, range `1–180`), `attackFocus` (`"All 8 attacks"` or one of the 8 attack types)
  - **Validation:** Allowed dataset categories only; HTTP `400` with clear message on invalid values or out-of-range numbers.
  - **Response JSON:**
    ```json
    {
      "inputs": { "role": "...", "industry": "...", "target": "...", "location": "...", "tool": "...", "mitigation": "...", "severity": 5, "duration": 150, "response": 90, "attackFocus": "All 8 attacks" },
      "baselineRisk": 50.1,
      "vectors": [
        { "name": "Phishing", "prob": 50.5, "icon": "phishing", "severity": "HIGH", "why": "..." }
      ]
    }
    ```
  - **Ranking:** `model_prob + (0.20 if attack in REL[target] else 0.0)`; if `attackFocus` is a single attack, pin it first while returning all 8.
  - **Severity labels:** Rank 1 `HIGH`, Rank 2–3 `ELEVATED`, Rank 4–6 `MODERATE`, Rank 7–8 `LOW`.

## 5. Model Features & Inputs (Steps 01–10 on `/app`)
- **Required (Steps 01–05):** `user_role`, `industry`, `target_system`, `location`, `security_tools_used`.
- **Advanced / Optional (Steps 06–10):**
  - `06 Mitigation Method`: `Block IP`, `Containment`, `Patch` (default), `Quarantine`, `Reset Credentials` (from CSV & `OneHotEncoder`).
  - `07 Attack Severity`: `1–10` slider + segmented buttons (default `5`).
  - `08 Attack Duration`: `1–300` min slider (default `150`).
  - `09 Response Time`: `1–180` min slider (default `90`).
  - `10 Attack Focus`: `All 8 attacks (recommended)` or one attack.
- **Shield Formula (7 shields, total weight = 100):**
  - MFA `20`, Patching `15`, AV/EDR `15`, Firewall+VPN `14`, 3-2-1 Backups `12`, Phishing awareness `12`, Password manager `12`.
  - `protection = 0.80 * (ticked_weight / 100)` → MFA+Patching = `28%`, all 7 = `80%`.
  - `risk_after = baseline_risk * (1 - protection)`.

## 6. Animation Plan per Component
- **Easing & Timing:** `cubic-bezier(0.22, 1, 0.36, 1)`, durations `200ms–1200ms`, animate only `transform`, `opacity`, `clip-path`, `filter`.
- **Page-level:** Lenis smooth scroll (disabled under `prefers-reduced-motion`), scrubbed top scroll progress bar, cross-page fade/clip transition (`@view-transition`).
- **Home (`/`):** Hero split-line clip reveal, slight parallax on hero artwork, staggered feature cards, velocity-feeling marquee `[LOOP]`, stat counter count-up.
- **About (`/about`):** Section heading clip reveals, staggered principle cards, image subtle zoom-in frame.
- **Gateway (`/gateway`):** Portal button hover lift, preview flow cards staggered `70ms`, visor status pulse `[LOOP]`.
- **Workflow (`/workflow`):** SVG workflow path stroke draw-in scrubbed to scroll (`ScrollTrigger` / scroll listener fallback), step cards staggered.
- **Contact (`/contact`):** Form field reveal + pressed/active submit feedback.
- **Agent App (`/app`):** All existing animations preserved (scan radar, shield lock, confetti, fortress halo, Ken Burns, scan-flash) + staggered chips, SVG stroke draw-in, gauge ring draw-in + count-up, HUD step progress.

## 7. Performance Budget
- Home HTML size: reduce from `1.28 MB` to `< 60 KB` by extracting embedded base64 assets to `/static/img/`.
- Hero image: converted to WebP where supported (`Pillow`), explicit `width`/`height`, `<link rel="preload" as="image">`, `fetchpriority="high"`.
- Below-the-fold images: `loading="lazy" decoding="async"`.
- Local LCP target: `< 2.5s`; CLS target: `< 0.1`.
- Vendored JS/CSS in `/static/` with zero external CDN dependency required for core motion/UI logic.

## 8. Accessibility Checklist (WCAG 2.2 AA)
- Visible keyboard focus rings (`focus-visible:outline-2 outline-primary`) on all interactive elements.
- `prefers-reduced-motion: reduce` disables Lenis, parallax, reveals, and looping animations immediately while keeping all content visible.
- JS-disabled safety: reveal states gated behind `.js-anim-ready` on `<html>`.
- `aria-live="polite"` on dynamic `/app` results, protection %, risk %, and offline banner.
- Touch targets `>= 44px` on mobile (`390px`).
- Descriptive `alt` text on all meaningful images; no seizure-risk flashing.

## 9. Test Plan (`webapp-testing`)
1. All 6 routes (`/`, `/about`, `/gateway`, `/workflow`, `/contact`, `/app`) return HTTP `200`, zero console errors, zero 404 assets.
2. `/app` 5-required-steps flow → real `model.pkl` response (`~50%` baseline), no offline banner.
3. `/app` all-10-steps flow (`attackFocus="Zero-Day Exploit"`) → `Zero-Day Exploit` ranked #1, all 8 vectors returned.
4. Shield math: MFA+Patching = `28.0%` protection; all 7 locked = `80.0%` protection + success band visible.
5. Backend-down check: verify visible `BACKEND OFFLINE – DEMO DATA` banner when `/api/diagnose` fails.
6. Reduced-motion & responsive check (`390×844` and `1440×900`): zero horizontal overflow, screenshots saved in `/docs/screenshots/`.
7. Performance report: home HTML size before (`1,278,814 B`) vs after, image sizes, and measured local load/LCP/CLS.

## 10. Boundaries
- **Always:** Preserve Bastion design system colors/fonts/layout, validate API inputs, keep server.py beginner-readable, commit after each phase.
- **Ask first:** Retraining `model.pkl` (not needed — `scikit-learn==1.6.1` loads it cleanly).
- **Never:** Inflate probabilities, invent statistics/reviews/emails, leave silent fake data on the live path.
