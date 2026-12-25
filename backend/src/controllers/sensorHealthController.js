const crypto = require('crypto');
const { Sensor, SensorReading, Pipeline } = require('../models');
const { emitDataChange } = require('../services/syncEvents');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

async function listSensors(req, res, next) {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.zoneId) filter.zoneId = req.query.zoneId;
    if (req.query.pipelineId) filter.pipelineId = req.query.pipelineId;

    const sensors = await Sensor.find(filter)
      .sort({ createdAt: -1 })
      .populate('pipelineId zoneId');
    res.json(sensors);
  } catch (err) {
    next(err);
  }
}

async function getHealthSummary(req, res, next) {
  try {
    const sensors = await Sensor.find().populate('pipelineId zoneId');
    const total = sensors.length;
    const online = sensors.filter((s) => s.status === 'online').length;
    const offline = sensors.filter((s) => s.status === 'offline').length;
    const warning = sensors.filter((s) => s.status === 'warning').length;
    const critical = sensors.filter((s) => s.status === 'critical').length;
    const maintenanceRequired = sensors.filter((s) => s.maintenanceRequired).length;
    const availabilityPercent = total > 0 ? Number(((online / total) * 100).toFixed(1)) : 0;

    res.json({
      summary: { total, online, offline, warning, critical, maintenanceRequired, availabilityPercent },
      sensors,
    });
  } catch (err) {
    next(err);
  }
}

async function createSensor(req, res, next) {
  try {
    const pipeline = await Pipeline.findById(req.body.pipelineId);
    if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

    const sensor = await Sensor.create({
      sensorCode: req.body.sensorCode,
      name: req.body.name,
      pipelineId: pipeline._id,
      zoneId: req.body.zoneId || pipeline.zoneId,
      status: req.body.status || 'online',
      connectivity: req.body.connectivity || 'connected',
      batteryLevel: req.body.batteryLevel ?? 98,
      maintenanceRequired: Boolean(req.body.maintenanceRequired),
      location: req.body.location,
      healthHistory: [
        {
          status: req.body.status || 'online',
          batteryLevel: req.body.batteryLevel ?? 98,
          note: 'Sensor registered',
        },
      ],
    });

    await logAudit({ req, action: 'create_sensor', module: 'sensors', recordId: sensor._id, newState: sensor.toObject() });
    emitDataChange('sensors', 'create', sensor._id);
    res.status(201).json(sensor);
  } catch (err) {
    next(err);
  }
}

async function updateSensor(req, res, next) {
  try {
    const existing = await Sensor.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Sensor not found' });

    const updates = {
      name: req.body.name ?? existing.name,
      status: req.body.status ?? existing.status,
      connectivity: req.body.connectivity ?? existing.connectivity,
      batteryLevel: req.body.batteryLevel ?? existing.batteryLevel,
      maintenanceRequired:
        req.body.maintenanceRequired !== undefined ? Boolean(req.body.maintenanceRequired) : existing.maintenanceRequired,
      lastCommunicationAt: new Date(),
    };

    const updated = await Sensor.findByIdAndUpdate(
      req.params.id,
      {
        $set: updates,
        $push: {
          healthHistory: {
            status: updates.status,
            batteryLevel: updates.batteryLevel,
            note: req.body.note || `Status updated to ${updates.status}`,
          },
        },
      },
      { new: true, runValidators: true }
    );

    if (updates.status === 'critical' || updates.status === 'offline') {
      await createNotification({
        targetRoles: ['admin', 'operator'],
        type: 'sensor_failure',
        title: `Sensor ${updated.sensorCode} ${updates.status.toUpperCase()}`,
        message: `Sensor ${updated.name} reported ${updates.status} status (battery: ${updated.batteryLevel}%).`,
        module: 'sensors',
        relatedId: updated._id,
      });
    }

    await logAudit({
      req,
      action: 'update_sensor',
      module: 'sensors',
      recordId: updated._id,
      previousState: { status: existing.status, batteryLevel: existing.batteryLevel },
      newState: { status: updated.status, batteryLevel: updated.batteryLevel },
    });
    emitDataChange('sensors', 'update', updated._id);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

async function deleteSensor(req, res, next) {
  try {
    const doc = await Sensor.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Sensor not found' });
    await logAudit({ req, action: 'delete_sensor', module: 'sensors', recordId: doc._id });
    emitDataChange('sensors', 'delete', doc._id);
    res.json({ message: 'Sensor deleted' });
  } catch (err) {
    next(err);
  }
}

async function importCsvReadings(req, res, next) {
  try {
    const { rows } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'CSV rows array is required and cannot be empty' });
    }
    if (rows.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 CSV rows allowed per import batch' });
    }

    const batchId = `CSV-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const registeredSensors = await Sensor.find();
    const sensorMap = new Map(registeredSensors.map((s) => [s.sensorCode.toUpperCase(), s]));

    const validDocs = [];
    const errors = [];
    const seenKeys = new Set();

    for (let i = 0; i < rows.length; i += 1) {
      const rowNum = i + 1;
      const r = rows[i] || {};
      const sensorCode = String(r.sensorId || r.sensorCode || '').trim().toUpperCase();
      const sensor = sensorMap.get(sensorCode);

      if (!sensorCode || !sensor) {
        errors.push({ row: rowNum, reason: `Unknown or unregistered sensorId "${sensorCode || '(empty)'}"`, raw: r });
        continue;
      }

      const pressureBar = Number(r.pressureBar);
      const flowRateLps = Number(r.flowRateLps);
      const acousticDb = Number(r.acousticDb);
      const temperatureC = r.temperatureC !== undefined && r.temperatureC !== '' ? Number(r.temperatureC) : 20;
      const turbidityNtu = r.turbidityNtu !== undefined && r.turbidityNtu !== '' ? Number(r.turbidityNtu) : 0.5;
      const recordedAt = r.recordedAt ? new Date(r.recordedAt) : new Date();

      if (
        Number.isNaN(pressureBar) || pressureBar < 0 || pressureBar > 30 ||
        Number.isNaN(flowRateLps) || flowRateLps < 0 || flowRateLps > 10000 ||
        Number.isNaN(acousticDb) || acousticDb < 0 || acousticDb > 150 ||
        Number.isNaN(recordedAt.getTime())
      ) {
        errors.push({ row: rowNum, reason: 'Invalid numeric reading or timestamp', raw: r });
        continue;
      }

      const dedupKey = `${sensorCode}:${recordedAt.toISOString()}`;
      if (seenKeys.has(dedupKey)) {
        errors.push({ row: rowNum, reason: 'Duplicate reading within CSV batch', raw: r });
        continue;
      }
      const existsInDb = await SensorReading.exists({ sensorId: sensorCode, recordedAt });
      if (existsInDb) {
        errors.push({ row: rowNum, reason: 'Duplicate reading already exists in MongoDB', raw: r });
        continue;
      }
      seenKeys.add(dedupKey);

      validDocs.push({
        pipelineId: sensor.pipelineId,
        zoneId: sensor.zoneId,
        sensorId: sensorCode,
        pressureBar,
        flowRateLps,
        acousticDb,
        temperatureC,
        turbidityNtu,
        recordedAt,
        recordedBy: req.user._id,
        isDemoData: false,
        source: 'csv_import',
        importBatchId: batchId,
        mlStatus: 'pending',
      });
    }

    let inserted = [];
    if (validDocs.length > 0) {
      inserted = await SensorReading.insertMany(validDocs);
    }

    await logAudit({
      req,
      action: 'import_csv_readings',
      module: 'sensor_readings',
      recordId: batchId,
      newState: { batchId, importedCount: inserted.length, failedCount: errors.length },
    });
    emitDataChange('sensor-readings', 'csv_import', batchId);

    res.status(201).json({
      batchId,
      importedCount: inserted.length,
      failedCount: errors.length,
      errors,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listSensors,
  getHealthSummary,
  createSensor,
  updateSensor,
  deleteSensor,
  importCsvReadings,
};
