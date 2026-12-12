import pandas as pd
import numpy as np
 
CATEGORICAL_COLS = [
    "attack_type", "target_system", "security_tools_used",
    "user_role", "location", "industry", "mitigation_method",
]
 
NUMERIC_COLS = [
    "attack_duration_min", "attack_severity", "response_time_min",
    "hour", "day_of_week", "month", "is_weekend", "is_night",
    "response_ratio", "fast_response", "high_severity", "long_attack",
]
 
FEATURE_COLS = CATEGORICAL_COLS + NUMERIC_COLS
 
 
def engineer_features(df):
    """Create new helpful columns from the raw columns."""
    out = df.copy()
    ts = pd.to_datetime(out["timestamp"], errors="coerce")
    out["hour"] = ts.dt.hour
    out["day_of_week"] = ts.dt.dayofweek            # Monday = 0
    out["month"] = ts.dt.month
    out["is_weekend"] = (out["day_of_week"] >= 5).astype(int)
    out["is_night"] = ((out["hour"] >= 22) | (out["hour"] <= 5)).astype(int)
    out["response_ratio"] = out["response_time_min"] / out["attack_duration_min"].clip(lower=1)
    out["fast_response"] = (out["response_time_min"] <= 60).astype(int)
    out["high_severity"] = (out["attack_severity"] >= 8).astype(int)
    out["long_attack"] = (out["attack_duration_min"] >= 150).astype(int)
    return out
