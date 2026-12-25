"""Inference wrapper for Scikit-learn water leakage detection."""

from pathlib import Path
import joblib
import numpy as np

from model_trainer import MODEL_PATH, train_and_save_model

LEAK_TYPES = {
    0: "no_leak",
    1: "pinhole",
    2: "joint_leak",
    3: "crack",
    4: "burst",
}


class LeakagePredictor:
    def __init__(self, model_path: Path = MODEL_PATH):
        self.model_path = model_path
        self.bundle = None
        self.load_or_train()

    def load_or_train(self):
        if self.model_path.exists():
            self.bundle = joblib.load(self.model_path)
        else:
            self.bundle = train_and_save_model(self.model_path)

    def retrain(self) -> dict:
        self.bundle = train_and_save_model(self.model_path)
        return self.bundle["metrics"]

    def predict(self, payload: dict) -> dict:
        pressure = float(payload["pressure_bar"])
        flow_rate = float(payload["flow_rate_lps"])
        acoustic = float(payload["acoustic_db"])
        temperature = float(payload.get("temperature_c", 20.0))
        turbidity = float(payload.get("turbidity_ntu", 0.5))
        diameter = float(payload.get("pipe_diameter_mm", 300.0))
        age = float(payload.get("pipe_age_years", 10.0))
        max_pressure = max(0.5, float(payload.get("max_pressure_bar", 6.0)))
        pressure_ratio = pressure / max_pressure

        features = np.array([[
            pressure,
            flow_rate,
            acoustic,
            temperature,
            turbidity,
            diameter,
            age,
            pressure_ratio,
        ]])

        binary_clf = self.bundle["binary_clf"]
        type_clf = self.bundle["type_clf"]

        leak_prob = float(binary_clf.predict_proba(features)[0][1])
        leak_detected = bool(leak_prob >= 0.5)

        type_idx = int(type_clf.predict(features)[0])
        leakage_type = LEAK_TYPES.get(type_idx, "pinhole") if leak_detected else "no_leak"
        if leak_detected and leakage_type == "no_leak":
            leakage_type = "pinhole"

        if not leak_detected:
            severity = "none"
            estimated_loss_lph = 0.0
        else:
            if leak_prob >= 0.90 or leakage_type == "burst":
                severity = "critical"
            elif leak_prob >= 0.75:
                severity = "high"
            elif leak_prob >= 0.60:
                severity = "medium"
            else:
                severity = "low"
            estimated_loss_lph = round(max(40.0, flow_rate * leak_prob * 14.5), 2)

        contributing_factors = []
        if pressure_ratio < 0.65:
            contributing_factors.append("Low pressure ratio relative to pipeline max pressure")
        if flow_rate > 45.0:
            contributing_factors.append("Elevated flow rate")
        if acoustic > 45.0:
            contributing_factors.append("Elevated acoustic vibration level")
        if turbidity > 1.0:
            contributing_factors.append("Increased water turbidity")

        return {
            "leak_detected": leak_detected,
            "leak_probability": round(leak_prob, 4),
            "severity": severity,
            "leakage_type": leakage_type,
            "estimated_loss_lph": estimated_loss_lph,
            "contributing_factors": contributing_factors,
            "model_name": self.bundle["model_name"],
            "model_version": self.bundle["model_version"],
        }
