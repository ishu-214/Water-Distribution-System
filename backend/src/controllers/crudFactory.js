const { emitDataChange } = require('../services/syncEvents');

function createCrudHandlers(Model, { name, resource = name.toLowerCase(), populate = '', defaultSort = { createdAt: -1 }, filterFields = [] } = {}) {
  return {
    list: async (req, res, next) => {
      try {
        const filter = {};
        for (const field of filterFields) {
          if (req.query[field] !== undefined && req.query[field] !== '') {
            filter[field] = req.query[field];
          }
        }

        if (req.query.page !== undefined) {
          const page = Math.max(1, parseInt(req.query.page, 10) || 1);
          const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 10), 100);
          const skip = (page - 1) * limit;
          let query = Model.find(filter).sort(defaultSort).skip(skip).limit(limit);
          if (populate) query = query.populate(populate);
          const [docs, total] = await Promise.all([query, Model.countDocuments(filter)]);
          return res.json({
            data: docs,
            pagination: {
              total,
              page,
              limit,
              totalPages: Math.max(1, Math.ceil(total / limit)),
            },
          });
        }

        const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
        let query = Model.find(filter).sort(defaultSort).limit(limit);
        if (populate) query = query.populate(populate);
        const docs = await query;
        res.json(docs);
      } catch (err) {
        next(err);
      }
    },

    getById: async (req, res, next) => {
      try {
        let query = Model.findById(req.params.id);
        if (populate) query = query.populate(populate);
        const doc = await query;
        if (!doc) return res.status(404).json({ error: `${name} not found` });
        res.json(doc);
      } catch (err) {
        next(err);
      }
    },

    create: async (req, res, next) => {
      try {
        const doc = await Model.create(req.body);
        emitDataChange(resource, 'create', doc._id);
        res.status(201).json(doc);
      } catch (err) {
        next(err);
      }
    },

    update: async (req, res, next) => {
      try {
        const doc = await Model.findByIdAndUpdate(req.params.id, req.body, {
          new: true,
          runValidators: true,
        });
        if (!doc) return res.status(404).json({ error: `${name} not found` });
        emitDataChange(resource, 'update', doc._id);
        res.json(doc);
      } catch (err) {
        next(err);
      }
    },

    remove: async (req, res, next) => {
      try {
        const doc = await Model.findByIdAndDelete(req.params.id);
        if (!doc) return res.status(404).json({ error: `${name} not found` });
        emitDataChange(resource, 'delete', doc._id);
        res.json({ message: `${name} deleted` });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = { createCrudHandlers };
