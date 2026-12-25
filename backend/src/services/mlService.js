const axios = require('axios');

function getMlBaseUrl() {
  return process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';
}

/**
 * Send sensor & pipeline features to the Python Scikit-learn REST API.
 * Python ML service never connects directly to MongoDB.
 */
async function predictLeakage(features) {
  const url = `${getMlBaseUrl()}/predict`;
  try {
    const response = await axios.post(url, features, { timeout: 5000 });
    return response.data;
  } catch (err) {
    const detail = err.response?.data?.error || err.message;
    const error = new Error(`ML service prediction failed: ${detail}`);
    error.statusCode = 502;
    throw error;
  }
}

async function checkMlHealth() {
  const url = `${getMlBaseUrl()}/health`;
  const response = await axios.get(url, { timeout: 3000 });
  return response.data;
}

async function retrainMlModel() {
  const url = `${getMlBaseUrl()}/retrain`;
  const response = await axios.post(url, {}, { timeout: 15000 });
  return response.data;
}

module.exports = { predictLeakage, checkMlHealth, retrainMlModel };
