const { Pipeline } = require('../models');
const { createCrudHandlers } = require('./crudFactory');

module.exports = createCrudHandlers(Pipeline, {
  name: 'Pipeline',
  populate: 'zoneId',
  filterFields: ['zoneId', 'status', 'material'],
});
