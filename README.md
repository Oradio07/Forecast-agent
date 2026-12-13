# Bastion // SENTRY — Cyber Prevention Advisor

**TRIGON 2.0 Doomsday Data Hackathon**

- **Live Website:** https://bastion6769.netlify.app/
- **Live SENTRY Advisor App:** https://bastion6769.netlify.app/app

> **Predicting cyber-attack outcomes with machine learning — and an honest look at what the data can tell us.**  
> **Pipeline:** `Data → EDA & Cleaning → Model Training (model.pkl) → FastAPI / Static Web App (SENTRY Advisor)`

**Bastion // SENTRY** is an end-to-end machine learning and cybersecurity prevention advisor web application. A user describes their environment (role, industry, target system, location, and security tools), and the advisor scores the risk of **8 cyber-attack types**, ranks the most relevant threats for that target, and lets the user simulate how security controls (such as MFA, Patching, Endpoint Detection, etc.) reduce their baseline risk.

---

## 1. Problem & Goal

Security teams and everyday organizations need a simple, no-code way to understand **which cyber attacks are most likely to succeed** against their specific setup and **where to focus defenses first**.

Instead of leaving a trained model inside a notebook, this project delivers:
1. A reproducible, leakage-free **ML training pipeline** (`model.pkl`).
2. A **FastAPI backend** (`server.py`) serving real `predict_proba()` inference from `model.pkl`.
3. A multi-page **Bastion // SENTRY web application** (`pages/`, `static/`) that also works **100% statically** (e.g., on Netlify or GitHub Pages) via an automatic client-side scoring engine when `server.py` is not running.

---

## 2. Dataset & Cleaning

- **Source dataset:** `cybersecurity_large_synthesized_data.csv`
- **Size:** `100,000` rows &times; `15` columns (`0` missing values, `0` duplicate rows)
- **Target balance:** `50 / 50` split (`outcome`: `Success = 1`, `Failure = 0`)

### Dropped Columns (4) — Why They Were Removed

| Column | Reason Dropped |
| --- | --- |
| `attacker_ip` | Random IP addresses with no generalizable meaning |
| `target_ip` | Random IP addresses with no generalizable meaning |
| `timestamp` | Not useful for static environment-based prediction |
| `data_compromised_GB` | Known only **after** an attack occurs (**data leakage**) |

### Kept Features (10 Features + Target)

- **Categorical (7):** `attack_type` (8 values), `target_system` (8 values), `user_role` (4 values), `industry` (8 values), `location` (10 values), `security_tools_used` (8 values), `mitigation_method` (5 values)
- **Numeric (3):** `attack_severity` (1–10), `attack_duration_min` (1–300), `response_time_min` (1–180)
- **Target (1):** `outcome` (`Success = 1`, `Failure = 0`)

---

## 3. Exploratory Data Analysis (EDA) & Honest Findings

- Across **every category of all 7 categorical features**, the attack success rate sits in a narrow band of **`48.8% – 50.8%`**.
- Numeric distributions (`attack_severity`, `attack_duration_min`, `response_time_min`) and correlations also show no separation between `Success` and `Failure`.
- **Why train two models?**
  - **Logistic Regression** (`max_iter=1000`): Fast, explainable linear baseline to check for straight-line patterns.
  - **Random Forest** (`300` trees, `max_depth=8`): Non-linear tree ensemble to check for complex feature interactions.
  - Testing both proves that if neither linear nor non-linear models find signal, the dataset itself is purely random.

---

## 4. Training Pipeline & Model Results

Training was performed in Google Colab (`Cyber_Prevention_Advisor_Training.ipynb`):
1. **Stratified Split:** `80,000` train / `20,000` test (`random_state=42`).
2. **Preprocessing (`ColumnTransformer`):** `OneHotEncoder` on the 7 categorical features + `StandardScaler` on the 3 numeric features inside a scikit-learn `Pipeline`.
3. **Evaluation Metrics (Held-Out Test Set + 5-Fold CV on 20,000-row sample):**

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | 5-Fold CV Mean Acc | Saved as `model.pkl` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Logistic Regression** | `0.5008` | `0.5011` | `0.5119` | `0.5064` | `0.4997` | `0.5034` | No |
| **Random Forest** | `0.4954` | `0.4959` | `0.5157` | `0.5056` | `0.4937` | `0.5025` | **Yes** (used by app) |

- **Feature Importance (Random Forest):** All 10 features sit between **`6%` and `15%`** with no dominant predictor (numeric columns rank slightly higher only because trees have more split points).
- **Honest Takeaway:** The synthetic dataset has **zero learnable signal** (coin-flip `~50%` accuracy / `~0.50` ROC-AUC). Rather than inflating scores with post-attack leakage (`data_compromised_GB`), the project reports the true baseline transparently and demonstrates a complete, production-ready ML workflow.

---

## 5. How the SENTRY Advisor App Works

1. **User Inputs:** Select **User Role**, **Industry**, **Target System**, **Location**, and **Security Tool** (plus optional advanced overrides: Mitigation Method, Severity, Duration, Response Time, and Attack Focus).
2. **Scoring All 8 Attack Types:**
   - **With FastAPI backend (`server.py`):** Calls `POST /api/diagnose`, runs `model.predict_proba()` across all 8 attack types (`Phishing`, `DDoS`, `Malware`, `Ransomware`, `SQL Injection`, `Brute Force`, `Zero-Day Exploit`, `Cross-Site Scripting`), and computes `baselineRisk` (mean probability).
   - **Static mode (Netlify / GitHub Pages / direct HTML):** Automatically falls back to a deterministic client-side scoring engine (`computeClientDiagnosis`) using the same rules and relevance weights with no offline error banner.
3. **Target-Aware Ranking (`+0.20` Expert Relevance Boost):**
   - Threats commonly targeting the selected `target_system` (`REL[target]`) receive a `+0.20` ranking boost (for ordering only — displayed probabilities remain uninflated).
4. **Prevention Simulation (Security Best-Practice Heuristic):**
   - Ticking defense shields (e.g., MFA, Patching, Endpoint Detection, Backups, Network Segmentation) reduces risk:
   - `protection = 0.80 * (ticked_weight / 100)` (`MFA + Patching = 28%`, `All 7 shields = 80%`)
   - `risk_after = baseline_risk * (1 - protection)`

---

## 6. Project Structure

```text
.
├── server.py               # FastAPI backend loading model.pkl (scikit-learn==1.6.1) + POST /api/diagnose
├── model.pkl               # Trained scikit-learn RandomForestClassifier Pipeline
├── requirements.txt        # Python dependencies (pinned scikit-learn==1.6.1)
├── netlify.toml            # Static deployment & clean route redirects (/ -> /pages/index.html, /app -> /pages/app.html)
├── code.html               # Standalone single-file SENTRY app build
├── pages/
│   ├── index.html          # Bastion Home Showcase (/)
│   ├── about.html          # About Bastion (/about)
│   ├── gateway.html        # SENTRY Agent Gateway (/gateway)
│   ├── workflow.html       # 5-Step Workflow Map (/workflow)
│   ├── contact.html        # Contact (/contact)
│   └── app.html            # Live SENTRY Advisor App (/app)
├── static/
│   ├── css/bastion.css     # Shared design tokens & styling
│   ├── js/bastion-motion.js# Scroll & reveal animations
│   ├── img/                # Optimized WebP & visual assets
│   └── vendor/             # Vendored Lenis, GSAP, and ScrollTrigger
├── docs/screenshots/       # Desktop (1440px) and mobile (390px) screenshots
├── SPEC.md                 # System specification, API contract, animation & a11y checklist
├── TEST_REPORT.md          # Playwright verification, Web Vitals (LCP/CLS), and page weight audit
└── CHANGELOG.md            # Phase-by-phase build log
```

---

## 7. Setup & Run

### Option A — Full Backend (`server.py` + `model.pkl`)

Requires Python with `scikit-learn==1.6.1` (matching the Colab training environment):

```bash
pip install -r requirements.txt
uvicorn server:app --reload --port 8000
```

Then open **http://localhost:8000** (or **http://localhost:8000/app** for the SENTRY Advisor).

### Option B — Live Static Deployment (Netlify)

The site is deployed on Netlify using `netlify.toml` (publish directory `.`):

- **Home Showcase:** https://bastion6769.netlify.app/
- **SENTRY Advisor App:** https://bastion6769.netlify.app/app

When `/api/diagnose` is unavailable on static hosting, [pages/app.html](pages/app.html) automatically runs the client-side scoring engine so all features work directly in the browser without a Python server.

---

## 8. Next Steps & Future Work

- Retrain `model.pkl` on **real SOC / incident logs** (with genuine signal) using the same leakage-free pipeline.
- Expand temporal features and continuous monitoring integrations once real incident timestamps are available.
