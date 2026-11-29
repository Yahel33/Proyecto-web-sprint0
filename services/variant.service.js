const { ProductVariant } = require('../models/sql');

// centraliza el acceso a ProductVariant para que api y web no repitan la consulta
module.exports = {
  findAll: (options) => ProductVariant.findAll(options),
  findByPk: (id, options) => ProductVariant.findByPk(id, options),
  create: (data, options) => ProductVariant.create(data, options),

   countByProduct: (productId) => ProductVariant.count({
    where: { productId }
  }),

  count: () => ProductVariant.count(),

  findBySku: (sku) => ProductVariant.findOne({ where: { sku } })
};
