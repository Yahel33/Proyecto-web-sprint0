const productService = require('../../services/product.service');
const { Product } = require('../../models/sql');
const createError = require('http-errors');

// placeholder para pantallas de la tienda sin dueno asignado todavia
function comingSoon(req, res) {
  res.render('store/proximamente', {
    title: req.__('store.comingSoon.title'),
    description: req.__('store.comingSoon.description')
  });
}

// arma los enlaces de paginacion conservando la busqueda
function pageLinkBuilder(q, category) {
  return function (page) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    params.set('page', page);
    return '/products?' + params.toString();
  };
}

// F2 inicio
async function home(req, res, next) {
  try {
    const products = await productService.featured();
    res.render('store/home', {
      title: req.__('store.home.title'),
      description: req.__('store.home.description'),
      products
    });
  } catch (err) {
    next(err);
  }
}

// F2 catalogo
async function catalog(req, res, next) {
  try {
    const { q, category, page } = req.query;
    const result = await productService.listActive({ q, category, page });
    res.render('store/catalog', {
      title: req.__('store.catalog.title'),
      description: req.__('store.catalog.description'),
      products: result.products,
      pagination: result.pagination,
      buildPageLink: pageLinkBuilder(q, category),
      categories: Product.CATEGORIES,
      q: q || '',
      category: category || ''
    });
  } catch (err) {
    next(err);
  }
}
// F3 detalle de producto
    async function detail(req, res, next) {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) return next(createError(404));

        const product = await productService.findActiveDetail(id);
        if (!product) return next(createError(404));

        // existencias siempre calculadas en el servidor
        const variants = (product.variants || []).map((v) => {
          const inv = v.inventory;
          const available = inv ? Math.max(0, inv.stock - inv.reserved) : 0;
          return { id: v.id, sku: v.sku, size: v.size, color: v.color, available };
        });

        res.render('store/detail', {
          title: `${product.name} | Stride-Co`,
          description: product.description,
          product,
          variants
        });
      } catch (err) {
        next(err);
      }
    }
module.exports = { comingSoon, home, catalog, detail };