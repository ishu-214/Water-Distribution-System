const {
  Report,
  DistributionZone,
  Pipeline,
  Sensor,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  Incident,
  CitizenComplaint,
} = require('../models');
const { createCrudHandlers } = require('./crudFactory');
const { emitDataChange } = require('../services/syncEvents');

const baseCrud = createCrudHandlers(Report, {
  name: 'Report',
  resource: 'reports',
  populate: 'zoneId pipelineId generatedBy',
  filterFields: ['reportType', 'status', 'zoneId', 'pipelineId'],
});

async function generateReport(req, res, next) {
  try {
    const { title, reportType = 'daily_summary', zoneId, pipelineId, periodStart, periodEnd, summary } = req.body;
    const start = periodStart ? new Date(periodStart) : new Date(Date.now() - 24 * 60 * 60 * 1000);
    const end = periodEnd ? new Date(periodEnd) : new Date();

    const readingMatch = { recordedAt: { $gte: start, $lte: end } };
    const predMatch = { predictedAt: { $gte: start, $lte: end } };
    const alertMatch = { createdAt: { $gte: start, $lte: end } };

    if (zoneId) {
      readingMatch.zoneId = zoneId;
      predMatch.zoneId = zoneId;
      alertMatch.zoneId = zoneId;
    }
    if (pipelineId) {
      readingMatch.pipelineId = pipelineId;
      predMatch.pipelineId = pipelineId;
      alertMatch.pipelineId = pipelineId;
    }

    const [totalReadings, leaksDetected, openAlerts, resolvedAlerts, readingAgg, lossAgg] = await Promise.all([
      SensorReading.countDocuments(readingMatch),
      LeakagePrediction.countDocuments({ ...predMatch, leakDetected: true }),
      LeakageAlert.countDocuments({ ...alertMatch, status: { $in: ['open', 'acknowledged', 'investigating'] } }),
      LeakageAlert.countDocuments({ ...alertMatch, status: 'resolved' }),
      SensorReading.aggregate([
        { $match: readingMatch },
        {
          $group: {
            _id: null,
            avgPressureBar: { $avg: '$pressureBar' },
            avgFlowRateLps: { $avg: '$flowRateLps' },
          },
        },
      ]),
      LeakagePrediction.aggregate([
        { $match: { ...predMatch, leakDetected: true } },
        { $group: { _id: null, totalLossLph: { $sum: '$estimatedLossLph' } } },
      ]),
    ]);

    const avgPressureBar = Number((readingAgg[0]?.avgPressureBar || 0).toFixed(2));
    const avgFlowRateLps = Number((readingAgg[0]?.avgFlowRateLps || 0).toFixed(2));
    const estimatedWaterLossLiters = Math.round(lossAgg[0]?.totalLossLph || 0);

    const report = await Report.create({
      title: title || `Water Network Report (${start.toISOString().slice(0, 10)})`,
      reportType,
      zoneId: zoneId || undefined,
      pipelineId: pipelineId || undefined,
      generatedBy: req.user._id,
      periodStart: start,
      periodEnd: end,
      summary:
        summary ||
        `Analyzed ${totalReadings} sensor readings; detected ${leaksDetected} leakage events with ${openAlerts} open alerts.`,
      metrics: {
        totalReadings,
        leaksDetected,
        openAlerts,
        resolvedAlerts,
        avgPressureBar,
        avgFlowRateLps,
        estimatedWaterLossLiters,
      },
      status: 'published',
    });

    emitDataChange('reports', 'create', report._id);
    res.status(201).json(report);
  } catch (err) {
    next(err);
  }
}

async function getDashboardStats(req, res, next) {
  try {
    const [
      totalZones,
      activeZones,
      totalPipelines,
      activePipelines,
      leakSuspectedPipelines,
      totalSensors,
      healthySensors,
      unhealthySensors,
      activeLeaks,
      normalPredictions,
      totalPredictions,
      openAlerts,
      verifiedAlerts,
      falseAlarms,
      resolvedAlerts,
      totalAlerts,
      openIncidents,
      pendingVerification,
      resolvedIncidents,
      totalComplaints,
      openComplaints,
      totalReadings,
      recentPredictions,
      recentAlerts,
    ] = await Promise.all([
      DistributionZone.countDocuments(),
      DistributionZone.countDocuments({ status: { $ne: 'maintenance' } }),
      Pipeline.countDocuments(),
      Pipeline.countDocuments({ status: 'active' }),
      Pipeline.countDocuments({ status: 'leak_suspected' }),
      Sensor.countDocuments(),
      Sensor.countDocuments({ status: 'online' }),
      Sensor.countDocuments({ status: { $in: ['offline', 'warning', 'critical'] } }),
      LeakagePrediction.countDocuments({ leakDetected: true }),
      LeakagePrediction.countDocuments({ leakDetected: false }),
      LeakagePrediction.countDocuments(),
      LeakageAlert.countDocuments({ status: { $in: ['open', 'acknowledged', 'investigating', 'verified'] } }),
      LeakageAlert.countDocuments({ status: 'verified' }),
      LeakageAlert.countDocuments({ status: 'false_positive' }),
      LeakageAlert.countDocuments({ status: 'resolved' }),
      LeakageAlert.countDocuments(),
      Incident.countDocuments({ status: { $in: ['open', 'assigned', 'in_progress', 'awaiting_verification'] } }),
      Incident.countDocuments({ status: 'awaiting_verification' }),
      Incident.countDocuments({ status: { $in: ['resolved', 'closed'] } }),
      CitizenComplaint.countDocuments(),
      CitizenComplaint.countDocuments({ status: { $in: ['submitted', 'received', 'under_review', 'assigned', 'in_progress'] } }),
      SensorReading.countDocuments(),
      LeakagePrediction.find().sort({ predictedAt: -1 }).limit(10).populate('pipelineId zoneId'),
      LeakageAlert.find().sort({ createdAt: -1 }).limit(10).populate('pipelineId zoneId'),
    ]);

    res.json({
      counts: {
        totalZones,
        activeZones,
        totalPipelines,
        activePipelines,
        normalPipelines: activePipelines,
        leakSuspectedPipelines,
        totalSensors,
        healthySensors,
        unhealthySensors,
        activeLeaks,
        normalPredictions,
        totalPredictions,
        openAlerts,
        verifiedAlerts,
        falseAlarms,
        resolvedAlerts,
        totalAlerts,
        openIncidents,
        pendingVerification,
        resolvedIncidents,
        totalComplaints,
        openComplaints,
        totalReadings,
      },
      recentPredictions,
      recentAlerts,
    });
  } catch (err) {
    next(err);
  }
}

async function getOperationalReport(req, res, next) {
  try {
    const { startDate, endDate, zoneId, pipelineId } = req.query || {};
    const dateFilter = {};
    if (startDate) dateFilter.$gte = new Date(startDate);
    if (endDate) dateFilter.$lte = new Date(endDate);

    const readingFilter = {};
    const predFilter = {};
    const alertFilter = {};
    const incidentFilter = {};
    const pipeFilter = {};
    const sensorFilter = {};

    if (Object.keys(dateFilter).length > 0) {
      readingFilter.recordedAt = dateFilter;
      predFilter.predictedAt = dateFilter;
      alertFilter.createdAt = dateFilter;
      incidentFilter.createdAt = dateFilter;
    }
    if (zoneId) {
      readingFilter.zoneId = zoneId;
      predFilter.zoneId = zoneId;
      alertFilter.zoneId = zoneId;
      incidentFilter.zoneId = zoneId;
      pipeFilter.zoneId = zoneId;
      sensorFilter.zoneId = zoneId;
    }
    if (pipelineId) {
      readingFilter.pipelineId = pipelineId;
      predFilter.pipelineId = pipelineId;
      alertFilter.pipelineId = pipelineId;
      incidentFilter.pipelineId = pipelineId;
      pipeFilter._id = pipelineId;
      sensorFilter.pipelineId = pipelineId;
    }

    const [
      pipelines,
      sensors,
      totalReadings,
      demoReadings,
      totalPredictions,
      leakPredictions,
      lossAgg,
      verifiedAlerts,
      falseAlarms,
      openIncidents,
      resolvedIncidents,
      incidentsList,
      zones,
    ] = await Promise.all([
      Pipeline.find(pipeFilter).select('status zoneId'),
      Sensor.find(sensorFilter).select('status'),
      SensorReading.countDocuments(readingFilter),
      SensorReading.countDocuments({ ...readingFilter, isDemoData: true }),
      LeakagePrediction.countDocuments(predFilter),
      LeakagePrediction.countDocuments({ ...predFilter, leakDetected: true }),
      LeakagePrediction.aggregate([
        { $match: { ...predFilter, leakDetected: true } },
        { $group: { _id: null, totalLossLph: { $sum: '$estimatedLossLph' } } },
      ]),
      LeakageAlert.countDocuments({ ...alertFilter, status: 'verified' }),
      LeakageAlert.countDocuments({ ...alertFilter, status: 'false_positive' }),
      Incident.countDocuments({ ...incidentFilter, status: { $in: ['open', 'assigned', 'in_progress', 'awaiting_verification'] } }),
      Incident.countDocuments({ ...incidentFilter, status: { $in: ['resolved', 'closed'] } }),
      Incident.find(incidentFilter).select('maintenanceRecords createdAt verifiedAt status'),
      DistributionZone.find(zoneId ? { _id: zoneId } : {}).select('name zoneCode status'),
    ]);

    const maintenanceActivities = incidentsList.reduce(
      (sum, inc) => sum + (inc.maintenanceRecords ? inc.maintenanceRecords.length : 0),
      0
    );

    const closedOrVerified = incidentsList.filter((i) => i.verifiedAt && i.createdAt);
    const avgRepairTimeHours =
      closedOrVerified.length > 0
        ? Number(
            (
              closedOrVerified.reduce((sum, i) => sum + (i.verifiedAt - i.createdAt) / 3600000, 0) /
              closedOrVerified.length
            ).toFixed(2)
          )
        : null;

    const estimatedWaterLossLph = Math.round(lossAgg[0]?.totalLossLph || 0);
    const sensorAvailabilityPercent =
      sensors.length > 0
        ? Number(((sensors.filter((s) => s.status === 'online').length / sensors.length) * 100).toFixed(1))
        : 0;
    const labelledAlertTotal = verifiedAlerts + falseAlarms;
    const alertPrecision =
      labelledAlertTotal > 0 ? Number((verifiedAlerts / labelledAlertTotal).toFixed(4)) : null;
    const falseAlarmRate =
      labelledAlertTotal > 0 ? Number((falseAlarms / labelledAlertTotal).toFixed(4)) : null;
    const resolvedAlertsCount = await LeakageAlert.countDocuments({ ...alertFilter, status: 'resolved' });

    res.json({
      filters: { startDate: startDate || null, endDate: endDate || null, zoneId: zoneId || null, pipelineId: pipelineId || null },
      summary: {
        totalPipelines: pipelines.length,
        activePipelines: pipelines.filter((p) => p.status === 'active').length,
        leakSuspectedPipelines: pipelines.filter((p) => p.status === 'leak_suspected').length,
        totalSensors: sensors.length,
        healthySensors: sensors.filter((s) => s.status === 'online').length,
        unhealthySensors: sensors.filter((s) => s.status !== 'online').length,
        sensorAvailabilityPercent,
        totalReadings,
        demoReadings,
        realOrImportedReadings: totalReadings - demoReadings,
        totalPredictions,
        leakPredictions,
        verifiedAlerts,
        falseAlarms,
        resolvedAlerts: resolvedAlertsCount,
        alertPrecision,
        falseAlarmRate,
        openIncidents,
        resolvedIncidents,
        maintenanceActivities,
        avgRepairTimeHours,
        estimatedWaterLossLph,
      },
      waterLossMethodology:
        'Estimated from ML-detected leakage events using flow rate * leak probability * 14.5 L/h hydraulic heuristic (not directly metered).',
      zones,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  generateReport,
  getDashboardStats,
  getOperationalReport,
};
