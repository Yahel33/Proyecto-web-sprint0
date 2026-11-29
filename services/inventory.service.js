const { Inventory } = require('../models/sql');

// centraliza el acceso a Inventory para que api y web no repitan la consulta
module.exports = {
  findAll: (options) => Inventory.findAll(options),
  findByPk: (id, options) => Inventory.findByPk(id, options),
  create: (data, options) => Inventory.create(data, options),

  listWithVariant: () => Inventory.findAll({
    include: [{
      association: 'variant',
      include: [{ association: 'product' }]
    }],
    order: [['variantId', 'ASC']]
  }),

  findByVariantId: (variantId) => Inventory.findOne({
    where: { variantId }
  }),

  // suma de existencias de todas las variantes, para el dashboard
  totalStock: async () => (await Inventory.sum('stock')) || 0
};