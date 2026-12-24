const { DistributionZone } = require('../models');
const { createCrudHandlers } = require('./crudFactory');

module.exports = createCrudHandlers(DistributionZone, {
  name: 'Distribution zone',
  populate: 'managerId',
  filterFields: ['status', 'district'],
});
