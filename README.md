# Water Distribution Network Leakage Pattern Analysis and Detection Using Machine Learning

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

### 3. Start Node.js Backend & Seed Database
```bash
cd backend
npm install
npm run seed
npm run dev
```

### 4. Start React Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` and sign in with the seeded credentials:
- **Admin**: `admin@waternet.local` / `AdminPassword123!`
- **Engineer**: `engineer@waternet.local` / `EngineerPassword123!`
