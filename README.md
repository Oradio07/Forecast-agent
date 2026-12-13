# Bastion // SENTRY — Cyber Prevention Advisor

**TRIGON 2.0 Doomsday Data Hackathon**

Multi-page Bastion showcase website + live **SENTRY** Cyber Prevention Advisor powered by a trained scikit-learn `RandomForestClassifier` pipeline (`model.pkl`) and FastAPI (`server.py`).

## Project Structure

- `server.py` — FastAPI backend loading `model.pkl` (`scikit-learn==1.6.1`), serving all 6 pages (`/`, `/about`, `/gateway`, `/workflow`, `/contact`, `/app`) and `POST /api/diagnose`.
- `pages/` — Clean multi-page HTML (`index.html`, `about.html`, `gateway.html`, `workflow.html`, `contact.html`, `app.html`).
- `static/` — Optimized WebP images (`static/img/`), shared CSS/motion (`static/css/bastion.css`, `static/js/bastion-motion.js`), and vendored Lenis + GSAP + ScrollTrigger (`static/vendor/`).
- `SPEC.md` — System specification, API contract, animation plan, performance budget, and accessibility checklist.
- `TEST_REPORT.md` — Playwright verification results, Web Vitals (LCP/CLS), and before/after page weight measurements.
- `docs/screenshots/` — Presentation screenshots (desktop `1440px` and mobile `390px`).
- `CHANGELOG.md` — Summary of additions and skills applied per phase.

## Setup & Run Commands

```bash
pip install -r requirements.txt
uvicorn server:app --reload --port 8000
```

Open **http://localhost:8000** in your browser.

## Honest Findings & Heuristic Disclosure

- The synthetic dataset (`100,000` rows, `15` columns, `0` nulls, `0` duplicates) has a `50/50` outcome split; Logistic Regression (`50.08%`, ROC-AUC `0.4997`) and Random Forest (`49.54%`, ROC-AUC `0.4937`) both score ~`50%`.
- Therefore, `model.pkl` provides an honest **baseline risk (~50%)** with zero probability inflation.
- Top-3 ranking uses the `+0.20` expert relevance boost (`REL[target]`).
- **Protection % is a heuristic from security best practices, not learned from the dataset.**
  - `protection = 0.80 * (ticked_weight / 100)` (`MFA + Patching = 28%`, `All 7 shields = 80%`)
  - `risk_after = baseline_risk * (1 - protection)`
