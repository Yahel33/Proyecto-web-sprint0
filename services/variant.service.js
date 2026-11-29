const { ProductVariant, sequelize } = require('../models/sql');
const inventoryService = require('./inventory.service');

// centraliza el acceso a ProductVariant para que api y web no repitan la consulta
module.exports = {
  findAll: (options) => ProductVariant.findAll(options),
  findByPk: (id, options) => ProductVariant.findByPk(id, options),
  create: (data, options) => ProductVariant.create(data, options),

   countByProduct: (productId) => ProductVariant.count({
    where: { productId }
  }),

  count: () => ProductVariant.count(),

  findBySku: (sku) => ProductVariant.findOne({ where: { sku } }),

  // crea la variante y su inventario en cero en la misma transaccion
  createWithInventory: (data) => sequelize.transaction(async (t) => {
    const variant = await ProductVariant.create(data, { transaction: t });
    await inventoryService.create({
      variantId: variant.id,
      stock: 0,
      reserved: 0
    }, { transaction: t });
    return variant;
  }),

  // elimina el inventario (si existe) y la variante en la misma transaccion
  destroyWithInventory: (variant, inventory) => sequelize.transaction(async (t) => {
    if (inventory) await inventory.destroy({ transaction: t });
    await variant.destroy({ transaction: t });
  })
};
