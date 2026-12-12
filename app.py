import json
from datetime import datetime
from pathlib import Path

import joblib
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from features import CATEGORICAL_COLS, FEATURE_COLS, engineer_features

BASE_DIR = Path(__file__).resolve().parent

st.set_page_config(
    page_title="Cyber Attack Outcome Predictor",
    page_icon="🛡️",
    layout="wide",
)


def _resolve_path(*candidates: str) -> Path:
    """Return the first existing path among candidates relative to BASE_DIR."""
    for rel in candidates:
        path = BASE_DIR / rel
        if path.exists():
            return path
    return BASE_DIR / candidates[0]


@st.cache_resource
def load_model():
    return joblib.load(_resolve_path("models/model.joblib", "model.joblib"))


@st.cache_data
def load_json(*candidates: str):
    with open(_resolve_path(*candidates), encoding="utf-8") as f:
        return json.load(f)


@st.cache_data
def load_sample():
    path = _resolve_path("data/sample_for_dashboard.csv", "sample_for_dashboard.csv")
    if not path.exists():
        return None
    return pd.read_csv(path, parse_dates=["timestamp"])


model = load_model()
categories = load_json("models/categories.json", "categories.json")
metrics = load_json("models/metrics.json", "metrics.json")

st.title("🛡️ Cyber Attack Outcome Predictor")
st.caption("TRIGON 2.0 - Doomsday Data Hackathon 2026")
st.warning(
    "Disclaimer: this model was trained on a synthetic, randomly generated dataset. "
    "Its accuracy is close to a coin flip, so please use this app to learn how the "
    "machine-learning pipeline works, not to make real security decisions."
)

tab1, tab2, tab3 = st.tabs(["🔮 Predict", "📊 Dashboard", "ℹ️ Model Info"])

# ------------------------------------------------------------------ TAB 1
with tab1:
    st.subheader("Describe an attack")
    c1, c2, c3 = st.columns(3)
    attack_type = c1.selectbox("Attack type", categories["attack_type"])
    target_system = c1.selectbox("Target system", categories["target_system"])
    industry = c1.selectbox("Industry", categories["industry"])
    location = c2.selectbox("Location", categories["location"])
    user_role = c2.selectbox("User role", categories["user_role"])
    tool = c2.selectbox("Security tool used", categories["security_tools_used"])
    mitigation = c3.selectbox("Mitigation method", categories["mitigation_method"])
    duration = c3.slider("Attack duration (minutes)", 1, 300, 120)
    severity = c3.slider("Attack severity (1-10)", 1, 10, 5)

    c4, c5, c6 = st.columns(3)
    response = c4.slider("Response time (minutes)", 1, 180, 60)
    date = c5.date_input("Date of attack", datetime(2026, 12, 12))
    hour = c6.slider("Hour of the day", 0, 23, 12)

    if st.button("Predict outcome", type="primary"):
        row = pd.DataFrame([
            {
                "attack_type": attack_type,
                "target_system": target_system,
                "security_tools_used": tool,
                "user_role": user_role,
                "location": location,
                "industry": industry,
                "mitigation_method": mitigation,
                "attack_duration_min": duration,
                "attack_severity": severity,
                "response_time_min": response,
                "timestamp": datetime.combine(date, datetime.min.time()).replace(hour=hour),
            }
        ])
        features = engineer_features(row)[FEATURE_COLS]
        prob = float(model.predict_proba(features)[0, 1])

        left, right = st.columns([1, 1])
        with left:
            fig = go.Figure(
                go.Indicator(
                    mode="gauge+number",
                    value=prob * 100,
                    number={"suffix": "%"},
                    title={"text": "Chance the attack succeeds"},
                    gauge={
                        "axis": {"range": [0, 100]},
                        "bar": {"color": "#C44E52" if prob >= 0.5 else "#55A868"},
                        "steps": [
                            {"range": [0, 40], "color": "#DFF0D8"},
                            {"range": [40, 60], "color": "#FCF8E3"},
                            {"range": [60, 100], "color": "#F2DEDE"},
                        ],
                    },
                )
            )
            fig.update_layout(height=320, margin=dict(t=60, b=10))
            st.plotly_chart(fig, width="stretch")
        with right:
            st.metric("Predicted outcome", "Success" if prob >= 0.5 else "Failure")
            st.metric("Probability of success", f"{prob:.1%}")
            if 0.4 <= prob <= 0.6:
                st.info(
                    "The model is very unsure (close to 50%). This is expected, because "
                    "the training data has no strong pattern."
                )

    st.divider()
    st.subheader("Batch prediction (upload a CSV)")
    required = CATEGORICAL_COLS + [
        "attack_duration_min",
        "attack_severity",
        "response_time_min",
        "timestamp",
    ]
    st.caption("Your CSV needs these columns: " + ", ".join(required))
    upload = st.file_uploader("Upload CSV", type="csv")
    if upload is not None:
        data = pd.read_csv(upload)
        missing = [c for c in required if c not in data.columns]
        if missing:
            st.error(f"Missing columns: {missing}")
        else:
            data = data.head(50000)
            probs = model.predict_proba(engineer_features(data)[FEATURE_COLS])[:, 1]
            data["success_probability"] = probs.round(4)
            data["predicted_outcome"] = ["Success" if p >= 0.5 else "Failure" for p in probs]
            st.dataframe(data.head(100))
            st.download_button(
                "Download predictions",
                data.to_csv(index=False).encode(),
                "predictions.csv",
                "text/csv",
            )

# ------------------------------------------------------------------ TAB 2
with tab2:
    sample = load_sample()
    if sample is None:
        st.info("Add data/sample_for_dashboard.csv to the repo to see the dashboard.")
    else:
        f1, f2 = st.columns(2)
        ind = f1.multiselect("Industry", sorted(sample["industry"].unique()))
        atk = f2.multiselect("Attack type", sorted(sample["attack_type"].unique()))
        view = sample.copy()
        if ind:
            view = view[view["industry"].isin(ind)]
        if atk:
            view = view[view["attack_type"].isin(atk)]
        view["is_success"] = (view["outcome"] == "Success").astype(int)

        m1, m2, m3 = st.columns(3)
        m1.metric("Attacks shown", f"{len(view):,}")
        m2.metric("Success rate", f"{view['is_success'].mean():.1%}")
        m3.metric("Average response time", f"{view['response_time_min'].mean():.0f} min")

        a, b = st.columns(2)
        rate = view.groupby("attack_type")["is_success"].mean().mul(100).reset_index()
        figa = px.bar(rate, x="attack_type", y="is_success", title="Success rate (%) by attack type")
        figa.add_hline(y=50, line_dash="dash", line_color="red")
        a.plotly_chart(figa, width="stretch")

        monthly = (
            view.groupby(view["timestamp"].dt.to_period("M").astype(str))
            .size()
            .reset_index(name="attacks")
        )
        b.plotly_chart(
            px.line(monthly, x="timestamp", y="attacks", markers=True, title="Attacks per month"),
            width="stretch",
        )

        c, d = st.columns(2)
        c.plotly_chart(
            px.histogram(view, x="attack_severity", nbins=10, title="Severity distribution"),
            width="stretch",
        )
        heat = (
            view.pivot_table(
                index="attack_type",
                columns="industry",
                values="is_success",
                aggfunc="mean",
            )
            .mul(100)
            .round(1)
        )
        d.plotly_chart(
            px.imshow(
                heat,
                text_auto=True,
                aspect="auto",
                zmin=40,
                zmax=60,
                color_continuous_scale="RdYlGn",
                title="Success rate (%): attack type x industry",
            ),
            width="stretch",
        )

# ------------------------------------------------------------------ TAB 3
with tab3:
    st.subheader("Final model")
    st.write(metrics["final_model"])
    cols = st.columns(len(metrics["test_metrics"]))
    for col, (name, value) in zip(cols, metrics["test_metrics"].items()):
        col.metric(name, f"{value:.3f}")
    st.caption(
        f"Baseline accuracy (guessing): {metrics['baseline_accuracy']:.2f}. "
        f"Shuffled-label test p-value: {metrics['permutation_test_p_value']}."
    )
    st.subheader("Model comparison (cross-validation)")
    st.dataframe(pd.DataFrame(metrics["cv_results"]))
    st.subheader("Conclusion and limitations")
    st.write(metrics["conclusion"])
    st.markdown(
        "- The data is synthetic, so real attack behaviour is not captured.\n"
        "- IP addresses were dropped because each one is unique.\n"
        "- data_compromised_GB was not used, to avoid data leakage.\n"
        "- Future work: train on real security logs and add time-series models."
    )
