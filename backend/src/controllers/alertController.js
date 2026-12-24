const { LeakageAlert } = require('../models');
const { createCrudHandlers } = require('./crudFactory');

const baseCrud = createCrudHandlers(LeakageAlert, {
  name: 'Leakage alert',
  populate: 'pipelineId zoneId predictionId acknowledgedBy resolvedBy',
  filterFields: ['status', 'severity', 'pipelineId', 'zoneId'],
});

async function acknowledgeAlert(req, res, next) {
  try {
    const alert = await LeakageAlert.findByIdAndUpdate(
      req.params.id,
      {
        status: 'acknowledged',
        acknowledgedBy: req.user._id,
        acknowledgedAt: new Date(),
      },
      { new: true, runValidators: true }
    );
    if (!alert) return res.status(404).json({ error: 'Leakage alert not found' });
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

async function resolveAlert(req, res, next) {
  try {
    const { status = 'resolved', resolutionNotes } = req.body;
    const alert = await LeakageAlert.findByIdAndUpdate(
      req.params.id,
      {
        status,
        resolvedBy: req.user._id,
        resolvedAt: new Date(),
        resolutionNotes,
      },
      { new: true, runValidators: true }
    );
    if (!alert) return res.status(404).json({ error: 'Leakage alert not found' });
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  acknowledgeAlert,
  resolveAlert,
};
