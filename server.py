"""
server.py — FastAPI backend for the Bastion // SENTRY Cyber Prevention Advisor.
TRIGON 2.0 Doomsday Data Hackathon

Loads the trained scikit-learn Pipeline (model.pkl) and exposes:
  - GET  /             -> serves code.html (the SENTRY Agent App UI)
  - POST /api/diagnose -> scores all 8 attack types with model.predict_proba(),
                          computes baselineRisk (mean of the 8 probabilities),
                          ranks by (model prob + 0.20 expert boost if relevant),
                          and returns JSON matching what code.html expects.
"""

from pathlib import Path
from typing import Optional

import joblib
import pandas as pd
import sklearn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Base folder where server.py, pages/, static/, and model.pkl live
BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "model.pkl"
PAGES_DIR = BASE_DIR / "pages"
HTML_PATH = PAGES_DIR / "app.html"

# Expected scikit-learn version printed in Colab notebook Step 12
EXPECTED_SKLEARN_VERSION = "1.6.1"

# Load the trained sklearn Pipeline once at startup
if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"model.pkl not found at {MODEL_PATH}. "
        f"Place model.pkl next to server.py or retrain with train.py."
    )

try:
    model = joblib.load(MODEL_PATH)
    print(f"[INFO] Loaded model.pkl (local scikit-learn {sklearn.__version__})")
    if sklearn.__version__ != EXPECTED_SKLEARN_VERSION:
        print(
            f"[WARN] model.pkl was trained with scikit-learn {EXPECTED_SKLEARN_VERSION}, "
            f"but local version is {sklearn.__version__}."
        )
except Exception as exc:
    raise RuntimeError(
        f"Failed to load model.pkl. "
        f"Notebook Step 12 used scikit-learn=={EXPECTED_SKLEARN_VERSION}. "
        f"Install the matching version with: pip install scikit-learn=={EXPECTED_SKLEARN_VERSION}\n"
        f"Original error: {exc}"
    ) from exc


# Allowed input values (taken from the project guide & dataset)
ALLOWED_ROLES = ["Employee", "Admin", "External User", "Contractor"]
ALLOWED_INDUSTRIES = [
    "Education", "Government", "Manufacturing", "Retail",
    "Energy", "Finance", "Healthcare", "Technology",
]
ALLOWED_TARGETS = [
    "User Account", "Email Server", "Cloud Service", "Web Server",
    "Database", "Network Switch", "IoT Device", "API",
]
ALLOWED_LOCATIONS = [
    "India", "USA", "UK", "Canada", "Germany",
    "France", "Australia", "Brazil", "China", "Russia",
]
ALLOWED_TOOLS = [
    "Antivirus", "Firewall", "VPN", "MFA",
    "IDS", "SIEM", "WAF", "Endpoint Detection",
]
ALLOWED_MITIGATIONS = [
    "Patch", "Containment", "Reset Credentials", "Quarantine", "Block IP",
]

# The 8 attack types scored by the model
ATTACKS = [
    "Phishing", "DDoS", "Malware", "Ransomware",
    "SQL Injection", "Brute Force", "Zero-Day Exploit", "Cross-Site Scripting",
]

# Expert relevance map from the project guide (app.py):
# Which attacks commonly hit each target system (adds +0.20 boost for ranking only)
REL = {
    "User Account": ["Phishing", "Brute Force", "Malware"],
    "Email Server": ["Phishing", "Malware", "Ransomware"],
    "Cloud Service": ["Brute Force", "Zero-Day Exploit", "DDoS"],
    "Web Server": ["DDoS", "SQL Injection", "Cross-Site Scripting"],
    "Database": ["SQL Injection", "Ransomware", "Zero-Day Exploit"],
    "Network Switch": ["DDoS", "Brute Force", "Zero-Day Exploit"],
    "IoT Device": ["Malware", "Brute Force", "Zero-Day Exploit"],
    "API": ["SQL Injection", "Brute Force", "DDoS"],
}

# Material Symbols icon names matching RESULT_DATA in code.html
ATTACK_ICONS = {
    "Phishing": "phishing",
    "Ransomware": "lock_clock",
    "Zero-Day Exploit": "bug_report",
    "Malware": "coronavirus",
    "Brute Force": "password",
    "DDoS": "cloud_off",
    "SQL Injection": "database",
    "Cross-Site Scripting": "code",
}

# Default values for post-attack fields in Prevention Mode
DEFAULT_SEVERITY = 5
DEFAULT_DURATION = 150
DEFAULT_RESPONSE = 90
DEFAULT_MITIGATION = "Patch"
EXPERT_BOOST = 0.20


# Request body schema for POST /api/diagnose
class DiagnoseRequest(BaseModel):
    role: str
    industry: str
    target: str
    location: str
    tool: str
    # Optional post-attack overrides (defaulted when omitted)
    mitigation: Optional[str] = None
    severity: Optional[float] = None
    duration: Optional[float] = None
    response: Optional[float] = None
    attackFocus: Optional[str] = None


def rank_to_severity(rank_index: int) -> str:
    """Convert 0-based rank index into the badge label used by code.html."""
    if rank_index == 0:
        return "HIGH"       # rank 1
    if rank_index in (1, 2):
        return "ELEVATED"   # rank 2-3
    if rank_index in (3, 4, 5):
        return "MODERATE"   # rank 4-6
    return "LOW"            # rank 7-8


def build_why_text(attack: str, target: str, industry: str, role: str, tool: str, boosted: bool) -> str:
    """Build a short, honest explanation sentence from the user's actual inputs."""
    if boosted:
        return (
            f"{target} is commonly hit by {attack} "
            f"(+0.20 expert relevance boost for {role} in {industry} using {tool})."
        )
    return (
        f"Lower typical relevance for {target} compared with top-ranked attacks "
        f"(scored for {role} in {industry} using {tool})."
    )


def validate_inputs(req: DiagnoseRequest) -> None:
    """Validate user selections against the allowed dataset categories."""
    if req.role not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role '{req.role}'. Allowed: {ALLOWED_ROLES}")
    if req.industry not in ALLOWED_INDUSTRIES:
        raise HTTPException(status_code=400, detail=f"Invalid industry '{req.industry}'. Allowed: {ALLOWED_INDUSTRIES}")
    if req.target not in ALLOWED_TARGETS:
        raise HTTPException(status_code=400, detail=f"Invalid target '{req.target}'. Allowed: {ALLOWED_TARGETS}")
    if req.location not in ALLOWED_LOCATIONS:
        raise HTTPException(status_code=400, detail=f"Invalid location '{req.location}'. Allowed: {ALLOWED_LOCATIONS}")
    if req.tool not in ALLOWED_TOOLS:
        raise HTTPException(status_code=400, detail=f"Invalid tool '{req.tool}'. Allowed: {ALLOWED_TOOLS}")
    if req.mitigation is not None and req.mitigation not in ALLOWED_MITIGATIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid mitigation '{req.mitigation}'. Allowed: {ALLOWED_MITIGATIONS}",
        )
    if req.attackFocus is not None and req.attackFocus not in ("", "All 8 attacks") and req.attackFocus not in ATTACKS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid attackFocus '{req.attackFocus}'. Allowed: {ATTACKS} or 'All 8 attacks'",
        )
    if req.severity is not None and not (1 <= req.severity <= 10):
        raise HTTPException(status_code=400, detail="severity must be between 1 and 10.")
    if req.duration is not None and not (1 <= req.duration <= 300):
        raise HTTPException(status_code=400, detail="duration must be between 1 and 300 minutes.")
    if req.response is not None and not (1 <= req.response <= 180):
        raise HTTPException(status_code=400, detail="response must be between 1 and 180 minutes.")


# Create FastAPI app
app = FastAPI(title="Bastion // SENTRY Cyber Prevention Advisor")

# Serve static assets (optimized WebP images, shared CSS/JS, vendored Lenis + GSAP)
STATIC_DIR = BASE_DIR / "static"
if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Serve legacy /assets/* if referenced anywhere
ASSETS_DIR = BASE_DIR / "assets"
if ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")


def _serve_page(filename: str) -> FileResponse:
    """Return an HTML page from ./pages/ or a clean 404."""
    path = PAGES_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"{filename} not found")
    return FileResponse(path)


@app.get("/")
def serve_home():
    """Serve the Bastion Home Showcase page."""
    return _serve_page("index.html")


@app.get("/about")
def serve_about():
    """Serve the About Bastion page."""
    return _serve_page("about.html")


@app.get("/gateway")
def serve_gateway():
    """Serve the SENTRY Agent Gateway page."""
    return _serve_page("gateway.html")


@app.get("/workflow")
def serve_workflow():
    """Serve the 5-Step Workflow Map page."""
    return _serve_page("workflow.html")


@app.get("/contact")
def serve_contact():
    """Serve the Contact page."""
    return _serve_page("contact.html")


@app.get("/app")
def serve_app():
    """Serve the live SENTRY Agent App (10-step stepper + model.pkl predictions)."""
    return _serve_page("app.html")


@app.get("/api/health")
def health_check():
    """Simple health endpoint to verify model loading status."""
    return {
        "status": "ok",
        "sklearn_version": sklearn.__version__,
        "model_loaded": model is not None,
    }


@app.post("/api/diagnose")
def diagnose(req: DiagnoseRequest):
    """Score all 8 attack types using model.pkl and return ranked threats."""
    validate_inputs(req)

    # Apply defaults for optional post-attack fields
    severity = DEFAULT_SEVERITY if req.severity is None else req.severity
    duration = DEFAULT_DURATION if req.duration is None else req.duration
    response_time = DEFAULT_RESPONSE if req.response is None else req.response
    mitigation = DEFAULT_MITIGATION if req.mitigation is None else req.mitigation

    # Build one DataFrame row per attack type using the model's exact column names
    rows = []
    for attack in ATTACKS:
        rows.append({
            "attack_type": attack,
            "target_system": req.target,
            "user_role": req.role,
            "industry": req.industry,
            "location": req.location,
            "security_tools_used": req.tool,
            "mitigation_method": mitigation,
            "attack_severity": severity,
            "attack_duration_min": duration,
            "response_time_min": response_time,
        })

    df_rows = pd.DataFrame(rows)

    # Predict probability of class 1 ("Success") for all 8 attack types
    probs = model.predict_proba(df_rows)[:, 1]

    # Baseline risk = simple mean of the 8 raw model probabilities (in percent, 1 decimal)
    baseline_risk = round(float(probs.mean()) * 100.0, 1)

    # Pair each attack with its raw probability and ranking score (prob + 0.20 boost if in REL[target])
    relevant_attacks = REL[req.target]
    scored = []
    for attack, p in zip(ATTACKS, probs):
        raw_prob = float(p)
        boosted = attack in relevant_attacks
        rank_score = raw_prob + (EXPERT_BOOST if boosted else 0.0)
        scored.append({
            "name": attack,
            "raw_prob": raw_prob,
            "rank_score": rank_score,
            "boosted": boosted,
        })

    # Sort descending by ranking score.
    # If the user picked a specific attackFocus, place that attack first while still returning all 8.
    focus = req.attackFocus if req.attackFocus in ATTACKS else None
    scored.sort(
        key=lambda item: (item["name"] == focus, item["rank_score"]),
        reverse=True,
    )

    # Format vectors to match the exact shape expected by code.html
    vectors = []
    for idx, item in enumerate(scored):
        why = build_why_text(
            item["name"], req.target, req.industry, req.role, req.tool, item["boosted"]
        )
        if focus and item["name"] == focus:
            why = f"Pinned as your Attack Focus. {why}"
        vectors.append({
            "name": item["name"],
            "prob": round(item["raw_prob"] * 100.0, 1),  # real model probability, NOT inflated
            "icon": ATTACK_ICONS.get(item["name"], "security"),
            "severity": rank_to_severity(idx),
            "why": why,
        })

    return {
        "inputs": {
            "role": req.role,
            "industry": req.industry,
            "target": req.target,
            "location": req.location,
            "tool": req.tool,
            "mitigation": mitigation,
            "severity": severity,
            "duration": duration,
            "response": response_time,
            "attackFocus": focus or "All 8 attacks",
        },
        "baselineRisk": baseline_risk,
        "vectors": vectors,
    }
