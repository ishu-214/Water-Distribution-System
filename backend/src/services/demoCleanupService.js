const {
  DistributionZone,
  Pipeline,
  Sensor,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  Incident,
  CitizenComplaint,
  Report,
} = require('../models');
const { withSafeTransaction } = require('../utils/withTransaction');

const DEMO_FILTER = {
  $or: [{ isDemoData: true }, { source: { $in: ['seed_demo', 'live_demo'] } }],
};

const GENUINE_FILTER = {
  isDemoData: { $ne: true },
  source: { $nin: ['seed_demo', 'live_demo'] },
};

/**
 * Safely delete all system-generated demo records in dependency order
 * while preserving registered users, genuine user-created records,
 * and any demo parent still referenced by genuine user-created records.
 */
async function deleteAllDemoRecords() {
  return withSafeTransaction(async (session) => {
    const opts = session ? { session } : undefined;

    // 1. Protect any demo pipelines referenced by genuine readings/predictions/alerts
    const [genuineReadingPipes, genuinePredPipes, genuineAlertPipes] = await Promise.all([
      SensorReading.distinct('pipelineId', GENUINE_FILTER),
      LeakagePrediction.distinct('pipelineId', GENUINE_FILTER),
      LeakageAlert.distinct('pipelineId', GENUINE_FILTER),
    ]);
    const protectedPipelineIds = [
      ...new Set([...genuineReadingPipes, ...genuinePredPipes, ...genuineAlertPipes].map(String)),
    ];

    // 2. Protect any demo zones referenced by genuine pipelines or protected pipelines
    const [genuinePipeZones, protectedPipeZones] = await Promise.all([
      Pipeline.distinct('zoneId', GENUINE_FILTER),
      protectedPipelineIds.length > 0
        ? Pipeline.distinct('zoneId', { _id: { $in: protectedPipelineIds } })
        : Promise.resolve([]),
    ]);
    const protectedZoneIds = [
      ...new Set([...genuinePipeZones, ...protectedPipeZones].map(String)),
    ];

    // 3. Delete in strict dependency order (children before parents)
    const alertsRes = await LeakageAlert.deleteMany(DEMO_FILTER, opts);
    const predsRes = await LeakagePrediction.deleteMany(DEMO_FILTER, opts);
    const readingsRes = await SensorReading.deleteMany(DEMO_FILTER, opts);
    const incidentsRes = await Incident.deleteMany(DEMO_FILTER, opts);
    const complaintsRes = await CitizenComplaint.deleteMany(DEMO_FILTER, opts);

    const pipeFilter =
      protectedPipelineIds.length > 0
        ? { ...DEMO_FILTER, _id: { $nin: protectedPipelineIds } }
        : DEMO_FILTER;
    const sensorsRes = await Sensor.deleteMany(DEMO_FILTER, opts);
    const pipesRes = await Pipeline.deleteMany(pipeFilter, opts);

    const zoneFilter =
      protectedZoneIds.length > 0
        ? { ...DEMO_FILTER, _id: { $nin: protectedZoneIds } }
        : DEMO_FILTER;
    const zonesRes = await DistributionZone.deleteMany(zoneFilter, opts);

    const reportsRes = await Report.deleteMany(DEMO_FILTER, opts);

    const deleted = {
      zones: zonesRes.deletedCount || 0,
      pipelines: pipesRes.deletedCount || 0,
      sensors: sensorsRes.deletedCount || 0,
      readings: readingsRes.deletedCount || 0,
      predictions: predsRes.deletedCount || 0,
      alerts: alertsRes.deletedCount || 0,
      incidents: incidentsRes.deletedCount || 0,
      complaints: complaintsRes.deletedCount || 0,
      reports: reportsRes.deletedCount || 0,
    };
    const total = Object.values(deleted).reduce((sum, n) => sum + n, 0);

    return {
      message: 'Demo data deleted successfully.',
      deleted: { ...deleted, total },
    };
  });
}

module.exports = { deleteAllDemoRecords, DEMO_FILTER };
