const { DistributionZone, Pipeline, SensorReading, LeakagePrediction, LeakageAlert } = require('../models');
const { createCrudHandlers } = require('./crudFactory');
const { emitDataChange } = require('../services/syncEvents');
const { withSafeTransaction } = require('../utils/withTransaction');

const baseCrud = createCrudHandlers(DistributionZone, {
  name: 'Distribution zone',
  resource: 'zones',
  populate: 'managerId',
  filterFields: ['status', 'district'],
});

async function remove(req, res, next) {
  try {
    const zone = await DistributionZone.findById(req.params.id);
    if (!zone) {
      return res.status(404).json({ error: 'Distribution zone not found' });
    }

    const userPipelinesCount = await Pipeline.countDocuments({ zoneId: zone._id, isDemoData: { $ne: true } });
    if (userPipelinesCount > 0) {
      return res.status(409).json({
        error: `Cannot delete zone "${zone.name}" while ${userPipelinesCount} user-created pipeline(s) belong to it. Delete or reassign those pipelines first.`,
      });
    }

    await withSafeTransaction(async (session) => {
      const opts = session ? { session } : undefined;
      if (zone.isDemoData) {
        const demoPipes = await Pipeline.find({ zoneId: zone._id, isDemoData: true }, '_id', opts);
        const demoPipeIds = demoPipes.map((p) => p._id);
        if (demoPipeIds.length > 0) {
          await LeakageAlert.deleteMany({ pipelineId: { $in: demoPipeIds }, isDemoData: true }, opts);
          await LeakagePrediction.deleteMany({ pipelineId: { $in: demoPipeIds }, isDemoData: true }, opts);
          await SensorReading.deleteMany({ pipelineId: { $in: demoPipeIds }, isDemoData: true }, opts);
          await Pipeline.deleteMany({ _id: { $in: demoPipeIds } }, opts);
        }
      }
      await DistributionZone.findByIdAndDelete(zone._id, opts);
    });

    emitDataChange('zones', 'delete', zone._id);
    res.json({ message: 'Distribution zone deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  remove,
};
