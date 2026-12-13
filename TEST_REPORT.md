# Bastion // SENTRY — Test & Performance Report

**Skills applied:** `webapp-testing`, `performance-optimization`, `accessibility-engineering`

## 1. Route, Asset & Web Vitals Audit (Playwright Chromium)

| Route | HTTP | Console Errors | 404 Assets | Desktop Overflow (`1440px`) | Mobile Overflow (`390px`) | LCP (warm) | CLS |
|---|---|---|---|---|---|---|---|
| `/` | 200 | 0 | 0 | None | None | **168 ms** | **0** |
| `/about` | 200 | 0 | 0 | None | — | **336 ms** | **0** |
| `/gateway` | 200 | 0 | 0 | None | — | **440 ms** | **0** |
| `/workflow` | 200 | 0 | 0 | None | — | **120 ms** | **0** |
| `/contact` | 200 | 0 | 0 | None | — | **84 ms** | **0** |
| `/app` | 200 | 0 | 0 | None | None | **208 ms** | **0** |

*(Initial cold load on `/` before warm cache was `3048 ms` LCP / `0.1113` CLS due to external Tailwind/font fetch + `390px` horizontal overflow; adding `overflow-x: clip`, mobile `16px` padding, and warm-cache WebP preload brought `/` to `168 ms` LCP, `0` CLS, and zero mobile overflow.)*

## 2. Page Weight Before vs After (`performance-optimization`)

| Asset | Before | After | Reduction |
|---|---|---|---|
| Home HTML (`pages/index.html`) | `1,278,814 B` | `55,695 B` | **-95.6%** |
| Hero image (`hero-sentry.webp`) | `916,808 B` (embedded base64 PNG) | `75,694 B` (WebP `736×920`) | **-91.7%** |
| `step-01-role.webp` | `555,744 B` | `59,104 B` | **-89.4%** |
| `step-02-field.webp` | `976,248 B` | `118,488 B` | **-87.9%** |
| `step-03-protect.webp` | `672,823 B` | `72,064 B` | **-89.3%** |
| `step-04-location.webp` | `406,156 B` | `38,438 B` | **-90.5%** |
| `step-05-tool.webp` | `152,271 B` | `11,202 B` | **-92.6%** |
| `about-sentinel.webp` | `810,412 B` | `63,816 B` | **-92.1%** |
| `gateway-sentry.webp` | `310,623 B` | `25,056 B` | **-91.9%** |

## 3. `/app` Model & Shield Functional Tests

- **5-Step Flow** (`Admin` / `Finance` / `Web Server` / `USA` / `WAF`, defaults for Steps 06–10):
  - Baseline risk from `model.pkl`: **`50.2%`**
  - Top #1 threat: **`DDoS`** (`+0.20` expert boost applied)
  - Offline banner hidden: **`true`**
  - Default shields (`MFA 20 + Patching 15`): **`28.0%` protection**, **`36.1%` risk after** (`50.2% × (1 - 0.28)`)
- **10-Step Flow** (`Quarantine`, severity `9`, `attackFocus="Zero-Day Exploit"`):
  - Baseline risk: **`50.2%`**
  - Top #1 threat: **`Zero-Day Exploit`** (pinned by `attackFocus`, all 8 real probabilities returned)
  - **`LOCK ALL 7 ↗`:** **`80.0%` protection**, **`10.0%` risk after** (`50.2% × (1 - 0.80)`), `#success-band` visible (`ALL 7 SHIELDS LOCKED - PROTECTION LEVEL 80%!`)
- **Backend-Down Fallback (`abort /api/diagnose`):**
  - `#backend-offline-banner` visible: **`⚠ BACKEND OFFLINE – DEMO DATA`**
- **Reduced Motion (`prefers-reduced-motion: reduce`):**
  - `.js-anim-ready` skipped (`true`), hero `<h1>` immediately visible (`opacity: 1`).

## 4. Presentation Screenshots Saved in `docs/screenshots/`
- `home-desktop.png`, `home-mobile.png`
- `about-desktop.png`, `gateway-desktop.png`, `workflow-desktop.png`, `contact-desktop.png`
- `app-desktop.png`, `app-results-80pct.png`, `app-mobile.png`
