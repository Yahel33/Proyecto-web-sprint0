const productService = require('../../services/product.service');
    const { Product } = require('../../models/sql');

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

    module.exports = { comingSoon, home, catalog };