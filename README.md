# LEAKVISION ML — Intelligent Water Distribution and Leakage Detection System Using Machine Learning

A full-stack water distribution monitoring and leakage detection platform powered by **MongoDB Local (Mongoose ODM)**, **Node.js / Express**, **Python / Scikit-learn**, and **React**.

## Architecture

- **Frontend (`frontend/`)**: React + Vite + Recharts dashboard for managing distribution zones, pipelines, sensor telemetry, ML leakage predictions, alerts, and reports.
- **Backend (`backend/`)**: Node.js + Express REST API communicating with **MongoDB Local** (`mongodb://127.0.0.1:27017/water_leakage_db`) via **Mongoose ODM**, with `bcryptjs` password hashing and JWT session verification.
- **ML Service (`ml-service/`)**: Python Flask + Scikit-learn (`RandomForestClassifier`) REST API receiving sensor features from Node.js over HTTP (no direct MongoDB connection).

## MongoDB Collections (`water_leakage_db`)

1. `users`
2. `distribution_zones`
3. `pipelines`
4. `sensor_readings`
5. `leakage_predictions`
6. `leakage_alerts`
7. `reports`

## Quick Start

### 1. Start MongoDB Local
Ensure MongoDB Community Server is running on `127.0.0.1:27017`.

### 2. Start Python ML Service
```bash
cd ml-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

### 3. Start Node.js Backend (Auto-Seeds Demo Data)
```bash
cd backend
npm install
npm run dev
```

#### Automatic & Manual Demo Data Seeding
- **Automatic Startup Seeding**: On startup, `backend/src/server.js` runs `ensureDemoData()` from `backend/src/seed/seedData.js`. When the database is empty, it automatically inserts 10 demo Distribution Zones, 10 Pipelines, 10 Sensor Readings, 10 Reports, and calls the Flask ML service (`:8000`) to generate real Scikit-learn Leakage Predictions and corresponding Leakage Alerts.
- **No Demo Users**: User accounts are never seeded. Register your own account on `http://localhost:5173`.
- **Duplicate Prevention**: Each collection is checked independently; existing demo or user-created records are never duplicated or overwritten on restart. If the ML service is offline during first boot, missing predictions and alerts are automatically completed on the next startup once the ML service is available.
- **Manual Seeding & Safe Reset**:
  - Run `npm run seed` in `backend/` to trigger idempotent seeding manually.
  - Run `npm run seed -- --reset` in `backend/` to safely delete only system-generated demo records (`isDemoData: true`) and re-seed fresh demo data without touching user accounts or user-created records.

### 4. Start React Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`, click **Create Account** to register your user, and sign in.

## Live Demo Mode & Scenarios

1. On the **Network Operations Center** Dashboard (`/`), use the **Live Demo Mode** panel.
2. Select a **Target Pipeline** (or **All Pipelines (Rotate)**), **Demo Scenario**, and **Interval** (`3s`, `4s`, `8s`):
   - **Scenario A: Normal Operation**: Generates normal-range hydraulic telemetry (`pressureBar`, `flowRateLps`, `acousticDb`, `temperatureC`, `turbidityNtu`) and sends it to the Flask Scikit-learn model.
   - **Scenario B: Potential Leakage**: Generates physically plausible abnormal telemetry and sends it to the Flask Scikit-learn model. Predictions and alerts are **never fabricated**—alerts are only created when the model detects leakage.
3. Click **Start Demo Simulation** (and **Stop Demo Simulation** to pause) or **Generate Single Reading** for a single step.
4. Dashboard KPIs, charts, Pipeline Monitoring, Sensor Readings, ML Predictions, Alerts, and Reports all update from the same MongoDB `water_leakage_db` records.

## Troubleshooting ML Service Connection Failures

- **`ML service prediction failed: connect ECONNREFUSED 127.0.0.1:8000`**:
  - Verify `ml-service/.venv/Scripts/python.exe app.py` is running in a terminal.
  - Check `Invoke-RestMethod -Uri http://127.0.0.1:8000/health` returns `"status": "ok"`.
  - Confirm `ML_SERVICE_URL=http://127.0.0.1:8000` is set in `backend/.env`.
  - If the ML service was offline during initial backend startup, start the ML service and restart the backend (or run `npm run seed` in `backend/`) to automatically complete any `mlStatus: 'pending'` predictions.

## Deployment, Security & Backup Recommendations

- **HTTPS & Secrets**: Terminate TLS at a reverse proxy (Nginx/Caddy) in production and set a strong `JWT_SECRET` plus SMTP credentials (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) in `backend/.env`.
- **MongoDB Backup**: Schedule periodic backups with `mongodump --db water_leakage_db --out ./backups/$(date +%F)` and restore via `mongorestore`.
- **API Documentation**: Interactive Swagger/OpenAPI docs are served at `http://127.0.0.1:5000/api-docs`.
