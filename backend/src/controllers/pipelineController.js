const { Pipeline, SensorReading, LeakagePrediction, LeakageAlert } = require('../models');
const { createCrudHandlers } = require('./crudFactory');
const { emitDataChange } = require('../services/syncEvents');
const { withSafeTransaction } = require('../utils/withTransaction');

const baseCrud = createCrudHandlers(Pipeline, {
  name: 'Pipeline',
  resource: 'pipelines',
  populate: 'zoneId',
  filterFields: ['zoneId', 'status', 'material'],
});

async function remove(req, res, next) {
  try {
    const pipeline = await Pipeline.findById(req.params.id);
    if (!pipeline) {
      return res.status(404).json({ error: 'Pipeline not found' });
    }

    await withSafeTransaction(async (session) => {
      const opts = session ? { session } : undefined;

      if (pipeline.isDemoData) {
        // Clean up dependent demo records while preserving published Report snapshots
        await LeakageAlert.deleteMany({ pipelineId: pipeline._id, isDemoData: true }, opts);
        await LeakagePrediction.deleteMany({ pipelineId: pipeline._id, isDemoData: true }, opts);
        await SensorReading.deleteMany({ pipelineId: pipeline._id, isDemoData: true }, opts);
      } else {
        // Preserve historical readings/predictions for audit, but resolve any open alerts for this pipeline
        await LeakageAlert.updateMany(
          { pipelineId: pipeline._id, status: { $in: ['open', 'acknowledged', 'investigating'] } },
          {
            $set: {
              status: 'resolved',
              resolvedAt: new Date(),
              resolutionNotes: `Auto-resolved: pipeline ${pipeline.pipelineCode} was removed.`,
            },
          },
          opts
        );
      }

      await Pipeline.findByIdAndDelete(pipeline._id, opts);
    });

    emitDataChange('pipelines', 'delete', pipeline._id);
    res.json({ message: 'Pipeline deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  remove,
};
