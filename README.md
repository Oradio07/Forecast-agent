# Cyber Attack Outcome Predictor — TRIGON 2.0 Doomsday Data Hackathon 2026

A machine learning pipeline and interactive Streamlit web app built to predict whether a simulated cyberattack succeeds or fails, explore attack patterns across industries and systems, and transparently evaluate model performance.

## Problem
Security operations teams handle large volumes of alerts and need data-driven ways to prioritize response. This project evaluates whether ML models can predict attack `outcome` (`Success` vs `Failure`) using attack context, target metadata, security controls, and engineered temporal features—without data leakage.

## Dataset
- **Source**: `cybersecurity_large_synthesized_data.csv` (100,000 simulated cyberattack records, 15 columns, zero missing values, spanning September 2023 to September 2024).
- **Dashboard sample**: `data/sample_for_dashboard.csv` (20,000-row sample used by the interactive Dashboard tab).
- **Leakage & identifier handling**:
  - `attacker_ip` (100,000 unique) and `target_ip` (99,997 unique) were dropped because unique identifiers do not generalize.
  - `data_compromised_GB` was excluded from outcome prediction to prevent post-incident data leakage.

## Approach
1. **EDA & Statistical Testing**: Checked distributions, missingness, class balance (~50/50 `Success`/`Failure`), and statistical signal (chi-square, Mann-Whitney, ANOVA, mutual information).
2. **Feature Engineering (`features.py`)**: Extracted `hour`, `day_of_week`, `month`, `is_weekend`, `is_night`, `response_ratio`, `fast_response`, `high_severity`, and `long_attack`.
3. **Model Comparison & Tuning**: Compared 7 models via 5-fold cross-validation inside a scikit-learn `Pipeline` (encoding + preprocessing + estimator) and tuned `LGBMClassifier` with `RandomizedSearchCV`.
4. **Honest Evaluation & Validation**: Evaluated on a held-out test set and verified against a shuffled-label permutation test.
5. **Web Application (`app.py`)**:
   - **🔮 Predict**: Single-event prediction with probability gauge + batch CSV prediction and download.
   - **📊 Dashboard**: Interactive filters (`industry`, `attack_type`) with KPIs and Plotly visualizations.
   - **ℹ️ Model Info**: Test metrics, cross-validation comparison table, and limitations.

## Key Results
From `models/metrics.json` (tuned **LightGBM**):

| Metric | Value |
| --- | --- |
| Accuracy | `0.4961` |
| Precision | `0.4965` |
| Recall | `0.5082` |
| F1 | `0.5023` |
| ROC-AUC | `0.4955` |
| Baseline Accuracy | `0.50` |
| Permutation Test p-value | `0.6774` |

**Conclusion**: All 7 evaluated models perform near a random coin flip (~50% accuracy / ~0.50 ROC-AUC). Statistical and permutation tests confirm the synthetic dataset was generated without an underlying learnable signal. This application demonstrates a complete, leakage-free ML workflow and should not be used for real-world security decisions.

## Project Structure
```text
.
├── app.py                        # Streamlit web application (Predict, Dashboard, Model Info)
├── features.py                   # Shared feature engineering pipeline helpers
├── requirements.txt              # Python dependencies (pinned scikit-learn==1.6.1, lightgbm==4.6.0)
├── models/
│   ├── model.joblib              # Trained scikit-learn + LightGBM pipeline
│   ├── metrics.json              # Evaluation metrics and CV comparison results
│   └── categories.json           # Categorical dropdown options for the UI
└── data/
    └── sample_for_dashboard.csv  # 20,000-row sample for the Dashboard tab
```

## Run Locally
```bash
# Optional on macOS (required by LightGBM):
brew install libomp

# Install dependencies and start the app
pip install -r requirements.txt
streamlit run app.py
```

Then open `http://localhost:8501` in your browser.
