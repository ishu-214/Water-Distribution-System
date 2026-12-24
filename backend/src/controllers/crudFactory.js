function createCrudHandlers(Model, { name, populate = '', defaultSort = { createdAt: -1 }, filterFields = [] } = {}) {
  return {
    list: async (req, res, next) => {
      try {
        const filter = {};
        for (const field of filterFields) {
          if (req.query[field] !== undefined && req.query[field] !== '') {
            filter[field] = req.query[field];
          }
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
        res.json(doc);
      } catch (err) {
        next(err);
      }
    },

    remove: async (req, res, next) => {
      try {
        const doc = await Model.findByIdAndDelete(req.params.id);
        if (!doc) return res.status(404).json({ error: `${name} not found` });
        res.json({ message: `${name} deleted` });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = { createCrudHandlers };
