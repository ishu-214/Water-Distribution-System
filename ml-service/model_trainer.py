"""Train Scikit-learn RandomForest models for water distribution leakage detection."""

from pathlib import Path
import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score, confusion_matrix

MODEL_PATH = Path(__file__).resolve().parent / "leak_model.joblib"
MODEL_VERSION = "1.0.0"

FEATURE_NAMES = [
    "pressure_bar",
    "flow_rate_lps",
    "acoustic_db",
    "temperature_c",
    "turbidity_ntu",
    "pipe_diameter_mm",
    "pipe_age_years",
    "pressure_ratio",
]


def _generate_training_data(n_samples: int = 3000, seed: int = 42):
    rng = np.random.default_rng(seed)

    pipe_diameter = rng.choice([150, 200, 250, 300, 400, 450, 600], size=n_samples)
    pipe_age = rng.integers(1, 45, size=n_samples)
    max_pressure = rng.uniform(4.5, 7.5, size=n_samples)
    temperature = rng.normal(21.0, 3.0, size=n_samples)

    # Assign scenario classes: 0=no_leak, 1=pinhole, 2=joint_leak, 3=crack, 4=burst
    labels = rng.choice([0, 1, 2, 3, 4], size=n_samples, p=[0.45, 0.16, 0.16, 0.13, 0.10])

    pressure = np.zeros(n_samples)
    flow_rate = np.zeros(n_samples)
    acoustic = np.zeros(n_samples)
    turbidity = np.zeros(n_samples)

    for i, cls in enumerate(labels):
        mp = max_pressure[i]
        if cls == 0:  # no_leak
            pressure[i] = rng.uniform(0.65 * mp, 0.95 * mp)
            flow_rate[i] = rng.uniform(15.0, 42.0)
            acoustic[i] = rng.uniform(18.0, 40.0)
            turbidity[i] = rng.uniform(0.1, 0.8)
        elif cls == 1:  # pinhole
            pressure[i] = rng.uniform(0.52 * mp, 0.72 * mp)
            flow_rate[i] = rng.uniform(35.0, 55.0)
            acoustic[i] = rng.uniform(48.0, 65.0)
            turbidity[i] = rng.uniform(0.5, 1.5)
        elif cls == 2:  # joint_leak
            pressure[i] = rng.uniform(0.42 * mp, 0.62 * mp)
            flow_rate[i] = rng.uniform(50.0, 75.0)
            acoustic[i] = rng.uniform(62.0, 82.0)
            turbidity[i] = rng.uniform(0.8, 2.2)
        elif cls == 3:  # crack
            pressure[i] = rng.uniform(0.30 * mp, 0.50 * mp)
            flow_rate[i] = rng.uniform(65.0, 95.0)
            acoustic[i] = rng.uniform(76.0, 94.0)
            turbidity[i] = rng.uniform(1.4, 3.5)
        else:  # burst
            pressure[i] = rng.uniform(0.10 * mp, 0.35 * mp)
            flow_rate[i] = rng.uniform(80.0, 140.0)
            acoustic[i] = rng.uniform(88.0, 120.0)
            turbidity[i] = rng.uniform(2.0, 6.0)

    pressure_ratio = pressure / max_pressure

    X = np.column_stack([
        pressure,
        flow_rate,
        acoustic,
        temperature,
        turbidity,
        pipe_diameter,
        pipe_age,
        pressure_ratio,
    ])
    y_binary = (labels > 0).astype(int)
    y_type = labels
    return X, y_binary, y_type


def train_and_save_model(model_path: Path = MODEL_PATH) -> dict:
    X, y_binary, y_type = _generate_training_data()
    X_train, X_test, yb_train, yb_test, yt_train, yt_test = train_test_split(
        X, y_binary, y_type, test_size=0.2, random_state=42, stratify=y_type
    )

    binary_clf = RandomForestClassifier(n_estimators=120, random_state=42)
    binary_clf.fit(X_train, yb_train)

    type_clf = RandomForestClassifier(n_estimators=120, random_state=42)
    type_clf.fit(X_train, yt_train)

    y_pred_bin = binary_clf.predict(X_test)
    binary_acc = float(accuracy_score(yb_test, y_pred_bin))
    precision = float(precision_score(yb_test, y_pred_bin, zero_division=0))
    recall = float(recall_score(yb_test, y_pred_bin, zero_division=0))
    f1 = float(f1_score(yb_test, y_pred_bin, zero_division=0))
    cm = confusion_matrix(yb_test, y_pred_bin).tolist()
    tn, fp, fn, tp = confusion_matrix(yb_test, y_pred_bin).ravel()
    false_alarm_rate = float(fp / max(1, (fp + tn)))
    type_acc = float(accuracy_score(yt_test, type_clf.predict(X_test)))

    bundle = {
        "binary_clf": binary_clf,
        "type_clf": type_clf,
        "feature_names": FEATURE_NAMES,
        "model_name": "RandomForestClassifier",
        "model_version": MODEL_VERSION,
        "metrics": {
            "binary_accuracy": round(binary_acc, 4),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "false_alarm_rate": round(false_alarm_rate, 4),
            "confusion_matrix": cm,
            "type_accuracy": round(type_acc, 4),
        },
    }
    joblib.dump(bundle, model_path)
    return bundle


if __name__ == "__main__":
    result = train_and_save_model()
    print("Trained leakage detection model:", result["metrics"])
