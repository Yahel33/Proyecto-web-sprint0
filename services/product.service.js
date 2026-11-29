const { Op } = require('sequelize');
const { Product } = require('../models/sql');

// centraliza el acceso a Product para que api y web no repitan la consulta
module.exports = {
  // categorias validas, para formularios y validacion sin importar el modelo directo
  // getter: se evalua solo al usarse, no al cargar el modulo
  get CATEGORIES() {
    return Product.CATEGORIES;
  },

  findAll: (options) => Product.findAll(options),
  findByPk: (id, options) => Product.findByPk(id, options),
  create: (data) => Product.create(data),

  listAll: () => Product.findAll({ order: [['id', 'ASC']] }),

  count: () => Product.count(),

  update: async (id, data) => {
    const product = await Product.findByPk(id);
    if (!product) return null;
    return product.update(data);
  },

  destroy: (id) => Product.destroy({ where: { id } }),

  // productos destacados para el inicio
  featured: () => Product.findAll({
    where: { active: true },
    order: [['id', 'ASC']],
    limit: 4
  }),

  // catalogo con busqueda, categoria y paginacion
  listActive: async ({ q, category, page, limit = 8 }) => {
    const where = { active: true };
    if (q) where.name = { [Op.iLike]: `%${q}%` };
    if (category && Product.CATEGORIES.includes(category)) where.category = category;

    const current = Math.max(1, parseInt(page, 10) || 1);
    const { rows, count } = await Product.findAndCountAll({
      where,
      order: [['name', 'ASC']],
      limit,
      offset: (current - 1) * limit
    });

    const totalPages = Math.max(1, Math.ceil(count / limit));
    return {
      products: rows,
      pagination: {
        page: current,
        totalPages,
        pages: Array.from({ length: totalPages }, (_, i) => i + 1)
      }
    };
  },

  // detalle con variantes activas y su inventario
  findActiveDetail: (id) => Product.findOne({
    where: { id, active: true },
    include: [{
      association: 'variants',
      where: { active: true },
      required: false,
      include: [{ association: 'inventory' }]
    }]
  })
};