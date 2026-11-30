const createMongoResourceController = require('./mongoResourceController');
const { Order } = require('../../models/mongo');
const orderService = require('../../services/order.service');

const base = createMongoResourceController(Order, { populate: ['customerId'] });

module.exports = {
  ...base,

  // un cambio de estado se agrega al historial con $push, nunca se reemplaza
  async update(req, res, next) {
    try {
      const item = await orderService.update(req.params.id, req.body, req.user.id);
      if (!item) return res.status(404).json({ message: req.__('common.notFound') });
      res.json({ message: req.__('common.updated'), data: item });
    } catch (err) {
      if (err.name === 'CastError') return res.status(400).json({ message: req.__('common.invalidId') });
      if (err.name === 'ValidationError') return res.status(400).json({ message: req.__('common.invalidData'), error: err.message });
      next(err);
    }
  }
};
