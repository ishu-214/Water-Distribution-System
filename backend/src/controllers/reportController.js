const {
  Report,
  DistributionZone,
  Pipeline,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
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
      activeLeaks,
      normalPredictions,
      totalPredictions,
      openAlerts,
      resolvedAlerts,
      totalAlerts,
      totalReadings,
      recentPredictions,
      recentAlerts,
    ] = await Promise.all([
      DistributionZone.countDocuments(),
      DistributionZone.countDocuments({ status: { $ne: 'maintenance' } }),
      Pipeline.countDocuments(),
      Pipeline.countDocuments({ status: 'active' }),
      Pipeline.countDocuments({ status: 'leak_suspected' }),
      LeakagePrediction.countDocuments({ leakDetected: true }),
      LeakagePrediction.countDocuments({ leakDetected: false }),
      LeakagePrediction.countDocuments(),
      LeakageAlert.countDocuments({ status: { $in: ['open', 'acknowledged', 'investigating'] } }),
      LeakageAlert.countDocuments({ status: 'resolved' }),
      LeakageAlert.countDocuments(),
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
        activeLeaks,
        normalPredictions,
        totalPredictions,
        openAlerts,
        resolvedAlerts,
        totalAlerts,
        totalReadings,
      },
      recentPredictions,
      recentAlerts,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  generateReport,
  getDashboardStats,
};
