"""Flask REST API for Water Distribution Leakage Detection ML Service.

Receives sensor telemetry via HTTP POST from Node.js Express backend.
Does NOT connect directly to MongoDB.
"""

import os
from flask import Flask, jsonify, request
from flask_cors import CORS

from predictor import LeakagePredictor

app = Flask(__name__)
CORS(app)

predictor = LeakagePredictor()

REQUIRED_FIELDS = ("pressure_bar", "flow_rate_lps", "acoustic_db")


@app.get("/health")
def health():
    return jsonify({
        "status": "ok",
        "service": "water-leakage-ml-service",
        "model_name": predictor.bundle["model_name"],
        "model_version": predictor.bundle["model_version"],
        "metrics": predictor.bundle.get("metrics", {}),
    })


@app.post("/predict")
def predict():
    data = request.get_json(silent=True) or {}
    missing = [f for f in REQUIRED_FIELDS if f not in data]
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    try:
        result = predictor.predict(data)
        return jsonify(result)
    except (TypeError, ValueError) as exc:
        return jsonify({"error": f"Invalid numeric feature value: {exc}"}), 400


@app.post("/retrain")
def retrain():
    metrics = predictor.retrain()
    return jsonify({"message": "Model retrained successfully", "metrics": metrics})


if __name__ == "__main__":
    port = int(os.environ.get("ML_PORT", "8000"))
    app.run(host="127.0.0.1", port=port, debug=False)
